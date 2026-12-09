// @name.ru: Гексагональные соты (бесшовные)
// @name.en: Hexagonal Honeycomb (seamless)

const _hgRadius = 14;

function _hgIsLightBg(bgCol) {
    const r = (bgCol >> 16) & 0xFF;
    const g = (bgCol >> 8) & 0xFF;
    const b = bgCol & 0xFF;
    return (0.299 * r + 0.587 * g + 0.114 * b) > 135;
}

function _hgGetTile(lightMode, accentCol, seed) {
    const acRgb = accentCol & 0x00FFFFFF;
    const s = (seed >>> 0) || 77319;
    const r = _hgRadius;
    const dx = r * 1.5;
    const dy = r * Math.sqrt(3);

    const cols = 12;
    const rows = 8;
    const tileW = Math.round(cols * dx);
    const tileH = Math.round(rows * dy);
    const cacheName = "hex-grid-v3-" + (lightMode ? "L-" : "D-") + acRgb + "-s" + s;

    return get_or_create_effect_tile(cacheName, tileW, tileH, function (g) {
        g.SetSmoothingMode(4);
        let st = s;
        function rnd() {
            st = (Math.imul(st, 1664525) + 1013904223) >>> 0;
            return st / 4294967296;
        }

        const borderHi = ((lightMode ? 18 : 22) << 24 | 0xFFFFFF) >>> 0;
        const borderLo = ((lightMode ? 24 : 34) << 24 | 0x000000) >>> 0;

        const vx = new Float32Array(6);
        const vy = new Float32Array(6);
        for (let k = 0; k < 6; k++) {
            const ang = (Math.PI / 3) * k;
            vx[k] = Math.cos(ang) * (r - 0.8);
            vy[k] = Math.sin(ang) * (r - 0.8);
        }

        const twoPi = Math.PI * 2;
        const phaseA = rnd() * twoPi;
        const phaseB = rnd() * twoPi;

        for (let col = -1; col <= cols; col++) {
            const cx = col * dx;
            const yOffset = (col & 1) ? (dy * 0.5) : 0;

            for (let row = -1; row <= rows; row++) {
                const cy = row * dy + yOffset;

                const wrapCol = ((col % cols) + cols) % cols;
                const wrapRow = ((row % rows) + rows) % rows;

                let h = ((wrapCol * 374761393) + (wrapRow * 668265263) + Math.imul(s, 1274126177)) >>> 0;
                h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
                h = (h ^ (h >>> 16)) >>> 0;
                const roll = h / 4294967296;

                const wave = 0.5 + 0.5 * Math.sin((wrapCol / cols) * twoPi + (wrapRow / rows) * twoPi + phaseA) *
                             Math.cos((wrapRow / rows) * twoPi * 2.0 + phaseB);
                const threshold = 0.11 + wave * 0.16;

                const poly = [
                    cx + vx[0], cy + vy[0],
                    cx + vx[1], cy + vy[1],
                    cx + vx[2], cy + vy[2],
                    cx + vx[3], cy + vy[3],
                    cx + vx[4], cy + vy[4],
                    cx + vx[5], cy + vy[5]
                ];

                if (roll < threshold) {
                    const intensity = 1.0 - (roll / threshold);
                    const maxA = lightMode ? 24 : 30;
                    const alpha = Math.max(5, (5 + intensity * maxA) | 0);
                    g.FillPolygon(((alpha << 24) | acRgb) >>> 0, 0, poly);
                }

                g.DrawPolygon(borderLo, 1, poly);
                g.DrawLine(poly[6], poly[7], poly[8], poly[9], 1, borderHi);
                g.DrawLine(poly[8], poly[9], poly[10], poly[11], 1, borderHi);
            }
        }

        const grainCount = 160;
        for (let i = 0; i < grainCount; i++) {
            const gx = (rnd() * tileW) | 0;
            const gy = (rnd() * tileH) | 0;
            const isLightDot = rnd() > 0.5;
            g.FillSolidRect(gx, gy, 1, 1, ((10 << 24) | (isLightDot ? 0xFFFFFF : 0x000000)) >>> 0);
        }
    });
}

function draw_matte_bg(gr, w, h, theme) {
    if (w <= 0 || h <= 0) return;
    const bgCol = (theme && theme.bg !== undefined) ? (theme.bg >>> 0) : 0xFF111113;
    const accentCol = (theme && theme.accent !== undefined) ? (theme.accent >>> 0) : 0xFFFF8C00;
    const seed = (theme && theme.effectSeed) || 0;
    gr.FillSolidRect(0, 0, w, h, bgCol);
    draw_tiled_effect(gr, w, h, _hgGetTile(_hgIsLightBg(bgCol), accentCol, seed));
}

function draw_matte_overlay(gr, w, h, theme) {
    if (w <= 0 || h <= 0) return;
    const bgCol = (theme && theme.bg !== undefined) ? (theme.bg >>> 0) : 0xFF111113;
    const accentCol = (theme && theme.accent !== undefined) ? (theme.accent >>> 0) : 0xFFFF8C00;
    const seed = (theme && theme.effectSeed) || 0;
    draw_tiled_effect(gr, w, h, _hgGetTile(_hgIsLightBg(bgCol), accentCol, seed));
}

function reset_matte_cache() {}

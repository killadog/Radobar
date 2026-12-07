// @name.ru: Шёлковые волны
// @name.en: Silk Waves

const swTileSize = 256;

function swIsLightBg(bgCol) {
    const r = (bgCol >> 16) & 0xFF;
    const g = (bgCol >> 8) & 0xFF;
    const b = bgCol & 0xFF;
    return (0.299 * r + 0.587 * g + 0.114 * b) > 135;
}

function swGetTile(bgCol, accentCol, seed) {
    const lightMode = swIsLightBg(bgCol);
    const acRgb = accentCol & 0x00FFFFFF;
    const s = seed || 0;
    const cacheName = "silk-waves-" + (lightMode ? "L-" : "D-") + acRgb + "-s" + s;

    return get_or_create_effect_tile(cacheName, swTileSize, swTileSize, function (g, ts) {
        let st = (s >>> 0) || 555333;
        function rnd() {
            st = (Math.imul(st, 1664525) + 1013904223) >>> 0;
            return st / 4294967296;
        }

        const baseRgb = lightMode ? 0x000000 : 0xFFFFFF;
        const twoPi = Math.PI * 2.0;

        const phaseA = rnd() * twoPi;
        const phaseB = rnd() * twoPi;
        const freqA = rnd() < 0.5 ? 1.0 : 2.0;
        const ampA = 16 + rnd() * 14;
        const ampB = 8 + rnd() * 10;

        const ribbonCount = 14;
        const stepX = 8;

        for (let r = 0; r < ribbonCount; r++) {
            const baseY = (r / ribbonCount) * ts;
            const isAccent = (r === 3 || r === 9 || r === 12);
            const colRgb = isAccent ? acRgb : baseRgb;
            const alpha = isAccent ? (lightMode ? 44 : 52) : (lightMode ? 16 : 20);
            const col = ((alpha << 24) | colRgb) >>> 0;
            const lw = isAccent ? 1.35 : 0.95;
            const rShift = r * 0.38;

            for (let oy = -ts; oy <= ts; oy += ts) {
                let prevX = 0;
                let prevY = baseY + oy +
                    Math.sin(phaseA + rShift) * ampA +
                    Math.cos(phaseB - rShift * 0.7) * ampB;

                for (let x = stepX; x <= ts; x += stepX) {
                    const u = (x / ts) * twoPi;
                    const y = baseY + oy +
                        Math.sin(u * freqA + phaseA + rShift) * ampA +
                        Math.cos(u * 2.0 + phaseB - rShift * 0.7) * ampB;

                    if ((prevY >= -4 && prevY <= ts + 4) || (y >= -4 && y <= ts + 4)) {
                        g.DrawLine(prevX, prevY, x, y, lw, col);
                    }
                    prevX = x;
                    prevY = y;
                }
            }
        }
    });
}

function swTileTexture(gr, w, h, tile) {
    const tw = tile.Width;
    const th = tile.Height;
    if (tw <= 0 || th <= 0) return;

    const pos = (typeof get_panel_global_pos === "function") ? get_panel_global_pos() : { x: 0, y: 0 };
    const ox = ((pos.x % tw) + tw) % tw;
    const oy = ((pos.y % th) + th) % th;

    for (let y = -oy; y < h; y += th) {
        const dstY = Math.max(0, y);
        const srcY = dstY - y;
        const dh = Math.min(th - srcY, h - dstY);
        if (dh <= 0) continue;

        for (let x = -ox; x < w; x += tw) {
            const dstX = Math.max(0, x);
            const srcX = dstX - x;
            const dw = Math.min(tw - srcX, w - dstX);
            if (dw <= 0) continue;

            gr.DrawImage(tile, dstX, dstY, dw, dh, srcX, srcY, dw, dh);
        }
    }
}

function draw_matte_bg(gr, w, h, theme) {
    if (w <= 0 || h <= 0) return;
    const bgCol = (theme && theme.bg !== undefined) ? (theme.bg >>> 0) : 0xFF111113;
    const accentCol = (theme && theme.accent !== undefined) ? (theme.accent >>> 0) : 0xFFFF8C00;
    const seed = (theme && theme.effectSeed) || 0;
    gr.FillSolidRect(0, 0, w, h, bgCol);
    swTileTexture(gr, w, h, swGetTile(bgCol, accentCol, seed));
}

function draw_matte_overlay(gr, w, h, theme) {
    if (w <= 0 || h <= 0) return;
    const bgCol = (theme && theme.bg !== undefined) ? (theme.bg >>> 0) : 0xFF111113;
    const accentCol = (theme && theme.accent !== undefined) ? (theme.accent >>> 0) : 0xFFFF8C00;
    const seed = (theme && theme.effectSeed) || 0;
    swTileTexture(gr, w, h, swGetTile(bgCol, accentCol, seed));
}

function reset_matte_cache() {}

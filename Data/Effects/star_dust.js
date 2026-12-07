// @name.ru: Звёздная пыль
// @name.en: Stardust

const sdTileSize = 256;

function sdIsLightBg(bgCol) {
    const r = (bgCol >> 16) & 0xFF;
    const g = (bgCol >> 8) & 0xFF;
    const b = bgCol & 0xFF;
    return (0.299 * r + 0.587 * g + 0.114 * b) > 135;
}

function sdGetTile(bgCol, accentCol, seed) {
    const lightMode = sdIsLightBg(bgCol);
    const acRgb = accentCol & 0x00FFFFFF;
    const bgRgb = bgCol & 0x00FFFFFF;
    const s = seed || 0;
    const cacheName = "star-dust-" + (lightMode ? "L-" : "D-") + bgRgb + "-" + acRgb + "-s" + s;

    return get_or_create_effect_tile(cacheName, sdTileSize, sdTileSize, function (g, ts) {
        g.FillSolidRect(0, 0, ts, ts, bgCol);

        let st = (s >>> 0) || 90210;
        function rnd() {
            st = (Math.imul(st, 1664525) + 1013904223) >>> 0;
            return st / 4294967296;
        }

        const nebSpots = [
            { cx: 40 + Math.floor(rnd() * 80), cy: 40 + Math.floor(rnd() * 80), r: 64 + Math.floor(rnd() * 20) },
            { cx: 150 + Math.floor(rnd() * 70), cy: 150 + Math.floor(rnd() * 70), r: 58 + Math.floor(rnd() * 20) }
        ];
        for (let sIdx = 0; sIdx < nebSpots.length; sIdx++) {
            const sp = nebSpots[sIdx];
            for (let step = 6; step >= 1; step--) {
                const t = step / 6;
                const rad = Math.round(sp.r * t);
                const alpha = Math.max(1, Math.round((lightMode ? 4 : 5) * (1.0 - t * 0.6)));
                const col = ((alpha << 24) | acRgb) >>> 0;
                for (let ox = -ts; ox <= ts; ox += ts) {
                    for (let oy = -ts; oy <= ts; oy += ts) {
                        const x = sp.cx + ox - rad;
                        const y = sp.cy + oy - rad;
                        if (x + rad * 2 > 0 && x < ts && y + rad * 2 > 0 && y < ts) {
                            g.FillEllipse(x, y, rad * 2, rad * 2, col);
                        }
                    }
                }
            }
        }

        const starRgb = lightMode ? 0x000000 : 0xFFFFFF;
        for (let i = 0; i < 240; i++) {
            const sx = Math.floor(rnd() * ts);
            const sy = Math.floor(rnd() * ts);
            const roll = rnd();

            if (roll < 0.72) {
                const a = 14 + Math.floor(rnd() * 34);
                g.FillSolidRect(sx, sy, 1, 1, ((a << 24) | starRgb) >>> 0);
            } else if (roll < 0.90) {
                const a = 45 + Math.floor(rnd() * 85);
                g.FillSolidRect(sx, sy, 2, 2, ((a << 24) | acRgb) >>> 0);
            } else {
                const coreA = 95 + Math.floor(rnd() * 90);
                const haloA = Math.round(coreA * 0.35);
                const coreCol = ((coreA << 24) | starRgb) >>> 0;
                const haloCol = ((haloA << 24) | starRgb) >>> 0;
                g.FillSolidRect(sx, sy, 2, 2, coreCol);
                if (sx > 0) g.FillSolidRect(sx - 1, sy, 1, 2, haloCol);
                if (sx + 2 < ts) g.FillSolidRect(sx + 2, sy, 1, 2, haloCol);
                if (sy > 0) g.FillSolidRect(sx, sy - 1, 2, 1, haloCol);
                if (sy + 2 < ts) g.FillSolidRect(sx, sy + 2, 2, 1, haloCol);
            }
        }
    });
}

function sdTileTexture(gr, w, h, tile) {
    const ts = sdTileSize;
    const pos = (typeof get_panel_global_pos === "function") ? get_panel_global_pos() : { x: 0, y: 0 };
    const ox = ((pos.x % ts) + ts) % ts;
    const oy = ((pos.y % ts) + ts) % ts;

    for (let y = -oy; y < h; y += ts) {
        const dstY = Math.max(0, y);
        const srcY = dstY - y;
        const dh = Math.min(ts - srcY, h - dstY);
        if (dh <= 0) continue;

        for (let x = -ox; x < w; x += ts) {
            const dstX = Math.max(0, x);
            const srcX = dstX - x;
            const dw = Math.min(ts - srcX, w - dstX);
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
    sdTileTexture(gr, w, h, sdGetTile(bgCol, accentCol, seed));
}

function draw_matte_overlay(gr, w, h, theme) {
    if (w <= 0 || h <= 0) return;
    const bgCol = (theme && theme.bg !== undefined) ? (theme.bg >>> 0) : 0xFF111113;
    const accentCol = (theme && theme.accent !== undefined) ? (theme.accent >>> 0) : 0xFFFF8C00;
    const seed = (theme && theme.effectSeed) || 0;
    sdTileTexture(gr, w, h, sdGetTile(bgCol, accentCol, seed));
}

function reset_matte_cache() {}

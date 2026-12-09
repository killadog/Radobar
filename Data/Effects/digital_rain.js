// @name.ru: Цифровой дождь / Матрица
// @name.en: Digital Rain / Matrix

const _drTileSize = 192;

function _drIsLightBg(bgCol) {
    const r = (bgCol >> 16) & 0xFF;
    const g = (bgCol >> 8) & 0xFF;
    const b = bgCol & 0xFF;
    return (0.299 * r + 0.587 * g + 0.114 * b) > 135;
}

function _drDrawGlyph(g, x, y, code, col) {
    const c = code & 7;
    if (c === 0) {
        g.FillSolidRect(x, y, 4, 1, col);
        g.FillSolidRect(x + 2, y + 1, 1, 4, col);
        g.FillSolidRect(x, y + 3, 2, 1, col);
    } else if (c === 1) {
        g.FillSolidRect(x + 1, y, 1, 5, col);
        g.FillSolidRect(x, y + 1, 4, 1, col);
        g.FillSolidRect(x + 3, y + 2, 1, 3, col);
    } else if (c === 2) {
        g.FillSolidRect(x, y, 4, 1, col);
        g.FillSolidRect(x, y + 2, 3, 1, col);
        g.FillSolidRect(x + 1, y + 4, 3, 1, col);
    } else if (c === 3) {
        g.FillSolidRect(x, y, 1, 4, col);
        g.FillSolidRect(x + 3, y, 1, 5, col);
        g.FillSolidRect(x + 1, y + 2, 2, 1, col);
    } else if (c === 4) {
        g.FillSolidRect(x + 1, y, 2, 1, col);
        g.FillSolidRect(x, y + 2, 4, 1, col);
        g.FillSolidRect(x + 1, y + 4, 2, 1, col);
    } else if (c === 5) {
        g.FillSolidRect(x, y, 3, 1, col);
        g.FillSolidRect(x + 2, y + 1, 1, 2, col);
        g.FillSolidRect(x, y + 3, 2, 2, col);
    } else if (c === 6) {
        g.FillSolidRect(x + 1, y, 1, 5, col);
        g.FillSolidRect(x + 3, y + 1, 1, 3, col);
    } else {
        g.FillSolidRect(x, y + 1, 4, 1, col);
        g.FillSolidRect(x + 1, y + 3, 3, 1, col);
    }
}

function _drGetTile(lightMode, accentCol, seed) {
    const acRgb = accentCol & 0x00FFFFFF;
    const s = (seed >>> 0) || 133799;
    const cacheName = "digital-rain-" + (lightMode ? "L-" : "D-") + acRgb + "-s" + s;

    return get_or_create_effect_tile(cacheName, _drTileSize, _drTileSize, function (g) {
        let st = s;
        function rnd() {
            st = (Math.imul(st, 1664525) + 1013904223) >>> 0;
            return st / 4294967296;
        }

        const ts = _drTileSize;
        const colW = 8;
        const rowH = 7;
        const cols = Math.floor(ts / colW);
        const rows = Math.floor(ts / rowH);

        const r = (acRgb >> 16) & 0xFF;
        const grn = (acRgb >> 8) & 0xFF;
        const b = acRgb & 0xFF;
        const headRgb = lightMode
            ? (((Math.round(r * 0.65)) << 16) | ((Math.round(grn * 0.65)) << 8) | Math.round(b * 0.65)) >>> 0
            : (((Math.min(255, Math.round(r + (255 - r) * 0.45))) << 16) |
               ((Math.min(255, Math.round(grn + (255 - grn) * 0.45))) << 8) |
               (Math.min(255, Math.round(b + (255 - b) * 0.45)))) >>> 0;

        for (let c = 0; c < cols; c++) {
            if (rnd() < 0.25) continue;

            const x = c * colW + 2;
            const streamsInCol = 1 + (rnd() > 0.55 ? 1 : 0);

            for (let sIdx = 0; sIdx < streamsInCol; sIdx++) {
                const headRow = Math.floor(rnd() * rows);
                const len = 5 + Math.floor(rnd() * 9);

                for (let k = 0; k < len; k++) {
                    const rr = (((headRow - k) % rows) + rows) % rows;
                    const y = rr * rowH + 1;
                    const fade = 1.0 - (k / len);
                    const glyphCode = Math.floor(rnd() * 8);

                    if (k === 0) {
                        const headA = lightMode ? 68 : 78;
                        _drDrawGlyph(g, x, y, glyphCode, ((headA << 24) | headRgb) >>> 0);
                    } else {
                        const maxTailA = lightMode ? 38 : 44;
                        const alpha = Math.max(5, Math.round(maxTailA * Math.pow(fade, 1.35)));
                        _drDrawGlyph(g, x, y, glyphCode, ((alpha << 24) | acRgb) >>> 0);
                    }
                }
            }
        }
    });
}

function draw_matte_bg(gr, w, h, theme) {
    if (w <= 0 || h <= 0) return;
    const bgCol = (theme && theme.bg !== undefined) ? (theme.bg >>> 0) : 0xFF111113;
    const accentCol = (theme && theme.accent !== undefined) ? (theme.accent >>> 0) : 0xFFFF8C00;
    const seed = (theme && theme.effectSeed) || 0;
    gr.FillSolidRect(0, 0, w, h, bgCol);
    draw_tiled_effect(gr, w, h, _drGetTile(_drIsLightBg(bgCol), accentCol, seed));
}

function draw_matte_overlay(gr, w, h, theme) {
    if (w <= 0 || h <= 0) return;
    const bgCol = (theme && theme.bg !== undefined) ? (theme.bg >>> 0) : 0xFF111113;
    const accentCol = (theme && theme.accent !== undefined) ? (theme.accent >>> 0) : 0xFFFF8C00;
    const seed = (theme && theme.effectSeed) || 0;
    draw_tiled_effect(gr, w, h, _drGetTile(_drIsLightBg(bgCol), accentCol, seed));
}

function reset_matte_cache() {}

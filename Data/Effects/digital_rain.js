// @name.ru: Цифровой дождь / Матрица
// @name.en: Digital Rain / Matrix

const _drTileSize = 192;
const _drTileCache = {};

function _drIsLightBg(bgCol) {
    const r = (bgCol >> 16) & 0xFF;
    const g = (bgCol >> 8) & 0xFF;
    const b = bgCol & 0xFF;
    return (0.299 * r + 0.587 * g + 0.114 * b) > 135;
}

function _drLcg(seed) {
    let s = (seed >>> 0) || 1;
    return function () {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return s / 4294967296;
    };
}

// Рисуем компактный псевдо-иероглиф 4x5 пикселей без медленного вызова GdiDrawText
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

function _drGetTile(lightMode, accentCol) {
    const acRgb = accentCol & 0x00FFFFFF;
    const key = (lightMode ? "L_" : "D_") + acRgb;
    if (_drTileCache[key]) return _drTileCache[key];

    const ts = _drTileSize;
    const bmp = gdi.CreateImage(ts, ts);
    const g = bmp.GetGraphics();

    const rnd = _drLcg(133799);
    const colW = 8;
    const rowH = 7;
    const cols = Math.floor(ts / colW);
    const rows = Math.floor(ts / rowH);

    // Чуть высветленный оттенок акцента для «головы» капли
    const r = (acRgb >> 16) & 0xFF;
    const grn = (acRgb >> 8) & 0xFF;
    const b = acRgb & 0xFF;
    const headRgb = lightMode
        ? (((Math.round(r * 0.65)) << 16) | ((Math.round(grn * 0.65)) << 8) | Math.round(b * 0.65)) >>> 0
        : (((Math.min(255, Math.round(r + (255 - r) * 0.45))) << 16) |
           ((Math.min(255, Math.round(grn + (255 - grn) * 0.45))) << 8) |
           (Math.min(255, Math.round(b + (255 - b) * 0.45)))) >>> 0;

    for (let c = 0; c < cols; c++) {
        // Пропускаем часть колонок, чтобы фон оставался воздушным и не рябил
        if (rnd() < 0.25) continue;

        const x = c * colW + 2;
        const streamsInCol = 1 + (rnd() > 0.55 ? 1 : 0);

        for (let s = 0; s < streamsInCol; s++) {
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

    bmp.ReleaseGraphics(g);
    _drTileCache[key] = bmp;
    return bmp;
}

function _drTileTexture(gr, w, h, tile) {
    const ts = _drTileSize;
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
    gr.FillSolidRect(0, 0, w, h, bgCol);
    _drTileTexture(gr, w, h, _drGetTile(_drIsLightBg(bgCol), accentCol));
}

function draw_matte_overlay(gr, w, h, theme) {
    if (w <= 0 || h <= 0) return;
    const bgCol = (theme && theme.bg !== undefined) ? (theme.bg >>> 0) : 0xFF111113;
    const accentCol = (theme && theme.accent !== undefined) ? (theme.accent >>> 0) : 0xFFFF8C00;
    _drTileTexture(gr, w, h, _drGetTile(_drIsLightBg(bgCol), accentCol));
}

function reset_matte_cache() {
    for (const k in _drTileCache) {
        if (_drTileCache[k] && typeof _drTileCache[k].Dispose === "function") {
            try { _drTileCache[k].Dispose(); } catch (e) {}
        }
        delete _drTileCache[k];
    }
}

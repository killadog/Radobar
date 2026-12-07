// @name.ru: Карбоновая микросетка
// @name.en: Carbon Mesh

const _cmTileSize = 64;
const _cmTileCache = {};

function _cmIsLightBg(bgCol) {
    const r = (bgCol >> 16) & 0xFF;
    const g = (bgCol >> 8) & 0xFF;
    const b = bgCol & 0xFF;
    return (0.299 * r + 0.587 * g + 0.114 * b) > 135;
}

function _cmGetTile(lightMode) {
    const key = lightMode ? "light" : "dark";
    if (_cmTileCache[key]) return _cmTileCache[key];

    const bmp = gdi.CreateImage(_cmTileSize, _cmTileSize);
    const g = bmp.GetGraphics();

    const step = 8;
    const hiAlpha = lightMode ? 14 : 18;
    const loAlpha = lightMode ? 22 : 28;
    const dotAlpha = lightMode ? 18 : 24;

    const hiCol = ((hiAlpha << 24) | 0xFFFFFF) >>> 0;
    const loCol = ((loAlpha << 24) | 0x000000) >>> 0;
    const dotCol = ((dotAlpha << 24) | 0x000000) >>> 0;

    for (let y = 0; y < _cmTileSize; y += step) {
        for (let x = 0; x < _cmTileSize; x += step) {
            g.FillSolidRect(x, y, 4, 2, hiCol);
            g.FillSolidRect(x, y + 2, 4, 2, loCol);

            g.FillSolidRect(x + 4, y + 4, 4, 2, hiCol);
            g.FillSolidRect(x + 4, y + 6, 4, 2, loCol);

            g.FillSolidRect(x + 4, y, 2, 4, loCol);
            g.FillSolidRect(x + 6, y, 2, 4, hiCol);

            g.FillSolidRect(x, y + 4, 2, 4, loCol);
            g.FillSolidRect(x + 2, y + 4, 2, 4, hiCol);

            g.FillSolidRect(x + 3, y + 3, 1, 1, dotCol);
            g.FillSolidRect(x + 7, y + 7, 1, 1, dotCol);
        }
    }

    bmp.ReleaseGraphics(g);
    _cmTileCache[key] = bmp;
    return bmp;
}

function _cmTileTexture(gr, w, h, tile) {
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
    gr.FillSolidRect(0, 0, w, h, bgCol);
    _cmTileTexture(gr, w, h, _cmGetTile(_cmIsLightBg(bgCol)));
}

function draw_matte_overlay(gr, w, h, theme) {
    if (w <= 0 || h <= 0) return;
    const bgCol = (theme && theme.bg !== undefined) ? (theme.bg >>> 0) : 0xFF111113;
    _cmTileTexture(gr, w, h, _cmGetTile(_cmIsLightBg(bgCol)));
}

function reset_matte_cache() {
    for (const k in _cmTileCache) {
        if (_cmTileCache[k] && typeof _cmTileCache[k].Dispose === "function") {
            try { _cmTileCache[k].Dispose(); } catch (e) {}
        }
        delete _cmTileCache[k];
    }
}

// @name.ru: Мягкое боке / Световые орбы
// @name.en: Soft Bokeh / Light Orbs

const _sbTileSize = 256;
const _sbTileCache = {};

function _sbIsLightBg(bgCol) {
    const r = (bgCol >> 16) & 0xFF;
    const g = (bgCol >> 8) & 0xFF;
    const b = bgCol & 0xFF;
    return (0.299 * r + 0.587 * g + 0.114 * b) > 135;
}

function _sbDrawWrappedOrb(g, ts, cx, cy, maxR, rgb, peakAlpha) {
    const steps = 10;
    for (let i = steps; i >= 1; i--) {
        const t = i / steps;
        const rad = Math.round(maxR * t);
        const alpha = Math.max(1, Math.round(peakAlpha * (1.0 - t * 0.72)));
        const col = ((alpha << 24) | rgb) >>> 0;
        for (let ox = -ts; ox <= ts; ox += ts) {
            for (let oy = -ts; oy <= ts; oy += ts) {
                const x = cx + ox - rad;
                const y = cy + oy - rad;
                if (x + rad * 2 > 0 && x < ts && y + rad * 2 > 0 && y < ts) {
                    g.FillEllipse(x, y, rad * 2, rad * 2, col);
                }
            }
        }
    }
}

function _sbGetTile(lightMode, accentCol) {
    const acRgb = accentCol & 0x00FFFFFF;
    const key = (lightMode ? "L_" : "D_") + acRgb;
    if (_sbTileCache[key]) return _sbTileCache[key];

    const ts = _sbTileSize;
    const bmp = gdi.CreateImage(ts, ts);
    const g = bmp.GetGraphics();
    g.SetSmoothingMode(4);

    // Сдвинутый дополнительный оттенок от акцентного для глубины
    const r = (acRgb >> 16) & 0xFF;
    const grn = (acRgb >> 8) & 0xFF;
    const b = acRgb & 0xFF;
    const secRgb = (((Math.min(255, Math.round(r * 0.7 + 50))) << 16) |
                    ((Math.min(255, Math.round(grn * 0.85 + 30))) << 8) |
                    (Math.min(255, Math.round(b * 0.7 + 60)))) >>> 0;

    const peakMain = lightMode ? 6 : 8;
    const peakSec = lightMode ? 5 : 6;

    _sbDrawWrappedOrb(g, ts, 56, 64, 78, acRgb, peakMain);
    _sbDrawWrappedOrb(g, ts, 192, 168, 86, acRgb, peakMain);
    _sbDrawWrappedOrb(g, ts, 168, 48, 64, secRgb, peakSec);
    _sbDrawWrappedOrb(g, ts, 68, 204, 70, secRgb, peakSec);

    // Лёгкое матовое зерно против бандинга градиентов
    let seed = 88417;
    const dots = 900;
    for (let i = 0; i < dots; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const gx = seed % ts;
        const gy = (seed >>> 10) % ts;
        const isLight = (seed & 0x80000000) !== 0;
        g.FillSolidRect(gx, gy, 1, 1, ((10 << 24) | (isLight ? 0xFFFFFF : 0x000000)) >>> 0);
    }

    bmp.ReleaseGraphics(g);
    _sbTileCache[key] = bmp;
    return bmp;
}

function _sbTileTexture(gr, w, h, tile) {
    const ts = _sbTileSize;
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
    _sbTileTexture(gr, w, h, _sbGetTile(_sbIsLightBg(bgCol), accentCol));
}

function draw_matte_overlay(gr, w, h, theme) {
    if (w <= 0 || h <= 0) return;
    const bgCol = (theme && theme.bg !== undefined) ? (theme.bg >>> 0) : 0xFF111113;
    const accentCol = (theme && theme.accent !== undefined) ? (theme.accent >>> 0) : 0xFFFF8C00;
    _sbTileTexture(gr, w, h, _sbGetTile(_sbIsLightBg(bgCol), accentCol));
}

function reset_matte_cache() {
    for (const k in _sbTileCache) {
        if (_sbTileCache[k] && typeof _sbTileCache[k].Dispose === "function") {
            try { _sbTileCache[k].Dispose(); } catch (e) {}
        }
        delete _sbTileCache[k];
    }
}

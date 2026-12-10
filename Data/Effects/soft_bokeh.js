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

function _sbDrawTileToGraphics(g, ts, lightMode, acRgb, seed) {
    g.SetSmoothingMode(4);

    let st = (seed >>> 0) || 88417;
    function rnd() {
        st = (Math.imul(st, 1664525) + 1013904223) >>> 0;
        return st / 4294967296;
    }

    // Сдвинутый дополнительный оттенок от акцентного для глубины
    const r = (acRgb >> 16) & 0xFF;
    const grn = (acRgb >> 8) & 0xFF;
    const b = acRgb & 0xFF;
    const secRgb = (((Math.min(255, Math.round(r * 0.7 + 50))) << 16) |
                    ((Math.min(255, Math.round(grn * 0.85 + 30))) << 8) |
                    (Math.min(255, Math.round(b * 0.7 + 60)))) >>> 0;

    const peakMain = lightMode ? 6 : 8;
    const peakSec = lightMode ? 5 : 6;

    // 4 орба со случайным смещением и радиусом от effectSeed (равномерно по сетке 2x2)
    const cells = [
        { qx: 0.25, qy: 0.25, isMain: true },
        { qx: 0.75, qy: 0.70, isMain: true },
        { qx: 0.72, qy: 0.22, isMain: false },
        { qx: 0.28, qy: 0.78, isMain: false }
    ];

    for (let i = 0; i < cells.length; i++) {
        const c = cells[i];
        const cx = ((c.qx + (rnd() - 0.5) * 0.34 + 1.0) % 1.0) * ts;
        const cy = ((c.qy + (rnd() - 0.5) * 0.34 + 1.0) % 1.0) * ts;
        const maxR = c.isMain
            ? Math.round(68 + rnd() * 24)
            : Math.round(58 + rnd() * 20);
        const rgb = c.isMain ? acRgb : secRgb;
        const peak = c.isMain ? peakMain : peakSec;
        _sbDrawWrappedOrb(g, ts, cx, cy, maxR, rgb, peak);
    }

    // Лёгкое матовое зерно против бандинга градиентов
    const dots = 900;
    for (let i = 0; i < dots; i++) {
        st = (Math.imul(st, 1664525) + 1013904223) >>> 0;
        const gx = st % ts;
        const gy = (st >>> 10) % ts;
        const isLight = (st & 0x80000000) !== 0;
        g.FillSolidRect(gx, gy, 1, 1, ((10 << 24) | (isLight ? 0xFFFFFF : 0x000000)) >>> 0);
    }
}

function _sbGetTile(lightMode, accentCol, seed) {
    const acRgb = accentCol & 0x00FFFFFF;
    const s = (seed >>> 0) || 88417;
    const ts = _sbTileSize;
    const key = "soft_bokeh_" + (lightMode ? "L_" : "D_") + acRgb + "_s" + s;
    if (typeof get_or_create_effect_tile === "function") {
        return get_or_create_effect_tile(key, ts, ts, (g) => {
            _sbDrawTileToGraphics(g, ts, lightMode, acRgb, s);
        });
    }
    if (!_sbTileCache[key]) {
        const bmp = gdi.CreateImage(ts, ts);
        const g = bmp.GetGraphics();
        _sbDrawTileToGraphics(g, ts, lightMode, acRgb, s);
        bmp.ReleaseGraphics(g);
        _sbTileCache[key] = bmp;
    }
    return _sbTileCache[key];
}

function _sbTileTexture(gr, w, h, tile) {
    if (typeof draw_tiled_effect === "function") {
        draw_tiled_effect(gr, w, h, tile);
        return;
    }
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
    const seed = (theme && theme.effectSeed) || 0;
    gr.FillSolidRect(0, 0, w, h, bgCol);
    _sbTileTexture(gr, w, h, _sbGetTile(_sbIsLightBg(bgCol), accentCol, seed));
}

function draw_matte_overlay(gr, w, h, theme) {
    if (w <= 0 || h <= 0) return;
    const bgCol = (theme && theme.bg !== undefined) ? (theme.bg >>> 0) : 0xFF111113;
    const accentCol = (theme && theme.accent !== undefined) ? (theme.accent >>> 0) : 0xFFFF8C00;
    const seed = (theme && theme.effectSeed) || 0;
    _sbTileTexture(gr, w, h, _sbGetTile(_sbIsLightBg(bgCol), accentCol, seed));
}

function reset_matte_cache() {
    for (const k in _sbTileCache) {
        if (_sbTileCache[k] && typeof _sbTileCache[k].Dispose === "function") {
            try { _sbTileCache[k].Dispose(); } catch (e) {}
        }
        delete _sbTileCache[k];
    }
}

// @name.ru: Световые волны / Аврора
// @name.en: Aurora Light Waves

const _awTileSize = 256;
const _awTileCache = {};

function _awIsLightBg(bgCol) {
    const r = (bgCol >> 16) & 0xFF;
    const g = (bgCol >> 8) & 0xFF;
    const b = bgCol & 0xFF;
    return (0.299 * r + 0.587 * g + 0.114 * b) > 135;
}

function _awDrawWaveBand(g, ts, baseX, amp, phase, widthHalf, rgb, peakAlpha) {
    const steps = 6;
    const segs = 16;
    const stepY = ts / segs;
    const twoPi = Math.PI * 2.0;

    for (let l = steps; l >= 1; l--) {
        const t = l / steps;
        const hw = widthHalf * t;
        const alpha = Math.max(1, Math.round(peakAlpha * (1.0 - t * 0.65)));
        const col = ((alpha << 24) | rgb) >>> 0;

        const leftPts = [];
        const rightPts = [];
        for (let s = 0; s <= segs; s++) {
            const y = s * stepY;
            const cx = baseX + Math.sin((s / segs) * twoPi + phase) * amp;
            leftPts.push([cx - hw, y]);
            rightPts.push([cx + hw, y]);
        }

        const poly = [];
        for (let s = 0; s <= segs; s++) poly.push(leftPts[s][0], leftPts[s][1]);
        for (let s = segs; s >= 0; s--) poly.push(rightPts[s][0], rightPts[s][1]);

        for (let ox = -ts; ox <= ts; ox += ts) {
            const shifted = new Array(poly.length);
            for (let k = 0; k < poly.length; k += 2) {
                shifted[k] = poly[k] + ox;
                shifted[k + 1] = poly[k + 1];
            }
            g.FillPolygon(col, 0, shifted);
        }
    }
}

function _awGetTile(lightMode, accentCol) {
    const acRgb = accentCol & 0x00FFFFFF;
    const key = (lightMode ? "L_" : "D_") + acRgb;
    if (_awTileCache[key]) return _awTileCache[key];

    const ts = _awTileSize;
    const bmp = gdi.CreateImage(ts, ts);
    const g = bmp.GetGraphics();
    g.SetSmoothingMode(4);

    const r = (acRgb >> 16) & 0xFF;
    const grn = (acRgb >> 8) & 0xFF;
    const b = acRgb & 0xFF;

    const altRgb = (((Math.min(255, Math.round(r * 0.65 + 45))) << 16) |
                    ((Math.min(255, Math.round(grn * 0.8 + 40))) << 8) |
                    (Math.min(255, Math.round(b * 0.75 + 65)))) >>> 0;

    const peakMain = lightMode ? 6 : 8;
    const peakAlt = lightMode ? 5 : 7;

    _awDrawWaveBand(g, ts, ts * 0.30, 38, 0.0, 46, acRgb, peakMain);
    _awDrawWaveBand(g, ts, ts * 0.76, 34, 2.1, 42, altRgb, peakAlt);

    let seed = 31907;
    const dots = 700;
    for (let i = 0; i < dots; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const gx = seed % ts;
        const gy = (seed >>> 10) % ts;
        const isLight = (seed & 0x80000000) !== 0;
        g.FillSolidRect(gx, gy, 1, 1, ((9 << 24) | (isLight ? 0xFFFFFF : 0x000000)) >>> 0);
    }

    bmp.ReleaseGraphics(g);
    _awTileCache[key] = bmp;
    return bmp;
}

function _awTileTexture(gr, w, h, tile) {
    const ts = _awTileSize;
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
    _awTileTexture(gr, w, h, _awGetTile(_awIsLightBg(bgCol), accentCol));
}

function draw_matte_overlay(gr, w, h, theme) {
    if (w <= 0 || h <= 0) return;
    const bgCol = (theme && theme.bg !== undefined) ? (theme.bg >>> 0) : 0xFF111113;
    const accentCol = (theme && theme.accent !== undefined) ? (theme.accent >>> 0) : 0xFFFF8C00;
    _awTileTexture(gr, w, h, _awGetTile(_awIsLightBg(bgCol), accentCol));
}

function reset_matte_cache() {
    for (const k in _awTileCache) {
        if (_awTileCache[k] && typeof _awTileCache[k].Dispose === "function") {
            try { _awTileCache[k].Dispose(); } catch (e) {}
        }
        delete _awTileCache[k];
    }
}

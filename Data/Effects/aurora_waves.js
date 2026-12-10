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
    const segs = 24;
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

function _awDrawTileToGraphics(g, ts, lightMode, acRgb, s) {
    g.SetSmoothingMode(4);

    let st = s;
    function rnd() {
        st = (Math.imul(st, 1664525) + 1013904223) >>> 0;
        return st / 4294967296;
    }

    const r = (acRgb >> 16) & 0xFF;
    const grn = (acRgb >> 8) & 0xFF;
    const b = acRgb & 0xFF;

    const altRgb = (((Math.min(255, Math.round(r * 0.65 + 45))) << 16) |
                    ((Math.min(255, Math.round(grn * 0.8 + 40))) << 8) |
                    (Math.min(255, Math.round(b * 0.75 + 65)))) >>> 0;

    const peakMain = lightMode ? 6 : 8;
    const peakAlt = lightMode ? 5 : 7;

    const shiftX = rnd() * ts;
    const pos1 = (ts * 0.25 + shiftX) % ts;
    const pos2 = (ts * 0.75 + shiftX) % ts;
    const amp = 28 + rnd() * 14;
    const phase = rnd() * Math.PI * 2;

    _awDrawWaveBand(g, ts, pos1, amp, phase, 42, acRgb, peakMain);
    _awDrawWaveBand(g, ts, pos2, amp, phase + 0.5, 38, altRgb, peakAlt);

    const dots = 700;
    for (let i = 0; i < dots; i++) {
        st = (Math.imul(st, 1664525) + 1013904223) >>> 0;
        const gx = st % ts;
        const gy = (st >>> 10) % ts;
        const isLight = (st & 0x80000000) !== 0;
        g.FillSolidRect(gx, gy, 1, 1, ((9 << 24) | (isLight ? 0xFFFFFF : 0x000000)) >>> 0);
    }
}

function _awGetTile(lightMode, accentCol, seed) {
    const acRgb = accentCol & 0x00FFFFFF;
    const s = (seed >>> 0) || 31907;
    const ts = _awTileSize;
    const key = "aurora_waves_" + (lightMode ? "L_" : "D_") + acRgb + "_s" + s;

    if (typeof get_or_create_effect_tile === "function") {
        return get_or_create_effect_tile(key, ts, ts, (g) => {
            _awDrawTileToGraphics(g, ts, lightMode, acRgb, s);
        });
    }

    if (_awTileCache[key]) return _awTileCache[key];

    const keys = Object.keys(_awTileCache);
    if (keys.length >= 6) {
        for (let k = 0; k < keys.length; k++) {
            try { _awTileCache[keys[k]].Dispose(); } catch (e) {}
            delete _awTileCache[keys[k]];
        }
    }

    const bmp = gdi.CreateImage(ts, ts);
    const g = bmp.GetGraphics();
    _awDrawTileToGraphics(g, ts, lightMode, acRgb, s);
    bmp.ReleaseGraphics(g);
    _awTileCache[key] = bmp;
    return bmp;
}

function draw_matte_bg(gr, w, h, theme) {
    if (w <= 0 || h <= 0) return;
    const bgCol = (theme && theme.bg !== undefined) ? (theme.bg >>> 0) : 0xFF111113;
    const accentCol = (theme && theme.accent !== undefined) ? (theme.accent >>> 0) : 0xFFFF8C00;
    const seed = (theme && theme.effectSeed) || 0;
    gr.FillSolidRect(0, 0, w, h, bgCol);
    draw_tiled_effect(gr, w, h, _awGetTile(_awIsLightBg(bgCol), accentCol, seed));
}

function draw_matte_overlay(gr, w, h, theme) {
    if (w <= 0 || h <= 0) return;
    const bgCol = (theme && theme.bg !== undefined) ? (theme.bg >>> 0) : 0xFF111113;
    const accentCol = (theme && theme.accent !== undefined) ? (theme.accent >>> 0) : 0xFFFF8C00;
    const seed = (theme && theme.effectSeed) || 0;
    draw_tiled_effect(gr, w, h, _awGetTile(_awIsLightBg(bgCol), accentCol, seed));
}

function reset_matte_cache() {
    for (const k in _awTileCache) {
        if (_awTileCache[k] && typeof _awTileCache[k].Dispose === "function") {
            try { _awTileCache[k].Dispose(); } catch (e) {}
        }
        delete _awTileCache[k];
    }
}

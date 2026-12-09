// @name.ru: Шёлковые волны
// @name.en: Silk Waves

const swTileSize = 384;

function swIsLightBg(bgCol) {
    const r = (bgCol >> 16) & 0xFF;
    const g = (bgCol >> 8) & 0xFF;
    const b = bgCol & 0xFF;
    return (0.299 * r + 0.587 * g + 0.114 * b) > 135;
}

function swDrawSilkVeil(g, ts, centerY, ampA, ampB, phaseA, phaseB, widthHalf, rgb, peakAlpha, lightMode) {
    const segs = 24;
    const stepX = ts / segs;
    const twoPi = Math.PI * 2.0;
    const steps = 4;

    const topHw = new Float32Array(segs + 1);
    const botHw = new Float32Array(segs + 1);
    const midY = new Float32Array(segs + 1);

    for (let s = 0; s <= segs; s++) {
        const u = (s / segs) * twoPi;
        const cy = centerY + Math.sin(u + phaseA) * ampA + Math.cos(u * 2.0 + phaseB) * ampB;
        const pinch = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(u + phaseB * 1.3));
        midY[s] = cy;
        topHw[s] = widthHalf * pinch;
        botHw[s] = widthHalf * (0.55 + 0.45 * (1.0 - pinch));
    }

    for (let l = steps; l >= 1; l--) {
        const k = l / steps;
        const alpha = Math.max(1, Math.round(peakAlpha * (1.0 - k * 0.65)));
        const col = ((alpha << 24) | rgb) >>> 0;

        const poly = new Array((segs + 1) * 4);
        let pIdx = 0;
        for (let s = 0; s <= segs; s++) {
            poly[pIdx++] = s * stepX;
            poly[pIdx++] = midY[s] - topHw[s] * k;
        }
        for (let s = segs; s >= 0; s--) {
            poly[pIdx++] = s * stepX;
            poly[pIdx++] = midY[s] + botHw[s] * k;
        }

        for (let oy = -ts; oy <= ts; oy += ts) {
            const shifted = new Array(poly.length);
            for (let idx = 0; idx < poly.length; idx += 2) {
                shifted[idx] = poly[idx];
                shifted[idx + 1] = poly[idx + 1] + oy;
            }
            g.FillPolygon(col, 0, shifted);
        }
    }

    const edgeAlpha = Math.max(5, Math.round(peakAlpha * (lightMode ? 2.2 : 2.8)));
    const edgeCol = ((edgeAlpha << 24) | rgb) >>> 0;
    for (let oy = -ts; oy <= ts; oy += ts) {
        for (let s = 0; s < segs; s++) {
            const x1 = s * stepX;
            const y1 = midY[s] + oy;
            const x2 = (s + 1) * stepX;
            const y2 = midY[s + 1] + oy;
            if ((y1 >= -4 && y1 <= ts + 4) || (y2 >= -4 && y2 <= ts + 4)) {
                g.DrawLine(x1, y1, x2, y2, 1.05, edgeCol);
            }
        }
    }
}

function swGetTile(bgCol, accentCol, seed) {
    const lightMode = swIsLightBg(bgCol);
    const acRgb = accentCol & 0x00FFFFFF;
    const s = seed || 0;
    const cacheName = "silk-waves-v7-" + (lightMode ? "L-" : "D-") + acRgb + "-s" + s;

    return get_or_create_effect_tile(cacheName, swTileSize, swTileSize, function (g, ts) {
        g.SetSmoothingMode(4);
        let st = (s >>> 0) || 555333;
        function rnd() {
            st = (Math.imul(st, 1664525) + 1013904223) >>> 0;
            return st / 4294967296;
        }

        const baseRgb = lightMode ? 0x000000 : 0xFFFFFF;
        const twoPi = Math.PI * 2.0;

        const p1 = rnd() * twoPi;
        const p2 = rnd() * twoPi;
        const p3 = rnd() * twoPi;
        const shiftY = rnd() * ts;

        swDrawSilkVeil(g, ts, (ts * 0.16 + shiftY) % ts, 24, 9, p1, p2, 36, acRgb, lightMode ? 5 : 7, lightMode);
        swDrawSilkVeil(g, ts, (ts * 0.50 + shiftY) % ts, 18, 11, p2 + 1.4, p3, 28, baseRgb, lightMode ? 4 : 5, lightMode);
        swDrawSilkVeil(g, ts, (ts * 0.84 + shiftY) % ts, 26, 8, p3 + 2.5, p1, 32, acRgb, lightMode ? 4 : 6, lightMode);
    });
}

function draw_matte_bg(gr, w, h, theme) {
    if (w <= 0 || h <= 0) return;
    const bgCol = (theme && theme.bg !== undefined) ? (theme.bg >>> 0) : 0xFF111113;
    const accentCol = (theme && theme.accent !== undefined) ? (theme.accent >>> 0) : 0xFFFF8C00;
    const seed = (theme && theme.effectSeed) || 0;
    gr.FillSolidRect(0, 0, w, h, bgCol);
    draw_tiled_effect(gr, w, h, swGetTile(bgCol, accentCol, seed));
}

function draw_matte_overlay(gr, w, h, theme) {
    if (w <= 0 || h <= 0) return;
    const bgCol = (theme && theme.bg !== undefined) ? (theme.bg >>> 0) : 0xFF111113;
    const accentCol = (theme && theme.accent !== undefined) ? (theme.accent >>> 0) : 0xFFFF8C00;
    const seed = (theme && theme.effectSeed) || 0;
    draw_tiled_effect(gr, w, h, swGetTile(bgCol, accentCol, seed));
}

function reset_matte_cache() {}

// @name.ru: Гексагональные соты (бесшовные)
// @name.en: Hexagonal Honeycomb (seamless)

const _hgRadius = 14;
const _hgTileCache = {};

function _hgLcg(seed) {
    let s = (seed >>> 0) || 1;
    return function () {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return s / 4294967296;
    };
}

function _hgIsLightBg(bgCol) {
    const r = (bgCol >> 16) & 0xFF;
    const g = (bgCol >> 8) & 0xFF;
    const b = bgCol & 0xFF;
    return (0.299 * r + 0.587 * g + 0.114 * b) > 135;
}

function _hgGetTile(lightMode, accentCol) {
    const acRgb = accentCol & 0x00FFFFFF;
    const key = (lightMode ? "L_" : "D_") + acRgb;
    if (_hgTileCache[key]) return _hgTileCache[key];

    const r = _hgRadius;
    const dx = r * 1.5;
    const dy = r * Math.sqrt(3);

    const cols = 6;
    const rows = 4;
    const tileW = Math.round(cols * dx);
    const tileH = Math.round(rows * dy);

    const bmp = gdi.CreateImage(tileW, tileH);
    const g = bmp.GetGraphics();
    g.SetSmoothingMode(4);

    const rnd = _hgLcg(77319);
    const borderHi = ((lightMode ? 18 : 22) << 24 | 0xFFFFFF) >>> 0;
    const borderLo = ((lightMode ? 24 : 34) << 24 | 0x000000) >>> 0;

    const vx = [];
    const vy = [];
    for (let k = 0; k < 6; k++) {
        const ang = (Math.PI / 3) * k;
        vx.push(Math.cos(ang) * (r - 0.8));
        vy.push(Math.sin(ang) * (r - 0.8));
    }

    for (let col = -1; col <= cols + 1; col++) {
        const cx = col * dx;
        const yOffset = (col & 1) ? (dy * 0.5) : 0;

        for (let row = -1; row <= rows + 1; row++) {
            const cy = row * dy + yOffset;

            const wrapCol = ((col % cols) + cols) % cols;
            const wrapRow = ((row % rows) + rows) % rows;
            const cellHash = ((wrapCol * 73856093) ^ (wrapRow * 19349663)) >>> 0;
            const roll = ((cellHash % 1000) / 1000);

            if (roll < 0.22) {
                const intensity = 1.0 - (roll / 0.22);
                const maxA = lightMode ? 26 : 32;
                const alpha = Math.max(6, Math.round(6 + intensity * maxA));
                const fillCol = ((alpha << 24) | acRgb) >>> 0;

                const poly = [];
                for (let k = 0; k < 6; k++) {
                    poly.push(cx + vx[k], cy + vy[k]);
                }
                g.FillPolygon(fillCol, 0, poly);
            }

            for (let k = 0; k < 6; k++) {
                const next = (k + 1) % 6;
                const x1 = cx + vx[k];
                const y1 = cy + vy[k];
                const x2 = cx + vx[next];
                const y2 = cy + vy[next];
                const isTopEdge = (k === 3 || k === 4);
                g.DrawLine(x1, y1, x2, y2, 1, isTopEdge ? borderHi : borderLo);
            }
        }
    }

    const grainCount = Math.round((tileW * tileH) * 0.015);
    for (let i = 0; i < grainCount; i++) {
        const gx = Math.floor(rnd() * tileW);
        const gy = Math.floor(rnd() * tileH);
        const isLightDot = rnd() > 0.5;
        const dotCol = ((10 << 24) | (isLightDot ? 0xFFFFFF : 0x000000)) >>> 0;
        g.FillSolidRect(gx, gy, 1, 1, dotCol);
    }

    bmp.ReleaseGraphics(g);
    _hgTileCache[key] = bmp;
    return bmp;
}

function _hgTileTexture(gr, w, h, tile) {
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
    gr.FillSolidRect(0, 0, w, h, bgCol);
    _hgTileTexture(gr, w, h, _hgGetTile(_hgIsLightBg(bgCol), accentCol));
}

function draw_matte_overlay(gr, w, h, theme) {
    if (w <= 0 || h <= 0) return;
    const bgCol = (theme && theme.bg !== undefined) ? (theme.bg >>> 0) : 0xFF111113;
    const accentCol = (theme && theme.accent !== undefined) ? (theme.accent >>> 0) : 0xFFFF8C00;
    _hgTileTexture(gr, w, h, _hgGetTile(_hgIsLightBg(bgCol), accentCol));
}

function reset_matte_cache() {
    for (const k in _hgTileCache) {
        if (_hgTileCache[k] && typeof _hgTileCache[k].Dispose === "function") {
            try { _hgTileCache[k].Dispose(); } catch (e) {}
        }
        delete _hgTileCache[k];
    }
}

// @name.ru: Топография / Изолинии
// @name.en: Topography / Contour Lines

const tpTileSize = 288;

function tpIsLightBg(bgCol) {
    const r = (bgCol >> 16) & 0xFF;
    const g = (bgCol >> 8) & 0xFF;
    const b = bgCol & 0xFF;
    return (0.299 * r + 0.587 * g + 0.114 * b) > 135;
}

function tpBuildGeometry(seed) {
    const ts = tpTileSize;
    const step = 12;
    const cols = ts / step;
    const rows = ts / step;
    const grid = new Float32Array((cols + 1) * (rows + 1));
    const twoPi = Math.PI * 2.0;

    let s = (seed >>> 0) || 1;
    function rnd() {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return s / 4294967296;
    }

    const dirX = rnd() < 0.5 ? 1 : -1;
    const dirY = rnd() < 0.5 ? 1 : -1;
    const shiftU = rnd() * twoPi;
    const shiftV = rnd() * twoPi;

    for (let j = 0; j <= rows; j++) {
        const v = (((j % rows) / rows) * twoPi) * dirY + shiftV;
        for (let i = 0; i <= cols; i++) {
            const u = (((i % cols) / cols) * twoPi) * dirX + shiftU;
            const h1 = Math.sin(u + 0.4 * Math.sin(v));
            const h2 = Math.cos(v + 0.5 * Math.cos(u * 2.0));
            const h3 = 0.55 * Math.sin(u * 2.0 - v + 0.3 * Math.sin(u + v));
            const h4 = 0.35 * Math.cos(u * 3.0 + v * 2.0);
            grid[j * (cols + 1) + i] = (h1 + h2 + h3 + h4) * 0.32;
        }
    }

    const levels = [-0.55, -0.26, 0.0, 0.26, 0.55];
    const normalSegs = [];
    const accentSegs = [];

    for (let l = 0; l < levels.length; l++) {
        const thr = levels[l];
        const target = (l === 1 || l === 3) ? accentSegs : normalSegs;

        for (let j = 0; j < rows; j++) {
            const y0 = j * step;
            const y1 = y0 + step;
            const rowOff = j * (cols + 1);
            const nextRowOff = (j + 1) * (cols + 1);

            for (let i = 0; i < cols; i++) {
                const x0 = i * step;
                const x1 = x0 + step;

                const v0 = grid[rowOff + i];
                const v1 = grid[rowOff + i + 1];
                const v2 = grid[nextRowOff + i + 1];
                const v3 = grid[nextRowOff + i];

                let mask = 0;
                if (v0 >= thr) mask |= 1;
                if (v1 >= thr) mask |= 2;
                if (v2 >= thr) mask |= 4;
                if (v3 >= thr) mask |= 8;

                if (mask === 0 || mask === 15) continue;

                const tTop = (thr - v0) / ((v1 - v0) || 1e-6);
                const tRight = (thr - v1) / ((v2 - v1) || 1e-6);
                const tBot = (thr - v3) / ((v2 - v3) || 1e-6);
                const tLeft = (thr - v0) / ((v3 - v0) || 1e-6);

                const pTopX = x0 + Math.max(0, Math.min(1, tTop)) * step;
                const pRightY = y0 + Math.max(0, Math.min(1, tRight)) * step;
                const pBotX = x0 + Math.max(0, Math.min(1, tBot)) * step;
                const pLeftY = y0 + Math.max(0, Math.min(1, tLeft)) * step;

                switch (mask) {
                    case 1: case 14: target.push(x0, pLeftY, pTopX, y0); break;
                    case 2: case 13: target.push(pTopX, y0, x1, pRightY); break;
                    case 3: case 12: target.push(x0, pLeftY, x1, pRightY); break;
                    case 4: case 11: target.push(x1, pRightY, pBotX, y1); break;
                    case 5:
                        target.push(x0, pLeftY, pTopX, y0);
                        target.push(x1, pRightY, pBotX, y1);
                        break;
                    case 6: case 9: target.push(pTopX, y0, pBotX, y1); break;
                    case 7: case 8: target.push(x0, pLeftY, pBotX, y1); break;
                    case 10:
                        target.push(pTopX, y0, x1, pRightY);
                        target.push(x0, pLeftY, pBotX, y1);
                        break;
                }
            }
        }
    }

    return { normal: normalSegs, accent: accentSegs };
}

function tpGetTile(bgCol, accentCol, seed) {
    const lightMode = tpIsLightBg(bgCol);
    const acRgb = accentCol & 0x00FFFFFF;
    const s = seed || 0;
    const cacheName = "topo-lines-" + (lightMode ? "L-" : "D-") + acRgb + "-s" + s;

    return get_or_create_effect_tile(cacheName, tpTileSize, tpTileSize, function (g) {
        const geom = tpBuildGeometry(s);
        const baseLineCol = lightMode ? ((22 << 24) | 0x000000) >>> 0 : ((24 << 24) | 0xFFFFFF) >>> 0;
        const accentLineCol = ((lightMode ? 52 : 58) << 24 | acRgb) >>> 0;

        const nSegs = geom.normal;
        for (let i = 0; i < nSegs.length; i += 4) {
            g.DrawLine(nSegs[i], nSegs[i + 1], nSegs[i + 2], nSegs[i + 3], 1.0, baseLineCol);
        }

        const aSegs = geom.accent;
        for (let i = 0; i < aSegs.length; i += 4) {
            g.DrawLine(aSegs[i], aSegs[i + 1], aSegs[i + 2], aSegs[i + 3], 1.35, accentLineCol);
        }
    });
}

function tpTileTexture(gr, w, h, tile) {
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
    const seed = (theme && theme.effectSeed) || 0;
    gr.FillSolidRect(0, 0, w, h, bgCol);
    tpTileTexture(gr, w, h, tpGetTile(bgCol, accentCol, seed));
}

function draw_matte_overlay(gr, w, h, theme) {
    if (w <= 0 || h <= 0) return;
    const bgCol = (theme && theme.bg !== undefined) ? (theme.bg >>> 0) : 0xFF111113;
    const accentCol = (theme && theme.accent !== undefined) ? (theme.accent >>> 0) : 0xFFFF8C00;
    const seed = (theme && theme.effectSeed) || 0;
    tpTileTexture(gr, w, h, tpGetTile(bgCol, accentCol, seed));
}

function reset_matte_cache() {}

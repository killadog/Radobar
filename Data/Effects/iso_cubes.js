// @name.ru: Изометрические кубы
// @name.en: Isometric Cubes

function icIsLightBg(bgCol) {
    const r = (bgCol >> 16) & 0xFF;
    const g = (bgCol >> 8) & 0xFF;
    const b = bgCol & 0xFF;
    return (0.299 * r + 0.587 * g + 0.114 * b) > 135;
}

function icGetTile(bgCol, accentCol, seed) {
    const lightMode = icIsLightBg(bgCol);
    const acRgb = accentCol & 0x00FFFFFF;
    const s = seed || 0;
    const cacheName = "iso-cubes-v4-" + (lightMode ? "L-" : "D-") + acRgb + "-s" + s;

    // Чётные целые размеры для стыковки без субпиксельных щелей
    const r = 24;
    const halfW = 21;
    const halfR = 12;
    const dx = halfW * 2;
    const dy = r + halfR;
    const cols = 8;
    const rows = 8;
    const tileW = cols * dx;
    const tileH = rows * dy;

    return get_or_create_effect_tile(cacheName, tileW, tileH, function (g) {
        // Рисуем в 2x разрешении для идеального сглаживания диагональных граней
        const ss = 2;
        const bigW = tileW * ss;
        const bigH = tileH * ss;
        const bigBmp = gdi.CreateImage(bigW, bigH);
        const bg = bigBmp.GetGraphics();
        bg.SetSmoothingMode(4);

        let st = (s >>> 0) || 418923;
        function rnd() {
            st = (Math.imul(st, 1664525) + 1013904223) >>> 0;
            return st / 4294967296;
        }

        const topFaceCol   = ((lightMode ? 14 : 11) << 24 | 0xFFFFFF) >>> 0;
        const leftFaceCol  = ((lightMode ? 5  : 5)  << 24 | 0x000000) >>> 0;
        const rightFaceCol = ((lightMode ? 16 : 23) << 24 | 0x000000) >>> 0;

        const edgeTopHi    = ((lightMode ? 20 : 20) << 24 | 0xFFFFFF) >>> 0;
        const edgeCenter   = ((lightMode ? 14 : 14) << 24 | 0xFFFFFF) >>> 0;
        const edgeShadow   = ((lightMode ? 22 : 30) << 24 | 0x000000) >>> 0;

        const rS = r * ss;
        const hwS = halfW * ss;
        const hrS = halfR * ss;
        const dxS = dx * ss;
        const dyS = dy * ss;

        const rollGrid = new Float32Array(cols * rows);
        const shadeGrid = new Float32Array(cols * rows);
        for (let i = 0; i < rollGrid.length; i++) {
            rollGrid[i] = rnd();
            shadeGrid[i] = rnd();
        }

        for (let row = -1; row <= rows + 1; row++) {
            const cy = row * dyS;
            const xShift = (row & 1) ? hwS : 0;

            for (let col = -1; col <= cols + 1; col++) {
                const cx = col * dxS + xShift;

                const wrapCol = ((col % cols) + cols) % cols;
                const wrapRow = ((row % rows) + rows) % rows;
                const cellIdx = wrapRow * cols + wrapCol;
                const roll = rollGrid[cellIdx];
                const shade = shadeGrid[cellIdx];

                const xTop = cx,       yTop = cy - rS;
                const xTR  = cx + hwS, yTR  = cy - hrS;
                const xBR  = cx + hwS, yBR  = cy + hrS;
                const xBot = cx,       yBot = cy + rS;
                const xBL  = cx - hwS, yBL  = cy + hrS;
                const xTL  = cx - hwS, yTL  = cy - hrS;

                // 3 основные грани
                bg.FillPolygon(topFaceCol, 0, [xTop, yTop, xTR, yTR, cx, cy, xTL, yTL]);
                bg.FillPolygon(leftFaceCol, 0, [xTL, yTL, cx, cy, xBot, yBot, xBL, yBL]);
                bg.FillPolygon(rightFaceCol, 0, [cx, cy, xTR, yTR, xBR, yBR, xBot, yBot]);

                // Вариация глубины рельефа
                if (shade < 0.25) {
                    const liftA = lightMode ? 8 : 7;
                    bg.FillPolygon(((liftA << 24) | 0xFFFFFF) >>> 0, 0, [xTop, yTop, xTR, yTR, cx, cy, xTL, yTL]);
                } else if (shade > 0.78) {
                    const sinkA = lightMode ? 10 : 14;
                    bg.FillPolygon(((sinkA << 24) | 0x000000) >>> 0, 0, [xTop, yTop, xTR, yTR, cx, cy, xTL, yTL]);
                }

                // Акцентные грани
                if (roll < 0.07) {
                    const acTopA = lightMode ? 28 : 36;
                    const acEdgeA = lightMode ? 55 : 70;
                    bg.FillPolygon(((acTopA << 24) | acRgb) >>> 0, 0, [xTop, yTop, xTR, yTR, cx, cy, xTL, yTL]);
                    const acEdge = ((acEdgeA << 24) | acRgb) >>> 0;
                    bg.DrawLine(xTL, yTL, xTop, yTop, 1.5, acEdge);
                    bg.DrawLine(xTop, yTop, xTR, yTR, 1.5, acEdge);
                } else if (roll < 0.14) {
                    const acSideA = lightMode ? 22 : 28;
                    bg.FillPolygon(((acSideA << 24) | acRgb) >>> 0, 0, [xTL, yTL, cx, cy, xBot, yBot, xBL, yBL]);
                }

                // Плавные стыки граней
                bg.DrawLine(xTL, yTL, xTop, yTop, 1.5, edgeTopHi);
                bg.DrawLine(xTop, yTop, xTR, yTR, 1.5, edgeTopHi);
                bg.DrawLine(xTL, yTL, cx, cy, 1.5, edgeCenter);
                bg.DrawLine(cx, cy, xTR, yTR, 1.5, edgeShadow);
                bg.DrawLine(cx, cy, xBot, yBot, 1.5, edgeShadow);
            }
        }

        bigBmp.ReleaseGraphics(bg);
        g.SetInterpolationMode(7);
        g.DrawImage(bigBmp, 0, 0, tileW, tileH, 0, 0, bigW, bigH);
        try { bigBmp.Dispose(); } catch (e) {}
    });
}

function icTileTexture(gr, w, h, tile) {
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
    icTileTexture(gr, w, h, icGetTile(bgCol, accentCol, seed));
}

function draw_matte_overlay(gr, w, h, theme) {
    if (w <= 0 || h <= 0) return;
    const bgCol = (theme && theme.bg !== undefined) ? (theme.bg >>> 0) : 0xFF111113;
    const accentCol = (theme && theme.accent !== undefined) ? (theme.accent >>> 0) : 0xFFFF8C00;
    const seed = (theme && theme.effectSeed) || 0;
    icTileTexture(gr, w, h, icGetTile(bgCol, accentCol, seed));
}

function reset_matte_cache() {}

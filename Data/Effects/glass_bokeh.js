// @name.ru: Стеклянный боке
// @name.en: Glass Bokeh

const gbTileSize = 256;

function gbIsLightBg(bgCol) {
    const r = (bgCol >> 16) & 0xFF;
    const g = (bgCol >> 8) & 0xFF;
    const b = bgCol & 0xFF;
    return (0.299 * r + 0.587 * g + 0.114 * b) > 135;
}

function gbGetTile(bgCol, accentCol, seed) {
    const lightMode = gbIsLightBg(bgCol);
    const acRgb = accentCol & 0x00FFFFFF;
    const s = seed || 0;
    const cacheName = "glass-bokeh-" + (lightMode ? "L-" : "D-") + acRgb + "-s" + s;

    return get_or_create_effect_tile(cacheName, gbTileSize, gbTileSize, function (g, ts) {
        let st = (s >>> 0) || 424242;
        function rnd() {
            st = (Math.imul(st, 1664525) + 1013904223) >>> 0;
            return st / 4294967296;
        }

        const baseRgb = lightMode ? 0x000000 : 0xFFFFFF;

        // 1. Крупные мягкие световые пятна боке в акцентном цвете (с бесшовным переносом по краям)
        const blobCount = 5;
        for (let i = 0; i < blobCount; i++) {
            const cx = Math.floor(rnd() * ts);
            const cy = Math.floor(rnd() * ts);
            const maxR = 38 + Math.floor(rnd() * 44);
            const isAccent = (i < 4);
            const colRgb = isAccent ? acRgb : baseRgb;
            const peakAlpha = isAccent ? (lightMode ? 7 : 9) : (lightMode ? 4 : 5);

            const steps = 8;
            for (let step = steps; step >= 1; step--) {
                const t = step / steps;
                const rad = Math.round(maxR * t);
                const alpha = Math.max(1, Math.round(peakAlpha * (1.0 - t * 0.72)));
                const col = ((alpha << 24) | colRgb) >>> 0;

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

        // 2. Тонкие стеклянные кольца и дуги-орбиты (тоже бесшовные по краям)
        const ringCount = 7;
        for (let rIdx = 0; rIdx < ringCount; rIdx++) {
            const cx = Math.floor(rnd() * ts);
            const cy = Math.floor(rnd() * ts);
            const rad = 18 + Math.floor(rnd() * 52);
            const isAccentRing = (rIdx % 2 === 0);
            const ringRgb = isAccentRing ? acRgb : baseRgb;
            const ringAlpha = isAccentRing ? (lightMode ? 36 : 44) : (lightMode ? 18 : 22);
            const ringCol = ((ringAlpha << 24) | ringRgb) >>> 0;
            const lineW = isAccentRing ? 1.25 : 1.0;

            for (let ox = -ts; ox <= ts; ox += ts) {
                for (let oy = -ts; oy <= ts; oy += ts) {
                    const x = cx + ox - rad;
                    const y = cy + oy - rad;
                    if (x + rad * 2 > -4 && x < ts + 4 && y + rad * 2 > -4 && y < ts + 4) {
                        g.DrawEllipse(x, y, rad * 2, rad * 2, lineW, ringCol);
                    }
                }
            }
        }

        // 3. Несколько мелких светящихся бликов-капель
        for (let d = 0; d < 14; d++) {
            const dx = Math.floor(rnd() * ts);
            const dy = Math.floor(rnd() * ts);
            const dr = 2 + Math.floor(rnd() * 4);
            const isAcDot = (rnd() < 0.65);
            const dotRgb = isAcDot ? acRgb : baseRgb;
            const dotAlpha = isAcDot ? (lightMode ? 48 : 60) : (lightMode ? 26 : 32);
            const dotCol = ((dotAlpha << 24) | dotRgb) >>> 0;

            for (let ox = -ts; ox <= ts; ox += ts) {
                for (let oy = -ts; oy <= ts; oy += ts) {
                    const x = dx + ox - dr;
                    const y = dy + oy - dr;
                    if (x + dr * 2 > 0 && x < ts && y + dr * 2 > 0 && y < ts) {
                        g.FillEllipse(x, y, dr * 2, dr * 2, dotCol);
                    }
                }
            }
        }
    });
}

function gbTileTexture(gr, w, h, tile) {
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
    gbTileTexture(gr, w, h, gbGetTile(bgCol, accentCol, seed));
}

function draw_matte_overlay(gr, w, h, theme) {
    if (w <= 0 || h <= 0) return;
    const bgCol = (theme && theme.bg !== undefined) ? (theme.bg >>> 0) : 0xFF111113;
    const accentCol = (theme && theme.accent !== undefined) ? (theme.accent >>> 0) : 0xFFFF8C00;
    const seed = (theme && theme.effectSeed) || 0;
    gbTileTexture(gr, w, h, gbGetTile(bgCol, accentCol, seed));
}

function reset_matte_cache() {}

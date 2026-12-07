// @name.ru: Кибер-схема / Печатная плата
// @name.en: Cyber Circuit Board

const cbTileSize = 256;

function cbIsLightBg(bgCol) {
    const r = (bgCol >> 16) & 0xFF;
    const g = (bgCol >> 8) & 0xFF;
    const b = bgCol & 0xFF;
    return (0.299 * r + 0.587 * g + 0.114 * b) > 135;
}

function cbGetTile(bgCol, accentCol, seed) {
    const lightMode = cbIsLightBg(bgCol);
    const acRgb = accentCol & 0x00FFFFFF;
    const s = seed || 0;
    const cacheName = "circuit-board-" + (lightMode ? "L-" : "D-") + acRgb + "-s" + s;

    return get_or_create_effect_tile(cacheName, cbTileSize, cbTileSize, function (g, ts) {
        let st = (s >>> 0) || 101101;
        function rnd() {
            st = (Math.imul(st, 1664525) + 1013904223) >>> 0;
            return st / 4294967296;
        }

        const grid = 16;
        const cells = ts / grid;
        const baseRgb = lightMode ? 0x000000 : 0xFFFFFF;
        const dirX = [1, 1, 0, -1, -1, -1, 0, 1];
        const dirY = [0, 1, 1, 1, 0, -1, -1, -1];

        const traces = 26;
        for (let t = 0; t < traces; t++) {
            let gx = Math.floor(rnd() * cells);
            let gy = Math.floor(rnd() * cells);
            let dirIdx = Math.floor(rnd() * 8);
            const segCount = 2 + Math.floor(rnd() * 4);
            const isAccent = rnd() < 0.34;

            const colRgb = isAccent ? acRgb : baseRgb;
            const alpha = isAccent ? (lightMode ? 48 : 58) : (lightMode ? 20 : 24);
            const col = ((alpha << 24) | colRgb) >>> 0;
            const lw = isAccent ? 1.3 : 1.0;

            const startX = gx * grid + grid * 0.5;
            const startY = gy * grid + grid * 0.5;
            let curX = startX;
            let curY = startY;

            for (let sIdx = 0; sIdx < segCount; sIdx++) {
                const steps = 1 + Math.floor(rnd() * 3);
                const dx = dirX[dirIdx] * steps * grid;
                const dy = dirY[dirIdx] * steps * grid;
                const nextX = curX + dx;
                const nextY = curY + dy;

                for (let ox = -ts; ox <= ts; ox += ts) {
                    for (let oy = -ts; oy <= ts; oy += ts) {
                        g.DrawLine(curX + ox, curY + oy, nextX + ox, nextY + oy, lw, col);
                    }
                }

                curX = nextX;
                curY = nextY;
                dirIdx = (dirIdx + (rnd() < 0.5 ? 1 : 7)) % 8;
            }

            const endRing = rnd() < 0.5;
            for (let ox = -ts; ox <= ts; ox += ts) {
                for (let oy = -ts; oy <= ts; oy += ts) {
                    const sx = startX + ox;
                    const sy = startY + oy;
                    if (sx >= -8 && sx <= ts + 8 && sy >= -8 && sy <= ts + 8) {
                        g.DrawEllipse(sx - 3, sy - 3, 6, 6, lw, col);
                    }
                    const ex = curX + ox;
                    const ey = curY + oy;
                    if (ex >= -8 && ex <= ts + 8 && ey >= -8 && ey <= ts + 8) {
                        if (endRing) {
                            g.DrawEllipse(ex - 3, ey - 3, 6, 6, lw, col);
                        } else {
                            g.FillEllipse(ex - 2.2, ey - 2.2, 4.4, 4.4, col);
                        }
                    }
                }
            }
        }
    });
}

function cbTileTexture(gr, w, h, tile) {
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
    cbTileTexture(gr, w, h, cbGetTile(bgCol, accentCol, seed));
}

function draw_matte_overlay(gr, w, h, theme) {
    if (w <= 0 || h <= 0) return;
    const bgCol = (theme && theme.bg !== undefined) ? (theme.bg >>> 0) : 0xFF111113;
    const accentCol = (theme && theme.accent !== undefined) ? (theme.accent >>> 0) : 0xFFFF8C00;
    const seed = (theme && theme.effectSeed) || 0;
    cbTileTexture(gr, w, h, cbGetTile(bgCol, accentCol, seed));
}

function reset_matte_cache() {}

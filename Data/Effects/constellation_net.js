// @name.ru: Нейросеть / Созвездия
// @name.en: Neural Constellations

const cnTileSize = 256;

function cnIsLightBg(bgCol) {
    const r = (bgCol >> 16) & 0xFF;
    const g = (bgCol >> 8) & 0xFF;
    const b = bgCol & 0xFF;
    return (0.299 * r + 0.587 * g + 0.114 * b) > 135;
}

function cnGetTile(bgCol, accentCol, seed) {
    const lightMode = cnIsLightBg(bgCol);
    const acRgb = accentCol & 0x00FFFFFF;
    const s = seed || 0;
    const cacheName = "constellation-" + (lightMode ? "L-" : "D-") + acRgb + "-s" + s;

    return get_or_create_effect_tile(cacheName, cnTileSize, cnTileSize, function (g, ts) {
        let st = (s >>> 0) || 777111;
        function rnd() {
            st = (Math.imul(st, 1664525) + 1013904223) >>> 0;
            return st / 4294967296;
        }

        const baseRgb = lightMode ? 0x000000 : 0xFFFFFF;
        const pts = [];
        const count = 26;

        for (let i = 0; i < count; i++) {
            pts.push({
                x: rnd() * ts,
                y: rnd() * ts,
                accent: rnd() < 0.35,
                r: rnd() < 0.25 ? 2.5 : 1.6
            });
        }

        const maxDist = 78;
        const maxDistSq = maxDist * maxDist;

        // 1. Соединяем близкие точки с учётом бесшовной обёртки 3x3
        for (let i = 0; i < count; i++) {
            const p1 = pts[i];
            for (let j = i + 1; j < count; j++) {
                const p2 = pts[j];
                for (let ox = -ts; ox <= ts; ox += ts) {
                    for (let oy = -ts; oy <= ts; oy += ts) {
                        const x2 = p2.x + ox;
                        const y2 = p2.y + oy;
                        const dx = x2 - p1.x;
                        const dy = y2 - p1.y;
                        const d2 = dx * dx + dy * dy;
                        if (d2 > 4 && d2 < maxDistSq) {
                            const dist = Math.sqrt(d2);
                            const k = 1.0 - dist / maxDist;
                            const isAcLine = p1.accent && p2.accent;
                            const alpha = Math.max(2, Math.round((isAcLine ? 48 : 26) * k));
                            const col = ((alpha << 24) | (isAcLine ? acRgb : baseRgb)) >>> 0;
                            g.DrawLine(p1.x, p1.y, x2, y2, isAcLine ? 1.15 : 0.85, col);
                        }
                    }
                }
            }
        }

        // 2. Рисуем узлы-точки (тоже бесшовно по краям)
        for (let i = 0; i < count; i++) {
            const p = pts[i];
            const colRgb = p.accent ? acRgb : baseRgb;
            const alpha = p.accent ? (lightMode ? 110 : 130) : (lightMode ? 55 : 65);
            const col = ((alpha << 24) | colRgb) >>> 0;
            const d = p.r * 2;

            for (let ox = -ts; ox <= ts; ox += ts) {
                for (let oy = -ts; oy <= ts; oy += ts) {
                    const x = p.x + ox - p.r;
                    const y = p.y + oy - p.r;
                    if (x + d > 0 && x < ts && y + d > 0 && y < ts) {
                        g.FillEllipse(x, y, d, d, col);
                    }
                }
            }
        }
    });
}

function cnTileTexture(gr, w, h, tile) {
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
    cnTileTexture(gr, w, h, cnGetTile(bgCol, accentCol, seed));
}

function draw_matte_overlay(gr, w, h, theme) {
    if (w <= 0 || h <= 0) return;
    const bgCol = (theme && theme.bg !== undefined) ? (theme.bg >>> 0) : 0xFF111113;
    const accentCol = (theme && theme.accent !== undefined) ? (theme.accent >>> 0) : 0xFFFF8C00;
    const seed = (theme && theme.effectSeed) || 0;
    cnTileTexture(gr, w, h, cnGetTile(bgCol, accentCol, seed));
}

function reset_matte_cache() {}

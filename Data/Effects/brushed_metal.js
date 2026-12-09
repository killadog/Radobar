// @name.ru: Брашированный металл
// @name.en: Brushed Metal

const _bmTileSize = 192;

function _bmIsLightBg(bgCol) {
    const r = (bgCol >> 16) & 0xFF;
    const g = (bgCol >> 8) & 0xFF;
    const b = bgCol & 0xFF;
    return (0.299 * r + 0.587 * g + 0.114 * b) > 135;
}

function _bmDrawWrappedHLine(g, x, y, len, col) {
    if (len <= 0) return;
    const sx = ((x % _bmTileSize) + _bmTileSize) % _bmTileSize;
    if (sx + len <= _bmTileSize) {
        g.FillSolidRect(sx, y, len, 1, col);
    } else {
        const part1 = _bmTileSize - sx;
        g.FillSolidRect(sx, y, part1, 1, col);
        g.FillSolidRect(0, y, len - part1, 1, col);
    }
}

function _bmGetTile(lightMode, seed) {
    const s = (seed >>> 0) || (lightMode ? 48271 : 91823);
    const cacheName = "brushed-metal-" + (lightMode ? "L-" : "D-") + "s" + s;

    return get_or_create_effect_tile(cacheName, _bmTileSize, _bmTileSize, function (g) {
        let st = s;
        function rnd() {
            st = (Math.imul(st, 1664525) + 1013904223) >>> 0;
            return st / 4294967296;
        }

        for (let y = 0; y < _bmTileSize; y++) {
            const v = rnd();
            if (v > 0.72) {
                const a = Math.round((v - 0.72) * (lightMode ? 18 : 22));
                g.FillSolidRect(0, y, _bmTileSize, 1, ((a << 24) | 0xFFFFFF) >>> 0);
            } else if (v < 0.28) {
                const a = Math.round((0.28 - v) * (lightMode ? 24 : 30));
                g.FillSolidRect(0, y, _bmTileSize, 1, ((a << 24) | 0x000000) >>> 0);
            }
        }

        const streaks = 260;
        for (let i = 0; i < streaks; i++) {
            const sx = Math.floor(rnd() * _bmTileSize);
            const sy = Math.floor(rnd() * _bmTileSize);
            const len = 16 + Math.floor(rnd() * 44);
            const isHighlight = rnd() > 0.48;
            const maxAlpha = isHighlight
                ? (lightMode ? 14 : 18) + Math.floor(rnd() * 14)
                : (lightMode ? 18 : 22) + Math.floor(rnd() * 16);
            const rgb = isHighlight ? 0xFFFFFF : 0x000000;
            const col = ((maxAlpha << 24) | rgb) >>> 0;

            _bmDrawWrappedHLine(g, sx, sy, len, col);
        }
    });
}

function draw_matte_bg(gr, w, h, theme) {
    if (w <= 0 || h <= 0) return;
    const bgCol = (theme && theme.bg !== undefined) ? (theme.bg >>> 0) : 0xFF111113;
    const seed = (theme && theme.effectSeed) || 0;
    gr.FillSolidRect(0, 0, w, h, bgCol);
    draw_tiled_effect(gr, w, h, _bmGetTile(_bmIsLightBg(bgCol), seed));
}

function draw_matte_overlay(gr, w, h, theme) {
    if (w <= 0 || h <= 0) return;
    const bgCol = (theme && theme.bg !== undefined) ? (theme.bg >>> 0) : 0xFF111113;
    const seed = (theme && theme.effectSeed) || 0;
    draw_tiled_effect(gr, w, h, _bmGetTile(_bmIsLightBg(bgCol), seed));
}

function reset_matte_cache() {}

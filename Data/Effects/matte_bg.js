// @name.ru: Матовый шум
// @name.en: Matte Noise
/* ============================================================================
   НАСТРОЙКИ ТЕКСТУРЫ (можно менять значения ниже и сохранить файл)
   ============================================================================ */

const MATTE_SETTINGS = {
    tileSize:         192,
    totalDots:        1200,
    darkRatio:        0.52,
    maxContrast:      0.36,
    bigDotChance:     0.24,
    craterChance:     0.32,
    accentFleckRatio: 0.08,
    scratchesCount:   48,
    scratchAngle:     'random',
    randomizeOnStart: true,
    seed:             7391
};


function _mnIsLightBg(bgCol) {
    const r = (bgCol >> 16) & 0xFF;
    const g = (bgCol >> 8) & 0xFF;
    const b = bgCol & 0xFF;
    return (0.299 * r + 0.587 * g + 0.114 * b) > 135;
}

function _mnDrawWrappedRect(g, ts, x, y, w, h, col) {
    for (let ox = -ts; ox <= ts; ox += ts) {
        for (let oy = -ts; oy <= ts; oy += ts) {
            const rx = x + ox;
            const ry = y + oy;
            if (rx + w > 0 && rx < ts && ry + h > 0 && ry < ts) {
                g.FillSolidRect(rx, ry, w, h, col);
            }
        }
    }
}

function _mnGetTile(lightMode, accentCol, seed) {
    const cfg = MATTE_SETTINGS;
    const ts = cfg.tileSize;
    const acRgb = accentCol & 0x00FFFFFF;
    const effectiveSeed = cfg.randomizeOnStart ? ((seed >>> 0) || 7391) : cfg.seed;
    const cacheName = "matte-noise-v4-" + (lightMode ? "L-" : "D-") + acRgb + "-s" + effectiveSeed;

    return get_or_create_effect_tile(cacheName, ts, ts, function (g) {
        let s = (effectiveSeed >>> 0) || 7391;
        function rnd() {
            s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
            return s / 4294967296;
        }

        const maxAlpha = Math.round(255 * Math.max(0.05, Math.min(1.0, cfg.maxContrast)));
        const minAlpha = Math.max(6, Math.round(maxAlpha * 0.25));

        for (let i = 0; i < cfg.totalDots; i++) {
            const isAccent = rnd() < cfg.accentFleckRatio;
            const isDark = !isAccent && (rnd() < cfg.darkRatio);

            const isBig = rnd() < cfg.bigDotChance;
            const dotW = isBig ? 2 : 1;
            const dotH = isBig ? 2 : 1;

            const sizeFactor = isBig ? 0.55 : 1.0;
            const alpha = Math.max(4, Math.floor((minAlpha + rnd() * (maxAlpha - minAlpha)) * sizeFactor));
            const rgb = isAccent ? acRgb : (isDark ? 0x000000 : 0xFFFFFF);
            const col = ((alpha << 24) | rgb) >>> 0;

            const dx = Math.floor(rnd() * ts);
            const dy = Math.floor(rnd() * ts);

            _mnDrawWrappedRect(g, ts, dx, dy, dotW, dotH, col);

            if (isDark && !isBig && rnd() < cfg.craterChance) {
                const hlAlpha = Math.max(4, Math.floor(alpha * 0.65));
                const hlCol = ((hlAlpha << 24) | 0xFFFFFF) >>> 0;
                _mnDrawWrappedRect(g, ts, dx + 1, dy + 1, 1, 1, hlCol);
            }
        }

        for (let sIdx = 0; sIdx < cfg.scratchesCount; sIdx++) {
            const isDark = rnd() < cfg.darkRatio;
            const len = 2 + Math.floor(rnd() * 4);
            const baseScratchA = Math.max(5, Math.floor(minAlpha + rnd() * (maxAlpha * 0.50 - minAlpha)));
            const scratchRgb = isDark ? 0x000000 : 0xFFFFFF;

            let sx = Math.floor(rnd() * ts);
            let sy = Math.floor(rnd() * ts);

            const dir = Math.floor(rnd() * 4);
            let stepX = 1, stepY = 0;
            if (dir === 1) { stepX = 0; stepY = 1; }
            else if (dir === 2) { stepX = 1; stepY = 1; }
            else if (dir === 3) { stepX = 1; stepY = -1; }

            for (let p = 0; p < len; p++) {
                const col = ((baseScratchA << 24) | scratchRgb) >>> 0;
                _mnDrawWrappedRect(g, ts, sx + p * stepX, sy + p * stepY, 1, 1, col);
            }
        }
    });
}

function draw_matte_bg(gr, w, h, theme) {
    if (w <= 0 || h <= 0) return;
    const bgCol = (theme && theme.bg !== undefined) ? (theme.bg >>> 0) : 0xFF111113;
    const accentCol = (theme && theme.accent !== undefined) ? (theme.accent >>> 0) : 0xFFFF8C00;
    const seed = (theme && theme.effectSeed) || 0;
    gr.FillSolidRect(0, 0, w, h, bgCol);
    draw_tiled_effect(gr, w, h, _mnGetTile(_mnIsLightBg(bgCol), accentCol, seed));
}

function draw_matte_overlay(gr, w, h, theme) {
    if (w <= 0 || h <= 0) return;
    const bgCol = (theme && theme.bg !== undefined) ? (theme.bg >>> 0) : 0xFF111113;
    const accentCol = (theme && theme.accent !== undefined) ? (theme.accent >>> 0) : 0xFFFF8C00;
    const seed = (theme && theme.effectSeed) || 0;
    draw_tiled_effect(gr, w, h, _mnGetTile(_mnIsLightBg(bgCol), accentCol, seed));
}

function reset_matte_cache() {}

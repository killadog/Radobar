// @name.ru: Ночные светлячки (анимация)
// @name.en: Night Fireflies (animated)
// @animated: true

const ffCellSize = 300;
let ffListCache = null;
let ffLastSeed = -1;
const ffSpriteCache = {};

function ffIsLightBg(bgCol) {
    const r = (bgCol >> 16) & 0xFF;
    const g = (bgCol >> 8) & 0xFF;
    const b = bgCol & 0xFF;
    return (0.299 * r + 0.587 * g + 0.114 * b) > 135;
}

function ffDrawSpriteToGraphics(g, size, rgbCol, isAccent) {
    g.SetSmoothingMode(4);
    const cx = size * 0.5;
    const cy = size * 0.5;
    const maxR = size * 0.46;

    const steps = 6;
    for (let i = steps; i >= 1; i--) {
        const t = i / steps;
        const r = maxR * t;
        const alpha = Math.max(2, Math.round((isAccent ? 38 : 30) * Math.pow(1.0 - t * 0.85, 1.6)));
        const col = ((alpha << 24) | (rgbCol & 0x00FFFFFF)) >>> 0;
        g.FillEllipse(cx - r, cy - r, r * 2, r * 2, col);
    }

    const coreR = Math.max(1.2, size * 0.11);
    const coreCol = ((220 << 24) | (rgbCol & 0x00FFFFFF)) >>> 0;
    g.FillEllipse(cx - coreR, cy - coreR, coreR * 2, coreR * 2, coreCol);
}

function ffGetSprite(size, rgbCol, isAccent) {
    const key = "live_fireflies_" + size + "_" + (rgbCol >>> 0) + "_" + (isAccent ? 1 : 0);
    if (typeof get_or_create_effect_tile === "function") {
        return get_or_create_effect_tile(key, size, size, (g) => {
            ffDrawSpriteToGraphics(g, size, rgbCol, isAccent);
        });
    }
    if (!ffSpriteCache[key]) {
        const bmp = gdi.CreateImage(size, size);
        const g = bmp.GetGraphics();
        ffDrawSpriteToGraphics(g, size, rgbCol, isAccent);
        bmp.ReleaseGraphics(g);
        ffSpriteCache[key] = bmp;
    }
    return ffSpriteCache[key];
}

function ffGetFlies(seed) {
    const s = (seed >>> 0) || 808080;
    if (ffListCache && ffLastSeed === s) {
        return ffListCache;
    }
    ffLastSeed = s;
    let st = s;
    function rnd() {
        st = (Math.imul(st, 1664525) + 1013904223) >>> 0;
        return st / 4294967296;
    }

    const flies = [];
    const count = 18;
    for (let i = 0; i < count; i++) {
        const isBig = rnd() < 0.35;
        flies.push({
            bx: rnd() * ffCellSize,
            by: rnd() * ffCellSize,
            vx: (rnd() - 0.5) * 14,
            vy: -(4 + rnd() * 10),
            swayAmp: 12 + rnd() * 22,
            swayFreq: 0.4 + rnd() * 0.7,
            swayPhase: rnd() * Math.PI * 2,
            pulseFreq: 0.8 + rnd() * 1.4,
            pulsePhase: rnd() * Math.PI * 2,
            accent: rnd() < 0.65,
            size: isBig ? 26 : 18
        });
    }
    ffListCache = flies;
    return flies;
}

function ffRender(gr, w, h, theme) {
    const bgCol = (theme && theme.bg !== undefined) ? (theme.bg >>> 0) : 0xFF111113;
    const accentCol = (theme && theme.accent !== undefined) ? (theme.accent >>> 0) : 0xFFFF8C00;
    const seed = (theme && theme.effectSeed) || 808080;
    const lightMode = ffIsLightBg(bgCol);
    const acRgb = accentCol & 0x00FFFFFF;
    const warmRgb = lightMode ? 0x1A1A1A : 0xFFF3D0;

    const flies = ffGetFlies(seed);
    const t = Date.now() * 0.001;
    const ts = ffCellSize;

    const pos = (typeof get_panel_global_pos === "function") ? get_panel_global_pos() : { x: 0, y: 0 };
    const startCol = Math.floor(pos.x / ts) - 1;
    const endCol = Math.floor((pos.x + w) / ts) + 1;
    const startRow = Math.floor(pos.y / ts) - 1;
    const endRow = Math.floor((pos.y + h) / ts) + 1;

    for (let i = 0; i < flies.length; i++) {
        const f = flies[i];

        let fx = (f.bx + f.vx * t + Math.sin(t * f.swayFreq + f.swayPhase) * f.swayAmp) % ts;
        let fy = (f.by + f.vy * t + Math.cos(t * f.swayFreq * 0.7 + f.swayPhase) * (f.swayAmp * 0.5)) % ts;
        if (fx < 0) fx += ts;
        if (fy < 0) fy += ts;

        const pulse = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t * f.pulseFreq + f.pulsePhase));
        const alpha = Math.round(255 * pulse);
        if (alpha <= 8) continue;

        const sprite = ffGetSprite(f.size, f.accent ? acRgb : warmRgb, f.accent);
        const half = f.size >> 1;

        for (let row = startRow; row <= endRow; row++) {
            const drawY = Math.round(row * ts - pos.y + fy - half);
            if (drawY + f.size < 0 || drawY > h) continue;

            for (let col = startCol; col <= endCol; col++) {
                const drawX = Math.round(col * ts - pos.x + fx - half);
                if (drawX + f.size < 0 || drawX > w) continue;

                gr.DrawImage(sprite, drawX, drawY, f.size, f.size, 0, 0, f.size, f.size, 0, alpha);
            }
        }
    }
}

function draw_matte_bg(gr, w, h, theme) {
    if (w <= 0 || h <= 0) return;
    const bgCol = (theme && theme.bg !== undefined) ? (theme.bg >>> 0) : 0xFF111113;
    gr.FillSolidRect(0, 0, w, h, bgCol);
    ffRender(gr, w, h, theme);
}

function draw_matte_overlay(gr, w, h, theme) {
    if (w <= 0 || h <= 0) return;
    ffRender(gr, w, h, theme);
}

function reset_matte_cache() {
    ffListCache = null;
    for (const k in ffSpriteCache) {
        if (ffSpriteCache[k] && typeof ffSpriteCache[k].Dispose === "function") {
            try { ffSpriteCache[k].Dispose(); } catch (e) {}
        }
        delete ffSpriteCache[k];
    }
}

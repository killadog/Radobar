// @name.ru: Ночные светлячки (анимация)
// @name.en: Night Fireflies (animated)
// @animated: true

const ffCellSize = 420;
const ffCount = 22;
const ffPulseLevels = 5;

let ffListCache = null;
let ffLastSeed = -1;
let ffSpritesCache = null;
let ffSpritesKey = "";

function ffIsLightBg(bgCol) {
    const r = (bgCol >> 16) & 0xFF;
    const g = (bgCol >> 8) & 0xFF;
    const b = bgCol & 0xFF;
    return (0.299 * r + 0.587 * g + 0.114 * b) > 135;
}

function ffBuildSprite(size, rgbCol, isAccent, levelScale) {
    const key = "lf-v2-" + size + "-" + (rgbCol >>> 0) + "-" + (isAccent ? 1 : 0) + "-l" + Math.round(levelScale * 100);
    return get_or_create_effect_tile(key, size, size, function (g) {
        g.SetSmoothingMode(4);
        const cx = size * 0.5;
        const cy = size * 0.5;
        const maxR = size * 0.47;
        const rgb = rgbCol & 0x00FFFFFF;

        const steps = 12;
        const peakHalo = (isAccent ? 38 : 30) * levelScale;
        for (let i = steps; i >= 1; i--) {
            const t = i / steps;
            const r = maxR * t;
            const alpha = Math.round(peakHalo * Math.pow(1.0 - t * 0.88, 1.8));
            if (alpha < 1) continue;
            g.FillEllipse(cx - r, cy - r, r * 2, r * 2, ((alpha << 24) | rgb) >>> 0);
        }

        const coreR = Math.max(1.2, size * 0.11);
        const coreAlpha = Math.max(18, Math.min(255, Math.round(230 * levelScale)));
        g.FillEllipse(cx - coreR, cy - coreR, coreR * 2, coreR * 2, ((coreAlpha << 24) | rgb) >>> 0);
    });
}

function ffEnsureSprites(acRgb, warmRgb) {
    const key = (acRgb >>> 0) + "-" + (warmRgb >>> 0);
    if (ffSpritesCache && ffSpritesKey === key) {
        return ffSpritesCache;
    }
    ffSpritesKey = key;
    const bank = {
        acBig: new Array(ffPulseLevels),
        acSm: new Array(ffPulseLevels),
        wmBig: new Array(ffPulseLevels),
        wmSm: new Array(ffPulseLevels)
    };
    for (let l = 0; l < ffPulseLevels; l++) {
        const scale = 0.25 + 0.75 * (l / (ffPulseLevels - 1));
        bank.acBig[l] = ffBuildSprite(26, acRgb, true, scale);
        bank.acSm[l] = ffBuildSprite(18, acRgb, true, scale);
        bank.wmBig[l] = ffBuildSprite(26, warmRgb, false, scale);
        bank.wmSm[l] = ffBuildSprite(18, warmRgb, false, scale);
    }
    ffSpritesCache = bank;
    return bank;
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

    const flies = new Array(ffCount);
    for (let i = 0; i < ffCount; i++) {
        const isBig = rnd() < 0.36;
        flies[i] = {
            bx: rnd() * ffCellSize,
            by: rnd() * ffCellSize,
            vx: (rnd() - 0.5) * 14,
            vy: -(4 + rnd() * 10),
            swayAmp: 14 + rnd() * 24,
            swayFreq: 0.38 + rnd() * 0.65,
            swayPhase: rnd() * Math.PI * 2,
            pulseFreq: 0.75 + rnd() * 1.35,
            pulsePhase: rnd() * Math.PI * 2,
            accent: rnd() < 0.65,
            big: isBig,
            size: isBig ? 26 : 18
        };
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

    const bank = ffEnsureSprites(acRgb, warmRgb);
    const flies = ffGetFlies(seed);
    const t = Date.now() * 0.001;
    const ts = ffCellSize;

    const pos = (typeof get_panel_global_pos === "function") ? get_panel_global_pos() : { x: 0, y: 0 };
    const startCol = Math.floor((pos.x - 28) / ts);
    const endCol = Math.floor((pos.x + w + 28) / ts);
    const startRow = Math.floor((pos.y - 28) / ts);
    const endRow = Math.floor((pos.y + h + 28) / ts);

    gr.SetInterpolationMode(0);

    for (let i = 0; i < ffCount; i++) {
        const f = flies[i];

        const pulse = 0.5 + 0.5 * Math.sin(t * f.pulseFreq + f.pulsePhase);
        const lvl = Math.min(ffPulseLevels - 1, (pulse * ffPulseLevels) | 0);

        let fx = (f.bx + f.vx * t + Math.sin(t * f.swayFreq + f.swayPhase) * f.swayAmp) % ts;
        let fy = (f.by + f.vy * t + Math.cos(t * f.swayFreq * 0.7 + f.swayPhase) * (f.swayAmp * 0.5)) % ts;
        if (fx < 0) fx += ts;
        if (fy < 0) fy += ts;

        const sz = f.size;
        const half = sz >> 1;
        const arr = f.accent
            ? (f.big ? bank.acBig : bank.acSm)
            : (f.big ? bank.wmBig : bank.wmSm);
        const sprite = arr[lvl];

        for (let row = startRow; row <= endRow; row++) {
            const drawY = (row * ts - pos.y + fy - half) | 0;
            if (drawY + sz < 0 || drawY > h) continue;

            for (let col = startCol; col <= endCol; col++) {
                const drawX = (col * ts - pos.x + fx - half) | 0;
                if (drawX + sz < 0 || drawX > w) continue;

                gr.DrawImage(sprite, drawX, drawY, sz, sz, 0, 0, sz, sz);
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
    ffSpritesCache = null;
    ffSpritesKey = "";
    ffLastSeed = -1;
}

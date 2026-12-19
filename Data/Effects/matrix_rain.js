// @name.ru: Матрица (анимация)
// @name.en: Matrix Rain (animated)
// @animated: true

const MR_SETTINGS = {
    glyphs: "ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ0123456789Z<>+-=*:",
    fontFamily: "MS Gothic",
    fontSize: 12,
    colWidth: 14,
    rowHeight: 15,

    density: 0.86,
    minSpeed: 36,
    maxSpeed: 108,
    minTrailLen: 8,
    maxTrailRows: 20,

    headBrightness: 0.94,
    headAlpha: 185,
    trailMaxAlpha: 56,
    trailFadePower: 2.35
};

const MR_STRIP_VARIANTS = 28;

let mrStripSprites = null;
let mrAtlasKey = "";
let mrColsCache = null;
let mrLastSeed = -1;

function mrIsLightBg(bgCol) {
    const r = (bgCol >> 16) & 0xFF;
    const g = (bgCol >> 8) & 0xFF;
    const b = bgCol & 0xFF;
    return (0.299 * r + 0.587 * g + 0.114 * b) > 135;
}

function mrDisposeSprites() {
    if (mrStripSprites && Array.isArray(mrStripSprites)) {
        for (let i = 0; i < mrStripSprites.length; i++) {
            const sp = mrStripSprites[i];
            if (sp && typeof sp.Dispose === "function") {
                try { sp.Dispose(); } catch (e) { }
            }
        }
    }
    mrStripSprites = null;
    mrAtlasKey = "";
}

function mrGetStripSprites(accentCol, lightMode) {
    const ar = (accentCol >> 16) & 0xFF;
    const ag = (accentCol >> 8) & 0xFF;
    const ab = accentCol & 0xFF;
    const maxLen = Math.max(4, Math.min(32, MR_SETTINGS.maxTrailRows || 20));
    const minLen = Math.max(2, Math.min(maxLen, MR_SETTINGS.minTrailLen));
    const cw = Math.max(8, MR_SETTINGS.colWidth);
    const rh = Math.max(8, MR_SETTINGS.rowHeight);

    const key = [
        ar, ag, ab, lightMode ? "L" : "D",
        MR_SETTINGS.fontFamily, MR_SETTINGS.fontSize,
        cw, rh, minLen, maxLen,
        MR_SETTINGS.headBrightness, MR_SETTINGS.headAlpha,
        MR_SETTINGS.trailMaxAlpha, MR_SETTINGS.trailFadePower
    ].join("_");

    if (mrStripSprites && mrAtlasKey === key) {
        return mrStripSprites;
    }

    mrDisposeSprites();

    const stripH = maxLen * rh;
    const fnt = gdi.Font(MR_SETTINGS.fontFamily, MR_SETTINGS.fontSize, 1);

    const hbBoost = Math.max(0, Math.min(1, MR_SETTINGS.headBrightness));
    const targetHead = lightMode ? 0 : 255;
    const hr = Math.min(255, Math.max(0, Math.round(ar + (targetHead - ar) * hbBoost)));
    const hg = Math.min(255, Math.max(0, Math.round(ag + (targetHead - ag) * hbBoost)));
    const hb = Math.min(255, Math.max(0, Math.round(ab + (targetHead - ab) * hbBoost)));

    let st = 1337;
    function rnd() {
        st = (Math.imul(st, 1664525) + 1013904223) >>> 0;
        return st / 4294967296;
    }

    const glyphStr = MR_SETTINGS.glyphs || "01";
    const count = glyphStr.length;
    const span = Math.max(1, maxLen - minLen + 1);
    const sprites = new Array(MR_STRIP_VARIANTS);
    const modeBoost = lightMode ? 1.25 : 1.0;

    for (let v = 0; v < MR_STRIP_VARIANTS; v++) {
        const bmp = gdi.CreateImage(cw, stripH);
        const g = bmp.GetGraphics();
        const layer = v % 4;
        const depthScale = ((layer === 0) ? 1.0 : ((layer === 1) ? 0.46 : 0.22)) * modeBoost;
        const len = minLen + Math.floor(rnd() * span);

        for (let step = 0; step < len; step++) {
            const rowFromTop = (maxLen - 1) - step;
            const py = rowFromTop * rh;

            let col;
            if (step === 0) {
                const ha = Math.max(12, Math.min(255, Math.round(MR_SETTINGS.headAlpha * depthScale)));
                col = ((ha << 24) | (hr << 16) | (hg << 8) | hb) >>> 0;
            } else {
                const t = 1.0 - (step / len);
                const alpha = Math.round(Math.pow(t, MR_SETTINGS.trailFadePower) * MR_SETTINGS.trailMaxAlpha * depthScale);
                if (alpha < 5) {
                    rnd();
                    continue;
                }
                col = ((Math.min(255, alpha) << 24) | (ar << 16) | (ag << 8) | ab) >>> 0;
            }

            const ch = glyphStr.charAt(Math.floor(rnd() * count));
            g.GdiDrawText(ch, fnt, col, 0, py, cw, rh, 0x1 | 0x4 | 0x20);
        }

        bmp.ReleaseGraphics(g);
        sprites[v] = bmp;
    }

    if (fnt && typeof fnt.Dispose === "function") {
        try { fnt.Dispose(); } catch (e) { }
    }
    mrStripSprites = sprites;
    mrAtlasKey = key;
    return mrStripSprites;
}

function mrInitCols(seed) {
    const s = (seed >>> 0) || 90210;
    const cfgSig = s + "_" + MR_SETTINGS.density + "_" + MR_SETTINGS.minSpeed + "_" + MR_SETTINGS.maxSpeed;
    if (mrColsCache && mrLastSeed === cfgSig) {
        return mrColsCache;
    }
    mrLastSeed = cfgSig;

    let st = s;
    function rnd() {
        st = (Math.imul(st, 1664525) + 1013904223) >>> 0;
        return st / 4294967296;
    }

    const maxCols = 260;
    const dens = Math.max(0.05, Math.min(1.0, MR_SETTINGS.density));
    const minSpd = Math.max(10, MR_SETTINGS.minSpeed);
    const maxSpd = Math.max(minSpd, MR_SETTINGS.maxSpeed);
    const spdRange = maxSpd - minSpd;
    const quadVars = Math.max(1, MR_STRIP_VARIANTS >> 2);

    const cols = [];
    for (let c = 0; c < maxCols; c++) {
        const layerRoll = rnd();
        const layer = layerRoll < 0.20 ? 0 : (layerRoll < 0.55 ? 1 : 2);
        const speed = (layer === 2)
            ? (minSpd + rnd() * spdRange * 0.35)
            : ((layer === 1)
                ? (minSpd + spdRange * 0.28 + rnd() * spdRange * 0.42)
                : (minSpd + spdRange * 0.52 + rnd() * spdRange * 0.48));

        const variant = Math.min(MR_STRIP_VARIANTS - 1, Math.floor(rnd() * quadVars) * 4 + layer);

        cols.push({
            skip: rnd() > dens,
            speed: speed,
            cyclePx: 520 + Math.floor(rnd() * 380),
            phasePx: rnd() * 900,
            variant: variant
        });
    }
    mrColsCache = cols;
    return mrColsCache;
}

function mrRender(gr, w, h, theme) {
    if (w <= 0 || h <= 0)
        return;

    const bgCol = (theme && theme.bg !== undefined) ? (theme.bg >>> 0) : 0xFF111113;
    const accentCol = (theme && theme.accent !== undefined) ? (theme.accent >>> 0) : 0xFF00FF41;
    const seed = (theme && theme.effectSeed) || 90210;
    const lightMode = mrIsLightBg(bgCol);

    gr.FillSolidRect(0, 0, w, h, bgCol);

    const sprites = mrGetStripSprites(accentCol, lightMode);
    const cols = mrInitCols(seed);
    if (!sprites || !cols)
        return;

    const pos = (typeof get_panel_global_pos === "function") ? get_panel_global_pos() : { x: 0, y: 0 };
    const isPreviewBox = (w <= 460 && h <= 100 && pos.x === 0 && pos.y === 0);
    const offX = isPreviewBox ? 0 : (pos.x || 0);
    const offY = isPreviewBox ? 0 : (pos.y || 0);

    const cw = Math.max(8, MR_SETTINGS.colWidth);
    const rh = Math.max(8, MR_SETTINGS.rowHeight);
    const maxLen = Math.max(4, Math.min(32, MR_SETTINGS.maxTrailRows || 20));
    const stripH = maxLen * rh;

    const nowSec = Date.now() * 0.001;
    const totalCols = cols.length;

    const firstCol = Math.max(0, Math.floor(offX / cw));
    const lastCol = Math.floor((offX + w) / cw);

    gr.SetInterpolationMode(0);

    for (let col = firstCol; col <= lastCol; col++) {
        const cfg = cols[col % totalCols];
        if (!cfg || cfg.skip)
            continue;

        const localX = col * cw - offX;
        const cycle = cfg.cyclePx;
        const headGlobalY = (nowSec * cfg.speed + cfg.phasePx) % cycle;
        const sp = sprites[cfg.variant];

        for (let k = -1; k <= 1; k++) {
            const bottomY = headGlobalY + k * cycle - offY;
            const topY = bottomY - stripH;
            if (bottomY < 0 || topY > h)
                continue;

            gr.DrawImage(
                sp,
                localX, Math.round(topY), cw, stripH,
                0, 0, cw, stripH
            );
        }
    }
}

function draw_matte_bg(gr, w, h, theme) {
    if (w <= 0 || h <= 0)
        return;
    mrRender(gr, w, h, theme);
}

function draw_matte_overlay(gr, w, h, theme) {
    if (w <= 0 || h <= 0)
        return;
    mrRender(gr, w, h, theme);
}

function reset_matte_cache() {
    mrColsCache = null;
    mrDisposeSprites();
}

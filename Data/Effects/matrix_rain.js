// @name.ru: Матрица (анимация)
// @name.en: Matrix Rain (animated)
// @animated: true

const MR_SETTINGS = {
    glyphs: "ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ0123456789Z<>+-=*:",
    fontFamily: "MS Gothic",
    fontSize: 13,
    colWidth: 16,
    rowHeight: 16,

    density: 0.78,
    minSpeed: 65,
    maxSpeed: 195,
    minTrailLen: 12,
    maxTrailRows: 24,

    headBrightness: 0.88,
    headAlpha: 245,
    trailMaxAlpha: 190,
    trailFadePower: 1.65
};

const MR_STRIP_VARIANTS = 32;

let mrStripsAtlas = null;
let mrAtlasKey = "";
let mrColsCache = null;
let mrLastSeed = -1;

function mrGetStripsAtlas(accentCol) {
    const ar = (accentCol >> 16) & 0xFF;
    const ag = (accentCol >> 8) & 0xFF;
    const ab = accentCol & 0xFF;
    const maxLen = Math.max(4, Math.min(32, MR_SETTINGS.maxTrailRows || 24));
    const minLen = Math.max(2, Math.min(maxLen, MR_SETTINGS.minTrailLen));
    const cw = Math.max(8, MR_SETTINGS.colWidth);
    const rh = Math.max(8, MR_SETTINGS.rowHeight);

    const key = [
        ar, ag, ab,
        MR_SETTINGS.fontFamily, MR_SETTINGS.fontSize,
        cw, rh, minLen, maxLen,
        MR_SETTINGS.headBrightness, MR_SETTINGS.headAlpha,
        MR_SETTINGS.trailMaxAlpha, MR_SETTINGS.trailFadePower
    ].join("_");

    if (mrStripsAtlas && mrAtlasKey === key) {
        return mrStripsAtlas;
    }

    if (mrStripsAtlas) {
        try {
            mrStripsAtlas.Dispose();
        } catch (e) {}
        mrStripsAtlas = null;
    }

    const aw = MR_STRIP_VARIANTS * cw;
    const ah = maxLen * rh;

    const bmp = gdi.CreateImage(aw, ah);
    const g = bmp.GetGraphics();
    const fnt = gdi.Font(MR_SETTINGS.fontFamily, MR_SETTINGS.fontSize, 1);

    const hbBoost = Math.max(0, Math.min(1, MR_SETTINGS.headBrightness));
    const hr = Math.min(255, Math.round(ar + (255 - ar) * hbBoost));
    const hg = Math.min(255, Math.round(ag + (255 - ag) * hbBoost));
    const hb = Math.min(255, Math.round(ab + (255 - ab) * hbBoost));

    let st = 1337;
    function rnd() {
        st = (Math.imul(st, 1664525) + 1013904223) >>> 0;
        return st / 4294967296;
    }

    const glyphStr = MR_SETTINGS.glyphs || "01";
    const count = glyphStr.length;
    const span = Math.max(1, maxLen - minLen + 1);

    for (let v = 0; v < MR_STRIP_VARIANTS; v++) {
        // Чётные варианты — передний план, нечётные — дальний полупрозрачный план
        const depthScale = (v % 2 === 0) ? 1.0 : 0.45;
        const len = minLen + Math.floor(rnd() * span);
        const px = v * cw;
        for (let step = 0; step < len; step++) {
            const rowFromTop = (maxLen - 1) - step;
            const py = rowFromTop * rh;

            let col;
            if (step === 0) {
                const ha = Math.max(10, Math.min(255, Math.round(MR_SETTINGS.headAlpha * depthScale)));
                col = ((ha << 24) | (hr << 16) | (hg << 8) | hb) >>> 0;
            } else {
                const t = 1.0 - (step / len);
                const alpha = Math.max(6, Math.min(255, Math.round(Math.pow(t, MR_SETTINGS.trailFadePower) * MR_SETTINGS.trailMaxAlpha * depthScale)));
                col = ((alpha << 24) | (ar << 16) | (ag << 8) | ab) >>> 0;
            }

            const ch = glyphStr.charAt(Math.floor(rnd() * count));
            g.GdiDrawText(ch, fnt, col, px, py, cw, rh, 0x1 | 0x4 | 0x20);
        }
    }

    bmp.ReleaseGraphics(g);
    if (fnt && typeof fnt.Dispose === "function") {
        try {
            fnt.Dispose();
        } catch (e) {}
    }
    mrStripsAtlas = bmp;
    mrAtlasKey = key;
    return mrStripsAtlas;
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

    const maxCols = 240;
    const dens = Math.max(0.05, Math.min(1.0, MR_SETTINGS.density));
    const minSpd = Math.max(10, MR_SETTINGS.minSpeed);
    const maxSpd = Math.max(minSpd, MR_SETTINGS.maxSpeed);

    const cols = [];
    for (let c = 0; c < maxCols; c++) {
        const isFar = rnd() < 0.45;
        const spdRange = maxSpd - minSpd;
        const speed = isFar
            ? (minSpd + rnd() * spdRange * 0.42)
            : (minSpd + spdRange * 0.38 + rnd() * spdRange * 0.62);

        const halfVars = MR_STRIP_VARIANTS >> 1;
        const variant = (Math.floor(rnd() * halfVars) * 2) + (isFar ? 1 : 0);

        cols.push({
            skip: rnd() > dens,
            speed: speed,
            cyclePx: 720 + Math.floor(rnd() * 520),
            phasePx: rnd() * 1200,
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

    gr.FillSolidRect(0, 0, w, h, bgCol);

    const atlas = mrGetStripsAtlas(accentCol);
    const cols = mrInitCols(seed);
    if (!atlas || !cols)
        return;

    const pos = (typeof get_panel_global_pos === "function") ? get_panel_global_pos() : { x: 0, y: 0 };
    const isPreviewBox = (w <= 460 && h <= 100 && pos.x === 0 && pos.y === 0);
    const offX = isPreviewBox ? 0 : (pos.x || 0);
    const offY = isPreviewBox ? 0 : (pos.y || 0);

    const cw = Math.max(8, MR_SETTINGS.colWidth);
    const rh = Math.max(8, MR_SETTINGS.rowHeight);
    const maxLen = Math.max(4, Math.min(32, MR_SETTINGS.maxTrailRows || 24));
    const stripH = maxLen * rh;

    const nowSec = Date.now() * 0.001;
    const totalCols = cols.length;

    const firstCol = Math.max(0, Math.floor(offX / cw));
    const lastCol = Math.floor((offX + w) / cw);

    for (let col = firstCol; col <= lastCol; col++) {
        const cfg = cols[col % totalCols];
        if (!cfg || cfg.skip)
            continue;

        const localX = col * cw - offX;
        const cycle = cfg.cyclePx;
        const headGlobalY = (nowSec * cfg.speed + cfg.phasePx) % cycle;
        const srcX = cfg.variant * cw;

        for (let k = -1; k <= 1; k++) {
            const bottomY = headGlobalY + k * cycle - offY;
            const topY = bottomY - stripH;
            if (bottomY < 0 || topY > h)
                continue;

            gr.DrawImage(
                atlas,
                localX, Math.round(topY), cw, stripH,
                srcX, 0, cw, stripH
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
    if (mrStripsAtlas) {
        try {
            mrStripsAtlas.Dispose();
        } catch (e) {}
        mrStripsAtlas = null;
    }
    mrAtlasKey = "";
}

var PANEL_ROLE = "np";
var _fbRoot = (fb.FoobarPath || "").replace(/\//g, "\\").replace(/\\+$/, "");
include(_fbRoot + "\\Data\\js\\common.js");

window.DefineScript('Now Playing', {
    author: 'JS Panel'
});

/* ============================================================================
НАСТРОЙКИ ВЕРХНЕЙ ПАНЕЛИ (NOW PLAYING) — можно менять значения ниже
============================================================================
--- СВЕЧЕНИЕ И ТЕНЬ ПОД ОБЛОЖКОЙ ("ЭФФЕКТ ПАРЕНИЯ") ---
coverGlowEnabled    : true  — включить подсветку по периметру обложки при воспроизведении
false — отключить подсветку
coverGlowAutoColor  : true  — автоматически брать доминирующий цвет из самой обложки
false — использовать акцентный цвет текущего пресета (uiTheme.accent)
coverGlowSpread     : Толщина (разлёт) свечения за края обложки в пикселях (рекомендуется 10–18).
coverGlowIntensity  : Яркость/насыщенность свечения (0.5 — едва заметно, 1.0 — стандарт, 1.8 — ярко).
coverShadowSpread   : Ширина тёмной тени по периметру обложки в пикселях (рекомендуется 4–8, 0 — без тени).
coverShadowAlpha    : Непрозрачность тени от 0 до 255 (180 — выраженная тень, 0 — убрать тень).
============================================================================ */

const NP_SETTINGS = {
    fontFamily: "Segoe UI",
    topFontSize: 24,
    topFontBold: 0,
    bottomFontSize: 15,
    bottomFontBold: 0,
    chapterFontSize: 13,
    chapterFontBold: 0,
    timeFontSize: 13,

    chaptersOnlyPodcasts: true,
    showChapterTicks: true,
    chapterTickAlpha: 210,
    chapterUseAccentCol: true,

    maxContentWidth: 800,

    showRadioTraffic: true,
    trafficDisplayMode: "session",

    coverTopPad: 10,
    coverBottomGap: 12,
    coverBorderPad: 2,

    coverGlowEnabled: true,
    coverGlowAutoColor: true,
    coverGlowSpread: 10,
    coverGlowIntensity: 1.4,
    coverShadowSpread: 5,
    coverShadowAlpha: 185,

    textLinesGap: 5,
    fadeSpeed: 22,

    barHeight: 6,
    barRadius: 3,
    knobSize: 14,
    knobBorderWidth: 1.0,
    barTimeGap: 8,
    barBottomPad: 18,
    wheelSeekSec: 10,
    wheelSeekShiftSec: 60,
    showSeekTooltip: true,

    hoverBorderAlpha: 0
};

function at(arr, idx) {
    if (!arr || idx < 0 || idx >= arr.length)
        return undefined;
    return arr.slice(idx, idx + 1).pop();
}

const knobCache = {};
function getSmoothKnob(size, fillCol) {
    const key = size + "_" + fillCol + "_" + NP_SETTINGS.knobBorderWidth;
    if (!knobCache[key]) {
        const scale = 4;
        const big = size * scale;
        const bmp = gdi.CreateImage(big, big);
        const g = bmp.GetGraphics();
        g.SetSmoothingMode(4);
        const bw = Math.round(NP_SETTINGS.knobBorderWidth * scale);
        g.FillEllipse(1, 1, big - 2, big - 2, RGB(255, 255, 255));
        g.FillEllipse(1 + bw, 1 + bw, big - 2 - bw * 2, big - 2 - bw * 2, fillCol);
        bmp.ReleaseGraphics(g);
        knobCache[key] = bmp;
    }
    return knobCache[key];
}

const tooltipBgCache = {};
function getSmoothTooltipBg(w, h, fillCol) {
    const key = w + "_" + h + "_" + (fillCol >>> 0);
    if (!tooltipBgCache[key]) {
        const scale = 4;
        const bigW = w * scale;
        const bigH = h * scale;
        const bmp = gdi.CreateImage(bigW, bigH);
        const g = bmp.GetGraphics();
        g.SetSmoothingMode(4);

        const shift = -2;
        const bw = 1.2 * scale;
        const rOuter = 5 * scale;
        const rInner = Math.max(2, rOuter - bw);

        g.FillRoundRect(2 + shift, 2 + shift, bigW - 4, bigH - 4, rOuter, rOuter, 0xCCFFFFFF);
        g.FillRoundRect(2 + bw + shift, 2 + bw + shift, bigW - 4 - bw * 2, bigH - 4 - bw * 2, rInner, rInner, fillCol);

        bmp.ReleaseGraphics(g);
        tooltipBgCache[key] = bmp;
    }
    return tooltipBgCache[key];
}

// --- ИЗВЛЕЧЕНИЕ ДОМИНИРУЮЩЕГО ЦВЕТА ИЗ ОБЛОЖКИ ---
function extract_cover_glow_color(img, fallbackCol) {
    if (!img)
        return fallbackCol;
    let tiny = null;
    try {
        const sz = 20;
        tiny = img.Resize(sz, sz);
        if (!tiny)
            return fallbackCol;
        const raw = tiny.GetColourSchemeJSON(12);
        const list = JSON.parse(raw);
        if (!Array.isArray(list) || list.length === 0)
            return fallbackCol;

        let bestCol = null;
        let bestScore = -1;

        for (let i = 0; i < list.length; i++) {
            const item = list[i];
            if (!item || typeof item.col !== "number")
                continue;
            const c = item.col >>> 0;
            const freq = typeof item.freq === "number" ? item.freq : 0.05;
            const r = (c >> 16) & 0xFF;
            const g = (c >> 8) & 0xFF;
            const b = c & 0xFF;

            const max = Math.max(r, g, b);
            const min = Math.min(r, g, b);
            const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
            const sat = max === 0 ? 0 : (max - min) / max;

            if (luma < 0.08 || luma > 0.94)
                continue;

            const score = freq * (0.35 + Math.pow(sat, 1.35) * 3.2) * (1.0 - Math.abs(luma - 0.52) * 0.6);
            if (score > bestScore) {
                bestScore = score;
                bestCol = c;
            }
        }

        if (bestCol !== null) {
            let r = (bestCol >> 16) & 0xFF;
            let g = (bestCol >> 8) & 0xFF;
            let b = bestCol & 0xFF;
            const max = Math.max(r, g, b);
            if (max > 10 && max < 165) {
                const boost = 165 / max;
                r = Math.min(255, Math.round(r * boost));
                g = Math.min(255, Math.round(g * boost));
                b = Math.min(255, Math.round(b * boost));
            }
            return ((0xFF << 24) | (r << 16) | (g << 8) | b) >>> 0;
        }
    } catch (e) { }
    finally {
        if (tiny && typeof tiny.Dispose === "function") {
            try {
                tiny.Dispose();
            } catch (e) { }
        }
    }
    return fallbackCol;
}

// --- КЭШ СВЕЧЕНИЯ И ТЕНИ ПО ПЕРИМЕТРУ ОБЛОЖКИ ---
const coverBackdropCache = {};
function get_cover_backdrop_bmp(iw, ih, glowCol) {
    const gcRgb = glowCol & 0x00FFFFFF;
    const glowSpread = Math.max(2, Math.round(NP_SETTINGS.coverGlowSpread || 14));
    const intensity = Math.max(0.1, Math.min(3.0, NP_SETTINGS.coverGlowIntensity || 1.05));
    const shSpread = Math.max(0, Math.round(NP_SETTINGS.coverShadowSpread !== undefined ? NP_SETTINGS.coverShadowSpread : 5));
    const shAlpha = Math.max(0, Math.min(255, NP_SETTINGS.coverShadowAlpha !== undefined ? NP_SETTINGS.coverShadowAlpha : 185));

    const pad = Math.max(glowSpread, shSpread) + 4;
    const bw = iw + pad * 2;
    const bh = ih + pad * 2;
    const key = iw + "_" + ih + "_" + gcRgb + "_" + glowSpread + "_" + intensity + "_" + shSpread + "_" + shAlpha;

    if (!coverBackdropCache[key]) {
        const keys = Object.keys(coverBackdropCache);
        if (keys.length > 4) {
            for (let k = 0; k < keys.length; k++) {
                const entry = coverBackdropCache[keys[k]];
                if (entry && entry.bmp && typeof entry.bmp.Dispose === "function") {
                    try {
                        entry.bmp.Dispose();
                    } catch (e) { }
                }
                delete coverBackdropCache[keys[k]];
            }
        }

        const bmp = gdi.CreateImage(bw, bh);
        const g = bmp.GetGraphics();
        g.SetSmoothingMode(4);

        if (NP_SETTINGS.coverGlowEnabled) {
            const steps = 18;
            for (let i = steps; i >= 1; i--) {
                const t = i / steps;
                const d = glowSpread * t;
                const falloff = Math.pow(1.0 - t * 0.88, 1.45);
                const alpha = Math.max(1, Math.min(255, Math.round(18 * intensity * falloff)));
                const col = ((alpha << 24) | gcRgb) >>> 0;
                const rx = Math.round(pad - d);
                const ry = Math.round(pad - d);
                const rw = Math.round(iw + d * 2);
                const rh = Math.round(ih + d * 2);
                const rad = Math.max(2, Math.round(2 + d * 0.55));
                g.FillRoundRect(rx, ry, rw, rh, rad, rad, col);
            }
        }

        if (shAlpha > 0 && shSpread > 0) {
            const shLayers = 6;
            for (let s = shLayers; s >= 1; s--) {
                const t = s / shLayers;
                const d = shSpread * t;
                const layerA = Math.max(1, Math.round((shAlpha / shLayers) * (1.0 - (t - 1 / shLayers) * 0.85)));
                const shCol = ((layerA << 24) | 0x000000) >>> 0;
                const rx = Math.round(pad - d);
                const ry = Math.round(pad - d);
                const rw = Math.round(iw + d * 2);
                const rh = Math.round(ih + d * 2);
                const rad = Math.max(2, Math.round(2 + d * 0.5));
                g.FillRoundRect(rx, ry, rw, rh, rad, rad, shCol);
            }
        }

        bmp.ReleaseGraphics(g);
        coverBackdropCache[key] = {
            bmp: bmp,
            padX: pad,
            padY: pad
        };
    }
    return coverBackdropCache[key];
}

let fontTop = gdi.Font(NP_SETTINGS.fontFamily, NP_SETTINGS.topFontSize, NP_SETTINGS.topFontBold);
let fontBottom = gdi.Font(NP_SETTINGS.fontFamily, NP_SETTINGS.bottomFontSize, NP_SETTINGS.bottomFontBold);
let fontChapter = gdi.Font(NP_SETTINGS.fontFamily, NP_SETTINGS.chapterFontSize, NP_SETTINGS.chapterFontBold);
let fontTime = gdi.Font(NP_SETTINGS.fontFamily, NP_SETTINGS.timeFontSize, 0);
const fontTooltip = gdi.Font(NP_SETTINGS.fontFamily, 11, 0);

let uiTheme = load_theme();
let baseManualTheme = load_theme();
if (typeof set_active_language === "function") {
    set_active_language(uiTheme.lang || "en");
}

function rgb_to_hsl_obj(c) {
    const r = ((c >> 16) & 0xFF) / 255;
    const g = ((c >> 8) & 0xFF) / 255;
    const b = (c & 0xFF) / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    let h = 0;
    let s = 0;
    const l = (max + min) / 2;
    if (max !== min) {
        const d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
        else if (max === g) h = (b - r) / d + 2;
        else h = (r - g) / d + 4;
        h *= 60;
    }
    return { h: h, s: s, l: l };
}

function hsl_to_argb_np(h, s, l) {
    h = ((h % 360) + 360) % 360;
    s = Math.max(0, Math.min(1, s));
    l = Math.max(0, Math.min(1, l));
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = l - c / 2;
    let r1 = 0, g1 = 0, b1 = 0;
    if (h < 60) { r1 = c; g1 = x; b1 = 0; }
    else if (h < 120) { r1 = x; g1 = c; b1 = 0; }
    else if (h < 180) { r1 = 0; g1 = c; b1 = x; }
    else if (h < 240) { r1 = 0; g1 = x; b1 = c; }
    else if (h < 300) { r1 = x; g1 = 0; b1 = c; }
    else { r1 = c; g1 = 0; b1 = x; }
    const r = Math.round((r1 + m) * 255);
    const g = Math.round((g1 + m) * 255);
    const b = Math.round((b1 + m) * 255);
    return ((0xFF << 24) | (r << 16) | (g << 8) | b) >>> 0;
}

function get_luma_np(col) {
    const r = (col >> 16) & 0xFF;
    const g = (col >> 8) & 0xFF;
    const b = col & 0xFF;
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

function lerp_argb_np(c1, c2, t) {
    const r1 = (c1 >> 16) & 0xFF, g1 = (c1 >> 8) & 0xFF, b1 = c1 & 0xFF;
    const r2 = (c2 >> 16) & 0xFF, g2 = (c2 >> 8) & 0xFF, b2 = c2 & 0xFF;
    const r = Math.round(r1 + (r2 - r1) * t);
    const g = Math.round(g1 + (g2 - g1) * t);
    const b = Math.round(b1 + (b2 - b1) * t);
    return ((0xFF << 24) | (r << 16) | (g << 8) | b) >>> 0;
}

function hue_distance_deg(h1, h2) {
    const d = Math.abs(((h1 - h2) % 360 + 360) % 360);
    return d > 180 ? (360 - d) : d;
}

function build_adaptive_cover_palette(img) {
    if (!img)
        return null;
    let tiny = null;
    const swatches = new Array();
    try {
        const sampleSz = Math.min(96, Math.max(32, Math.min(img.Width, img.Height)));
        tiny = img.Resize(sampleSz, sampleSz);
        if (tiny) {
            const raw = tiny.GetColourSchemeJSON(16);
            const list = JSON.parse(raw);
            if (Array.isArray(list)) {
                for (let i = 0; i < list.length; i++) {
                    const item = list.at(i);
                    if (!item || typeof item.col !== "number")
                        continue;
                    const c = item.col >>> 0;
                    const freq = typeof item.freq === "number" ? item.freq : 0.05;
                    const hsl = rgb_to_hsl_obj(c);
                    swatches.push({
                        col: c,
                        freq: freq,
                        h: hsl.h,
                        s: hsl.s,
                        l: hsl.l
                    });
                }
            }
        }
    } catch (e) { }
    finally {
        if (tiny && typeof tiny.Dispose === "function") {
            try { tiny.Dispose(); } catch (e) { }
        }
    }

    if (swatches.length === 0) {
        const fallback = extract_cover_glow_color(img, 0);
        if (!fallback)
            return null;
        const fh = rgb_to_hsl_obj(fallback);
        swatches.push({ col: fallback, freq: 1.0, h: fh.h, s: fh.s, l: fh.l });
    }

    // 1. Фон берём от цвета, занимающего наибольшую площадь (с учётом светлых и тёмных обложек)
    let bgPick = swatches.at(0);
    let bestBgScore = -1;
    let lightArea = 0;
    for (let i = 0; i < swatches.length; i++) {
        const sw = swatches.at(i);
        if (sw.l > 0.68)
            lightArea += sw.freq;
        if (sw.l < 0.03 || sw.l > 0.97)
            continue;
        const satBonus = sw.s >= 0.14 ? (1.0 + sw.s * 1.35) : 0.65;
        const score = sw.freq * satBonus;
        if (score > bestBgScore) {
            bestBgScore = score;
            bgPick = sw;
        }
    }
    const isLightTheme = Boolean(lightArea >= 0.58 && bgPick.l >= 0.62);
    const bgHasHue = (bgPick.s >= 0.14);

    // 2. Акцент ищем среди насыщенных цветов обложки (если фон цветной — с другим оттенком)
    let accPick = null;
    let bestAccScore = -1;
    for (let j = 0; j < swatches.length; j++) {
        const sw = swatches.at(j);
        if (sw.freq < 0.005 || sw.l < 0.08 || sw.l > 0.93 || sw.s < 0.16)
            continue;
        const hDiff = bgHasHue ? hue_distance_deg(sw.h, bgPick.h) : 90;
        if (bgHasHue && hDiff < 25)
            continue;
        const diffFactor = Math.min(1.75, 0.85 + (hDiff / 160));
        const lumaFactor = 1.0 - Math.abs(sw.l - 0.50) * 0.45;
        const score = Math.pow(sw.s, 1.55) * Math.pow(sw.freq, 0.30) * diffFactor * lumaFactor;
        if (score > bestAccScore) {
            bestAccScore = score;
            accPick = sw;
        }
    }

    // Если отдельного второго оттенка нет — берём самый насыщенный цвет с обложки (не серый фон)
    if (!accPick) {
        let bestChromaScore = -1;
        for (let k = 0; k < swatches.length; k++) {
            const sw = swatches.at(k);
            if (sw.freq < 0.004 || sw.l < 0.08 || sw.l > 0.93 || sw.s < 0.14)
                continue;
            const score = Math.pow(sw.s, 1.5) * Math.pow(sw.freq, 0.35);
            if (score > bestChromaScore) {
                bestChromaScore = score;
                accPick = sw;
            }
        }
    }
    if (!accPick)
        accPick = bgPick;

    // 3. Цвет основного шрифта (ищем 3-й цвет обложки или тонируем от акцента/фона с гарантией контраста)
    let txtPick = null;
    let bestTxtScore = -1;
    for (let m = 0; m < swatches.length; m++) {
        const sw = swatches.at(m);
        if (sw.freq < 0.02 || sw.s < 0.16)
            continue;
        const diffBg = hue_distance_deg(sw.h, bgPick.h);
        const diffAcc = hue_distance_deg(sw.h, accPick.h);
        if (diffBg >= 32 && diffAcc >= 30) {
            const score = sw.s * Math.sqrt(sw.freq) * (1.0 + diffBg / 180);
            if (score > bestTxtScore) {
                bestTxtScore = score;
                txtPick = sw;
            }
        }
    }
    if (!txtPick) {
        txtPick = (accPick.s >= 0.18) ? accPick : bgPick;
    }

    const isBgMono = (bgPick.s < 0.12);
    const bgSat = isBgMono
        ? (isLightTheme ? 0.05 : 0.04)
        : (isLightTheme ? Math.max(0.14, Math.min(0.28, bgPick.s * 0.36)) : Math.max(0.24, Math.min(0.42, bgPick.s * 0.48)));
    const bgLight = isLightTheme
        ? (isBgMono ? 0.92 : 0.89)
        : (isBgMono ? 0.095 : 0.112);
    const bgCol = hsl_to_argb_np(bgPick.h, bgSat, bgLight);

    const isAccMono = (accPick.s < 0.12);
    const accSat = isAccMono ? 0.10 : Math.max(0.66, Math.min(0.95, accPick.s * 1.15));
    const accLight = isLightTheme
        ? (isAccMono ? 0.28 : Math.max(0.38, Math.min(0.52, accPick.l)))
        : (isAccMono ? 0.74 : Math.max(0.52, Math.min(0.66, accPick.l)));
    const accentCol = hsl_to_argb_np(accPick.h, accSat, accLight);

    const isTxtMono = (txtPick.s < 0.14);
    const txtSat = isTxtMono ? 0.06 : Math.max(0.24, Math.min(0.44, txtPick.s * 0.55));
    const txtLight = isLightTheme ? 0.15 : 0.88;
    const textCol = hsl_to_argb_np(txtPick.h, txtSat, txtLight);

    const selTextCol = get_luma_np(accentCol) > 0.54 ? 0xFF000000 : 0xFFFFFFFF;
    const sliderBgCol = lerp_argb_np(bgCol, textCol, 0.22);

    return {
        bg: bgCol,
        text: textCol,
        accent: accentCol,
        sliderFill: accentCol,
        sliderBg: sliderBgCol,
        selText: selTextCol
    };
}

let adaptiveThemeAnimTimer = null;
let adaptiveThemeFallbackTimer = null;

function stop_adaptive_theme_timers() {
    if (adaptiveThemeAnimTimer) {
        window.ClearInterval(adaptiveThemeAnimTimer);
        adaptiveThemeAnimTimer = null;
    }
    if (adaptiveThemeFallbackTimer) {
        window.ClearTimeout(adaptiveThemeFallbackTimer);
        adaptiveThemeFallbackTimer = null;
    }
}

function animate_to_target_palette(targetPal) {
    if (!targetPal)
        return;
    if (adaptiveThemeAnimTimer) {
        window.ClearInterval(adaptiveThemeAnimTimer);
        adaptiveThemeAnimTimer = null;
    }
    if ((uiTheme.bg >>> 0) === (targetPal.bg >>> 0) &&
        (uiTheme.accent >>> 0) === (targetPal.accent >>> 0) &&
        (uiTheme.text >>> 0) === (targetPal.text >>> 0)) {
        return;
    }

    uiTheme.bg = targetPal.bg;
    uiTheme.text = targetPal.text;
    uiTheme.accent = targetPal.accent;
    uiTheme.sliderFill = targetPal.sliderFill;
    uiTheme.sliderBg = targetPal.sliderBg;
    uiTheme.selText = targetPal.selText;

    clear_np_scene_cache();
    reset_matte_cache();
    window.NotifyOthers("ui_theme_changed", JSON.stringify({
        bg: targetPal.bg,
        text: targetPal.text,
        accent: targetPal.accent,
        sliderFill: targetPal.sliderFill,
        sliderBg: targetPal.sliderBg,
        selText: targetPal.selText,
        adaptiveCover: Boolean(uiTheme.adaptiveCover),
        _isAdaptiveTick: true
    }));
    window.Repaint();
}

function update_adaptive_theme_for_cover(img) {
    if (!uiTheme.adaptiveCover)
        return;
    if (adaptiveThemeFallbackTimer) {
        window.ClearTimeout(adaptiveThemeFallbackTimer);
        adaptiveThemeFallbackTimer = null;
    }
    if (img) {
        const pal = build_adaptive_cover_palette(img);
        if (pal) {
            animate_to_target_palette(pal);
        }
    } else {
        adaptiveThemeFallbackTimer = window.SetTimeout(function () {
            adaptiveThemeFallbackTimer = null;
            if (!uiTheme.adaptiveCover || currentArt)
                return;
            const freshBase = load_theme();
            baseManualTheme = freshBase;
            animate_to_target_palette({
                bg: freshBase.bg,
                text: freshBase.text,
                accent: freshBase.accent,
                sliderFill: freshBase.sliderFill || freshBase.accent,
                sliderBg: freshBase.sliderBg || 0xFF373A40,
                selText: freshBase.selText
            });
        }, 650);
    }
}

let isModalOpenInPlaylist = false;
function rebuild_np_fonts() {
    const fam = uiTheme.fontFamily || NP_SETTINGS.fontFamily;
    const baseSz = uiTheme.fontSize || 13;
    const delta = baseSz - 13;
    const oldFonts = [fontTop, fontBottom, fontChapter, fontTime];
    for (let i = 0; i < oldFonts.length; i++) {
        if (oldFonts[i] && typeof oldFonts[i].Dispose === "function") {
            try { oldFonts[i].Dispose(); } catch (e) { }
        }
    }
    fontTop = gdi.Font(fam, Math.max(12, NP_SETTINGS.topFontSize + delta), NP_SETTINGS.topFontBold);
    fontBottom = gdi.Font(fam, Math.max(10, NP_SETTINGS.bottomFontSize + delta), NP_SETTINGS.bottomFontBold);
    fontChapter = gdi.Font(fam, Math.max(9, NP_SETTINGS.chapterFontSize + delta), NP_SETTINGS.chapterFontBold);
    fontTime = gdi.Font(fam, Math.max(9, NP_SETTINGS.timeFontSize + delta), 0);
}

rebuild_np_fonts();
const tfArtist = fb.TitleFormat("[%artist%]");
const tfAlbumTitle = fb.TitleFormat("[%album% · ]%title%[ · $year(%date%)]");
const tfRadioTop = fb.TitleFormat("$if2(%stream_name%,%title%)");
const tfRadioBottom = fb.TitleFormat("[%artist% · ]%title%");
const tfPath = fb.TitleFormat("%path%");
const tfBitrate = fb.TitleFormat("[%bitrate%]");
// ============================================================================
// ПАРСЕР ГЛАВ MP3 (ID3v2 CHAP) ЧЕРЕЗ ВНЕШНИЙ Data\read_chapters.vbs
// ============================================================================
let currentChapters = new Array();
let currentChaptersPath = "";
let lastChapterDebug = "";
let chapterRect = {
    x: 0,
    y: 0,
    w: 0,
    h: 0
};
let hoverChapter = false;
let chapterTimer = null;
let chapterPollTimer = null;
let pendingOpenChaptersModal = false;
let modalChapterRequest = null;
const CHAPTER_VBS = ROOT_DIR + "Data" + BS + "read_chapters.vbs";
function is_podcast_context() {
    if (!NP_SETTINGS.chaptersOnlyPodcasts)
        return true;
    try {
        if (!utils.IsFile(LAST_TRACKS_FILE))
            return false;
        const data = JSON.parse(utils.ReadTextFile(LAST_TRACKS_FILE));
        if (!data || typeof data !== "object")
            return false;
        let plIdx = -1;
        const playing = plman.GetPlayingItemLocation();
        if (fb.IsPlaying && playing.IsValid) {
            plIdx = playing.PlaylistIndex;
        } else {
            plIdx = plman.ActivePlaylist;
        }
        if (plIdx < 0 || plIdx >= plman.PlaylistCount)
            return false;
        const plName = plman.GetPlaylistName(plIdx);
        const entry = data[plName];
        return Boolean(entry && typeof entry === "object" && entry.podcast === true);
    } catch (e) {
        return false;
    }
}
function parse_chapters_output_text(outText) {
    const rawList = new Array();
    const lines = outText.split("\n");
    for (let i = 0; i < lines.length; i++) {
        const line = at(lines, i);
        if (!line)
            continue;
        const sep = line.indexOf("|");
        if (sep < 0)
            continue;
        const startSec = parseFloat(line.slice(0, sep));
        const title = line.slice(sep + 1).split("\0").join("").trim();
        if (!isNaN(startSec)) {
            rawList.push({
                start: startSec,
                title: title || L("chapter_default", rawList.length + 1)
            });
        }
    }
    rawList.sort(function (a, b) {
        return a.start - b.start;
    });
    const dedup = new Array();
    for (let j = 0; j < rawList.length; j++) {
        const curItem = at(rawList, j);
        const prevItem = dedup.length > 0 ? at(dedup, dedup.length - 1) : null;
        if (!prevItem || Math.abs(curItem.start - prevItem.start) >= 0.5) {
            dedup.push({
                index: dedup.length,
                start: curItem.start,
                title: curItem.title
            });
        }
    }
    return dedup;
}
function broadcast_chapters_state(openModalNow) {
    const payloadStr = JSON.stringify({
        path: currentChaptersPath,
        title: lastState.bottomText || lastState.topText || "",
        chapters: currentChapters
    });
    if (openModalNow) {
        if (currentChapters.length > 0) {
            isModalOpenInPlaylist = true;
            window.NotifyOthers("open_podcast_chapters", payloadStr);
        }
    } else {
        window.NotifyOthers("update_podcast_chapters", payloadStr);
    }
}
function schedule_refresh_chapters(forceRefresh) {
    if (chapterTimer) {
        window.ClearTimeout(chapterTimer);
        chapterTimer = null;
    }
    if (chapterPollTimer) {
        window.ClearInterval(chapterPollTimer);
        chapterPollTimer = null;
    }
    chapterTimer = window.SetTimeout(function () {
        chapterTimer = null;
        const req = modalChapterRequest;
        modalChapterRequest = null;
        let path = "";
        if (req && req.path) {
            path = req.path;
        } else {
            const h = fb.GetNowPlaying() || fb.GetFocusItem();
            if (!h) {
                currentChapters = new Array();
                currentChaptersPath = "";
                pendingOpenChaptersModal = false;
                broadcast_chapters_state(false);
                window.Repaint();
                return;
            }
            path = h.Path;
            if (!forceRefresh && path === currentChaptersPath)
                return;
            currentChaptersPath = path;
            currentChapters = new Array();
            if (is_radio_handle(h)) {
                lastChapterDebug = L("np_dbg_radio");
                pendingOpenChaptersModal = false;
                broadcast_chapters_state(false);
                window.Repaint();
                return;
            }
            if (!is_podcast_context()) {
                lastChapterDebug = L("np_dbg_not_podcast");
                pendingOpenChaptersModal = false;
                broadcast_chapters_state(false);
                window.Repaint();
                return;
            }
        }
        if (!path || !path.toLowerCase().endsWith(".mp3")) {
            if (!req) {
                lastChapterDebug = L("np_dbg_not_mp3");
                pendingOpenChaptersModal = false;
                broadcast_chapters_state(false);
                window.Repaint();
            }
            return;
        }
        if (!utils.IsFile(CHAPTER_VBS)) {
            if (!req) {
                lastChapterDebug = L("np_dbg_no_vbs");
                pendingOpenChaptersModal = false;
                broadcast_chapters_state(false);
                window.Repaint();
            }
            return;
        }
        const filePath = normalize_fs_path(path);
        if (!utils.IsFile(filePath)) {
            if (!req) {
                lastChapterDebug = L("np_dbg_no_file");
                pendingOpenChaptersModal = false;
                broadcast_chapters_state(false);
                window.Repaint();
            }
            return;
        }
        const reqId = Date.now() + "_" + Math.floor(Math.random() * 100000);
        const tempBase = SYS_TEMP_DIR || (ROOT_DIR + "Data" + BS);
        const outFile = tempBase + "radobar_chap_" + reqId + ".txt";
        const jobFile = tempBase + "radobar_job_" + reqId + ".txt";
        try {
            utils.WriteTextFile(jobFile, filePath + "\r\n" + outFile);
            const wsh = new ActiveXObject("WScript.Shell");
            const t0 = Date.now();
            wsh.Run('wscript.exe /' + '/B /' + '/Nologo "' + CHAPTER_VBS + '" "' + jobFile + '"', 0, false);
            let attempts = 0;
            chapterPollTimer = window.SetInterval(function () {
                attempts++;
                if (utils.IsFile(outFile)) {
                    window.ClearInterval(chapterPollTimer);
                    chapterPollTimer = null;
                    const elapsed = Date.now() - t0;
                    let outText = "";
                    try {
                        outText = utils.ReadTextFile(outFile);
                    } catch (e) { }
                    try {
                        const fso2 = new ActiveXObject("Scripting.FileSystemObject");
                        if (fso2.FileExists(outFile)) fso2.DeleteFile(outFile, true);
                        if (fso2.FileExists(jobFile)) fso2.DeleteFile(jobFile, true);
                    } catch (e) { }
                    const trimmed = String(outText || "").trim();
                    let errStr = "";
                    let chapters = new Array();
                    if (!trimmed || trimmed === "NONE" || trimmed === "NO_ID3" || trimmed === "NO_FILE" || trimmed.indexOf("ERR:") === 0) {
                        errStr = trimmed || "EMPTY";
                    } else {
                        chapters = parse_chapters_output_text(trimmed);
                        if (chapters.length === 0)
                            errStr = "EMPTY";
                    }
                    if (req) {
                        if (!errStr && chapters.length > 0) {
                            isModalOpenInPlaylist = true;
                            window.NotifyOthers("open_podcast_chapters", JSON.stringify({
                                path: req.path,
                                title: req.title,
                                plIndex: req.plIndex,
                                rowIndex: req.rowIndex,
                                chapters: chapters
                            }));
                        }
                    } else {
                        if (errStr) {
                            currentChapters = new Array();
                            lastChapterDebug = "VBS: " + errStr + " [" + elapsed + " ms]";
                        } else {
                            currentChapters = chapters;
                            lastChapterDebug = "ID3v2 CHAP (" + currentChapters.length + ") [" + elapsed + " ms]";
                        }
                        const shouldOpen = pendingOpenChaptersModal;
                        pendingOpenChaptersModal = false;
                        broadcast_chapters_state(shouldOpen);
                        window.Repaint();
                    }
                } else if (attempts >= 360) {
                    window.ClearInterval(chapterPollTimer);
                    chapterPollTimer = null;
                    try {
                        const fsoTimeout = new ActiveXObject("Scripting.FileSystemObject");
                        if (fsoTimeout.FileExists(jobFile)) {
                            fsoTimeout.DeleteFile(jobFile, true);
                        }
                    } catch (e) { }
                    if (!req) {
                        lastChapterDebug = L("np_dbg_timeout");
                        pendingOpenChaptersModal = false;
                        broadcast_chapters_state(false);
                        window.Repaint();
                    }
                }
            }, 5);
        } catch (e) {
            if (!req) {
                currentChapters = new Array();
                lastChapterDebug = L("np_dbg_err", e.message);
                pendingOpenChaptersModal = false;
                broadcast_chapters_state(false);
                window.Repaint();
            }
        }
    }, 10);
}
function get_chapter_at_time(sec) {
    if (!currentChapters || currentChapters.length === 0)
        return null;
    let found = at(currentChapters, 0);
    for (let i = 0; i < currentChapters.length; i++) {
        const item = at(currentChapters, i);
        if (sec + 0.25 >= item.start) {
            found = item;
        } else {
            break;
        }
    }
    return found;
}
function open_chapters_menu() {
    if (!currentChapters || currentChapters.length === 0)
        return;
    broadcast_chapters_state(true);
}
// --- Счётчик трафика и времени радио ---
let sessionRadioBytes = 0;
let totalRadioBytes = 0;
let totalRadioSeconds = 0;
let lastPlaybackPos = 0;
let trafficSaveCounter = 0;
let leftLabelRect = {
    x: 0,
    y: 0,
    w: 0,
    h: 0
};
let rightLabelRect = {
    x: 0,
    y: 0,
    w: 0,
    h: 0
};
let hoverLeftTime = false;
let hoverTraffic = false;
let hoverBar = false;
let hoverBarX = 0;
function load_traffic() {
    try {
        if (utils.IsFile(TRAFFIC_FILE)) {
            const data = JSON.parse(utils.ReadTextFile(TRAFFIC_FILE));
            if (data) {
                if (typeof data.totalBytes === "number")
                    totalRadioBytes = Math.max(0, data.totalBytes);
                if (typeof data.totalSeconds === "number")
                    totalRadioSeconds = Math.max(0, data.totalSeconds);
            }
        }
    } catch (e) { }
}
function save_traffic() {
    try {
        utils.WriteTextFile(TRAFFIC_FILE, JSON.stringify({
            totalBytes: Math.round(totalRadioBytes),
            totalSeconds: Math.round(totalRadioSeconds)
        }, null, 2));
    } catch (e) { }
}
function format_bytes(bytes) {
    if (bytes < 1024)
        return Math.round(bytes) + " " + L("unit_b");
    const kb = bytes / 1024;
    if (kb < 1024)
        return kb.toFixed(0) + " " + L("unit_kb");
    const mb = kb / 1024;
    if (mb < 1024)
        return mb.toFixed(mb < 100 ? 1 : 0) + " " + L("unit_mb");
    const gb = mb / 1024;
    return gb.toFixed(2) + " " + L("unit_gb");
}
function update_radio_traffic() {
    if (!fb.IsPlaying || fb.IsPaused || !is_radio()) {
        lastPlaybackPos = 0;
        return;
    }
    const curPos = fb.PlaybackTime;
    const dtSec = curPos - lastPlaybackPos;
    if (lastPlaybackPos > 0 && dtSec > 0 && dtSec < 10) {
        const kbps = parseFloat(tfBitrate.Eval()) || 128;
        const addedBytes = (kbps * 1000 / 8) * dtSec;
        sessionRadioBytes += addedBytes;
        totalRadioBytes += addedBytes;
        totalRadioSeconds += dtSec;
        trafficSaveCounter++;
        if (trafficSaveCounter >= 15) {
            trafficSaveCounter = 0;
            save_traffic();
        }
    }
    lastPlaybackPos = curPos;
}
load_traffic();
let hover = false;
let is_dragging = false;
let bar_rect = {
    x: 0,
    y: 0,
    w: 0,
    h: NP_SETTINGS.barHeight
};
let lockedStationUrl = "";
let lockedStationName = "";
let lockedRadioArt = null;
let currentArt = null;
let prevArt = null;
let npOnlineArtTimer = null;
let npOnlineArtCancel = null;
let npOnlineArtQueryKey = "";
let npOnlineArtImgPath = "";
let npHasOnlineTrackArt = false;

function stop_np_online_art_search() {
    if (npOnlineArtTimer) {
        window.ClearTimeout(npOnlineArtTimer);
        npOnlineArtTimer = null;
    }
    if (typeof npOnlineArtCancel === "function") {
        npOnlineArtCancel();
        npOnlineArtCancel = null;
    }
}

function schedule_np_online_art_search(h, debounceMs) {
    stop_np_online_art_search();
    if (!h)
        return;

    const radioMode = is_radio_handle(h);
    let artist = "";
    let title = "";
    let album = "";

    if (radioMode) {
        const stName = String(lockedStationName || tfRadioTop.EvalWithMetadb(h) || "").trim();
        const rawStream = fb.IsPlaying ? String(tfRadioBottom.Eval() || "").trim() : String(tfRadioBottom.EvalWithMetadb(h) || "").trim();
        const parsed = parse_radio_stream_meta(rawStream, stName);
        if (!parsed.hasTrack) {
            npOnlineArtQueryKey = "";
            npOnlineArtImgPath = "";
            return;
        }
        artist = parsed.artist;
        title = parsed.title;
    } else {
        artist = String(tfArtist.EvalWithMetadb(h) || "").trim();
        title = String(tfPureTitle.EvalWithMetadb(h) || "").trim();
        album = String(tfPureAlbum.EvalWithMetadb(h) || "").trim();
    }

    if (!title && !artist)
        return;

    const qKey = (radioMode ? "R|" : "F|") + String(h.Path).toLowerCase() + "|" + artist.toLowerCase() + "|" + title.toLowerCase();
    if (qKey === npOnlineArtQueryKey && npOnlineArtImgPath && utils.IsFile(npOnlineArtImgPath)) {
        if (!npHasOnlineTrackArt) {
            const cachedBmp = load_image_unlocked(npOnlineArtImgPath, 160);
            if (cachedBmp) {
                npHasOnlineTrackArt = true;
                artLoaded = true;
                start_cover_fade(cachedBmp);
                window.Repaint();
            }
        }
        return;
    }

    npOnlineArtQueryKey = qKey;
    npOnlineArtImgPath = "";

    const delay = Math.max(10, debounceMs || 0);
    npOnlineArtTimer = window.SetTimeout(function () {
        npOnlineArtTimer = null;
        if (typeof fetch_online_cover_async !== "function")
            return;
        npOnlineArtCancel = fetch_online_cover_async({
            isRadio: radioMode,
            artist: artist,
            title: title,
            album: album
        }, function (foundPath) {
            npOnlineArtCancel = null;
            if (npOnlineArtQueryKey !== qKey)
                return;
            if (foundPath && utils.IsFile(foundPath)) {
                npOnlineArtImgPath = foundPath;
                const onlineBmp = load_image_unlocked(foundPath, 160);
                if (onlineBmp) {
                    npHasOnlineTrackArt = true;
                    artLoaded = true;
                    start_cover_fade(onlineBmp);
                    window.NotifyOthers("np_online_cover_updated", JSON.stringify({
                        path: String(h.Path || ""),
                        isRadio: radioMode,
                        artist: artist,
                        title: title,
                        imgPath: foundPath
                    }));
                    window.Repaint();
                }
            } else {
                npOnlineArtImgPath = "";
                if (npHasOnlineTrackArt) {
                    npHasOnlineTrackArt = false;
                    const fallbackImg = radioMode ? find_radio_cover(h) : null;
                    start_cover_fade(fallbackImg);
                    window.Repaint();
                }
            }
        });
    }, delay);
}

let currentArtGlowCol = null;
let prevArtGlowCol = null;
let artAlpha = 255;
let fadeTimer = null;
let currentArtPath = "";
let artLoaded = false;
let retryTimer = null;
let lastState = {
    hasData: false,
    topText: "",
    bottomText: "",
    len: 0,
    wasRadio: false
};
function dispose_img_safe(img) {
    if (img && img !== lockedRadioArt && typeof img.Dispose === "function") {
        try {
            img.Dispose();
        } catch (e) { }
    }
}
function start_cover_fade(newImg) {
    if (currentArt === newImg)
        return;
    if (fadeTimer) {
        window.ClearInterval(fadeTimer);
        fadeTimer = null;
    }
    if (prevArt && prevArt !== newImg) {
        dispose_img_safe(prevArt);
    }
    prevArt = currentArt;
    prevArtGlowCol = currentArtGlowCol;
    currentArt = newImg;
    currentArtGlowCol = (newImg && NP_SETTINGS.coverGlowAutoColor)
        ? extract_cover_glow_color(newImg, uiTheme.accent)
        : null;
    update_adaptive_theme_for_cover(newImg);
    artAlpha = 0;
    fadeTimer = window.SetInterval(function () {
        artAlpha += NP_SETTINGS.fadeSpeed;
        if (artAlpha >= 255) {
            artAlpha = 255;
            if (prevArt) {
                dispose_img_safe(prevArt);
                prevArt = null;
                prevArtGlowCol = null;
            }
            window.ClearInterval(fadeTimer);
            fadeTimer = null;
        }
        window.Repaint();
    }, 16);
}
function get_art_fit_rect(img, artX, artY, artSize, aw, ah) {
    if (!img || aw <= 0 || ah <= 0)
        return null;
    const s = Math.min(aw / img.Width, ah / img.Height);
    const iw = Math.round(img.Width * s);
    const ih = Math.round(img.Height * s);
    const ix = artX + Math.round((artSize - iw) / 2);
    const iy = artY + Math.round((artSize - ih) / 2);
    return {
        x: ix,
        y: iy,
        w: iw,
        h: ih
    };
}
let scaledArtCache = { src: null, w: 0, h: 0, bmp: null };
function clear_scaled_art_cache() {
    if (scaledArtCache.bmp && typeof scaledArtCache.bmp.Dispose === "function") {
        try {
            scaledArtCache.bmp.Dispose();
        } catch (e) { }
    }
    scaledArtCache = { src: null, w: 0, h: 0, bmp: null };
}
function get_scaled_art_bmp(img, targetW, targetH) {
    if (!img || targetW <= 0 || targetH <= 0)
        return null;
    if (img.Width <= targetW + 8 && img.Height <= targetH + 8)
        return img;
    if (scaledArtCache.src === img && scaledArtCache.w === targetW && scaledArtCache.h === targetH && scaledArtCache.bmp) {
        return scaledArtCache.bmp;
    }
    clear_scaled_art_cache();
    const resized = img.Resize(targetW, targetH);
    if (resized) {
        scaledArtCache = { src: img, w: targetW, h: targetH, bmp: resized };
        return resized;
    }
    return img;
}
function draw_art_with_glow(gr, img, artX, artY, artSize, aw, ah, alpha, showGlowAndShadow, customGlowCol) {
    if (!img || aw <= 0 || ah <= 0 || alpha <= 0)
        return;
    const rect = get_art_fit_rect(img, artX, artY, artSize, aw, ah);
    if (!rect || rect.w <= 0 || rect.h <= 0)
        return;
    if (showGlowAndShadow && (NP_SETTINGS.coverGlowEnabled || NP_SETTINGS.coverShadowAlpha > 0)) {
        const activeGlowCol = (NP_SETTINGS.coverGlowAutoColor && customGlowCol)
            ? customGlowCol
            : uiTheme.accent;
        const bd = get_cover_backdrop_bmp(rect.w, rect.h, activeGlowCol);
        if (bd && bd.bmp) {
            gr.DrawImage(
                bd.bmp,
                rect.x - bd.padX,
                rect.y - bd.padY,
                bd.bmp.Width,
                bd.bmp.Height,
                0,
                0,
                bd.bmp.Width,
                bd.bmp.Height,
                0,
                alpha);
        }
    }
    const drawBmp = (alpha >= 255) ? get_scaled_art_bmp(img, rect.w, rect.h) : img;
    gr.DrawImage(drawBmp, rect.x, rect.y, rect.w, rect.h, 0, 0, drawBmp.Width, drawBmp.Height, 0, alpha);
}

function format_time(s) {
    s = Math.max(0, Math.floor(s));
    const days = Math.floor(s / 86400);
    const hrs = Math.floor((s % 86400) / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    if (days > 0) {
        return days + L("unit_days") + " " + String(hrs).padStart(2, "0") + ":" + String(mins).padStart(2, "0");
    }
    if (hrs > 0) {
        return hrs + ":" + String(mins).padStart(2, "0") + ":" + String(secs).padStart(2, "0");
    }
    return mins + ":" + String(secs).padStart(2, "0");
}
function is_radio_handle(h) {
    if (!h)
        return false;
    return is_http_url(h.Path);
}
function is_radio() {
    if (!fb.IsPlaying)
        return false;
    return fb.PlaybackLength <= 0 || is_http_url(tfPath.Eval());
}
function stop_retry_timer() {
    if (retryTimer) {
        window.ClearInterval(retryTimer);
        retryTimer = null;
    }
}
function clear_locked_radio_art() {
    if (lockedRadioArt) {
        const old = lockedRadioArt;
        lockedRadioArt = null;
        if (old !== currentArt && old !== prevArt && typeof old.Dispose === "function") {
            try {
                old.Dispose();
            } catch (e) { }
        }
    }
}
function get_cached_station_name_by_url(url) {
    if (!url)
        return "";
    const map = load_radio_names_map();
    return get_radio_station_entry(map, url).name;
}
function find_radio_cover(handle) {
    if (!handle)
        return null;
    const url = handle.Path;
    if (url === lockedStationUrl && lockedRadioArt) {
        return lockedRadioArt;
    }
    const cachedName = get_cached_station_name_by_url(url);
    const title = cachedName || ((url === lockedStationUrl && lockedStationName)
        ? lockedStationName
        : tfRadioTop.EvalWithMetadb(handle));
    const coverPath = find_radio_cover_file(title);
    if (!coverPath)
        return null;
    const img = gdi.Image(coverPath);
    if (img) {
        clear_locked_radio_art();
        lockedStationUrl = url;
        lockedRadioArt = img;
        return img;
    }
    return null;
}

function start_radio_cover_timer() {
    if (retryTimer)
        return;
    retryTimer = window.SetInterval(function () {
        if (currentArt) {
            stop_retry_timer();
            return;
        }
        const h = fb.GetNowPlaying() || fb.GetFocusItem();
        if (h && is_radio_handle(h)) {
            if (fb.IsPlaying)
                sync_radio_station(false);
            const img = find_radio_cover(h);
            if (img) {
                artLoaded = true;
                start_cover_fade(img);
                stop_retry_timer();
                window.Repaint();
            }
        } else {
            stop_retry_timer();
        }
    }, 2000);
}
function load_cover(forceReload) {
    stop_retry_timer();
    stop_np_online_art_search();
    npHasOnlineTrackArt = false;
    npOnlineArtQueryKey = "";
    npOnlineArtImgPath = "";
    const h = fb.GetNowPlaying() || fb.GetFocusItem();
    if (!h) {
        currentArtPath = "";
        currentChapters = new Array();
        currentChaptersPath = "";
        artLoaded = true;
        start_cover_fade(null);
        window.Repaint();
        return;
    }
    const path = h.Path;
    schedule_refresh_chapters(forceReload);
    if (!forceReload && path === currentArtPath && currentArt)
        return;
    currentArtPath = path;
    artLoaded = false;
    if (is_radio_handle(h)) {
        if (path !== lockedStationUrl) {
            lockedStationUrl = "";
            lockedStationName = "";
            clear_locked_radio_art();
        }
        const img = find_radio_cover(h);
        artLoaded = true;
        start_cover_fade(img);
        if (!img) {
            start_radio_cover_timer();
        }
        if (fb.IsPlaying) {
            schedule_np_online_art_search(h, 1500);
        }
    } else {
        lockedStationUrl = "";
        lockedStationName = "";
        clear_locked_radio_art();
        start_cover_fade(null);
        utils.GetAlbumArtAsync(window.ID, h, 0);
    }
    window.Repaint();
}
function on_get_album_art_done(handle, id, image) {
    if (handle && handle.Path === currentArtPath) {
        artLoaded = true;
        if (image) {
            npHasOnlineTrackArt = false;
            start_cover_fade(image);
            window.Repaint();
        } else {
            start_cover_fade(null);
            window.Repaint();
            schedule_np_online_art_search(handle, 250);
        }
    } else if (image && typeof image.Dispose === "function") {
        try {
            image.Dispose();
        } catch (e) { }
    }
}

function sync_radio_station(isNewTrack) {
    if (!is_radio()) {
        lockedStationUrl = "";
        lockedStationName = "";
        clear_locked_radio_art();
        return;
    }
    const url = tfPath.Eval().trim();
    const cachedName = get_cached_station_name_by_url(url);
    if (isNewTrack || lockedStationUrl !== url) {
        lockedStationUrl = url;
        lockedStationName = cachedName;
        clear_locked_radio_art();
    } else if (cachedName && lockedStationName !== cachedName) {
        lockedStationName = cachedName;
        clear_locked_radio_art();
    }
    const currentTop = tfRadioTop.Eval().trim();
    if (is_raw_url(lockedStationName, url) && !is_raw_url(currentTop, url)) {
        lockedStationName = currentTop;
        if (!currentArt) {
            const h = fb.GetNowPlaying();
            if (h) {
                const img = find_radio_cover(h);
                if (img)
                    start_cover_fade(img);
            }
        }
    }
}
function is_over_seek_bar(x, y) {
    return (bar_rect.w > 0 &&
        x >= bar_rect.x - 5 && x <= bar_rect.x + bar_rect.w + 5 &&
        y >= bar_rect.y - 10 && y <= bar_rect.y + bar_rect.h + 10);
}
function dim_np_color(col, factor) {
    const k = Math.max(0.05, Math.min(1.0, factor));
    const bg = (uiTheme.bg || 0xFF111113) >>> 0;
    const tx = (col || 0xFFFFFFFF) >>> 0;
    const bgR = (bg >> 16) & 0xFF, bgG = (bg >> 8) & 0xFF, bgB = bg & 0xFF;
    const txR = (tx >> 16) & 0xFF, txG = (tx >> 8) & 0xFF, txB = tx & 0xFF;
    const r = Math.round(bgR + (txR - bgR) * k);
    const g = Math.round(bgG + (txG - bgG) * k);
    const b = Math.round(bgB + (txB - bgB) * k);
    return ((0xFF << 24) | (r << 16) | (g << 8) | b) >>> 0;
}
let npLastTfEvalMs = 0;
let npCachedChapLabel = "";
let npCachedChapW = 0;
let npCachedChapFontSig = "";

function clear_np_scene_cache() {
    for (const k in knobCache) {
        if (knobCache[k]) { try { knobCache[k].Dispose(); } catch (e) { } }
        delete knobCache[k];
    }
    for (const k in tooltipBgCache) {
        if (tooltipBgCache[k]) { try { tooltipBgCache[k].Dispose(); } catch (e) { } }
        delete tooltipBgCache[k];
    }
}

function on_paint(gr) {
    if (typeof dbg_paint_start === "function") dbg_paint_start();
    const w = window.Width,
        h = window.Height;
    if (w <= 0 || h <= 0) {
        if (typeof dbg_paint_end === "function") dbg_paint_end();
        return;
    }
    draw_matte_bg(gr, w, h, uiTheme);
    render_np_content(gr, w, h);
    draw_np_seek_tooltip(gr);

    if (typeof dbg_paint_end === "function") dbg_paint_end();
}


function draw_np_seek_tooltip(gr) {
    if (!NP_SETTINGS.showSeekTooltip || (!hoverBar && !is_dragging))
        return;
    const len = fb.IsPlaying ? fb.PlaybackLength : lastState.len;
    if (!fb.IsPlaying || len <= 0 || bar_rect.w <= 0)
        return;
    const radioMode = fb.IsPlaying ? is_radio() : lastState.wasRadio;
    const ratio = Math.max(0, Math.min(1, (hoverBarX - bar_rect.x) / bar_rect.w));
    const hoverSec = len * ratio;
    const hoverChap = (!radioMode && currentChapters.length > 0) ? get_chapter_at_time(hoverSec) : null;
    const tipText = hoverChap
        ? (format_time(hoverSec) + " · " + hoverChap.title)
        : format_time(hoverSec);
    const maxTipW = Math.max(80, bar_rect.w);
    const tipW = Math.min(maxTipW, Math.ceil(gr.CalcTextWidth(tipText, fontTooltip)) + 16);
    const tipH = 20;
    const tipX = Math.max(bar_rect.x, Math.min(bar_rect.x + bar_rect.w - tipW, Math.round(hoverBarX - tipW / 2)));
    const tipY = Math.max(2, bar_rect.y - tipH - 7);
    gr.SetInterpolationMode(7);
    const tipBmp = getSmoothTooltipBg(tipW, tipH, uiTheme.accent);
    gr.DrawImage(tipBmp, tipX, tipY, tipW, tipH, 0, 0, tipBmp.Width, tipBmp.Height);
    gr.GdiDrawText(tipText, fontTooltip, uiTheme.selText, tipX + 6, tipY, tipW - 12, tipH, DT_CENTER | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
}

function render_np_content(gr, w, h) {
    const centerFlags = DT_CENTER | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS;
    if (fb.IsPlaying) {
        const nowEvalMs = Date.now();
        if (!lastState.hasData || (nowEvalMs - npLastTfEvalMs) >= 400) {
            npLastTfEvalMs = nowEvalMs;
            let topText = "";
            let bottomText = "";
            const radioNow = is_radio();
            if (radioNow) {
                sync_radio_station(false);
                const url = tfPath.Eval().trim();
                topText = lockedStationName || tfRadioTop.Eval().trim() || url;
                const rawTrack = tfRadioBottom.Eval().trim();
                if (!is_raw_url(rawTrack, url) && rawTrack !== topText) {
                    bottomText = rawTrack;
                }
            } else {
                topText = tfArtist.Eval();
                bottomText = tfAlbumTitle.Eval();
            }
            lastState.hasData = true;
            lastState.topText = topText;
            lastState.bottomText = bottomText;
            lastState.len = fb.PlaybackLength;
            lastState.wasRadio = radioNow;
        }
    }

    chapterRect = {
        x: 0,
        y: 0,
        w: 0,
        h: 0
    };
    if (fb.IsPlaying || lastState.hasData || currentArt || prevArt) {
        const isStopped = !fb.IsPlaying;
        const topColor = isStopped ? dim_np_color(uiTheme.text, 0.58) : uiTheme.text;
        const bottomColor = isStopped ? dim_np_color(uiTheme.text, 0.42) : dim_np_color(uiTheme.text, 0.72);
        const cw = Math.min(w, NP_SETTINGS.maxContentWidth);
        const sx = Math.floor((w - cw) / 2);
        const areaX = sx + 8;
        const areaW = Math.max(0, cw - 16);
        const barH = NP_SETTINGS.barHeight;
        const barY = Math.round(h - NP_SETTINGS.barBottomPad - barH / 2);
        const artX = areaX;
        const artY = NP_SETTINGS.coverTopPad;
        const artSize = Math.max(0, barY - NP_SETTINGS.coverBottomGap - artY);
        const artCenterY = artY + Math.round(artSize / 2);
        const hasVisibleArt = Boolean(artSize > 16 && (currentArt || prevArt));
        if (hasVisibleArt) {
            const innerPad = NP_SETTINGS.coverBorderPad;
            const aw = Math.max(0, artSize - innerPad * 2);
            const ah = Math.max(0, artSize - innerPad * 2);
            const showFloatEffect = !isStopped;
            if (prevArt && artAlpha < 255) {
                if (NP_SETTINGS.coverGlowAutoColor && !prevArtGlowCol) {
                    prevArtGlowCol = extract_cover_glow_color(prevArt, uiTheme.accent);
                }
                draw_art_with_glow(gr, prevArt, artX, artY, artSize, aw, ah, 255 - artAlpha, showFloatEffect, prevArtGlowCol);
            }
            if (currentArt) {
                if (NP_SETTINGS.coverGlowAutoColor && !currentArtGlowCol) {
                    currentArtGlowCol = extract_cover_glow_color(currentArt, uiTheme.accent);
                }
                draw_art_with_glow(gr, currentArt, artX, artY, artSize, aw, ah, artAlpha, showFloatEffect, currentArtGlowCol);
            }
        }
        const len = fb.IsPlaying ? fb.PlaybackLength : lastState.len;
        const pos = fb.IsPlaying ? fb.PlaybackTime : 0;
        const rem = len > 0 ? Math.max(0, len - pos) : 0;
        const radioMode = fb.IsPlaying ? is_radio() : lastState.wasRadio;
        const activeChap = (!radioMode && currentChapters.length > 0)
            ? get_chapter_at_time(pos)
            : null;
        const hasChapterLine = Boolean(activeChap && activeChap.title);
        const sideReserve = hasVisibleArt ? (artSize + 14) : 0;
        let textBlockX = areaX + sideReserve;
        let textBlockW = areaW - sideReserve * 2;
        if (textBlockW < 140 && hasVisibleArt) {
            textBlockX = artX + artSize + 10;
            textBlockW = Math.max(40, areaX + areaW - textBlockX);
        } else {
            textBlockW = Math.max(40, textBlockW);
        }
        const fontDelta = (uiTheme.fontSize || 13) - 13;
        const topLineH = Math.max(12, NP_SETTINGS.topFontSize + fontDelta) + 6;
        const botLineH = Math.max(10, NP_SETTINGS.bottomFontSize + fontDelta) + 6;
        const chapLineH = Math.max(9, NP_SETTINGS.chapterFontSize + fontDelta) + 6;
        const hasBottom = Boolean(lastState.bottomText && lastState.bottomText.trim() !== "");
        if (hasBottom && hasChapterLine) {
            const totalTextH = topLineH + NP_SETTINGS.textLinesGap + botLineH + NP_SETTINGS.textLinesGap + chapLineH;
            const textStartY = Math.max(2, Math.round(artCenterY - totalTextH / 2));
            const botY = textStartY + topLineH + NP_SETTINGS.textLinesGap;
            const chapY = botY + botLineH + NP_SETTINGS.textLinesGap;
            gr.GdiDrawText(lastState.topText, fontTop, topColor, textBlockX, textStartY, textBlockW, topLineH, centerFlags);
            gr.GdiDrawText(lastState.bottomText, fontBottom, bottomColor, textBlockX, botY, textBlockW, botLineH, centerFlags);
            const chapLabel = activeChap.title;
            const chapCol = isStopped
                ? dim_np_color(uiTheme.text, 0.45)
                : (NP_SETTINGS.chapterUseAccentCol ? uiTheme.accent : uiTheme.text);
            const curChapFSig = (uiTheme.fontFamily || "") + "_" + (uiTheme.fontSize || 13);
            if (npCachedChapLabel !== chapLabel || npCachedChapFontSig !== curChapFSig) {
                npCachedChapLabel = chapLabel;
                npCachedChapFontSig = curChapFSig;
                npCachedChapW = Math.ceil(gr.CalcTextWidth(chapLabel, fontChapter)) + 16;
            }
            const measuredW = Math.min(textBlockW, npCachedChapW);
            const chapHitX = textBlockX + Math.round((textBlockW - measuredW) / 2);
            if (hoverChapter) {
                const pillCol = ((0x26 << 24) | (uiTheme.accent & 0x00FFFFFF)) >>> 0;
                gr.FillRoundRect(chapHitX, chapY, measuredW, chapLineH, 4, 4, pillCol);
            }
            gr.GdiDrawText(chapLabel, fontChapter, chapCol, textBlockX, chapY, textBlockW, chapLineH, centerFlags);
            chapterRect = {
                x: chapHitX,
                y: chapY,
                w: measuredW,
                h: chapLineH
            };
        } else if (hasBottom) {
            const totalTextH = topLineH + NP_SETTINGS.textLinesGap + botLineH;
            const textStartY = Math.round(artCenterY - totalTextH / 2);
            gr.GdiDrawText(lastState.topText, fontTop, topColor, textBlockX, textStartY, textBlockW, topLineH, centerFlags);
            gr.GdiDrawText(lastState.bottomText, fontBottom, bottomColor, textBlockX, textStartY + topLineH + NP_SETTINGS.textLinesGap, textBlockW, botLineH, centerFlags);
        } else {
            const textStartY = Math.round(artCenterY - topLineH / 2);
            gr.GdiDrawText(lastState.topText, fontTop, topColor, textBlockX, textStartY, textBlockW, topLineH, centerFlags);
        }
        let leftText = format_time(pos);
        if (radioMode && hoverLeftTime) {
            leftText = "Σ " + format_time(totalRadioSeconds);
        }
        let rightText = len > 0 ? "-" + format_time(rem) : "-0:00";
        if (radioMode && NP_SETTINGS.showRadioTraffic) {
            if (hoverTraffic || NP_SETTINGS.trafficDisplayMode === "total") {
                rightText = "Σ " + format_bytes(totalRadioBytes);
            } else if (NP_SETTINGS.trafficDisplayMode === "both") {
                rightText = format_bytes(sessionRadioBytes) + " / " + format_bytes(totalRadioBytes);
            } else {
                rightText = format_bytes(sessionRadioBytes);
            }
        }
        const leftTextW = Math.ceil(gr.CalcTextWidth(leftText, fontTime)) + 2;
        const rightTextW = Math.ceil(gr.CalcTextWidth(rightText, fontTime)) + 2;
        const gap = NP_SETTINGS.barTimeGap;
        const barX = areaX + leftTextW + gap;
        const barW = Math.max(0, areaW - leftTextW - rightTextW - gap * 2);
        bar_rect = {
            x: barX,
            y: barY,
            w: barW,
            h: barH
        };
        leftLabelRect = {
            x: areaX,
            y: barY - 8,
            w: leftTextW,
            h: 22
        };
        gr.GdiDrawText(leftText, fontTime, bottomColor,
            leftLabelRect.x, leftLabelRect.y, leftLabelRect.w, leftLabelRect.h, DT_RIGHT | DT_VCENTER | DT_SINGLELINE);
        rightLabelRect = {
            x: barX + barW + gap,
            y: barY - 8,
            w: rightTextW,
            h: 22
        };
        gr.GdiDrawText(rightText, fontTime, bottomColor,
            rightLabelRect.x, rightLabelRect.y, rightLabelRect.w, rightLabelRect.h, DT_LEFT | DT_VCENTER | DT_SINGLELINE);
        const trackBgCol = uiTheme.sliderBg || RGB(55, 58, 64);
        gr.FillRoundRect(barX, barY, barW, barH, NP_SETTINGS.barRadius, NP_SETTINGS.barRadius, trackBgCol);
        const fillW = (fb.IsPlaying && len > 0 && barW > 0)
            ? Math.min(barW, Math.max(0, Math.round(barW * pos / len)))
            : 0;
        if (fillW > 0) {
            gr.FillRoundRect(barX, barY, fillW, barH, NP_SETTINGS.barRadius, NP_SETTINGS.barRadius, (uiTheme.sliderFill || uiTheme.accent));
        }
        if (NP_SETTINGS.showChapterTicks && !radioMode && len > 0 && barW > 10 && currentChapters.length > 0) {
            const tickAlpha = Math.max(20, Math.min(255, NP_SETTINGS.chapterTickAlpha));
            const tickOnFillCol = ((tickAlpha << 24) | (uiTheme.selText & 0x00FFFFFF)) >>> 0;
            const tickOnBgCol = ((tickAlpha << 24) | (uiTheme.text & 0x00FFFFFF)) >>> 0;
            for (let c = 0; c < currentChapters.length; c++) {
                const ch = at(currentChapters, c);
                const startSec = ch.start;
                if (startSec <= 1.0 || startSec >= len - 1.0)
                    continue;
                const tx = barX + Math.round(barW * (startSec / len));
                if (tx <= barX + 1 || tx >= barX + barW - 1)
                    continue;
                const isPassed = (tx <= barX + fillW);
                gr.FillSolidRect(tx, barY - 1, 2, barH + 2, isPassed ? tickOnFillCol : tickOnBgCol);
            }
        }
        if (fb.IsPlaying && len > 0 && barW > 0) {
            const ks = NP_SETTINGS.knobSize;
            const halfKs = Math.round(ks / 2);
            const knobBmp = getSmoothKnob(ks, uiTheme.accent);
            gr.DrawImage(knobBmp, barX + fillW - halfKs, barY + Math.round(barH / 2) - halfKs, ks, ks, 0, 0, knobBmp.Width, knobBmp.Height);
        }
    }
    if (hover && NP_SETTINGS.hoverBorderAlpha > 0) {
        gr.DrawRect(1, 1, w - 3, h - 3, 1, RGBA(255, 255, 255, NP_SETTINGS.hoverBorderAlpha));
    }
}

function seek_by_x(x) {
    if (!fb.IsPlaying || fb.PlaybackLength <= 0 || bar_rect.w <= 0)
        return;
    const ratio = Math.max(0, Math.min(1, (x - bar_rect.x) / bar_rect.w));
    fb.PlaybackTime = fb.PlaybackLength * ratio;
    window.Repaint();
}
function is_over_chapter_label(x, y) {
    return (chapterRect.w > 0 &&
        x >= chapterRect.x && x <= chapterRect.x + chapterRect.w &&
        y >= chapterRect.y && y <= chapterRect.y + chapterRect.h);
}
function on_mouse_lbtn_down(x, y) {
    if (typeof dbg_mark_user_click === "function") dbg_mark_user_click();
    if (is_over_chapter_label(x, y) && currentChapters.length > 0) {
        open_chapters_menu();
        return;
    }
    if (fb.IsPlaying && fb.PlaybackLength > 0 && is_over_seek_bar(x, y)) {
        is_dragging = true;
        hoverBarX = x;
        seek_by_x(x);
    } else if (fb.IsPlaying || lastState.hasData) {
        open_np_track_info_modal();
    }
}
const tfPureTitle = fb.TitleFormat("[%title%]");
const tfPureAlbum = fb.TitleFormat("[%album%]");
const tfPureDate = fb.TitleFormat("[$year(%date%)]");
const tfEmbeddedLyrics = fb.TitleFormat("$if3(%lyrics%,%unsynced lyrics%,%synced lyrics%)");

function open_np_track_info_modal() {
    const h = fb.GetNowPlaying() || fb.GetFocusItem();
    const radioMode = fb.IsPlaying ? is_radio() : lastState.wasRadio;
    let artist = "";
    let title = "";
    let album = "";
    let year = "";
    let embeddedLyrics = "";
    let path = h ? String(h.Path || "") : "";
    let subSong = h ? Number(h.SubSong || 0) : 0;
    let plIndex = -1;
    let rowIndex = -1;

    if (fb.IsPlaying) {
        const loc = plman.GetPlayingItemLocation();
        if (loc.IsValid) {
            plIndex = loc.PlaylistIndex;
            rowIndex = loc.PlaylistItemIndex;
        }
    } else {
        plIndex = plman.ActivePlaylist;
        rowIndex = plIndex >= 0 ? plman.GetPlaylistFocusItemIndex(plIndex) : -1;
    }

    if (radioMode) {
        const stName = String(lockedStationName || lastState.topText || "").trim();
        const liveBot = fb.IsPlaying ? String(tfRadioBottom.Eval() || "").trim() : "";
        const rawStream = String(liveBot || lastState.bottomText || "").trim();
        const parsed = parse_radio_stream_meta(rawStream, stName);
        artist = parsed.artist;
        title = parsed.title;
        album = stName;
    } else if (h) {
        artist = String(tfArtist.EvalWithMetadb(h) || "").trim();
        title = String(tfPureTitle.EvalWithMetadb(h) || "").trim();
        album = String(tfPureAlbum.EvalWithMetadb(h) || "").trim();
        year = String(tfPureDate.EvalWithMetadb(h) || "").trim();
        embeddedLyrics = String(tfEmbeddedLyrics.EvalWithMetadb(h) || "").trim();
    }

    isModalOpenInPlaylist = true;
    window.NotifyOthers("open_track_info_modal", JSON.stringify({
        isRadio: radioMode,
        artist: artist,
        title: title,
        album: album,
        year: year,
        embeddedLyrics: embeddedLyrics,
        onlineArtPath: (npHasOnlineTrackArt && npOnlineArtImgPath && utils.IsFile(npOnlineArtImgPath)) ? npOnlineArtImgPath : "",
        path: path,
        subSong: subSong,
        plIndex: plIndex,
        rowIndex: rowIndex
    }));
}

function on_mouse_rbtn_up(x, y) {
    if (typeof dbg_mark_user_click === "function") dbg_mark_user_click();
    if (utils.IsKeyPressed(VK_SHIFT))
        return false;
    const menu = window.CreatePopupMenu();
    if (currentChapters.length > 0) {
        menu.AppendMenuItem(0, 10, L("np_chapters_menu", currentChapters.length));
        menu.AppendMenuItem(0x0001, 11, L("np_chapters_diag", lastChapterDebug));
    } else {
        menu.AppendMenuItem(0x0001, 10, L("np_chapters_none", lastChapterDebug || L("np_no_data")));
    }
    menu.AppendMenuSeparator();
    menu.AppendMenuItem(0, 1, L("np_refresh_art"));
    menu.AppendMenuSeparator();
    menu.AppendMenuItem(0, 3, L("np_reset_session_traffic", format_bytes(sessionRadioBytes)));
    menu.AppendMenuItem(0, 4, L("np_reset_total_traffic", format_bytes(totalRadioBytes)));
    menu.AppendMenuItem(0, 5, L("np_reset_total_time", format_time(totalRadioSeconds)));
    const idx = menu.TrackPopupMenu(x, y);
    if (idx === 10) {
        open_chapters_menu();
    } else if (idx === 1) {
        lockedStationUrl = '';
        lockedStationName = '';
        clear_locked_radio_art();
        schedule_refresh_chapters(true);
        load_cover(true);
    } else if (idx === 3) {
        sessionRadioBytes = 0;
        window.Repaint();
    } else if (idx === 4) {
        isModalOpenInPlaylist = true;
        window.NotifyOthers("open_confirm_dialog", JSON.stringify({
            id: "np_reset_traffic",
            title: L("np_confirm_traffic_title"),
            message: L("np_confirm_traffic_msg", format_bytes(totalRadioBytes))
        }));
    } else if (idx === 5) {
        isModalOpenInPlaylist = true;
        window.NotifyOthers("open_confirm_dialog", JSON.stringify({
            id: "np_reset_time",
            title: L("np_confirm_time_title"),
            message: L("np_confirm_time_msg", format_time(totalRadioSeconds))
        }));
    }
    return true;
}
let lastNpMouseMoveMs = 0;
function on_mouse_move(x, y) {
    const nowMs = Date.now();
    if (!is_dragging && (nowMs - lastNpMouseMoveMs) < 30) {
        return;
    }
    lastNpMouseMoveMs = nowMs;
    const overLeft = (x >= leftLabelRect.x && x <= leftLabelRect.x + leftLabelRect.w &&
        y >= leftLabelRect.y && y <= leftLabelRect.y + leftLabelRect.h);
    const overRight = (x >= rightLabelRect.x && x <= rightLabelRect.x + rightLabelRect.w &&
        y >= rightLabelRect.y && y <= rightLabelRect.y + rightLabelRect.h);
    const overBarNow = (fb.IsPlaying && fb.PlaybackLength > 0 && is_over_seek_bar(x, y));
    const overChapNow = is_over_chapter_label(x, y);
    if (!hover || overLeft !== hoverLeftTime || overRight !== hoverTraffic ||
        overBarNow !== hoverBar || overChapNow !== hoverChapter || (overBarNow && x !== hoverBarX)) {
        hover = true;
        hoverLeftTime = overLeft;
        hoverTraffic = overRight;
        hoverBar = overBarNow;
        hoverChapter = overChapNow;
        hoverBarX = x;
        window.Repaint();
    }
    if (is_dragging) {
        hoverBarX = x;
        seek_by_x(x);
    }
}
function on_mouse_lbtn_up(x, y) {
    if (is_dragging) {
        hoverBarX = x;
        seek_by_x(x);
        is_dragging = false;
        window.Repaint();
    }
}
function on_mouse_leave() {
    hover = false;
    hoverLeftTime = false;
    hoverTraffic = false;
    hoverBar = false;
    hoverChapter = false;
    is_dragging = false;
    window.Repaint();
}
function on_mouse_wheel(step) {
    if (hoverBar || is_dragging) {
        if (!fb.IsPlaying || fb.PlaybackLength <= 0)
            return;
        const isShift = utils.IsKeyPressed(VK_SHIFT);
        const deltaSec = step * (isShift ? NP_SETTINGS.wheelSeekShiftSec : NP_SETTINGS.wheelSeekSec);
        const target = Math.max(0, Math.min(fb.PlaybackLength - 1, fb.PlaybackTime + deltaSec));
        fb.PlaybackTime = target;
        window.Repaint();
        return;
    }
    if (step > 0)
        fb.VolumeUp();
    else
        fb.VolumeDown();
    window.Repaint();
}

function on_char(code) {
    if (forward_modal_char(code, isModalOpenInPlaylist))
        return true;
}

function on_key_down(vk) {
    if (forward_modal_keydown(vk, isModalOpenInPlaylist))
        return true;
    return handle_common_keydown(vk);
}

function sync_open_track_info_if_needed() {
    if (!isModalOpenInPlaylist)
        return;
    window.SetTimeout(function () {
        const h = fb.GetNowPlaying();
        if (!h)
            return;
        const radioMode = is_radio();
        let artist = "";
        let title = "";
        let album = "";
        let year = "";
        let embeddedLyrics = "";
        let plIndex = -1;
        let rowIndex = -1;
        const loc = plman.GetPlayingItemLocation();
        if (loc.IsValid) {
            plIndex = loc.PlaylistIndex;
            rowIndex = loc.PlaylistItemIndex;
        }
        if (radioMode) {
            const stName = String(lockedStationName || lastState.topText || "").trim();
            const rawStream = String(tfRadioBottom.Eval() || lastState.bottomText || "").trim();
            const parsed = parse_radio_stream_meta(rawStream, stName);
            artist = parsed.artist;
            title = parsed.title;
            album = stName;
        } else {
            artist = String(tfArtist.EvalWithMetadb(h) || "").trim();
            title = String(tfPureTitle.EvalWithMetadb(h) || "").trim();
            album = String(tfPureAlbum.EvalWithMetadb(h) || "").trim();
            year = String(tfPureDate.EvalWithMetadb(h) || "").trim();
            embeddedLyrics = String(tfEmbeddedLyrics.EvalWithMetadb(h) || "").trim();
        }
        window.NotifyOthers("update_track_info_modal", JSON.stringify({
            isRadio: radioMode,
            artist: artist,
            title: title,
            album: album,
            year: year,
            embeddedLyrics: embeddedLyrics,
            onlineArtPath: (npHasOnlineTrackArt && npOnlineArtImgPath && utils.IsFile(npOnlineArtImgPath)) ? npOnlineArtImgPath : "",
            path: String(h.Path || ""),
            subSong: Number(h.SubSong || 0),
            plIndex: plIndex,
            rowIndex: rowIndex
        }));
    }, 80);
}

function on_playback_new_track() {
    const curPath = String(tfPath.Eval() || "").trim();
    if (is_http_url(curPath) && typeof is_internet_allowed === "function" && !is_internet_allowed()) {
        window.SetTimeout(function () {
            if (fb.IsPlaying && is_http_url(String(tfPath.Eval() || "").trim()) && !is_internet_allowed()) {
                fb.Stop();
                isModalOpenInPlaylist = true;
                window.NotifyOthers("open_confirm_dialog", JSON.stringify({
                    id: "np_enable_internet_radio",
                    title: L("offline_radio_title"),
                    message: L("offline_radio_msg")
                }));
                window.Repaint();
            }
        }, 0);
        return;
    }

    save_traffic();
    sessionRadioBytes = 0;
    lastPlaybackPos = 0;
    sync_radio_station(true);
    schedule_refresh_chapters(true);
    load_cover(true);
    npLastTfEvalMs = 0;
    sync_open_track_info_if_needed();
    window.Repaint();
}

function on_playback_stop(reason) {
    save_traffic();
    lastPlaybackPos = 0;
    stop_retry_timer();
    if (reason !== 2) {
        sessionRadioBytes = 0;
        lockedStationUrl = "";
        lockedStationName = "";
        clear_locked_radio_art();
        load_cover(true);
    }
    window.Repaint();
}
function on_item_focus_change() {
    if (!fb.IsPlaying) {
        schedule_refresh_chapters(false);
        load_cover(false);
    }
}
function on_metadb_changed() {
    schedule_refresh_chapters(true);
    if (!currentArt)
        load_cover(true);
    else
        npLastTfEvalMs = 0;
    window.Repaint();
}
function on_playback_pause(state) {
    if (state) {
        save_traffic();
        lastPlaybackPos = 0;
    } else if (is_radio()) {
        lastPlaybackPos = fb.PlaybackTime;
    }
    window.Repaint();
}
let npLastPaintedSec = -1;
function on_playback_time() {
    update_radio_traffic();
    const curSec = Math.floor(fb.PlaybackTime);
    if (curSec !== npLastPaintedSec || is_dragging || hoverBar) {
        npLastPaintedSec = curSec;
        window.Repaint();
    }
}

function on_playback_seek() {
    window.Repaint();
}
function on_playback_dynamic_info() {
    sync_radio_station(false);
    npLastTfEvalMs = 0;
    window.Repaint();
}
function on_playback_dynamic_info_track() {
    sync_radio_station(false);
    const h = fb.GetNowPlaying();
    if (h && is_radio_handle(h)) {
        if (npHasOnlineTrackArt) {
            npHasOnlineTrackArt = false;
            const stationArt = find_radio_cover(h);
            start_cover_fade(stationArt);
        } else if (!currentArt) {
            load_cover(false);
        }
        schedule_np_online_art_search(h, 1500);
    } else if (!currentArt) {
        load_cover(false);
    }
    npLastTfEvalMs = 0;
    sync_open_track_info_if_needed();
    window.Repaint();
}

function on_focus(is_focused) {
    if (typeof dbg_trace_focus === "function") dbg_trace_focus(is_focused);
    if (is_focused && !currentArt) {
        load_cover(true);
    }
}
function on_playlist_switch() {
    schedule_refresh_chapters(false);
    window.Repaint();
}
function on_drag_enter(action) {
    action.Effect = 0;
}
function on_drag_over(action) {
    action.Effect = 0;
}
function on_size() {
    get_panel_global_pos();
}
function on_notify_data(name, info) {
    if (handle_panel_geom_notify(name, info))
        return;
    if (name === "bg_master_tick") {
        window.Repaint();
        return;
    }
    if (name === "ui_theme_changed") {
        try {
            const parsed = JSON.parse(info);
            if (parsed._isAdaptiveTick) {
                return;
            }
            const isColorPreview = Boolean(parsed._isColorPreview);
            delete parsed._isColorPreview;
            const wasAdaptive = Boolean(uiTheme.adaptiveCover);
            if (!isColorPreview) {
                baseManualTheme = Object.assign({}, baseManualTheme, parsed);
            }
            uiTheme = Object.assign(uiTheme, parsed);
            if (parsed._forceReloadEffect && typeof invalidate_effect_cache === "function") {
                invalidate_effect_cache(uiTheme.effect);
                delete uiTheme._forceReloadEffect;
            }
            if (typeof set_active_language === "function" && uiTheme.lang) {
                set_active_language(uiTheme.lang);
            }
            rebuild_np_fonts();
            clear_np_scene_cache();
            reset_matte_cache();
            if (uiTheme.adaptiveCover && !wasAdaptive) {
                update_adaptive_theme_for_cover(currentArt);
            } else if (!uiTheme.adaptiveCover && wasAdaptive) {
                stop_adaptive_theme_timers();
            }
            window.Repaint();
        } catch (e) { }
    } else if (name === "modal_closed") {
        isModalOpenInPlaylist = false;
    } else if (name === "modal_opened" || name === "open_theme_presets" || name === "open_font_settings" || name === "open_effect_settings" || name === "open_input_dialog" || name === "open_confirm_dialog" || name === "open_eq_presets" || name === "open_track_info_modal") {
        isModalOpenInPlaylist = true;
    } else if (name === "confirm_dialog_result") {
        if (info === "np_reset_traffic") {
            sessionRadioBytes = 0;
            totalRadioBytes = 0;
            save_traffic();
            window.Repaint();
        } else if (info === "np_reset_time") {
            totalRadioSeconds = 0;
            save_traffic();
            window.Repaint();
        } else if (info === "np_enable_internet_radio") {
            if (typeof set_internet_allowed === "function") {
                set_internet_allowed(true);
            }
            const p = plman.ActivePlaylist;
            const focus = p >= 0 ? plman.GetPlaylistFocusItemIndex(p) : -1;
            if (p >= 0 && focus >= 0) {
                plman.ExecutePlaylistDefaultAction(p, focus);
            } else {
                fb.Play();
            }
        }
    } else if (name === "radio_names_changed") {
        lockedStationUrl = "";
        lockedStationName = "";
        clear_locked_radio_art();
        load_cover(true);
        window.Repaint();
    } else if (name === "online_cover_found") {
        try {
            const d = JSON.parse(info);
            if (!d || !d.imgPath || !utils.IsFile(d.imgPath))
                return;
            const h = fb.GetNowPlaying() || fb.GetFocusItem();
            if (!h)
                return;

            let isMatch = false;
            if (d.isRadio && is_radio_handle(h)) {
                const liveBot = fb.IsPlaying ? String(tfRadioBottom.Eval() || "").trim() : String(lastState.bottomText || "").trim();
                const parsed = parse_radio_stream_meta(liveBot, lockedStationName || lastState.topText || "");
                isMatch = (
                    String(d.artist || "").toLowerCase() === String(parsed.artist || "").toLowerCase() &&
                    String(d.title || "").toLowerCase() === String(parsed.title || "").toLowerCase()
                );
            } else if (!d.isRadio && d.path) {
                isMatch = (String(h.Path).toLowerCase() === String(d.path).toLowerCase());
            }
            if (isMatch) {
                const onlineImg = load_image_unlocked(d.imgPath);
                if (onlineImg) {
                    npHasOnlineTrackArt = true;
                    npOnlineArtImgPath = String(d.imgPath);
                    artLoaded = true;
                    start_cover_fade(onlineImg);
                    window.Repaint();
                }
            }
        } catch (e) { }
    } else if (name === "podcast_mode_changed") {
        schedule_refresh_chapters(true);
        window.Repaint();
    } else if (name === "request_open_podcast_chapters") {

        let req = null;
        try {
            req = JSON.parse(info);
        } catch (e) {
            req = {
                path: String(info || "")
            };
        }
        const reqPath = req && req.path ? String(req.path) : "";
        if (currentChapters.length > 0 && (!reqPath || normalize_fs_path(reqPath).toLowerCase() === normalize_fs_path(currentChaptersPath).toLowerCase())) {
            isModalOpenInPlaylist = true;
            window.NotifyOthers("open_podcast_chapters", JSON.stringify({
                path: currentChaptersPath,
                title: (req && req.title) ? req.title : (lastState.bottomText || lastState.topText || ""),
                plIndex: req && typeof req.plIndex === "number" ? req.plIndex : -1,
                rowIndex: req && typeof req.rowIndex === "number" ? req.rowIndex : -1,
                chapters: currentChapters
            }));
        } else if (reqPath) {
            modalChapterRequest = {
                path: reqPath,
                title: (req && req.title) ? String(req.title) : "",
                plIndex: req && typeof req.plIndex === "number" ? req.plIndex : -1,
                rowIndex: req && typeof req.rowIndex === "number" ? req.rowIndex : -1
            };
            schedule_refresh_chapters(true);
        }
    }
}
function cleanup_stale_chapter_temp_files() {
    try {
        const fso = new ActiveXObject("Scripting.FileSystemObject");
        const folder = fso.GetFolder(SYS_TEMP_DIR);
        const fc = new Enumerator(folder.Files);
        const nowMs = Date.now();
        for (; !fc.atEnd(); fc.moveNext()) {
            const f = fc.item();
            if (!f)
                continue;
            const name = String(f.Name || "").toLowerCase();
            if ((name.indexOf("radobar_chap_") === 0 || name.indexOf("radobar_job_") === 0) && name.endsWith(".txt")) {
                try {
                    const ageMs = nowMs - new Date(f.DateLastModified).getTime();
                    if (ageMs > 15000) {
                        f.Delete(true);
                    }
                } catch (e) { }
            }
        }
    } catch (e) { }
}
cleanup_stale_chapter_temp_files();
if (fb.IsPlaying) {
    sync_radio_station(true);
    if (is_radio() && !fb.IsPaused)
        lastPlaybackPos = fb.PlaybackTime;
}
schedule_refresh_chapters(true);
load_cover(true);
function on_script_unload() {
    stop_adaptive_theme_timers();
    stop_np_online_art_search();
    if (typeof clear_online_art_disk_cache === "function") {
        clear_online_art_disk_cache();
    }
    if (fadeTimer) {
        window.ClearInterval(fadeTimer);
        fadeTimer = null;
    }
    if (retryTimer) {
        window.ClearInterval(retryTimer);
        retryTimer = null;
    }
    if (chapterTimer) {
        window.ClearTimeout(chapterTimer);
        chapterTimer = null;
    }
    if (chapterPollTimer) {
        window.ClearInterval(chapterPollTimer);
        chapterPollTimer = null;
    }
    clear_scaled_art_cache();
    clear_np_scene_cache();
    dispose_img_safe(currentArt);
    dispose_img_safe(prevArt);

    clear_locked_radio_art();

    for (const k in knobCache) {
        try {
            knobCache[k].Dispose();
        } catch (e) { }
    }
    for (const k in tooltipBgCache) {
        try {
            tooltipBgCache[k].Dispose();
        } catch (e) { }
    }
    for (const k in coverBackdropCache) {
        if (coverBackdropCache[k] && coverBackdropCache[k].bmp) {
            try {
                coverBackdropCache[k].bmp.Dispose();
            } catch (e) { }
        }
    }
    reset_matte_cache(true);
}
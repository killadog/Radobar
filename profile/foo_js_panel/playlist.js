var PANEL_ROLE = "pl";
var _fbRoot = (fb.FoobarPath || "").replace(/\//g, "\\").replace(/\\+$/, "");
include(_fbRoot + "\\Data\\common.js");

window.DefineScript('Playlist', {
    author: 'JS Panel'
});

/* ============================================================================
НАСТРОЙКИ СПИСКА ТРЕКОВ (PLAYLIST) — можно менять значения ниже
============================================================================ */

const PL_SETTINGS = {
    fontFamily: "Segoe UI",
    fontSize: 13,
    rowHeight: 38,
    coverPad: 4,
    hoverBrightness: 0.5,

    maxLocalWidth: 800,
    gradientCenterCol: 0xFFEBEBEF,
    gradientEdgeDepth: 0.58,

    scrollSpeed: 2.5,
    scrollSmooth: 0.20,
    dragScrollZone: 44,
    dragScrollSpeed: 10,
    scrollbarWidth: 8,
    sbAutoHide: true,
    sbHideDelayMs: 1200,
    sbFadeSpeed: 0.12,

    autoRepairPaths: true,
    resumeMinSec: 3,
    podcastBarHeight: 3,
    podcastDimText: 0.45,
    showTruncatedTooltip: true,

    presetModalWidth: 440,
    presetRowHeight: 32,
    presetMaxVisibleRows: 11,
    presetFontSize: 12,
    presetTitleFontSize: 13,
    presetSwatchSize: 14,
    presetBackdropAlpha: 0,
    presetBgAlpha: 252,
    presetBorderWidth: 1.5,
    presetDeleteHoverCol: 0xFFFF3333,
    presetCloseOnOutsideClick: true,

    chapModalWidth: 520,
    chapRowHeight: 32,
    chapMaxVisibleRows: 12,
    chapFontSize: 12,
    chapTimeFontSize: 11,
    chapTitleFontSize: 13,
    chapTimeColWidth: 64,
    chapBackdropAlpha: 140,
    chapBgAlpha: 252,
    chapBorderWidth: 1.5,
    chapCloseOnPick: false,
    chapCloseOnOutsideClick: true,

    fontModalWidth: 460,
    fontList: new Array(
        "Segoe UI", "Arial", "Tahoma", "Verdana", "Trebuchet MS", "Calibri",
        "Georgia", "Times New Roman", "Cambria",
        "Consolas", "Courier New", "Lucida Console"),
    fontSizes: new Array(10, 11, 12, 13, 14, 15, 16, 17, 18),
    fontPreviewEn: "Pink Floyd · The Dark Side of the Moon · Time · 1973",
    fontPreviewRu: "Кино · Группа крови · Закрой за мной дверь · 1988",

    effectModalWidth: 440
};

let font = gdi.Font(PL_SETTINGS.fontFamily, PL_SETTINGS.fontSize, 0);
let bold = gdi.Font(PL_SETTINGS.fontFamily, PL_SETTINGS.fontSize, 1);
const fontPreset = gdi.Font(PL_SETTINGS.fontFamily, PL_SETTINGS.presetFontSize, 0);
const fontPresetBold = gdi.Font(PL_SETTINGS.fontFamily, PL_SETTINGS.presetFontSize, 1);
const fontPresetTitle = gdi.Font(PL_SETTINGS.fontFamily, PL_SETTINGS.presetTitleFontSize, 1);
const fontChap = gdi.Font(PL_SETTINGS.fontFamily, PL_SETTINGS.chapFontSize, 0);
const fontChapBold = gdi.Font(PL_SETTINGS.fontFamily, PL_SETTINGS.chapFontSize, 1);
const fontChapTime = gdi.Font(PL_SETTINGS.fontFamily, PL_SETTINGS.chapTimeFontSize, 0);
const fontChapTitle = gdi.Font(PL_SETTINGS.fontFamily, PL_SETTINGS.chapTitleFontSize, 1);
const fontRowTooltip = gdi.Font(PL_SETTINGS.fontFamily, 11, 1);

const smoothPillCache = {};
const smoothPillKeys = [];
const MAX_SMOOTH_PILL_CACHE = 32;

function clear_smooth_pill_cache() {
    for (const k in smoothPillCache) {
        if (smoothPillCache[k] && typeof smoothPillCache[k].Dispose === "function") {
            try {
                smoothPillCache[k].Dispose();
            } catch (e) { }
        }
        delete smoothPillCache[k];
    }
    smoothPillKeys.length = 0;
}

function get_smooth_pill(w, h, radius, fillCol, borderCol, borderWidth) {
    const bw = borderWidth || 0;
    const bCol = borderCol || 0;
    const key = w + "-" + h + "-" + radius + "-" + (fillCol >>> 0) + "-" + (bCol >>> 0) + "-" + bw;
    if (!smoothPillCache[key]) {
        if (smoothPillKeys.length >= MAX_SMOOTH_PILL_CACHE) {
            const oldestKey = smoothPillKeys.shift();
            if (oldestKey && smoothPillCache[oldestKey]) {
                try {
                    smoothPillCache[oldestKey].Dispose();
                } catch (e) { }
                delete smoothPillCache[oldestKey];
            }
        }
        const scale = 4;
        const bigW = w * scale;
        const bigH = h * scale;
        const bmp = gdi.CreateImage(bigW, bigH);
        const g = bmp.GetGraphics();
        g.SetSmoothingMode(4);

        const shift = -2;
        const rOuter = radius * scale;

        if (bw > 0 && bCol !== 0) {
            const sbw = bw * scale;
            const rInner = Math.max(1, rOuter - sbw);
            g.FillRoundRect(2 + shift, 2 + shift, bigW - 4, bigH - 4, rOuter, rOuter, bCol);
            g.FillRoundRect(2 + sbw + shift, 2 + sbw + shift, bigW - 4 - sbw * 2, bigH - 4 - sbw * 2, rInner, rInner, fillCol);
        } else {
            g.FillRoundRect(2 + shift, 2 + shift, bigW - 4, bigH - 4, rOuter, rOuter, fillCol);
        }

        bmp.ReleaseGraphics(g);
        smoothPillCache[key] = bmp;
        smoothPillKeys.push(key);
    }
    return smoothPillCache[key];
}

function draw_smooth_pill(gr, x, y, w, h, radius, fillCol, borderCol, borderWidth) {
    if (w <= 0 || h <= 0)
        return;
    gr.SetInterpolationMode(7);
    const bmp = get_smooth_pill(w, h, radius, fillCol, borderCol, borderWidth);
    gr.DrawImage(bmp, x, y, w, h, 0, 0, bmp.Width, bmp.Height);
}

function draw_row_tooltip_bg(gr, x, y, w, h, fillCol) {
    draw_smooth_pill(gr, x, y, w, h, 5, fillCol, 0xCCFFFFFF, 1.2);
}

let uiTheme = load_theme();
if (typeof set_active_language === "function") {
    set_active_language(uiTheme.lang || "ru");
}

function rebuild_pl_fonts() {
    const fam = uiTheme.fontFamily || PL_SETTINGS.fontFamily;
    const sz = uiTheme.fontSize || PL_SETTINGS.fontSize;
    if (font && typeof font.Dispose === "function") {
        try {
            font.Dispose();
        } catch (e) { }
    }
    if (bold && typeof bold.Dispose === "function") {
        try {
            bold.Dispose();
        } catch (e) { }
    }
    font = gdi.Font(fam, sz, 0);
    bold = gdi.Font(fam, sz, 1);
}
rebuild_pl_fonts();

let bgCache = null, bgW = 0, bgH = 0;
const RADIO_NAMES_FILE = ROOT_DIR + "Data" + BS + "radio_names.json";

function load_station_names_cache() {
    try {
        if (utils.IsFile(RADIO_NAMES_FILE)) {
            const obj = JSON.parse(utils.ReadTextFile(RADIO_NAMES_FILE));
            if (obj && typeof obj === "object")
                return obj;
        }
    } catch (e) { }
    return {};
}

function save_station_names_cache() {
    try {
        utils.WriteTextFile(RADIO_NAMES_FILE, JSON.stringify(stationNameCache, null, 2));
    } catch (e) { }
}

let imgCache = {}, pendingCovers = {}, stationNameCache = load_station_names_cache();

function clear_img_cache() {
    for (const k in imgCache) {
        if (imgCache[k] && typeof imgCache[k].Dispose === "function") {
            try {
                imgCache[k].Dispose();
            } catch (e) { }
        }
        delete imgCache[k];
    }
    pendingCovers = {};
}

function clear_bg_cache() {
    if (bgCache && typeof bgCache.Dispose === "function") {
        try {
            bgCache.Dispose();
        } catch (e) { }
    }
    bgCache = null;
    bgW = 0;
    bgH = 0;
}

let uiPresets = [];
let presetModalOpen = false;
let presetSelectedIdx = -1;
let lastAppliedPresetIdx = -1;
let presetHoverIdx = -1;
let presetDeleteHoverIdx = -1;
let presetSaveHover = false;
let presetOverwriteHover = false;
let presetCloseHover = false;
let presetScroll = 0;
let presetSbDrag = false;
let presetSbGrabOffset = 0;
let presetSbHover = false;

function save_and_broadcast_theme() {
    try {
        const cleanTheme = Object.assign({}, uiTheme);
        utils.WriteTextFile(THEME_FILE, JSON.stringify(cleanTheme, null, 2));
    } catch (e) { }
    reset_matte_cache();
    clear_bg_cache();
    clear_smooth_pill_cache();
    window.NotifyOthers("ui_theme_changed", JSON.stringify(uiTheme));
    window.Repaint();
}

function apply_preset_by_index(idx) {
    if (idx < 0 || idx >= uiPresets.length)
        return;
    const prevFam = uiTheme.fontFamily;
    const prevSz = uiTheme.fontSize;
    const prevEff = uiTheme.effect;
    const prevSeed = uiTheme.effectSeed;
    const prevVisMode = uiTheme.visMode;
    const prevLang = uiTheme.lang;
    const pt = uiPresets[idx].theme || DEFAULT_THEME;
    uiTheme = Object.assign({}, DEFAULT_THEME, pt);
    if (pt.effect === undefined && prevEff !== undefined) {
        uiTheme.effect = prevEff;
    }
    if (pt.effectSeed === undefined && prevSeed !== undefined) {
        uiTheme.effectSeed = prevSeed;
    }
    if (pt.visMode === undefined && prevVisMode !== undefined) {
        uiTheme.visMode = prevVisMode;
    }
    if (pt.lang === undefined && prevLang !== undefined) {
        uiTheme.lang = prevLang;
    }
    if (!pt.fontFamily && prevFam)
        uiTheme.fontFamily = prevFam;
    if (!pt.fontSize && prevSz)
        uiTheme.fontSize = prevSz;
    rebuild_pl_fonts();
    clear_img_cache();
    clamp_scroll();
    save_and_broadcast_theme();
    lastAppliedPresetIdx = idx;
}

function prompt_rename_preset(currentName) {
    try {
        const res = utils.InputBox(window.ID, L("modal_rename_preset_prompt"), L("modal_rename_preset_title"), currentName, true);
        if (typeof res === "string" && res.trim() !== "") {
            return res.trim();
        }
    } catch (e) { }
    return null;
}

function save_current_as_preset() {
    const newTheme = Object.assign({}, DEFAULT_THEME, uiTheme);
    newTheme.effect = uiTheme.effect || "none";
    for (let i = 0; i < uiPresets.length; i++) {
        if (is_same_theme(uiPresets[i].theme, newTheme)) {
            presetHoverIdx = i;
            presetSelectedIdx = i;
            window.Repaint();
            return;
        }
    }
    const baseName = generate_preset_name(newTheme);
    let finalName = baseName;
    let counter = 2;
    while (uiPresets.some(p => p.name === finalName)) {
        finalName = baseName + " (" + counter + ")";
        counter++;
    }
    uiPresets.push({
        name: finalName,
        theme: newTheme
    });
    save_presets(uiPresets);
    presetSelectedIdx = uiPresets.length - 1;
    presetScroll = Math.max(0, uiPresets.length - 1);
    window.Repaint();
}

function overwrite_selected_preset() {
    if (presetSelectedIdx < 0 || presetSelectedIdx >= uiPresets.length)
        return;
    const newTheme = Object.assign({}, DEFAULT_THEME, uiTheme);
    newTheme.effect = uiTheme.effect || "none";
    uiPresets[presetSelectedIdx].theme = newTheme;
    save_presets(uiPresets);
    window.Repaint();
}
function get_preset_modal_layout(w, h) {
    const headerH = 34;
    const footerH = 36;
    const rowH = PL_SETTINGS.presetRowHeight;
    const padY = 8;
    const maxPanelW = Math.max(240, w - 32);
    const mw = Math.min(PL_SETTINGS.presetModalWidth, maxPanelW);
    const maxListH = Math.max(rowH * 3, h - headerH - footerH - padY * 2 - 32);
    const maxRowsByHeight = Math.max(3, Math.floor(maxListH / rowH));
    const targetRows = Math.max(4, Math.min(PL_SETTINGS.presetMaxVisibleRows, maxRowsByHeight));
    const visibleRows = Math.min(Math.max(4, uiPresets.length), targetRows);
    const listH = visibleRows * rowH;
    const mh = headerH + padY + listH + padY + footerH;
    const mx = Math.floor((w - mw) / 2);
    const my = Math.max(12, Math.floor((h - mh) / 2));
    const maxScroll = Math.max(0, uiPresets.length - visibleRows);
    presetScroll = Math.max(0, Math.min(presetScroll, maxScroll));
    const listY = my + headerH + padY;
    const hasSb = maxScroll > 0;
    const sbW = 8;
    const sbX = mx + mw - sbW - 10;
    const sbY = listY + 2;
    const sbH = Math.max(20, listH - 4);
    let thumbY = sbY;
    let thumbH = sbH;
    let maxThumbY = 0;
    if (hasSb) {
        thumbH = Math.max(20, Math.round(sbH * (visibleRows / uiPresets.length)));
        maxThumbY = sbH - thumbH;
        thumbY = sbY + Math.round((presetScroll / maxScroll) * maxThumbY);
    }
    const btnGap = 8;
    const totalBtnW = mw - 24;
    const saveBtnW = Math.floor((totalBtnW - btnGap) * 0.56);
    const owBtnW = totalBtnW - btnGap - saveBtnW;
    const btnY = my + mh - footerH + 4;
    const btnH = footerH - 10;
    return {
        x: mx,
        y: my,
        w: mw,
        h: mh,
        headerH: headerH,
        footerH: footerH,
        rowH: rowH,
        listY: listY,
        listH: listH,
        visibleRows: visibleRows,
        maxScroll: maxScroll,
        hasSb: hasSb,
        sbRect: {
            x: sbX,
            y: sbY,
            w: sbW,
            h: sbH,
            thumbY: thumbY,
            thumbH: thumbH,
            maxThumbY: maxThumbY
        },
        contentRight: hasSb ? (sbX - 8) : (mx + mw - 10),
        closeRect: {
            x: mx + mw - 32,
            y: my + 6,
            w: 24,
            h: 22
        },
        saveRect: {
            x: mx + 12,
            y: btnY,
            w: saveBtnW,
            h: btnH
        },
        overwriteRect: {
            x: mx + 12 + saveBtnW + btnGap,
            y: btnY,
            w: owBtnW,
            h: btnH
        }
    };
}
function set_preset_scroll_from_y(y, m) {
    if (!m.hasSb || m.sbRect.maxThumbY <= 0)
        return;
    const ratio = Math.max(0, Math.min(1, (y - m.sbRect.y - presetSbGrabOffset) / m.sbRect.maxThumbY));
    presetScroll = Math.round(ratio * m.maxScroll);
    window.Repaint();
}
function draw_preset_modal(gr, w, h) {
    const m = get_preset_modal_layout(w, h);
    const dimAlpha = Math.max(0, Math.min(255, PL_SETTINGS.presetBackdropAlpha));
    if (dimAlpha > 0) {
        gr.FillSolidRect(0, 0, w, h, ((dimAlpha << 24) | 0x000000) >>> 0);
    }
    const bgAlpha = Math.max(0, Math.min(255, PL_SETTINGS.presetBgAlpha));
    const modalBg = ((bgAlpha << 24) | (uiTheme.bg & 0x00FFFFFF)) >>> 0;
    const txtRgb = uiTheme.text & 0x00FFFFFF;
    const subtleFill = ((28 << 24) | txtRgb) >>> 0;
    const subtleBorder = ((90 << 24) | txtRgb) >>> 0;
    const dividerCol = ((45 << 24) | txtRgb) >>> 0;
    draw_smooth_pill(gr, m.x - 4, m.y - 2, m.w + 8, m.h + 8, 8, 0x55000000);
    draw_smooth_pill(gr, m.x, m.y, m.w, m.h, 6, modalBg, uiTheme.accent, PL_SETTINGS.presetBorderWidth);
    gr.GdiDrawText(L("modal_presets_title"), fontPresetTitle, uiTheme.text, m.x + 14, m.y + 2, m.w - 50, m.headerH - 2, DT_LEFT | DT_VCENTER | DT_SINGLELINE);
    gr.FillSolidRect(m.x + 12, m.y + m.headerH, m.w - 24, 1, dividerCol);
    if (presetCloseHover) {
        draw_smooth_pill(gr, m.closeRect.x, m.closeRect.y, m.closeRect.w, m.closeRect.h, 4, subtleFill);
    }
    gr.GdiDrawText("✕", fontPresetBold, uiTheme.text, m.closeRect.x, m.closeRect.y, m.closeRect.w, m.closeRect.h, DT_CENTER | DT_VCENTER | DT_SINGLELINE);
    const swSize = PL_SETTINGS.presetSwatchSize;
    const swGap = 4;
    const rowLeft = m.x + 10;
    const rowRight = m.contentRight;
    const pillW = rowRight - rowLeft;
    const pillH = m.rowH - 4;
    for (let i = 0; i < m.visibleRows; i++) {
        const idx = presetScroll + i;
        if (idx >= uiPresets.length)
            break;
        const p = uiPresets[idx];
        const t = p.theme || DEFAULT_THEME;
        const ry = m.listY + i * m.rowH;
        const isHover = (presetHoverIdx === idx || presetSelectedIdx === idx);
        const isActive = is_same_theme(uiTheme, t);
        if (isHover) {
            draw_smooth_pill(gr, rowLeft, ry + 2, pillW, pillH, 5, uiTheme.accent);
        } else if (isActive) {
            draw_smooth_pill(gr, rowLeft, ry + 2, pillW, pillH, 5, subtleFill);
        }
        const rowTextCol = isHover ? uiTheme.selText : uiTheme.text;
        const checkW = 18;
        if (isActive) {
            const checkCol = isHover ? uiTheme.selText : uiTheme.accent;
            gr.GdiDrawText("✓", fontPresetBold, checkCol, rowLeft + 4, ry, checkW, m.rowH, DT_CENTER | DT_VCENTER | DT_SINGLELINE);
        }
        const swatches = new Array(t.bg, t.text, t.accent);
        let sx = rowLeft + 6 + checkW;
        const sy = ry + Math.floor((m.rowH - swSize) / 2);
        const swBorder = isHover ? (((180 << 24) | (uiTheme.selText & 0x00FFFFFF)) >>> 0) : subtleBorder;
        for (let s = 0; s < swatches.length; s++) {
            gr.FillSolidRect(sx, sy, swSize, swSize, swatches[s]);
            gr.DrawRect(sx, sy, swSize - 1, swSize - 1, 1, swBorder);
            sx += swSize + swGap;
        }
        const delW = 24;
        const textX = sx + 8;
        const textW = Math.max(20, rowRight - textX - delW - 4);
        gr.GdiDrawText(p.name, (isHover || isActive) ? fontPresetBold : fontPreset, rowTextCol, textX, ry, textW, m.rowH, DT_LEFT | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
        if (uiPresets.length > 1) {
            const delCol = (presetDeleteHoverIdx === idx)
                ? PL_SETTINGS.presetDeleteHoverCol
                : (isHover ? uiTheme.selText : (((140 << 24) | txtRgb) >>> 0));
            gr.GdiDrawText("×", fontPresetBold, delCol, rowRight - delW, ry, delW, m.rowH, DT_CENTER | DT_VCENTER | DT_SINGLELINE);
        }
    }
    if (m.hasSb) {
        const sb = m.sbRect;
        const trackCol = (uiTheme.sliderBg !== undefined) ? uiTheme.sliderBg : 0xFF373A40;
        gr.FillRoundRect(sb.x, sb.y, sb.w, sb.h, 3, 3, trackCol);
        const rawAccent = (uiTheme.accent || 0xFFFF8C00) >>> 0;
        const thumbAlpha = (presetSbDrag || presetSbHover) ? 0xFF : 0xDD;
        const thumbCol = ((thumbAlpha << 24) | (rawAccent & 0x00FFFFFF)) >>> 0;
        gr.FillRoundRect(sb.x + 1, sb.thumbY + 1, Math.max(2, sb.w - 2), Math.max(12, sb.thumbH - 2), 2, 2, thumbCol);
    }
    const saveBg = presetSaveHover ? uiTheme.accent : subtleFill;
    const saveTxt = presetSaveHover ? uiTheme.selText : uiTheme.text;
    draw_smooth_pill(gr, m.saveRect.x, m.saveRect.y, m.saveRect.w, m.saveRect.h, 5, saveBg);
    gr.GdiDrawText(L("modal_presets_save"), fontPresetBold, saveTxt, m.saveRect.x + 4, m.saveRect.y, m.saveRect.w - 8, m.saveRect.h, DT_CENTER | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
    const canOverwrite = (presetSelectedIdx >= 0 && presetSelectedIdx < uiPresets.length);
    const owBg = canOverwrite ? (presetOverwriteHover ? uiTheme.accent : subtleFill) : (((14 << 24) | txtRgb) >>> 0);
    const owTxt = canOverwrite ? (presetOverwriteHover ? uiTheme.selText : uiTheme.text) : (((90 << 24) | txtRgb) >>> 0);
    draw_smooth_pill(gr, m.overwriteRect.x, m.overwriteRect.y, m.overwriteRect.w, m.overwriteRect.h, 5, owBg);
    gr.GdiDrawText(L("modal_presets_overwrite"), fontPresetBold, owTxt, m.overwriteRect.x + 4, m.overwriteRect.y, m.overwriteRect.w - 8, m.overwriteRect.h, DT_CENTER | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
}
let chapList = [];
let chapEpisodeTitle = "";
let chapTargetPath = "";
let chapTargetPlIndex = -1;
let chapTargetRowIndex = -1;
let chapModalOpen = false;
let chapHoverIdx = -1;
let chapKeyboardNav = false;
let chapAnchorMouseX = -1;
let chapAnchorMouseY = -1;
let chapCloseHover = false;
let chapScroll = 0;
let chapSbDrag = false;
let chapSbGrabOffset = 0;
let chapSbHover = false;
function get_active_chapter_index_for_modal() {
    if (!chapList || chapList.length === 0 || !fb.IsPlaying)
        return -1;
    const np = fb.GetNowPlaying();
    if (!np)
        return -1;
    if (chapTargetPath && normalize_fs_path(np.Path).toLowerCase() !== normalize_fs_path(chapTargetPath).toLowerCase()) {
        return -1;
    }
    const sec = fb.PlaybackTime;
    let foundIdx = 0;
    for (let i = 0; i < chapList.length; i++) {
        if (sec + 0.25 >= chapList[i].start) {
            foundIdx = i;
        } else {
            break;
        }
    }
    return foundIdx;
}
function get_chap_modal_layout(w, h) {
    const headerH = 36;
    const rowH = PL_SETTINGS.chapRowHeight;
    const padY = 8;
    const maxPanelW = Math.max(260, w - 32);
    const mw = Math.min(PL_SETTINGS.chapModalWidth, maxPanelW);
    const maxListH = Math.max(rowH * 3, h - headerH - padY * 2 - 32);
    const maxRowsByHeight = Math.max(3, Math.floor(maxListH / rowH));
    const targetRows = Math.max(3, Math.min(PL_SETTINGS.chapMaxVisibleRows, maxRowsByHeight));
    const visibleRows = Math.min(Math.max(3, chapList.length), targetRows);
    const listH = visibleRows * rowH;
    const mh = headerH + padY + listH + padY;
    const mx = Math.floor((w - mw) / 2);
    const my = Math.max(12, Math.floor((h - mh) / 2));
    const maxScroll = Math.max(0, chapList.length - visibleRows);
    chapScroll = Math.max(0, Math.min(chapScroll, maxScroll));
    const listY = my + headerH + padY;
    const hasSb = maxScroll > 0;
    const sbW = 8;
    const sbX = mx + mw - sbW - 10;
    const sbY = listY + 2;
    const sbH = Math.max(20, listH - 4);
    let thumbY = sbY;
    let thumbH = sbH;
    let maxThumbY = 0;
    if (hasSb) {
        thumbH = Math.max(20, Math.round(sbH * (visibleRows / chapList.length)));
        maxThumbY = sbH - thumbH;
        thumbY = sbY + Math.round((chapScroll / maxScroll) * maxThumbY);
    }
    return {
        x: mx,
        y: my,
        w: mw,
        h: mh,
        headerH: headerH,
        rowH: rowH,
        listY: listY,
        listH: listH,
        visibleRows: visibleRows,
        maxScroll: maxScroll,
        hasSb: hasSb,
        sbRect: {
            x: sbX,
            y: sbY,
            w: sbW,
            h: sbH,
            thumbY: thumbY,
            thumbH: thumbH,
            maxThumbY: maxThumbY
        },
        contentRight: hasSb ? (sbX - 8) : (mx + mw - 10),
        closeRect: {
            x: mx + mw - 32,
            y: my + 7,
            w: 24,
            h: 22
        }
    };
}
function set_chap_scroll_from_y(y, m) {
    if (!m.hasSb || m.sbRect.maxThumbY <= 0)
        return;
    const ratio = Math.max(0, Math.min(1, (y - m.sbRect.y - chapSbGrabOffset) / m.sbRect.maxThumbY));
    chapScroll = Math.round(ratio * m.maxScroll);
    window.Repaint();
}

function activate_chapter_by_index(idx) {
    if (idx < 0 || idx >= chapList.length)
        return;
    const targetSec = chapList[idx].start;
    const np = fb.IsPlaying ? fb.GetNowPlaying() : null;
    const isSamePlaying = Boolean(np && (!chapTargetPath || normalize_fs_path(np.Path).toLowerCase() === normalize_fs_path(chapTargetPath).toLowerCase()));
    if (isSamePlaying) {
        fb.PlaybackTime = targetSec;
        update_current_track_position(true, false);
    } else if (chapTargetPlIndex >= 0 && chapTargetPlIndex < plman.PlaylistCount && chapTargetRowIndex >= 0) {
        const tList = plman.GetPlaylistItems(chapTargetPlIndex);
        if (chapTargetRowIndex < tList.Count) {
            remember_track(chapTargetPlIndex, chapTargetRowIndex, Math.floor(targetSec), Math.floor(tList[chapTargetRowIndex].Length), false);
            mark_manual_track_switch();
            plman.ActivePlaylist = chapTargetPlIndex;
            plman.ExecutePlaylistDefaultAction(chapTargetPlIndex, chapTargetRowIndex);
        }
    }
    if (PL_SETTINGS.chapCloseOnPick) {
        chapModalOpen = false;
        window.NotifyOthers("modal_closed", "");
    }
    window.Repaint();
}

function draw_chap_modal(gr, w, h) {
    const m = get_chap_modal_layout(w, h);
    const dimAlpha = Math.max(0, Math.min(255, PL_SETTINGS.chapBackdropAlpha));
    if (dimAlpha > 0) {
        gr.FillSolidRect(0, 0, w, h, ((dimAlpha << 24) | 0x000000) >>> 0);
    }
    const bgAlpha = Math.max(0, Math.min(255, PL_SETTINGS.chapBgAlpha));
    const modalBg = ((bgAlpha << 24) | (uiTheme.bg & 0x00FFFFFF)) >>> 0;
    const txtRgb = uiTheme.text & 0x00FFFFFF;
    const subtleFill = ((28 << 24) | txtRgb) >>> 0;
    const dividerCol = ((45 << 24) | txtRgb) >>> 0;
    const mutedCol = ((165 << 24) | txtRgb) >>> 0;
    draw_smooth_pill(gr, m.x - 4, m.y - 2, m.w + 8, m.h + 8, 8, 0x55000000);
    draw_smooth_pill(gr, m.x, m.y, m.w, m.h, 6, modalBg, uiTheme.accent, PL_SETTINGS.chapBorderWidth);
    const headerTitle = chapEpisodeTitle
        ? L("modal_chapters_title_ep", chapList.length, chapEpisodeTitle)
        : L("modal_chapters_title", chapList.length);
    gr.GdiDrawText(headerTitle, fontChapTitle, uiTheme.text, m.x + 14, m.y + 2, m.w - 50, m.headerH - 2, DT_LEFT | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
    gr.FillSolidRect(m.x + 12, m.y + m.headerH, m.w - 24, 1, dividerCol);
    if (chapCloseHover) {
        draw_smooth_pill(gr, m.closeRect.x, m.closeRect.y, m.closeRect.w, m.closeRect.h, 4, subtleFill);
    }
    gr.GdiDrawText("✕", fontChapBold, uiTheme.text, m.closeRect.x, m.closeRect.y, m.closeRect.w, m.closeRect.h, DT_CENTER | DT_VCENTER | DT_SINGLELINE);
    const activeIdx = get_active_chapter_index_for_modal();
    const rowLeft = m.x + 10;
    const rowRight = m.contentRight;
    const timeColW = PL_SETTINGS.chapTimeColWidth;
    const pillW = rowRight - rowLeft;
    const pillH = m.rowH - 4;
    for (let i = 0; i < m.visibleRows; i++) {
        const idx = chapScroll + i;
        if (idx >= chapList.length)
            break;
        const ch = chapList[idx];
        const ry = m.listY + i * m.rowH;
        const isHover = (chapHoverIdx === idx);
        const isActive = (idx === activeIdx);
        if (isHover) {
            draw_smooth_pill(gr, rowLeft, ry + 2, pillW, pillH, 5, uiTheme.accent);
        } else if (isActive) {
            draw_smooth_pill(gr, rowLeft, ry + 2, pillW, pillH, 5, subtleFill);
        }
        const checkW = 18;
        if (isActive) {
            const checkCol = isHover ? uiTheme.selText : uiTheme.accent;
            gr.GdiDrawText("✓", fontChapBold, checkCol, rowLeft + 4, ry, checkW, m.rowH, DT_CENTER | DT_VCENTER | DT_SINGLELINE);
        }
        const timeX = rowLeft + 4 + checkW;
        const timeText = format_duration_sec(ch.start);
        const timeCol = isHover ? uiTheme.selText : (isActive ? uiTheme.accent : mutedCol);
        gr.GdiDrawText(timeText, isActive ? fontChapBold : fontChapTime, timeCol, timeX, ry, timeColW - 6, m.rowH, DT_RIGHT | DT_VCENTER | DT_SINGLELINE);
        const titleX = timeX + timeColW + 6;
        const titleW = Math.max(20, rowRight - titleX - 8);
        const titleCol = isHover ? uiTheme.selText : (isActive ? uiTheme.accent : uiTheme.text);
        gr.GdiDrawText(ch.title, (isHover || isActive) ? fontChapBold : fontChap, titleCol, titleX, ry, titleW, m.rowH, DT_LEFT | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
    }
    if (m.hasSb) {
        const sb = m.sbRect;
        const trackCol = (uiTheme.sliderBg !== undefined) ? uiTheme.sliderBg : 0xFF373A40;
        gr.FillRoundRect(sb.x, sb.y, sb.w, sb.h, 3, 3, trackCol);
        const rawAccent = (uiTheme.accent || 0xFFFF8C00) >>> 0;
        const thumbAlpha = (chapSbDrag || chapSbHover) ? 0xFF : 0xDD;
        const thumbCol = ((thumbAlpha << 24) | (rawAccent & 0x00FFFFFF)) >>> 0;
        gr.FillRoundRect(sb.x + 1, sb.thumbY + 1, Math.max(2, sb.w - 2), Math.max(12, sb.thumbH - 2), 2, 2, thumbCol);
    }
}
let fontModalOpen = false;
let fontSelectedFamily = "Segoe UI";
let fontSelectedSize = 13;
let fontHoverFamIdx = -1;
let fontHoverSizeIdx = -1;
let fontCloseHover = false;
let fontApplyHover = false;
let fontListScroll = 0;
let fontUpHover = false;
let fontDownHover = false;
const fontPreviewItemCache = {};
let prevFontCacheKey = "";
let prevFontNormal = null;
let prevFontActive = null;
function get_preview_fonts(fam, sz) {
    const key = fam + "-" + sz;
    if (prevFontCacheKey !== key || !prevFontNormal || !prevFontActive) {
        if (prevFontNormal && typeof prevFontNormal.Dispose === "function") {
            try {
                prevFontNormal.Dispose();
            } catch (e) { }
        }
        if (prevFontActive && typeof prevFontActive.Dispose === "function") {
            try {
                prevFontActive.Dispose();
            } catch (e) { }
        }
        prevFontCacheKey = key;
        prevFontNormal = gdi.Font(fam, sz, 0);
        prevFontActive = gdi.Font(fam, sz, 1);
    }
    return {
        normal: prevFontNormal,
        active: prevFontActive
    };
}
function get_font_item_font(fam) {
    if (!fontPreviewItemCache[fam]) {
        fontPreviewItemCache[fam] = gdi.Font(fam, PL_SETTINGS.presetFontSize, 0);
    }
    return fontPreviewItemCache[fam];
}
function get_font_modal_layout(w, h) {
    const headerH = 34;
    const footerH = 36;
    const pad = 10;
    const arrowH = 18;
    const rowH = 26;
    const listRows = 7;
    const listH = listRows * rowH;
    const totalListH = listH + arrowH * 2;
    const previewH = 68;
    const mw = Math.min(PL_SETTINGS.fontModalWidth, Math.max(280, w - 32));
    const mh = headerH + pad + totalListH + pad + previewH + pad + footerH;
    const mx = Math.floor((w - mw) / 2);
    const my = Math.max(12, Math.floor((h - mh) / 2));
    const topArrowY = my + headerH + pad;
    const listY = topArrowY + arrowH;
    const botArrowY = listY + listH;
    const sizeColW = 74;
    const famColW = mw - pad * 3 - sizeColW;
    const famX = mx + pad;
    const sizeX = famX + famColW + pad;
    const maxFamScroll = Math.max(0, PL_SETTINGS.fontList.length - listRows);
    fontListScroll = Math.max(0, Math.min(fontListScroll, maxFamScroll));
    const previewY = botArrowY + arrowH + pad;
    return {
        x: mx,
        y: my,
        w: mw,
        h: mh,
        headerH: headerH,
        footerH: footerH,
        arrowH: arrowH,
        rowH: rowH,
        topArrowY: topArrowY,
        listY: listY,
        botArrowY: botArrowY,
        listH: listH,
        totalListH: totalListH,
        listRows: listRows,
        famX: famX,
        famW: famColW,
        sizeX: sizeX,
        sizeW: sizeColW,
        maxFamScroll: maxFamScroll,
        previewRect: {
            x: mx + pad,
            y: previewY,
            w: mw - pad * 2,
            h: previewH
        },
        closeRect: {
            x: mx + mw - 32,
            y: my + 6,
            w: 24,
            h: 22
        },
        applyRect: {
            x: mx + 12,
            y: my + mh - footerH + 4,
            w: mw - 24,
            h: footerH - 10
        }
    };
}
function draw_font_modal(gr, w, h) {
    const m = get_font_modal_layout(w, h);
    const bgAlpha = Math.max(0, Math.min(255, PL_SETTINGS.presetBgAlpha));
    const modalBg = ((bgAlpha << 24) | (uiTheme.bg & 0x00FFFFFF)) >>> 0;
    const txtRgb = uiTheme.text & 0x00FFFFFF;
    const subtleFill = ((28 << 24) | txtRgb) >>> 0;
    const dividerCol = ((45 << 24) | txtRgb) >>> 0;
    draw_smooth_pill(gr, m.x - 4, m.y - 2, m.w + 8, m.h + 8, 8, 0x55000000);
    draw_smooth_pill(gr, m.x, m.y, m.w, m.h, 6, modalBg, uiTheme.accent, PL_SETTINGS.presetBorderWidth);
    gr.GdiDrawText(L("modal_font_title"), fontPresetTitle, uiTheme.text, m.x + 14, m.y + 2, m.w - 50, m.headerH - 2, DT_LEFT | DT_VCENTER | DT_SINGLELINE);
    gr.FillSolidRect(m.x + 12, m.y + m.headerH, m.w - 24, 1, dividerCol);
    if (fontCloseHover) {
        draw_smooth_pill(gr, m.closeRect.x, m.closeRect.y, m.closeRect.w, m.closeRect.h, 4, subtleFill);
    }
    gr.GdiDrawText("✕", fontPresetBold, uiTheme.text, m.closeRect.x, m.closeRect.y, m.closeRect.w, m.closeRect.h, DT_CENTER | DT_VCENTER | DT_SINGLELINE);
    for (let i = 0; i < m.listRows; i++) {
        const idx = fontListScroll + i;
        if (idx >= PL_SETTINGS.fontList.length)
            break;
        const fam = PL_SETTINGS.fontList[idx];
        const ry = m.listY + i * m.rowH;
        const isHover = (fontHoverFamIdx === idx);
        const isActive = (fam === fontSelectedFamily);
        if (isHover) {
            draw_smooth_pill(gr, m.famX, ry + 1, m.famW, m.rowH - 2, 4, uiTheme.accent);
        } else if (isActive) {
            draw_smooth_pill(gr, m.famX, ry + 1, m.famW, m.rowH - 2, 4, subtleFill);
        }
        const col = isHover ? uiTheme.selText : (isActive ? uiTheme.accent : uiTheme.text);
        if (isActive) {
            gr.GdiDrawText("✓", fontPresetBold, col, m.famX + 4, ry, 16, m.rowH, DT_CENTER | DT_VCENTER | DT_SINGLELINE);
        }
        gr.GdiDrawText(fam, get_font_item_font(fam), isHover ? uiTheme.selText : uiTheme.text, m.famX + 22, ry, m.famW - 26, m.rowH, DT_LEFT | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
    }
    const canUp = fontListScroll > 0;
    const canDown = fontListScroll < m.maxFamScroll;
    const bgR = (uiTheme.bg >> 16) & 0xFF,
        bgG = (uiTheme.bg >> 8) & 0xFF,
        bgB = (uiTheme.bg & 0xFF);
    const txR = (uiTheme.text >> 16) & 0xFF,
        txG = (uiTheme.text >> 8) & 0xFF,
        txB = (uiTheme.text & 0xFF);
    const disabledCol = (0xFF000000 |
        (Math.round(bgR + (txR - bgR) * 0.25) << 16) |
        (Math.round(bgG + (txG - bgG) * 0.25) << 8) |
        Math.round(bgB + (txB - bgB) * 0.25)) >>> 0;
    const arrowTriX = m.famX + 24;
    if (canUp && fontUpHover) {
        draw_smooth_pill(gr, m.famX, m.topArrowY + 1, m.famW, m.arrowH - 2, 4, subtleFill);
    }
    const upCol = !canUp ? disabledCol : (fontUpHover ? uiTheme.accent : uiTheme.text);
    gr.GdiDrawText("▲", fontChapTime, upCol, arrowTriX, m.topArrowY, 16, m.arrowH, DT_LEFT | DT_VCENTER | DT_SINGLELINE);
    if (canDown && fontDownHover) {
        draw_smooth_pill(gr, m.famX, m.botArrowY + 1, m.famW, m.arrowH - 2, 4, subtleFill);
    }
    const downCol = !canDown ? disabledCol : (fontDownHover ? uiTheme.accent : uiTheme.text);
    gr.GdiDrawText("▼", fontChapTime, downCol, arrowTriX, m.botArrowY, 16, m.arrowH, DT_LEFT | DT_VCENTER | DT_SINGLELINE);
    const szCount = PL_SETTINGS.fontSizes.length;
    const szRowH = Math.floor(m.totalListH / szCount);
    for (let s = 0; s < szCount; s++) {
        const sz = PL_SETTINGS.fontSizes[s];
        const sy = m.topArrowY + s * szRowH;
        const isHover = (fontHoverSizeIdx === s);
        const isActive = (sz === fontSelectedSize);
        if (isHover) {
            draw_smooth_pill(gr, m.sizeX, sy + 1, m.sizeW, szRowH - 2, 4, uiTheme.accent);
        } else if (isActive) {
            draw_smooth_pill(gr, m.sizeX, sy + 1, m.sizeW, szRowH - 2, 4, subtleFill);
        }
        const col = isHover ? uiTheme.selText : (isActive ? uiTheme.accent : uiTheme.text);
        gr.GdiDrawText(sz + " px", (isHover || isActive) ? fontPresetBold : fontPreset, col, m.sizeX, sy, m.sizeW, szRowH, DT_CENTER | DT_VCENTER | DT_SINGLELINE);
    }
    const pr = m.previewRect;
    draw_smooth_pill(gr, pr.x, pr.y, pr.w, pr.h, 5, subtleFill);
    const halfH = Math.floor((pr.h - 6) / 2);
    const pFonts = get_preview_fonts(fontSelectedFamily, fontSelectedSize);
    draw_smooth_pill(gr, pr.x + 6, pr.y + 3, pr.w - 12, halfH, 4, uiTheme.accent);
    gr.GdiDrawText(PL_SETTINGS.fontPreviewEn, pFonts.active, uiTheme.selText, pr.x + 14, pr.y + 3, pr.w - 64, halfH, DT_LEFT | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
    gr.GdiDrawText("8:44", pFonts.active, uiTheme.selText, pr.x + pr.w - 56, pr.y + 3, 42, halfH, DT_RIGHT | DT_VCENTER | DT_SINGLELINE);
    const row2Y = pr.y + 3 + halfH;
    gr.GdiDrawText(PL_SETTINGS.fontPreviewRu, pFonts.normal, uiTheme.text, pr.x + 14, row2Y, pr.w - 64, halfH, DT_LEFT | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
    gr.GdiDrawText("4:17", pFonts.normal, uiTheme.text, pr.x + pr.w - 56, row2Y, 42, halfH, DT_RIGHT | DT_VCENTER | DT_SINGLELINE);
    const applyBg = fontApplyHover ? uiTheme.accent : subtleFill;
    const applyTxt = fontApplyHover ? uiTheme.selText : uiTheme.text;
    draw_smooth_pill(gr, m.applyRect.x, m.applyRect.y, m.applyRect.w, m.applyRect.h, 5, applyBg);
    gr.GdiDrawText(L("modal_font_apply", fontSelectedFamily, fontSelectedSize), fontPresetBold, applyTxt, m.applyRect.x, m.applyRect.y, m.applyRect.w, m.applyRect.h, DT_CENTER | DT_VCENTER | DT_SINGLELINE);
}
let effectModalOpen = false;
let effectPreviewAnimTimer = null;
let effectLastRenderMs = -1;
let effectItemsList = [];
let effectSelectedId = "none";
let effectPreviewSeed = 90210;
let effectHoverIdx = -1;
let effectCloseHover = false;
let effectApplyHover = false;
let effectListScroll = 0;
let effectUpHover = false;
let effectDownHover = false;
let effectPreviewBmp = null;
let effectPreviewKey = "";

function update_effect_preview_timer() {
    let needAnim = false;
    if (effectModalOpen && effectSelectedId && effectSelectedId !== "none") {
        const inst = (typeof get_preview_effect_inst === "function") ? get_preview_effect_inst(effectSelectedId) : null;
        needAnim = Boolean(inst && inst.isAnimated);
    }
    if (needAnim) {
        if (!effectPreviewAnimTimer) {
            effectPreviewAnimTimer = window.SetInterval(function () {
                if (effectModalOpen && window.IsVisible) {
                    window.Repaint();
                }
            }, 35);
        }
    } else if (effectPreviewAnimTimer) {
        window.ClearInterval(effectPreviewAnimTimer);
        effectPreviewAnimTimer = null;
    }
}

function clear_effect_preview_bmp() {
    if (effectPreviewBmp && typeof effectPreviewBmp.Dispose === "function") {
        try {
            effectPreviewBmp.Dispose();
        } catch (e) { }
    }
    effectPreviewBmp = null;
    effectPreviewKey = "";
}

function close_effect_modal() {
    effectModalOpen = false;
    update_effect_preview_timer();
    clear_effect_preview_bmp();
    clear_preview_effect_cache();
    try {
        utils.WriteTextFile(THEME_FILE, JSON.stringify(uiTheme, null, 2));
    } catch (e) { }
    window.NotifyOthers("modal_closed", "");
    window.Repaint();
}

function get_effect_modal_layout(w, h) {
    const headerH = 34;
    const footerH = 36;
    const pad = 10;
    const arrowH = 18;
    const rowH = 26;
    const listRows = 6;
    const listH = listRows * rowH;
    const totalListH = listH + arrowH * 2;
    const previewH = 74;
    const mw = Math.min(PL_SETTINGS.effectModalWidth, Math.max(280, w - 32));
    const mh = headerH + pad + totalListH + pad + previewH + pad + footerH;
    const mx = Math.floor((w - mw) / 2);
    const my = Math.max(12, Math.floor((h - mh) / 2));
    const topArrowY = my + headerH + pad;
    const listY = topArrowY + arrowH;
    const botArrowY = listY + listH;
    const listX = mx + pad;
    const listW = mw - pad * 2;
    const maxScroll = Math.max(0, effectItemsList.length - listRows);
    effectListScroll = Math.max(0, Math.min(effectListScroll, maxScroll));
    const previewY = botArrowY + arrowH + pad;
    return {
        x: mx,
        y: my,
        w: mw,
        h: mh,
        headerH: headerH,
        footerH: footerH,
        arrowH: arrowH,
        rowH: rowH,
        topArrowY: topArrowY,
        listY: listY,
        botArrowY: botArrowY,
        listH: listH,
        totalListH: totalListH,
        listRows: listRows,
        listX: listX,
        listW: listW,
        maxScroll: maxScroll,
        previewRect: {
            x: mx + pad,
            y: previewY,
            w: mw - pad * 2,
            h: previewH
        },
        closeRect: {
            x: mx + mw - 32,
            y: my + 6,
            w: 24,
            h: 22
        },
        applyRect: {
            x: mx + 12,
            y: my + mh - footerH + 4,
            w: mw - 24,
            h: footerH - 10
        }
    };
}
function draw_effect_modal(gr, w, h) {
    const m = get_effect_modal_layout(w, h);
    const bgAlpha = Math.max(0, Math.min(255, PL_SETTINGS.presetBgAlpha));
    const modalBg = ((bgAlpha << 24) | (uiTheme.bg & 0x00FFFFFF)) >>> 0;
    const txtRgb = uiTheme.text & 0x00FFFFFF;
    const subtleFill = ((28 << 24) | txtRgb) >>> 0;
    const subtleBorder = ((70 << 24) | txtRgb) >>> 0;
    const dividerCol = ((45 << 24) | txtRgb) >>> 0;
    draw_smooth_pill(gr, m.x - 4, m.y - 2, m.w + 8, m.h + 8, 8, 0x55000000);
    draw_smooth_pill(gr, m.x, m.y, m.w, m.h, 6, modalBg, uiTheme.accent, PL_SETTINGS.presetBorderWidth);
    const effHeader = effectLastRenderMs >= 0 ? L("modal_effects_title_ms", effectLastRenderMs) : L("modal_effects_title");
    gr.GdiDrawText(effHeader, fontPresetTitle, uiTheme.text, m.x + 14, m.y + 2, m.w - 50, m.headerH - 2, DT_LEFT | DT_VCENTER | DT_SINGLELINE);
    gr.FillSolidRect(m.x + 12, m.y + m.headerH, m.w - 24, 1, dividerCol);
    if (effectCloseHover) {
        draw_smooth_pill(gr, m.closeRect.x, m.closeRect.y, m.closeRect.w, m.closeRect.h, 4, subtleFill);
    }
    gr.GdiDrawText("✕", fontPresetBold, uiTheme.text, m.closeRect.x, m.closeRect.y, m.closeRect.w, m.closeRect.h, DT_CENTER | DT_VCENTER | DT_SINGLELINE);
    for (let i = 0; i < m.listRows; i++) {
        const idx = effectListScroll + i;
        if (idx >= effectItemsList.length)
            break;
        const item = effectItemsList[idx];
        const ry = m.listY + i * m.rowH;
        const isHover = (effectHoverIdx === idx);
        const isActive = (item.id.toLowerCase() === effectSelectedId.toLowerCase());
        if (isHover) {
            draw_smooth_pill(gr, m.listX, ry + 1, m.listW, m.rowH - 2, 4, uiTheme.accent);
        } else if (isActive) {
            draw_smooth_pill(gr, m.listX, ry + 1, m.listW, m.rowH - 2, 4, subtleFill);
        }
        const col = isHover ? uiTheme.selText : (isActive ? uiTheme.accent : uiTheme.text);
        if (isActive) {
            gr.GdiDrawText("✓", fontPresetBold, col, m.listX + 6, ry, 18, m.rowH, DT_CENTER | DT_VCENTER | DT_SINGLELINE);
        }
        let fileTagW = 0;
        if (isHover && item.id && item.id !== "none") {
            fileTagW = Math.ceil(gr.CalcTextWidth(item.id, fontChapTime)) + 12;
            const tagCol = ((0xBB << 24) | (uiTheme.selText & 0x00FFFFFF)) >>> 0;
            gr.GdiDrawText(item.id, fontChapTime, tagCol, m.listX + m.listW - fileTagW - 6, ry, fileTagW, m.rowH, DT_RIGHT | DT_VCENTER | DT_SINGLELINE);
        }
        const nameMaxW = Math.max(20, m.listW - 34 - fileTagW);
        gr.GdiDrawText(item.name, (isHover || isActive) ? fontPresetBold : fontPreset, isHover ? uiTheme.selText : uiTheme.text, m.listX + 26, ry, nameMaxW, m.rowH, DT_LEFT | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
    }
    const canUp = effectListScroll > 0;
    const canDown = effectListScroll < m.maxScroll;
    const bgR = (uiTheme.bg >> 16) & 0xFF,
        bgG = (uiTheme.bg >> 8) & 0xFF,
        bgB = (uiTheme.bg & 0xFF);
    const txR = (uiTheme.text >> 16) & 0xFF,
        txG = (uiTheme.text >> 8) & 0xFF,
        txB = (uiTheme.text & 0xFF);
    const disabledCol = (0xFF000000 |
        (Math.round(bgR + (txR - bgR) * 0.25) << 16) |
        (Math.round(bgG + (txG - bgG) * 0.25) << 8) |
        Math.round(bgB + (txB - bgB) * 0.25)) >>> 0;
    const arrowTriX = m.listX + 26;
    if (canUp && effectUpHover) {
        draw_smooth_pill(gr, m.listX, m.topArrowY + 1, m.listW, m.arrowH - 2, 4, subtleFill);
    }
    const upCol = !canUp ? disabledCol : (effectUpHover ? uiTheme.accent : uiTheme.text);
    gr.GdiDrawText("▲", fontChapTime, upCol, arrowTriX, m.topArrowY, 16, m.arrowH, DT_LEFT | DT_VCENTER | DT_SINGLELINE);
    if (canDown && effectDownHover) {
        draw_smooth_pill(gr, m.listX, m.botArrowY + 1, m.listW, m.arrowH - 2, 4, subtleFill);
    }
    const downCol = !canDown ? disabledCol : (effectDownHover ? uiTheme.accent : uiTheme.text);
    gr.GdiDrawText("▼", fontChapTime, downCol, arrowTriX, m.botArrowY, 16, m.arrowH, DT_LEFT | DT_VCENTER | DT_SINGLELINE);
    const pr = m.previewRect;
    if (pr.w > 4 && pr.h > 4) {
        const inst = get_preview_effect_inst(effectSelectedId);
        const isAnimPreview = Boolean(inst && inst.isAnimated);
        const pKey = pr.w + "-" + pr.h + "-" + effectSelectedId + "-" + effectPreviewSeed + "-" + (uiTheme.bg >>> 0) + "-" + (uiTheme.accent >>> 0);
        if (isAnimPreview || !effectPreviewBmp || effectPreviewKey !== pKey) {
            clear_effect_preview_bmp();
            effectPreviewKey = pKey;
            const prevBmp = gdi.CreateImage(pr.w, pr.h);
            const pg = prevBmp.GetGraphics();
            const previewTheme = Object.assign({}, uiTheme, {
                effect: effectSelectedId,
                effectSeed: effectPreviewSeed
            });
            if (inst && inst.drawBg) {
                inst.drawBg(pg, pr.w, pr.h, previewTheme);
            } else {
                pg.FillSolidRect(0, 0, pr.w, pr.h, uiTheme.bg);
                if (inst && inst.drawOverlay) {
                    inst.drawOverlay(pg, pr.w, pr.h, previewTheme);
                }
            }
            prevBmp.ReleaseGraphics(pg);
            effectPreviewBmp = prevBmp;
        }
        gr.DrawImage(effectPreviewBmp, pr.x, pr.y, pr.w, pr.h, 0, 0, pr.w, pr.h);
        gr.DrawRect(pr.x, pr.y, pr.w - 1, pr.h - 1, 1, subtleBorder);
    }
    let selName = L("effect_none");
    for (let k = 0; k < effectItemsList.length; k++) {
        if (effectItemsList[k].id.toLowerCase() === effectSelectedId.toLowerCase()) {
            selName = effectItemsList[k].name;
            break;
        }
    }
    const applyBg = effectApplyHover ? uiTheme.accent : subtleFill;
    const applyTxt = effectApplyHover ? uiTheme.selText : uiTheme.text;
    draw_smooth_pill(gr, m.applyRect.x, m.applyRect.y, m.applyRect.w, m.applyRect.h, 5, applyBg);
    gr.GdiDrawText(L("modal_effects_apply", selName), fontPresetBold, applyTxt, m.applyRect.x, m.applyRect.y, m.applyRect.w, m.applyRect.h, DT_CENTER | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
}
function apply_selected_font_settings() {
    uiTheme.fontFamily = fontSelectedFamily;
    uiTheme.fontSize = fontSelectedSize;
    rebuild_pl_fonts();
    clear_img_cache();
    clamp_scroll();
    fontModalOpen = false;
    window.NotifyOthers("modal_closed", "");
    save_and_broadcast_theme();
}

function apply_selected_effect_settings() {
    const t0 = Date.now();
    if (uiTheme.effect === effectSelectedId) {
        effectPreviewSeed = Math.floor(Math.random() * 1000000);
    }
    uiTheme.effect = effectSelectedId;
    uiTheme.effectSeed = effectPreviewSeed;
    clear_effect_preview_bmp();
    if (typeof invalidate_effect_cache === "function") {
        invalidate_effect_cache(effectSelectedId);
    }
    reset_matte_cache();
    const payload = Object.assign({}, uiTheme, { _forceReloadEffect: true });
    window.NotifyOthers("ui_theme_changed", JSON.stringify(payload));
    window.Repaint();
    window.SetTimeout(function () {
        effectLastRenderMs = Date.now() - t0;
        if (effectModalOpen)
            window.Repaint();
    }, 0);
}

function load_playlist_locks() {
    try {
        if (utils.IsFile(LOCKS_FILE)) {
            const obj = JSON.parse(utils.ReadTextFile(LOCKS_FILE));
            if (obj && typeof obj === "object")
                return obj;
        }
    } catch (e) { }
    return {};
}
let customLocks = load_playlist_locks();
function is_playlist_locked(p) {
    if (p < 0 || p >= plman.PlaylistCount)
        return false;
    if (plman.IsPlaylistLocked(p))
        return true;
    return Boolean(customLocks[plman.GetPlaylistName(p)]);
}
const tfLeftLocal = fb.TitleFormat('[%artist% · ][%album% · ]%title%[ · $year(%date%)]');
const tfLeftRadio = fb.TitleFormat('$if2(%stream_name%,%title%)');
const tfRight = fb.TitleFormat('%length%');
const SORT_PATTERN = "%album artist% | $if(%album%,$trim($cut(%album%,$sub(if3(strstr(%album%,' - '),$strstr(%album%,' ('),$strstr(%album%,' ['),add(len(%album%),1)),1))),%title%) | %discnumber% | %tracknumber% | %title%";
function get_row_h() {
    const sz = uiTheme.fontSize || PL_SETTINGS.fontSize;
    return Math.max(PL_SETTINGS.rowHeight, sz * 2 + 10);
}
let rows = [], scrollY = 0, targetScrollY = 0, scrollTimer = null, lastScrollAnimTime = 0, anchor = -1, dropRow = -1, downAt = null;
let hoverRow = -1;
let tooltipRow = -1;
let tooltipTimer = null;
let manualTrackSwitchTime = 0;
function mark_manual_track_switch() {
    manualTrackSwitchTime = Date.now();
}
function disable_playback_follows_cursor() {
    try {
        if (typeof fb.IsMainMenuCommandChecked === "function" &&
            fb.IsMainMenuCommandChecked("Playback/Playback follows cursor")) {
            fb.RunMainMenuCommand("Playback/Playback follows cursor");
        }
    } catch (e) { }
}
function set_stop_after_current(enable) {
    try {
        if (typeof fb.IsMainMenuCommandChecked === "function") {
            const isChecked = fb.IsMainMenuCommandChecked("Playback/Stop after current");
            if (Boolean(isChecked) !== Boolean(enable)) {
                fb.RunMainMenuCommand("Playback/Stop after current");
            }
        }
    } catch (e) { }
}

function sync_stop_after_current_for_playing() {
    if (!fb.IsPlaying)
        return;
    const playing = plman.GetPlayingItemLocation();
    if (!playing.IsValid)
        return;
    const plName = plman.GetPlaylistName(playing.PlaylistIndex);
    set_stop_after_current(is_podcast_playlist(plName));
}

function get_active_playing_index(p) {
    if (!fb.IsPlaying || p < 0 || rows.length === 0)
        return -1;
    const playing = plman.GetPlayingItemLocation();
    if (playing.IsValid) {
        return playing.PlaylistIndex === p ? playing.PlaylistItemIndex : -1;
    }
    const np = fb.GetNowPlaying();
    if (!np)
        return -1;
    const npKey = normalize_track_key(np.Path, np.SubSong);
    const savedIdx = find_saved_track_index_in_playlist(p);
    if (savedIdx >= 0 && savedIdx < rows.length && rows[savedIdx].key === npKey) {
        return savedIdx;
    }
    for (let i = 0; i < rows.length; i++) {
        if (rows[i].key === npKey)
            return i;
    }
    return -1;
}
let eqPhase = 0;
let eqTimer = null;
function update_eq_timer() {
    const shouldAnimate = fb.IsPlaying && !fb.IsPaused;
    if (shouldAnimate && !eqTimer) {
        eqTimer = window.SetInterval(() => {
            if (!fb.IsPlaying || fb.IsPaused) {
                window.ClearInterval(eqTimer);
                eqTimer = null;
                window.Repaint();
                return;
            }
            eqPhase = (eqPhase + 1) % 60;
            const p = playlist();
            if (get_active_playing_index(p) >= 0) {
                window.Repaint();
            }
        }, 75);
    } else if (!shouldAnimate && eqTimer) {
        window.ClearInterval(eqTimer);
        eqTimer = null;
        window.Repaint();
    }
}
function draw_playing_indicator(gr, x, y, w, h, col, isPaused) {
    const cx = x + Math.floor(w / 2);
    const cy = y + Math.floor(h / 2);
    if (isPaused) {
        const barW = 3;
        const barH = 11;
        const gap = 3;
        const topY = cy - Math.floor(barH / 2);
        gr.FillSolidRect(cx - gap - barW + 1, topY, barW, barH, col);
        gr.FillSolidRect(cx + gap - 1, topY, barW, barH, col);
        return;
    }
    const barW = 2;
    const gap = 2;
    const maxH = 12;
    const minH = 3;
    const bottomY = cy + Math.floor(maxH / 2);
    const h1 = minH + Math.round((maxH - minH) * (0.5 + 0.5 * Math.sin(eqPhase * 0.45)));
    const h2 = minH + Math.round((maxH - minH) * (0.5 + 0.5 * Math.sin(eqPhase * 0.45 + 2.1)));
    const h3 = minH + Math.round((maxH - minH) * (0.5 + 0.5 * Math.sin(eqPhase * 0.45 + 4.2)));
    const totalW = barW * 3 + gap * 2;
    const startX = cx - Math.floor(totalW / 2);
    gr.FillSolidRect(startX, bottomY - h1, barW, h1, col);
    gr.FillSolidRect(startX + barW + gap, bottomY - h2, barW, h2, col);
    gr.FillSolidRect(startX + (barW + gap) * 2, bottomY - h3, barW, h3, col);
}
let dragScrollTimer = null;
let dragScrollDir = 0;
let lastDragX = 0, lastDragY = 0;
let sbDrag = false, sbGrabOffset = 0, sbHover = false;
let sbOpacity = PL_SETTINGS.sbAutoHide ? 0.0 : 1.0;
let sbTargetOpacity = PL_SETTINGS.sbAutoHide ? 0.0 : 1.0;
let sbFadeTimer = null;
let sbHideTimeout = null;
const SB_W = PL_SETTINGS.scrollbarWidth;
function format_duration_sec(sec) {
    const total = Math.max(0, Math.floor(sec));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
    const ss = String(s).padStart(2, "0");
    return h > 0 ? (h + ":" + mm + ":" + ss) : (mm + ":" + ss);
}
function load_playlist_last_tracks() {
    try {
        if (utils.IsFile(LAST_TRACKS_FILE)) {
            const obj = JSON.parse(utils.ReadTextFile(LAST_TRACKS_FILE));
            if (obj && typeof obj === "object")
                return obj;
        }
    } catch (e) { }
    return {};
}
function save_playlist_last_tracks(map) {
    try {
        utils.WriteTextFile(LAST_TRACKS_FILE, JSON.stringify(map, null, 2));
    } catch (e) { }
}
let playlistLastTracks = load_playlist_last_tracks();
let lastTimeSaveSec = -1;
let ignoreNextStopSave = false;
function is_podcast_playlist(plName) {
    const raw = playlistLastTracks[plName];
    return Boolean(raw && typeof raw === "object" && raw.podcast === true);
}
function get_saved_entry(plName) {
    const raw = playlistLastTracks[plName];
    if (!raw)
        return null;
    if (typeof raw === "string") {
        return {
            key: raw,
            time: 0,
            duration: 0,
            completed: false
        };
    }
    if (typeof raw === "object") {
        if (raw.podcast === true) {
            const lastKey = raw.lastKey ? String(raw.lastKey) : "";
            const posObj = (lastKey && raw.positions && raw.positions[lastKey]) ? raw.positions[lastKey] : null;
            return {
                key: lastKey,
                time: posObj && typeof posObj.time === "number" ? Math.max(0, posObj.time) : 0,
                duration: posObj && typeof posObj.duration === "number" ? Math.max(0, posObj.duration) : 0,
                completed: Boolean(posObj && posObj.completed)
            };
        }
        if (raw.key) {
            return {
                key: String(raw.key),
                time: typeof raw.time === "number" ? Math.max(0, raw.time) : 0,
                duration: typeof raw.duration === "number" ? Math.max(0, raw.duration) : 0,
                completed: Boolean(raw.completed)
            };
        }
    }
    return null;
}
function get_podcast_item_progress(plName, trackKey) {
    const raw = playlistLastTracks[plName];
    if (!raw || typeof raw !== "object" || raw.podcast !== true || !raw.positions)
        return null;
    const norm = normalize_track_key(trackKey);
    if (raw.positions[norm])
        return raw.positions[norm];
    const keys = Object.keys(raw.positions);
    for (let i = 0; i < keys.length; i++) {
        if (normalize_track_key(keys[i]) === norm) {
            return raw.positions[keys[i]];
        }
    }
    return null;
}
function get_rel_music_key(key) {
    if (!key)
        return "";
    return normalize_track_key(key);
}
function remember_track(plIndex, itemIndex, customTimeSec, customDurationSec, isCompleted) {
    if (plIndex < 0 || itemIndex < 0)
        return;
    const list = plman.GetPlaylistItems(plIndex);
    if (itemIndex >= list.Count)
        return;
    const metadb = list[itemIndex];
    const plName = plman.GetPlaylistName(plIndex);
    const portableKey = normalize_track_key(metadb.Path, metadb.SubSong);
    const trackLen = (typeof customDurationSec === "number" && customDurationSec > 0)
        ? Math.floor(customDurationSec)
        : Math.max(0, Math.floor(metadb.Length));
    let posSec = 0;
    let completed = Boolean(isCompleted);
    if (typeof customTimeSec === "number") {
        posSec = Math.max(0, Math.floor(customTimeSec));
    } else {
        if (is_podcast_playlist(plName)) {
            const prevPod = get_podcast_item_progress(plName, portableKey);
            if (prevPod) {
                posSec = prevPod.time || 0;
                if (isCompleted === undefined)
                    completed = Boolean(prevPod.completed);
            }
        } else {
            const prev = get_saved_entry(plName);
            if (prev && normalize_track_key(prev.key) === portableKey) {
                posSec = prev.time;
            }
        }
    }
    if (completed && trackLen > 0) {
        posSec = trackLen;
    }
    window.SetProperty("LastTrack.Playlist", plName);
    window.SetProperty("LastTrack.Key", portableKey);
    if (plName) {
        if (is_podcast_playlist(plName)) {
            if (!playlistLastTracks[plName] || typeof playlistLastTracks[plName] !== "object") {
                playlistLastTracks[plName] = {
                    podcast: true,
                    lastKey: portableKey,
                    positions: {}
                };
            }
            if (!playlistLastTracks[plName].positions || typeof playlistLastTracks[plName].positions !== "object") {
                playlistLastTracks[plName].positions = {};
            }
            playlistLastTracks[plName].podcast = true;
            playlistLastTracks[plName].lastKey = portableKey;
            const existing = playlistLastTracks[plName].positions[portableKey] || {};
            const finalDur = trackLen > 0 ? trackLen : (existing.duration || 0);
            playlistLastTracks[plName].positions[portableKey] = {
                time: completed && finalDur > 0 ? finalDur : posSec,
                duration: finalDur,
                completed: completed
            };
        } else {
            playlistLastTracks[plName] = {
                key: portableKey,
                time: posSec
            };
        }
        save_playlist_last_tracks(playlistLastTracks);
    }
}
function try_restore_saved_position_for_now_playing() {
    if (!fb.IsPlaying || fb.PlaybackLength <= 0)
        return;
    const playing = plman.GetPlayingItemLocation();
    if (!playing.IsValid)
        return;
    const plIndex = playing.PlaylistIndex;
    const itemIndex = playing.PlaylistItemIndex;
    const list = plman.GetPlaylistItems(plIndex);
    if (itemIndex < 0 || itemIndex >= list.Count)
        return;
    const plName = plman.GetPlaylistName(plIndex);
    const curKey = normalize_track_key(list[itemIndex].Path, list[itemIndex].SubSong);
    if (is_podcast_playlist(plName)) {
        const pod = get_podcast_item_progress(plName, curKey);
        if (!pod)
            return;
        if (pod.completed || (pod.duration > 0 && pod.time >= pod.duration - 8)) {
            remember_track(plIndex, itemIndex, 0, Math.floor(fb.PlaybackLength), false);
            return;
        }
        if (pod.time >= PL_SETTINGS.resumeMinSec) {
            const targetSec = Math.min(pod.time, Math.max(0, fb.PlaybackLength - 5));
            if (targetSec >= PL_SETTINGS.resumeMinSec && fb.PlaybackTime < 3) {
                fb.PlaybackTime = targetSec;
            }
        }
        return;
    }
    const entry = get_saved_entry(plName);
    if (!entry || entry.time < PL_SETTINGS.resumeMinSec)
        return;
    if (normalize_track_key(entry.key) === curKey) {
        const targetSec = Math.min(entry.time, Math.max(0, fb.PlaybackLength - 5));
        if (targetSec >= PL_SETTINGS.resumeMinSec && fb.PlaybackTime < 3) {
            fb.PlaybackTime = targetSec;
        }
    }
}
function find_saved_track_index_in_playlist(p) {
    if (p < 0 || p >= plman.PlaylistCount)
        return -1;
    const plName = plman.GetPlaylistName(p);
    const entry = get_saved_entry(plName);
    if (!entry || !entry.key)
        return -1;
    const normSaved = normalize_track_key(entry.key);
    const list = plman.GetPlaylistItems(p);
    for (let k = 0; k < list.Count; k++) {
        const h = list[k];
        const normCur = normalize_track_key(h.Path, h.SubSong);
        if (normCur === normSaved) {
            return k;
        }
    }
    return -1;
}
function remove_track_from_json(plName, trackKey) {
    if (!plName || !trackKey)
        return;
    const normTarget = normalize_track_key(trackKey);
    const entry = playlistLastTracks[plName];
    if (!entry)
        return;
    if (typeof entry === "object" && entry.podcast === true) {
        if (entry.positions && typeof entry.positions === "object") {
            const keys = Object.keys(entry.positions);
            for (let i = 0; i < keys.length; i++) {
                if (normalize_track_key(keys[i]) === normTarget) {
                    delete entry.positions[keys[i]];
                }
            }
        }
        if (entry.lastKey && normalize_track_key(entry.lastKey) === normTarget) {
            entry.lastKey = "";
        }
    } else if (typeof entry === "object" && entry.key) {
        if (normalize_track_key(entry.key) === normTarget) {
            delete playlistLastTracks[plName];
        }
    } else if (typeof entry === "string") {
        if (normalize_track_key(entry) === normTarget) {
            delete playlistLastTracks[plName];
        }
    }
    save_playlist_last_tracks(playlistLastTracks);
}

function cleanup_stale_podcast_positions(p) {
    if (p < 0 || p >= plman.PlaylistCount)
        return;
    const plName = plman.GetPlaylistName(p);
    if (!is_podcast_playlist(plName))
        return;
    const entry = playlistLastTracks[plName];
    if (!entry || !entry.positions || typeof entry.positions !== "object")
        return;

    const list = plman.GetPlaylistItems(p);
    const activeKeys = {};
    for (let i = 0; i < list.Count; i++) {
        activeKeys[normalize_track_key(list[i].Path, list[i].SubSong)] = true;
    }

    let changed = false;
    const savedKeys = Object.keys(entry.positions);
    for (let j = 0; j < savedKeys.length; j++) {
        const rawKey = savedKeys[j];
        if (!activeKeys[normalize_track_key(rawKey)]) {
            delete entry.positions[rawKey];
            changed = true;
        }
    }

    if (entry.lastKey && !activeKeys[normalize_track_key(entry.lastKey)]) {
        entry.lastKey = "";
        changed = true;
    }

    if (changed) {
        save_playlist_last_tracks(playlistLastTracks);
    }
}

function reset_podcast_progress_for_selection(p) {
    if (p < 0 || p >= plman.PlaylistCount)
        return;
    const plName = plman.GetPlaylistName(p);
    if (!is_podcast_playlist(plName))
        return;
    const list = plman.GetPlaylistItems(p);
    const activePlayIdx = get_active_playing_index(p);
    let changed = false;
    let resetActiveTrack = false;

    for (let i = 0; i < list.Count; i++) {
        if (plman.IsPlaylistItemSelected(p, i)) {
            if (i === activePlayIdx) {
                resetActiveTrack = true;
            }
            const k = normalize_track_key(list[i].Path, list[i].SubSong);
            if (playlistLastTracks[plName] && playlistLastTracks[plName].positions) {
                const keys = Object.keys(playlistLastTracks[plName].positions);
                for (let j = 0; j < keys.length; j++) {
                    if (normalize_track_key(keys[j]) === k) {
                        delete playlistLastTracks[plName].positions[keys[j]];
                        changed = true;
                    }
                }
            }
        }
    }

    if (resetActiveTrack && fb.IsPlaying) {
        lastTimeSaveSec = -1;
        lastKnownPlaybackTime = 0;
        if (fb.PlaybackLength > 0) {
            fb.PlaybackTime = 0;
        }
        changed = true;
    }

    if (changed) {
        save_playlist_last_tracks(playlistLastTracks);
        window.Repaint();
    }
}

function send_file_to_recycle_bin(filePath) {
    if (!filePath || is_http_url(filePath))
        return;
    const cleanPath = normalize_fs_path(filePath);
    if (!cleanPath)
        return;
    try {
        const shell = new ActiveXObject("Shell.Application");
        const recycleBin = shell.NameSpace(10);
        if (recycleBin) {
            recycleBin.MoveHere(cleanPath, 1044);
        }
    } catch (e) { }
}
function has_selected_local_files(p) {
    if (p < 0 || p >= plman.PlaylistCount)
        return false;
    const list = plman.GetPlaylistItems(p);
    for (let i = 0; i < list.Count; i++) {
        if (plman.IsPlaylistItemSelected(p, i)) {
            const path = list[i].Path;
            if (path && !is_http_url(path)) {
                return true;
            }
        }
    }
    return false;
}
function delete_selected_tracks_to_recycle_bin(p) {
    if (p < 0 || p >= plman.PlaylistCount || is_playlist_locked(p))
        return;
    const list = plman.GetPlaylistItems(p);
    const selectedIndices = [];
    const localFiles = [];
    for (let i = 0; i < list.Count; i++) {
        if (plman.IsPlaylistItemSelected(p, i)) {
            selectedIndices.push(i);
            const path = list[i].Path;
            if (path && !is_http_url(path)) {
                localFiles.push({
                    idx: i,
                    path: normalize_fs_path(path),
                    subSong: list[i].SubSong
                });
            }
        }
    }
    if (selectedIndices.length === 0 || localFiles.length === 0)
        return;
    let confirmMsg = "";
    if (localFiles.length === 1) {
        const firstFile = localFiles.slice(0, 1).pop();
        const firstPath = String(firstFile.path || "");
        const shortName = firstPath.slice(firstPath.lastIndexOf(BS) + 1);
        confirmMsg = L("del_confirm_one", shortName);
    } else {
        confirmMsg = L("del_confirm_many", localFiles.length);
    }
    let confirmed = false;
    try {
        const wsh = new ActiveXObject("WScript.Shell");
        const ans = wsh.Popup(confirmMsg, 0, L("del_confirm_title"), 4 + 32 + 256);
        confirmed = (ans === 6);
    } catch (e) {
        return;
    }
    if (!confirmed)
        return;
    const activePlayIdx = get_active_playing_index(p);
    if (fb.IsPlaying && activePlayIdx >= 0 && selectedIndices.indexOf(activePlayIdx) >= 0) {
        fb.Stop();
    }
    const plName = plman.GetPlaylistName(p);
    for (let i = 0; i < localFiles.length; i++) {
        const f = localFiles.slice(i, i + 1).pop();
        const key = normalize_track_key(f.path, f.subSong);
        remove_track_from_json(plName, key);
    }
    plman.UndoBackup(p);
    plman.ClearPlaylistSelection(p);
    plman.SetPlaylistSelection(p, selectedIndices, true);
    plman.RemovePlaylistSelection(p, false);
    refresh();
    window.SetTimeout(() => {
        for (let i = 0; i < localFiles.length; i++) {
            const f = localFiles.slice(i, i + 1).pop();
            send_file_to_recycle_bin(f.path);
        }
        window.SetTimeout(() => {
            const stillExists = [];
            for (let j = 0; j < localFiles.length; j++) {
                const f = localFiles[j];
                if (f.path && utils.IsFile(f.path)) {
                    stillExists.push(f.path);
                }
            }
            if (stillExists.length > 0) {
                try {
                    const wshPerm = new ActiveXObject("WScript.Shell");
                    const shortNames = [];
                    for (let k = 0; k < Math.min(5, stillExists.length); k++) {
                        const sp = stillExists[k];
                        shortNames.push(sp.slice(sp.lastIndexOf(BS) + 1));
                    }
                    const moreTxt = stillExists.length > 5 ? L("del_perm_more", stillExists.length - 5) : "";
                    const permAns = wshPerm.Popup(
                        L("del_perm_prompt", shortNames.join("\n") + moreTxt),
                        0,
                        L("del_perm_title"),
                        4 + 48 + 256);
                    if (permAns === 6) {
                        const fso = new ActiveXObject("Scripting.FileSystemObject");
                        const failedFiles = [];
                        for (let k = 0; k < stillExists.length; k++) {
                            const targetPath = stillExists[k];
                            try {
                                if (fso.FileExists(targetPath)) {
                                    fso.DeleteFile(targetPath, true);
                                }
                            } catch (delErr) {
                                failedFiles.push(targetPath.slice(targetPath.lastIndexOf(BS) + 1));
                            }
                        }
                        if (failedFiles.length > 0) {
                            wshPerm.Popup(
                                L("del_err_msg", failedFiles.slice(0, 5).join("\n")),
                                0,
                                L("del_err_title"),
                                0 + 16);
                        }
                    }
                } catch (e) { }
            }
        }, 1400);
    }, 200);
}

function resolve_portable_path(oldPath) {
    if (!oldPath || is_http_url(oldPath))
        return null;
    if (utils.IsFile(oldPath))
        return null;
    const low = oldPath.toLowerCase();
    const marker = BS + "data" + BS + "music" + BS;
    const idx = low.lastIndexOf(marker);
    if (idx >= 0) {
        const relPart = oldPath.slice(idx + marker.length);
        const candidate = ROOT_DIR + "Data" + BS + "Music" + BS + relPart;
        if (utils.IsFile(candidate)) {
            return candidate;
        }
    }
    return null;
}

function repair_all_playlists_paths() {
    let totalFixed = 0;
    const plCount = plman.PlaylistCount;
    for (let p = 0; p < plCount; p++) {
        if (is_playlist_locked(p))
            continue;
        const items = plman.GetPlaylistItems(p);
        if (items.Count === 0)
            continue;
        let needsFix = false;
        const newLocations = [];
        for (let i = 0; i < items.Count; i++) {
            const h = items[i];
            const fixedPath = resolve_portable_path(h.Path);
            if (fixedPath) {
                needsFix = true;
                totalFixed++;
                newLocations.push(fixedPath);
            } else {
                newLocations.push(h.Path);
            }
        }
        if (needsFix) {
            plman.ClearPlaylist(p);
            plman.AddLocations(p, newLocations, false);
        }
    }
    return totalFixed;
}
function dispose_bg_cache() {
    if (bgCache) {
        try {
            bgCache.Dispose();
        } catch (e) { }
        bgCache = null;
    }
    bgW = 0;
    bgH = 0;
}
function playlist() {
    return plman.ActivePlaylist;
}
function max_scroll() {
    return Math.max(0, rows.length * get_row_h() - window.Height);
}
function select_row(r) {
    const p = playlist();
    if (p < 0 || r < 0 || r >= rows.length)
        return;
    const isShift = utils.IsKeyPressed(VK_SHIFT);
    const isCtrl = utils.IsKeyPressed(VK_CONTROL);
    if (isShift && anchor >= 0) {
        const a = Math.min(anchor, r),
            b = Math.max(anchor, r),
            rng = [];
        for (let i = a; i <= b; ++i)
            rng.push(i);
        plman.ClearPlaylistSelection(p);
        plman.SetPlaylistSelection(p, rng, true);
    } else if (isCtrl) {
        plman.SetPlaylistSelectionSingle(p, r, !plman.IsPlaylistItemSelected(p, r));
        anchor = r;
    } else {
        if (!plman.IsPlaylistItemSelected(p, r)) {
            plman.ClearPlaylistSelection(p);
            plman.SetPlaylistSelectionSingle(p, r, true);
        }
        anchor = r;
    }
    plman.SetPlaylistFocusItem(p, r);
    window.Repaint();
}
function clamp_scroll() {
    const m = max_scroll();
    scrollY = Math.max(0, Math.min(scrollY, m));
    targetScrollY = Math.max(0, Math.min(targetScrollY, m));
}
function row_at(y) {
    const r = Math.floor((y + scrollY) / get_row_h());
    return r >= 0 && r < rows.length ? r : -1;
}

let lastSbWakeTime = 0;
let lastHoverRepaintTime = 0;
let hoverRepaintTimer = null;

function wake_scrollbar() {
    if (!PL_SETTINGS.sbAutoHide)
        return;
    sbTargetOpacity = 1.0;
    if (!sbFadeTimer) {
        sbFadeTimer = window.SetInterval(() => {
            const diff = sbTargetOpacity - sbOpacity;
            if (Math.abs(diff) <= PL_SETTINGS.sbFadeSpeed) {
                sbOpacity = sbTargetOpacity;
                window.ClearInterval(sbFadeTimer);
                sbFadeTimer = null;
            } else {
                sbOpacity += diff > 0 ? PL_SETTINGS.sbFadeSpeed : -PL_SETTINGS.sbFadeSpeed;
            }
            window.Repaint();
        }, 16);
    }
    if (sbHideTimeout)
        window.ClearTimeout(sbHideTimeout);
    if (!sbDrag && !sbHover) {
        sbHideTimeout = window.SetTimeout(() => {
            sbTargetOpacity = 0.0;
            if (!sbFadeTimer) {
                sbFadeTimer = window.SetInterval(() => {
                    const diff = sbTargetOpacity - sbOpacity;
                    if (Math.abs(diff) <= PL_SETTINGS.sbFadeSpeed) {
                        sbOpacity = sbTargetOpacity;
                        window.ClearInterval(sbFadeTimer);
                        sbFadeTimer = null;
                    } else {
                        sbOpacity += diff > 0 ? PL_SETTINGS.sbFadeSpeed : -PL_SETTINGS.sbFadeSpeed;
                    }
                    window.Repaint();
                }, 16);
            }
        }, PL_SETTINGS.sbHideDelayMs);
    }
}
function update_row_tooltip(r) {
    if (tooltipTimer) {
        window.ClearTimeout(tooltipTimer);
        tooltipTimer = null;
    }
    if (tooltipRow !== r) {
        tooltipRow = -1;
    }
    if (r >= 0 && PL_SETTINGS.showTruncatedTooltip) {
        tooltipTimer = window.SetTimeout(() => {
            tooltipTimer = null;
            if (hoverRow === r) {
                tooltipRow = r;
                window.Repaint();
            }
        }, 450);
    }
}
function start_smooth_scroll() {
    wake_scrollbar();
    if (scrollTimer)
        return;
    lastScrollAnimTime = Date.now();
    scrollTimer = window.SetInterval(() => {
        const now = Date.now();
        const dtScale = Math.max(0.25, Math.min(4.0, (now - lastScrollAnimTime) / 16.0));
        lastScrollAnimTime = now;
        const diff = targetScrollY - scrollY;
        if (Math.abs(diff) < 0.5) {
            scrollY = targetScrollY;
            window.ClearInterval(scrollTimer);
            scrollTimer = null;
        } else {
            const factor = 1.0 - Math.pow(1.0 - PL_SETTINGS.scrollSmooth, dtScale);
            scrollY += diff * factor;
        }
        window.Repaint();
    }, 16);
}
function scroll_to_row(r) {
    const curRowH = get_row_h();
    const top = r * curRowH,
        bottom = top + curRowH;
    if (top < targetScrollY)
        targetScrollY = top;
    else if (bottom > targetScrollY + window.Height)
        targetScrollY = bottom - window.Height;
    clamp_scroll();
    start_smooth_scroll();
}
function scroll_row_to_center(r, smooth) {
    if (r < 0 || r >= rows.length)
        return;
    const curRowH = get_row_h();
    const centerY = r * curRowH + curRowH / 2 - window.Height / 2;
    targetScrollY = Math.max(0, Math.min(centerY, max_scroll()));
    if (smooth) {
        start_smooth_scroll();
    } else {
        scrollY = targetScrollY;
        wake_scrollbar();
        window.Repaint();
    }
}
function set_scroll_from_sb(y) {
    const sb = get_scrollbar_rect();
    if (!sb || sb.maxThumbY <= 0)
        return;
    const ratio = Math.max(0, Math.min(1, (y - sb.y - sbGrabOffset) / sb.maxThumbY));
    scrollY = targetScrollY = ratio * max_scroll();
    wake_scrollbar();
    window.Repaint();
}
function stop_drag_autoscroll() {
    if (dragScrollTimer) {
        window.ClearInterval(dragScrollTimer);
        dragScrollTimer = null;
    }
    dragScrollDir = 0;
}
function update_drag_autoscroll(x, y) {
    lastDragX = x;
    lastDragY = y;
    const h = window.Height;
    const zone = PL_SETTINGS.dragScrollZone;
    let dir = 0;
    if (y < zone && scrollY > 0) {
        dir = -1;
    } else if (y > h - zone && scrollY < max_scroll()) {
        dir = 1;
    }
    dragScrollDir = dir;
    if (dir !== 0 && !dragScrollTimer) {
        dragScrollTimer = window.SetInterval(() => {
            if (dragScrollDir === 0) {
                stop_drag_autoscroll();
                return;
            }
            const hCur = window.Height;
            const zCur = PL_SETTINGS.dragScrollZone;
            let factor = 1;
            if (dragScrollDir < 0) {
                factor = Math.max(0.2, Math.min(1.5, (zCur - lastDragY) / zCur));
            } else {
                factor = Math.max(0.2, Math.min(1.5, (lastDragY - (hCur - zCur)) / zCur));
            }
            const step = PL_SETTINGS.dragScrollSpeed * factor;
            scrollY = targetScrollY = Math.max(0, Math.min(max_scroll(), scrollY + dragScrollDir * step));
            dropRow = Math.max(0, Math.min(rows.length, Math.round((lastDragY + scrollY) / get_row_h())));
            wake_scrollbar();
            window.Repaint();
        }, 16);
    } else if (dir === 0 && dragScrollTimer) {
        stop_drag_autoscroll();
    }
}
function update_current_track_position(forceSave, isCompleted) {
    if (!fb.IsPlaying)
        return;
    const len = fb.PlaybackLength;
    if (len <= 0)
        return;
    const playing = plman.GetPlayingItemLocation();
    if (!playing.IsValid)
        return;
    const curSec = Math.floor(fb.PlaybackTime);
    const totalSec = Math.floor(len);
    if (!forceSave && curSec === lastTimeSaveSec)
        return;
    if (!forceSave && curSec % 2 !== 0)
        return;
    lastTimeSaveSec = curSec;
    const plIndex = playing.PlaylistIndex;
    const itemIndex = playing.PlaylistItemIndex;
    const plName = plman.GetPlaylistName(plIndex);
    const isPod = is_podcast_playlist(plName);
    const completedFlag = Boolean(isCompleted || (isPod && totalSec > 15 && curSec >= totalSec - 8));
    if (completedFlag) {
        remember_track(plIndex, itemIndex, totalSec, totalSec, true);
    } else if (curSec >= PL_SETTINGS.resumeMinSec) {
        remember_track(plIndex, itemIndex, curSec, totalSec, false);
    }
}
function get_bg_image(w, h) {
    if (bgCache && bgW === w && bgH === h)
        return bgCache;
    if (w <= 0 || h <= 0)
        return null;
    dispose_bg_cache();
    const img = gdi.CreateImage(w, h);
    const g = img.GetGraphics();
    g.FillSolidRect(0, 0, w, h, PL_SETTINGS.gradientCenterCol);
    const edgeSolid = uiTheme.bg >>> 0;
    const edgeClear = (uiTheme.bg & 0x00FFFFFF) >>> 0;
    const gw = Math.max(1, Math.round(w * PL_SETTINGS.gradientEdgeDepth));
    const gh = Math.max(1, Math.round(h * PL_SETTINGS.gradientEdgeDepth));
    g.FillGradRect(0, 0, gw, h, 0, edgeSolid, edgeClear);
    g.FillGradRect(w - gw, 0, gw, h, 0, edgeClear, edgeSolid);
    g.FillGradRect(0, 0, w, gh, 90, edgeSolid, edgeClear);
    g.FillGradRect(0, h - gh, w, gh, 90, edgeClear, edgeSolid);
    img.ReleaseGraphics(g);
    bgCache = img;
    bgW = w;
    bgH = h;
    return bgCache;
}
function get_center_bounds() {
    const w = window.Width;
    const sidePad = 4;
    const maxW = Math.max(0, w - sidePad * 2);
    const cw = Math.min(maxW, PL_SETTINGS.maxLocalWidth);
    const sx = Math.floor((w - cw) / 2);
    return {
        sx: sx,
        cw: cw
    };
}
function get_scrollbar_rect() {
    const totalH = rows.length * get_row_h();
    const viewH = window.Height;
    if (totalH <= viewH)
        return null;
    const trackTop = 4;
    const trackH = Math.max(20, viewH - trackTop * 2);
    const { sx, cw } = get_center_bounds();
    const x = Math.min(window.Width - SB_W - 2, sx + cw + 4);
    const thumbH = Math.max(28, Math.round(trackH * (viewH / totalH)));
    const maxThumbY = trackH - thumbH;
    const thumbY = trackTop + Math.round((scrollY / max_scroll()) * maxThumbY);
    return {
        x: x,
        y: trackTop,
        w: SB_W,
        h: trackH,
        thumbY: thumbY,
        thumbH: thumbH,
        maxThumbY: maxThumbY
    };
}
function makeThumb(img) {
    if (!img)
        return null;
    const coverSize = get_row_h() - PL_SETTINGS.coverPad * 2;
    const s = Math.min(coverSize / img.Width, coverSize / img.Height);
    const iw = Math.max(1, Math.round(img.Width * s));
    const ih = Math.max(1, Math.round(img.Height * s));
    const resized = img.Resize(iw, ih);
    try {
        img.Dispose();
    } catch (e) { }
    return resized;
}
function getRadioThumb(rawTitle) {
    if (!rawTitle)
        return null;
    const clean = rawTitle.split(BS).join('_').split('/').join('_').replace(/[:*?"<>|]/g, '_').trim();
    if (!clean)
        return null;
    const key = 'radio:' + clean.toLowerCase();
    if (imgCache[key])
        return imgCache[key];
    const now = Date.now();
    if (pendingCovers[key] && now - pendingCovers[key] < 2000)
        return null;
    pendingCovers[key] = now;
    for (let i = 0; i < IMG_EXTS.length; i++) {
        const p = RADIO_DIR + clean + '.' + IMG_EXTS[i];
        if (utils.IsFile(p)) {
            const raw = gdi.Image(p);
            if (raw) {
                const thumb = makeThumb(raw);
                imgCache[key] = thumb;
                delete pendingCovers[key];
                return thumb;
            }
        }
    }
    return null;
}
function fetchTrackArt(trackHandle) {
    const uid = 'art:' + trackHandle.Path.toLowerCase() + ':' + trackHandle.SubSong;
    if (uid in imgCache)
        return imgCache[uid];
    if (!pendingCovers[uid]) {
        pendingCovers[uid] = true;
        utils.GetAlbumArtAsync(window.ID, trackHandle, 0);
    }
    return null;
}
function on_get_album_art_done(trackHandle, artId, rawImg) {
    if (!trackHandle)
        return;
    const uid = 'art:' + trackHandle.Path.toLowerCase() + ':' + trackHandle.SubSong;
    delete pendingCovers[uid];
    if (imgCache[uid]) {
        try {
            imgCache[uid].Dispose();
        } catch (e) { }
    }
    imgCache[uid] = makeThumb(rawImg);
    window.Repaint();
}

function refresh() {
    const p = playlist();
    const items = p >= 0 ? plman.GetPlaylistItems(p) : fb.CreateHandleList();
    const leftLocal = tfLeftLocal.EvalWithMetadbs(items);
    const leftRadio = tfLeftRadio.EvalWithMetadbs(items);
    const right = tfRight.EvalWithMetadbs(items);
    rows = [];
    let namesUpdated = false;

    for (let idx = 0; idx < items.Count; idx++) {
        const track = items[idx];
        const link = track.Path;
        const streamMode = is_http_url(link);
        const rawRadioName = String(leftRadio[idx] || "").trim();

        if (streamMode && rawRadioName && !is_raw_url(rawRadioName, link)) {
            if (stationNameCache[link] !== rawRadioName) {
                stationNameCache[link] = rawRadioName;
                namesUpdated = true;
            }
        }

        const labelLeft = streamMode ? (stationNameCache[link] || rawRadioName || link) : leftLocal[idx];
        rows.push({
            left: labelLeft,
            right: streamMode ? '' : right[idx],
            handle: track,
            key: normalize_track_key(track.Path, track.SubSong),
            durationSec: Math.max(0, Math.floor(track.Length)),
            isRadio: streamMode
        });
    }

    if (namesUpdated) {
        save_station_names_cache();
    }

    clamp_scroll();
    window.Repaint();
}

function on_paint(gr) {
    const w = window.Width,
        h = window.Height,
        p = playlist();
    const bg = get_bg_image(w, h);
    if (bg) {
        gr.DrawImage(bg, 0, 0, w, h, 0, 0, w, h);
    } else {
        gr.FillSolidRect(0, 0, w, h, uiTheme.bg);
    }
    draw_matte_overlay(gr, w, h, uiTheme);
    const baseTextCol = uiTheme.text;
    const hoverBgCol = get_hover_color(uiTheme.accent, PL_SETTINGS.hoverBrightness);
    if (p < 0 || !rows.length) {
        gr.GdiDrawText(p < 0 ? L("pl_no_playlist") : L("pl_empty"), font, baseTextCol, 0, 0, w, h, 0x1 | 0x4 | 0x20);
        if (presetModalOpen) {
            draw_preset_modal(gr, w, h);
        } else if (chapModalOpen) {
            draw_chap_modal(gr, w, h);
        } else if (fontModalOpen) {
            draw_font_modal(gr, w, h);
        } else if (effectModalOpen) {
            draw_effect_modal(gr, w, h);
        }
        return;
    }
    const plName = plman.GetPlaylistName(p);
    const isPodPl = is_podcast_playlist(plName);
    const barH = Math.max(2, PL_SETTINGS.podcastBarHeight || 3);
    const curRowH = get_row_h();
    const coverPad = PL_SETTINGS.coverPad;
    const coverSize = curRowH - coverPad * 2;
    const { sx, cw } = get_center_bounds();
    const sb = get_scrollbar_rect();
    const contentRightX = sb ? Math.min(sx + cw - 8, sb.x - 6) : (sx + cw - 8);
    const activePlayIdx = get_active_playing_index(p);
    const focus = plman.GetPlaylistFocusItemIndex(p);
    const playColX = sx + 6;
    const playColW = 16;
    const coverX = playColX + playColW + 4;
    const textLeft = coverX + coverSize + 10;
    const firstRow = Math.max(0, Math.floor(scrollY / curRowH));
    const fixedBarW = Math.max(20, contentRightX - textLeft - 70);
    const dimK = Math.max(0.1, Math.min(1.0, PL_SETTINGS.podcastDimText !== undefined ? PL_SETTINGS.podcastDimText : 0.45));
    const bgR = (uiTheme.bg >> 16) & 0xFF,
        bgG = (uiTheme.bg >> 8) & 0xFF,
        bgB = uiTheme.bg & 0xFF;
    const txR = (baseTextCol >> 16) & 0xFF,
        txG = (baseTextCol >> 8) & 0xFF,
        txB = baseTextCol & 0xFF;
    const dimTextCol = (0xFF000000 | (Math.round(bgR + (txR - bgR) * dimK) << 16) | (Math.round(bgG + (txG - bgG) * dimK) << 8) | Math.round(bgB + (txB - bgB) * dimK)) >>> 0;
    const anyModalOpen = presetModalOpen || chapModalOpen || fontModalOpen || effectModalOpen;
    for (let i = firstRow; i < rows.length; ++i) {
        const y = Math.round(i * curRowH - scrollY);
        if (y >= h)
            break;
        const row = rows[i];
        const selected = plman.IsPlaylistItemSelected(p, i);
        const isPlaying = (i === activePlayIdx);
        const isHover = (i === hoverRow && dropRow < 0 && !sbDrag && !anyModalOpen);
        if (isPlaying) {
            gr.FillSolidRect(sx, y, cw, curRowH, uiTheme.accent);
        } else if ((selected || isHover) && PL_SETTINGS.hoverBrightness > 0) {
            gr.FillSolidRect(sx, y, cw, curRowH, hoverBgCol);
        }
        if (i === focus) {
            gr.DrawRect(sx, y, cw - 1, curRowH - 1, 1, isPlaying ? 0xFF000000 : 0x99FFFFFF);
        }
        if (isPlaying) {
            draw_playing_indicator(gr, playColX, y, playColW, curRowH, uiTheme.selText, fb.IsPaused);
        }
        const displayTitle = row.isRadio ? (stationNameCache[row.handle.Path] || row.left) : row.left;
        const thumb = row.isRadio ? getRadioThumb(displayTitle) : fetchTrackArt(row.handle);
        if (thumb) {
            const ix = coverX + Math.round((coverSize - thumb.Width) / 2);
            const iy = y + coverPad + Math.round((coverSize - thumb.Height) / 2);
            gr.DrawImage(thumb, ix, iy, thumb.Width, thumb.Height, 0, 0, thumb.Width, thumb.Height);
        }
        let podRatio = 0;
        let podCompleted = false;
        let podTime = 0;
        let podTotal = row.durationSec;
        if (isPodPl && !row.isRadio) {
            const prog = get_podcast_item_progress(plName, row.key);
            if (isPlaying && fb.PlaybackLength > 0) {
                podTotal = Math.floor(fb.PlaybackLength);
                podTime = Math.floor(fb.PlaybackTime);
                podCompleted = Boolean((prog && prog.completed) || (podTotal > 15 && podTime >= podTotal - 8));
                podRatio = podCompleted ? 1.0 : Math.max(0, Math.min(1, podTime / podTotal));
            } else if (prog) {
                podTime = prog.time || 0;
                if (prog.duration > 0)
                    podTotal = prog.duration;
                podCompleted = Boolean(prog.completed || (podTotal > 15 && podTime >= podTotal - 8));
                if (podCompleted) {
                    podRatio = 1.0;
                } else if (podTime > 0 && podTotal > 0) {
                    podRatio = Math.max(0, Math.min(1, podTime / podTotal));
                }
            }
        }
        const f = isPlaying ? bold : font;
        const textCol = isPlaying ? uiTheme.selText : (podCompleted ? dimTextCol : baseTextCol);
        const timeCol = isPlaying ? uiTheme.selText : (podCompleted ? dimTextCol : baseTextCol);
        let rightLabel = row.right;
        let rightAreaW = 62;
        if (isPodPl && !row.isRadio && isHover) {
            if (podCompleted) {
                rightLabel = L("pl_pod_completed");
                rightAreaW = Math.ceil(gr.CalcTextWidth(rightLabel, f)) + 10;
            } else if (podTotal > 0) {
                const remSec = Math.max(0, podTotal - podTime);
                rightLabel = "-" + format_duration_sec(remSec);
                rightAreaW = 72;
            }
        }
        const titleMaxW = rightLabel
            ? Math.max(20, contentRightX - textLeft - rightAreaW - 8)
            : Math.max(20, contentRightX - textLeft);
        if (isPodPl && !row.isRadio && podRatio > 0) {
            const by = y + curRowH - barH - 2;
            const trackBg = isPlaying
                ? (((0x44 << 24) | (uiTheme.selText & 0x00FFFFFF)) >>> 0)
                : (uiTheme.sliderBg || 0xFF373A40);
            const fillCol = isPlaying
                ? uiTheme.selText
                : (uiTheme.sliderFill || uiTheme.accent);
            gr.FillSolidRect(textLeft, by, fixedBarW, barH, trackBg);
            const fillW = Math.round(fixedBarW * podRatio);
            if (fillW > 0) {
                gr.FillSolidRect(textLeft, by, fillW, barH, fillCol);
            }
        }
        if (rightLabel) {
            gr.GdiDrawText(rightLabel, f, timeCol, contentRightX - rightAreaW, y, rightAreaW, curRowH, 0x2 | 0x4 | 0x20);
            gr.GdiDrawText(displayTitle, f, textCol, textLeft, y, titleMaxW, curRowH, 0x4 | 0x20 | 0x8000);
        } else {
            gr.GdiDrawText(displayTitle, f, textCol, textLeft, y, titleMaxW, curRowH, 0x4 | 0x20 | 0x8000);
        }
    }
    if (dropRow >= 0) {
        const dropY = Math.round(dropRow * curRowH - scrollY) - 1;
        gr.FillSolidRect(sx, dropY, cw, 2, 0xFFFFFFFF);
    }
    if (sb && sbOpacity > 0.01) {
        const rawBg = (uiTheme.sliderBg !== undefined) ? uiTheme.sliderBg : 0xFF373A40;
        const baseBgAlpha = (rawBg >>> 24) || 0xFF;
        const bgAlpha = Math.round(baseBgAlpha * sbOpacity);
        const trackBg = ((bgAlpha << 24) | (rawBg & 0x00FFFFFF)) >>> 0;
        gr.FillRoundRect(sb.x, sb.y, sb.w, sb.h, 3, 3, trackBg);
        const rawAccent = (uiTheme.accent || 0xFFFF8C00) >>> 0;
        const baseThumbAlpha = (sbDrag || sbHover) ? 0xFF : 0xDD;
        const thumbAlpha = Math.round(baseThumbAlpha * sbOpacity);
        const thumbCol = ((thumbAlpha << 24) | (rawAccent & 0x00FFFFFF)) >>> 0;
        const pad = 1;
        gr.FillRoundRect(sb.x + pad, sb.thumbY + pad, Math.max(2, sb.w - pad * 2), Math.max(10, sb.thumbH - pad * 2), 2, 2, thumbCol);
    }
    if (PL_SETTINGS.showTruncatedTooltip && !anyModalOpen && dropRow < 0 && !sbDrag &&
        tooltipRow >= 0 && tooltipRow === hoverRow && tooltipRow < rows.length) {
        const tRow = rows[tooltipRow];
        const tTitle = tRow.isRadio ? (stationNameCache[tRow.handle.Path] || tRow.left) : tRow.left;
        const tPlaying = (tooltipRow === activePlayIdx);
        const tFont = tPlaying ? bold : font;
        let tRightW = tRow.right ? 62 : 0;
        if (isPodPl && !tRow.isRadio) {
            const tProg = get_podcast_item_progress(plName, tRow.key);
            const tComp = tProg && (tProg.completed || (tRow.durationSec > 15 && (tProg.time || 0) >= tRow.durationSec - 8));
            tRightW = tComp ? (Math.ceil(gr.CalcTextWidth(L("pl_pod_completed"), tFont)) + 10) : 72;
        }
        const availW = tRightW > 0
            ? Math.max(20, contentRightX - textLeft - tRightW - 8)
            : Math.max(20, contentRightX - textLeft);
        if (gr.CalcTextWidth(tTitle, tFont) > availW) {
            const rowY = Math.round(tooltipRow * curRowH - scrollY);
            const maxTipW = Math.max(80, w - 16);
            const tipW = Math.min(maxTipW, Math.ceil(gr.CalcTextWidth(tTitle, fontRowTooltip)) + 18);
            const tipH = 22;
            const tipX = Math.max(8, Math.min(w - tipW - 8, textLeft));
            const tipY = (rowY - tipH - 2 >= 4) ? (rowY - tipH - 2) : (rowY + curRowH + 2);
            draw_row_tooltip_bg(gr, tipX, tipY, tipW, tipH, uiTheme.accent);
            gr.GdiDrawText(tTitle, fontRowTooltip, uiTheme.selText, tipX + 8, tipY, tipW - 16, tipH, DT_LEFT | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
        }
    }
    if (presetModalOpen) {
        draw_preset_modal(gr, w, h);
    } else if (chapModalOpen) {
        draw_chap_modal(gr, w, h);
    } else if (fontModalOpen) {
        draw_font_modal(gr, w, h);
    } else if (effectModalOpen) {
        draw_effect_modal(gr, w, h);
    }
}
function on_mouse_lbtn_down(x, y) {
    if (presetModalOpen) {
        const m = get_preset_modal_layout(window.Width, window.Height);
        if (x < m.x || x > m.x + m.w || y < m.y || y > m.y + m.h) {
            if (PL_SETTINGS.presetCloseOnOutsideClick) {
                presetModalOpen = false;
                window.NotifyOthers("modal_closed", "");
                window.Repaint();
            }
            return;
        }
        if (x >= m.closeRect.x && x <= m.closeRect.x + m.closeRect.w &&
            y >= m.closeRect.y && y <= m.closeRect.y + m.closeRect.h) {
            presetModalOpen = false;
            window.NotifyOthers("modal_closed", "");
            window.Repaint();
            return;
        }
        if (x >= m.saveRect.x && x <= m.saveRect.x + m.saveRect.w &&
            y >= m.saveRect.y && y <= m.saveRect.y + m.saveRect.h) {
            save_current_as_preset();
            return;
        }
        if (x >= m.overwriteRect.x && x <= m.overwriteRect.x + m.overwriteRect.w &&
            y >= m.overwriteRect.y && y <= m.overwriteRect.y + m.overwriteRect.h) {
            overwrite_selected_preset();
            return;
        }
        if (m.hasSb && x >= m.sbRect.x - 4 && x <= m.sbRect.x + m.sbRect.w + 4 &&
            y >= m.sbRect.y && y <= m.sbRect.y + m.sbRect.h) {
            presetSbDrag = true;
            if (y >= m.sbRect.thumbY && y <= m.sbRect.thumbY + m.sbRect.thumbH) {
                presetSbGrabOffset = y - m.sbRect.thumbY;
            } else {
                presetSbGrabOffset = Math.round(m.sbRect.thumbH / 2);
                set_preset_scroll_from_y(y, m);
            }
            window.Repaint();
            return;
        }
        if (y >= m.listY && y < m.listY + m.visibleRows * m.rowH && x >= m.x + 10 && x < m.contentRight) {
            const row = Math.floor((y - m.listY) / m.rowH);
            const idx = presetScroll + row;
            if (idx >= 0 && idx < uiPresets.length) {
                if (uiPresets.length > 1 && x >= m.contentRight - 26) {
                    uiPresets.splice(idx, 1);
                    if (presetSelectedIdx === idx)
                        presetSelectedIdx = -1;
                    else if (presetSelectedIdx > idx)
                        presetSelectedIdx--;
                    if (lastAppliedPresetIdx === idx)
                        lastAppliedPresetIdx = -1;
                    else if (lastAppliedPresetIdx > idx)
                        lastAppliedPresetIdx--;
                    save_presets(uiPresets);
                    presetHoverIdx = -1;
                    presetDeleteHoverIdx = -1;
                    window.Repaint();
                } else {
                    presetSelectedIdx = idx;
                    apply_preset_by_index(idx);
                }
            }
        }
        return;
    }
    if (chapModalOpen) {
        const m = get_chap_modal_layout(window.Width, window.Height);
        if (x < m.x || x > m.x + m.w || y < m.y || y > m.y + m.h) {
            if (PL_SETTINGS.chapCloseOnOutsideClick) {
                chapModalOpen = false;
                window.NotifyOthers("modal_closed", "");
                window.Repaint();
            }
            return;
        }
        if (x >= m.closeRect.x && x <= m.closeRect.x + m.closeRect.w &&
            y >= m.closeRect.y && y <= m.closeRect.y + m.closeRect.h) {
            chapModalOpen = false;
            window.NotifyOthers("modal_closed", "");
            window.Repaint();
            return;
        }
        if (m.hasSb && x >= m.sbRect.x - 4 && x <= m.sbRect.x + m.sbRect.w + 4 &&
            y >= m.sbRect.y && y <= m.sbRect.y + m.sbRect.h) {
            chapSbDrag = true;
            if (y >= m.sbRect.thumbY && y <= m.sbRect.thumbY + m.sbRect.thumbH) {
                chapSbGrabOffset = y - m.sbRect.thumbY;
            } else {
                chapSbGrabOffset = Math.round(m.sbRect.thumbH / 2);
                set_chap_scroll_from_y(y, m);
            }
            window.Repaint();
            return;
        }
        if (y >= m.listY && y < m.listY + m.visibleRows * m.rowH && x >= m.x + 10 && x < m.contentRight) {
            const row = Math.floor((y - m.listY) / m.rowH);
            const idx = chapScroll + row;
            if (idx >= 0 && idx < chapList.length) {
                chapHoverIdx = idx;
                activate_chapter_by_index(idx);
            }
        }
        return;
    }
    if (fontModalOpen) {
        const m = get_font_modal_layout(window.Width, window.Height);
        if (x < m.x || x > m.x + m.w || y < m.y || y > m.y + m.h) {
            fontModalOpen = false;
            window.NotifyOthers("modal_closed", "");
            window.Repaint();
            return;
        }
        if (x >= m.closeRect.x && x <= m.closeRect.x + m.closeRect.w &&
            y >= m.closeRect.y && y <= m.closeRect.y + m.closeRect.h) {
            fontModalOpen = false;
            window.NotifyOthers("modal_closed", "");
            window.Repaint();
            return;
        }
        if (x >= m.applyRect.x && x <= m.applyRect.x + m.applyRect.w &&
            y >= m.applyRect.y && y <= m.applyRect.y + m.applyRect.h) {
            apply_selected_font_settings();
            return;
        }
        if (y >= m.topArrowY && y < m.botArrowY + m.arrowH) {
            if (x >= m.famX && x <= m.famX + m.famW) {
                if (y < m.listY && fontListScroll > 0) {
                    fontListScroll--;
                    window.Repaint();
                } else if (y >= m.botArrowY && fontListScroll < m.maxFamScroll) {
                    fontListScroll++;
                    window.Repaint();
                } else if (y >= m.listY && y < m.botArrowY) {
                    const row = Math.floor((y - m.listY) / m.rowH);
                    const idx = fontListScroll + row;
                    if (idx >= 0 && idx < PL_SETTINGS.fontList.length) {
                        fontSelectedFamily = PL_SETTINGS.fontList[idx];
                        window.Repaint();
                    }
                }
                return;
            }
            if (x >= m.sizeX && x <= m.sizeX + m.sizeW) {
                const szRowH = Math.floor(m.totalListH / PL_SETTINGS.fontSizes.length);
                const sIdx = Math.floor((y - m.topArrowY) / szRowH);
                if (sIdx >= 0 && sIdx < PL_SETTINGS.fontSizes.length) {
                    fontSelectedSize = PL_SETTINGS.fontSizes[sIdx];
                    window.Repaint();
                }
                return;
            }
        }
        return;
    }
    if (effectModalOpen) {
        const m = get_effect_modal_layout(window.Width, window.Height);
        if (x < m.x || x > m.x + m.w || y < m.y || y > m.y + m.h) {
            close_effect_modal();
            return;
        }
        if (x >= m.closeRect.x && x <= m.closeRect.x + m.closeRect.w &&
            y >= m.closeRect.y && y <= m.closeRect.y + m.closeRect.h) {
            close_effect_modal();
            return;
        }
        if (x >= m.applyRect.x && x <= m.applyRect.x + m.applyRect.w &&
            y >= m.applyRect.y && y <= m.applyRect.y + m.applyRect.h) {
            apply_selected_effect_settings();
            return;
        }
        if (y >= m.topArrowY && y < m.botArrowY + m.arrowH && x >= m.listX && x <= m.listX + m.listW) {
            if (y < m.listY && effectListScroll > 0) {
                effectListScroll--;
                window.Repaint();
            } else if (y >= m.botArrowY && effectListScroll < m.maxScroll) {
                effectListScroll++;
                window.Repaint();
            } else if (y >= m.listY && y < m.botArrowY) {
                const row = Math.floor((y - m.listY) / m.rowH);
                const idx = effectListScroll + row;
                if (idx >= 0 && idx < effectItemsList.length) {
                    effectSelectedId = effectItemsList[idx].id;
                    effectPreviewSeed = Math.floor(Math.random() * 1000000);
                    update_effect_preview_timer();
                    const previewTheme = Object.assign({}, uiTheme, {
                        effect: effectSelectedId,
                        effectSeed: effectPreviewSeed
                    });
                    window.NotifyOthers("preload_effect", JSON.stringify(previewTheme));
                    window.Repaint();
                }
            }
            return;
        }
        return;
    }
    const sb = get_scrollbar_rect();
    if (sb && x >= sb.x - 4 && x <= sb.x + sb.w + 4) {
        sbDrag = true;
        wake_scrollbar();
        if (y >= sb.thumbY && y <= sb.thumbY + sb.thumbH) {
            sbGrabOffset = y - sb.thumbY;
        } else {
            sbGrabOffset = Math.round(sb.thumbH / 2);
            set_scroll_from_sb(y);
        }
        window.Repaint();
        return;
    }
    const r = row_at(y);
    const curPl = playlist();
    const activePlayIdx = get_active_playing_index(curPl);
    const isAlreadyActive = (r >= 0 && fb.IsPlaying && r === activePlayIdx &&
        plman.GetPlaylistFocusItemIndex(curPl) === r &&
        plman.GetPlaylistSelectedItems(curPl).Count === 1);
    downAt = r >= 0 ? {
        x: x,
        y: y,
        row: r,
        wasActive: isAlreadyActive
    }
        : null;
    if (r < 0) {
        plman.ClearPlaylistSelection(curPl);
        window.Repaint();
        return;
    }
    select_row(r);
}
function on_mouse_lbtn_up(x, y) {
    if (presetModalOpen) {
        if (presetSbDrag) {
            presetSbDrag = false;
            window.Repaint();
        }
        return;
    }
    if (chapModalOpen) {
        if (chapSbDrag) {
            chapSbDrag = false;
            window.Repaint();
        }
        return;
    }
    if (fontModalOpen || effectModalOpen) {
        return;
    }
    stop_drag_autoscroll();
    if (sbDrag) {
        sbDrag = false;
        wake_scrollbar();
        window.Repaint();
        return;
    }
    const r = row_at(y);
    const isShift = utils.IsKeyPressed(VK_SHIFT);
    const isCtrl = utils.IsKeyPressed(VK_CONTROL);
    const p = playlist();
    if (downAt && r >= 0 && !isCtrl && !isShift) {
        plman.ClearPlaylistSelection(p);
        plman.SetPlaylistSelectionSingle(p, r, true);
        anchor = r;
        if (downAt.wasActive && downAt.row === r && !internalDrag && fb.IsPlaying) {
            fb.PlayOrPause();
        }
        window.Repaint();
    }
    downAt = null;
}
function on_mouse_lbtn_dblclk(x, y) {
    if (presetModalOpen) {
        const m = get_preset_modal_layout(window.Width, window.Height);
        if (y >= m.listY && y < m.listY + m.visibleRows * m.rowH && x >= m.x + 10 && x < m.contentRight - 26) {
            const row = Math.floor((y - m.listY) / m.rowH);
            const idx = presetScroll + row;
            if (idx >= 0 && idx < uiPresets.length) {
                const newName = prompt_rename_preset(uiPresets[idx].name);
                if (newName) {
                    uiPresets[idx].name = newName;
                    delete uiPresets[idx].id;
                    save_presets(uiPresets);
                    window.Repaint();
                }
            }
        }
        return;
    }
    if (chapModalOpen || fontModalOpen || effectModalOpen)
        return;
    const p = playlist(),
        r = row_at(y);
    if (p >= 0 && r >= 0) {
        const playing = plman.GetPlayingItemLocation();
        if (fb.IsPlaying && playing.IsValid && playing.PlaylistIndex === p && playing.PlaylistItemIndex === r) {
            const isRadioStream = (fb.PlaybackLength <= 0) || Boolean(rows[r] && rows[r].isRadio);
            if (!isRadioStream) {
                return;
            }
        }
        mark_manual_track_switch();
        plman.ExecutePlaylistDefaultAction(p, r);
    }
}

function on_mouse_rbtn_up(x, y) {
    if (presetModalOpen) {
        const m = get_preset_modal_layout(window.Width, window.Height);
        if (y >= m.listY && y < m.listY + m.visibleRows * m.rowH && x >= m.x + 10 && x < m.contentRight - 26) {
            const row = Math.floor((y - m.listY) / m.rowH);
            const idx = presetScroll + row;
            if (idx >= 0 && idx < uiPresets.length) {
                presetSelectedIdx = idx;
                window.Repaint();
            }
        }
        return true;
    }
    if (chapModalOpen || fontModalOpen || effectModalOpen)
        return true;
    const p = playlist();
    if (p < 0)
        return true;
    const r = row_at(y);
    if (r >= 0 && !plman.IsPlaylistItemSelected(p, r)) {
        plman.ClearPlaylistSelection(p);
        plman.SetPlaylistSelectionSingle(p, r, true);
        plman.SetPlaylistFocusItem(p, r);
        anchor = r;
        window.Repaint();
    }
    const locked = is_playlist_locked(p);
    const sel = plman.GetPlaylistSelectedItems(p);
    const menu = window.CreatePopupMenu();
    const ctx = fb.CreateContextMenuManager();
    menu.AppendMenuItem(sel.Count > 0 ? 0 : 1, 1, L("pl_ctx_play"));
    menu.AppendMenuSeparator();
    menu.AppendMenuItem((!locked && sel.Count > 0) ? 0 : 1, 2, L("pl_ctx_remove"));
    menu.AppendMenuItem((!locked && has_selected_local_files(p)) ? 0 : 1, 6, L("pl_ctx_delete_disk"));
    menu.AppendMenuItem((!locked && sel.Count > 0) ? 0 : 1, 3, L("pl_ctx_crop"));
    menu.AppendMenuItem((!locked && rows.length > 0) ? 0 : 1, 4, L("pl_ctx_clear"));
    menu.AppendMenuItem((!locked && rows.length > 1) ? 0 : 1, 5, L("pl_ctx_sort"));
    const isPodPl = is_podcast_playlist(plman.GetPlaylistName(p));
    const canShowChapters = (isPodPl && r >= 0 && r < rows.length && !rows[r].isRadio && rows[r].handle.Path.toLowerCase().endsWith(".mp3"));
    if (isPodPl && (sel.Count > 0 || canShowChapters)) {
        menu.AppendMenuSeparator();
        if (canShowChapters) {
            menu.AppendMenuItem(0, 8, L("pl_ctx_chapters"));
        }
        if (sel.Count > 0) {
            menu.AppendMenuItem(0, 7, L("pl_ctx_reset_pod"));
        }
    }
    if (sel.Count > 0) {
        menu.AppendMenuSeparator();
        ctx.InitContextPlaylist();
        ctx.BuildMenu(menu, 100);
    }
    const id = menu.TrackPopupMenu(x, y);
    if (id === 1 && r >= 0) {
        mark_manual_track_switch();
        plman.ExecutePlaylistDefaultAction(p, r);
    } else if (id === 2 && !locked) {
        plman.UndoBackup(p);
        plman.RemovePlaylistSelection(p, false);
    } else if (id === 6 && !locked) {
        delete_selected_tracks_to_recycle_bin(p);
    } else if (id === 3 && !locked) {
        plman.UndoBackup(p);
        plman.RemovePlaylistSelection(p, true);
    } else if (id === 4 && !locked) {
        plman.UndoBackup(p);
        plman.ClearPlaylist(p);
    } else if (id === 5 && !locked) {
        plman.UndoBackup(p);
        plman.SortByFormat(p, SORT_PATTERN, false);
    } else if (id === 7) {
        reset_podcast_progress_for_selection(p);
    } else if (id === 8 && r >= 0 && r < rows.length) {
        const targetRow = rows[r];
        window.NotifyOthers("request_open_podcast_chapters", JSON.stringify({
            path: targetRow.handle.Path,
            title: targetRow.left,
            plIndex: p,
            rowIndex: r
        }));
    } else if (id >= 100) {
        ctx.ExecuteByID(id - 100);
    }
    return true;
}
let internalDrag = false;
function on_mouse_move(x, y, mask) {
    if (presetModalOpen) {
        const m = get_preset_modal_layout(window.Width, window.Height);
        if (presetSbDrag) {
            if (mask & 1)
                set_preset_scroll_from_y(y, m);
            else
                presetSbDrag = false;
            return;
        }
        presetSbHover = (m.hasSb && x >= m.sbRect.x - 4 && x <= m.sbRect.x + m.sbRect.w + 4 &&
            y >= m.sbRect.y && y <= m.sbRect.y + m.sbRect.h);
        presetCloseHover = (x >= m.closeRect.x && x <= m.closeRect.x + m.closeRect.w &&
            y >= m.closeRect.y && y <= m.closeRect.y + m.closeRect.h);
        presetSaveHover = (x >= m.saveRect.x && x <= m.saveRect.x + m.saveRect.w &&
            y >= m.saveRect.y && y <= m.saveRect.y + m.saveRect.h);
        presetOverwriteHover = (x >= m.overwriteRect.x && x <= m.overwriteRect.x + m.overwriteRect.w &&
            y >= m.overwriteRect.y && y <= m.overwriteRect.y + m.overwriteRect.h);
        presetHoverIdx = -1;
        presetDeleteHoverIdx = -1;
        if (!presetSbHover && y >= m.listY && y < m.listY + m.visibleRows * m.rowH && x >= m.x + 10 && x < m.contentRight) {
            const row = Math.floor((y - m.listY) / m.rowH);
            const idx = presetScroll + row;
            if (idx >= 0 && idx < uiPresets.length) {
                presetHoverIdx = idx;
                if (uiPresets.length > 1 && x >= m.contentRight - 26) {
                    presetDeleteHoverIdx = idx;
                }
            }
        }
        window.Repaint();
        return;
    }
    if (chapModalOpen) {
        if (chapKeyboardNav && !chapSbDrag) {
            if (chapAnchorMouseX < 0) {
                chapAnchorMouseX = x;
                chapAnchorMouseY = y;
                return;
            }
            if (Math.abs(x - chapAnchorMouseX) < 6 && Math.abs(y - chapAnchorMouseY) < 6) {
                return;
            }
            chapKeyboardNav = false;
        }
        const m = get_chap_modal_layout(window.Width, window.Height);
        if (chapSbDrag) {
            if (mask & 1)
                set_chap_scroll_from_y(y, m);
            else
                chapSbDrag = false;
            return;
        }
        chapSbHover = (m.hasSb && x >= m.sbRect.x - 4 && x <= m.sbRect.x + m.sbRect.w + 4 &&
            y >= m.sbRect.y && y <= m.sbRect.y + m.sbRect.h);
        chapCloseHover = (x >= m.closeRect.x && x <= m.closeRect.x + m.closeRect.w &&
            y >= m.closeRect.y && y <= m.closeRect.y + m.closeRect.h);
        chapHoverIdx = -1;
        if (!chapSbHover && y >= m.listY && y < m.listY + m.visibleRows * m.rowH && x >= m.x + 10 && x < m.contentRight) {
            const row = Math.floor((y - m.listY) / m.rowH);
            const idx = chapScroll + row;
            if (idx >= 0 && idx < chapList.length) {
                chapHoverIdx = idx;
            }
        }
        window.Repaint();
        return;
    }
    if (fontModalOpen) {
        const m = get_font_modal_layout(window.Width, window.Height);
        fontCloseHover = (x >= m.closeRect.x && x <= m.closeRect.x + m.closeRect.w && y >= m.closeRect.y && y <= m.closeRect.y + m.closeRect.h);
        fontApplyHover = (x >= m.applyRect.x && x <= m.applyRect.x + m.applyRect.w && y >= m.applyRect.y && y <= m.applyRect.y + m.applyRect.h);
        fontHoverFamIdx = -1;
        fontHoverSizeIdx = -1;
        fontUpHover = false;
        fontDownHover = false;
        if (y >= m.topArrowY && y < m.botArrowY + m.arrowH) {
            if (x >= m.famX && x <= m.famX + m.famW) {
                if (y < m.listY) {
                    fontUpHover = true;
                } else if (y >= m.botArrowY) {
                    fontDownHover = true;
                } else {
                    const idx = fontListScroll + Math.floor((y - m.listY) / m.rowH);
                    if (idx >= 0 && idx < PL_SETTINGS.fontList.length)
                        fontHoverFamIdx = idx;
                }
            } else if (x >= m.sizeX && x <= m.sizeX + m.sizeW) {
                const szRowH = Math.floor(m.totalListH / PL_SETTINGS.fontSizes.length);
                const sIdx = Math.floor((y - m.topArrowY) / szRowH);
                if (sIdx >= 0 && sIdx < PL_SETTINGS.fontSizes.length)
                    fontHoverSizeIdx = sIdx;
            }
        }
        window.Repaint();
        return;
    }
    if (effectModalOpen) {
        const m = get_effect_modal_layout(window.Width, window.Height);
        effectCloseHover = (x >= m.closeRect.x && x <= m.closeRect.x + m.closeRect.w && y >= m.closeRect.y && y <= m.closeRect.y + m.closeRect.h);
        effectApplyHover = (x >= m.applyRect.x && x <= m.applyRect.x + m.applyRect.w && y >= m.applyRect.y && y <= m.applyRect.y + m.applyRect.h);
        effectHoverIdx = -1;
        effectUpHover = false;
        effectDownHover = false;
        if (y >= m.topArrowY && y < m.botArrowY + m.arrowH && x >= m.listX && x <= m.listX + m.listW) {
            if (y < m.listY) {
                effectUpHover = true;
            } else if (y >= m.botArrowY) {
                effectDownHover = true;
            } else {
                const idx = effectListScroll + Math.floor((y - m.listY) / m.rowH);
                if (idx >= 0 && idx < effectItemsList.length)
                    effectHoverIdx = idx;
            }
        }
        window.Repaint();
        return;
    }
    const nowMove = Date.now();
    if (sbOpacity < 0.99 || nowMove - lastSbWakeTime >= 250) {
        lastSbWakeTime = nowMove;
        wake_scrollbar();
    }
    if (sbDrag) {
        if (mask & 1)
            set_scroll_from_sb(y);
        else
            sbDrag = false;
        return;
    }
    const sb = get_scrollbar_rect();
    const overSb = Boolean(sb && x >= sb.x - 4 && x <= sb.x + sb.w + 4);
    const { sx, cw } = get_center_bounds();
    const inCenter = (x >= sx && x <= sx + cw && !overSb);
    const newHover = inCenter ? row_at(y) : -1;
    if (overSb !== sbHover || newHover !== hoverRow) {
        sbHover = overSb;
        hoverRow = newHover;
        update_row_tooltip(newHover);
        if (nowMove - lastHoverRepaintTime >= 35) {
            lastHoverRepaintTime = nowMove;
            if (hoverRepaintTimer) {
                window.ClearTimeout(hoverRepaintTimer);
                hoverRepaintTimer = null;
            }
            window.Repaint();
        } else if (!hoverRepaintTimer) {
            hoverRepaintTimer = window.SetTimeout(() => {
                hoverRepaintTimer = null;
                lastHoverRepaintTime = Date.now();
                window.Repaint();
            }, 35);
        }
    }

    if (!downAt || !(mask & 1) || Math.abs(x - downAt.x) + Math.abs(y - downAt.y) < 6)
        return;
    downAt = null;
    if (is_playlist_locked(playlist()))
        return;
    internalDrag = false;
    const items = plman.GetPlaylistSelectedItems(playlist());
    if (items.Count) {
        internalDrag = true;
        fb.DoDragDrop(window.ID, items, 1, {});
        internalDrag = false;
        stop_drag_autoscroll();
    }
}
function on_mouse_wheel(delta) {
    if (presetModalOpen) {
        const m = get_preset_modal_layout(window.Width, window.Height);
        if (m.hasSb) {
            presetScroll = Math.max(0, Math.min(m.maxScroll, presetScroll - (delta > 0 ? 1 : -1)));
            window.Repaint();
        }
        return;
    }
    if (chapModalOpen) {
        const m = get_chap_modal_layout(window.Width, window.Height);
        if (m.hasSb) {
            chapScroll = Math.max(0, Math.min(m.maxScroll, chapScroll - (delta > 0 ? 1 : -1)));
            window.Repaint();
        }
        return;
    }
    if (fontModalOpen) {
        const m = get_font_modal_layout(window.Width, window.Height);
        if (m.maxFamScroll > 0) {
            fontListScroll = Math.max(0, Math.min(m.maxFamScroll, fontListScroll - (delta > 0 ? 1 : -1)));
            window.Repaint();
        }
        return;
    }
    if (effectModalOpen) {
        const m = get_effect_modal_layout(window.Width, window.Height);
        if (m.maxScroll > 0) {
            effectListScroll = Math.max(0, Math.min(m.maxScroll, effectListScroll - (delta > 0 ? 1 : -1)));
            window.Repaint();
        }
        return;
    }
    targetScrollY -= delta * get_row_h() * PL_SETTINGS.scrollSpeed;
    clamp_scroll();
    start_smooth_scroll();
}
function on_mouse_leave() {
    if (hoverRow !== -1 || sbHover || tooltipRow !== -1) {
        hoverRow = -1;
        sbHover = false;
        update_row_tooltip(-1);
        window.Repaint();
    }
}
function on_drag_enter(action, x, y) {
    const p = playlist();
    if (presetModalOpen || chapModalOpen || fontModalOpen || effectModalOpen || (p >= 0 && is_playlist_locked(p))) {
        action.Effect = 0;
        return;
    }
    action.Effect = action.AllowedEffects !== undefined ? action.AllowedEffects : 7;
}
function on_drag_over(action, x, y) {
    const p = playlist();
    if (presetModalOpen || chapModalOpen || fontModalOpen || effectModalOpen || (p >= 0 && is_playlist_locked(p))) {
        action.Effect = 0;
        dropRow = -1;
        stop_drag_autoscroll();
        return;
    }
    action.Effect = action.AllowedEffects !== undefined ? action.AllowedEffects : 7;
    update_drag_autoscroll(x, y);
    dropRow = Math.max(0, Math.min(rows.length, Math.round((y + scrollY) / get_row_h())));
    window.Repaint();
}
function on_drag_leave() {
    dropRow = -1;
    stop_drag_autoscroll();
    window.Repaint();
}
function on_drag_drop(action, x, y) {
    stop_drag_autoscroll();
    let targetPl = playlist();
    if (presetModalOpen || chapModalOpen || fontModalOpen || effectModalOpen || (targetPl >= 0 && is_playlist_locked(targetPl))) {
        dropRow = -1;
        action.Effect = 0;
        window.Repaint();
        return;
    }
    if (targetPl < 0) {
        targetPl = plman.CreatePlaylist(0, L("pl_default_name"));
        plman.ActivePlaylist = targetPl;
    }
    const totalItems = plman.GetPlaylistItems(targetPl).Count;
    const targetPos = dropRow >= 0 ? dropRow : totalItems;
    dropRow = -1;
    if (internalDrag) {
        internalDrag = false;
        action.Effect = 0;
        let firstSel = -1;
        for (let k = 0; k < totalItems; k++) {
            if (plman.IsPlaylistItemSelected(targetPl, k)) {
                firstSel = k;
                break;
            }
        }
        if (firstSel >= 0) {
            const selCount = plman.GetPlaylistSelectedItems(targetPl).Count;
            let delta = targetPos - firstSel;
            if (delta > 0)
                delta = Math.max(0, delta - selCount);
            if (delta !== 0) {
                plman.UndoBackup(targetPl);
                plman.MovePlaylistSelection(targetPl, delta);
            }
        }
        window.Repaint();
        return;
    }
    plman.UndoBackup(targetPl);
    plman.ClearPlaylistSelection(targetPl);
    action.Effect = action.AllowedEffects !== undefined ? action.AllowedEffects : 7;
    action.Playlist = targetPl;
    action.Base = targetPos;
    action.ToSelect = true;
    window.Repaint();
}
function on_key_down(vk) {
    if (presetModalOpen) {
        if (vk === VK_SPACE)
            return true;
        if (vk === VK_ESCAPE) {
            presetModalOpen = false;
            window.NotifyOthers("modal_closed", "");
            window.Repaint();
            return true;
        }
        if ((vk === VK_UP || vk === VK_DOWN) && uiPresets.length > 0) {
            const delta = (vk === VK_UP) ? -1 : 1;
            let baseIdx = presetSelectedIdx >= 0 ? presetSelectedIdx : presetHoverIdx;
            if (baseIdx < 0) {
                for (let k = 0; k < uiPresets.length; k++) {
                    if (is_same_theme(uiTheme, uiPresets[k].theme || DEFAULT_THEME)) {
                        baseIdx = k;
                        break;
                    }
                }
            }
            const nextIdx = Math.max(0, Math.min(uiPresets.length - 1, (baseIdx < 0 ? 0 : baseIdx + delta)));
            presetSelectedIdx = nextIdx;
            presetHoverIdx = nextIdx;
            const m = get_preset_modal_layout(window.Width, window.Height);
            if (nextIdx < presetScroll)
                presetScroll = nextIdx;
            else if (nextIdx >= presetScroll + m.visibleRows)
                presetScroll = nextIdx - m.visibleRows + 1;
            apply_preset_by_index(nextIdx);
            return true;
        }
        if (vk === VK_RETURN) {
            if (presetSelectedIdx >= 0 && presetSelectedIdx < uiPresets.length) {
                apply_preset_by_index(presetSelectedIdx);
            }
            presetModalOpen = false;
            window.NotifyOthers("modal_closed", "");
            window.Repaint();
            return true;
        }
        return true;
    }
    if (chapModalOpen) {
        if (vk === VK_SPACE)
            return true;
        if (vk === VK_ESCAPE) {
            chapModalOpen = false;
            window.NotifyOthers("modal_closed", "");
            window.Repaint();
            return true;
        }
        if ((vk === VK_UP || vk === VK_DOWN) && chapList.length > 0) {
            const delta = (vk === VK_UP) ? -1 : 1;
            let baseIdx = chapHoverIdx >= 0 ? chapHoverIdx : get_active_chapter_index_for_modal();
            const nextIdx = Math.max(0, Math.min(chapList.length - 1, (baseIdx < 0 ? 0 : baseIdx + delta)));
            chapHoverIdx = nextIdx;
            chapKeyboardNav = true;
            chapAnchorMouseX = -1;
            chapAnchorMouseY = -1;
            const m = get_chap_modal_layout(window.Width, window.Height);
            if (nextIdx < chapScroll)
                chapScroll = nextIdx;
            else if (nextIdx >= chapScroll + m.visibleRows)
                chapScroll = nextIdx - m.visibleRows + 1;
            window.Repaint();
            return true;
        }
        if (vk === VK_RETURN && chapList.length > 0) {
            const targetIdx = chapHoverIdx >= 0 ? chapHoverIdx : get_active_chapter_index_for_modal();
            if (targetIdx >= 0 && targetIdx < chapList.length) {
                activate_chapter_by_index(targetIdx);
            }
            return true;
        }
        return true;
    }

    if (fontModalOpen) {
        if (vk === VK_SPACE)
            return true;
        if (vk === VK_ESCAPE) {
            fontModalOpen = false;
            window.NotifyOthers("modal_closed", "");
            window.Repaint();
            return true;
        }
        if ((vk === VK_UP || vk === VK_DOWN) && PL_SETTINGS.fontList.length > 0) {
            const delta = (vk === VK_UP) ? -1 : 1;
            const curIdx = PL_SETTINGS.fontList.indexOf(fontSelectedFamily);
            const nextIdx = Math.max(0, Math.min(PL_SETTINGS.fontList.length - 1, (curIdx < 0 ? 0 : curIdx + delta)));
            fontSelectedFamily = PL_SETTINGS.fontList[nextIdx];
            const m = get_font_modal_layout(window.Width, window.Height);
            if (nextIdx < fontListScroll)
                fontListScroll = nextIdx;
            else if (nextIdx >= fontListScroll + m.listRows)
                fontListScroll = nextIdx - m.listRows + 1;
            window.Repaint();
            return true;
        }
        if (vk === VK_RETURN) {
            apply_selected_font_settings();
            return true;
        }
        return true;
    }
    if (effectModalOpen) {
        if (vk === VK_SPACE)
            return true;
        if (vk === VK_ESCAPE) {
            close_effect_modal();
            return true;
        }
        if ((vk === VK_UP || vk === VK_DOWN) && effectItemsList.length > 0) {
            const delta = (vk === VK_UP) ? -1 : 1;
            let curIdx = 0;
            for (let k = 0; k < effectItemsList.length; k++) {
                if (effectItemsList[k].id.toLowerCase() === effectSelectedId.toLowerCase()) {
                    curIdx = k;
                    break;
                }
            }
            const nextIdx = Math.max(0, Math.min(effectItemsList.length - 1, curIdx + delta));
            effectSelectedId = effectItemsList[nextIdx].id;
            effectPreviewSeed = Math.floor(Math.random() * 1000000);
            update_effect_preview_timer();
            const previewTheme = Object.assign({}, uiTheme, {
                effect: effectSelectedId,
                effectSeed: effectPreviewSeed
            });
            window.NotifyOthers("preload_effect", JSON.stringify(previewTheme));
            const m = get_effect_modal_layout(window.Width, window.Height);
            if (nextIdx < effectListScroll)
                effectListScroll = nextIdx;
            else if (nextIdx >= effectListScroll + m.listRows)
                effectListScroll = nextIdx - m.listRows + 1;
            window.Repaint();
            return true;
        }
        if (vk === VK_RETURN) {
            apply_selected_effect_settings();
            return true;
        }
        return true;
    }
    if (vk === VK_SPACE) {
        if (fb.IsPlaying)
            fb.PlayOrPause();
        else
            fb.Play();
        window.Repaint();
        return true;
    }
    const p = playlist();
    if (p < 0)
        return false;
    const focus = plman.GetPlaylistFocusItemIndex(p);
    if (vk === VK_A && utils.IsKeyPressed(VK_CONTROL) && rows.length) {
        const rng = [];
        for (let i = 0; i < rows.length; ++i)
            rng.push(i);
        plman.SetPlaylistSelection(p, rng, true);
        window.Repaint();
        return true;
    }
    if (vk === VK_DELETE) {
        if (is_playlist_locked(p))
            return true;
        plman.UndoBackup(p);
        plman.RemovePlaylistSelection(p, false);
        return true;
    }
    if (vk === VK_RETURN) {
        const playing = plman.GetPlayingItemLocation();
        if (fb.IsPlaying && playing.IsValid && playing.PlaylistIndex !== p) {
            plman.ActivePlaylist = playing.PlaylistIndex;
            window.SetTimeout(() => {
                focus_playing_or_last_track(true);
            }, 25);
            return true;
        }
        if (focus >= 0) {
            mark_manual_track_switch();
            plman.ExecutePlaylistDefaultAction(p, focus);
            return true;
        }
    }
    if ((vk === VK_UP || vk === VK_DOWN) && rows.length) {
        const r = Math.max(0, Math.min(rows.length - 1, focus + (vk === VK_UP ? -1 : 1)));
        select_row(r);
        scroll_to_row(r);
        return true;
    }
    return false;
}
function on_size() {
    get_panel_global_pos();
    dispose_bg_cache();
    clamp_scroll();
}
function focus_playing_or_last_track(smooth) {
    const p = playlist();
    if (p < 0 || rows.length === 0)
        return;
    let idx = get_active_playing_index(p);
    if (idx < 0) {
        idx = find_saved_track_index_in_playlist(p);
    }
    if (idx >= 0 && idx < rows.length) {
        plman.ClearPlaylistSelection(p);
        plman.SetPlaylistSelection(p, [idx], true);
        plman.SetPlaylistFocusItem(p, idx);
        anchor = idx;
        scroll_row_to_center(idx, smooth);
    }
}
function on_playlist_switch() {
    disable_playback_follows_cursor();
    playlistLastTracks = load_playlist_last_tracks();
    refresh();
    window.SetTimeout(() => {
        focus_playing_or_last_track(true);
    }, 20);
}
function cleanup_deleted_playlists_from_json() {
    if (!playlistLastTracks || typeof playlistLastTracks !== "object")
        return;
    const existingNames = {};
    for (let i = 0; i < plman.PlaylistCount; i++) {
        existingNames[plman.GetPlaylistName(i)] = true;
    }
    let changed = false;
    const savedNames = Object.keys(playlistLastTracks);
    for (let j = 0; j < savedNames.length; j++) {
        const name = savedNames[j];
        if (!existingNames[name]) {
            delete playlistLastTracks[name];
            changed = true;
        }
    }
    if (changed) {
        save_playlist_last_tracks(playlistLastTracks);
    }
}
function on_playlists_changed() {
    playlistLastTracks = load_playlist_last_tracks();
    cleanup_deleted_playlists_from_json();
    refresh();
}
function on_playlist_items_added(p) {
    if (p === playlist()) {
        refresh();
    }
}
function on_playlist_items_removed(p) {
    cleanup_stale_podcast_positions(p);
    if (p === playlist())
        refresh();
}
function on_playlist_items_reordered(p) {
    if (p === playlist())
        refresh();
}
function on_playlist_items_selection_change() {
    window.Repaint();
}
function on_item_focus_change(p) {
    if (p === playlist())
        window.Repaint();
}
let lastPlayingPodName = "";
let lastPlayingPodKey = "";
let lastKnownPlaybackTime = 0;
let lastKnownPlaybackLen = 0;
function advance_podcast_to_next_item(podPlName, finishedKey) {
    if (!podPlName || !is_podcast_playlist(podPlName))
        return;
    let podPlIdx = -1;
    for (let i = 0; i < plman.PlaylistCount; i++) {
        if (plman.GetPlaylistName(i) === podPlName) {
            podPlIdx = i;
            break;
        }
    }
    if (podPlIdx < 0)
        return;
    const list = plman.GetPlaylistItems(podPlIdx);
    let finishedIdx = -1;
    const normFinished = normalize_track_key(finishedKey);
    for (let k = 0; k < list.Count; k++) {
        if (normalize_track_key(list[k].Path, list[k].SubSong) === normFinished) {
            finishedIdx = k;
            break;
        }
    }
    if (finishedIdx >= 0 && finishedIdx + 1 < list.Count) {
        const nextIdx = finishedIdx + 1;
        const nextHandle = list[nextIdx];
        const nextKey = normalize_track_key(nextHandle.Path, nextHandle.SubSong);
        if (playlistLastTracks[podPlName]) {
            playlistLastTracks[podPlName].lastKey = nextKey;
            window.SetProperty("LastTrack.Playlist", podPlName);
            window.SetProperty("LastTrack.Key", nextKey);
            save_playlist_last_tracks(playlistLastTracks);
        }
        if (playlist() === podPlIdx && nextIdx < rows.length) {
            plman.ClearPlaylistSelection(podPlIdx);
            plman.SetPlaylistSelection(podPlIdx, [nextIdx], true);
            plman.SetPlaylistFocusItem(podPlIdx, nextIdx);
            anchor = nextIdx;
            scroll_row_to_center(nextIdx, true);
        }
    }
}
function on_playback_new_track() {
    lastTimeSaveSec = -1;
    lastKnownPlaybackTime = 0;
    lastKnownPlaybackLen = fb.PlaybackLength;
    playlistLastTracks = load_playlist_last_tracks();
    disable_playback_follows_cursor();
    const playingNow = plman.GetPlayingItemLocation();
    const isManual = (Date.now() - manualTrackSwitchTime) < 1500;
    if (!isManual && lastPlayingPodName !== "" && is_podcast_playlist(lastPlayingPodName)) {
        const finishedPodName = lastPlayingPodName;
        const finishedPodKey = lastPlayingPodKey;
        const entry = playlistLastTracks[finishedPodName];
        if (entry && entry.positions && finishedPodKey) {
            const pObj = entry.positions[finishedPodKey] || {
                time: 0,
                duration: 0,
                completed: true
            };
            if (pObj.duration > 0)
                pObj.time = pObj.duration;
            pObj.completed = true;
            entry.positions[finishedPodKey] = pObj;
            save_playlist_last_tracks(playlistLastTracks);
        }
        lastPlayingPodName = "";
        lastPlayingPodKey = "";
        const prevVol = fb.Volume;
        fb.Volume = -100;
        fb.Stop();
        window.SetTimeout(() => {
            if (fb.Volume <= -99.9 && prevVol > -99.9) {
                fb.Volume = prevVol;
            }
            advance_podcast_to_next_item(finishedPodName, finishedPodKey);
            window.Repaint();
        }, 40);
        return;
    }
    if (playingNow.IsValid) {
        const pName = plman.GetPlaylistName(playingNow.PlaylistIndex);
        if (is_podcast_playlist(pName)) {
            const list = plman.GetPlaylistItems(playingNow.PlaylistIndex);
            const h = playingNow.PlaylistItemIndex < list.Count ? list[playingNow.PlaylistItemIndex] : null;
            lastPlayingPodName = pName;
            lastPlayingPodKey = h ? normalize_track_key(h.Path, h.SubSong) : "";
        } else {
            lastPlayingPodName = "";
            lastPlayingPodKey = "";
        }
    }
    sync_stop_after_current_for_playing();
    update_eq_timer();
    refresh();
    window.SetTimeout(() => {
        try_restore_saved_position_for_now_playing();
        sync_stop_after_current_for_playing();
        const playing = plman.GetPlayingItemLocation();
        if (playing.IsValid) {
            const playPl = playing.PlaylistIndex;
            const playIdx = playing.PlaylistItemIndex;
            remember_track(playPl, playIdx);
            if (playPl === playlist()) {
                plman.ClearPlaylistSelection(playPl);
                plman.SetPlaylistSelection(playPl, [playIdx], true);
                plman.SetPlaylistFocusItem(playPl, playIdx);
                anchor = playIdx;
                scroll_row_to_center(playIdx, true);
                window.Repaint();
            }
        }
    }, 60);
}
function on_playback_time() {
    lastKnownPlaybackTime = fb.PlaybackTime;
    lastKnownPlaybackLen = fb.PlaybackLength;
    update_current_track_position(false, false);
    const p = playlist();
    if (chapModalOpen || (p >= 0 && is_podcast_playlist(plman.GetPlaylistName(p)))) {
        window.Repaint();
    }
}
function on_playback_seek() {
    lastKnownPlaybackTime = fb.PlaybackTime;
    lastKnownPlaybackLen = fb.PlaybackLength;
    sync_stop_after_current_for_playing();
    update_current_track_position(true, false);
    window.Repaint();
}
function on_playback_pause(state) {
    update_eq_timer();
    if (state) {
        update_current_track_position(true, false);
    } else {
        sync_stop_after_current_for_playing();
    }
    window.Repaint();
}

function on_playback_dynamic_info() {
    refresh();
}
function on_playback_dynamic_info_track() {
    refresh();
}

function on_metadb_changed() {
    clear_img_cache();
    refresh();
}

function on_playback_stop(reason) {
    update_eq_timer();
    const isEndReached = (reason === 1) ||
        (lastKnownPlaybackLen > 15 && lastKnownPlaybackTime >= lastKnownPlaybackLen - 8);
    if (isEndReached) {
        update_current_track_position(true, true);
        if (lastPlayingPodName !== "" && is_podcast_playlist(lastPlayingPodName)) {
            const finishedName = lastPlayingPodName;
            const finishedKey = lastPlayingPodKey;
            const entry = playlistLastTracks[finishedName];
            if (entry && entry.positions && finishedKey) {
                const pObj = entry.positions[finishedKey] || {
                    time: 0,
                    duration: Math.floor(lastKnownPlaybackLen),
                    completed: true
                };
                if (pObj.duration > 0)
                    pObj.time = pObj.duration;
                pObj.completed = true;
                entry.positions[finishedKey] = pObj;
                save_playlist_last_tracks(playlistLastTracks);
            }
            advance_podcast_to_next_item(finishedName, finishedKey);
        }
    } else if (reason === 0) {
        if (ignoreNextStopSave) {
            ignoreNextStopSave = false;
        } else {
            update_current_track_position(true, false);
        }
    }
    if (reason !== 2) {
        lastPlayingPodName = "";
        lastPlayingPodKey = "";
        lastKnownPlaybackTime = 0;
        lastKnownPlaybackLen = 0;
    }
    window.Repaint();
}

function on_colours_changed() {
    window.Repaint();
}
function on_focus(is_focused) {
    if (is_focused) {
        pendingCovers = {};
        window.Repaint();
    }
}
function on_notify_data(name, info) {
    if (handle_panel_geom_notify(name, info))
        return;
    if (name === "ui_theme_changed") {
        try {
            const parsed = JSON.parse(info);
            uiTheme = Object.assign(uiTheme, parsed);
            if (parsed._forceReloadEffect && typeof invalidate_effect_cache === "function") {
                invalidate_effect_cache(uiTheme.effect);
                delete uiTheme._forceReloadEffect;
            }
            if (typeof set_active_language === "function" && uiTheme.lang) {
                set_active_language(uiTheme.lang);
            }
            if (effectModalOpen) {
                effectItemsList = scan_available_effects();
            }
            rebuild_pl_fonts();
            clear_img_cache();
            clear_smooth_pill_cache();
            clamp_scroll();
            reset_matte_cache();
            dispose_bg_cache();
            window.Repaint();
        } catch (e) { }
    } else if (name === "open_theme_presets") {
        chapModalOpen = false;
        fontModalOpen = false;
        effectModalOpen = false;
        clear_preview_effect_cache();
        uiPresets = load_presets();
        presetScroll = 0;
        presetSelectedIdx = -1;
        presetHoverIdx = -1;
        presetDeleteHoverIdx = -1;
        for (let k = 0; k < uiPresets.length; k++) {
            if (is_same_theme(uiTheme, uiPresets[k].theme || DEFAULT_THEME)) {
                presetSelectedIdx = k;
                presetScroll = Math.max(0, k - 2);
                break;
            }
        }
        if (presetSelectedIdx < 0 && lastAppliedPresetIdx >= 0 && lastAppliedPresetIdx < uiPresets.length) {
            presetSelectedIdx = lastAppliedPresetIdx;
            presetScroll = Math.max(0, lastAppliedPresetIdx - 2);
        }
        presetModalOpen = true;
        window.Repaint();
    } else if (name === "open_font_settings") {
        presetModalOpen = false;
        chapModalOpen = false;
        effectModalOpen = false;
        clear_preview_effect_cache();
        fontSelectedFamily = uiTheme.fontFamily || PL_SETTINGS.fontFamily;
        fontSelectedSize = uiTheme.fontSize || PL_SETTINGS.fontSize;
        const curIdx = PL_SETTINGS.fontList.indexOf(fontSelectedFamily);
        fontListScroll = curIdx >= 0 ? Math.max(0, curIdx - 2) : 0;
        fontHoverFamIdx = -1;
        fontHoverSizeIdx = -1;
        fontModalOpen = true;
        window.Repaint();
    } else if (name === "open_effect_settings") {
        presetModalOpen = false;
        chapModalOpen = false;
        fontModalOpen = false;
        effectLastRenderMs = -1;
        effectItemsList = scan_available_effects();
        effectSelectedId = uiTheme.effect || "none";
        effectPreviewSeed = uiTheme.effectSeed || 90210;
        let curIdx = 0;
        for (let k = 0; k < effectItemsList.length; k++) {
            if (effectItemsList[k].id.toLowerCase() === effectSelectedId.toLowerCase()) {
                curIdx = k;
                break;
            }
        }
        effectListScroll = Math.max(0, curIdx - 2);
        effectHoverIdx = -1;
        effectCloseHover = false;
        effectApplyHover = false;
        effectModalOpen = true;
        update_effect_preview_timer();
        window.Repaint();
    } else if (name === "open_podcast_chapters") {
        try {
            const payload = JSON.parse(info);
            if (payload && Array.isArray(payload.chapters) && payload.chapters.length > 0) {
                presetModalOpen = false;
                fontModalOpen = false;
                effectModalOpen = false;
                clear_preview_effect_cache();
                chapList = payload.chapters;
                chapEpisodeTitle = String(payload.title || "");
                chapTargetPath = String(payload.path || "");
                chapTargetPlIndex = typeof payload.plIndex === "number" ? payload.plIndex : -1;
                chapTargetRowIndex = typeof payload.rowIndex === "number" ? payload.rowIndex : -1;
                chapHoverIdx = -1;
                chapKeyboardNav = false;
                chapCloseHover = false;
                const activeIdx = get_active_chapter_index_for_modal();
                chapScroll = activeIdx >= 0 ? Math.max(0, activeIdx - 2) : 0;
                chapModalOpen = true;
                window.Repaint();
            }
        } catch (e) { }
    } else if (name === "update_podcast_chapters") {
        try {
            const payload = JSON.parse(info);
            if (payload && Array.isArray(payload.chapters)) {
                if (chapModalOpen && chapTargetPath && payload.path &&
                    normalize_fs_path(chapTargetPath).toLowerCase() !== normalize_fs_path(payload.path).toLowerCase()) {
                    return;
                }
                chapList = payload.chapters;
                chapEpisodeTitle = String(payload.title || "");
                if (chapList.length === 0)
                    chapModalOpen = false;
                window.Repaint();
            }
        } catch (e) { }
    } else if (name === "scroll_to_playing") {
        focus_playing_or_last_track(true);
    } else if (name === "playlist_synced") {
        playlistLastTracks = load_playlist_last_tracks();
        cleanup_stale_podcast_positions(playlist());
        refresh();
    } else if (name === "podcast_mode_changed") {
        playlistLastTracks = load_playlist_last_tracks();
        sync_stop_after_current_for_playing();
        window.Repaint();
    } else if (name === "manual_track_switch") {
        mark_manual_track_switch();
    } else if (name === "reset_current_track_pos") {
        const p = playlist();
        const plName = p >= 0 ? plman.GetPlaylistName(p) : "";
        if (is_podcast_playlist(plName)) {
            return;
        }
        ignoreNextStopSave = true;
        lastTimeSaveSec = -1;
        const focus = p >= 0 ? plman.GetPlaylistFocusItemIndex(p) : -1;
        if (p >= 0 && focus >= 0) {
            remember_track(p, focus, 0, Math.floor(lastKnownPlaybackLen), false);
        }
    } else if (name === "playlist_locks_changed") {
        try {
            customLocks = JSON.parse(info) || {};
            window.Repaint();
        } catch (e) { }
    } else if (name === "modal_key_down") {
        if (presetModalOpen || chapModalOpen || fontModalOpen || effectModalOpen) {
            on_key_down(Number(info));
        }
    }
}
function restore_track_on_boot() {
    disable_playback_follows_cursor();
    if (PL_SETTINGS.autoRepairPaths) {
        repair_all_playlists_paths();
    }
    window.SetTimeout(() => {
        playlistLastTracks = load_playlist_last_tracks();
        const nowPlaying = plman.GetPlayingItemLocation();
        let targetPl = -1;
        let targetIdx = -1;
        if (nowPlaying.IsValid) {
            targetPl = nowPlaying.PlaylistIndex;
            targetIdx = nowPlaying.PlaylistItemIndex;
            sync_stop_after_current_for_playing();
        } else {
            const savedPlName = window.GetProperty("LastTrack.Playlist", "");
            const savedKey = window.GetProperty("LastTrack.Key", "");
            if (savedPlName) {
                for (let p = 0; p < plman.PlaylistCount; p++) {
                    if (plman.GetPlaylistName(p) === savedPlName) {
                        targetPl = p;
                        break;
                    }
                }
            }
            if (targetPl < 0)
                targetPl = playlist();
            if (targetPl >= 0) {
                targetIdx = find_saved_track_index_in_playlist(targetPl);
                if (targetIdx < 0 && savedKey) {
                    const relKey = get_rel_music_key(savedKey);
                    const list = plman.GetPlaylistItems(targetPl);
                    for (let k = 0; k < list.Count; k++) {
                        const h = list[k];
                        const fullKey = h.Path.toLowerCase() + "|" + h.SubSong;
                        const curRelKey = get_rel_music_key(fullKey);
                        if (fullKey === savedKey || (relKey !== "" && curRelKey === relKey)) {
                            targetIdx = k;
                            break;
                        }
                    }
                }
            }
            if (targetPl >= 0 && targetIdx < 0) {
                targetIdx = plman.GetPlaylistFocusItemIndex(targetPl);
            }
        }
        if (targetPl >= 0 && plman.ActivePlaylist !== targetPl) {
            plman.ActivePlaylist = targetPl;
        }
        for (let i = 0; i < plman.PlaylistCount; i++) {
            cleanup_stale_podcast_positions(i);
        }
        refresh();
        update_eq_timer();
        if (targetPl >= 0 && targetIdx >= 0 && targetIdx < rows.length) {
            plman.ClearPlaylistSelection(targetPl);
            plman.SetPlaylistSelection(targetPl, [targetIdx], true);
            plman.SetPlaylistFocusItem(targetPl, targetIdx);
            anchor = targetIdx;
            scroll_row_to_center(targetIdx, false);
        }
        window.SetTimeout(() => {
            update_eq_timer();
            window.Repaint();
        }, 350);
    }, 120);
}
window.SetTimeout(() => {
    restore_track_on_boot();
}, 120);
function on_script_unload() {
    if (effectPreviewAnimTimer) {
        window.ClearInterval(effectPreviewAnimTimer);
        effectPreviewAnimTimer = null;
    }
    if (scrollTimer) {
        window.ClearInterval(scrollTimer);
        scrollTimer = null;
    }
    if (eqTimer) {
        window.ClearInterval(eqTimer);
        eqTimer = null;
    }
    if (dragScrollTimer) {
        window.ClearInterval(dragScrollTimer);
        dragScrollTimer = null;
    }
    if (sbFadeTimer) {
        window.ClearInterval(sbFadeTimer);
        sbFadeTimer = null;
    }
    if (sbHideTimeout) {
        window.ClearTimeout(sbHideTimeout);
        sbHideTimeout = null;
    }
    if (tooltipTimer) {
        window.ClearTimeout(tooltipTimer);
        tooltipTimer = null;
    }

    if (hoverRepaintTimer) {
        window.ClearTimeout(hoverRepaintTimer); hoverRepaintTimer = null;
    }

    for (const k in fontPreviewItemCache) {
        if (fontPreviewItemCache[k] && typeof fontPreviewItemCache[k].Dispose === "function") {
            try {
                fontPreviewItemCache[k].Dispose();
            } catch (e) { }
        }
        delete fontPreviewItemCache[k];
    }
    if (prevFontNormal && typeof prevFontNormal.Dispose === "function") {
        try {
            prevFontNormal.Dispose();
        } catch (e) { }
        prevFontNormal = null;
    }
    if (prevFontActive && typeof prevFontActive.Dispose === "function") {
        try {
            prevFontActive.Dispose();
        } catch (e) { }
        prevFontActive = null;
    }
    const allPlFonts = [
        font, bold, fontPreset, fontPresetBold, fontPresetTitle,
        fontChap, fontChapBold, fontChapTime, fontChapTitle, fontRowTooltip
    ];
    for (let i = 0; i < allPlFonts.length; i++) {
        if (allPlFonts[i] && typeof allPlFonts[i].Dispose === "function") {
            try {
                allPlFonts[i].Dispose();
            } catch (e) { }
        }
    }
    clear_img_cache();
    clear_bg_cache();
    clear_smooth_pill_cache();
    clear_effect_preview_bmp();
    reset_matte_cache(true);
}

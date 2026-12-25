var PANEL_ROLE = "ctrl";
var _bsChar = String.fromCharCode(92);
var _fbRoot = (fb.FoobarPath || "").split("/").join(_bsChar).replace(/\\+$/, "");
include(_fbRoot + _bsChar + "Data" + _bsChar + "js" + _bsChar + "common.js");

window.DefineScript('Controls', {
    author: 'JS Panel'
});

/* ============================================================================
НАСТРОЙКИ ПАНЕЛИ УПРАВЛЕНИЯ (CONTROLS) — можно менять значения ниже
Формат цветов: 0xAARRGGBB (AA = FF — непрозрачный, затем RRGGBB в HEX).
============================================================================ */
const CTRL_SETTINGS = {
    maxContentWidth: 800,

    fontFamily: "Segoe UI",
    volFontSize: 11,

    btnIdleBg: 0xFF222428,
    btnIdleBorder: 0xFF555A64,
    btnHoverBg: 0xFFE6E9EF,
    btnHoverBorder: "accent",
    btnActiveBg: 0xFF343840,
    btnActiveBorder: "accent",
    btnActiveHoverBg: 0xFFD8DCE3,
    btnActiveHoverBorder: "accent",

    mainBtnMinSize: 26,
    mainBtnMaxSize: 38,
    mainBtnGap: 14,
    subBtnScale: 0.75,
    subBtnGap: 12,
    btnBorderWidth: 1.5,
    iconPadSmall: 4,
    iconPadLarge: 6,
    hoverFadeSpeed: 0.14,
    gearIdleColor: 0xFFC4C8D0,
    gearHoverColor: 0xFF1E2024,

    volBarHeight: 6,
    volBarRadius: 3,
    volKnobSize: 14,
    volKnobBorder: 1.1,
    volMutedTrackCol: 0xFF646970,
    volMutedKnobCol: 0xFF82878E,
    dbTextWidth: 52

};

let uiTheme = load_theme();
window._ctrlManualPalette = {
    bg: uiTheme.bg,
    text: uiTheme.text,
    accent: uiTheme.accent,
    sliderFill: uiTheme.sliderFill,
    sliderBg: uiTheme.sliderBg,
    selText: uiTheme.selText,
    btnBg: uiTheme.btnBg || 0,
    btnIcon: uiTheme.btnIcon || 0
};
if (typeof set_active_language === "function") {
    set_active_language(uiTheme.lang || "en");
}

let fontVol = gdi.Font(uiTheme.fontFamily || CTRL_SETTINGS.fontFamily, Math.max(9, (uiTheme.fontSize || 13) - 2), 0);
const fontRepeatOne = gdi.Font("Segoe UI", 27, 1);

function clear_ctrl_shape_caches() {
    for (const k in circleCache) {
        if (circleCache[k]) { try { circleCache[k].Dispose(); } catch (e) { } }
        delete circleCache[k];
    }
    for (const k in gearCache) {
        if (gearCache[k]) { try { gearCache[k].Dispose(); } catch (e) { } }
        delete gearCache[k];
    }
    for (const k in repeatIconCache) {
        if (repeatIconCache[k]) { try { repeatIconCache[k].Dispose(); } catch (e) { } }
        delete repeatIconCache[k];
    }
    for (const k in ctrlVecIconCache) {
        if (ctrlVecIconCache[k]) { try { ctrlVecIconCache[k].Dispose(); } catch (e) { } }
        delete ctrlVecIconCache[k];
    }
}

function rebuild_ctrl_fonts() {
    const fam = uiTheme.fontFamily || CTRL_SETTINGS.fontFamily;
    const baseSize = uiTheme.fontSize || 13;
    if (fontVol && typeof fontVol.Dispose === "function") { try { fontVol.Dispose(); } catch (e) { } }
    fontVol = gdi.Font(fam, Math.max(9, baseSize - 2), 0);
}

function save_and_broadcast_theme() {
    try {
        utils.WriteTextFile(THEME_FILE, JSON.stringify(uiTheme, null, 2));
    } catch (e) { }
    reset_matte_cache();
    window.NotifyOthers("ui_theme_changed", JSON.stringify(uiTheme));
    window.Repaint();
}

let isModalOpenInPlaylist = false;
let isColorsModalOpen = false;
let megaShuffleActive = Boolean(window.GetProperty("MegaShuffle", false));
let megaShuffleBusy = false;
let megaLastKey = "";
let megaHistory = [];
let lastManualSwitchMs = 0;

function set_mega_shuffle(state) {
    const next = Boolean(state);
    if (megaShuffleActive === next)
        return;
    megaShuffleActive = next;
    window.SetProperty("MegaShuffle", megaShuffleActive);
    if (megaShuffleActive) {
        if (plman.PlaybackOrder !== 0) {
            plman.PlaybackOrder = 0;
        }
        try {
            if (typeof fb.IsMainMenuCommandChecked === "function" &&
                fb.IsMainMenuCommandChecked("Playback/Stop after current")) {
                fb.RunMainMenuCommand("Playback/Stop after current");
            }
        } catch (e) { }
    }
    window.NotifyOthers("mega_shuffle_changed", megaShuffleActive ? "1" : "0");
    build_layout();
    window.Repaint();
}

function play_random_mega_track() {
    if (megaShuffleBusy)
        return false;
    const candidates = [];
    for (let p = 0; p < plman.PlaylistCount; p++) {
        if (is_music_playlist_for_megashuffle(p)) {
            const cnt = plman.GetPlaylistItems(p).Count;
            if (cnt > 0) {
                candidates.push({ pl: p, count: cnt });
            }
        }
    }
    if (candidates.length === 0)
        return false;

    let totalTracks = 0;
    for (let i = 0; i < candidates.length; i++) {
        totalTracks += candidates[i].count;
    }
    if (totalTracks <= 0)
        return false;

    const np = fb.IsPlaying ? fb.GetNowPlaying() : null;
    const curKey = np ? normalize_track_key(np.Path, np.SubSong) : megaLastKey;

    let chosenPl = candidates[0].pl;
    let chosenIdx = 0;
    for (let attempt = 0; attempt < 12; attempt++) {
        let r = Math.floor(Math.random() * totalTracks);
        for (let i = 0; i < candidates.length; i++) {
            if (r < candidates[i].count) {
                chosenPl = candidates[i].pl;
                chosenIdx = r;
                break;
            }
            r -= candidates[i].count;
        }
        if (totalTracks <= 1)
            break;
        const testItem = plman.GetPlaylistItems(chosenPl).Item(chosenIdx);
        const testKey = normalize_track_key(testItem.Path, testItem.SubSong);
        if (testKey !== curKey) {
            megaLastKey = testKey;
            break;
        }
    }

    if (fb.IsPlaying) {
        const curLoc = plman.GetPlayingItemLocation();
        if (curLoc.IsValid) {
            megaHistory.push({
                pl: curLoc.PlaylistIndex,
                idx: curLoc.PlaylistItemIndex
            });
            if (megaHistory.length > 50) {
                megaHistory.shift();
            }
        }
    }

    megaShuffleBusy = true;
    lastManualSwitchMs = Date.now();
    window.NotifyOthers("manual_track_switch", "");
    plman.ActivePlaylist = chosenPl;
    plman.ClearPlaylistSelection(chosenPl);
    plman.SetPlaylistSelectionSingle(chosenPl, chosenIdx, true);
    plman.SetPlaylistFocusItem(chosenPl, chosenIdx);
    plman.ExecutePlaylistDefaultAction(chosenPl, chosenIdx);
    window.SetTimeout(function () {
        megaShuffleBusy = false;
    }, 450);
    return true;
}

function play_prev_mega_track() {
    if (megaShuffleBusy)
        return false;
    while (megaHistory.length > 0) {
        const prev = megaHistory.pop();
        if (prev && prev.pl >= 0 && prev.pl < plman.PlaylistCount) {
            const list = plman.GetPlaylistItems(prev.pl);
            if (prev.idx >= 0 && prev.idx < list.Count) {
                megaShuffleBusy = true;
                lastManualSwitchMs = Date.now();
                window.NotifyOthers("manual_track_switch", "");
                plman.ActivePlaylist = prev.pl;
                plman.ClearPlaylistSelection(prev.pl);
                plman.SetPlaylistSelectionSingle(prev.pl, prev.idx, true);
                plman.SetPlaylistFocusItem(prev.pl, prev.idx);
                plman.ExecutePlaylistDefaultAction(prev.pl, prev.idx);
                window.SetTimeout(function () {
                    megaShuffleBusy = false;
                }, 450);
                return true;
            }
        }
    }
    return play_random_mega_track();
}

function save_current_as_preset() {
    const uiPresets = load_presets();
    const newTheme = Object.assign({}, DEFAULT_THEME, uiTheme);
    newTheme.effect = uiTheme.effect || "none";
    for (let i = 0; i < uiPresets.length; i++) {
        if (is_same_theme(uiPresets[i].theme, newTheme)) {
            isModalOpenInPlaylist = true;
            window.NotifyOthers("open_theme_presets", "");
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
    isModalOpenInPlaylist = true;
    window.NotifyOthers("open_theme_presets", "");
}

function execute_reset_theme() {
    isModalOpenInPlaylist = false;
    const prevVisMode = uiTheme.visMode;
    const prevLang = uiTheme.lang;
    uiTheme = Object.assign({}, DEFAULT_THEME);
    if (prevVisMode)
        uiTheme.visMode = prevVisMode;
    if (prevLang)
        uiTheme.lang = prevLang;
    rebuild_ctrl_fonts();
    save_and_broadcast_theme();
}

function open_theme_menu(btn) {
    const menu = window.CreatePopupMenu();
    const settingsSubMenu = window.CreatePopupMenu();
    const netAllowedNow = (typeof is_internet_allowed === "function") ? is_internet_allowed() : true;
    const hudEnabledNow = (typeof dbgHudEnabled !== "undefined") ? Boolean(dbgHudEnabled) : false;
    const modalLockFlag = isColorsModalOpen ? 0x0001 : 0;
    settingsSubMenu.AppendMenuItem(netAllowedNow ? 0x0008 : 0, 20, L("menu_internet_allow"));
    settingsSubMenu.AppendMenuItem(modalLockFlag, 22, L("menu_check_updates"));
    settingsSubMenu.AppendMenuSeparator();
    settingsSubMenu.AppendMenuItem(modalLockFlag, 23, L("menu_backup_create"));
    settingsSubMenu.AppendMenuItem(modalLockFlag, 24, L("menu_backup_restore"));
    settingsSubMenu.AppendMenuSeparator();
    settingsSubMenu.AppendMenuItem(hudEnabledNow ? 0x0008 : 0, 21, L("menu_debug_hud"));

    const langSubMenu = window.CreatePopupMenu();
    const langsList = (typeof scan_available_languages === "function") ? scan_available_languages() : [{
        code: "en",
        name: "English"
    }
    ];
    const curLang = (uiTheme.lang || "en").toLowerCase();

    for (let i = 0; i < langsList.length; i++) {
        const isCur = (langsList[i].code === curLang);
        langSubMenu.AppendMenuItem(isCur ? 0x0008 : 0, 100 + i, langsList[i].name);
    }

    settingsSubMenu.AppendTo(menu, 0x0010, L("menu_settings"));
    menu.AppendMenuSeparator();
    menu.AppendMenuItem(modalLockFlag, 5, L("menu_reset_colors"));
    menu.AppendMenuSeparator();
    menu.AppendMenuItem(modalLockFlag, 10, L("menu_presets"));
    menu.AppendMenuItem(modalLockFlag, 11, L("menu_save_preset"));
    menu.AppendMenuItem((uiTheme.adaptiveCover ? 0x0008 : 0) | modalLockFlag, 13, L("menu_adaptive_theme"));
    menu.AppendMenuSeparator();
    menu.AppendMenuItem(0, 1, L("menu_colors"));
    menu.AppendMenuItem(modalLockFlag, 12, L("menu_font"));
    langSubMenu.AppendTo(menu, 0x0010, L("menu_lang"));
    menu.AppendMenuSeparator();
    menu.AppendMenuItem(modalLockFlag, 6, L("menu_effects"));

    const idx = menu.TrackPopupMenu(btn.x, btn.y);
    if (idx === 20) {
        if (typeof set_internet_allowed === "function" && typeof is_internet_allowed === "function") {
            const nextNetState = !is_internet_allowed();
            set_internet_allowed(nextNetState);
            window.NotifyOthers("internet_allow_changed", nextNetState ? "1" : "0");
            if (!nextNetState && fb.IsPlaying && fb.PlaybackLength <= 0) {
                fb.Stop();
            }
            window.Repaint();
        }
    } else if (idx === 21) {
        if (typeof set_debug_hud_enabled === "function") {
            const curHud = (typeof dbgHudEnabled !== "undefined") ? Boolean(dbgHudEnabled) : false;
            set_debug_hud_enabled(!curHud, true);
        }
    } else if (idx === 22) {
        isModalOpenInPlaylist = true;
        window.NotifyOthers("start_update_check", "");
    } else if (idx === 23) {
        isModalOpenInPlaylist = true;
        window.NotifyOthers("start_backup_create", "");
    } else if (idx === 24) {
        isModalOpenInPlaylist = true;
        window.NotifyOthers("open_backup_restore", "");
    } else if (idx >= 100 && idx < 100 + langsList.length) {
        const chosenCode = langsList[idx - 100].code;
        uiTheme.lang = chosenCode;
        if (typeof set_active_language === "function") {
            set_active_language(chosenCode);
        }
        save_and_broadcast_theme();
    } else if (idx === 10) {
        isModalOpenInPlaylist = true;
        window.NotifyOthers("open_theme_presets", "");
    } else if (idx === 11) {
        save_current_as_preset();
    } else if (idx === 13) {
        const nextAdaptive = !Boolean(uiTheme.adaptiveCover);
        uiTheme.adaptiveCover = nextAdaptive;
        if (!nextAdaptive && window._ctrlManualPalette) {
            Object.assign(uiTheme, window._ctrlManualPalette);
        }
        save_and_broadcast_theme();
    } else if (idx === 12) {
        isModalOpenInPlaylist = true;
        window.NotifyOthers("open_font_settings", "");
    } else if (idx === 1) {
        isModalOpenInPlaylist = true;
        window.NotifyOthers("open_colors_modal", "");
    } else if (idx === 6) {
        isModalOpenInPlaylist = true;
        window.NotifyOthers("open_effect_settings", "");
    } else if (idx === 5) {
        const baseLabel = L("menu_reset_colors");
        isModalOpenInPlaylist = true;
        window.NotifyOthers("open_confirm_dialog", JSON.stringify({
            id: "ctrl_reset_theme",
            title: baseLabel,
            message: baseLabel + "?"
        }));
    }
}
function blendColor(c1, c2, t) {
    if (t <= 0.01)
        return c1;
    if (t >= 0.99)
        return c2;
    const a1 = (c1 >>> 24) & 0xFF,
        r1 = (c1 >>> 16) & 0xFF,
        g1 = (c1 >>> 8) & 0xFF,
        b1 = c1 & 0xFF;
    const a2 = (c2 >>> 24) & 0xFF,
        r2 = (c2 >>> 16) & 0xFF,
        g2 = (c2 >>> 8) & 0xFF,
        b2 = c2 & 0xFF;
    const a = Math.round(a1 + (a2 - a1) * t);
    const r = Math.round(r1 + (r2 - r1) * t);
    const g = Math.round(g1 + (g2 - g1) * t);
    const b = Math.round(b1 + (b2 - b1) * t);
    return ((a << 24) | (r << 16) | (g << 8) | b) >>> 0;
}
const circleCache = {};
function getSmoothCircle(size, bgCol, borderCol, customBw) {
    const bwVal = customBw !== undefined ? customBw : CTRL_SETTINGS.btnBorderWidth;
    const key = size + "" + bgCol + "" + borderCol + "_" + bwVal;
    if (!circleCache[key]) {
        const scale = 4;
        const big = size * scale;
        const bmp = gdi.CreateImage(big, big);
        const g = bmp.GetGraphics();
        g.SetSmoothingMode(4);
        const shift = -2;
        const bw = bwVal * scale;
        const outerD = big - 4;
        g.FillEllipse(2 + shift, 2 + shift, outerD, outerD, borderCol);
        const innerD = outerD - bw * 2;
        if (innerD > 0) {
            g.FillEllipse(2 + bw + shift, 2 + bw + shift, innerD, innerD, bgCol);
        }
        bmp.ReleaseGraphics(g);
        circleCache[key] = bmp;
    }
    return circleCache[key];
}
const gearCache = {};
function getSmoothGear(btnSize, strokeCol) {
    const key = btnSize + "_" + (strokeCol >>> 0);
    if (!gearCache[key]) {
        const scale = 4;
        const big = btnSize * scale;
        const bmp = gdi.CreateImage(big, big);
        const g = bmp.GetGraphics();
        g.SetSmoothingMode(4);
        const shift = -2;
        const cx = big * 0.5 + shift;
        const cy = big * 0.5 + shift;
        const lw = Math.round(1.0 * scale);
        const ringR = 4.3 * scale;
        const innerR = 1.9 * scale;
        const toothInR = 4.2 * scale;
        const toothOutR = 6.3 * scale;
        const toothHalfW = 0.62 * scale;
        const teeth = 8;
        g.DrawEllipse(cx - ringR, cy - ringR, ringR * 2, ringR * 2, lw, strokeCol);
        g.DrawEllipse(cx - innerR, cy - innerR, innerR * 2, innerR * 2, lw, strokeCol);
        for (let i = 0; i < teeth; i++) {
            const a = (i * Math.PI * 2) / teeth;
            const cosA = Math.cos(a);
            const sinA = Math.sin(a);
            const perpX = -sinA * toothHalfW;
            const perpY = cosA * toothHalfW;
            const ix = cx + cosA * toothInR;
            const iy = cy + sinA * toothInR;
            const ox = cx + cosA * toothOutR;
            const oy = cy + sinA * toothOutR;
            g.FillPolygon(strokeCol, 0, [
                ix - perpX, iy - perpY,
                ox - perpX, oy - perpY,
                ox + perpX, oy + perpY,
                ix + perpX, iy + perpY
            ]);
        }
        bmp.ReleaseGraphics(g);
        gearCache[key] = bmp;
    }
    return gearCache[key];
}

const repeatIconCache = {};
function getSmoothRepeatIcon(btnSize, strokeCol, mode) {
    const m = (mode === 1 || mode === 2) ? mode : 0;
    const key = btnSize + "_" + (strokeCol >>> 0) + "_" + m;
    if (!repeatIconCache[key]) {
        const scale = 4;
        const big = btnSize * scale;
        const bmp = gdi.CreateImage(big, big);
        const g = bmp.GetGraphics();
        g.SetSmoothingMode(4);
        const shift = -2;
        const cx = big * 0.5 + shift;
        const cy = big * 0.5 + shift;
        const lw = Math.round(1.0 * scale);
        const arrW = 2.4 * scale;
        const arrH = 1.9 * scale;

        if (m === 0) {
            const left = cx - 5.8 * scale;
            const stopX = cx + 5.4 * scale;
            const tipX = stopX - 2.4 * scale;
            const stopHalfH = 3.6 * scale;

            g.DrawLine(left, cy, tipX - arrW * 0.6, cy, lw, strokeCol);
            g.FillPolygon(strokeCol, 0, [
                tipX, cy,
                tipX - arrW, cy - arrH,
                tipX - arrW, cy + arrH
            ]);
            g.DrawLine(stopX, cy - stopHalfH, stopX, cy + stopHalfH, lw, strokeCol);
        } else {
            const isOne = (m === 2);
            const rx = 5.4 * scale;
            const ry = isOne ? (4.6 * scale) : (3.8 * scale);
            const left = cx - rx;
            const right = cx + rx;
            const top = cy - ry;
            const bot = cy + ry;

            g.DrawLine(left, top, right - arrW * 0.6, top, lw, strokeCol);
            g.DrawLine(left, top, left, cy - 0.8 * scale, lw, strokeCol);
            g.FillPolygon(strokeCol, 0, [
                right + 0.8 * scale, top,
                right - arrW, top - arrH,
                right - arrW, top + arrH
            ]);

            g.DrawLine(right, bot, left + arrW * 0.6, bot, lw, strokeCol);
            g.DrawLine(right, bot, right, cy + 0.8 * scale, lw, strokeCol);
            g.FillPolygon(strokeCol, 0, [
                left - 0.8 * scale, bot,
                left + arrW, bot - arrH,
                left + arrW, bot + arrH
            ]);

            if (isOne) {
                g.GdiDrawText("1", fontRepeatOne, strokeCol, Math.round(cx - 5 * scale), Math.round(cy - 5 * scale), Math.round(10 * scale), Math.round(10 * scale), DT_CENTER | DT_VCENTER | DT_SINGLELINE);
            }
        }

        bmp.ReleaseGraphics(g);
        repeatIconCache[key] = bmp;
    }
    return repeatIconCache[key];
}

const ctrlVecIconCache = {};
function getSmoothCtrlVecIcon(btnSize, strokeCol, kind, extraState) {
    const st = extraState || "";
    const key = btnSize + "_" + (strokeCol >>> 0) + "_" + kind + "_" + st;
    if (!ctrlVecIconCache[key]) {
        const scale = 4;
        const big = btnSize * scale;
        const bmp = gdi.CreateImage(big, big);
        const g = bmp.GetGraphics();
        g.SetSmoothingMode(4);
        const shift = -2;
        const cx = big * 0.5 + shift;
        const cy = big * 0.5 + shift;
        const lw = Math.round(1.0 * scale);

        if (kind === "play") {
            const left = cx - 4.3 * scale;
            const right = cx + 6.2 * scale;
            const halfH = 6.0 * scale;
            g.DrawPolygon(strokeCol, lw, [
                left, cy - halfH,
                right, cy,
                left, cy + halfH
            ]);
        } else if (kind === "pause") {
            const bw = 2.6 * scale;
            const bh = 11.2 * scale;
            const gap = 3.2 * scale;
            const top = cy - bh * 0.5;
            g.DrawRect(cx - gap * 0.5 - bw, top, bw, bh, lw, strokeCol);
            g.DrawRect(cx + gap * 0.5, top, bw, bh, lw, strokeCol);
        } else if (kind === "stop") {
            const sz = 10.6 * scale;
            g.DrawRect(cx - sz * 0.5, cy - sz * 0.5, sz, sz, lw, strokeCol);
        } else if (kind === "prev") {
            const barX = cx - 6.1 * scale;
            const halfH = 5.5 * scale;
            const tLeft = cx - 3.9 * scale;
            const tRight = cx + 5.7 * scale;
            g.DrawLine(barX, cy - halfH, barX, cy + halfH, lw, strokeCol);
            g.DrawPolygon(strokeCol, lw, [
                tLeft, cy,
                tRight, cy - halfH,
                tRight, cy + halfH
            ]);
        } else if (kind === "next") {
            const barX = cx + 6.1 * scale;
            const halfH = 5.5 * scale;
            const tLeft = cx - 5.7 * scale;
            const tRight = cx + 3.9 * scale;
            g.DrawPolygon(strokeCol, lw, [
                tLeft, cy - halfH,
                tRight, cy,
                tLeft, cy + halfH
            ]);
            g.DrawLine(barX, cy - halfH, barX, cy + halfH, lw, strokeCol);
        } else if (kind === "shuffle") {
            const isShufOn = (st === "1");
            const left = cx - 5.6 * scale;
            const right = cx + 5.4 * scale;
            const top = cy - 3.4 * scale;
            const bot = cy + 3.4 * scale;
            const arrW = 2.9 * scale;
            const arrH = 1.55 * scale;
            const tipX = right + 0.8 * scale;

            if (!isShufOn) {
                g.DrawLine(left, top, tipX - arrW * 0.65, top, lw, strokeCol);
                g.FillPolygon(strokeCol, 0, [
                    tipX, top,
                    tipX - arrW, top - arrH,
                    tipX - arrW, top + arrH
                ]);

                g.DrawLine(left, bot, tipX - arrW * 0.65, bot, lw, strokeCol);
                g.FillPolygon(strokeCol, 0, [
                    tipX, bot,
                    tipX - arrW, bot - arrH,
                    tipX - arrW, bot + arrH
                ]);
            } else {
                const crossX = cx - 1.3 * scale;
                const x1 = crossX - 1.6 * scale;
                const x2 = crossX + 1.6 * scale;

                const gapFrac = 0.30;
                const gx1 = crossX - (x2 - x1) * gapFrac;
                const gy1 = cy - (bot - top) * gapFrac;
                const gx2 = crossX + (x2 - x1) * gapFrac;
                const gy2 = cy + (bot - top) * gapFrac;

                g.DrawLine(left, top, x1, top, lw, strokeCol);
                g.DrawLine(x1, top, gx1, gy1, lw, strokeCol);
                g.DrawLine(gx2, gy2, x2, bot, lw, strokeCol);
                g.DrawLine(x2, bot, tipX - arrW * 0.65, bot, lw, strokeCol);
                g.FillPolygon(strokeCol, 0, [
                    tipX, bot,
                    tipX - arrW, bot - arrH,
                    tipX - arrW, bot + arrH
                ]);

                g.DrawLine(left, bot, x1, bot, lw, strokeCol);
                g.DrawLine(x1, bot, x2, top, lw, strokeCol);
                g.DrawLine(x2, top, tipX - arrW * 0.65, top, lw, strokeCol);
                g.FillPolygon(strokeCol, 0, [
                    tipX, top,
                    tipX - arrW, top - arrH,
                    tipX - arrW, top + arrH
                ]);
            }
        } else if (kind === "eq") {
            const snapPx = function (v) {
                return Math.floor(v / scale) * scale + 2 + shift;
            };
            const centerPx = Math.floor(btnSize * 0.5);
            const colsPx = [centerPx - 4, centerPx, centerPx + 4];
            const topY = snapPx((centerPx - 5) * scale);
            const botY = snapPx((centerPx + 5) * scale);
            const knobOffsets = [-2, 2, -1];
            const knobHalfW = 1.6 * scale;
            for (let i = 0; i < 3; i++) {
                const lx = colsPx[i] * scale + 2 + shift;
                const ky = (centerPx + knobOffsets[i]) * scale + 2 + shift;
                g.DrawLine(lx, topY, lx, botY, lw, strokeCol);
                g.DrawLine(lx - knobHalfW, ky, lx + knobHalfW, ky, lw, strokeCol);
            }

        } else if (kind === "mute") {
            const level = Number(st) || 0;
            const spkLeft = cx - 5.4 * scale;
            const spkMid = cx - 2.6 * scale;
            const spkRight = cx + 0.4 * scale;
            const boxHalf = 2.2 * scale;
            const coneHalf = 4.6 * scale;

            g.DrawPolygon(strokeCol, lw, [
                spkLeft, cy - boxHalf,
                spkMid, cy - boxHalf,
                spkRight, cy - coneHalf,
                spkRight, cy + coneHalf,
                spkMid, cy + boxHalf,
                spkLeft, cy + boxHalf
            ]);

            if (level <= 0) {
                const x1 = cx + 2.4 * scale;
                const x2 = cx + 5.6 * scale;
                const halfX = 1.6 * scale;
                g.DrawLine(x1, cy - halfX, x2, cy + halfX, lw, strokeCol);
                g.DrawLine(x2, cy - halfX, x1, cy + halfX, lw, strokeCol);
            } else {
                const arcRadii = [2.6 * scale, 4.4 * scale, 6.2 * scale];
                const arcCount = Math.min(3, level);
                const arcCenterX = spkRight + 0.3 * scale;
                const startRad = -0.82;
                const endRad = 0.82;
                const steps = 12;
                for (let a = 0; a < arcCount; a++) {
                    const r = arcRadii[a];
                    let prevX = arcCenterX + Math.cos(startRad) * r;
                    let prevY = cy + Math.sin(startRad) * r;
                    for (let s = 1; s <= steps; s++) {
                        const ang = startRad + (endRad - startRad) * (s / steps);
                        const curX = arcCenterX + Math.cos(ang) * r;
                        const curY = cy + Math.sin(ang) * r;
                        g.DrawLine(prevX, prevY, curX, curY, lw, strokeCol);
                        prevX = curX;
                        prevY = curY;
                    }
                }
            }
        }
        bmp.ReleaseGraphics(g);
        ctrlVecIconCache[key] = bmp;
    }
    return ctrlVecIconCache[key];
}

function draw_vec_icon_with_hover(gr, bx, by, bw, bh, kind, hoverT, extraState) {
    const dyn = get_ctrl_adaptive_btn_colors();
    const baseBmp = getSmoothCtrlVecIcon(bw, dyn.iconIdle, kind, extraState);
    if (hoverT > 0.01) {
        const hoverAlpha = Math.round(255 * Math.min(1, hoverT));
        const baseAlpha = 255 - hoverAlpha;
        if (baseAlpha > 0) {
            gr.DrawImage(baseBmp, bx, by, bw, bh, 0, 0, baseBmp.Width, baseBmp.Height, 0, baseAlpha);
        }
        const hoverBmp = getSmoothCtrlVecIcon(bw, dyn.iconHover, kind, extraState);
        gr.DrawImage(hoverBmp, bx, by, bw, bh, 0, 0, hoverBmp.Width, hoverBmp.Height, 0, hoverAlpha);
    } else {
        gr.DrawImage(baseBmp, bx, by, bw, bh, 0, 0, baseBmp.Width, baseBmp.Height, 0, 255);
    }
}

function resolveBtnColor(val) {
    return val === "accent" ? uiTheme.accent : val;
}

function get_ctrl_adaptive_btn_colors() {
    const bg = (uiTheme.bg || 0xFF18191C) >>> 0;
    const acc = (uiTheme.accent || 0xFFFF8C00) >>> 0;
    const txt = (uiTheme.text || 0xFFF4F5F7) >>> 0;
    const isLightBg = (((bg >> 16) & 0xFF) * 0.299 + ((bg >> 8) & 0xFF) * 0.587 + (bg & 0xFF) * 0.114) > 138;
    const hasCustomBtnBg = Boolean(uiTheme.btnBg && (uiTheme.btnBg >>> 0) !== 0);
    const hasCustomBtnIcon = Boolean(uiTheme.btnIcon && (uiTheme.btnIcon >>> 0) !== 0);
    const idleBg = hasCustomBtnBg ? (uiTheme.btnBg >>> 0) : blendColor(bg, isLightBg ? 0xFF000000 : 0xFFFFFFFF, isLightBg ? 0.08 : 0.09);
    const idleBorder = blendColor(idleBg, txt, 0.28);
    const activeBg = blendColor(idleBg, acc, 0.26);
    const hoverBg = blendColor(idleBg, acc, 0.85);
    const activeHoverBg = blendColor(idleBg, acc, 0.95);
    const iconIdle = hasCustomBtnIcon ? (uiTheme.btnIcon >>> 0) : blendColor(txt, bg, 0.12);
    const iconHover = uiTheme.selText || (isLightBg ? 0xFFFFFFFF : 0xFF141414);
    return {
        idleBg: idleBg,
        idleBorder: idleBorder,
        hoverBg: hoverBg,
        hoverBorder: acc,
        activeBg: activeBg,
        activeBorder: acc,
        activeHoverBg: activeHoverBg,
        activeHoverBorder: acc,
        iconIdle: iconIdle,
        iconHover: iconHover
    };
}

function drawAnimatedButtonCircle(gr, x, y, size, isActive, hoverT) {
    const dyn = get_ctrl_adaptive_btn_colors();
    const colIdleBg = dyn.idleBg;
    const colIdleBorder = dyn.idleBorder;
    const colHoverBg = dyn.hoverBg;
    const colHoverBorder = dyn.hoverBorder;
    const colActiveBg = dyn.activeBg;
    const colActiveBorder = dyn.activeBorder;
    const colActiveHoverBg = dyn.activeHoverBg;
    const colActiveHoverBorder = dyn.activeHoverBorder;
    const bgCol = isActive
        ? blendColor(colActiveBg, colActiveHoverBg, hoverT)
        : blendColor(colIdleBg, colHoverBg, hoverT);
    const borderCol = isActive
        ? blendColor(colActiveBorder, colActiveHoverBorder, hoverT)
        : blendColor(colIdleBorder, colHoverBorder, hoverT);
    const bmp = getSmoothCircle(size, bgCol, borderCol);
    gr.DrawImage(bmp, x, y, size, size, 0, 0, bmp.Width, bmp.Height);
}
let hover_id = "";
let pressed_id = "";
let hoverLevels = {};
let hoverAnimTimer = null;
let lastHoverAnimTime = 0;
function ensure_hover_anim() {
    if (hoverAnimTimer)
        return;
    lastHoverAnimTime = Date.now();
    hoverAnimTimer = window.SetInterval(() => {
        const now = Date.now();
        const dtScale = Math.max(0.25, Math.min(4.0, (now - lastHoverAnimTime) / 16.0));
        lastHoverAnimTime = now;
        let activeAnims = 0;
        const step = CTRL_SETTINGS.hoverFadeSpeed * dtScale;
        const allIds = ["mute", "prev", "play", "pause", "stop", "next", "repeat", "shuffle", "eq", "palette"];
        for (let i = 0; i < allIds.length; i++) {
            const id = allIds[i];
            const target = (hover_id === id) ? 1.0 : 0.0;
            const cur = hoverLevels[id] || 0.0;
            const diff = target - cur;
            if (Math.abs(diff) <= step) {
                hoverLevels[id] = target;
            } else {
                hoverLevels[id] = cur + (diff > 0 ? step : -step);
                activeAnims++;
            }
        }
        window.Repaint();
        if (activeAnims === 0) {
            window.ClearInterval(hoverAnimTimer);
            hoverAnimTimer = null;
        }
    }, 16);
}
let is_dragging_vol = false;
let vol_rect = {
    x: 0,
    y: 0,
    w: 0,
    h: CTRL_SETTINGS.volBarHeight
};
let mute_rect = {
    x: 0,
    y: 0,
    w: 0,
    h: 0,
    cx: 0,
    cy: 0,
    r: 0
};
let buttons = [];
let saved_vol = fb.Volume > -100 ? fb.Volume : -15.0;
function vol_to_pos(db) {
    if (db <= -100)
        return 0;
    return Math.pow(10, db / 50);
}
function pos_to_vol(pos) {
    if (pos <= 0.001)
        return -100;
    return Math.max(-100, Math.min(0, 50 * Math.log(pos) / Math.LN10));
}
function toggle_mute() {
    if (fb.Volume > -99.9) {
        saved_vol = fb.Volume;
        fb.Volume = -100;
    } else {
        fb.Volume = saved_vol > -99.9 ? saved_vol : -15.0;
    }
}
function get_center_area() {
    const w = window.Width;
    const cw = Math.min(w, CTRL_SETTINGS.maxContentWidth);
    const sx = Math.floor((w - cw) / 2);
    const left = sx + 8;
    const right = sx + cw - 8;
    return {
        sx: sx,
        cw: cw,
        left: left,
        right: right,
        width: Math.max(40, right - left)
    };
}
function build_layout() {
    const h = window.Height;
    const area = get_center_area();
    const centerX = area.left + Math.floor(area.width / 2);
    buttons = [];
    const rowH = Math.floor((h - 14) / 3);
    const y1 = 5;
    const y2 = y1 + rowH + 2;
    const y3 = y2 + rowH + 2;
    const baseD3 = Math.max(22, Math.min(32, rowH - 6));
    const d3 = Math.max(18, Math.round(baseD3 * CTRL_SETTINGS.subBtnScale));
    const muteD = d3;
    const dbW = CTRL_SETTINGS.dbTextWidth;
    const muteX = area.left;
    const muteY = y1 + Math.floor((rowH - muteD) / 2);
    mute_rect = {
        x: muteX,
        y: muteY,
        w: muteD,
        h: muteD,
        cx: muteX + muteD / 2,
        cy: muteY + muteD / 2,
        r: muteD / 2
    };
    const sliderX = muteX + muteD + 10;
    const sliderW = Math.max(20, area.right - sliderX - dbW - 8);
    const barH = CTRL_SETTINGS.volBarHeight;
    const sliderY = Math.round(y1 + rowH / 2 - barH / 2);
    vol_rect = {
        x: sliderX,
        y: sliderY,
        w: sliderW,
        h: barH
    };
    const mainDefs = [{
        id: "prev",
        vecKind: "prev",
        action: () => {
            if (megaShuffleActive && play_prev_mega_track()) {
                return;
            }
            window.NotifyOthers("manual_track_switch", "");
            fb.Prev();
        }
    }, {
        id: "play",
        vecKind: "play",
        action: () => {
            if (fb.IsPlaying && !fb.IsPaused) {
                return;
            }
            window.NotifyOthers("manual_track_switch", "");
            if (fb.IsPaused) {
                fb.PlayOrPause();
                return;
            }
            const p = plman.ActivePlaylist;
            const focus = p >= 0 ? plman.GetPlaylistFocusItemIndex(p) : -1;
            if (p >= 0 && focus >= 0)
                plman.ExecutePlaylistDefaultAction(p, focus);
            else
                fb.Play();
        }
    }, {
        id: "pause",
        vecKind: "pause",
        action: () => {
            if (fb.IsPlaying)
                fb.PlayOrPause();
        }
    }, {
        id: "stop",
        vecKind: "stop",
        action: () => {
            if (fb.IsPlaying) {
                window.NotifyOthers("reset_current_track_pos", "");
                fb.Stop();
            }
        }
    }, {
        id: "next",
        vecKind: "next",
        action: () => {
            if (megaShuffleActive && play_random_mega_track()) {
                return;
            }
            window.NotifyOthers("manual_track_switch", "");
            fb.Next();
        }
    }];
    const d2 = Math.max(CTRL_SETTINGS.mainBtnMinSize, Math.min(CTRL_SETTINGS.mainBtnMaxSize, rowH - 2));
    const gap2 = CTRL_SETTINGS.mainBtnGap;
    const totalW2 = mainDefs.length * d2 + (mainDefs.length - 1) * gap2;
    const startX2 = Math.round(centerX - totalW2 / 2);
    for (let i = 0; i < mainDefs.length; i++) {
        const bx = startX2 + i * (d2 + gap2);
        const by = y2 + Math.floor((rowH - d2) / 2);
        buttons.push({
            id: mainDefs[i].id,
            vecKind: mainDefs[i].vecKind,
            action: mainDefs[i].action,
            cx: bx + d2 / 2,
            cy: by + d2 / 2,
            r: d2 / 2,
            x: bx,
            y: by,
            w: d2,
            h: d2
        });
    }
    const ord = plman.PlaybackOrder;
    if (megaShuffleActive && ord !== 0) {
        megaShuffleActive = false;
        window.SetProperty("MegaShuffle", false);
        window.NotifyOthers("mega_shuffle_changed", "0");
    }
    const isRepeatAll = (ord === 1);
    const isRepeatOne = (ord === 2);
    const isShuffle = (ord === 3 || ord === 4 || ord === 5 || ord === 6);
    const isAnyShuffle = isShuffle || megaShuffleActive;
    const subDefs = [{
        id: "repeat",
        vecKind: "",
        active: isRepeatAll || isRepeatOne,
        action: () => {
            if (megaShuffleActive) {
                set_mega_shuffle(false);
            }
            plman.PlaybackOrder = (ord === 0) ? 1 : (ord === 1 ? 2 : 0);
        }
    }, {
        id: "shuffle",
        vecKind: "shuffle",
        active: isAnyShuffle,
        isMega: megaShuffleActive,
        action: () => {
            if (!isShuffle && !megaShuffleActive) {
                plman.PlaybackOrder = 4;
            } else if (isShuffle && !megaShuffleActive) {
                set_mega_shuffle(true);
                if (!fb.IsPlaying) {
                    play_random_mega_track();
                }
            } else {
                set_mega_shuffle(false);
                plman.PlaybackOrder = 0;
            }
        }
    }, {
        id: "eq",
        vecKind: "eq",
        active: false,
        action: () => {
            if (utils.IsKeyPressed(VK_SHIFT)) {
                fb.RunMainMenuCommand("View/DSP/Equalizer");
            } else {
                window.NotifyOthers("toggle_vis_eq_mode", "");
            }
        }
    }, {
        id: "palette",
        vecKind: "",
        active: false,
        action: function () {
            open_theme_menu(this);
        }
    }];
    const gap3 = CTRL_SETTINGS.subBtnGap;
    const totalW3 = subDefs.length * d3 + (subDefs.length - 1) * gap3;
    const startX3 = Math.round(centerX - totalW3 / 2);
    for (let i = 0; i < subDefs.length; i++) {
        const bx = startX3 + i * (d3 + gap3);
        const by = y3 + Math.floor((rowH - d3) / 2);
        buttons.push({
            id: subDefs[i].id,
            vecKind: subDefs[i].vecKind,
            active: !!subDefs[i].active,
            action: subDefs[i].action,
            cx: bx + d3 / 2,
            cy: by + d3 / 2,
            r: d3 / 2,
            x: bx,
            y: by,
            w: d3,
            h: d3
        });
    }
}
function on_paint(gr) {
    if (typeof dbg_paint_start === "function") dbg_paint_start();
    if (buttons.length === 0) {
        build_layout();
    }
    const w = window.Width,
        h = window.Height;
    draw_matte_bg(gr, w, h, uiTheme);
    gr.SetInterpolationMode(7);
    const vol = fb.Volume;
    const isMuted = vol <= -99.9;
    const mutePressed = (pressed_id === "mute");
    const muteT = (hoverLevels["mute"] || 0.0) * (mutePressed ? 0.65 : 1.0);
    const muteScale = mutePressed ? 0.90 : 1.0;
    const muteW = Math.round(mute_rect.w * muteScale);
    const muteH = Math.round(mute_rect.h * muteScale);
    const muteX = mute_rect.x + Math.floor((mute_rect.w - muteW) / 2);
    const muteY = mute_rect.y + Math.floor((mute_rect.h - muteH) / 2) + (mutePressed ? 1 : 0);
    drawAnimatedButtonCircle(gr, muteX, muteY, muteW, isMuted, muteT);
    const volPosNow = vol_to_pos(vol);
    let muteLevel = "3";
    if (isMuted || volPosNow <= 0.01) muteLevel = "0";
    else if (volPosNow < 0.35) muteLevel = "1";
    else if (volPosNow < 0.70) muteLevel = "2";
    draw_vec_icon_with_hover(gr, muteX, muteY, muteW, muteH, "mute", muteT, muteLevel);
    const trackBgCol = uiTheme.sliderBg || RGB(55, 58, 64);
    const rBar = CTRL_SETTINGS.volBarRadius;
    gr.FillRoundRect(vol_rect.x, vol_rect.y, vol_rect.w, vol_rect.h, rBar, rBar, trackBgCol);
    const fillW = Math.round(vol_rect.w * vol_to_pos(vol));
    const trackFillCol = isMuted ? CTRL_SETTINGS.volMutedTrackCol : (uiTheme.sliderFill || uiTheme.accent);
    if (fillW > 0) {
        gr.FillRoundRect(vol_rect.x, vol_rect.y, fillW, vol_rect.h, rBar, rBar, trackFillCol);
    }
    const ks = CTRL_SETTINGS.volKnobSize;
    const halfKs = Math.round(ks / 2);
    const knobCol = isMuted ? CTRL_SETTINGS.volMutedKnobCol : uiTheme.accent;
    const knobBmp = getSmoothCircle(ks, knobCol, RGB(255, 255, 255), CTRL_SETTINGS.volKnobBorder);
    gr.DrawImage(knobBmp, vol_rect.x + fillW - halfKs, vol_rect.y + Math.round(vol_rect.h / 2) - halfKs, ks, ks, 0, 0, knobBmp.Width, knobBmp.Height);
    const dbText = isMuted ? "Mute" : vol.toFixed(1) + " dB";
    gr.GdiDrawText(dbText, fontVol, uiTheme.text, vol_rect.x + vol_rect.w + 8, mute_rect.y, CTRL_SETTINGS.dbTextWidth, mute_rect.h, DT_RIGHT | DT_VCENTER | DT_SINGLELINE);
    for (let i = 0; i < buttons.length; i++) {
        const b = buttons[i];
        const isPressed = (pressed_id === b.id);
        const t = (hoverLevels[b.id] || 0.0) * (isPressed ? 0.65 : 1.0);
        const pScale = isPressed ? 0.91 : 1.0;
        const bw = Math.round(b.w * pScale);
        const bh = Math.round(b.h * pScale);
        const bx = b.x + Math.floor((b.w - bw) / 2);
        const by = b.y + Math.floor((b.h - bh) / 2) + (isPressed ? 1 : 0);
        let isActive = b.active || false;
        if (b.id === "play" && fb.IsPlaying && !fb.IsPaused)
            isActive = true;
        if (b.id === "pause" && fb.IsPaused)
            isActive = true;
        drawAnimatedButtonCircle(gr, bx, by, bw, isActive, t);
        if (b.id === "palette") {
            const dynG = get_ctrl_adaptive_btn_colors();
            const baseGear = getSmoothGear(bw, dynG.iconIdle);
            if (t > 0.01) {
                const hoverAlpha = Math.round(255 * Math.min(1, t));
                const baseAlpha = 255 - hoverAlpha;
                if (baseAlpha > 0) {
                    gr.DrawImage(baseGear, bx, by, bw, bh, 0, 0, baseGear.Width, baseGear.Height, 0, baseAlpha);
                }
                const hoverGear = getSmoothGear(bw, dynG.iconHover);
                gr.DrawImage(hoverGear, bx, by, bw, bh, 0, 0, hoverGear.Width, hoverGear.Height, 0, hoverAlpha);
            } else {
                gr.DrawImage(baseGear, bx, by, bw, bh, 0, 0, baseGear.Width, baseGear.Height, 0, 255);
            }
        } else if (b.id === "repeat") {
            const dynR = get_ctrl_adaptive_btn_colors();
            const ordNow = plman.PlaybackOrder;
            const repMode = (ordNow === 1 || ordNow === 2) ? ordNow : 0;
            const baseRep = getSmoothRepeatIcon(bw, dynR.iconIdle, repMode);
            if (t > 0.01) {
                const hoverAlpha = Math.round(255 * Math.min(1, t));
                const baseAlpha = 255 - hoverAlpha;
                if (baseAlpha > 0) {
                    gr.DrawImage(baseRep, bx, by, bw, bh, 0, 0, baseRep.Width, baseRep.Height, 0, baseAlpha);
                }
                const hoverRep = getSmoothRepeatIcon(bw, dynR.iconHover, repMode);
                gr.DrawImage(hoverRep, bx, by, bw, bh, 0, 0, hoverRep.Width, hoverRep.Height, 0, hoverAlpha);
            } else {
                gr.DrawImage(baseRep, bx, by, bw, bh, 0, 0, baseRep.Width, baseRep.Height, 0, 255);
            }
        }
        else if (b.vecKind) {
            const extraSt = (b.vecKind === "shuffle") ? (b.active ? "1" : "0") : "";
            draw_vec_icon_with_hover(gr, bx, by, bw, bh, b.vecKind, t, extraSt);
            if (b.id === "shuffle" && megaShuffleActive) {
                const badgeD = Math.max(6, Math.round(bw * 0.30));
                const badgeX = bx + bw - badgeD;
                const badgeY = by;
                const badgeBmp = getSmoothCircle(badgeD, uiTheme.accent, resolveBtnColor(CTRL_SETTINGS.btnIdleBg), 1.0);
                gr.DrawImage(badgeBmp, badgeX, badgeY, badgeD, badgeD, 0, 0, badgeBmp.Width, badgeBmp.Height);
            }
        }
        else {
            draw_button_icon_with_hover(gr, b.img, bx, by, bw, bh, t, pScale);
            if ((b.id === "shuffle" || b.id === "vec_shuffle") && megaShuffleActive) {
                const badgeD = Math.max(6, Math.round(bw * 0.30));
                const badgeX = bx + bw - badgeD;
                const badgeY = by;
                const badgeBmp = getSmoothCircle(badgeD, uiTheme.accent, resolveBtnColor(CTRL_SETTINGS.btnIdleBg), 1.0);
                gr.DrawImage(badgeBmp, badgeX, badgeY, badgeD, badgeD, 0, 0, badgeBmp.Width, badgeBmp.Height);
            }
        }
    }
    if (typeof dbg_paint_end === "function") dbg_paint_end();
}
function set_vol_by_x(x) {
    if (vol_rect.w <= 0)
        return;
    const ratio = Math.max(0, Math.min(1, (x - vol_rect.x) / vol_rect.w));
    const newVol = pos_to_vol(ratio);
    fb.Volume = newVol;
    if (newVol > -99.9)
        saved_vol = newVol;
    window.Repaint();
}
function hit_test(x, y) {
    const mdx = x - mute_rect.cx;
    const mdy = y - mute_rect.cy;
    if (mdx * mdx + mdy * mdy <= mute_rect.r * mute_rect.r)
        return "mute";
    for (let i = 0; i < buttons.length; i++) {
        const b = buttons[i];
        const dx = x - b.cx;
        const dy = y - b.cy;
        if (dx * dx + dy * dy <= b.r * b.r)
            return b.id;
    }
    return "";
}
function on_mouse_lbtn_down(x, y) {
    if (typeof dbg_mark_user_click === "function") dbg_mark_user_click();
    if (x >= vol_rect.x - 6 && x <= vol_rect.x + vol_rect.w + 6 &&
        y >= vol_rect.y - 8 && y <= vol_rect.y + vol_rect.h + 8) {
        is_dragging_vol = true;
        set_vol_by_x(x);
        return;
    }
    const id = hit_test(x, y);
    if (id === "mute") {
        pressed_id = "mute";
        toggle_mute();
        window.Repaint();
        return;
    }
    for (let i = 0; i < buttons.length; i++) {
        if (buttons[i].id === id) {
            if (id !== "palette") {
                pressed_id = id;
            }
            buttons[i].action();
            window.Repaint();
            return;
        }
    }
}
function on_mouse_rbtn_up(x, y) {
    if (typeof dbg_mark_user_click === "function") dbg_mark_user_click();
    if (utils.IsKeyPressed(VK_SHIFT))
        return false;
    return true;
}
function on_mouse_move(x, y) {
    if (is_dragging_vol) {
        set_vol_by_x(x);
        return;
    }
    const id = hit_test(x, y);
    if (pressed_id !== "" && id !== pressed_id) {
        pressed_id = "";
        window.Repaint();
    }
    if (id !== hover_id) {
        hover_id = id;
        ensure_hover_anim();
    }
}
function on_mouse_lbtn_up() {
    is_dragging_vol = false;
    if (pressed_id !== "") {
        pressed_id = "";
        window.Repaint();
    }
}
function on_mouse_leave() {
    if (hover_id !== "") {
        hover_id = "";
        ensure_hover_anim();
    }
    pressed_id = "";
    is_dragging_vol = false;
}
function on_mouse_wheel(step) {
    if (step > 0)
        fb.VolumeUp();
    else
        fb.VolumeDown();
    if (fb.Volume > -99.9)
        saved_vol = fb.Volume;
    window.Repaint();
}
function on_volume_change(val) {
    if (val > -99.9)
        saved_vol = val;
    window.Repaint();
}

function on_playback_new_track() {
    if (megaShuffleActive && !megaShuffleBusy && (Date.now() - lastManualSwitchMs) > 1200) {
        window.SetTimeout(function () {
            if (megaShuffleActive && !megaShuffleBusy) {
                play_random_mega_track();
            }
        }, 10);
        return;
    }
    window.Repaint();
}

function on_playback_stop(reason) {
    if (megaShuffleActive && !megaShuffleBusy && reason === 1) {
        window.SetTimeout(function () {
            if (megaShuffleActive && !fb.IsPlaying) {
                play_random_mega_track();
            }
        }, 30);
    }
    window.Repaint();
}
function on_playback_pause() {
    window.Repaint();
}
function on_playback_order_changed() {
    build_layout();
    window.Repaint();
}
function on_main_menu(index) {
    build_layout();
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
    build_layout();
}
function on_focus(is_focused) {
    if (typeof dbg_trace_focus === "function") dbg_trace_focus(is_focused);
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
            const isAdaptiveTick = Boolean(parsed._isAdaptiveTick || parsed._isColorPreview);
            delete parsed._isAdaptiveTick;
            delete parsed._isColorPreview;
            uiTheme = Object.assign(uiTheme, parsed);
            if (!isAdaptiveTick) {
                window._ctrlManualPalette = {
                    bg: uiTheme.bg,
                    text: uiTheme.text,
                    accent: uiTheme.accent,
                    sliderFill: uiTheme.sliderFill,
                    sliderBg: uiTheme.sliderBg,
                    selText: uiTheme.selText,
                    btnBg: uiTheme.btnBg || 0,
                    btnIcon: uiTheme.btnIcon || 0
                };
            }
            if (parsed._forceReloadEffect && typeof invalidate_effect_cache === "function") {
                invalidate_effect_cache(uiTheme.effect);
                delete uiTheme._forceReloadEffect;
            }
            if (typeof set_active_language === "function" && uiTheme.lang) {
                set_active_language(uiTheme.lang);
            }
            clear_ctrl_shape_caches();
            rebuild_ctrl_fonts();
            reset_matte_cache();
            window.Repaint();
        } catch (e) { }
    } else if (name === "colors_modal_state") {
        isColorsModalOpen = (info === "1");
    } else if (name === "modal_closed") {
        isModalOpenInPlaylist = false;
        isColorsModalOpen = false;
    } else if (name === "modal_opened" || name === "open_podcast_chapters" || name === "open_eq_presets" || name === "open_track_info_modal") {
        isModalOpenInPlaylist = true;
    } else if (name === "manual_track_switch") {
        lastManualSwitchMs = Date.now();
    } else if (name === "confirm_dialog_result" && info === "ctrl_reset_theme") {
        execute_reset_theme();
    }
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
function on_script_unload() {
    if (hoverAnimTimer) {
        window.ClearInterval(hoverAnimTimer);
        hoverAnimTimer = null;
    }
    for (const k in circleCache) {
        if (circleCache[k]) {
            try {
                circleCache[k].Dispose();
            } catch (e) { }
        }
    }
    for (const k in gearCache) {
        if (gearCache[k]) {
            try {
                gearCache[k].Dispose();
            } catch (e) { }
        }
    }
    for (const k in repeatIconCache) {
        if (repeatIconCache[k]) {
            try {
                repeatIconCache[k].Dispose();
            } catch (e) { }
        }
    }
    for (const k in ctrlVecIconCache) {
        if (ctrlVecIconCache[k]) {
            try {
                ctrlVecIconCache[k].Dispose();
            } catch (e) { }
        }
    }
    reset_matte_cache(true);
}
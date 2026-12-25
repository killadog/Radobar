var PANEL_ROLE = "pl";
var _bsChar = String.fromCharCode(92);
var _fbRoot = (fb.FoobarPath || "").split("/").join(_bsChar).replace(/\\+$/, "");
include(_fbRoot + _bsChar + "Data" + _bsChar + "js" + _bsChar + "common.js");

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
    podcastDimText: 0.68,       // Яркость прослушанных выпусков подкастов: от 0.1 до 1.0
    missingDimText: 0.62,       // Яркость недоступных (пропавших) файлов: от 0.1 до 1.0
    metaDimText: 0.76,          // Яркость второстепенных тегов (альбом и год): от 0.1 до 1.0 (1.0 — как артист/трек)
    hoverMarquee: true,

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
    chapBackdropAlpha: 0,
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

include(_fbRoot + BS + "Data" + BS + "js" + BS + "pl_modals.js");

let font = gdi.Font(PL_SETTINGS.fontFamily, PL_SETTINGS.fontSize, 0);
let bold = gdi.Font(PL_SETTINGS.fontFamily, PL_SETTINGS.fontSize, 0);

const smoothPillCache = {};
const smoothPillKeys = new Array();
const MAX_SMOOTH_PILL_CACHE = 24;

function clear_smooth_pill_cache() {
    for (const k in smoothPillCache) {
        if (smoothPillCache.hasOwnProperty(k)) {
            const bmp = Object.getOwnPropertyDescriptor(smoothPillCache, k).value;
            if (bmp && typeof bmp.Dispose === "function") {
                try {
                    bmp.Dispose();
                } catch (e) { }
            }
            Reflect.deleteProperty(smoothPillCache, k);
        }
    }
    smoothPillKeys.length = 0;
}

function get_smooth_pill(w, h, radius, fillCol, borderCol, borderWidth) {
    const bw = borderWidth || 0;
    const bCol = borderCol || 0;
    const key = w + "-" + h + "-" + radius + "-" + (fillCol >>> 0) + "-" + (bCol >>> 0) + "-" + bw;
    let cached = Object.prototype.hasOwnProperty.call(smoothPillCache, key)
        ? Object.getOwnPropertyDescriptor(smoothPillCache, key).value
        : null;
    if (!cached) {
        if (smoothPillKeys.length >= MAX_SMOOTH_PILL_CACHE) {
            const oldestKey = smoothPillKeys.shift();
            if (oldestKey && Object.prototype.hasOwnProperty.call(smoothPillCache, oldestKey)) {
                const oldBmp = Object.getOwnPropertyDescriptor(smoothPillCache, oldestKey).value;
                if (oldBmp && typeof oldBmp.Dispose === "function") {
                    try {
                        oldBmp.Dispose();
                    } catch (e) { }
                }
                Reflect.deleteProperty(smoothPillCache, oldestKey);
            }
        }
        const scale = (w > 260 || h > 80) ? 2 : 4;
        const bigW = w * scale;
        const bigH = h * scale;
        const bmp = gdi.CreateImage(bigW, bigH);
        const g = bmp.GetGraphics();
        g.SetSmoothingMode(4);

        const shift = (scale === 4) ? -2 : -1;
        const padEdge = (scale === 4) ? 2 : 1;
        const rOuter = radius * scale;

        if (bw > 0 && bCol !== 0) {
            const sbw = bw * scale;
            const rInner = Math.max(1, rOuter - sbw);
            g.FillRoundRect(padEdge + shift, padEdge + shift, bigW - padEdge * 2, bigH - padEdge * 2, rOuter, rOuter, bCol);
            g.FillRoundRect(padEdge + sbw + shift, padEdge + sbw + shift, bigW - (padEdge + sbw) * 2, bigH - (padEdge + sbw) * 2, rInner, rInner, fillCol);
        } else {
            g.FillRoundRect(padEdge + shift, padEdge + shift, bigW - padEdge * 2, bigH - padEdge * 2, rOuter, rOuter, fillCol);
        }

        bmp.ReleaseGraphics(g);
        Object.defineProperty(smoothPillCache, key, {
            value: bmp,
            writable: true,
            enumerable: true,
            configurable: true
        });
        smoothPillKeys.push(key);
        cached = bmp;
    }
    return cached;
}

function draw_smooth_pill(gr, x, y, w, h, radius, fillCol, borderCol, borderWidth) {
    if (w <= 0 || h <= 0)
        return;
    gr.SetInterpolationMode(7);
    const bmp = get_smooth_pill(w, h, radius, fillCol, borderCol, borderWidth);
    gr.DrawImage(bmp, x, y, w, h, 0, 0, bmp.Width, bmp.Height);
}

function draw_modal_shadow(gr, x, y, w, h, radius) {
    const isLight = (typeof is_dark_color === "function" && typeof uiTheme !== "undefined" && uiTheme)
        ? !is_dark_color(uiTheme.bg)
        : false;
    const layers = isLight
        ? [
            { pad: 4, dy: 2, a: 0x0A, r: radius + 3 },
            { pad: 2, dy: 1, a: 0x10, r: radius + 2 },
            { pad: 1, dy: 1, a: 0x16, r: radius + 1 }
        ]
        : [
            { pad: 4, dy: 2, a: 0x18, r: radius + 3 },
            { pad: 2, dy: 1, a: 0x24, r: radius + 2 },
            { pad: 1, dy: 1, a: 0x30, r: radius + 1 }
        ];
    for (let i = 0; i < layers.length; i++) {
        const l = layers[i];
        const col = ((l.a << 24) | 0x000000) >>> 0;
        draw_smooth_pill(gr, x - l.pad, y - l.pad + l.dy, w + l.pad * 2, h + l.pad * 2, l.r, col);
    }
}

let uiTheme = load_theme();
if (typeof set_active_language === "function") {
    set_active_language(uiTheme.lang || "en");
}

function rebuild_pl_fonts() {
    const fam = uiTheme.fontFamily || PL_SETTINGS.fontFamily;
    const sz = uiTheme.fontSize || PL_SETTINGS.fontSize;
    if (font && typeof font.Dispose === "function") { try { font.Dispose(); } catch (e) { } }
    if (bold && typeof bold.Dispose === "function") { try { bold.Dispose(); } catch (e) { } }
    font = gdi.Font(fam, sz, 0);
    bold = gdi.Font(fam, sz, 0);
}

rebuild_pl_fonts();

let imgCache = {}, pendingCovers = {}, stationNameCache = load_radio_names_map();

function save_station_names_cache() {
    save_radio_names_map(stationNameCache);
}

function rename_radio_station_row(r) {
    if (r < 0 || r >= rows.length)
        return;
    const targetRow = rows.at(r);
    if (!targetRow || !targetRow.isRadio)
        return;
    const link = targetRow.handle.Path;
    const entry = get_radio_station_entry(stationNameCache, link);
    const curName = entry.name || String(targetRow.left || "");
    open_input_dialog({
        title: L("pl_rename_station_title"),
        prompt: L("pl_rename_station_prompt"),
        value: curName,
        meta: link
    }, function (res, stationUrl) {
        const cleanName = String(res || "").trim();
        if (cleanName !== "" && stationUrl) {
            Object.defineProperty(stationNameCache, stationUrl, {
                value: {
                    name: cleanName,
                    manual: true
                },
                writable: true,
                enumerable: true,
                configurable: true
            });
            save_station_names_cache();
            clear_img_cache();
            refresh();
            window.NotifyOthers("radio_names_changed", stationUrl);
        }
    });
}

function clear_img_cache() {
    for (const k in imgCache) {
        if (Object.prototype.hasOwnProperty.call(imgCache, k)) {
            const img = Object.getOwnPropertyDescriptor(imgCache, k).value;
            if (img && typeof img.Dispose === "function") {
                try {
                    img.Dispose();
                } catch (e) { }
            }
            Reflect.deleteProperty(imgCache, k);
        }
    }
    pendingCovers = {};
}


let customLocks = load_playlist_locks();
function is_pl_locked(idx) {
    return is_playlist_locked(idx, customLocks);
}

var _lb = String.fromCharCode(91);
var _rb = String.fromCharCode(93);
const tfLeftLocal = fb.TitleFormat(_lb + '%artist% · ' + _rb + _lb + '%album% · ' + _rb + '%title%' + _lb + ' · $year(%date%)' + _rb);
const tfSegArtist = fb.TitleFormat(_lb + '%artist%' + _rb);
const tfSegAlbum = fb.TitleFormat(_lb + '%album%' + _rb);
const tfSegTitle = fb.TitleFormat('%title%');
const tfSegYear = fb.TitleFormat(_lb + '$year(%date%)' + _rb);
const tfLeftRadio = fb.TitleFormat('$if2(%stream_name%,%title%)');
const tfRight = fb.TitleFormat('%length%');
const tfSearchLocal = fb.TitleFormat('$if2(%artist% %title%,%filename%)');
const tfSearchLocalSep = fb.TitleFormat('$if2(%artist% \u00B7 %title%,%filename%)');
const tfPlInfoArtist = fb.TitleFormat("[%artist%]");
const tfPlInfoTitle = fb.TitleFormat("[%title%]");
const tfPlInfoAlbum = fb.TitleFormat("[%album%]");
const tfPlInfoDate = fb.TitleFormat("[$year(%date%)]");
const tfPlInfoLyrics = fb.TitleFormat("$if3(%lyrics%,%unsynced lyrics%,%synced lyrics%)");
const SORT_PATTERN = "%album artist% | $if(%album%,$trim($cut(%album%,$sub(if3(strstr(%album%,' - '),$strstr(%album%,' ('),$strstr(%album%,' " + _lb + "'),add(len(%album%),1)),1))),%title%) | %discnumber% | %tracknumber% | %title%";

function get_row_h() {
    const sz = uiTheme.fontSize || PL_SETTINGS.fontSize;
    return Math.max(PL_SETTINGS.rowHeight, sz * 2 + 10);
}
let allRows = new Array();
let rows = new Array(), scrollY = 0, targetScrollY = 0, scrollTimer = null, lastScrollAnimTime = 0, anchor = -1, dropRow = -1, downAt = null;
let hoverRow = -1;
let plLastPaintReason = "init";

function get_search_top_offset() {
    return (typeof plSearchOpen !== "undefined" && plSearchOpen) ? get_pl_search_rect(window.Width).topOffset : 0;
}

function apply_playlist_search_filter(keepScroll, restoreFocus) {
    clear_pl_marquee_bmp();
    const qRaw = (typeof plSearchQuery === "string") ? plSearchQuery.trim().toLowerCase() : "";
    if (!qRaw) {
        rows = allRows.slice();
    } else {
        const tokens = qRaw.split(/\s+/);
        const filtered = new Array();
        for (let i = 0; i < allRows.length; i++) {
            const item = allRows.at(i);
            const hay = item.searchHaystack || "";
            let ok = true;
            for (let t = 0; t < tokens.length; t++) {
                if (hay.indexOf(tokens[t]) < 0) {
                    ok = false;
                    break;
                }
            }
            if (ok) {
                filtered.push(item);
            }
        }
        rows = filtered;
    }
    if (!keepScroll) {
        scrollY = 0;
        targetScrollY = 0;
    }
    clamp_scroll();
    if (restoreFocus && typeof focus_playing_or_last_track === "function") {
        focus_playing_or_last_track(false);
    }
}

let plMarqueeRow = -1;
let plMarqueeOffset = 0;
let plMarqueeMaxOffset = 0;
let plMarqueeDir = 1;
let plMarqueePauseUntil = 0;
let plMarqueeLastTick = 0;
let plMarqueeTimer = null;
let plMarqueeDelayTimer = null;
let plMarqueeBmp = null;
let plMarqueeBmpKey = "";


function clear_pl_marquee_bmp() {
    if (plMarqueeBmp && typeof plMarqueeBmp.Dispose === "function") {
        try {
            plMarqueeBmp.Dispose();
        } catch (e) { }
    }
    plMarqueeBmp = null;
    plMarqueeBmpKey = "";
}

let plFontSig = "";

function draw_row_segments_line(gr, segments, fontObj, mainCol, subCol, x, y, maxW, rowH, useEllipsis) {
    let curX = x;
    const rightLimit = x + maxW;
    const flags = 0x4 | 0x20 | 0x800;
    const curFontSig = (uiTheme.fontFamily || "") + "_" + (uiTheme.fontSize || 13);
    for (let s = 0; s < segments.length; s++) {
        const seg = segments.at(s);
        if (!seg || !seg.t)
            continue;
        const availW = rightLimit - curX;
        if (availW <= 0)
            break;
        const col = seg.col !== undefined ? seg.col : (seg.hi ? mainCol : subCol);
        if (seg.w === undefined || seg.fSig !== curFontSig) {
            seg.w = Math.ceil(gr.CalcTextWidth(seg.t, fontObj));
            seg.fSig = curFontSig;
        }
        const segW = seg.w;
        if (!useEllipsis || curX + segW <= rightLimit) {
            gr.GdiDrawText(seg.t, fontObj, col, curX, y, Math.max(segW + 4, availW), rowH, flags);
            curX += segW;
        } else {
            gr.GdiDrawText(seg.t, fontObj, col, curX, y, availW, rowH, flags | 0x8000);
            break;
        }
    }
}

function get_pl_marquee_bmp(text, segments, fontObj, mainCol, subCol, fullW, rowH) {
    const firstCol = (segments && segments.length > 0 && segments.at(0).col !== undefined) ? (segments.at(0).col >>> 0) : 0;
    const key = text + "|" + (mainCol >>> 0) + "|" + (subCol >>> 0) + "|" + firstCol + "|" + fullW + "|" + rowH + "|" + (uiTheme.fontFamily || "") + "|" + (uiTheme.fontSize || 13);
    if (plMarqueeBmp && plMarqueeBmpKey === key) {
        return plMarqueeBmp;
    }
    clear_pl_marquee_bmp();
    const bmpW = Math.max(1, fullW + 12);
    const bmpH = Math.max(1, rowH);
    const bmp = gdi.CreateImage(bmpW, bmpH);
    const cg = bmp.GetGraphics();
    if (segments && segments.length > 0) {
        draw_row_segments_line(cg, segments, fontObj, mainCol, subCol, 0, 0, bmpW, bmpH, false);
    } else {
        cg.GdiDrawText(text, fontObj, mainCol, 0, 0, bmpW, bmpH, 0x4 | 0x20);
    }
    bmp.ReleaseGraphics(cg);
    plMarqueeBmp = bmp;
    plMarqueeBmpKey = key;
    return plMarqueeBmp;
}

function stop_pl_marquee() {
    if (plMarqueeDelayTimer) {
        window.ClearTimeout(plMarqueeDelayTimer);
        plMarqueeDelayTimer = null;
    }
    if (plMarqueeTimer) {
        window.ClearInterval(plMarqueeTimer);
        plMarqueeTimer = null;
    }
    clear_pl_marquee_bmp();
    plMarqueeRow = -1;
    plMarqueeOffset = 0;
    plMarqueeMaxOffset = 0;
    plMarqueeDir = 1;
    plMarqueePauseUntil = 0;
}

function repaint_pl_row(rowIdx) {
    if (rowIdx < 0)
        return;
    const curRowH = get_row_h();
    const ry = Math.round(rowIdx * curRowH - scrollY);
    if (ry + curRowH <= 0 || ry >= window.Height)
        return;
    const drawY = Math.max(0, ry);
    const drawH = Math.min(window.Height - drawY, ry + curRowH - drawY);
    if (drawH <= 0)
        return;
    if (typeof window.RepaintRect === "function") {
        const bounds = get_center_bounds();
        window.RepaintRect(bounds.sx, drawY, bounds.cw, drawH);
    } else {
        window.Repaint();
    }
}

function update_pl_marquee_target(rowIdx) {
    if (rowIdx === plMarqueeRow)
        return;
    const prevRow = plMarqueeRow;
    stop_pl_marquee();
    if (prevRow >= 0) {
        repaint_pl_row(prevRow);
    }
    if (!PL_SETTINGS.hoverMarquee)
        return;
    if (rowIdx < 0 || rowIdx >= rows.length)
        return;
    plMarqueeRow = rowIdx;
    plMarqueeOffset = 0;
    plMarqueeDir = 1;
    plMarqueeDelayTimer = window.SetTimeout(function () {
        plMarqueeDelayTimer = null;
        if (plMarqueeRow !== rowIdx || hoverRow !== rowIdx || dropRow >= 0 || sbDrag || is_any_modal_open()) {
            return;
        }
        plMarqueeLastTick = Date.now();
        plMarqueePauseUntil = plMarqueeLastTick + 250;
        plMarqueeTimer = window.SetInterval(function () {
            const now = Date.now();
            const dtSec = Math.max(0.005, Math.min(0.1, (now - plMarqueeLastTick) / 1000));
            plMarqueeLastTick = now;
            if (plMarqueeRow < 0 || plMarqueeRow !== hoverRow || dropRow >= 0 || sbDrag || is_any_modal_open()) {
                const oldRow = plMarqueeRow;
                stop_pl_marquee();
                if (oldRow >= 0)
                    repaint_pl_row(oldRow);
                return;
            }
            if (plMarqueeMaxOffset <= 0)
                return;
            if (now < plMarqueePauseUntil)
                return;
            const speedPx = 62 * dtSec;
            if (plMarqueeDir === 1) {
                plMarqueeOffset += speedPx;
                if (plMarqueeOffset >= plMarqueeMaxOffset) {
                    plMarqueeOffset = plMarqueeMaxOffset;
                    plMarqueeDir = -1;
                    plMarqueePauseUntil = now + 850;
                }
            } else {
                plMarqueeOffset -= speedPx * 1.4;
                if (plMarqueeOffset <= 0) {
                    plMarqueeOffset = 0;
                    plMarqueeDir = 1;
                    plMarqueePauseUntil = now + 750;
                }
            }
            repaint_pl_row(plMarqueeRow);
        }, 20);
    }, 350);
}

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
    if (savedIdx >= 0 && savedIdx < rows.length && rows.at(savedIdx).key === npKey) {
        return savedIdx;
    }
    for (let i = 0; i < rows.length; i++) {
        if (rows.at(i).key === npKey)
            return i;
    }
    return -1;
}
let eqPhase = 0;
let eqTimer = null;
function update_eq_timer() {
    const shouldAnimate = fb.IsPlaying && !fb.IsPaused;
    if (shouldAnimate && !eqTimer) {
        eqTimer = window.SetInterval(function () {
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
let megaShuffleMode = Boolean(window.GetProperty("MegaShuffle", false));
function get_pl_json_entry(plName) {
    if (!plName || !Object.prototype.hasOwnProperty.call(playlistLastTracks, plName))
        return null;
    return Object.getOwnPropertyDescriptor(playlistLastTracks, plName).value;
}
function is_podcast_playlist(plName) {
    const raw = get_pl_json_entry(plName);
    return Boolean(raw && typeof raw === "object" && raw.podcast === true);
}
function get_saved_entry(plName) {
    const raw = get_pl_json_entry(plName);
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
            const posObj = (lastKey && raw.positions && Object.prototype.hasOwnProperty.call(raw.positions, lastKey))
                ? Object.getOwnPropertyDescriptor(raw.positions, lastKey).value
                : null;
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
    const raw = get_pl_json_entry(plName);
    if (!raw || typeof raw !== "object" || raw.podcast !== true || !raw.positions)
        return null;
    const norm = normalize_track_key(trackKey);
    if (Object.prototype.hasOwnProperty.call(raw.positions, norm))
        return Object.getOwnPropertyDescriptor(raw.positions, norm).value;
    const keys = Object.keys(raw.positions);
    for (let i = 0; i < keys.length; i++) {
        const k = keys.at(i);
        if (normalize_track_key(k) === norm) {
            return Object.getOwnPropertyDescriptor(raw.positions, k).value;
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
    if (megaShuffleMode && customTimeSec === undefined)
        return;
    if (plIndex < 0 || itemIndex < 0)
        return;
    const list = plman.GetPlaylistItems(plIndex);
    if (itemIndex >= list.Count)
        return;
    const metadb = list.Item(itemIndex);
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
            let entry = get_pl_json_entry(plName);
            if (!entry || typeof entry !== "object") {
                entry = {
                    podcast: true,
                    lastKey: portableKey,
                    positions: {}
                };
                Object.defineProperty(playlistLastTracks, plName, {
                    value: entry,
                    writable: true,
                    enumerable: true,
                    configurable: true
                });
            }
            if (!entry.positions || typeof entry.positions !== "object") {
                entry.positions = {};
            }
            entry.podcast = true;
            entry.lastKey = portableKey;
            const existing = Object.prototype.hasOwnProperty.call(entry.positions, portableKey)
                ? Object.getOwnPropertyDescriptor(entry.positions, portableKey).value
                : {};
            const finalDur = trackLen > 0 ? trackLen : (existing.duration || 0);
            Object.defineProperty(entry.positions, portableKey, {
                value: {
                    time: completed && finalDur > 0 ? finalDur : posSec,
                    duration: finalDur,
                    completed: completed
                },
                writable: true,
                enumerable: true,
                configurable: true
            });
        } else {
            Object.defineProperty(playlistLastTracks, plName, {
                value: {
                    key: portableKey,
                    time: posSec
                },
                writable: true,
                enumerable: true,
                configurable: true
            });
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
    const curItem = list.Item(itemIndex);
    const curKey = normalize_track_key(curItem.Path, curItem.SubSong);
    if (is_podcast_playlist(plName)) {
        const pod = get_podcast_item_progress(plName, curKey);
        if (!pod)
            return;
        if (pod.completed || (pod.duration > 20 && pod.time >= pod.duration - 15)) {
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
        const h = list.Item(k);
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
    const entry = get_pl_json_entry(plName);
    if (!entry)
        return;
    if (typeof entry === "object" && entry.podcast === true) {
        if (entry.positions && typeof entry.positions === "object") {
            const keys = Object.keys(entry.positions);
            for (let i = 0; i < keys.length; i++) {
                const k = keys.at(i);
                if (normalize_track_key(k) === normTarget) {
                    Reflect.deleteProperty(entry.positions, k);
                }
            }
        }
        if (entry.lastKey && normalize_track_key(entry.lastKey) === normTarget) {
            entry.lastKey = "";
        }
    } else if (typeof entry === "object" && entry.key) {
        if (normalize_track_key(entry.key) === normTarget) {
            Reflect.deleteProperty(playlistLastTracks, plName);
        }
    } else if (typeof entry === "string") {
        if (normalize_track_key(entry) === normTarget) {
            Reflect.deleteProperty(playlistLastTracks, plName);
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
    const entry = get_pl_json_entry(plName);
    if (!entry || !entry.positions || typeof entry.positions !== "object")
        return;
    const list = plman.GetPlaylistItems(p);
    const activeKeys = {};
    for (let i = 0; i < list.Count; i++) {
        const h = list.Item(i);
        const k = normalize_track_key(h.Path, h.SubSong);
        Object.defineProperty(activeKeys, k, {
            value: true,
            writable: true,
            enumerable: true,
            configurable: true
        });
    }
    let changed = false;
    const savedKeys = Object.keys(entry.positions);
    for (let j = 0; j < savedKeys.length; j++) {
        const rawKey = savedKeys.at(j);
        const normKey = normalize_track_key(rawKey);
        if (!Object.prototype.hasOwnProperty.call(activeKeys, normKey)) {
            Reflect.deleteProperty(entry.positions, rawKey);
            changed = true;
        }
    }
    if (entry.lastKey && !Object.prototype.hasOwnProperty.call(activeKeys, normalize_track_key(entry.lastKey))) {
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
    const entry = get_pl_json_entry(plName);
    for (let i = 0; i < list.Count; i++) {
        if (plman.IsPlaylistItemSelected(p, i)) {
            if (i === activePlayIdx) {
                resetActiveTrack = true;
            }
            const h = list.Item(i);
            const k = normalize_track_key(h.Path, h.SubSong);
            if (entry && entry.positions) {
                const keys = Object.keys(entry.positions);
                for (let j = 0; j < keys.length; j++) {
                    const savedK = keys.at(j);
                    if (normalize_track_key(savedK) === k) {
                        Reflect.deleteProperty(entry.positions, savedK);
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
            const path = list.Item(i).Path;
            if (path && !is_http_url(path)) {
                return true;
            }
        }
    }
    return false;
}
function execute_delete_tracks_to_recycle_bin(p, selectedIndices, localFiles) {
    if (p < 0 || p >= plman.PlaylistCount || is_pl_locked(p))
        return;
    const activePlayIdx = get_active_playing_index(p);
    if (fb.IsPlaying && activePlayIdx >= 0 && selectedIndices.indexOf(activePlayIdx) >= 0) {
        fb.Stop();
    }
    const plName = plman.GetPlaylistName(p);
    for (let i = 0; i < localFiles.length; i++) {
        const f = localFiles.at(i);
        const key = normalize_track_key(f.path, f.subSong);
        remove_track_from_json(plName, key);
    }
    plman.UndoBackup(p);
    plman.ClearPlaylistSelection(p);
    plman.SetPlaylistSelection(p, selectedIndices, true);
    plman.RemovePlaylistSelection(p, false);
    refresh();
    window.SetTimeout(function () {
        for (let i = 0; i < localFiles.length; i++) {
            const f = localFiles.at(i);
            send_file_to_recycle_bin(f.path);
        }
        window.SetTimeout(function () {
            const stillExists = new Array();
            for (let j = 0; j < localFiles.length; j++) {
                const f = localFiles.at(j);
                if (f.path && utils.IsFile(f.path)) {
                    stillExists.push(f.path);
                }
            }
            if (stillExists.length > 0) {
                const shortNames = new Array();
                for (let k = 0; k < Math.min(5, stillExists.length); k++) {
                    const sp = stillExists.at(k);
                    shortNames.push(sp.slice(sp.lastIndexOf(BS) + 1));
                }
                const moreTxt = stillExists.length > 5 ? L("del_perm_more", stillExists.length - 5) : "";
                open_confirm_dialog({
                    title: L("del_perm_title"),
                    message: L("del_perm_prompt", shortNames.join("\n") + moreTxt)
                }, function () {
                    const fso = new ActiveXObject("Scripting.FileSystemObject");
                    const failedFiles = new Array();
                    for (let k = 0; k < stillExists.length; k++) {
                        const targetPath = stillExists.at(k);
                        try {
                            if (fso.FileExists(targetPath)) {
                                fso.DeleteFile(targetPath, true);
                            }
                        } catch (delErr) {
                            failedFiles.push(targetPath.slice(targetPath.lastIndexOf(BS) + 1));
                        }
                    }
                    if (failedFiles.length > 0) {
                        try {
                            const wshErr = new ActiveXObject("WScript.Shell");
                            wshErr.Popup(L("del_err_msg", failedFiles.slice(0, 5).join("\n")), 0, L("del_err_title"), 16);
                        } catch (e) { }
                    }
                });
            }
        }, 1400);
    }, 200);
}
function request_remove_selected_tracks(p) {
    if (p < 0 || p >= plman.PlaylistCount || is_pl_locked(p))
        return;
    const sel = plman.GetPlaylistSelectedItems(p);
    if (sel.Count === 0)
        return;
    let confirmMsg = "";
    if (sel.Count === 1) {
        let trackTitle = "";
        for (let i = 0; i < rows.length; i++) {
            if (plman.IsPlaylistItemSelected(p, i)) {
                trackTitle = String(rows.at(i).left || "");
                break;
            }
        }
        if (!trackTitle) {
            trackTitle = tfLeftLocal.EvalWithMetadb(sel.Item(0));
        }
        confirmMsg = L("pl_rem_confirm_one", trackTitle);
    } else {
        confirmMsg = L("pl_rem_confirm_many", sel.Count);
    }
    open_confirm_dialog({
        title: L("pl_rem_confirm_title"),
        message: confirmMsg
    }, function () {
        if (p < 0 || p >= plman.PlaylistCount || is_pl_locked(p))
            return;
        plman.UndoBackup(p);
        plman.RemovePlaylistSelection(p, false);
    });
}
function get_missing_row_indices() {
    const indices = new Array();
    for (let i = 0; i < rows.length; i++) {
        if (rows.at(i).isMissing) {
            indices.push(i);
        }
    }
    return indices;
}
function request_remove_missing_tracks(p) {
    if (p < 0 || p >= plman.PlaylistCount || is_pl_locked(p))
        return;
    const missingIndices = get_missing_row_indices();
    if (missingIndices.length === 0)
        return;
    open_confirm_dialog({
        title: L("pl_rem_missing_title"),
        message: L("pl_rem_missing_msg", missingIndices.length)
    }, function () {
        if (p < 0 || p >= plman.PlaylistCount || is_pl_locked(p))
            return;
        const curMissing = get_missing_row_indices();
        if (curMissing.length === 0)
            return;
        const plName = plman.GetPlaylistName(p);
        for (let i = 0; i < curMissing.length; i++) {
            const idx = curMissing.at(i);
            if (idx >= 0 && idx < rows.length) {
                remove_track_from_json(plName, rows.at(idx).key);
            }
        }
        plman.UndoBackup(p);
        plman.ClearPlaylistSelection(p);
        plman.SetPlaylistSelection(p, curMissing, true);
        plman.RemovePlaylistSelection(p, false);
    });
}
function delete_selected_tracks_to_recycle_bin(p) {
    if (p < 0 || p >= plman.PlaylistCount || is_pl_locked(p))
        return;
    const list = plman.GetPlaylistItems(p);
    const selectedIndices = new Array();
    const localFiles = new Array();
    for (let i = 0; i < list.Count; i++) {
        if (plman.IsPlaylistItemSelected(p, i)) {
            selectedIndices.push(i);
            const path = list.Item(i).Path;
            if (path && !is_http_url(path)) {
                localFiles.push({
                    idx: i,
                    path: normalize_fs_path(path),
                    subSong: list.Item(i).SubSong
                });
            }
        }
    }
    if (selectedIndices.length === 0 || localFiles.length === 0)
        return;
    let confirmMsg = "";
    if (localFiles.length === 1) {
        const firstFile = localFiles.at(0);
        const firstPath = String(firstFile.path || "");
        const shortName = firstPath.slice(firstPath.lastIndexOf(BS) + 1);
        confirmMsg = L("del_confirm_one", shortName);
    } else {
        confirmMsg = L("del_confirm_many", localFiles.length);
    }
    open_confirm_dialog({
        title: L("del_confirm_title"),
        message: confirmMsg
    }, function () {
        execute_delete_tracks_to_recycle_bin(p, selectedIndices, localFiles);
    });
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
        if (is_pl_locked(p))
            continue;
        const items = plman.GetPlaylistItems(p);
        if (items.Count === 0)
            continue;
        let needsFix = false;
        const newLocations = new Array();
        for (let i = 0; i < items.Count; i++) {
            const h = items.Item(i);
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

function playlist() {
    return plman.ActivePlaylist;
}
function max_scroll() {
    const viewH = Math.max(40, window.Height - get_search_top_offset());
    return Math.max(0, rows.length * get_row_h() - viewH);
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
            rng = new Array();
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
    const topOff = get_search_top_offset();
    if (y < topOff)
        return -1;
    const r = Math.floor((y - topOff + scrollY) / get_row_h());
    return r >= 0 && r < rows.length ? r : -1;
}

let lastSbWakeTime = 0;
let lastHoverRepaintTime = 0;
let hoverRepaintTimer = null;

function start_sb_fade_timer() {
    if (sbFadeTimer) return;
    const step = PL_SETTINGS.sbFadeSpeed * 2.2;
    sbFadeTimer = window.SetInterval(function () {
        const diff = sbTargetOpacity - sbOpacity;
        if (Math.abs(diff) <= step) {
            sbOpacity = sbTargetOpacity;
            window.ClearInterval(sbFadeTimer);
            sbFadeTimer = null;
        } else {
            sbOpacity += diff > 0 ? step : -step;
        }
        const sbCur = get_scrollbar_rect();
        if (sbCur && typeof window.RepaintRect === "function") {
            window.RepaintRect(sbCur.x - 2, sbCur.y - 2, sbCur.w + 4, sbCur.h + 4);
        } else {
            window.Repaint();
        }
    }, 40);
}

function wake_scrollbar() {
    if (!PL_SETTINGS.sbAutoHide)
        return;
    sbTargetOpacity = 1.0;
    if (sbOpacity < 0.99) {
        start_sb_fade_timer();
    }
    if (sbHideTimeout) {
        window.ClearTimeout(sbHideTimeout);
        sbHideTimeout = null;
    }
    if (!sbDrag && !sbHover) {
        sbHideTimeout = window.SetTimeout(function () {
            sbHideTimeout = null;
            sbTargetOpacity = 0.0;
            start_sb_fade_timer();
        }, PL_SETTINGS.sbHideDelayMs);
    }
}

function start_smooth_scroll() {
    wake_scrollbar();
    if (scrollTimer)
        return;
    lastScrollAnimTime = Date.now();
    scrollTimer = window.SetInterval(function () {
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
    const isLargeJump = Math.abs(targetScrollY - scrollY) > window.Height * 2.5;
    if (smooth && !isLargeJump) {
        start_smooth_scroll();
    } else {
        if (scrollTimer) {
            window.ClearInterval(scrollTimer);
            scrollTimer = null;
        }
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
        dragScrollTimer = window.SetInterval(function () {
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
    if (!forceSave && curSec % 12 !== 0)
        return;
    lastTimeSaveSec = curSec;
    const plIndex = playing.PlaylistIndex;
    const itemIndex = playing.PlaylistItemIndex;
    const plName = plman.GetPlaylistName(plIndex);
    const isPod = is_podcast_playlist(plName);
    const completedFlag = Boolean(isCompleted || (isPod && totalSec > 20 && curSec >= totalSec - 15));
    if (completedFlag) {
        remember_track(plIndex, itemIndex, totalSec, totalSec, true);
    } else if (curSec >= PL_SETTINGS.resumeMinSec) {
        remember_track(plIndex, itemIndex, curSec, totalSec, false);
    }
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
    const clean = String(rawTitle).trim();
    if (!clean)
        return null;
    const key = 'radio:' + clean.toLowerCase();
    if (Object.prototype.hasOwnProperty.call(imgCache, key))
        return Object.getOwnPropertyDescriptor(imgCache, key).value;
    const now = Date.now();
    if (Object.prototype.hasOwnProperty.call(pendingCovers, key)) {
        const lastTry = Object.getOwnPropertyDescriptor(pendingCovers, key).value;
        if (now - lastTry < 20000)
            return null;
    }
    Object.defineProperty(pendingCovers, key, {
        value: now,
        writable: true,
        enumerable: true,
        configurable: true
    });
    const coverPath = find_radio_cover_file(clean);
    if (coverPath) {
        const raw = gdi.Image(coverPath);
        if (raw) {
            const thumb = makeThumb(raw);
            Object.defineProperty(imgCache, key, {
                value: thumb,
                writable: true,
                enumerable: true,
                configurable: true
            });
            Reflect.deleteProperty(pendingCovers, key);
            return thumb;
        }
    }
    return null;
}

function fetchTrackArt(trackHandle, preUid) {
    const uid = preUid || ('art:' + trackHandle.Path.toLowerCase() + ':' + trackHandle.SubSong);
    if (uid in imgCache) {
        return imgCache[uid];
    }
    if (!(uid in pendingCovers)) {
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
    const oldImg = imgCache[uid];
    if (oldImg && typeof oldImg.Dispose === "function") {
        try {
            oldImg.Dispose();
        } catch (e) { }
    }
    imgCache[uid] = makeThumb(rawImg);
    clear_pl_row_bmp_cache();
    window.Repaint();
}

function build_local_row_segments(artStr, albStr, titStr, yrStr) {
    const segs = new Array();
    if (artStr) {
        segs.push({ t: artStr, hi: true });
        segs.push({ t: " · ", hi: false });
    }
    if (albStr) {
        segs.push({ t: albStr + " · ", hi: false });
    }
    if (titStr) {
        segs.push({ t: titStr, hi: true });
    }
    if (yrStr) {
        segs.push({ t: " · " + yrStr, hi: false });
    }
    return segs;
}

function refresh() {
    clear_pl_marquee_bmp();
    const p = playlist();
    const items = p >= 0 ? plman.GetPlaylistItems(p) : fb.CreateHandleList();
    const leftLocal = tfLeftLocal.EvalWithMetadbs(items);
    const segArtists = tfSegArtist.EvalWithMetadbs(items);
    const segAlbums = tfSegAlbum.EvalWithMetadbs(items);
    const segTitles = tfSegTitle.EvalWithMetadbs(items);
    const segYears = tfSegYear.EvalWithMetadbs(items);
    const leftRadio = tfLeftRadio.EvalWithMetadbs(items);
    const right = tfRight.EvalWithMetadbs(items);
    allRows = new Array();
    let namesUpdated = false;
    for (let idx = 0; idx < items.Count; idx++) {
        const track = items.Item(idx);
        const link = track.Path;
        const streamMode = is_http_url(link);
        const rawRadioName = String(leftRadio.at(idx) || "").trim();
        const prevEntry = streamMode ? get_radio_station_entry(stationNameCache, link) : { name: "", manual: false };
        if (streamMode && !prevEntry.manual && rawRadioName && !is_raw_url(rawRadioName, link)) {
            if (prevEntry.name !== rawRadioName) {
                Object.defineProperty(stationNameCache, link, {
                    value: rawRadioName,
                    writable: true,
                    enumerable: true,
                    configurable: true
                });
                namesUpdated = true;
            }
        }
        const cachedName = streamMode ? get_radio_station_entry(stationNameCache, link).name : "";
        const labelLeft = streamMode ? (cachedName || rawRadioName || link) : leftLocal.at(idx);
        const rowSegs = streamMode
            ? null
            : build_local_row_segments(
                String(segArtists.at(idx) || ""),
                String(segAlbums.at(idx) || ""),
                String(segTitles.at(idx) || ""),
                String(segYears.at(idx) || ""));
        const fileMissing = !streamMode && !utils.IsFile(link);
        allRows.push({
            realIdx: idx,
            left: labelLeft,
            segments: rowSegs,
            right: streamMode ? '' : right.at(idx),
            handle: track,
            key: normalize_track_key(track.Path, track.SubSong),
            artUid: streamMode ? '' : ('art:' + link.toLowerCase() + ':' + track.SubSong),
            durationSec: Math.max(0, Math.floor(track.Length)),
            isRadio: streamMode,
            isMissing: fileMissing,
            searchHaystack: String(labelLeft + " " + link).toLowerCase()
        });
    }

    if (namesUpdated) {
        save_station_names_cache();
    }
    apply_playlist_search_filter(true, false);
    window.Repaint();
}
let modalBackdropBmp = null;
let modalBackdropKey = "";

function clear_modal_backdrop_bmp() {
    if (modalBackdropBmp && typeof modalBackdropBmp.Dispose === "function") {
        try {
            modalBackdropBmp.Dispose();
        } catch (e) { }
    }
    modalBackdropBmp = null;
    modalBackdropKey = "";
}

const plRowBmpCache = {};
const plRowBmpKeys = new Array();
const MAX_PL_ROW_BMP_CACHE = 96;

function clear_pl_row_bmp_cache() {
    for (let i = 0; i < plRowBmpKeys.length; i++) {
        const k = plRowBmpKeys[i];
        const bmp = plRowBmpCache[k];
        if (bmp && typeof bmp.Dispose === "function") {
            try { bmp.Dispose(); } catch (e) { }
        }
        delete plRowBmpCache[k];
    }
    plRowBmpKeys.length = 0;
}

function put_pl_row_bmp(key, bmp) {
    const idx = plRowBmpKeys.indexOf(key);
    if (idx >= 0) {
        plRowBmpKeys.splice(idx, 1);
    } else if (plRowBmpKeys.length >= MAX_PL_ROW_BMP_CACHE) {
        const oldest = plRowBmpKeys.shift();
        if (oldest && plRowBmpCache[oldest]) {
            try { plRowBmpCache[oldest].Dispose(); } catch (e) { }
            delete plRowBmpCache[oldest];
        }
    }
    plRowBmpCache[key] = bmp;
    plRowBmpKeys.push(key);
}


function render_playlist_scene(gr, w, h, p, skipHover, skipMatteOverlay) {
    if (!skipMatteOverlay) {
        draw_matte_bg(gr, w, h, uiTheme);
    } else {
        gr.FillSolidRect(0, 0, w, h, uiTheme.bg);
    }
    const baseTextCol = uiTheme.text;
    const hoverBgCol = get_hover_color(uiTheme.accent, PL_SETTINGS.hoverBrightness);
    const selBgCol = get_hover_color(uiTheme.accent, Math.min(PL_SETTINGS.hoverBrightness, 0.30));
    if (p < 0 || !rows.length) {
        gr.GdiDrawText(p < 0 ? L("pl_no_playlist") : L("pl_empty"), font, baseTextCol, 0, 0, w, h, 0x1 | 0x4 | 0x20);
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
    const topOff = get_search_top_offset();
    const firstRow = Math.max(0, Math.floor(scrollY / curRowH));
    const fixedBarW = Math.max(20, contentRightX - textLeft - 70);
    const dimK = Math.max(0.1, Math.min(1.0, PL_SETTINGS.podcastDimText !== undefined ? PL_SETTINGS.podcastDimText : 0.45));
    const missK = Math.max(0.1, Math.min(1.0, PL_SETTINGS.missingDimText !== undefined ? PL_SETTINGS.missingDimText : 0.62));
    const bgR = (uiTheme.bg >> 16) & 0xFF,
        bgG = (uiTheme.bg >> 8) & 0xFF,
        bgB = uiTheme.bg & 0xFF;
    const txR = (baseTextCol >> 16) & 0xFF,
        txG = (baseTextCol >> 8) & 0xFF,
        txB = baseTextCol & 0xFF;
    const dimTextCol = (0xFF000000 | (Math.round(bgR + (txR - bgR) * dimK) << 16) | (Math.round(bgG + (txG - bgG) * dimK) << 8) | Math.round(bgB + (txB - bgB) * dimK)) >>> 0;
    const missTextCol = (0xFF000000 | (Math.round(bgR + (txR - bgR) * missK) << 16) | (Math.round(bgG + (txG - bgG) * missK) << 8) | Math.round(bgB + (txB - bgB) * missK)) >>> 0;
    const metaK = Math.max(0.1, Math.min(1.0, PL_SETTINGS.metaDimText !== undefined ? PL_SETTINGS.metaDimText : 0.76));
    const metaTextCol = (0xFF000000 | (Math.round(bgR + (txR - bgR) * metaK) << 16) | (Math.round(bgG + (txG - bgG) * metaK) << 8) | Math.round(bgB + (txB - bgB) * metaK)) >>> 0;
    const themeSig = [
        cw, curRowH, contentRightX - sx,
        (uiTheme.bg >>> 0), (uiTheme.accent >>> 0), (uiTheme.text >>> 0), (uiTheme.selText >>> 0),
        (uiTheme.fontFamily || ""), (uiTheme.fontSize || 13), PL_SETTINGS.hoverBrightness
    ].join("_");

    let dbgHitCnt = 0;
    let dbgMissCnt = 0;
    let dbgDynCnt = 0;

    for (let i = firstRow; i < rows.length; ++i) {

        const y = topOff + Math.round(i * curRowH - scrollY);
        if (y >= h)
            break;
        const row = rows.at(i);
        const realIdx = row.realIdx !== undefined ? row.realIdx : i;
        const selected = (typeof plSearchOpen !== "undefined" && plSearchOpen)
            ? (i === plSearchSelIdx)
            : plman.IsPlaylistItemSelected(p, realIdx);
        const isPlaying = (realIdx === activePlayIdx);
        const isHover = (!skipHover && i === hoverRow && dropRow < 0 && !sbDrag);
        const isFocus = (realIdx === focus || (typeof plSearchOpen !== "undefined" && plSearchOpen && i === plSearchSelIdx));

        const cachedStation = row.isRadio ? get_radio_station_entry(stationNameCache, row.handle.Path).name : "";
        const displayTitle = row.isRadio ? (cachedStation || row.left) : row.left;
        const thumb = row.isMissing ? null : (row.isRadio ? getRadioThumb(displayTitle) : fetchTrackArt(row.handle, row.artUid));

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
                podCompleted = Boolean(prog.completed || (podTotal > 20 && podTime >= podTotal - 15));
                if (podCompleted) {
                    podRatio = 1.0;
                } else if (podTime > 0 && podTotal > 0) {
                    podRatio = Math.max(0, Math.min(1, podTime / podTotal));
                }
            }
        }

        const f = font;
        const rowTitleText = row.isMissing ? ("× " + displayTitle) : displayTitle;
        const curFSig = (uiTheme.fontFamily || "") + "_" + (uiTheme.fontSize || 13);
        if (row.fullW === undefined || row.fullFSig !== curFSig || row.fullTitleCached !== rowTitleText) {
            row.fullW = Math.ceil(gr.CalcTextWidth(rowTitleText, f));
            row.fullFSig = curFSig;
            row.fullTitleCached = rowTitleText;
        }
        const fullTitleW = row.fullW;

        let rightLabel = row.right;
        let rightAreaW = 62;
        if (isPodPl && !row.isRadio) {
            if (podCompleted && !isHover) {
                rightLabel = L("pl_pod_completed");
                rightAreaW = Math.ceil(gr.CalcTextWidth(rightLabel, f)) + 10;
            } else if (isHover && !podCompleted && podTotal > 0) {
                const remSec = Math.max(0, podTotal - podTime);
                rightLabel = "-" + format_duration_sec(remSec);
                rightAreaW = 72;
            }
        }

        const titleMaxW = rightLabel
            ? Math.max(20, contentRightX - textLeft - rightAreaW - 8)
            : Math.max(20, contentRightX - textLeft);

        const isMarqueeActive = Boolean(!skipHover && (isHover || isPlaying) && i === plMarqueeRow && fullTitleW > titleMaxW);
        const isDynamicRow = isPlaying || isMarqueeActive || (isPodPl && !row.isRadio && isHover && !podCompleted && podTotal > 0);

        if (!isDynamicRow && cw > 0 && curRowH > 0) {
            if ((selected || isHover) && PL_SETTINGS.hoverBrightness > 0) {
                gr.FillSolidRect(sx, y, cw, curRowH, isHover ? hoverBgCol : selBgCol);
            }
            if (isFocus) {
                gr.DrawRect(sx, y, cw - 1, curRowH - 1, 1, 0x99FFFFFF);
            }

            const podBarStep = (isPodPl && !row.isRadio && podRatio > 0) ? Math.round(fixedBarW * podRatio) : 0;
            const rowKey = [
                themeSig, row.key, rowTitleText, rightLabel,
                thumb ? 1 : 0, row.isMissing ? 1 : 0, podCompleted ? 1 : 0, podBarStep
            ].join("|");

            let rBmp = plRowBmpCache[rowKey];
            if (rBmp) {
                dbgHitCnt++;
            } else {
                dbgMissCnt++;
                rBmp = gdi.CreateImage(cw, curRowH);
                const rg = rBmp.GetGraphics();

                if (thumb) {
                    const ix = (coverX - sx) + Math.round((coverSize - thumb.Width) / 2);
                    const iy = coverPad + Math.round((coverSize - thumb.Height) / 2);
                    rg.DrawImage(thumb, ix, iy, thumb.Width, thumb.Height, 0, 0, thumb.Width, thumb.Height);
                }
                if (podBarStep > 0) {
                    const by = curRowH - barH - 2;
                    const trackBg = uiTheme.sliderBg || 0xFF373A40;
                    const fillCol = uiTheme.sliderFill || uiTheme.accent;
                    rg.FillSolidRect(textLeft - sx, by, fixedBarW, barH, trackBg);
                    rg.FillSolidRect(textLeft - sx, by, podBarStep, barH, fillCol);
                }
                const rowDimCol = podCompleted ? dimTextCol : (row.isMissing ? missTextCol : baseTextCol);
                if (rightLabel) {
                    rg.GdiDrawText(rightLabel, f, rowDimCol, (contentRightX - sx) - rightAreaW, 0, rightAreaW, curRowH, 0x2 | 0x4 | 0x20);
                }
                const subTextCol = (podCompleted || row.isMissing) ? rowDimCol : metaTextCol;
                const isReddishBg = (bgR > 110 && (bgR - bgG) > 45 && (bgR - bgB) > 45);
                const crossCol = isReddishBg ? 0xFFFFE04D : 0xFFFF4D4D;
                const rowSegsList = row.isMissing
                    ? Array.of({ t: "× ", hi: true, col: crossCol }).concat(
                        (row.segments && row.segments.length > 0)
                            ? row.segments
                            : Array.of({ t: displayTitle, hi: false }))
                    : row.segments;
                const hasSegs = Boolean(!row.isRadio && rowSegsList && rowSegsList.length > 0);
                if (hasSegs) {
                    draw_row_segments_line(rg, rowSegsList, f, rowDimCol, subTextCol, textLeft - sx, 0, titleMaxW, curRowH, true);
                } else {
                    rg.GdiDrawText(rowTitleText, f, rowDimCol, textLeft - sx, 0, titleMaxW, curRowH, 0x4 | 0x20 | 0x8000);
                }

                rBmp.ReleaseGraphics(rg);
                put_pl_row_bmp(rowKey, rBmp);
            }
            gr.SetInterpolationMode(0);
            gr.DrawImage(rBmp, sx, y, cw, curRowH, 0, 0, cw, curRowH);
            continue;
        }

        dbgDynCnt++;

        if (isPlaying) {
            gr.FillSolidRect(sx, y, cw, curRowH, uiTheme.accent);
        } else if ((selected || isHover) && PL_SETTINGS.hoverBrightness > 0) {
            gr.FillSolidRect(sx, y, cw, curRowH, isHover ? hoverBgCol : selBgCol);
        }
        if (isFocus) {
            gr.DrawRect(sx, y, cw - 1, curRowH - 1, 1, isPlaying ? 0xFF000000 : 0x99FFFFFF);
        }
        if (isPlaying) {
            draw_playing_indicator(gr, playColX, y, playColW, curRowH, uiTheme.selText, fb.IsPaused);
        }
        if (thumb) {
            const ix = coverX + Math.round((coverSize - thumb.Width) / 2);
            const iy = y + coverPad + Math.round((coverSize - thumb.Height) / 2);
            gr.DrawImage(thumb, ix, iy, thumb.Width, thumb.Height, 0, 0, thumb.Width, thumb.Height);
        }
        const rowDimCol = podCompleted ? dimTextCol : (row.isMissing ? missTextCol : baseTextCol);
        const textCol = isPlaying ? uiTheme.selText : rowDimCol;
        const timeCol = isPlaying ? uiTheme.selText : rowDimCol;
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
        }
        const subTextCol = isPlaying ? uiTheme.selText : ((podCompleted || row.isMissing) ? rowDimCol : metaTextCol);
        const isReddishBg = (bgR > 110 && (bgR - bgG) > 45 && (bgR - bgB) > 45);
        const crossCol = isPlaying ? uiTheme.selText : (isReddishBg ? 0xFFFFE04D : 0xFFFF4D4D);
        const rowSegsList = row.isMissing
            ? Array.of({ t: "× ", hi: true, col: crossCol }).concat(
                (row.segments && row.segments.length > 0)
                    ? row.segments
                    : Array.of({ t: displayTitle, hi: false }))
            : row.segments;
        const hasSegs = Boolean(!row.isRadio && rowSegsList && rowSegsList.length > 0);
        if (isMarqueeActive) {
            plMarqueeMaxOffset = fullTitleW - titleMaxW + 6;
            const shiftX = Math.max(0, Math.round(plMarqueeOffset));
            const bmp = get_pl_marquee_bmp(rowTitleText, hasSegs ? rowSegsList : null, f, textCol, subTextCol, fullTitleW, curRowH);
            const drawW = Math.min(titleMaxW, bmp.Width - shiftX);
            if (drawW > 0) {
                gr.DrawImage(bmp, textLeft, y, drawW, curRowH, shiftX, 0, drawW, curRowH);
            }
        } else {
            if (i === plMarqueeRow && fullTitleW <= titleMaxW) {
                plMarqueeMaxOffset = 0;
                plMarqueeOffset = 0;
                clear_pl_marquee_bmp();
            }
            if (hasSegs) {
                draw_row_segments_line(gr, rowSegsList, f, textCol, subTextCol, textLeft, y, titleMaxW, curRowH, true);
            } else {
                gr.GdiDrawText(rowTitleText, f, textCol, textLeft, y, titleMaxW, curRowH, 0x4 | 0x20 | 0x8000);
            }
        }
    }
    if (typeof dbg_report_pl_cache === "function") {
        dbg_report_pl_cache(dbgHitCnt, dbgMissCnt, dbgDynCnt, plRowBmpKeys.length, MAX_PL_ROW_BMP_CACHE, plLastPaintReason);
        plLastPaintReason = "bg/timer";
    }
    if (dropRow >= 0) {

        const dropY = Math.round(dropRow * curRowH - scrollY) - 1;
        gr.FillSolidRect(sx, dropY, cw, 2, 0xFFFFFFFF);
    }
    if (!skipHover && sb && sbOpacity > 0.01) {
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
}
function on_paint(gr) {
    if (typeof dbg_paint_start === "function") dbg_paint_start();
    const w = window.Width,
        h = window.Height,
        p = playlist();
    if (w <= 0 || h <= 0) {
        if (typeof dbg_paint_end === "function") dbg_paint_end();
        return;
    }
    if (modalBackdropBmp) {
        clear_modal_backdrop_bmp();
    }
    render_playlist_scene(gr, w, h, p, is_any_modal_open(), false);
    if (typeof draw_pl_search_bar === "function") draw_pl_search_bar(gr, w);
    draw_active_modal(gr, w, h);
    if (typeof dbg_paint_end === "function") dbg_paint_end();
    if (typeof draw_debug_hud === "function") draw_debug_hud(gr, w, h);
}

function on_mouse_lbtn_down(x, y) {
    if (typeof dbg_mark_user_click === "function") dbg_mark_user_click();
    if (typeof handle_debug_hud_click === "function" && handle_debug_hud_click(x, y))
        return;
    if (handle_modal_lbtn_down(x, y))
        return;
    if (typeof plSearchOpen !== "undefined" && plSearchOpen) {
        const sr = get_pl_search_rect(window.Width);
        if (x >= sr.closeRect.x && x <= sr.closeRect.x + sr.closeRect.w &&
            y >= sr.closeRect.y && y <= sr.closeRect.y + sr.closeRect.h) {
            close_playlist_search(true);
            return;
        }
        if (x >= sr.x && x <= sr.x + sr.w && y >= sr.y && y <= sr.y + sr.h) {
            return;
        }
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
    if (typeof plSearchOpen !== "undefined" && plSearchOpen) {
        plSearchSelIdx = r;
        window.Repaint();
        return;
    }
    select_row(r);
}
function on_mouse_lbtn_up(x, y) {
    if (typeof handle_debug_hud_lbtn_up === "function" && handle_debug_hud_lbtn_up())
        return;
    if (handle_modal_lbtn_up())
        return;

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
        const targetRow = rows.at(r);
        const realIdx = (targetRow && targetRow.realIdx !== undefined) ? targetRow.realIdx : r;
        plman.ClearPlaylistSelection(p);
        plman.SetPlaylistSelectionSingle(p, realIdx, true);
        anchor = realIdx;
        if (downAt.wasActive && downAt.row === r && !internalDrag && fb.IsPlaying) {
            fb.PlayOrPause();
        }
        window.Repaint();
    }
    downAt = null;
}
function on_mouse_lbtn_dblclk(x, y) {
    if (handle_modal_lbtn_dblclk(x, y))
        return;
    const p = playlist(),
        r = row_at(y);
    if (p >= 0 && r >= 0) {
        const targetRow = rows.at(r);
        const realIdx = (targetRow && targetRow.realIdx !== undefined) ? targetRow.realIdx : r;
        const playing = plman.GetPlayingItemLocation();
        if (fb.IsPlaying && playing.IsValid && playing.PlaylistIndex === p && playing.PlaylistItemIndex === realIdx) {
            const isRadioStream = (fb.PlaybackLength <= 0) || Boolean(targetRow && targetRow.isRadio);
            if (!isRadioStream) {
                return;
            }
        }
        if (typeof plSearchOpen !== "undefined" && plSearchOpen) {
            close_playlist_search(false);
        }
        plman.ClearPlaylistSelection(p);
        plman.SetPlaylistSelectionSingle(p, realIdx, true);
        plman.SetPlaylistFocusItem(p, realIdx);
        mark_manual_track_switch();
        plman.ExecutePlaylistDefaultAction(p, realIdx);
    }

}
function on_mouse_rbtn_up(x, y) {
    if (typeof dbg_mark_user_click === "function") dbg_mark_user_click();
    if (handle_modal_rbtn_up(x, y))
        return true;
    const p = playlist();
    if (p < 0)
        return true;
    const r = row_at(y);
    const rTarget = (r >= 0 && r < rows.length) ? rows.at(r) : null;
    const realR = (rTarget && rTarget.realIdx !== undefined) ? rTarget.realIdx : r;
    if (r >= 0 && !plman.IsPlaylistItemSelected(p, realR)) {
        plman.ClearPlaylistSelection(p);
        plman.SetPlaylistSelectionSingle(p, realR, true);
        plman.SetPlaylistFocusItem(p, realR);
        anchor = realR;
        window.Repaint();
    }
    const locked = is_pl_locked(p);
    const sel = plman.GetPlaylistSelectedItems(p);
    const hoveredRowObj = (r >= 0 && r < rows.length) ? rows.at(r) : null;
    const isPodPl = is_podcast_playlist(plman.GetPlaylistName(p));
    const menu = window.CreatePopupMenu();
    const ctx = fb.CreateContextMenuManager();
    if (hoveredRowObj) {
        const tiLabel = L("np_track_info_menu");
        menu.AppendMenuItem(0, 20, tiLabel !== "np_track_info_menu" ? tiLabel : "Track info & lyrics...");
        menu.AppendMenuSeparator();
    }
    menu.AppendMenuItem(sel.Count > 0 ? 0 : 1, 1, L("pl_ctx_play"));
    menu.AppendMenuSeparator();
    const missingCount = get_missing_row_indices().length;
    menu.AppendMenuItem((!locked && sel.Count > 0) ? 0 : 1, 2, L("pl_ctx_remove"));
    if (!locked && missingCount > 0) {
        menu.AppendMenuItem(0, 10, L("pl_ctx_remove_missing", missingCount));
    }
    menu.AppendMenuItem((!locked && has_selected_local_files(p)) ? 0 : 1, 6, L("pl_ctx_delete_disk"));
    menu.AppendMenuItem((!locked && sel.Count > 0) ? 0 : 1, 3, L("pl_ctx_crop"));
    menu.AppendMenuItem((!locked && rows.length > 0) ? 0 : 1, 4, L("pl_ctx_clear"));
    menu.AppendMenuItem((!locked && rows.length > 1) ? 0 : 1, 5, L("pl_ctx_sort"));
    if (hoveredRowObj && hoveredRowObj.isRadio) {
        menu.AppendMenuSeparator();
        menu.AppendMenuItem(0, 9, L("pl_ctx_rename_station"));
    }
    const canShowChapters = Boolean(isPodPl && hoveredRowObj && !hoveredRowObj.isRadio && hoveredRowObj.handle.Path.toLowerCase().endsWith(".mp3"));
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
    if (id === 20 && hoveredRowObj) {
        const h = hoveredRowObj.handle;
        let artist = "";
        let title = "";
        let album = "";
        let year = "";
        let embeddedLyrics = "";
        if (hoveredRowObj.isRadio) {
            const stEntry = get_radio_station_entry(stationNameCache, h.Path);
            const stName = String(stEntry.name || hoveredRowObj.left || "").trim();
            album = stName;
            const np = fb.IsPlaying ? fb.GetNowPlaying() : null;
            if (np && String(np.Path) === String(h.Path)) {
                const rawStream = String(fb.TitleFormat("[%artist% \u00B7 ]%title%").Eval() || "").trim();
                const parsed = parse_radio_stream_meta(rawStream, stName);
                artist = parsed.artist;
                title = parsed.title;
            }
        } else {
            artist = String(tfPlInfoArtist.EvalWithMetadb(h) || "").trim();
            title = String(tfPlInfoTitle.EvalWithMetadb(h) || "").trim();
            album = String(tfPlInfoAlbum.EvalWithMetadb(h) || "").trim();
            year = String(tfPlInfoDate.EvalWithMetadb(h) || "").trim();
            embeddedLyrics = String(tfPlInfoLyrics.EvalWithMetadb(h) || "").trim();
        }
        window.NotifyOthers("modal_opened", "");
        open_track_info_modal({
            isRadio: hoveredRowObj.isRadio,
            artist: artist,
            title: title,
            album: album,
            year: year,
            embeddedLyrics: embeddedLyrics,
            path: String(h.Path || ""),
            subSong: Number(h.SubSong || 0),
            plIndex: p,
            rowIndex: realR
        });
    } else if (id === 1 && realR >= 0) {
        mark_manual_track_switch();
        plman.ExecutePlaylistDefaultAction(p, realR);
    } else if (id === 2 && !locked) {
        request_remove_selected_tracks(p);
    } else if (id === 10 && !locked) {
        request_remove_missing_tracks(p);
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
    } else if (id === 9 && r >= 0) {
        rename_radio_station_row(r);
    } else if (id === 7) {
        reset_podcast_progress_for_selection(p);
    } else if (id === 8 && r >= 0 && r < rows.length) {
        const targetRow = rows.at(r);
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
let lastPlMouseMoveMs = 0;
function on_mouse_move(x, y, mask) {
    lastPlMouseX = x;
    lastPlMouseY = y;
    if (typeof handle_debug_hud_move === "function" && handle_debug_hud_move(x, y, mask))
        return;
    if (handle_modal_move(x, y, mask))
        return;
    const nowMs = Date.now();
    if (!sbDrag && !downAt && (nowMs - lastPlMouseMoveMs) < 20)
        return;
    lastPlMouseMoveMs = nowMs;
    if (typeof plSearchOpen !== "undefined" && plSearchOpen) {
        const sr = get_pl_search_rect(window.Width);
        const cHov = (x >= sr.closeRect.x && x <= sr.closeRect.x + sr.closeRect.w &&
            y >= sr.closeRect.y && y <= sr.closeRect.y + sr.closeRect.h);
        if (cHov !== plSearchCloseHover) {
            plSearchCloseHover = cHov;
            window.RepaintRect(sr.x - 3, sr.y - 1, sr.w + 6, sr.h + 6);
        }
    }
    if (sbOpacity < 0.99 || nowMs - lastSbWakeTime >= 450) {
        lastSbWakeTime = nowMs;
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
        plLastPaintReason = "hover";
        update_pl_marquee_target(newHover);
        if (nowMs - lastHoverRepaintTime >= 45) {
            lastHoverRepaintTime = nowMs;
            if (hoverRepaintTimer) {
                window.ClearTimeout(hoverRepaintTimer);
                hoverRepaintTimer = null;
            }
            window.Repaint();
        } else if (!hoverRepaintTimer) {
            hoverRepaintTimer = window.SetTimeout(function () {
                hoverRepaintTimer = null;
                lastHoverRepaintTime = Date.now();
                window.Repaint();
            }, 45);
        }
    }

    if (!downAt || !(mask & 1) || Math.abs(x - downAt.x) + Math.abs(y - downAt.y) < 6)
        return;
    downAt = null;
    if (is_pl_locked(playlist()))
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
let lastPlMouseX = -1;
let lastPlMouseY = -1;

function on_mouse_wheel(delta) {
    if (typeof handle_debug_hud_wheel === "function" && handle_debug_hud_wheel(delta, lastPlMouseX, lastPlMouseY))
        return;
    if (handle_modal_wheel(delta))
        return;
    targetScrollY -= delta * get_row_h() * PL_SETTINGS.scrollSpeed;
    clamp_scroll();
    start_smooth_scroll();
}
function on_mouse_leave() {
    stop_pl_marquee();
    if (hoverRow !== -1 || sbHover) {
        hoverRow = -1;
        sbHover = false;
        window.Repaint();
    }
}
function on_drag_enter(action, x, y) {
    const p = playlist();
    if (is_any_modal_open() || (p >= 0 && is_pl_locked(p))) {
        action.Effect = 0;
        return;
    }
    action.Effect = action.AllowedEffects !== undefined ? action.AllowedEffects : 7;
}
function on_drag_over(action, x, y) {
    const p = playlist();
    if (is_any_modal_open() || (p >= 0 && is_pl_locked(p))) {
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
    if (is_any_modal_open() || (targetPl >= 0 && is_pl_locked(targetPl))) {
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

function on_char(code) {
    if (handle_modal_char(code))
        return true;
    if (typeof handle_pl_search_char === "function" && handle_pl_search_char(code))
        return true;
}

function on_key_down(vk) {
    // if (typeof dbg_log === "function") dbg_log("key vk: " + vk);
    if (typeof handle_debug_hud_keydown === "function" && handle_debug_hud_keydown(vk))
        return true;
    if (handle_modal_key_down(vk))
        return true;
    if (typeof handle_pl_search_keydown === "function" && handle_pl_search_keydown(vk))
        return true;
    if (vk === VK_SPACE) {
        return handle_common_keydown(vk);
    }
    const p = playlist();
    if (p < 0)
        return false;
    const focus = plman.GetPlaylistFocusItemIndex(p);
    if (vk === VK_A && utils.IsKeyPressed(VK_CONTROL) && rows.length) {
        const rng = new Array();
        for (let i = 0; i < rows.length; ++i)
            rng.push(i);
        plman.SetPlaylistSelection(p, rng, true);
        window.Repaint();
        return true;
    }
    if (vk === VK_F2 && focus >= 0 && focus < rows.length && rows.at(focus).isRadio) {
        rename_radio_station_row(focus);
        return true;
    }
    if (vk === VK_DELETE) {
        if (is_pl_locked(p))
            return true;
        request_remove_selected_tracks(p);
        return true;
    }
    if (vk === VK_RETURN) {
        const playing = plman.GetPlayingItemLocation();
        if (fb.IsPlaying && playing.IsValid && playing.PlaylistIndex !== p) {
            plman.ActivePlaylist = playing.PlaylistIndex;
            window.SetTimeout(function () {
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
        plman.SetPlaylistSelection(p, Array.of(idx), true);
        plman.SetPlaylistFocusItem(p, idx);
        anchor = idx;
        scroll_row_to_center(idx, smooth);
    } else {
        plman.ClearPlaylistSelection(p);
        anchor = -1;
        if (smooth) {
            if (scrollTimer) {
                window.ClearInterval(scrollTimer);
                scrollTimer = null;
            }
            scrollY = 0;
            targetScrollY = 0;
        }
        window.Repaint();
    }
}
function on_playlist_switch() {
    if (typeof plSearchOpen !== "undefined" && plSearchOpen) {
        plSearchOpen = false;
        plSearchQuery = "";
        stop_pl_search_caret();
        window.NotifyOthers("modal_closed", "");
    }
    disable_playback_follows_cursor();
    playlistLastTracks = load_playlist_last_tracks();
    refresh();
    window.SetTimeout(function () {
        focus_playing_or_last_track(false);
    }, 20);
}

function cleanup_deleted_playlists_from_json() {
    if (!playlistLastTracks || typeof playlistLastTracks !== "object")
        return;
    const existingNames = {};
    for (let i = 0; i < plman.PlaylistCount; i++) {
        Object.defineProperty(existingNames, plman.GetPlaylistName(i), {
            value: true,
            writable: true,
            enumerable: true,
            configurable: true
        });
    }
    let changed = false;
    const savedNames = Object.keys(playlistLastTracks);
    for (let j = 0; j < savedNames.length; j++) {
        const name = savedNames.at(j);
        if (!Object.prototype.hasOwnProperty.call(existingNames, name)) {
            Reflect.deleteProperty(playlistLastTracks, name);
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
        focus_playing_or_last_track(false);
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

function is_podcast_track_completed(podPlName, handle) {
    if (!handle || is_http_url(handle.Path))
        return true;
    const k = normalize_track_key(handle.Path, handle.SubSong);
    const prog = get_podcast_item_progress(podPlName, k);
    if (!prog)
        return false;
    if (prog.completed === true)
        return true;
    const dur = prog.duration > 0 ? prog.duration : Math.max(0, Math.floor(handle.Length));
    return Boolean(dur > 20 && (prog.time || 0) >= dur - 15);
}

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
    if (list.Count === 0)
        return;
    let finishedIdx = -1;
    const normFinished = normalize_track_key(finishedKey);
    for (let k = 0; k < list.Count; k++) {
        const h = list.Item(k);
        if (normalize_track_key(h.Path, h.SubSong) === normFinished) {
            finishedIdx = k;
            break;
        }
    }
    let nextIdx = -1;
    const startIdx = finishedIdx >= 0 ? finishedIdx + 1 : 0;
    for (let i = startIdx; i < list.Count; i++) {
        if (!is_podcast_track_completed(podPlName, list.Item(i))) {
            nextIdx = i;
            break;
        }
    }
    if (nextIdx < 0 && finishedIdx > 0) {
        for (let i = 0; i < finishedIdx; i++) {
            if (!is_podcast_track_completed(podPlName, list.Item(i))) {
                nextIdx = i;
                break;
            }
        }
    }
    if (nextIdx >= 0 && nextIdx < list.Count) {
        const nextHandle = list.Item(nextIdx);
        const nextKey = normalize_track_key(nextHandle.Path, nextHandle.SubSong);
        const entry = get_pl_json_entry(podPlName);
        if (entry) {
            entry.lastKey = nextKey;
            window.SetProperty("LastTrack.Playlist", podPlName);
            window.SetProperty("LastTrack.Key", nextKey);
            save_playlist_last_tracks(playlistLastTracks);
        }
        const moveFocusToNextUnplayed = function () {
            if (podPlIdx < 0 || podPlIdx >= plman.PlaylistCount)
                return;
            const curList = plman.GetPlaylistItems(podPlIdx);
            if (nextIdx >= curList.Count)
                return;
            plman.ClearPlaylistSelection(podPlIdx);
            plman.SetPlaylistSelectionSingle(podPlIdx, nextIdx, true);
            plman.SetPlaylistFocusItem(podPlIdx, nextIdx);
            if (playlist() === podPlIdx) {
                anchor = nextIdx;
                if (nextIdx < rows.length) {
                    scroll_row_to_center(nextIdx, false);
                }
                window.Repaint();
            }
        };
        moveFocusToNextUnplayed();
        window.SetTimeout(moveFocusToNextUnplayed, 60);
        window.SetTimeout(moveFocusToNextUnplayed, 220);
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
        const entry = get_pl_json_entry(finishedPodName);
        if (entry && entry.positions && finishedPodKey) {
            const pObj = Object.prototype.hasOwnProperty.call(entry.positions, finishedPodKey)
                ? Object.getOwnPropertyDescriptor(entry.positions, finishedPodKey).value
                : {
                    time: 0,
                    duration: 0,
                    completed: true
                };
            if (pObj.duration > 0)
                pObj.time = pObj.duration;
            pObj.completed = true;
            Object.defineProperty(entry.positions, finishedPodKey, {
                value: pObj,
                writable: true,
                enumerable: true,
                configurable: true
            });
            save_playlist_last_tracks(playlistLastTracks);
        }
        lastPlayingPodName = "";
        lastPlayingPodKey = "";
        const prevVol = fb.Volume;
        fb.Volume = -100;
        fb.Stop();
        window.SetTimeout(function () {
            if (fb.Volume <= -99.9 && prevVol > -99.9) {
                fb.Volume = prevVol;
            }
            advance_podcast_to_next_item(finishedPodName, finishedPodKey);

            window.Repaint();
        }, 40);
        return;
    }
    sync_stop_after_current_for_playing();
    update_eq_timer();
    refresh();
    window.SetTimeout(function () {
        try_restore_saved_position_for_now_playing();
        sync_stop_after_current_for_playing();
        const playing = plman.GetPlayingItemLocation();
        if (playing.IsValid) {
            const playPl = playing.PlaylistIndex;
            const playIdx = playing.PlaylistItemIndex;
            const pName = plman.GetPlaylistName(playPl);
            if (is_podcast_playlist(pName)) {
                const list = plman.GetPlaylistItems(playPl);
                const h = playIdx < list.Count ? list.Item(playIdx) : null;
                lastPlayingPodName = pName;
                lastPlayingPodKey = h ? normalize_track_key(h.Path, h.SubSong) : "";
            } else {
                lastPlayingPodName = "";
                lastPlayingPodKey = "";
            }
            remember_track(playPl, playIdx);
            if (playPl === playlist()) {
                plman.ClearPlaylistSelection(playPl);
                plman.SetPlaylistSelection(playPl, Array.of(playIdx), true);
                plman.SetPlaylistFocusItem(playPl, playIdx);
                anchor = playIdx;
                const isAnyShufNow = Boolean(megaShuffleMode || (plman.PlaybackOrder >= 3 && plman.PlaybackOrder <= 6));
                scroll_row_to_center(playIdx, !isAnyShufNow);
                window.Repaint();
            }
        }
    }, 60);
}
function on_playback_time() {
    lastKnownPlaybackTime = fb.PlaybackTime;
    lastKnownPlaybackLen = fb.PlaybackLength;
    update_current_track_position(false, false);
    if (typeof tick_track_info_autoscroll === "function" && trackInfoModalOpen) {
        tick_track_info_autoscroll();
    }
    const p = playlist();
    if (chapModalOpen || trackInfoModalOpen || (p >= 0 && is_podcast_playlist(plman.GetPlaylistName(p)))) {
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
    const isPodCompleted = (lastPlayingPodName !== "" && is_podcast_playlist(lastPlayingPodName) && lastPlayingPodKey !== "")
        ? Boolean(get_podcast_item_progress(lastPlayingPodName, lastPlayingPodKey) && get_podcast_item_progress(lastPlayingPodName, lastPlayingPodKey).completed)
        : false;
    const isEndReached = (reason === 1) || isPodCompleted ||
        (lastKnownPlaybackLen > 20 && lastKnownPlaybackTime >= lastKnownPlaybackLen - 15);
    if (isEndReached) {
        if (lastPlayingPodName !== "" && is_podcast_playlist(lastPlayingPodName)) {
            const finishedName = lastPlayingPodName;
            const finishedKey = lastPlayingPodKey;
            const entry = get_pl_json_entry(finishedName);
            if (entry && entry.positions && finishedKey) {
                const pObj = Object.prototype.hasOwnProperty.call(entry.positions, finishedKey)
                    ? Object.getOwnPropertyDescriptor(entry.positions, finishedKey).value
                    : {
                        time: 0,
                        duration: Math.floor(lastKnownPlaybackLen),
                        completed: true
                    };
                if (pObj.duration > 0)
                    pObj.time = pObj.duration;
                pObj.completed = true;
                Object.defineProperty(entry.positions, finishedKey, {
                    value: pObj,
                    writable: true,
                    enumerable: true,
                    configurable: true
                });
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
    if (typeof dbg_trace_focus === "function") dbg_trace_focus(is_focused);
    if (is_focused) {
        pendingCovers = {};
        refresh();
    }
}
function on_notify_data(name, info) {
    if (handle_panel_geom_notify(name, info))
        return;
    if (name === "bg_master_tick") {
        plLastPaintReason = "bg/timer";
        window.Repaint();
        return;
    }
    if (handle_modal_notify(name, info))
        return;
    if (name === "ui_theme_changed") {
        try {
            const parsed = JSON.parse(info);
            const isAdaptiveTick = Boolean(parsed._isAdaptiveTick);
            delete parsed._isAdaptiveTick;
            uiTheme = Object.assign(uiTheme, parsed);
            if (!isAdaptiveTick) {
                if (parsed._forceReloadEffect && typeof invalidate_effect_cache === "function") {
                    invalidate_effect_cache(uiTheme.effect);
                    delete uiTheme._forceReloadEffect;
                }
                if (typeof set_active_language === "function" && uiTheme.lang) {
                    set_active_language(uiTheme.lang);
                }
                if (typeof on_track_info_lang_changed === "function" && trackInfoModalOpen) {
                    on_track_info_lang_changed();
                }
                if (effectModalOpen) {
                    effectItemsList = scan_available_effects();
                }
                rebuild_pl_fonts();
                clear_img_cache();
            }
            clear_pl_marquee_bmp();
            clear_pl_row_bmp_cache();
            clear_smooth_pill_cache();
            if (typeof clear_track_info_round_caches === "function") clear_track_info_round_caches();
            if (typeof clear_eq_mini_bar_cache === "function") clear_eq_mini_bar_cache();
            if (typeof clear_modal_base_bmp === "function") clear_modal_base_bmp();
            clamp_scroll();
            reset_matte_cache();
            window.Repaint();
        } catch (e) { }
    } else if (name === "open_playlist_search") {
        if (typeof open_playlist_search === "function") {
            open_playlist_search();
        }
    } else if (name === "scroll_to_playing") {
        focus_playing_or_last_track(true);
    } else if (name === "playlist_synced") {

        playlistLastTracks = load_playlist_last_tracks();
        cleanup_stale_podcast_positions(playlist());
        refresh();
        focus_playing_or_last_track(false);
    } else if (name === "podcast_mode_changed") {
        playlistLastTracks = load_playlist_last_tracks();
        sync_stop_after_current_for_playing();
        window.Repaint();
    } else if (name === "mega_shuffle_changed") {
        megaShuffleMode = (info === "1");
        window.SetProperty("MegaShuffle", megaShuffleMode);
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
    }
}
function restore_track_on_boot() {
    disable_playback_follows_cursor();
    if (PL_SETTINGS.autoRepairPaths) {
        repair_all_playlists_paths();
    }
    window.SetTimeout(function () {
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
                        const h = list.Item(k);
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
            plman.SetPlaylistSelection(targetPl, Array.of(targetIdx), true);
            plman.SetPlaylistFocusItem(targetPl, targetIdx);
            anchor = targetIdx;
            scroll_row_to_center(targetIdx, false);
        }
        window.SetTimeout(function () {
            update_eq_timer();
            focus_playing_or_last_track(false);
            window.Repaint();
        }, 350);
    }, 120);
}
window.SetTimeout(function () {
    restore_track_on_boot();
}, 120);
function on_script_unload() {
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
    if (hoverRepaintTimer) {
        window.ClearTimeout(hoverRepaintTimer);
        hoverRepaintTimer = null;
    }
    if (typeof stop_dbg_mem_timer === "function") {
        stop_dbg_mem_timer();
    }
    if (typeof cleanup_radobar_stats_file === "function") {
        cleanup_radobar_stats_file();
    }

    stop_pl_marquee();
    dispose_modals_resources();
    clear_pl_row_bmp_cache();
    clear_modal_backdrop_bmp();
    clear_img_cache();
    clear_smooth_pill_cache();
    reset_matte_cache(true);
}
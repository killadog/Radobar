var PANEL_ROLE = "pm";
var _fbRoot = (fb.FoobarPath || "").replace(/\//g, "\\").replace(/\\+$/, "");
include(_fbRoot + "\\Data\\js\\common.js");

window.DefineScript('Playlist Manager', {
    author: 'JS Panel'
});

/* ============================================================================
НАСТРОЙКИ МЕНЕДЖЕРА ПЛЕЙЛИСТОВ (PLAYLIST MANAGER) — можно менять значения ниже
----------------------------------------------------------------------------
scanMusicSubfolders : true  — при привязке плейлиста к папке автоматически
                              сканировать все подпапки 1-го уровня в Data\Music\
                      false — показывать только папки из текущих плейлистов
============================================================================ */
const PM_SETTINGS = {
    fontFamily: "Segoe UI",
    fontSize: 13,
    countFontSize: 12,
    rowHeight: 26,
    leftPadding: 14,
    playingLeftPad: 26,
    countWidth: 56,
    wheelScrollRows: 3,
    hoverBrightness: 0.5,
    showStatusIcons: true,
    statusIconSize: 14,
    autoSyncFolders: true,
    scanMusicSubfolders: true,
    scrollbarWidth: 6,
    sbAutoHide: true,
    sbHideDelayMs: 1200,
    sbFadeSpeed: 0.14
};

let uiTheme = load_theme();
if (typeof set_active_language === "function") {
    set_active_language(uiTheme.lang || "en");
}
let isModalOpenInPlaylist = false;

let font = gdi.Font(uiTheme.fontFamily || PM_SETTINGS.fontFamily, uiTheme.fontSize || PM_SETTINGS.fontSize, 0);
let bold = gdi.Font(uiTheme.fontFamily || PM_SETTINGS.fontFamily, uiTheme.fontSize || PM_SETTINGS.fontSize, 0);
let countFont = gdi.Font(uiTheme.fontFamily || PM_SETTINGS.fontFamily, Math.max(9, (uiTheme.fontSize || PM_SETTINGS.fontSize) - 1), 0);

function get_pm_row_h() {
    const sz = uiTheme.fontSize || PM_SETTINGS.fontSize;
    return Math.max(PM_SETTINGS.rowHeight, sz + 13);
}

function rebuild_pm_fonts() {
    const fam = uiTheme.fontFamily || PM_SETTINGS.fontFamily;
    const sz = uiTheme.fontSize || PM_SETTINGS.fontSize;
    font = gdi.Font(fam, sz, 0);
    bold = gdi.Font(fam, sz, 0);
    countFont = gdi.Font(fam, Math.max(9, sz - 1), 0);
}

let items = [];
let top = 0;
let hoverRow = -1;
let hoverCountRow = -1;
let dragFrom = -1;
let dropTo = -1;
let downAt = null;
let dragHoverRow = -1;

let pmMarqueeRow = -1;
let pmMarqueeOffset = 0;
let pmMarqueeMaxOffset = 0;
let pmMarqueeDir = 1;
let pmMarqueePauseUntil = 0;
let pmMarqueeLastTick = 0;
let pmMarqueeTimer = null;
let pmMarqueeBmp = null;
let pmMarqueeBmpKey = "";

function clear_pm_marquee_bmp() {
    if (pmMarqueeBmp && typeof pmMarqueeBmp.Dispose === "function") {
        try {
            pmMarqueeBmp.Dispose();
        } catch (e) { }
    }
    pmMarqueeBmp = null;
    pmMarqueeBmpKey = "";
}

function get_pm_marquee_bmp(text, fontObj, textCol, fullW, rowH) {
    const key = text + "|" + (textCol >>> 0) + "|" + fullW + "|" + rowH + "|" + (uiTheme.fontFamily || "") + "|" + (uiTheme.fontSize || 13);
    if (pmMarqueeBmp && pmMarqueeBmpKey === key) {
        return pmMarqueeBmp;
    }
    clear_pm_marquee_bmp();
    const bmpW = Math.max(1, fullW + 12);
    const bmpH = Math.max(1, rowH);
    const bmp = gdi.CreateImage(bmpW, bmpH);
    const cg = bmp.GetGraphics();
    cg.GdiDrawText(text, fontObj, textCol, 0, 0, bmpW, bmpH, DT_VCENTER | DT_SINGLELINE);
    bmp.ReleaseGraphics(cg);
    pmMarqueeBmp = bmp;
    pmMarqueeBmpKey = key;
    return pmMarqueeBmp;
}

function stop_pm_marquee() {
    if (pmMarqueeTimer) {
        window.ClearInterval(pmMarqueeTimer);
        pmMarqueeTimer = null;
    }
    clear_pm_marquee_bmp();
    pmMarqueeRow = -1;
    pmMarqueeOffset = 0;
    pmMarqueeMaxOffset = 0;
    pmMarqueeDir = 1;
    pmMarqueePauseUntil = 0;
}

function repaint_pm_row(rowIdx) {
    if (rowIdx < top)
        return;
    const rowH = get_pm_row_h();
    const ry = (rowIdx - top) * rowH;
    if (ry >= window.Height)
        return;
    if (typeof window.RepaintRect === "function") {
        window.RepaintRect(0, ry, window.Width, rowH);
    } else {
        window.Repaint();
    }
}

function update_pm_marquee_target(rowIdx) {
    if (rowIdx === pmMarqueeRow)
        return;
    const prevRow = pmMarqueeRow;
    stop_pm_marquee();
    if (prevRow >= 0) {
        repaint_pm_row(prevRow);
    }
    if (rowIdx < 0 || rowIdx >= items.length)
        return;
    pmMarqueeRow = rowIdx;
    pmMarqueeOffset = 0;
    pmMarqueeDir = 1;
    pmMarqueeLastTick = Date.now();
    pmMarqueePauseUntil = pmMarqueeLastTick + 550;
    pmMarqueeTimer = window.SetInterval(() => {
        const now = Date.now();
        const dtSec = Math.max(0.005, Math.min(0.1, (now - pmMarqueeLastTick) / 1000));
        pmMarqueeLastTick = now;
        if (pmMarqueeRow < 0 || pmMarqueeRow !== hoverRow || dragFrom >= 0 || pmSbDrag) {
            const oldRow = pmMarqueeRow;
            stop_pm_marquee();
            if (oldRow >= 0)
                repaint_pm_row(oldRow);
            return;
        }
        if (pmMarqueeMaxOffset <= 0)
            return;
        if (now < pmMarqueePauseUntil)
            return;
        const speedPx = 62 * dtSec;
        if (pmMarqueeDir === 1) {
            pmMarqueeOffset += speedPx;
            if (pmMarqueeOffset >= pmMarqueeMaxOffset) {
                pmMarqueeOffset = pmMarqueeMaxOffset;
                pmMarqueeDir = -1;
                pmMarqueePauseUntil = now + 850;
            }
        } else {
            pmMarqueeOffset -= speedPx * 1.4;
            if (pmMarqueeOffset <= 0) {
                pmMarqueeOffset = 0;
                pmMarqueeDir = 1;
                pmMarqueePauseUntil = now + 750;
            }
        }
        repaint_pm_row(pmMarqueeRow);
    }, 20);
}



let pmSbDrag = false;
let pmSbGrabOffset = 0;
let pmSbHover = false;
let pmSbOpacity = PM_SETTINGS.sbAutoHide ? 0.0 : 1.0;
let pmSbTargetOpacity = PM_SETTINGS.sbAutoHide ? 0.0 : 1.0;
let pmSbFadeTimer = null;
let pmSbHideTimeout = null;

function get_pm_scrollbar_rect() {
    const visCount = visible();
    if (items.length <= visCount)
        return null;
    const sbW = PM_SETTINGS.scrollbarWidth || 6;
    const trackTop = 4;
    const trackH = Math.max(20, window.Height - trackTop * 2);
    const x = window.Width - sbW - 2;
    const thumbH = Math.max(24, Math.round(trackH * (visCount / items.length)));
    const maxThumbY = trackH - thumbH;
    const maxTop = Math.max(1, items.length - visCount);
    const thumbY = trackTop + Math.round((top / maxTop) * maxThumbY);
    return {
        x: x,
        y: trackTop,
        w: sbW,
        h: trackH,
        thumbY: thumbY,
        thumbH: thumbH,
        maxThumbY: maxThumbY
    };
}

function wake_pm_scrollbar() {
    if (!PM_SETTINGS.sbAutoHide)
        return;
    pmSbTargetOpacity = 1.0;
    if (!pmSbFadeTimer) {
        pmSbFadeTimer = window.SetInterval(() => {
            const diff = pmSbTargetOpacity - pmSbOpacity;
            if (Math.abs(diff) <= PM_SETTINGS.sbFadeSpeed) {
                pmSbOpacity = pmSbTargetOpacity;
                window.ClearInterval(pmSbFadeTimer);
                pmSbFadeTimer = null;
            } else {
                pmSbOpacity += diff > 0 ? PM_SETTINGS.sbFadeSpeed : -PM_SETTINGS.sbFadeSpeed;
            }
            window.Repaint();
        }, 16);
    }
    if (pmSbHideTimeout)
        window.ClearTimeout(pmSbHideTimeout);
    if (!pmSbDrag && !pmSbHover) {
        pmSbHideTimeout = window.SetTimeout(() => {
            pmSbTargetOpacity = 0.0;
            if (!pmSbFadeTimer) {
                pmSbFadeTimer = window.SetInterval(() => {
                    const diff = pmSbTargetOpacity - pmSbOpacity;
                    if (Math.abs(diff) <= PM_SETTINGS.sbFadeSpeed) {
                        pmSbOpacity = pmSbTargetOpacity;
                        window.ClearInterval(pmSbFadeTimer);
                        pmSbFadeTimer = null;
                    } else {
                        pmSbOpacity += diff > 0 ? PM_SETTINGS.sbFadeSpeed : -PM_SETTINGS.sbFadeSpeed;
                    }
                    window.Repaint();
                }, 16);
            }
        }, PM_SETTINGS.sbHideDelayMs);
    }
}

function set_pm_top_from_sb(y) {
    const sb = get_pm_scrollbar_rect();
    if (!sb || sb.maxThumbY <= 0)
        return;
    const ratio = Math.max(0, Math.min(1, (y - sb.y - pmSbGrabOffset) / sb.maxThumbY));
    const maxTop = Math.max(0, items.length - visible());
    top = Math.round(ratio * maxTop);
    clamp_top();
    wake_pm_scrollbar();
    window.Repaint();
}

function format_total_duration(sec) {
    const total = Math.max(0, Math.floor(sec));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
    const ss = String(s).padStart(2, "0");
    return h > 0 ? (h + ":" + mm + ":" + ss) : (mm + ":" + ss);
}

// --- ЕДИНЫЙ JSON ПОСЛЕДНИХ ТРЕКОВ И РЕЖИМА ПОДКАСТОВ ---
function load_last_tracks_data() {
    try {
        if (utils.IsFile(LAST_TRACKS_FILE)) {
            const obj = JSON.parse(utils.ReadTextFile(LAST_TRACKS_FILE));
            if (obj && typeof obj === "object")
                return obj;
        }
    } catch (e) { }
    return {};
}

function save_last_tracks_data(data) {
    try {
        utils.WriteTextFile(LAST_TRACKS_FILE, JSON.stringify(data, null, 2));
    } catch (e) { }
}

function is_podcast_playlist_by_name(plName, dataObj) {
    const data = dataObj || load_last_tracks_data();
    const entry = data[plName];
    return Boolean(entry && typeof entry === "object" && entry.podcast === true);
}

function find_last_track_index_in_playlist(p) {
    if (p < 0 || p >= plman.PlaylistCount)
        return 0;
    const list = plman.GetPlaylistItems(p);
    if (list.Count === 0)
        return -1;

    const plName = plman.GetPlaylistName(p);
    const data = load_last_tracks_data();
    const entry = data[plName];
    let savedKey = "";

    if (typeof entry === "string") {
        savedKey = entry;
    } else if (entry && typeof entry === "object") {
        if (entry.podcast === true && entry.lastKey) {
            savedKey = String(entry.lastKey);
        } else if (entry.key) {
            savedKey = String(entry.key);
        }
    }

    if (savedKey) {
        const normSaved = normalize_track_key(savedKey);
        for (let i = 0; i < list.Count; i++) {
            const h = list[i];
            if (normalize_track_key(h.Path, h.SubSong) === normSaved) {
                return i;
            }
        }
    }
    return 0;
}

function toggle_podcast_playlist(idx) {
    if (idx < 0 || idx >= plman.PlaylistCount)
        return;
    const plName = plman.GetPlaylistName(idx);
    const data = load_last_tracks_data();
    const cur = data[plName];

    if (cur && typeof cur === "object" && cur.podcast === true) {
        const lastKey = cur.lastKey || "";
        const lastTime = (lastKey && cur.positions && cur.positions[lastKey]) ? (cur.positions[lastKey].time || 0) : 0;
        if (lastKey) {
            data[plName] = {
                key: lastKey,
                time: lastTime
            };
        } else {
            delete data[plName];
        }
    } else {
        const prevKey = (cur && typeof cur === "object") ? (cur.key || "") : (typeof cur === "string" ? cur : "");
        const prevTime = (cur && typeof cur === "object" && typeof cur.time === "number") ? cur.time : 0;
        const positions = {};
        if (prevKey) {
            positions[prevKey] = {
                time: prevTime,
                duration: 0
            };
        }
        data[plName] = {
            podcast: true,
            lastKey: prevKey,
            positions: positions
        };
    }

    save_last_tracks_data(data);
    const playing = plman.GetPlayingItemLocation();
    if (fb.IsPlaying && playing.IsValid && playing.PlaylistIndex === idx) {
        const shouldStop = Boolean(data[plName] && data[plName].podcast === true);
        try {
            if (typeof fb.IsMainMenuCommandChecked === "function") {
                const isChecked = fb.IsMainMenuCommandChecked("Playback/Stop after current");
                if (Boolean(isChecked) !== shouldStop) {
                    fb.RunMainMenuCommand("Playback/Stop after current");
                }
            }
        } catch (e) { }
    }
    window.NotifyOthers("podcast_mode_changed", plName);
    refresh();
}

let customLocks = load_playlist_locks();
function is_pl_locked(idx) {
    return is_playlist_locked(idx, customLocks);
}

function toggle_playlist_lock(idx) {
    if (idx < 0 || idx >= plman.PlaylistCount)
        return;
    const name = plman.GetPlaylistName(idx);
    const nextState = !is_pl_locked(idx);
    if (nextState) {
        customLocks[name] = true;
    } else {
        delete customLocks[name];
    }
    save_playlist_locks(customLocks);
    window.NotifyOthers("playlist_locks_changed", JSON.stringify(customLocks));
    refresh();
}

function visible() {
    return Math.max(1, Math.floor(window.Height / get_pm_row_h()));
}
function clamp_top() {
    top = Math.max(0, Math.min(top, Math.max(0, items.length - visible())));
}
function get_playlist_stats(idx) {
    const plItems = plman.GetPlaylistItems(idx);
    const total = plItems.Count;
    if (total === 0)
        return {
            count: 0,
            totalSec: 0,
            isRadio: false
        };
    let totalSec = 0;
    const sample = Math.min(total, 40);
    let radioCount = 0;
    for (let i = 0; i < total; i++) {
        const h = plItems[i];
        if (i < sample && is_http_url(h.Path)) {
            radioCount++;
        }
        const len = h.Length;
        if (len > 0) {
            totalSec += len;
        }
    }
    return {
        count: total,
        totalSec: Math.round(totalSec),
        isRadio: radioCount > sample / 2
    };
}
// --- СГЛАЖЕННЫЕ ВЕКТОРНЫЕ ИНДИКАТОРЫ СТАТУСА (ПАПКА / РАДИО / ЗАМОК / НАУШНИКИ) ---
const statusIconCache = {};
function dispose_status_icons() {
    for (const k in statusIconCache) {
        if (statusIconCache[k]) {
            try {
                statusIconCache[k].Dispose();
            } catch (e) { }
        }
        delete statusIconCache[k];
    }
}
function get_status_icon_bmp(type, col, size) {
    const iconSize = Math.max(8, size || PM_SETTINGS.statusIconSize || 14);
    const bgCol = uiTheme.bg || 0xFF111113;
    const key = type + "" + iconSize + "" + (col >>> 0) + "_" + (bgCol >>> 0);
    if (!statusIconCache[key]) {
        const scale = 4;
        const big = iconSize * scale;
        const bmp = gdi.CreateImage(big, big);
        const g = bmp.GetGraphics();
        g.SetSmoothingMode(4);
        const shift = -2;
        const softCol = ((0x77 << 24) | (col & 0x00FFFFFF)) >>> 0;
        const fillCol = ((0x33 << 24) | (col & 0x00FFFFFF)) >>> 0;
        const k = big / 48;
        if (type === "folder") {
            const lw = 4.2 * k;
            g.FillRoundRect(4 * k + shift, 8 * k + shift, 18 * k, 8 * k, 3 * k, 3 * k, col);
            g.FillRoundRect(4 * k + shift, 13 * k + shift, 40 * k, 27 * k, 4 * k, 4 * k, fillCol);
            g.DrawRoundRect(4 * k + shift, 13 * k + shift, 40 * k, 27 * k, 4 * k, 4 * k, lw, col);
        } else if (type === "radio") {
            const cx = 24 * k + shift;
            const cy = 24 * k + shift;
            g.FillEllipse(cx - 4.5 * k, cy - 4.5 * k, 9 * k, 9 * k, col);
            g.DrawEllipse(cx - 11.5 * k, cy - 11.5 * k, 23 * k, 23 * k, 4.0 * k, col);
            g.DrawEllipse(cx - 19 * k, cy - 19 * k, 38 * k, 38 * k, 3.6 * k, softCol);
        } else if (type === "lock") {
            const lw = 4.4 * k;
            g.DrawRoundRect(13 * k + shift, 5 * k + shift, 22 * k, 22 * k, 11 * k, 11 * k, lw, col);
            g.FillRoundRect(9 * k + shift, 20 * k + shift, 30 * k, 22 * k, 5 * k, 5 * k, col);
            g.FillEllipse(21.5 * k + shift, 26 * k + shift, 5 * k, 5 * k, bgCol);
            g.FillSolidRect(22.8 * k + shift, 29 * k + shift, 2.4 * k, 6 * k, bgCol);
        } else if (type === "podcast") {
            const lw = 4.5 * k;
            const bandLeft = 9 * k + shift;
            const bandRight = 39 * k + shift;
            const bandTop = 7 * k + shift;
            const bandW = 30 * k;
            const bandH = 26 * k;
            const bandBmp = gdi.CreateImage(big, Math.ceil(big * 0.54));
            const gb = bandBmp.GetGraphics();
            gb.SetSmoothingMode(4);
            gb.DrawEllipse(bandLeft, bandTop, bandW, bandH, lw, col);
            bandBmp.ReleaseGraphics(gb);
            g.DrawImage(bandBmp, 0, 0, bandBmp.Width, bandBmp.Height, 0, 0, bandBmp.Width, bandBmp.Height);
            try {
                bandBmp.Dispose();
            } catch (e) { }
            g.FillSolidRect(bandLeft - lw * 0.5, 19 * k + shift, lw, 9 * k, col);
            g.FillSolidRect(bandRight - lw * 0.5, 19 * k + shift, lw, 9 * k, col);
            g.FillRoundRect(4 * k + shift, 22 * k + shift, 13 * k, 19 * k, 5.5 * k, 5.5 * k, col);
            g.FillRoundRect(31 * k + shift, 22 * k + shift, 13 * k, 19 * k, 5.5 * k, 5.5 * k, col);
        }
        bmp.ReleaseGraphics(g);
        statusIconCache[key] = bmp;
    }
    return statusIconCache[key];
}
function draw_status_icon(gr, type, x, y, col, size) {
    const s = size || PM_SETTINGS.statusIconSize || 14;
    gr.SetInterpolationMode(7);
    const bmp = get_status_icon_bmp(type, col, s);
    gr.DrawImage(bmp, x, y, s, s, 0, 0, bmp.Width, bmp.Height);
}
function load_folder_links() {
    try {
        if (utils.IsFile(FOLDER_LINKS_FILE)) {
            const obj = JSON.parse(utils.ReadTextFile(FOLDER_LINKS_FILE));
            if (obj && typeof obj === "object")
                return obj;
        }
    } catch (e) { }
    return {};
}
function save_folder_links(links) {
    try {
        utils.WriteTextFile(FOLDER_LINKS_FILE, JSON.stringify(links, null, 2));
    } catch (e) { }
}
function to_portable_rel_folder(inputPath) {
    if (!inputPath)
        return "";
    let clean = String(inputPath).split('/').join(BS).trim();
    while (clean.endsWith(BS))
        clean = clean.slice(0, -1);
    while (clean.startsWith(BS))
        clean = clean.slice(1);
    const lowClean = clean.toLowerCase();
    const lowRoot = ROOT_DIR.toLowerCase();
    if (lowClean.indexOf(lowRoot) === 0) {
        return clean.slice(ROOT_DIR.length);
    }
    if (lowClean.indexOf("data" + BS + "music" + BS) === 0 || lowClean === "data" + BS + "music") {
        return clean;
    }
    const idxDataMusic = lowClean.lastIndexOf(BS + "data" + BS + "music" + BS);
    if (idxDataMusic >= 0) {
        return clean.slice(idxDataMusic + 1);
    }
    const idxMusic = lowClean.lastIndexOf(BS + "music" + BS);
    if (idxMusic >= 0) {
        return "Data" + BS + clean.slice(idxMusic + 1);
    }
    return clean;
}

function resolve_linked_folder(relPath) {
    if (!relPath)
        return "";
    let p = to_portable_rel_folder(relPath);
    if (!p)
        return "";
    if (p.indexOf(":") === 1)
        return p;
    const low = p.toLowerCase();
    if (low.indexOf("data" + BS) === 0 || low.indexOf("music" + BS) === 0) {
        return ROOT_DIR + p;
    }
    return ROOT_DIR + "Data" + BS + "Music" + BS + p;
}

function scan_audio_files_in_folder(dirPath, outList) {
    if (!dirPath)
        return;
    let cleanDir = String(dirPath).trim();
    while (cleanDir.endsWith(BS))
        cleanDir = cleanDir.slice(0, -1);

    try {
        const fso = new ActiveXObject("Scripting.FileSystemObject");
        if (!fso.FolderExists(cleanDir))
            return;

        function walk_folder(folderObj) {
            const filesEnum = new Enumerator(folderObj.Files);
            for (; !filesEnum.atEnd(); filesEnum.moveNext()) {
                const f = filesEnum.item();
                const fPath = String(f.Path);
                const dot = fPath.lastIndexOf(".");
                const ext = dot > 0 ? fPath.slice(dot + 1).toLowerCase() : "";
                if (AUDIO_ONLY_EXTS[ext]) {
                    outList.push(fPath);
                }
            }
            const subEnum = new Enumerator(folderObj.SubFolders);
            for (; !subEnum.atEnd(); subEnum.moveNext()) {
                try {
                    walk_folder(subEnum.item());
                } catch (subErr) { }
            }
        }

        walk_folder(fso.GetFolder(cleanDir));
    } catch (err) {
        const extKeys = Object.keys(AUDIO_ONLY_EXTS);
        for (let e = 0; e < extKeys.length; e++) {
            try {
                const files = utils.Glob(cleanDir + BS + "*." + extKeys[e]);
                if (Array.isArray(files)) {
                    for (let i = 0; i < files.length; i++) {
                        if (files[i] && utils.IsFile(files[i])) {
                            outList.push(files[i]);
                        }
                    }
                }
            } catch (e2) { }
        }
    }
}

function get_music_subfolders() {
    const found = [];
    const seen = {};
    function add_candidate(absDir) {
        if (!absDir)
            return;
        const rel = to_portable_rel_folder(absDir);
        if (!rel)
            return;
        const key = rel.toLowerCase();
        if (seen[key])
            return;
        seen[key] = true;
        const shortName = rel.slice(rel.lastIndexOf(BS) + 1);
        found.push({
            name: shortName,
            rel: rel
        });
    }
    if (PM_SETTINGS.scanMusicSubfolders) {
        const musicRoot = ROOT_DIR + "Data" + BS + "Music";
        try {
            const fso = new ActiveXObject("Scripting.FileSystemObject");
            if (fso.FolderExists(musicRoot)) {
                const subEnum = new Enumerator(fso.GetFolder(musicRoot).SubFolders);
                for (; !subEnum.atEnd(); subEnum.moveNext()) {
                    const subFolder = subEnum.item();
                    const subName = String(subFolder.Name || "");
                    if (!subName || subName.charAt(0) === ".")
                        continue;
                    add_candidate(String(subFolder.Path));
                }
            }
        } catch (e) { }
    }
    for (let p = 0; p < plman.PlaylistCount; p++) {
        const list = plman.GetPlaylistItems(p);
        for (let i = 0; i < list.Count; i++) {
            const path = list[i].Path;
            if (!path || is_http_url(path))
                continue;
            const lastBs = path.lastIndexOf(BS);
            if (lastBs > 0) {
                add_candidate(path.slice(0, lastBs));
            }
        }
    }
    for (let p = 0; p < plman.PlaylistCount; p++) {
        const name = plman.GetPlaylistName(p);
        const test1 = ROOT_DIR + "Data" + BS + "Music" + BS + name;
        const probe1 = [];
        scan_audio_files_in_folder(test1, probe1);
        if (probe1.length > 0)
            add_candidate(test1);
    }
    found.sort((a, b) => a.name.localeCompare(b.name));
    return found;
}

function sync_playlist_with_folder(p, relFolder) {
    if (p < 0 || p >= plman.PlaylistCount || is_pl_locked(p))
        return false;
    const absDir = resolve_linked_folder(relFolder);
    if (!absDir)
        return false;

    const diskFiles = [];
    scan_audio_files_in_folder(absDir, diskFiles);
    diskFiles.sort((a, b) => a.localeCompare(b));

    if (diskFiles.length === 0) {
        try {
            const fsoCheck = new ActiveXObject("Scripting.FileSystemObject");
            if (!fsoCheck.FolderExists(absDir)) {
                if (typeof fb.ShowPopupMessage === "function") {
                    fb.ShowPopupMessage(L("pm_sync_not_found", absDir), L("pm_sync_title"));
                }
                return false;
            }
        } catch (e) { }
    }

    const diskMap = {};
    for (let i = 0; i < diskFiles.length; i++) {
        diskMap[diskFiles[i].toLowerCase()] = diskFiles[i];
    }

    const curItems = plman.GetPlaylistItems(p);
    const existingMap = {};
    const missingIndices = [];

    for (let i = 0; i < curItems.Count; i++) {
        const path = curItems[i].Path;
        if (is_http_url(path))
            continue;
        const lowPath = path.toLowerCase();
        if (!diskMap[lowPath] || !utils.IsFile(path)) {
            missingIndices.push(i);
        } else {
            existingMap[lowPath] = true;
        }
    }

    let changed = false;
    if (missingIndices.length > 0) {
        plman.UndoBackup(p);
        plman.ClearPlaylistSelection(p);
        plman.SetPlaylistSelection(p, missingIndices, true);
        plman.RemovePlaylistSelection(p, false);
        changed = true;
    }

    const toAdd = [];
    for (let i = 0; i < diskFiles.length; i++) {
        const f = diskFiles[i];
        if (!existingMap[f.toLowerCase()]) {
            toAdd.push(f);
        }
    }

    if (toAdd.length > 0) {
        if (!changed)
            plman.UndoBackup(p);
        plman.AddLocations(p, toAdd, false);
        changed = true;
    }

    return changed;
}

function sync_all_linked_playlists() {
    const links = load_folder_links();
    let anyChanged = false;
    for (let p = 0; p < plman.PlaylistCount; p++) {
        const plName = plman.GetPlaylistName(p);
        if (links[plName] && !is_pl_locked(p)) {
            if (sync_playlist_with_folder(p, links[plName])) {
                anyChanged = true;
            }
        }
    }
    if (anyChanged) {
        refresh();
        window.NotifyOthers("playlist_synced", "");
    }
    return anyChanged;
}
function prompt_link_folder(p, menuX, menuY) {
    if (p < 0 || p >= plman.PlaylistCount)
        return;
    const plName = plman.GetPlaylistName(p);
    const links = load_folder_links();
    const currentRel = links[plName] || ("Data" + BS + "Music" + BS + plName);
    const folders = get_music_subfolders();
    let chosenRel = "";
    if (folders.length > 0 && typeof menuX === "number" && typeof menuY === "number") {
        const subMenu = window.CreatePopupMenu();
        for (let i = 0; i < folders.length; i++) {
            const isCurrent = (folders[i].rel.toLowerCase() === currentRel.toLowerCase());
            subMenu.AppendMenuItem(isCurrent ? 0x0008 : 0, i + 1, folders[i].name + "   (" + folders[i].rel + ")");
        }
        subMenu.AppendMenuSeparator();
        subMenu.AppendMenuItem(0, 1000, L("pm_folder_manual"));
        const pick = subMenu.TrackPopupMenu(menuX, menuY);
        if (pick === 0)
            return;
        if (pick >= 1 && pick <= folders.length) {
            chosenRel = folders[pick - 1].rel;
        }
    }
    if (!chosenRel) {
        isModalOpenInPlaylist = true;
        window.NotifyOthers("open_input_dialog", JSON.stringify({
            id: "pm_link_folder",
            title: L("pm_folder_title", plName),
            prompt: L("pm_folder_prompt"),
            value: currentRel,
            meta: p
        }));
        return;
    }
    apply_linked_folder_to_playlist(p, chosenRel);
}

function apply_linked_folder_to_playlist(p, relFolder) {
    if (p < 0 || p >= plman.PlaylistCount)
        return;
    const plName = plman.GetPlaylistName(p);
    const links = load_folder_links();
    links[plName] = relFolder;
    save_folder_links(links);
    sync_playlist_with_folder(p, relFolder);
    window.SetTimeout(() => {
        refresh();
        window.NotifyOthers("playlist_synced", "");
    }, 150);
}

function unlink_playlist_folder(p) {
    if (p < 0 || p >= plman.PlaylistCount)
        return;
    const plName = plman.GetPlaylistName(p);
    const links = load_folder_links();
    if (links[plName]) {
        delete links[plName];
        save_folder_links(links);
        refresh();
    }
}
function clean_playlist_items(p) {
    if (p < 0 || p >= plman.PlaylistCount || is_pl_locked(p))
        return false;
    const plItems = plman.GetPlaylistItems(p);
    const badIndices = [];
    const seen = {};
    for (let i = 0; i < plItems.Count; i++) {
        const h = plItems[i];
        const path = h.Path;
        const isRadio = is_http_url(path);
        if (!isRadio) {
            const dot = path.lastIndexOf('.');
            const ext = dot > 0 ? path.slice(dot + 1).toLowerCase() : '';
            if (!AUDIO_EXTS[ext]) {
                badIndices.push(i);
                continue;
            }
        }
        const key = path.toLowerCase() + '|' + h.SubSong;
        if (seen[key]) {
            badIndices.push(i);
        } else {
            seen[key] = true;
        }
    }
    if (badIndices.length > 0) {
        plman.ClearPlaylistSelection(p);
        plman.SetPlaylistSelection(p, badIndices, true);
        plman.RemovePlaylistSelection(p, false);
        return true;
    }
    return false;
}
function refresh() {
    clear_pm_marquee_bmp();
    items = [];
    const links = load_folder_links();
    const lastTracksData = load_last_tracks_data();
    const count = plman.PlaylistCount;
    for (let i = 0; i < count; i++) {
        const name = plman.GetPlaylistName(i);
        const stats = get_playlist_stats(i);
        items.push({
            index: i,
            name: name,
            count: stats.count,
            totalSec: stats.totalSec,
            locked: is_pl_locked(i),
            linkedFolder: links[name] || "",
            isPodcast: is_podcast_playlist_by_name(name, lastTracksData),
            isRadio: stats.isRadio
        });
    }
    clamp_top();
    window.Repaint();
}
function row_at(y) {
    const r = top + Math.floor(y / get_pm_row_h());
    return r >= 0 && r < items.length ? r : -1;
}
function is_playlist_name_taken(candidate, excludeIdx) {
    const low = String(candidate || "").trim().toLowerCase();
    if (!low)
        return false;
    for (let i = 0; i < plman.PlaylistCount; i++) {
        if (i === excludeIdx)
            continue;
        if (String(plman.GetPlaylistName(i) || "").trim().toLowerCase() === low) {
            return true;
        }
    }
    return false;
}

function get_unique_playlist_name(baseName, excludeIdx) {
    const clean = String(baseName || "").trim() || L("pm_new_default");
    if (!is_playlist_name_taken(clean, excludeIdx)) {
        return clean;
    }
    let counter = 2;
    while (true) {
        const candidate = clean + " (" + counter + ")";
        if (!is_playlist_name_taken(candidate, excludeIdx)) {
            return candidate;
        }
        counter++;
    }
}

function execute_rename_playlist(idx, newNameRaw) {
    if (idx < 0 || idx >= plman.PlaylistCount)
        return;
    const oldName = plman.GetPlaylistName(idx);
    const clean = String(newNameRaw || "").trim();
    if (clean === "")
        return;
    const uniqueName = get_unique_playlist_name(clean, idx);
    if (uniqueName === oldName)
        return;
    plman.RenamePlaylist(idx, uniqueName);
    const links = load_folder_links();
    if (links[oldName]) {
        links[uniqueName] = links[oldName];
        delete links[oldName];
        save_folder_links(links);
    }
    if (customLocks[oldName]) {
        customLocks[uniqueName] = true;
        delete customLocks[oldName];
        save_playlist_locks(customLocks);
        window.NotifyOthers("playlist_locks_changed", JSON.stringify(customLocks));
    }
    const ltData = load_last_tracks_data();
    if (ltData[oldName]) {
        ltData[uniqueName] = ltData[oldName];
        delete ltData[oldName];
        save_last_tracks_data(ltData);
        window.NotifyOthers("podcast_mode_changed", uniqueName);
    }
}

function create_new_playlist() {
    const defaultName = get_unique_playlist_name(L("pm_new_default"), -1);
    isModalOpenInPlaylist = true;
    window.NotifyOthers("open_input_dialog", JSON.stringify({
        id: "pm_create_playlist",
        title: L("pm_new_title"),
        prompt: L("pm_new_prompt"),
        value: defaultName,
        meta: null
    }));
}

let pendingDeletePlaylistIdx = -1;

function execute_delete_playlist(idx) {
    if (idx < 0 || idx >= plman.PlaylistCount || is_pl_locked(idx))
        return;
    const delName = plman.GetPlaylistName(idx);
    unlink_playlist_folder(idx);
    plman.RemovePlaylist(idx);
    const ltData = load_last_tracks_data();
    if (ltData[delName]) {
        delete ltData[delName];
        save_last_tracks_data(ltData);
    }
}

function request_delete_playlist(idx) {
    if (idx < 0 || idx >= plman.PlaylistCount || is_pl_locked(idx))
        return;
    const delName = plman.GetPlaylistName(idx);
    const cnt = get_playlist_stats(idx).count;
    pendingDeletePlaylistIdx = idx;
    isModalOpenInPlaylist = true;
    window.NotifyOthers("open_confirm_dialog", JSON.stringify({
        id: "pm_delete_playlist",
        title: L("pm_del_confirm_title"),
        message: L("pm_del_confirm_msg", delName, cnt)
    }));
}

function rename_playlist(idx) {
    if (idx < 0 || idx >= plman.PlaylistCount || is_pl_locked(idx))
        return;
    const oldName = plman.GetPlaylistName(idx);
    isModalOpenInPlaylist = true;
    window.NotifyOthers("open_input_dialog", JSON.stringify({
        id: "pm_rename_playlist",
        title: L("pm_rename_title"),
        prompt: L("pm_rename_prompt"),
        value: oldName,
        meta: idx
    }));
}

function on_paint(gr) {
    if (typeof dbg_paint_start === "function") dbg_paint_start();
    const rowH = get_pm_row_h();
    const w = window.Width,
        h = window.Height;
    if (w <= 0 || h <= 0) {
        if (typeof dbg_paint_end === "function") dbg_paint_end();
        return;
    }
    draw_matte_bg(gr, w, h, uiTheme);
    const baseTextCol = uiTheme.text;
    const subTextCol = uiTheme.text;
    const hoverBgCol = get_hover_color(uiTheme.accent, PM_SETTINGS.hoverBrightness);
    if (!items.length) {
        gr.GdiDrawText(L("pm_empty"), font, baseTextCol, 10, 0, w - 20, h, DT_CENTER | DT_VCENTER | DT_SINGLELINE);
        if (typeof dbg_paint_end === "function") dbg_paint_end();
        return;
    }
    const activeIdx = plman.ActivePlaylist;
    const playingLoc = plman.GetPlayingItemLocation();
    const playingPlaylistIdx = (fb.IsPlaying && playingLoc.IsValid) ? playingLoc.PlaylistIndex : -1;
    let maxCountText = "0";
    for (let k = 0; k < items.length; k++) {
        const cntStr = String(items[k].count);
        if (cntStr.length > maxCountText.length) {
            maxCountText = cntStr;
        }
    }
    const baseCountColW = Math.ceil(gr.CalcTextWidth(maxCountText, countFont)) + 2;
    const pmSb = get_pm_scrollbar_rect();
    const rightMargin = pmSb ? (pmSb.w + 8) : 10;
    for (let i = top, y = 0; i < items.length && y < h; ++i, y += rowH) {
        const item = items[i];
        const isActive = (i === activeIdx);
        const isPlaying = (i === playingPlaylistIdx);
        const isDragTarget = (i === dragHoverRow);
        const isHover = (i === hoverRow && dragFrom < 0 && dragHoverRow < 0 && !pmSbDrag);
        if (isDragTarget) {
            gr.FillSolidRect(0, y, w, rowH, uiTheme.accent);
            gr.DrawRect(0, y, w - 1, rowH - 1, 1, uiTheme.selText);
        } else if (isPlaying) {
            gr.FillSolidRect(0, y, w, rowH, uiTheme.accent);
        } else if ((isActive || isHover) && PM_SETTINGS.hoverBrightness > 0) {
            gr.FillSolidRect(0, y, w, rowH, hoverBgCol);
        }
        const f = font;
        const textCol = (isPlaying || isDragTarget) ? uiTheme.selText : baseTextCol;
        const curSubCol = (isPlaying || isDragTarget) ? uiTheme.selText : subTextCol;
        let leftPad = PM_SETTINGS.leftPadding;
        if (isPlaying) {
            gr.FillPolygon(textCol, 0, [
                12, y + Math.round(rowH / 2) - 5,
                20, y + Math.round(rowH / 2),
                12, y + Math.round(rowH / 2) + 5
            ]);
            leftPad = PM_SETTINGS.playingLeftPad;
        }
        const showTotalDur = (hoverCountRow === i && !item.isRadio && item.totalSec > 0);
        const rightText = showTotalDur ? format_total_duration(item.totalSec) : String(item.count);
        const colW = showTotalDur
            ? Math.max(baseCountColW, Math.ceil(gr.CalcTextWidth(rightText, countFont)) + 2)
            : baseCountColW;
        const countX = w - colW - rightMargin;
        gr.GdiDrawText(rightText, countFont, curSubCol, countX, y, colW, rowH, DT_RIGHT | DT_VCENTER | DT_SINGLELINE);
        let rightLimit = countX - 8;
        if (PM_SETTINGS.showStatusIcons) {
            const iconBox = Math.max(8, Math.min(rowH - 4, PM_SETTINGS.statusIconSize || 14));
            const iconGap = 5;
            const iconY = y + Math.round((rowH - iconBox) / 2);
            const iconCol = (isPlaying || isDragTarget)
                ? uiTheme.selText
                : (((0xBB << 24) | (baseTextCol & 0x00FFFFFF)) >>> 0);
            if (item.locked) {
                rightLimit -= iconBox;
                draw_status_icon(gr, "lock", rightLimit, iconY, iconCol, iconBox);
                rightLimit -= iconGap;
            }
            if (item.linkedFolder) {
                rightLimit -= iconBox;
                draw_status_icon(gr, "folder", rightLimit, iconY, iconCol, iconBox);
                rightLimit -= iconGap;
            }
            if (item.isPodcast) {
                rightLimit -= iconBox;
                draw_status_icon(gr, "podcast", rightLimit, iconY, iconCol, iconBox);
                rightLimit -= iconGap;
            }
            if (item.isRadio) {
                rightLimit -= iconBox;
                draw_status_icon(gr, "radio", rightLimit, iconY, iconCol, iconBox);
                rightLimit -= iconGap;
            }
        }
        const nameW = Math.max(20, rightLimit - leftPad - 4);
        const fullTextW = Math.ceil(gr.CalcTextWidth(item.name, f));
        if ((isHover || isPlaying) && i === pmMarqueeRow && fullTextW > nameW) {
            pmMarqueeMaxOffset = fullTextW - nameW + 6;
            const shiftX = Math.max(0, Math.round(pmMarqueeOffset));
            const bmp = get_pm_marquee_bmp(item.name, f, textCol, fullTextW, rowH);
            const drawW = Math.min(nameW, bmp.Width - shiftX);
            if (drawW > 0) {
                gr.DrawImage(bmp, leftPad, y, drawW, rowH, shiftX, 0, drawW, rowH);
            }
        } else {
            if (i === pmMarqueeRow && fullTextW <= nameW) {
                pmMarqueeMaxOffset = 0;
                pmMarqueeOffset = 0;
                clear_pm_marquee_bmp();
            }
            gr.GdiDrawText(item.name, f, textCol, leftPad, y, nameW, rowH, DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
        }
    }
    if (dropTo >= 0) {
        const dy = Math.min(h - 2, Math.max(0, (dropTo - top) * rowH - 1));
        gr.FillSolidRect(0, dy, w, 2, 0xFFFFFFFF);
    }
    if (pmSb && pmSbOpacity > 0.01) {
        const rawBg = (uiTheme.sliderBg !== undefined) ? uiTheme.sliderBg : 0xFF373A40;
        const baseBgAlpha = (rawBg >>> 24) || 0xFF;
        const bgAlpha = Math.round(baseBgAlpha * pmSbOpacity);
        const trackBg = ((bgAlpha << 24) | (rawBg & 0x00FFFFFF)) >>> 0;
        gr.FillRoundRect(pmSb.x, pmSb.y, pmSb.w, pmSb.h, 3, 3, trackBg);
        const rawAccent = (uiTheme.accent || 0xFFFF8C00) >>> 0;
        const baseThumbAlpha = (pmSbDrag || pmSbHover) ? 0xFF : 0xDD;
        const thumbAlpha = Math.round(baseThumbAlpha * pmSbOpacity);
        const thumbCol = ((thumbAlpha << 24) | (rawAccent & 0x00FFFFFF)) >>> 0;
        gr.FillRoundRect(pmSb.x + 1, pmSb.thumbY + 1, Math.max(2, pmSb.w - 2), Math.max(10, pmSb.thumbH - 2), 2, 2, thumbCol);
    }
    if (typeof dbg_paint_end === "function") dbg_paint_end();

}
function on_mouse_lbtn_down(x, y) {
    if (typeof dbg_mark_user_click === "function") dbg_mark_user_click();
    const sb = get_pm_scrollbar_rect();
    if (sb && x >= sb.x - 4) {
        pmSbDrag = true;
        wake_pm_scrollbar();
        if (y >= sb.thumbY && y <= sb.thumbY + sb.thumbH) {
            pmSbGrabOffset = y - sb.thumbY;
        } else {
            pmSbGrabOffset = Math.round(sb.thumbH / 2);
            set_pm_top_from_sb(y);
        }
        window.Repaint();
        return;
    }
    const r = row_at(y);
    if (r >= 0) {
        plman.ActivePlaylist = r;
        window.NotifyOthers("scroll_to_playing", r);
        downAt = {
            x: x,
            y: y,
            row: r
        };
        window.Repaint();
    } else {
        downAt = null;
    }
}
function on_mouse_lbtn_up(x, y) {
    if (pmSbDrag) {
        pmSbDrag = false;
        wake_pm_scrollbar();
        window.Repaint();
        return;
    }
    if (dragFrom >= 0 && dropTo >= 0) {
        let dest = dropTo > dragFrom ? dropTo - 1 : dropTo;
        if (dest !== dragFrom && dest >= 0 && dest < items.length) {
            plman.MovePlaylist(dragFrom, dest);
        }
    }
    dragFrom = -1;
    dropTo = -1;
    downAt = null;
    window.Repaint();
}
let lastPmMouseMoveMs = 0;
function on_mouse_move(x, y, mask) {
    const nowMs = Date.now();
    if (!pmSbDrag && !downAt && (nowMs - lastPmMouseMoveMs) < 25) {
        return;
    }
    lastPmMouseMoveMs = nowMs;
    wake_pm_scrollbar();
    if (pmSbDrag) {
        if (mask & 1) {
            set_pm_top_from_sb(y);
        } else {
            pmSbDrag = false;
        }
        return;
    }
    const sb = get_pm_scrollbar_rect();
    const overSb = Boolean(sb && x >= sb.x - 4);
    const newHover = overSb ? -1 : row_at(y);
    const sbOffset = sb ? (sb.w + 4) : 0;
    const countLeft = window.Width - PM_SETTINGS.countWidth - 14 - sbOffset;
    const newCountHover = (!overSb && newHover >= 0 && x >= countLeft) ? newHover : -1;
    let needRepaint = false;
    if (overSb !== pmSbHover || newHover !== hoverRow || newCountHover !== hoverCountRow) {
        pmSbHover = overSb;
        hoverRow = newHover;
        hoverCountRow = newCountHover;
        update_pm_marquee_target(newHover);
        needRepaint = true;
    }
    if (downAt && (mask & 1)) {
        if (dragFrom < 0 && Math.abs(x - downAt.x) + Math.abs(y - downAt.y) >= 6) {
            dragFrom = downAt.row;
            needRepaint = true;
        }
        if (dragFrom >= 0) {
            const target = top + Math.round(y / get_pm_row_h());
            const newDrop = Math.max(0, Math.min(items.length, target));
            if (newDrop !== dropTo) {
                dropTo = newDrop;
                needRepaint = true;
            }
        }
    }
    if (needRepaint) {
        window.Repaint();
    }
}

function on_mouse_leave() {
    stop_pm_marquee();
    if (hoverRow !== -1 || hoverCountRow !== -1 || pmSbHover) {
        hoverRow = -1;
        hoverCountRow = -1;
        pmSbHover = false;
        window.Repaint();
    }
}

function on_mouse_lbtn_dblclk(x, y) {
    const sb = get_pm_scrollbar_rect();
    if (sb && x >= sb.x - 4)
        return;
    const r = row_at(y);
    if (r < 0) {
        create_new_playlist();
        return;
    }
    if (get_playlist_stats(r).count === 0)
        return;
    const playing = plman.GetPlayingItemLocation();
    if (fb.IsPlaying && playing.IsValid && playing.PlaylistIndex === r) {
        fb.PlayOrPause();
        window.Repaint();
        return;
    }
    const targetTrackIdx = find_last_track_index_in_playlist(r);
    if (targetTrackIdx >= 0) {
        plman.ActivePlaylist = r;
        window.NotifyOthers("manual_track_switch", "");
        plman.ExecutePlaylistDefaultAction(r, targetTrackIdx);
    }
}
function on_mouse_rbtn_up(x, y) {
    if (typeof dbg_mark_user_click === "function") dbg_mark_user_click();
    if (utils.IsKeyPressed(VK_SHIFT))
        return false;
    const r = row_at(y);
    if (r >= 0) {
        plman.ActivePlaylist = r;
        window.Repaint();
    }
    const menu = window.CreatePopupMenu();
    menu.AppendMenuItem(0, 1, L("pm_ctx_create"));
    if (r >= 0) {
        const locked = is_pl_locked(r);
        const plName = plman.GetPlaylistName(r);
        const isPodcast = is_podcast_playlist_by_name(plName);
        menu.AppendMenuItem(locked ? 0x0001 : 0, 2, L("pm_ctx_rename"));
        menu.AppendMenuItem(0, 3, L("pm_ctx_duplicate"));
        menu.AppendMenuItem(locked ? 0x0008 : 0, 9, L("pm_ctx_lock"));
        menu.AppendMenuItem(isPodcast ? 0x0008 : 0, 10, L("pm_ctx_podcast"));
        menu.AppendMenuSeparator();
        const links = load_folder_links();
        const linkedRel = links[plName] || "";
        if (linkedRel) {
            menu.AppendMenuItem(locked ? 0x0001 : 0, 6, L("pm_ctx_sync", linkedRel));
            menu.AppendMenuItem(locked ? 0x0001 : 0, 7, L("pm_ctx_change_folder"));
            menu.AppendMenuItem(locked ? 0x0001 : 0, 8, L("pm_ctx_unlink_folder"));
        } else {
            menu.AppendMenuItem(locked ? 0x0001 : 0, 7, L("pm_ctx_link_folder"));
        }
        menu.AppendMenuSeparator();
        menu.AppendMenuItem(locked ? 0x0001 : 0, 4, L("pm_ctx_delete"));
    }
    const idx = menu.TrackPopupMenu(x, y);
    if (idx === 1) {
        create_new_playlist();
    } else if (idx === 2 && r >= 0 && !is_pl_locked(r)) {
        rename_playlist(r);
    } else if (idx === 3 && r >= 0) {
        const dupName = get_unique_playlist_name(plman.GetPlaylistName(r) + L("pm_copy_suffix"), -1);
        plman.DuplicatePlaylist(r, dupName);
    } else if (idx === 4 && r >= 0 && !is_pl_locked(r)) {
        request_delete_playlist(r);
    } else if (idx === 6 && r >= 0 && !is_pl_locked(r)) {
        const links = load_folder_links();
        const plName = plman.GetPlaylistName(r);
        if (links[plName]) {
            sync_playlist_with_folder(r, links[plName]);
            window.SetTimeout(() => {
                refresh();
                window.NotifyOthers("playlist_synced", "");
            }, 400);
        }
    } else if (idx === 7 && r >= 0 && !is_pl_locked(r)) {
        prompt_link_folder(r, x, y);
    } else if (idx === 8 && r >= 0 && !is_pl_locked(r)) {
        unlink_playlist_folder(r);
    } else if (idx === 9 && r >= 0) {
        toggle_playlist_lock(r);
    } else if (idx === 10 && r >= 0) {
        toggle_podcast_playlist(r);
    }
    return true;
}
function on_mouse_wheel(step) {
    top -= step * PM_SETTINGS.wheelScrollRows;
    clamp_top();
    wake_pm_scrollbar();
    window.Repaint();
}

function on_char(code) {
    if (forward_modal_char(code, isModalOpenInPlaylist))
        return true;
}

function on_key_down(vk) {
    if (forward_modal_keydown(vk, isModalOpenInPlaylist))
        return true;
    if (vk === VK_SPACE) {
        return handle_common_keydown(vk);
    }

    const active = plman.ActivePlaylist;
    if (vk === VK_RETURN) {
        const playing = plman.GetPlayingItemLocation();
        if (fb.IsPlaying && playing.IsValid && playing.PlaylistIndex !== active) {
            plman.ActivePlaylist = playing.PlaylistIndex;
            if (playing.PlaylistIndex < top)
                top = playing.PlaylistIndex;
            if (playing.PlaylistIndex >= top + visible())
                top = playing.PlaylistIndex - visible() + 1;
            window.NotifyOthers("scroll_to_playing", playing.PlaylistIndex);
            window.Repaint();
            return true;
        }
        if (active >= 0 && get_playlist_stats(active).count > 0) {
            const targetIdx = find_last_track_index_in_playlist(active);
            if (targetIdx >= 0) {
                window.NotifyOthers("manual_track_switch", "");
                plman.ExecutePlaylistDefaultAction(active, targetIdx);
                return true;
            }
        }
    }
    if (vk === VK_DELETE && active >= 0) {
        if (is_pl_locked(active))
            return true;
        request_delete_playlist(active);
        return true;
    }
    if (vk === VK_F2 && active >= 0) {
        if (is_pl_locked(active))
            return true;
        rename_playlist(active);
        return true;
    }
    if ((vk === VK_UP || vk === VK_DOWN) && items.length > 0) {
        const next = Math.max(0, Math.min(items.length - 1, active + (vk === VK_UP ? -1 : 1)));
        plman.ActivePlaylist = next;
        if (next < top)
            top = next;
        if (next >= top + visible())
            top = next - visible() + 1;
        window.Repaint();
        return true;
    }
    return false;
}
function resolve_drop_target(y) {
    const r = row_at(y);
    if (r >= 0)
        return r;
    return plman.ActivePlaylist >= 0 ? plman.ActivePlaylist : -1;
}
function on_drag_enter(action, x, y) {
    const target = resolve_drop_target(y);
    if (target >= 0 && is_pl_locked(target)) {
        action.Effect = 0;
        dragHoverRow = -1;
    } else {
        action.Effect = action.AllowedEffects !== undefined ? action.AllowedEffects : 7;
        dragHoverRow = target;
    }
    window.Repaint();
}

function on_drag_over(action, x, y) {
    const target = resolve_drop_target(y);
    let newHover = -1;
    if (target >= 0 && is_pl_locked(target)) {
        action.Effect = 0;
    } else {
        action.Effect = action.AllowedEffects !== undefined ? action.AllowedEffects : 7;
        newHover = target;
    }
    if (dragHoverRow !== newHover) {
        dragHoverRow = newHover;
        window.Repaint();
    }
}

function on_drag_leave() {
    dragHoverRow = -1;
    window.Repaint();
}
function on_drag_drop(action, x, y) {
    let target = resolve_drop_target(y);
    dragHoverRow = -1;
    if (target >= 0 && is_pl_locked(target)) {
        window.Repaint();
        return;
    }
    if (target < 0) {
        target = plman.CreatePlaylist(0, 'Default');
        plman.ActivePlaylist = target;
    }
    const base = get_playlist_stats(target).count;
    plman.UndoBackup(target);
    plman.ClearPlaylistSelection(target);
    action.Playlist = target;
    action.Base = base;
    action.ToSelect = true;
    window.Repaint();
}
function on_size() {
    get_panel_global_pos();
    clamp_top();
}
function on_playlist_switch() {
    refresh();
}
function cleanup_deleted_locks() {
    if (!customLocks || typeof customLocks !== "object")
        return;
    const existingNames = {};
    for (let i = 0; i < plman.PlaylistCount; i++) {
        existingNames[plman.GetPlaylistName(i)] = true;
    }
    let changed = false;
    const lockedNames = Object.keys(customLocks);
    for (let j = 0; j < lockedNames.length; j++) {
        const name = lockedNames[j];
        if (!existingNames[name]) {
            delete customLocks[name];
            changed = true;
        }
    }
    if (changed) {
        save_playlist_locks(customLocks);
        window.NotifyOthers("playlist_locks_changed", JSON.stringify(customLocks));
    }
}

function on_playlists_changed() {
    cleanup_deleted_locks();
    refresh();
}

function on_playlist_items_added(p) {
    if (!clean_playlist_items(p)) {
        refresh();
    }
}
function on_playlist_items_removed(p) {
    refresh();
}
function on_playback_new_track() {
    window.Repaint();
}
function on_playback_stop() {
    window.Repaint();
}
function on_colours_changed() {
    window.Repaint();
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
            uiTheme = Object.assign(uiTheme, parsed);
            if (parsed._forceReloadEffect && typeof invalidate_effect_cache === "function") {
                invalidate_effect_cache(uiTheme.effect);
                delete uiTheme._forceReloadEffect;
            }
            if (typeof set_active_language === "function" && uiTheme.lang) {
                set_active_language(uiTheme.lang);
            }
            rebuild_pm_fonts();
            dispose_status_icons();
            clear_pm_marquee_bmp();
            clamp_top();
            reset_matte_cache();
            window.Repaint();
        } catch (e) { }
    } else if (name === "modal_closed") {
        isModalOpenInPlaylist = false;
    } else if (name === "modal_opened" || name === "open_theme_presets" || name === "open_font_settings" || name === "open_effect_settings" || name === "open_input_dialog" || name === "open_confirm_dialog" || name === "open_eq_presets" || name === "open_track_info_modal") {
        isModalOpenInPlaylist = true;
    } else if (name === "confirm_dialog_result") {
        if (info === "pm_delete_playlist" && pendingDeletePlaylistIdx >= 0) {
            const targetIdx = pendingDeletePlaylistIdx;
            pendingDeletePlaylistIdx = -1;
            execute_delete_playlist(targetIdx);
        }
    } else if (name === "podcast_progress_updated") {
        refresh();
    } else if (name === "playlist_locks_changed") {
        try {
            customLocks = JSON.parse(info) || {};
            refresh();
        } catch (e) { }
    } else if (name === "input_dialog_result") {
        try {
            const res = JSON.parse(info);
            if (res && res.id === "pm_rename_playlist") {
                execute_rename_playlist(Number(res.meta), res.value);
            } else if (res && res.id === "pm_create_playlist") {
                const clean = String(res.value || "").trim();
                if (clean !== "") {
                    const idx = plman.PlaylistCount;
                    const uniqueName = get_unique_playlist_name(clean, -1);
                    plman.CreatePlaylist(idx, uniqueName);
                    plman.ActivePlaylist = idx;
                }
            } else if (res && res.id === "pm_link_folder") {
                const clean = String(res.value || "").trim();
                if (clean !== "") {
                    apply_linked_folder_to_playlist(Number(res.meta), to_portable_rel_folder(clean));
                }
            }
        } catch (e) { }
    }
}

refresh();
if (PM_SETTINGS.autoSyncFolders) {
    window.SetTimeout(() => {
        sync_all_linked_playlists();
    }, 220);
}
function on_script_unload() {
    if (pmSbFadeTimer) {
        window.ClearInterval(pmSbFadeTimer);
        pmSbFadeTimer = null;
    }
    if (pmSbHideTimeout) {
        window.ClearTimeout(pmSbHideTimeout);
        pmSbHideTimeout = null;
    }
    dispose_status_icons();
    reset_matte_cache(true);
    stop_pm_marquee();
}

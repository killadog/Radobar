// Debug HUD terminal & profiler module for Radobar
// Location: \Data\js\debug_hud.js

const DBG_MAX_LOGS = 180;
let dbgHudEnabled = false;
let dbgPaintT0 = 0;

let dbgFrameCount = 0;
let dbgPaintSumMs = 0;
let dbgPaintMaxMs = 0;
let dbgPrevFrameEndMs = 0;
let dbgMaxGapMs = 0;
let dbgLastReportMs = 0;
let dbgNotifyCounter = 0;

const dbgPanelStats = {};
let dbgPlCacheInfo = { hit: 0, miss: 0, dyn: 0, slots: 0, maxSlots: 96, reason: "-" };
let dbgMemInfo = { resMb: -1, virtMb: -1, baseResMb: -1, fxTiles: 0, fxMax: 36, fxInst: 0, covers: 0 };
let dbgMemPollTimer = null;
const dbgLogs = new Array();
const dbgTimers = {};

// HUD tabs, geometry, opacity, text selection and scroll state
let dbgHudTab = "perf"; // "perf" | "wiki" | "lyrics" | "stat"
let dbgHudGeom = { x: -1, y: 8, w: 660, h: 430 };
let dbgHudBgAlpha = 214; // 0xD6 (90..250)
let dbgHudAlphaBadgeUntil = 0;
let dbgHudAlphaBadgeTimer = null;

let dbgHudScroll = 0;
let dbgHudMaxScroll = 0;
let dbgHudDragMode = ""; // "" | "move" | "resize_*" | "select"
let dbgHudDragStart = { mx: 0, my: 0, x: 0, y: 0, w: 0, h: 0 };
let dbgHudHoverPart = "";
let dbgHudCustomCursor = false;
let dbgHudSaveTimer = null;

// Log line selection state (indexed by visualRows)
let dbgHudVisualRows = new Array();
let dbgHudSelAnchor = -1;
let dbgHudSelFocus = -1;
let dbgHudLastLogTopY = 32;
let dbgHudLastLineH = 16;
let dbgHudLastVisCount = 1;

const DBG_TEMP_DIR = (typeof SYS_TEMP_DIR !== "undefined" ? SYS_TEMP_DIR : (ROOT_DIR + "Data" + BS));
const DBG_MEM_FILE = DBG_TEMP_DIR + "radobar_mem.txt";
const DBG_MEM_VBS = DBG_TEMP_DIR + "radobar_mem.vbs";
const DBG_MEM_LOCK = DBG_TEMP_DIR + "radobar_mem.run";
let dbgMemLastResMb = -1;
let dbgMemLastVirtMb = -1;
let dbgMemWorkerStarted = false;

function schedule_save_dbg_hud_state() {
    if (get_panel_role_internal() !== "pl")
        return;
    if (dbgHudSaveTimer) {
        window.ClearTimeout(dbgHudSaveTimer);
        dbgHudSaveTimer = null;
    }
    dbgHudSaveTimer = window.SetTimeout(function () {
        dbgHudSaveTimer = null;
        if (typeof save_debug_hud_state === "function") {
            save_debug_hud_state({
                tab: dbgHudTab,
                x: Math.round(dbgHudGeom.x),
                y: Math.round(dbgHudGeom.y),
                w: Math.round(dbgHudGeom.w),
                h: Math.round(dbgHudGeom.h),
                alpha: Math.round(dbgHudBgAlpha)
            });
        }
    }, 350);
}

function init_dbg_hud_state_from_cfg() {
    if (typeof load_debug_hud_state !== "function")
        return;
    const saved = load_debug_hud_state();
    if (!saved)
        return;
    if (saved.tab === "wiki" || saved.tab === "perf" || saved.tab === "lyrics" || saved.tab === "stat") {
        dbgHudTab = saved.tab;
    }
    if (typeof saved.w === "number" && saved.w >= 380) {
        dbgHudGeom.w = Math.round(saved.w);
    }
    if (typeof saved.h === "number" && saved.h >= 220) {
        dbgHudGeom.h = Math.round(saved.h);
    }
    if (typeof saved.x === "number" && saved.x >= 0) {
        dbgHudGeom.x = Math.round(saved.x);
    }
    if (typeof saved.y === "number" && saved.y >= 0) {
        dbgHudGeom.y = Math.round(saved.y);
    }
    if (typeof saved.alpha === "number" && saved.alpha >= 90 && saved.alpha <= 250) {
        dbgHudBgAlpha = Math.round(saved.alpha);
    }
}

function clear_dbg_hud_selection() {
    dbgHudSelAnchor = -1;
    dbgHudSelFocus = -1;
}

function has_dbg_hud_selection() {
    return dbgHudSelAnchor >= 0 && dbgHudSelFocus >= 0 && dbgHudVisualRows.length > 0;
}

function cleanup_dbg_mem_temp_files() {
    dbgMemWorkerStarted = false;
    try {
        const fso = new ActiveXObject("Scripting.FileSystemObject");
        if (fso.FileExists(DBG_MEM_LOCK))
            fso.DeleteFile(DBG_MEM_LOCK, true);
        if (fso.FileExists(DBG_MEM_FILE))
            fso.DeleteFile(DBG_MEM_FILE, true);
        if (fso.FileExists(DBG_MEM_VBS))
            fso.DeleteFile(DBG_MEM_VBS, true);
    } catch (e) { }
}

function ensure_dbg_mem_worker() {
    if (dbgMemWorkerStarted)
        return;
    try {
        const qt = String.fromCharCode(34);
        const sl = String.fromCharCode(47);
        const vbsCode = [
            'On Error Resume Next',
            'Set fso = CreateObject("Scripting.FileSystemObject")',
            'Set wmi = GetObject("winmgmts:" & Chr(92) & Chr(92) & "." & Chr(92) & "root" & Chr(92) & "cimv2")',
            'Do While fso.FileExists("' + DBG_MEM_LOCK + '")',
            '    Set procs = wmi.ExecQuery("SELECT WorkingSetSize, PageFileUsage FROM Win32_Process WHERE Name=\'foobar2000.exe\'")',
            '    resTotal = 0',
            '    virtTotal = 0',
            '    cnt = 0',
            '    For Each p In procs',
            '        cnt = cnt + 1',
            '        resTotal = resTotal + CDbl(p.WorkingSetSize)',
            '        virtTotal = virtTotal + CDbl(p.PageFileUsage) * 1024',
            '    Next',
            '    If cnt = 0 Then Exit Do',
            '    Set f = fso.CreateTextFile("' + DBG_MEM_FILE + '.tmp", True)',
            '    f.Write CStr(resTotal) & "|" & CStr(virtTotal)',
            '    f.Close',
            '    If fso.FileExists("' + DBG_MEM_FILE + '") Then fso.DeleteFile "' + DBG_MEM_FILE + '", True',
            '    fso.MoveFile "' + DBG_MEM_FILE + '.tmp", "' + DBG_MEM_FILE + '"',
            '    WScript.Sleep 2000',
            'Loop'
        ].join("\r\n");
        utils.WriteTextFile(DBG_MEM_LOCK, "1");
        utils.WriteTextFile(DBG_MEM_VBS, vbsCode);
        const wsh = new ActiveXObject("WScript.Shell");
        wsh.Run('wscript.exe ' + sl + sl + 'B ' + sl + sl + 'Nologo ' + qt + DBG_MEM_VBS + qt, 0, false);
        dbgMemWorkerStarted = true;
    } catch (e) { }
}

function dbg_read_mem_file() {
    try {
        if (typeof utils !== "undefined" && utils.IsFile(DBG_MEM_FILE)) {
            const raw = String(utils.ReadTextFile(DBG_MEM_FILE) || "").trim();
            const parts = raw.split("|");
            const resBytes = parseFloat(parts[0] || "0");
            const virtBytes = parseFloat(parts[1] || "0");
            if (!isNaN(resBytes) && resBytes > 0) {
                return {
                    resMb: Math.round((resBytes / (1024 * 1024)) * 10) / 10,
                    virtMb: (!isNaN(virtBytes) && virtBytes > 0) ? Math.round(virtBytes / (1024 * 1024)) : -1
                };
            }
        }
    } catch (e) { }
    return null;
}

function dbg_poll_process_memory() {
    if (!dbgHudEnabled || get_panel_role_internal() !== "pl")
        return;

    ensure_dbg_mem_worker();

    const parsed = dbg_read_mem_file();
    if (parsed && parsed.resMb > 0) {
        if (parsed.resMb !== dbgMemLastResMb && typeof stat_record_ram_sample === "function") {
            stat_record_ram_sample(parsed.resMb);
        }
        dbgMemLastResMb = parsed.resMb;
        dbgMemLastVirtMb = parsed.virtMb;
    }

    const resMb = dbgMemLastResMb;
    const virtMb = dbgMemLastVirtMb;
    const fxTiles = (typeof FX_RAM_KEYS !== "undefined" && FX_RAM_KEYS) ? FX_RAM_KEYS.length : 0;
    const fxMax = (typeof MAX_FX_RAM_TILES === "number") ? MAX_FX_RAM_TILES : 36;
    let fxInst = 0;
    if (typeof effectInstancesCache !== "undefined" && effectInstancesCache) {
        fxInst = Object.keys(effectInstancesCache).length;
    }
    let covers = 0;
    if (typeof imgCache !== "undefined" && imgCache) {
        covers = Object.keys(imgCache).length;
    }

    const baseRes = (dbgMemInfo.baseResMb < 0 && resMb > 0) ? resMb : dbgMemInfo.baseResMb;
    const changed = (
        dbgMemInfo.resMb !== resMb ||
        dbgMemInfo.virtMb !== virtMb ||
        dbgMemInfo.fxTiles !== fxTiles ||
        dbgMemInfo.fxInst !== fxInst ||
        dbgMemInfo.covers !== covers
    );
    if (changed) {
        dbgMemInfo = {
            resMb: resMb,
            virtMb: virtMb,
            baseResMb: baseRes,
            fxTiles: fxTiles,
            fxMax: fxMax,
            fxInst: fxInst,
            covers: covers
        };
        if (dbgHudTab === "perf") {
            dbgHudDirty = true;
        }
    }
}

function start_dbg_mem_timer() {
    if (get_panel_role_internal() !== "pl")
        return;
    if (dbgMemPollTimer) {
        window.ClearInterval(dbgMemPollTimer);
        dbgMemPollTimer = null;
    }
    dbg_poll_process_memory();
    dbgMemPollTimer = window.SetInterval(function () {
        if (!dbgHudEnabled) {
            stop_dbg_mem_timer();
            return;
        }
        dbg_poll_process_memory();
        if (dbgHudDirty && typeof window !== "undefined") {
            window.Repaint();
        }
    }, 2000);
}

function stop_dbg_mem_timer() {
    if (dbgMemPollTimer) {
        window.ClearInterval(dbgMemPollTimer);
        dbgMemPollTimer = null;
    }
    cleanup_dbg_mem_temp_files();
}

function dbg_report_pl_cache(hit, miss, dyn, slots, maxSlots, reason) {
    if (!dbgHudEnabled)
        return;
    const changed = (
        dbgPlCacheInfo.hit !== hit ||
        dbgPlCacheInfo.miss !== miss ||
        dbgPlCacheInfo.dyn !== dyn ||
        dbgPlCacheInfo.slots !== slots ||
        dbgPlCacheInfo.reason !== reason
    );
    if (changed) {
        dbgPlCacheInfo = {
            hit: hit,
            miss: miss,
            dyn: dyn,
            slots: slots,
            maxSlots: maxSlots,
            reason: reason || "-"
        };
        if (dbgHudTab === "perf") {
            dbgHudDirty = true;
        }
    }
}

let dbgHudBmp = null;
let dbgHudDirty = true;
let dbgFontTitle = null;
let dbgFontMono = null;
let dbgFontBold = null;

function get_hud_accent() {
    try {
        const themePath = (typeof THEME_FILE !== "undefined" && THEME_FILE) ? THEME_FILE : (ROOT_DIR + "Data" + BS + "json" + BS + "ui_theme.json");
        if (typeof utils !== "undefined" && utils.IsFile(themePath)) {
            const raw = utils.ReadTextFile(themePath);
            if (raw) {
                const t = JSON.parse(raw);
                if (t && typeof t.accent === "number") {
                    const rgb = t.accent & 0x00FFFFFF;
                    return ((0x40 << 24) | rgb) >>> 0;
                }
            }
        }
    } catch (e) { }
    const fallbackAccent = (typeof DEFAULT_THEME !== "undefined" && DEFAULT_THEME && typeof DEFAULT_THEME.accent === "number")
        ? DEFAULT_THEME.accent
        : 0xFFFF8C00;
    return ((0x40 << 24) | (fallbackAccent & 0x00FFFFFF)) >>> 0;
}
function get_hud_accent_solid() {
    return ((0xFF << 24) | (get_hud_accent() & 0x00FFFFFF)) >>> 0;
}
function dbg_pad2(n) {
    return n < 10 ? ("0" + n) : String(n);
}
function dbg_pad3(n) {
    if (n < 10) return "00" + n;
    if (n < 100) return "0" + n;
    return String(n);
}
function dbg_now_str() {
    const d = new Date();
    return dbg_pad2(d.getHours()) + ":" + dbg_pad2(d.getMinutes()) + ":" + dbg_pad2(d.getSeconds()) + "." + dbg_pad3(d.getMilliseconds());
}
function is_wiki_log_message(msg) {
    const s = String(msg || "");
    return s.indexOf("WIKI") === 0 || s.indexOf("TI open:") === 0;
}
function is_lyrics_log_message(msg) {
    const s = String(msg || "");
    return s.indexOf("LRC") === 0 || s.indexOf("TI open:") === 0;
}
function classify_dbg_log_entry(msg) {
    const s = String(msg || "");
    const isWiki = is_wiki_log_message(s);
    const isLrc = is_lyrics_log_message(s);
    if (!isWiki && !isLrc) {
        if (s.indexOf("AUTO-FOCUS") >= 0) {
            return { isWiki: false, isLrc: false, kind: "focus_auto", col: 0xFFFF5555, bold: true };
        }
        if (s.indexOf("FOCUS") === 0) {
            return { isWiki: false, isLrc: false, kind: "focus", col: 0xFFFFB86C, bold: false };
        }
        return { isWiki: false, isLrc: false, kind: "sys", col: 0xFFE2E8F0, bold: false };
    }
    if (s.indexOf("ERR") >= 0 || s.indexOf("TIMEOUT") >= 0 || s.indexOf("CRASH") >= 0 || s.indexOf("HTTP=") >= 0) {
        return { isWiki: isWiki, isLrc: isLrc, kind: "err", col: 0xFFFF5555, bold: true };
    }
    if (s.indexOf("rel=1") >= 0 || s.indexOf("cache HIT") >= 0 || s.indexOf("LRC PICK:") === 0) {
        return { isWiki: isWiki, isLrc: isLrc, kind: "ok", col: 0xFF50FA7B, bold: true };
    }
    if (s.indexOf("rel=0") >= 0 || s.indexOf("cache EMPTY") >= 0 || s.indexOf("disambig") >= 0 || s.indexOf("no_artist_cat") >= 0 || s.indexOf("no_extract") >= 0 || s.indexOf("LRC skip:") === 0 || s.indexOf("LRC EMPTY") === 0) {
        return { isWiki: isWiki, isLrc: isLrc, kind: "warn", col: 0xFFFFB86C, bold: false };
    }
    if (s.indexOf("WIKI start:") === 0 || s.indexOf("TI open:") === 0 || s.indexOf("WIKI VBS run:") === 0 || s.indexOf("LRC start:") === 0 || s.indexOf("LRC VBS run:") === 0) {
        return { isWiki: isWiki, isLrc: isLrc, kind: "req", col: 0xFF8BE9FD, bold: true };
    }
    if (s.indexOf("WIKI VBS:") === 0 || s.indexOf("LRC VBS:") === 0) {
        return { isWiki: isWiki, isLrc: isLrc, kind: "net", col: 0xFFCBD5E1, bold: false };
    }
    return { isWiki: isWiki, isLrc: isLrc, kind: "info", col: 0xFFE2E8F0, bold: false };
}
function dbg_push_log_line(role, text) {
    const ts = dbg_now_str();
    const rawMsg = String(text || "");
    const meta = classify_dbg_log_entry(rawMsg);
    const fullLine = "[" + ts + "] [" + role + "] " + rawMsg;
    dbgLogs.push({
        ts: ts,
        role: role,
        msg: rawMsg,
        line: fullLine,
        isWiki: meta.isWiki,
        isLrc: meta.isLrc,
        kind: meta.kind,
        col: meta.col,
        bold: meta.bold
    });
    if (dbgLogs.length > DBG_MAX_LOGS) {
        dbgLogs.shift();
    }
    if (!has_dbg_hud_selection()) {
        dbgHudScroll = 999999;
    }
    dbgHudDirty = true;
}
function dbg_log(msg) {
    if (!dbgHudEnabled)
        return;
    const role = get_panel_role_internal();
    if (role === "pl") {
        dbg_push_log_line(role, msg);
        if (typeof window !== "undefined")
            window.Repaint();
    } else if (typeof window !== "undefined") {
        try {
            window.NotifyOthers("dbg_log_msg", JSON.stringify({ role: role, msg: String(msg || "") }));
        } catch (e) { }
    }
}
function dbg_time(tag) {
    if (!dbgHudEnabled)
        return;
    dbgTimers[String(tag)] = Date.now();
}
function dbg_timeEnd(tag) {
    if (!dbgHudEnabled)
        return;
    const k = String(tag);
    if (dbgTimers[k] !== undefined) {
        const dt = Date.now() - dbgTimers[k];
        delete dbgTimers[k];
        dbg_log(k + ": " + dt + " ms");
    }
}
let dbgLastUserClickMs = 0;
let dbgLastUserClickInfo = "";
function dbg_mark_user_click(btnTag) {
    if (!dbgHudEnabled)
        return;
    dbgLastUserClickMs = Date.now();
    const role = get_panel_role_internal();
    dbgLastUserClickInfo = role + (btnTag ? (":" + btnTag) : "");
    if (role !== "pl" && typeof window !== "undefined") {
        try {
            window.NotifyOthers("dbg_user_click", dbgLastUserClickInfo);
        } catch (e) { }
    }
}
function dbg_eval_and_log_focus(role, isFocused, eventMs) {
    if (!dbgHudEnabled)
        return;
    if (isFocused) {
        const dtClick = Math.abs(eventMs - dbgLastUserClickMs);
        const isAuto = (dbgLastUserClickMs === 0 || dtClick > 350);
        const tag = isAuto
            ? ("FOCUS GAINED [" + role + "] -> AUTO-FOCUS! (no click " + (dbgLastUserClickMs === 0 ? "yet" : (dtClick + "ms")) + ")")
            : ("FOCUS GAINED [" + role + "] (click " + dtClick + "ms ago" + (dbgLastUserClickInfo ? (", " + dbgLastUserClickInfo) : "") + ")");
        dbg_push_log_line(role, tag);
    } else {
        dbg_push_log_line(role, "FOCUS LOST [" + role + "]");
    }
    if (typeof window !== "undefined")
        window.Repaint();
}
function dbg_trace_focus(isFocused) {
    if (!dbgHudEnabled)
        return;
    const role = get_panel_role_internal();
    const nowMs = Date.now();
    if (role === "pl") {
        window.SetTimeout(function () {
            dbg_eval_and_log_focus(role, isFocused, nowMs);
        }, 40);
    } else if (typeof window !== "undefined") {
        try {
            window.NotifyOthers("dbg_focus_event", JSON.stringify({ role: role, focused: Boolean(isFocused), ts: nowMs }));
        } catch (e) { }
    }
}
function dbg_count_notify() {
    if (dbgHudEnabled) {
        dbgNotifyCounter++;
    }
}
function dbg_paint_start() {
    if (!dbgHudEnabled)
        return;
    dbgPaintT0 = Date.now();
}
function dbg_paint_end() {
    if (!dbgHudEnabled || dbgPaintT0 === 0)
        return;
    const now = Date.now();
    const dt = now - dbgPaintT0;
    dbgPaintT0 = 0;
    if (dbgPrevFrameEndMs > 0) {
        const gap = now - dbgPrevFrameEndMs;
        if (gap < 1500 && gap > dbgMaxGapMs) {
            dbgMaxGapMs = gap;
        }
    }
    dbgPrevFrameEndMs = now;
    dbgFrameCount++;
    dbgPaintSumMs += dt;
    if (dt > dbgPaintMaxMs) {
        dbgPaintMaxMs = dt;
    }
    if (dbgLastReportMs === 0) {
        dbgLastReportMs = now;
        return;
    }
    const span = now - dbgLastReportMs;
    if (span >= 500) {
        const fps = Math.round((dbgFrameCount * 1000) / span);
        const avgMs = dbgFrameCount > 0 ? (dbgPaintSumMs / dbgFrameCount).toFixed(1) : "0.0";
        const msPerSec = Math.round((dbgPaintSumMs * 1000) / span);
        const nps = Math.round((dbgNotifyCounter * 1000) / span);
        const role = get_panel_role_internal();
        const statObj = {
            role: role,
            fps: fps,
            avg: avgMs,
            max: dbgPaintMaxMs,
            msSec: msPerSec,
            gap: dbgMaxGapMs,
            nps: nps,
            ts: now
        };
        dbgFrameCount = 0;
        dbgPaintSumMs = 0;
        dbgPaintMaxMs = 0;
        dbgMaxGapMs = 0;
        dbgNotifyCounter = 0;
        dbgLastReportMs = now;
        if (role === "pl") {
            dbgPanelStats[role] = statObj;
            if (dbgHudTab === "perf") {
                dbgHudDirty = true;
            }
        } else if (typeof window !== "undefined") {
            try {
                window.NotifyOthers("dbg_panel_stat", JSON.stringify(statObj));
            } catch (e) { }
        }
    }
}
function set_debug_hud_enabled(state, broadcast) {
    const next = Boolean(state);
    if (dbgHudEnabled === next)
        return;
    dbgHudEnabled = next;
    dbgFrameCount = 0;
    dbgPaintSumMs = 0;
    dbgPaintMaxMs = 0;
    dbgPrevFrameEndMs = 0;
    dbgMaxGapMs = 0;
    dbgNotifyCounter = 0;
    dbgLastReportMs = Date.now();
    dbgHudDirty = true;
    clear_dbg_hud_selection();
    if (next) {
        init_dbg_hud_state_from_cfg();
        dbgMemInfo.baseResMb = -1;
        dbg_push_log_line(get_panel_role_internal(), "Debug HUD ON (Ctrl + ~)");
        start_dbg_mem_timer();
    } else {
        dbgHudDragMode = "";
        stop_dbg_mem_timer();
        if (dbgHudAlphaBadgeTimer) {
            window.ClearTimeout(dbgHudAlphaBadgeTimer);
            dbgHudAlphaBadgeTimer = null;
        }
        if (dbgHudBmp && typeof dbgHudBmp.Dispose === "function") {
            try {
                dbgHudBmp.Dispose();
            } catch (e) { }
            dbgHudBmp = null;
        }
    }
    if (broadcast) {
        if (typeof set_debug_hud_saved === "function") {
            set_debug_hud_saved(next);
        }
        if (typeof window !== "undefined") {
            try {
                window.NotifyOthers("dbg_hud_toggle", next ? "1" : "0");
            } catch (e) { }
        }
    }
    if (typeof window !== "undefined") {
        window.Repaint();
    }
}
window.SetTimeout(function () {
    init_dbg_hud_state_from_cfg();
    if (typeof is_debug_hud_saved === "function" && is_debug_hud_saved()) {
        set_debug_hud_enabled(true, false);
    }
}, 250);
function copy_dbg_hud_text() {
    if (get_panel_role_internal() !== "pl")
        return false;
    try {
        if (typeof utils.SetClipboardText !== "function")
            return false;
        if (has_dbg_hud_selection() && dbgHudVisualRows.length > 0) {
            const a = Math.max(0, Math.min(dbgHudSelAnchor, dbgHudSelFocus));
            const b = Math.min(dbgHudVisualRows.length - 1, Math.max(dbgHudSelAnchor, dbgHudSelFocus));
            const picked = new Array();
            for (let i = a; i <= b; i++) {
                const vr = dbgHudVisualRows.at(i);
                if (!vr) continue;
                if (vr.isFirstLine || picked.length === 0) {
                    picked.push(vr.text);
                } else {
                    const lastIdx = picked.length - 1;
                    picked[lastIdx] = picked.at(lastIdx) + vr.text;
                }
            }
            const selStr = picked.join("\r\n").trim();
            if (selStr) {
                utils.SetClipboardText(selStr);
                clear_dbg_hud_selection();
                dbg_push_log_line("pl", "Selection copied (" + (b - a + 1) + " lines)");
                dbgHudDirty = true;
                window.Repaint();
                return true;
            }
        }
        if (dbgHudTab === "stat" && typeof build_stat_summary_text === "function") {
            const statTxt = build_stat_summary_text();
            utils.SetClipboardText(statTxt);
            dbg_push_log_line("pl", "Session stats copied");
            dbgHudDirty = true;
            window.Repaint();
            return true;
        }
        const list = get_filtered_dbg_logs();
        if (list.length > 0) {
            const lines = new Array();
            for (let i = 0; i < list.length; i++) {
                lines.push(list.at(i).line);
            }
            utils.SetClipboardText(lines.join("\r\n"));
            const tabLabelCopy = dbgHudTab === "wiki" ? "WIKI log" : (dbgHudTab === "lyrics" ? "LRCLIB log" : "Log");
            dbg_push_log_line("pl", tabLabelCopy + " copied (" + lines.length + ")");
            dbgHudDirty = true;
            window.Repaint();
            return true;
        }
    } catch (e) { }
    return false;
}
function handle_debug_hud_keydown(vk) {
    if (vk === VK_OEM_3 && utils.IsKeyPressed(VK_CONTROL)) {
        set_debug_hud_enabled(!dbgHudEnabled, true);
        return true;
    }
    if (dbgHudEnabled && get_panel_role_internal() === "pl") {
        if (vk === 0x43 && utils.IsKeyPressed(VK_CONTROL) && has_dbg_hud_selection()) {
            copy_dbg_hud_text();
            return true;
        }
        if (vk === VK_ESCAPE && has_dbg_hud_selection()) {
            clear_dbg_hud_selection();
            dbgHudDirty = true;
            window.Repaint();
            return true;
        }
    }
    return false;
}
function handle_debug_hud_notify(name, info) {
    if (name === "dbg_hud_toggle") {
        set_debug_hud_enabled(info === "1", false);
        return true;
    }
    if (name === "dbg_panel_stat") {
        if (dbgHudEnabled && get_panel_role_internal() === "pl") {
            try {
                const st = JSON.parse(info);
                if (st && st.role) {
                    dbgPanelStats[st.role] = st;
                    if (dbgHudTab === "perf") {
                        dbgHudDirty = true;
                    }
                }
            } catch (e) { }
        }
        return true;
    }
    if (name === "dbg_user_click") {
        if (dbgHudEnabled && get_panel_role_internal() === "pl") {
            dbgLastUserClickMs = Date.now();
            dbgLastUserClickInfo = String(info || "");
        }
        return true;
    }
    if (name === "dbg_focus_event") {
        if (dbgHudEnabled && get_panel_role_internal() === "pl") {
            try {
                const ev = JSON.parse(info);
                if (ev && ev.role) {
                    const evTs = (typeof ev.ts === "number") ? ev.ts : Date.now();
                    window.SetTimeout(function () {
                        dbg_eval_and_log_focus(ev.role, Boolean(ev.focused), evTs);
                    }, 40);
                }
            } catch (e) { }
        }
        return true;
    }
    if (name === "dbg_log_msg") {
        if (dbgHudEnabled && get_panel_role_internal() === "pl") {
            try {
                const item = JSON.parse(info);
                if (item) {
                    dbg_push_log_line(item.role || "?", item.msg || "");
                }
            } catch (e) { }
        }
        return true;
    }
    return false;
}
function get_dbg_hud_rect(w, h) {
    const minW = 470;
    const minH = 240;
    const maxW = Math.max(minW, w - 12);
    const maxH = Math.max(minH, h - 12);
    const hudW = Math.min(maxW, Math.max(minW, dbgHudGeom.w));
    const hudH = Math.min(maxH, Math.max(minH, dbgHudGeom.h));
    let hudX = dbgHudGeom.x;
    if (hudX < 0) {
        hudX = 10;
    }
    hudX = Math.max(6, Math.min(w - hudW - 6, hudX));
    const hudY = Math.max(6, Math.min(h - hudH - 6, dbgHudGeom.y));
    const btnY = hudY + 5;
    const btnH = 18;
    const tabPerfRect = { x: hudX + 10, y: btnY, w: 46, h: btnH };
    const tabWikiRect = { x: tabPerfRect.x + 50, y: btnY, w: 46, h: btnH };
    const tabLrcRect = { x: tabWikiRect.x + 50, y: btnY, w: 54, h: btnH };
    const tabStatRect = { x: tabLrcRect.x + 58, y: btnY, w: 46, h: btnH };
    const closeBtnRect = { x: hudX + hudW - 64, y: btnY, w: 56, h: btnH };
    const isStatTab = (dbgHudTab === "stat");
    const clrRect = isStatTab ? { x: 0, y: 0, w: 0, h: 0 } : { x: closeBtnRect.x - 52, y: btnY, w: 48, h: btnH };
    const cpyRect = { x: (isStatTab ? closeBtnRect.x : clrRect.x) - 52, y: btnY, w: 48, h: btnH };
    const cSz = 12;
    const ePad = 6;
    return {
        x: hudX,
        y: hudY,
        w: hudW,
        h: hudH,
        headerRect: { x: hudX + cSz, y: hudY + ePad, w: hudW - cSz * 2, h: 28 - ePad },
        tabPerfRect: tabPerfRect,
        tabWikiRect: tabWikiRect,
        tabLrcRect: tabLrcRect,
        tabStatRect: tabStatRect,
        cpyRect: cpyRect,
        clrRect: clrRect,
        closeBtnRect: closeBtnRect,
        cornerLtRect: { x: hudX - 2, y: hudY - 2, w: cSz + 2, h: cSz + 2 },
        cornerRtRect: { x: hudX + hudW - cSz, y: hudY - 2, w: cSz + 2, h: cSz + 2 },
        cornerLbRect: { x: hudX - 2, y: hudY + hudH - cSz, w: cSz + 2, h: cSz + 2 },
        gripRect: { x: hudX + hudW - cSz, y: hudY + hudH - cSz, w: cSz + 2, h: cSz + 2 },
        leftEdgeRect: { x: hudX - 2, y: hudY + cSz, w: ePad + 2, h: hudH - cSz * 2 },
        rightEdgeRect: { x: hudX + hudW - ePad, y: hudY + cSz, w: ePad + 2, h: hudH - cSz * 2 },
        topEdgeRect: { x: hudX + cSz, y: hudY - 2, w: hudW - cSz * 2, h: ePad + 2 },
        bottomEdgeRect: { x: hudX + cSz, y: hudY + hudH - ePad, w: hudW - cSz * 2, h: ePad + 2 }
    };
}
function point_in_rect(px, py, rc) {
    return px >= rc.x && px <= rc.x + rc.w && py >= rc.y && py <= rc.y + rc.h;
}
function get_filtered_dbg_logs() {
    if (dbgHudTab === "perf") {
        return dbgLogs.slice();
    }
    const out = new Array();
    for (let i = 0; i < dbgLogs.length; i++) {
        const entry = dbgLogs.at(i);
        if (!entry) continue;
        if (dbgHudTab === "wiki" && entry.isWiki) {
            out.push(entry);
        } else if (dbgHudTab === "lyrics" && entry.isLrc) {
            out.push(entry);
        }
    }
    return out;
}
function get_dbg_hud_visual_row_at(y, hudRect) {
    if (dbgHudVisualRows.length === 0)
        return -1;
    const localY = y - hudRect.y;
    const logTop = dbgHudLastLogTopY;
    const logBottom = hudRect.h - 14;
    if (localY < logTop || localY > logBottom)
        return -1;
    const visIdx = Math.floor((localY - logTop) / dbgHudLastLineH);
    if (visIdx < 0 || visIdx >= dbgHudLastVisCount)
        return -1;
    const rowIdx = dbgHudScroll + visIdx;
    return (rowIdx >= 0 && rowIdx < dbgHudVisualRows.length) ? rowIdx : -1;
}
function handle_debug_hud_click(x, y) {
    if (!dbgHudEnabled || get_panel_role_internal() !== "pl")
        return false;
    const r = get_dbg_hud_rect(window.Width, window.Height);
    if (!point_in_rect(x, y, r)) {
        if (has_dbg_hud_selection()) {
            clear_dbg_hud_selection();
            dbgHudDirty = true;
            window.Repaint();
        }
        return false;
    }
    if (point_in_rect(x, y, r.tabPerfRect)) {
        if (dbgHudTab !== "perf") {
            dbgHudTab = "perf";
            clear_dbg_hud_selection();
            dbgHudScroll = 999999;
            dbgHudDirty = true;
            schedule_save_dbg_hud_state();
            window.Repaint();
        }
        return true;
    }
    if (point_in_rect(x, y, r.tabWikiRect)) {
        if (dbgHudTab !== "wiki") {
            dbgHudTab = "wiki";
            clear_dbg_hud_selection();
            dbgHudScroll = 999999;
            dbgHudDirty = true;
            schedule_save_dbg_hud_state();
            window.Repaint();
        }
        return true;
    }
    if (point_in_rect(x, y, r.tabLrcRect)) {
        if (dbgHudTab !== "lyrics") {
            dbgHudTab = "lyrics";
            clear_dbg_hud_selection();
            dbgHudScroll = 999999;
            dbgHudDirty = true;
            schedule_save_dbg_hud_state();
            window.Repaint();
        }
        return true;
    }
    if (point_in_rect(x, y, r.tabStatRect)) {
        if (dbgHudTab !== "stat") {
            dbgHudTab = "stat";
            clear_dbg_hud_selection();
            dbgHudDirty = true;
            schedule_save_dbg_hud_state();
            window.Repaint();
        }
        return true;
    }
    if (point_in_rect(x, y, r.closeBtnRect)) {
        set_debug_hud_enabled(false, true);
        return true;
    }
    if (point_in_rect(x, y, r.cpyRect)) {
        copy_dbg_hud_text();
        return true;
    }
    if (r.clrRect.w > 0 && point_in_rect(x, y, r.clrRect)) {
        clear_dbg_hud_selection();
        dbgLogs.length = 0;
        if (typeof clear_bio_cache === "function") {
            clear_bio_cache();
        }
        dbg_push_log_line("pl", "Log & cache cleared");
        dbgHudScroll = 0;
        dbgHudDirty = true;
        window.Repaint();
        return true;
    }
    let resizeHit = "";
    if (point_in_rect(x, y, r.cornerLtRect)) resizeHit = "resize_lt";
    else if (point_in_rect(x, y, r.cornerRtRect)) resizeHit = "resize_rt";
    else if (point_in_rect(x, y, r.cornerLbRect)) resizeHit = "resize_lb";
    else if (point_in_rect(x, y, r.gripRect)) resizeHit = "resize_rb";
    else if (point_in_rect(x, y, r.leftEdgeRect)) resizeHit = "resize_l";
    else if (point_in_rect(x, y, r.rightEdgeRect)) resizeHit = "resize_r";
    else if (point_in_rect(x, y, r.topEdgeRect)) resizeHit = "resize_t";
    else if (point_in_rect(x, y, r.bottomEdgeRect)) resizeHit = "resize_b";
    if (resizeHit !== "") {
        dbgHudDragMode = resizeHit;
        dbgHudDragStart = { mx: x, my: y, x: r.x, y: r.y, w: r.w, h: r.h };
        return true;
    }
    if (point_in_rect(x, y, r.headerRect)) {
        dbgHudDragMode = "move";
        dbgHudDragStart = { mx: x, my: y, x: r.x, y: r.y, w: r.w, h: r.h };
        return true;
    }
    const hitRow = get_dbg_hud_visual_row_at(y, r);
    if (hitRow >= 0) {
        if (utils.IsKeyPressed(VK_SHIFT) && dbgHudSelAnchor >= 0) {
            dbgHudSelFocus = hitRow;
        } else {
            dbgHudSelAnchor = hitRow;
            dbgHudSelFocus = hitRow;
        }
        dbgHudDragMode = "select";
        dbgHudDirty = true;
        window.Repaint();
        return true;
    }
    if (has_dbg_hud_selection()) {
        clear_dbg_hud_selection();
        dbgHudDirty = true;
        window.Repaint();
    }
    return true;
}
function handle_debug_hud_move(x, y, mask) {
    if (!dbgHudEnabled || get_panel_role_internal() !== "pl")
        return false;
    if (dbgHudDragMode !== "") {
        if (!(mask & 1)) {
            const wasMoveOrResize = (dbgHudDragMode !== "select");
            dbgHudDragMode = "";
            if (wasMoveOrResize) {
                schedule_save_dbg_hud_state();
            }
            return true;
        }
        const rCur = get_dbg_hud_rect(window.Width, window.Height);
        if (dbgHudDragMode === "select") {
            const hitRow = get_dbg_hud_visual_row_at(y, rCur);
            if (hitRow >= 0 && hitRow !== dbgHudSelFocus) {
                dbgHudSelFocus = hitRow;
                dbgHudDirty = true;
                window.Repaint();
            }
            return true;
        }
        const dx = x - dbgHudDragStart.mx;
        const dy = y - dbgHudDragStart.my;
        const winW = window.Width;
        const winH = window.Height;
        if (dbgHudDragMode === "move") {
            dbgHudGeom.x = Math.max(6, Math.min(winW - dbgHudDragStart.w - 6, dbgHudDragStart.x + dx));
            dbgHudGeom.y = Math.max(6, Math.min(winH - dbgHudDragStart.h - 6, dbgHudDragStart.y + dy));
        } else {
            const minW = 380;
            const minH = 220;
            const rightEdge = dbgHudDragStart.x + dbgHudDragStart.w;
            const bottomEdge = dbgHudDragStart.y + dbgHudDragStart.h;
            if (dbgHudDragMode === "resize_r" || dbgHudDragMode === "resize_rt" || dbgHudDragMode === "resize_rb") {
                const maxW = Math.max(minW, winW - dbgHudDragStart.x - 6);
                dbgHudGeom.w = Math.max(minW, Math.min(maxW, dbgHudDragStart.w + dx));
            }
            if (dbgHudDragMode === "resize_l" || dbgHudDragMode === "resize_lt" || dbgHudDragMode === "resize_lb") {
                const nextX = Math.max(6, Math.min(rightEdge - minW, dbgHudDragStart.x + dx));
                dbgHudGeom.x = nextX;
                dbgHudGeom.w = rightEdge - nextX;
            }
            if (dbgHudDragMode === "resize_b" || dbgHudDragMode === "resize_lb" || dbgHudDragMode === "resize_rb") {
                const maxH = Math.max(minH, winH - dbgHudDragStart.y - 6);
                dbgHudGeom.h = Math.max(minH, Math.min(maxH, dbgHudDragStart.h + dy));
            }
            if (dbgHudDragMode === "resize_t" || dbgHudDragMode === "resize_lt" || dbgHudDragMode === "resize_rt") {
                const nextY = Math.max(6, Math.min(bottomEdge - minH, dbgHudDragStart.y + dy));
                dbgHudGeom.y = nextY;
                dbgHudGeom.h = bottomEdge - nextY;
            }
            clear_dbg_hud_selection();
            dbgHudDirty = true;
        }
        window.Repaint();
        return true;
    }
    const r = get_dbg_hud_rect(window.Width, window.Height);
    if (!point_in_rect(x, y, r)) {
        if (dbgHudCustomCursor) {
            dbgHudCustomCursor = false;
            if (typeof window.SetCursor === "function") {
                window.SetCursor(32512); // IDC_ARROW
            }
        }
        if (dbgHudHoverPart !== "") {
            dbgHudHoverPart = "";
            dbgHudDirty = true;
            window.Repaint();
        }
        return false;
    }
    let cursorId = 32512; // IDC_ARROW
    if (point_in_rect(x, y, r.cornerLtRect) || point_in_rect(x, y, r.gripRect)) cursorId = 32642; // IDC_SIZENWSE
    else if (point_in_rect(x, y, r.cornerRtRect) || point_in_rect(x, y, r.cornerLbRect)) cursorId = 32643; // IDC_SIZENESW
    else if (point_in_rect(x, y, r.leftEdgeRect) || point_in_rect(x, y, r.rightEdgeRect)) cursorId = 32644; // IDC_SIZEWE
    else if (point_in_rect(x, y, r.topEdgeRect) || point_in_rect(x, y, r.bottomEdgeRect)) cursorId = 32645; // IDC_SIZENS
    else if (point_in_rect(x, y, r.tabPerfRect) || point_in_rect(x, y, r.tabWikiRect) || point_in_rect(x, y, r.tabLrcRect) || point_in_rect(x, y, r.tabStatRect) || point_in_rect(x, y, r.cpyRect) || (r.clrRect.w > 0 && point_in_rect(x, y, r.clrRect)) || point_in_rect(x, y, r.closeBtnRect)) cursorId = 32649; // IDC_HAND
    dbgHudCustomCursor = (cursorId !== 32512);
    if (typeof window.SetCursor === "function") {
        window.SetCursor(cursorId);
    }
    let nextHov = "";
    if (point_in_rect(x, y, r.tabPerfRect)) nextHov = "tab_perf";
    else if (point_in_rect(x, y, r.tabWikiRect)) nextHov = "tab_wiki";
    else if (point_in_rect(x, y, r.tabLrcRect)) nextHov = "tab_lyrics";
    else if (point_in_rect(x, y, r.tabStatRect)) nextHov = "tab_stat";
    else if (point_in_rect(x, y, r.cpyRect)) nextHov = "cpy";
    else if (r.clrRect.w > 0 && point_in_rect(x, y, r.clrRect)) nextHov = "clr";
    else if (point_in_rect(x, y, r.closeBtnRect)) nextHov = "close_hud";
    else if (point_in_rect(x, y, r.gripRect)) nextHov = "grip";
    if (nextHov !== dbgHudHoverPart) {
        dbgHudHoverPart = nextHov;
        dbgHudDirty = true;
        window.Repaint();
    }
    return true;
}
function handle_debug_hud_lbtn_up() {
    if (dbgHudDragMode !== "") {
        const wasMoveOrResize = (dbgHudDragMode !== "select");
        dbgHudDragMode = "";
        if (wasMoveOrResize) {
            schedule_save_dbg_hud_state();
        }
        return true;
    }
    return false;
}
function handle_debug_hud_wheel(delta, x, y) {
    if (!dbgHudEnabled || get_panel_role_internal() !== "pl")
        return false;
    const r = get_dbg_hud_rect(window.Width, window.Height);
    if (!point_in_rect(x, y, r))
        return false;
    if (utils.IsKeyPressed(VK_SHIFT)) {
        const step = (delta > 0) ? 14 : -14;
        dbgHudBgAlpha = Math.max(90, Math.min(250, dbgHudBgAlpha + step));
        dbgHudAlphaBadgeUntil = Date.now() + 1200;
        if (dbgHudAlphaBadgeTimer) {
            window.ClearTimeout(dbgHudAlphaBadgeTimer);
        }
        dbgHudAlphaBadgeTimer = window.SetTimeout(function () {
            dbgHudAlphaBadgeTimer = null;
            dbgHudDirty = true;
            window.Repaint();
        }, 1250);
        schedule_save_dbg_hud_state();
        dbgHudDirty = true;
        window.Repaint();
        return true;
    }
    if (dbgHudMaxScroll > 0) {
        dbgHudScroll = Math.max(0, Math.min(dbgHudMaxScroll, dbgHudScroll - delta * 3));
        dbgHudDirty = true;
        window.Repaint();
    }
    return true;
}
function build_wrapped_dbg_rows(g, entries, maxTextW, fNorm, fBold) {
    const outRows = new Array();
    for (let i = 0; i < entries.length; i++) {
        const item = entries.at(i);
        const fUse = item.bold ? fBold : fNorm;
        const wrapped = g.EstimateLineWrap(item.line, fUse, maxTextW);
        if (Array.isArray(wrapped) && wrapped.length >= 2) {
            for (let k = 0; k < wrapped.length; k += 2) {
                const seg = String(wrapped.at(k) || "");
                outRows.push({
                    text: seg,
                    col: item.col,
                    bold: item.bold,
                    isFirstLine: (k === 0)
                });
            }
        } else {
            outRows.push({
                text: item.line,
                col: item.col,
                bold: item.bold,
                isFirstLine: true
            });
        }
    }
    return outRows;
}
function draw_hud_header_btn(g, bx, by, bw, bh, label, fMono, fBold, isActive, isHover, accentSolid) {
    const bgCol = isActive ? accentSolid : (isHover ? 0x55FFFFFF : 0x28FFFFFF);
    const txtCol = isActive ? 0xFF0D1017 : 0xFFFFFFFF;
    g.FillSolidRect(bx, by, bw, bh, bgCol);
    g.GdiDrawText(label, isActive ? fBold : fMono, txtCol, bx, by, bw, bh, DT_CENTER | DT_VCENTER | DT_SINGLELINE);
}
function rebuild_dbg_hud_bmp(hudW, hudH) {
    if (dbgHudBmp && typeof dbgHudBmp.Dispose === "function") {
        try {
            dbgHudBmp.Dispose();
        } catch (e) { }
    }
    const bmp = gdi.CreateImage(hudW, hudH);
    const g = bmp.GetGraphics();
    if (!dbgFontTitle) {
        dbgFontTitle = gdi.Font("Consolas", 12, 1);
    }
    if (!dbgFontMono) {
        dbgFontMono = gdi.Font("Consolas", 12, 0);
    }
    if (!dbgFontBold) {
        dbgFontBold = gdi.Font("Consolas", 12, 1);
    }
    const fTitle = dbgFontTitle;
    const fMono = dbgFontMono;
    const fBold = dbgFontBold;
    const accentBorder = get_hud_accent();
    const accentSolid = get_hud_accent_solid();
    const aByte = Math.max(90, Math.min(250, Math.round(dbgHudBgAlpha)));
    const bgCol = ((aByte << 24) | 0x0D1017) >>> 0;
    g.FillSolidRect(0, 0, hudW, hudH, bgCol);
    g.DrawRect(0, 0, hudW - 1, hudH - 1, 1, accentBorder);
    const perfX = 10;
    const wikiX = perfX + 50;
    const lrcX = wikiX + 50;
    const statX = lrcX + 58;
    const isStatTab = (dbgHudTab === "stat");
    const closeX = hudW - 64;
    const clrX = closeX - 52;
    const cpyX = (isStatTab ? closeX : clrX) - 52;
    draw_hud_header_btn(g, perfX, 5, 46, 18, "PERF", fMono, fBold, dbgHudTab === "perf", dbgHudHoverPart === "tab_perf", accentSolid);
    draw_hud_header_btn(g, wikiX, 5, 46, 18, "WIKI", fMono, fBold, dbgHudTab === "wiki", dbgHudHoverPart === "tab_wiki", accentSolid);
    draw_hud_header_btn(g, lrcX, 5, 54, 18, "LRCLIB", fMono, fBold, dbgHudTab === "lyrics", dbgHudHoverPart === "tab_lyrics", accentSolid);
    draw_hud_header_btn(g, statX, 5, 46, 18, "STAT", fMono, fBold, isStatTab, dbgHudHoverPart === "tab_stat", accentSolid);
    const showAlphaBadge = (Date.now() < dbgHudAlphaBadgeUntil);
    if (showAlphaBadge) {
        const opacityPct = Math.round((aByte / 255) * 100);
        const midLeft = statX + 52;
        const midW = Math.max(20, cpyX - midLeft - 6);
        if (midW >= 65) {
            g.GdiDrawText("Opacity " + opacityPct + "%", fTitle, accentSolid, midLeft, 5, midW, 18, DT_CENTER | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
        }
    }
    draw_hud_header_btn(g, cpyX, 5, 48, 18, "Copy", fMono, fBold, has_dbg_hud_selection(), dbgHudHoverPart === "cpy", accentSolid);
    if (!isStatTab) {
        draw_hud_header_btn(g, clrX, 5, 48, 18, "Clear", fMono, fBold, false, dbgHudHoverPart === "clr", accentSolid);
    }
    draw_hud_header_btn(g, closeX, 5, 56, 18, "Ctrl+~", fMono, fBold, false, dbgHudHoverPart === "close_hud", accentSolid);
    g.FillSolidRect(8, 27, hudW - 16, 1, 0x4400E5FF);
    let curY = 32;
    if (isStatTab) {
        dbgHudVisualRows = new Array();
        dbgHudMaxScroll = 0;
        dbgHudScroll = 0;
        if (typeof draw_hud_stat_tab === "function") {
            draw_hud_stat_tab(g, hudW, hudH, curY, fMono, fBold, accentSolid);
        }
        const gripColSt = (dbgHudHoverPart === "grip" || (dbgHudDragMode !== "" && dbgHudDragMode !== "select")) ? accentSolid : 0x88FFFFFF;
        g.DrawLine(hudW - 12, hudH - 4, hudW - 4, hudH - 12, 1.3, gripColSt);
        g.DrawLine(hudW - 8, hudH - 4, hudW - 4, hudH - 8, 1.3, gripColSt);
        bmp.ReleaseGraphics(g);
        dbgHudBmp = bmp;
        dbgHudDirty = false;
        return;
    }
    if (dbgHudTab === "perf") {
        const roles = ["vis", "pl", "np", "pm", "ctrl"];
        const labels = ["VIS ", "PL  ", "NP  ", "PM  ", "CTRL"];
        const now = Date.now();
        for (let i = 0; i < roles.length; i++) {
            const rk = roles[i];
            const st = dbgPanelStats[rk];
            let lineTxt = labels[i] + " : idle";
            let col = 0xFF9AA4B2;
            if (st && (now - st.ts) < 2000) {
                const avgNum = parseFloat(st.avg) || 0;
                lineTxt = labels[i] + " : " + st.fps + " fps | avg " + st.avg + " ms | max " + st.max + " ms | msg/s " + st.nps;
                if (avgNum >= 22 || st.max >= 50) {
                    col = 0xFFFF5555;
                } else if (avgNum >= 12 || st.max >= 25) {
                    col = 0xFFFFB86C;
                } else {
                    col = 0xFF50FA7B;
                }
            }
            g.GdiDrawText(lineTxt, fMono, col, 10, curY, hudW - 20, 17, DT_LEFT | DT_VCENTER | DT_SINGLELINE);
            curY += 17;
        }
        let totalMsPerSec = 0;
        for (let i = 0; i < roles.length; i++) {
            const st = dbgPanelStats[roles[i]];
            if (st && (now - st.ts) < 2000 && typeof st.msSec === "number") {
                totalMsPerSec += st.msSec;
            }
        }
        const visSt = dbgPanelStats["vis"];
        const visGapStr = (visSt && (now - visSt.ts) < 2000 && visSt.gap > 0) ? (visSt.gap + " ms") : "idle";
        const uiPct = Math.min(100, Math.round(totalMsPerSec / 10));
        const uiCol = (uiPct >= 75 || (visSt && visSt.gap >= 95))
            ? 0xFFFF5555
            : ((uiPct >= 45 || (visSt && visSt.gap >= 68)) ? 0xFFFFB86C : 0xFF50FA7B);
        const uiTxt = "UI   : " + uiPct + "% (" + totalMsPerSec + " ms/s) | vis gap " + visGapStr;
        g.GdiDrawText(uiTxt, fMono, uiCol, 10, curY, hudW - 20, 17, DT_LEFT | DT_VCENTER | DT_SINGLELINE);
        curY += 17;
        const cCol = dbgPlCacheInfo.miss > 0 ? 0xFFFFB86C : 0xFF8BE9FD;
        const cacheTxt = "ROW  : hit " + dbgPlCacheInfo.hit + " | miss " + dbgPlCacheInfo.miss + " | dyn " + dbgPlCacheInfo.dyn + " | slots " + dbgPlCacheInfo.slots + "/" + dbgPlCacheInfo.maxSlots + " [" + dbgPlCacheInfo.reason + "]";
        g.GdiDrawText(cacheTxt, fMono, cCol, 10, curY, hudW - 20, 17, DT_LEFT | DT_VCENTER | DT_SINGLELINE);
        curY += 17;
        let ramStr = "n/a";
        let memCol = 0xFF8BE9FD;
        if (dbgMemInfo.resMb > 0) {
            ramStr = "RES " + dbgMemInfo.resMb.toFixed(1) + "M";
            if (dbgMemInfo.virtMb > 0) {
                ramStr += " / VIRT " + dbgMemInfo.virtMb + "M";
            }
            if (dbgMemInfo.baseResMb > 0) {
                const delta = dbgMemInfo.resMb - dbgMemInfo.baseResMb;
                if (delta >= 35) {
                    memCol = 0xFFFF5555;
                } else if (delta >= 15) {
                    memCol = 0xFFFFB86C;
                } else {
                    memCol = 0xFF50FA7B;
                }
            }
        }
        const memTxt = "MEM  : " + ramStr + " | FX " + dbgMemInfo.fxTiles + "/" + dbgMemInfo.fxMax + " (" + dbgMemInfo.fxInst + ") | Cov " + dbgMemInfo.covers;
        g.GdiDrawText(memTxt, fMono, memCol, 10, curY, hudW - 20, 17, DT_LEFT | DT_VCENTER | DT_SINGLELINE);
        curY += 20;
        g.FillSolidRect(8, curY, hudW - 16, 1, 0x44FFFFFF);
        curY += 6;
    }
    const logTopY = curY;
    const logBottomY = hudH - 14;
    const availH = Math.max(32, logBottomY - logTopY);
    const lineH = 16;
    const visCount = Math.max(1, Math.floor(availH / lineH));
    dbgHudLastLogTopY = logTopY;
    dbgHudLastLineH = lineH;
    dbgHudLastVisCount = visCount;
    const filteredEntries = get_filtered_dbg_logs();
    if (filteredEntries.length === 0) {
        dbgHudVisualRows = new Array();
        dbgHudMaxScroll = 0;
        dbgHudScroll = 0;
        const emptyHint = (dbgHudTab === "wiki")
            ? "No Wikipedia requests yet. Open Track Info & Lyrics to trace."
            : ((dbgHudTab === "lyrics") ? "No LRCLIB requests yet. Open Track Info & Lyrics to trace." : "Log is empty.");
        g.GdiDrawText(emptyHint, fMono, 0xFF9AA4B2, 10, logTopY, hudW - 20, availH, DT_CENTER | DT_VCENTER | DT_SINGLELINE);
    } else {
        const textW = Math.max(120, hudW - 26);
        const wrappedRows = build_wrapped_dbg_rows(g, filteredEntries, textW, fMono, fBold);
        dbgHudVisualRows = wrappedRows;
        dbgHudMaxScroll = Math.max(0, wrappedRows.length - visCount);
        dbgHudScroll = Math.max(0, Math.min(dbgHudMaxScroll, dbgHudScroll));
        const hasSel = has_dbg_hud_selection();
        const selA = hasSel ? Math.min(dbgHudSelAnchor, dbgHudSelFocus) : -1;
        const selB = hasSel ? Math.max(dbgHudSelAnchor, dbgHudSelFocus) : -1;
        const selBgCol = ((0x55 << 24) | (accentSolid & 0x00FFFFFF)) >>> 0;
        for (let rIdx = 0; rIdx < visCount; rIdx++) {
            const srcIdx = dbgHudScroll + rIdx;
            if (srcIdx >= wrappedRows.length)
                break;
            const rowObj = wrappedRows.at(srcIdx);
            const ry = logTopY + rIdx * lineH;
            if (hasSel && srcIdx >= selA && srcIdx <= selB) {
                g.FillSolidRect(8, ry, textW + 4, lineH, selBgCol);
            } else if ((dbgHudTab === "wiki" || dbgHudTab === "lyrics") && rowObj.isFirstLine && srcIdx > 0) {
                g.FillSolidRect(10, ry - 1, hudW - 26, 1, 0x18FFFFFF);
            }
            const fDraw = rowObj.bold ? fBold : fMono;
            g.GdiDrawText(rowObj.text, fDraw, rowObj.col, 10, ry, textW, lineH, DT_LEFT | DT_VCENTER | DT_SINGLELINE);
        }
        if (dbgHudMaxScroll > 0) {
            const sbX = hudW - 8;
            const sbH = availH;
            g.FillSolidRect(sbX, logTopY, 3, sbH, 0x22FFFFFF);
            const thumbH = Math.max(16, Math.round(sbH * (visCount / wrappedRows.length)));
            const thumbY = logTopY + Math.round((dbgHudScroll / dbgHudMaxScroll) * (sbH - thumbH));
            g.FillSolidRect(sbX, thumbY, 3, thumbH, accentSolid);
        }
    }
    // Resize grip in bottom-right corner
    const gripCol = (dbgHudHoverPart === "grip" || (dbgHudDragMode !== "" && dbgHudDragMode !== "select")) ? accentSolid : 0x88FFFFFF;
    g.DrawLine(hudW - 12, hudH - 4, hudW - 4, hudH - 12, 1.3, gripCol);
    g.DrawLine(hudW - 8, hudH - 4, hudW - 4, hudH - 8, 1.3, gripCol);
    bmp.ReleaseGraphics(g);
    dbgHudBmp = bmp;
    dbgHudDirty = false;
}
function draw_debug_hud(gr, w, h) {
    if (!dbgHudEnabled || w <= 0 || h <= 0)
        return;
    const r = get_dbg_hud_rect(w, h);
    if (!dbgHudBmp || dbgHudBmp.Width !== r.w || dbgHudBmp.Height !== r.h || dbgHudDirty) {
        rebuild_dbg_hud_bmp(r.w, r.h);
    }
    if (dbgHudBmp) {
        gr.DrawImage(dbgHudBmp, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
    }
}
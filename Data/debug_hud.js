// Модуль отладочного HUD-терминала и профайлера для Radobar
// Расположение: \Data\debug_hud.js

const DBG_MAX_LOGS = 9;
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
const dbgLogs = [];
const dbgTimers = {};

const DBG_TEMP_DIR = (typeof SYS_TEMP_DIR !== "undefined" ? SYS_TEMP_DIR : (ROOT_DIR + "Data" + BS));
const DBG_MEM_FILE = DBG_TEMP_DIR + "radobar_mem.txt";
const DBG_MEM_VBS = DBG_TEMP_DIR + "radobar_mem.vbs";
const DBG_MEM_LOCK = DBG_TEMP_DIR + "radobar_mem.run";
let dbgMemLastResMb = -1;
let dbgMemLastVirtMb = -1;
let dbgMemWorkerStarted = false;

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
        dbgHudDirty = true;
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
        dbgHudDirty = true;
    }
}

let dbgHudBmp = null;
let dbgHudDirty = true;
let dbgFontTitle = null;
let dbgFontMono = null;

function get_hud_accent() {
    try {
        const themePath = (typeof THEME_FILE !== "undefined" && THEME_FILE) ? THEME_FILE : (ROOT_DIR + "Data" + BS + "ui_theme.json");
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

function dbg_push_log_line(role, text) {
    const line = "[" + dbg_now_str() + "] [" + role + "] " + String(text || "");
    dbgLogs.push(line);
    if (dbgLogs.length > DBG_MAX_LOGS) {
        dbgLogs.shift();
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
            dbgHudDirty = true;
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
    if (next) {
        dbgMemInfo.baseResMb = -1;
        dbg_push_log_line(get_panel_role_internal(), "Debug HUD ON (Ctrl + ~)");
        start_dbg_mem_timer();
    } else {
        stop_dbg_mem_timer();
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
    if (typeof is_debug_hud_saved === "function" && is_debug_hud_saved()) {
        set_debug_hud_enabled(true, false);
    }
}, 250);
function handle_debug_hud_keydown(vk) {
    if (vk === VK_OEM_3 && utils.IsKeyPressed(VK_CONTROL)) {
        set_debug_hud_enabled(!dbgHudEnabled, true);
        return true;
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
                    dbgHudDirty = true;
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
    const hudW = Math.min(470, Math.max(280, w - 24));
    const hudH = 318;
    const hudX = Math.max(8, w - hudW - 14);
    const hudY = 8;
    return {
        x: hudX,
        y: hudY,
        w: hudW,
        h: hudH,
        clrRect: {
            x: hudX + hudW - 50,
            y: hudY + 5,
            w: 42,
            h: 18
        }
    };
}
function handle_debug_hud_click(x, y) {
    if (!dbgHudEnabled || get_panel_role_internal() !== "pl")
        return false;
    const r = get_dbg_hud_rect(window.Width, window.Height);
    if (x >= r.clrRect.x && x <= r.clrRect.x + r.clrRect.w &&
        y >= r.clrRect.y && y <= r.clrRect.y + r.clrRect.h) {
        dbgLogs.length = 0;
        dbg_push_log_line("pl", "Log cleared");
        window.Repaint();
        return true;
    }
    return false;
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
        dbgFontTitle = gdi.Font("Consolas", 13, 1);
    }
    if (!dbgFontMono) {
        dbgFontMono = gdi.Font("Consolas", 12, 0);
    }
    const fTitle = dbgFontTitle;
    const fMono = dbgFontMono;
    g.FillSolidRect(0, 0, hudW, hudH, 0x40000000);
    g.DrawRect(0, 0, hudW - 1, hudH - 1, 1, get_hud_accent());
    g.GdiDrawText("RADOBAR PROFILER (Ctrl + ~)", fTitle, get_hud_accent(), 10, 5, hudW - 68, 18, DT_LEFT | DT_VCENTER | DT_SINGLELINE);
    g.FillSolidRect(hudW - 50, 5, 42, 18, 0x44FFFFFF);
    g.GdiDrawText("CLR", fMono, 0xFFFFFFFF, hudW - 50, 5, 42, 18, DT_CENTER | DT_VCENTER | DT_SINGLELINE);
    g.FillSolidRect(8, 27, hudW - 16, 1, 0x4400E5FF);
    const roles = ["vis", "pl", "np", "pm", "ctrl"];
    const labels = ["VIS ", "PL  ", "NP  ", "PM  ", "CTRL"];
    let curY = 32;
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
    curY += 17;
    curY += 4;
    g.FillSolidRect(8, curY, hudW - 16, 1, 0x44FFFFFF);
    curY += 6;
    for (let j = 0; j < dbgLogs.length; j++) {
        g.GdiDrawText(dbgLogs[j], fMono, 0xFFE2E8F0, 10, curY, hudW - 20, 16, DT_LEFT | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
        curY += 16;
    }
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
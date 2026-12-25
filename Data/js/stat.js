// Модуль сбора статистики сессии и отрисовки вкладки STAT в Radobar HUD
// Расположение: \Data\js\stat.js

const STAT_MAX_RAM_POINTS = 180;
const STAT_FILE_PATH = (typeof SYS_TEMP_DIR !== "undefined" ? SYS_TEMP_DIR : (ROOT_DIR + "Data" + BS)) + "radobar_stats.json";

let rbSessionStats = {
    startedAt: Date.now(),
    ram: {
        startMb: -1,
        minMb: -1,
        curMb: -1,
        maxMb: -1,
        history: new Array()
    },
    wiki: {
        req: 0,
        ok: 0,
        miss: 0,
        cacheHit: 0,
        bytes: 0,
        totalMs: 0,
        timedCount: 0
    },
    lrclib: {
        req: 0,
        synced: 0,
        plain: 0,
        miss: 0,
        scoreSum: 0,
        scoreCount: 0,
        bytes: 0,
        totalMs: 0,
        timedCount: 0
    },
    covers: {
        req: 0,
        ok: 0,
        miss: 0,
        bytes: 0
    }
};

let rbStatsDirty = false;
let rbStatsFlushTimer = null;

function stat_format_uptime(ms) {
    const totalSec = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    const pad = function (n) { return n < 10 ? ("0" + n) : String(n); };
    return pad(h) + ":" + pad(m) + ":" + pad(s);
}

function stat_format_bytes(b) {
    const val = Math.max(0, Number(b) || 0);
    if (val < 1024) return val + " B";
    if (val < 1024 * 1024) return (val / 1024).toFixed(1) + " KB";
    return (val / (1024 * 1024)).toFixed(2) + " MB";
}

function stat_flush_to_disk_now() {
    if (get_panel_role_internal() !== "pl")
        return;
    try {
        const outObj = Object.assign({}, rbSessionStats, {
            updatedAt: Date.now(),
            uptime: stat_format_uptime(Date.now() - rbSessionStats.startedAt)
        });
        utils.WriteTextFile(STAT_FILE_PATH, JSON.stringify(outObj, null, 2));
        rbStatsDirty = false;
    } catch (e) { }
}

function stat_schedule_flush() {
    if (get_panel_role_internal() !== "pl")
        return;
    rbStatsDirty = true;
    if (typeof dbgHudEnabled !== "undefined" && dbgHudEnabled && typeof dbgHudTab !== "undefined" && dbgHudTab === "stat") {
        dbgHudDirty = true;
    }
    if (rbStatsFlushTimer)
        return;
    rbStatsFlushTimer = window.SetTimeout(function () {
        rbStatsFlushTimer = null;
        if (rbStatsDirty) {
            stat_flush_to_disk_now();
        }
    }, 3000);
}

function cleanup_radobar_stats_file() {
    if (rbStatsFlushTimer) {
        window.ClearTimeout(rbStatsFlushTimer);
        rbStatsFlushTimer = null;
    }
    if (get_panel_role_internal() !== "pl")
        return;
    try {
        const fso = new ActiveXObject("Scripting.FileSystemObject");
        if (fso.FileExists(STAT_FILE_PATH)) {
            fso.DeleteFile(STAT_FILE_PATH, true);
        }
    } catch (e) { }
}

function stat_record_ram_sample(resMb) {
    const mb = Number(resMb);
    if (isNaN(mb) || mb <= 0)
        return;
    const r = rbSessionStats.ram;
    if (r.startMb < 0) r.startMb = mb;
    if (r.minMb < 0 || mb < r.minMb) r.minMb = mb;
    if (r.maxMb < 0 || mb > r.maxMb) r.maxMb = mb;
    r.curMb = mb;
    r.history.push(mb);
    if (r.history.length > STAT_MAX_RAM_POINTS) {
        r.history.shift();
    }
    stat_schedule_flush();
}

function stat_apply_event_obj(ev) {
    if (!ev || !ev.kind)
        return;
    const k = String(ev.kind);
    if (k === "wiki_req") {
        rbSessionStats.wiki.req++;
    } else if (k === "wiki_ok") {
        rbSessionStats.wiki.ok++;
    } else if (k === "wiki_miss") {
        rbSessionStats.wiki.miss++;
    } else if (k === "wiki_cache") {
        rbSessionStats.wiki.req++;
        rbSessionStats.wiki.cacheHit++;
    } else if (k === "wiki_net") {
        rbSessionStats.wiki.bytes += Math.max(0, Number(ev.bytes) || 0);
        if (Number(ev.ms) > 0) {
            rbSessionStats.wiki.totalMs += Number(ev.ms);
            rbSessionStats.wiki.timedCount++;
        }
    } else if (k === "lrc_req") {
        rbSessionStats.lrclib.req++;
    } else if (k === "lrc_pick") {
        if (ev.synced) rbSessionStats.lrclib.synced++;
        else rbSessionStats.lrclib.plain++;
        if (typeof ev.score === "number" && ev.score > -100) {
            rbSessionStats.lrclib.scoreSum += ev.score;
            rbSessionStats.lrclib.scoreCount++;
        }
    } else if (k === "lrc_miss") {
        rbSessionStats.lrclib.miss++;
    } else if (k === "lrc_net") {
        rbSessionStats.lrclib.bytes += Math.max(0, Number(ev.bytes) || 0);
        if (Number(ev.ms) > 0) {
            rbSessionStats.lrclib.totalMs += Number(ev.ms);
            rbSessionStats.lrclib.timedCount++;
        }
    } else if (k === "cover_req") {
        rbSessionStats.covers.req++;
    } else if (k === "cover_ok") {
        rbSessionStats.covers.ok++;
        rbSessionStats.covers.bytes += Math.max(0, Number(ev.bytes) || 0);
    } else if (k === "cover_miss") {
        rbSessionStats.covers.miss++;
    }
    stat_schedule_flush();
}

function stat_track_event(kind, dataObj) {
    const payload = Object.assign({ kind: kind }, dataObj || {});
    if (get_panel_role_internal() === "pl") {
        stat_apply_event_obj(payload);
    } else if (typeof window !== "undefined") {
        try {
            window.NotifyOthers("rb_stat_event", JSON.stringify(payload));
        } catch (e) { }
    }
}

function handle_stat_notify(name, info) {
    if (name === "rb_stat_event") {
        if (get_panel_role_internal() === "pl") {
            try {
                const ev = JSON.parse(info);
                stat_apply_event_obj(ev);
            } catch (e) { }
        }
        return true;
    }
    return false;
}

function build_stat_summary_text() {
    const r = rbSessionStats.ram;
    const w = rbSessionStats.wiki;
    const l = rbSessionStats.lrclib;
    const c = rbSessionStats.covers;
    const upStr = stat_format_uptime(Date.now() - rbSessionStats.startedAt);

    const wAvgMs = w.timedCount > 0 ? Math.round(w.totalMs / w.timedCount) : 0;
    const lAvgMs = l.timedCount > 0 ? Math.round(l.totalMs / l.timedCount) : 0;
    const lAvgScore = l.scoreCount > 0 ? Math.round(l.scoreSum / l.scoreCount) : 0;
    const totalTraffic = w.bytes + l.bytes + c.bytes;

    const ramLine = (r.curMb > 0)
        ? ("Start " + r.startMb.toFixed(1) + "M | Min " + r.minMb.toFixed(1) + "M | Cur " + r.curMb.toFixed(1) + "M | Max " + r.maxMb.toFixed(1) + "M (Δ " + (r.curMb - r.startMb >= 0 ? "+" : "") + (r.curMb - r.startMb).toFixed(1) + "M)")
        : "n/a (open PERF/STAT to sample)";

    return [
        "=== RADOBAR SESSION STATS (Uptime: " + upStr + ") ===",
        "RAM    : " + ramLine,
        "WIKI   : req=" + w.req + " | ok=" + w.ok + " | cache=" + w.cacheHit + " | miss=" + w.miss + " | avg=" + wAvgMs + "ms | traffic=" + stat_format_bytes(w.bytes),
        "LRCLIB : req=" + l.req + " | synced=" + l.synced + " | plain=" + l.plain + " | miss=" + l.miss + " | avgScore=" + lAvgScore + " | avg=" + lAvgMs + "ms | traffic=" + stat_format_bytes(l.bytes),
        "COVERS : req=" + c.req + " | ok=" + c.ok + " | miss=" + c.miss + " | traffic=" + stat_format_bytes(c.bytes),
        "TOTAL  : traffic=" + stat_format_bytes(totalTraffic)
    ].join("\r\n");
}

function draw_stat_progress_bar(g, x, y, w, h, okVal, cacheVal, missVal) {
    g.FillSolidRect(x, y, w, h, 0x22FFFFFF);
    const total = okVal + cacheVal + missVal;
    if (total <= 0)
        return;
    const okW = Math.round((okVal / total) * w);
    const cacheW = Math.round((cacheVal / total) * w);
    const missW = Math.max(0, w - okW - cacheW);
    let cx = x;
    if (okW > 0) {
        g.FillSolidRect(cx, y, okW, h, 0xFF50FA7B);
        cx += okW;
    }
    if (cacheW > 0) {
        g.FillSolidRect(cx, y, cacheW, h, 0xFF8BE9FD);
        cx += cacheW;
    }
    if (missW > 0) {
        g.FillSolidRect(cx, y, missW, h, 0x66FFB86C);
    }
}

function draw_hud_stat_tab(g, hudW, hudH, startY, fMono, fBold, accentSolid) {
    let curY = startY;
    const padX = 12;
    const innerW = Math.max(120, hudW - padX * 2);

    const r = rbSessionStats.ram;
    const w = rbSessionStats.wiki;
    const l = rbSessionStats.lrclib;
    const c = rbSessionStats.covers;
    const upStr = stat_format_uptime(Date.now() - rbSessionStats.startedAt);
    const totalTraffic = w.bytes + l.bytes + c.bytes;

    // 1. Шапка сессии
    const headTxt = "SESSION UPTIME: " + upStr + "   |   TOTAL TRAFFIC: " + stat_format_bytes(totalTraffic);
    g.GdiDrawText(headTxt, fBold, accentSolid, padX, curY, innerW, 18, DT_LEFT | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
    curY += 22;

    // 2. График ОЗУ (RAM Sparkline)
    const chartH = Math.max(68, Math.min(130, Math.floor((hudH - curY - 145))));
    g.FillSolidRect(padX, curY, innerW, chartH, 0x18FFFFFF);
    g.DrawRect(padX, curY, innerW - 1, chartH - 1, 1, 0x33FFFFFF);

    if (r.history.length >= 2) {
        let minV = r.minMb;
        let maxV = r.maxMb;
        if (maxV - minV < 4) {
            minV = Math.max(0, minV - 2);
            maxV = maxV + 2;
        }
        const spanV = Math.max(0.1, maxV - minV);

        for (let grid = 1; grid <= 2; grid++) {
            const gy = curY + Math.round((chartH / 3) * grid);
            g.DrawLine(padX + 1, gy, padX + innerW - 2, gy, 1, 0x16FFFFFF);
        }

        const pts = r.history;
        const cnt = pts.length;
        const stepX = (innerW - 8) / Math.max(1, cnt - 1);
        const fillCol = ((0x32 << 24) | (accentSolid & 0x00FFFFFF)) >>> 0;

        for (let i = 0; i < cnt; i++) {
            const x1 = padX + 4 + i * stepX;
            const norm1 = (pts[i] - minV) / spanV;
            const y1 = curY + chartH - 6 - norm1 * (chartH - 14);
            g.FillSolidRect(Math.round(x1), Math.round(y1), Math.max(1, Math.ceil(stepX)), Math.max(1, Math.round(curY + chartH - 2 - y1)), fillCol);
            if (i > 0) {
                const x0 = padX + 4 + (i - 1) * stepX;
                const norm0 = (pts[i - 1] - minV) / spanV;
                const y0 = curY + chartH - 6 - norm0 * (chartH - 14);
                g.DrawLine(x0, y0, x1, y1, 1.6, accentSolid);
            }
        }
        const deltaMb = r.curMb - r.startMb;
        const deltaStr = (deltaMb >= 0 ? "+" : "") + deltaMb.toFixed(1) + "M";
        const ramTopLbl = "RAM: Cur " + r.curMb.toFixed(1) + "M  |  Min " + r.minMb.toFixed(1) + "M  |  Max " + r.maxMb.toFixed(1) + "M  |  Δ " + deltaStr;
        g.GdiDrawText(ramTopLbl, fMono, 0xFFE2E8F0, padX + 8, curY + 3, innerW - 16, 16, DT_LEFT | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
    } else {
        const waitTxt = (r.curMb > 0)
            ? ("RAM: " + r.curMb.toFixed(1) + " MB (collecting history points...)")
            : "RAM: collecting samples...";
        g.GdiDrawText(waitTxt, fMono, 0xFF9AA4B2, padX + 8, curY, innerW - 16, chartH, DT_CENTER | DT_VCENTER | DT_SINGLELINE);
    }
    curY += chartH + 10;
    // 3. Карточка Wikipedia
    const wAvgMs = w.timedCount > 0 ? Math.round(w.totalMs / w.timedCount) : 0;
    const wTitle = "WIKIPEDIA  : req " + w.req + " | ok " + w.ok + " | cache " + w.cacheHit + " | miss " + w.miss + " | " + wAvgMs + " ms | " + stat_format_bytes(w.bytes);
    g.GdiDrawText(wTitle, fMono, 0xFF8BE9FD, padX, curY, innerW, 17, DT_LEFT | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
    curY += 18;
    draw_stat_progress_bar(g, padX, curY, innerW, 5, w.ok, w.cacheHit, w.miss);
    curY += 12;
    // 4. Карточка LRCLIB
    const lAvgMs = l.timedCount > 0 ? Math.round(l.totalMs / l.timedCount) : 0;
    const lAvgScore = l.scoreCount > 0 ? Math.round(l.scoreSum / l.scoreCount) : 0;
    const lTitle = "LRCLIB     : req " + l.req + " | sync " + l.synced + " | plain " + l.plain + " | miss " + l.miss + " | score " + lAvgScore + " | " + lAvgMs + " ms | " + stat_format_bytes(l.bytes);
    g.GdiDrawText(lTitle, fMono, 0xFF50FA7B, padX, curY, innerW, 17, DT_LEFT | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
    curY += 18;
    draw_stat_progress_bar(g, padX, curY, innerW, 5, l.synced, l.plain, l.miss);
    curY += 12;
    // 5. Карточка Covers (iTunes / Deezer)
    const cTitle = "COVERS     : req " + c.req + " | ok " + c.ok + " | miss " + c.miss + " | " + stat_format_bytes(c.bytes);
    g.GdiDrawText(cTitle, fMono, 0xFFFFB86C, padX, curY, innerW, 17, DT_LEFT | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
    curY += 18;
    draw_stat_progress_bar(g, padX, curY, innerW, 5, c.ok, 0, c.miss);
}
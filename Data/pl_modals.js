/* Модальные окна для панели Playlist (JS Panel)
   Расположение: \Data\pl_modals.js */

const fontPreset = gdi.Font(PL_SETTINGS.fontFamily, PL_SETTINGS.presetFontSize, 0);
const fontPresetBold = gdi.Font(PL_SETTINGS.fontFamily, PL_SETTINGS.presetFontSize, 0);
const fontPresetTitle = gdi.Font(PL_SETTINGS.fontFamily, PL_SETTINGS.presetTitleFontSize, 0);
const fontChap = gdi.Font(PL_SETTINGS.fontFamily, PL_SETTINGS.chapFontSize, 0);
const fontChapBold = gdi.Font(PL_SETTINGS.fontFamily, PL_SETTINGS.chapFontSize, 0);
const fontChapTime = gdi.Font(PL_SETTINGS.fontFamily, PL_SETTINGS.chapTimeFontSize, 0);
const fontChapTitle = gdi.Font(PL_SETTINGS.fontFamily, PL_SETTINGS.chapTitleFontSize, 0);

const DT_WORDBREAK = 0x10;

function draw_modal_cross(gr, cx, cy, halfSize, lw, col) {
    gr.SetSmoothingMode(4);
    gr.DrawLine(cx - halfSize, cy - halfSize, cx + halfSize, cy + halfSize, lw, col);
    gr.DrawLine(cx + halfSize, cy - halfSize, cx - halfSize, cy + halfSize, lw, col);
}

const modalCheckCache = {};

function get_smooth_modal_check(size, col) {
    const s = Math.max(8, Math.round(size));
    const c = col >>> 0;
    const key = s + "-" + c;
    if (!Object.prototype.hasOwnProperty.call(modalCheckCache, key)) {
        const scale = 4;
        const big = s * scale;
        const bmp = gdi.CreateImage(big, big);
        const g = bmp.GetGraphics();
        g.SetSmoothingMode(4);
        const cx = big * 0.5;
        const cy = big * 0.5;
        const k = big * 0.105;
        g.FillPolygon(c, 0, [
            cx - 4.2 * k, cy - 0.1 * k,
            cx - 3.1 * k, cy - 1.2 * k,
            cx - 1.0 * k, cy + 0.9 * k,
            cx + 3.5 * k, cy - 3.6 * k,
            cx + 4.6 * k, cy - 2.5 * k,
            cx - 1.0 * k, cy + 3.1 * k
        ]);
        bmp.ReleaseGraphics(g);
        Object.defineProperty(modalCheckCache, key, {
            value: bmp,
            writable: true,
            enumerable: true,
            configurable: true
        });
    }
    return Object.getOwnPropertyDescriptor(modalCheckCache, key).value;
}

function draw_modal_check_smooth(gr, cx, cy, size, col) {
    const box = Math.max(10, Math.round(size * 1.4));
    const bmp = get_smooth_modal_check(box, col);
    if (bmp) {
        gr.SetInterpolationMode(7);
        gr.DrawImage(bmp, Math.round(cx - box / 2), Math.round(cy - box / 2), box, box, 0, 0, bmp.Width, bmp.Height);
    }
}

function draw_modal_check(gr, cx, cy, size, lw, col) {
    draw_modal_check_smooth(gr, cx, cy, size, col);
}


function draw_modal_arrow(gr, cx, cy, halfW, halfH, isUp, col) {
    gr.SetSmoothingMode(4);
    if (isUp) {
        gr.FillPolygon(col, 0, [
            cx, cy - halfH,
            cx + halfW, cy + halfH,
            cx - halfW, cy + halfH
        ]);
    } else {
        gr.FillPolygon(col, 0, [
            cx - halfW, cy - halfH,
            cx + halfW, cy - halfH,
            cx, cy + halfH
        ]);
    }
}

/* ============================================================================
   1. УНИВЕРСАЛЬНОЕ МОДАЛЬНОЕ ОКНО ПОДТВЕРЖДЕНИЯ (CONFIRM DIALOG)
   ============================================================================ */
let confirmModalOpen = false;
let confirmDialogId = "";
let confirmDialogTitle = "";
let confirmDialogMessage = "";
let confirmYesLabel = "";
let confirmNoLabel = "";
let confirmSelectedBtn = 1;
let confirmYesHover = false;
let confirmNoHover = false;
let confirmCloseHover = false;
let confirmLocalCallback = null;
let confirmCancelCallback = null;
let confirmSpinnerActive = false;
let confirmSpinnerStartMs = 0;
let confirmSpinnerAngle = 0;
let confirmSpinnerTimer = null;
let updateCheckPollTimer = null;
let confirmUpdateLinks = new Array();
let confirmHoverLinkIdx = -1;

function stop_confirm_spinner() {
    confirmSpinnerActive = false;
    confirmSpinnerStartMs = 0;
    if (confirmSpinnerTimer) {
        window.ClearInterval(confirmSpinnerTimer);
        confirmSpinnerTimer = null;
    }
}

function stop_update_check_poll() {
    if (updateCheckPollTimer) {
        window.ClearInterval(updateCheckPollTimer);
        updateCheckPollTimer = null;
    }
    try {
        const fso = new ActiveXObject("Scripting.FileSystemObject");
        const outJson = SYS_TEMP_DIR + "radobar_dry_check.json";
        if (fso.FileExists(outJson)) fso.DeleteFile(outJson, true);
    } catch (e) { }
}

function launch_radobar_updater_auto() {
    const srcBat = ROOT_DIR + "radobar_install_update.bat";
    if (!utils.IsFile(srcBat))
        return;
    try {
        const wsh = new ActiveXObject("WScript.Shell");
        wsh.CurrentDirectory = ROOT_DIR.replace(/\\+$/, "");
        const sl = String.fromCharCode(47);
        wsh.Run('cmd.exe ' + sl + 'c ""' + srcBat + '" auto"', 1, false);
    } catch (e) { }
}

function start_radobar_update_check() {
    if (typeof is_internet_allowed === "function" && !is_internet_allowed()) {
        open_confirm_dialog({
            title: L("upd_check_title"),
            message: L("upd_offline_msg"),
            yesText: L("btn_yes"),
            noText: L("btn_cancel")
        }, function () {
            if (typeof set_internet_allowed === "function") {
                set_internet_allowed(true);
                window.NotifyOthers("internet_allow_changed", "1");
            }
            start_radobar_update_check();
        });
        return;
    }

    const srcBat = ROOT_DIR + "radobar_install_update.bat";
    if (!utils.IsFile(srcBat)) {
        open_confirm_dialog({
            title: L("upd_check_title"),
            message: L("upd_no_bat_msg"),
            yesText: "OK",
            noText: L("btn_cancel"),
            defaultYes: true
        }, null);
        return;
    }

    stop_update_check_poll();
    open_confirm_dialog({
        title: L("upd_check_title"),
        message: L("upd_checking_msg"),
        yesText: "OK",
        noText: L("btn_cancel")
    }, null, function () {
        stop_update_check_poll();
    });

    confirmSpinnerActive = true;
    confirmSpinnerStartMs = Date.now();
    confirmSpinnerAngle = 0;
    confirmSpinnerTimer = window.SetInterval(function () {
        if (!confirmModalOpen || !confirmSpinnerActive) {
            stop_confirm_spinner();
            return;
        }
        confirmSpinnerAngle = (confirmSpinnerAngle + 24) % 360;
        const m = get_confirm_modal_layout(window.Width, window.Height);
        repaint_modal_rect(m);
    }, 45);

    const outJson = SYS_TEMP_DIR + "radobar_dry_check.json";
    const dryVbs = SYS_TEMP_DIR + "radobar_dry_run.vbs";
    try {
        const sl = String.fromCharCode(47);
        const qt = String.fromCharCode(34);
        const rootClean = ROOT_DIR.replace(/\\+$/, "");
        const vbsLines = [
            'Set sh = CreateObject("WScript.Shell")',
            'sh.CurrentDirectory = "' + rootClean + '"',
            'sh.Run "cmd.exe ' + sl + 'c " & Chr(34) & Chr(34) & "' + srcBat + '" & Chr(34) & " dry " & Chr(34) & "' + outJson + '" & Chr(34) & Chr(34), 0, True',
            'On Error Resume Next',
            'Set fso = CreateObject("Scripting.FileSystemObject")',
            'fso.DeleteFile "' + dryVbs + '", True'
        ];
        utils.WriteTextFile(dryVbs, vbsLines.join("\r\n"));
        const wsh = new ActiveXObject("WScript.Shell");
        wsh.Run('wscript.exe ' + sl + sl + 'B ' + sl + sl + 'Nologo "' + dryVbs + '"', 0, false);
    } catch (e) {
        stop_confirm_spinner();
        open_confirm_dialog({
            title: L("upd_check_title"),
            message: L("upd_err_msg", String(e.message || e)),
            yesText: "OK",
            noText: L("btn_cancel"),
            defaultYes: true
        }, null);
        return;
    }

    let ticks = 0;
    updateCheckPollTimer = window.SetInterval(function () {
        ticks++;
        if (!confirmModalOpen) {
            stop_update_check_poll();
            stop_confirm_spinner();
            return;
        }
        if (utils.IsFile(outJson)) {
            let raw = "";
            try {
                raw = String(utils.ReadTextFile(outJson) || "").replace(/^\uFEFF/, "").trim();
            } catch (e) { }
            stop_update_check_poll();
            stop_confirm_spinner();

            let res = null;
            try { res = JSON.parse(raw); } catch (e) { }
            if (!res || res.error) {
                const errTxt = (res && res.error) ? String(res.error) : "Invalid response";
                open_confirm_dialog({
                    title: L("upd_check_title"),
                    message: L("upd_err_msg", errTxt),
                    yesText: "OK",
                    noText: L("btn_cancel"),
                    defaultYes: true
                }, null);
                return;
            }

            if (res.hasUpdates) {
                const sl = String.fromCharCode(47);
                const dot = String.fromCharCode(46);
                const proto = "https:" + sl + sl;
                const updLines = new Array();
                const updLinks = new Array();
                if (res.rbUpdate) {
                    updLines.push("• Radobar: " + res.rbCurrent + " -> " + res.rbRemote);
                    updLinks.push(String(res.rbUrl || (proto + "github" + dot + "com" + sl + "killadog" + sl + "Radobar" + sl + "releases" + sl + "latest")));
                }
                if (res.jsUpdate) {
                    updLines.push("• foo_js_panel: " + res.jsCurrent + " -> " + res.jsRemote);
                    updLinks.push(String(res.jsUrl || (proto + "github" + dot + "com" + sl + "santiagorod92" + sl + "foo_js_panel" + sl + "releases" + sl + "latest")));
                }
                if (res.fbUpdate) {
                    updLines.push("• foobar2000: " + res.fbCurrent + " -> " + res.fbRemote);
                    updLinks.push(String(res.fbUrl || (proto + "www" + dot + "foobar2000" + dot + "org" + sl + "changelog")));
                }
                open_confirm_dialog({
                    title: L("upd_check_title"),
                    message: L("upd_available_msg", updLines.join("\n")),
                    yesText: L("btn_yes"),
                    noText: L("btn_cancel"),
                    defaultYes: true,
                    updateLinks: updLinks
                }, function () {
                    launch_radobar_updater_auto();
                });
            } else {
                const okLines = [
                    L("upd_up_to_date"),
                    "",
                    "• Radobar: " + (res.rbCurrent || "-"),
                    "• foo_js_panel: " + (res.jsCurrent || "-"),
                    "• foobar2000: " + (res.fbCurrent || "-")
                ];
                open_confirm_dialog({
                    title: L("upd_check_title"),
                    message: okLines.join("\n"),
                    yesText: "OK",
                    noText: L("btn_cancel"),
                    defaultYes: true
                }, null);
            }
        } else if (ticks >= 220) {
            stop_update_check_poll();
            stop_confirm_spinner();
            open_confirm_dialog({
                title: L("upd_check_title"),
                message: L("upd_err_msg", "Timeout"),
                yesText: "OK",
                noText: L("btn_cancel"),
                defaultYes: true
            }, null);
        }
    }, 150);
}

/* ============================================================================
   1.2. РЕЗЕРВНОЕ КОПИРОВАНИЕ И ВОССТАНОВЛЕНИЕ (BACKUP & RESTORE)
   ============================================================================ */
let restoreModalOpen = false;
let restoreBackupList = new Array();
let restoreSelectedIdx = -1;
let restoreHoverIdx = -1;
let restoreDeleteHoverIdx = -1;
let restoreApplyHover = false;
let restoreCloseHover = false;
let restoreScroll = 0;
let restoreSbDrag = false;
let restoreSbGrabOffset = 0;
let restoreSbHover = false;

function launch_radobar_backup_bat(argsStr) {
    const srcBat = ROOT_DIR + "radobar_backup_restore.bat";
    if (!utils.IsFile(srcBat))
        return;
    try {
        const wsh = new ActiveXObject("WScript.Shell");
        wsh.CurrentDirectory = ROOT_DIR.replace(/\\+$/, "");
        const sl = String.fromCharCode(47);
        wsh.Run('cmd.exe ' + sl + 'c ""' + srcBat + '" ' + argsStr + '"', 1, false);
    } catch (e) { }
}

function pad2_bkp(n) {
    return n < 10 ? ("0" + n) : String(n);
}

function get_default_backup_name() {
    const d = new Date();
    return "radobar_backup_" +
        d.getFullYear() +
        pad2_bkp(d.getMonth() + 1) +
        pad2_bkp(d.getDate()) + "_" +
        pad2_bkp(d.getHours()) +
        pad2_bkp(d.getMinutes()) +
        pad2_bkp(d.getSeconds());
}

function sanitize_backup_base_name(rawName) {
    let clean = String(rawName || "").replace(/\.zip$/i, "");
    clean = clean.replace(/[\\/:*?"<>|]+/g, "_").replace(/^\.+|\.+$/g, "").trim();
    return clean || get_default_backup_name();
}

function start_radobar_backup_create() {
    const srcBat = ROOT_DIR + "radobar_backup_restore.bat";
    if (!utils.IsFile(srcBat)) {
        open_confirm_dialog({
            title: L("bkp_create_title"),
            message: L("bkp_no_bat_msg"),
            yesText: "OK",
            noText: L("btn_cancel"),
            defaultYes: true
        }, null);
        return;
    }
    const defName = get_default_backup_name();
    open_input_dialog({
        title: L("bkp_create_title"),
        prompt: L("bkp_name_prompt"),
        value: defName
    }, function (enteredName) {
        const safeBase = sanitize_backup_base_name(enteredName);
        open_confirm_dialog({
            title: L("bkp_create_title"),
            message: L("bkp_create_confirm", safeBase),
            yesText: L("btn_yes"),
            noText: L("btn_cancel"),
            defaultYes: true
        }, function () {
            const qt = String.fromCharCode(34);
            launch_radobar_backup_bat("backup " + qt + safeBase + qt + " auto");
        });
    });
}

function format_backup_file_date(dateObj) {
    try {
        const d = new Date(dateObj);
        if (!isNaN(d.getTime())) {
            return d.getFullYear() + "-" + pad2_bkp(d.getMonth() + 1) + "-" + pad2_bkp(d.getDate()) + " " + pad2_bkp(d.getHours()) + ":" + pad2_bkp(d.getMinutes());
        }
    } catch (e) { }
    return "";
}

function format_backup_size_mb(bytesVal) {
    const mb = (Number(bytesVal) || 0) / (1024 * 1024);
    return mb.toFixed(1) + " " + L("unit_mb");
}

function scan_backup_archives() {
    const out = new Array();
    const bkpDirNoSlash = ROOT_DIR + "Backup";
    try {
        const fso = new ActiveXObject("Scripting.FileSystemObject");
        if (!fso.FolderExists(bkpDirNoSlash))
            return out;
        const matches = utils.Glob(bkpDirNoSlash + BS + "*.zip");
        if (Array.isArray(matches)) {
            for (let i = 0; i < matches.length; i++) {
                const fullPath = String(matches.at(i) || "");
                if (!fullPath || !fso.FileExists(fullPath))
                    continue;
                const f = fso.GetFile(fullPath);
                const name = String(f.Name || "");
                const baseName = name.replace(/\.zip$/i, "");
                let ts = 0;
                try {
                    const d = new Date(f.DateLastModified);
                    if (!isNaN(d.getTime())) ts = d.getTime();
                } catch (e) { }
                out.push({
                    name: name,
                    path: fullPath,
                    label: baseName,
                    dateStr: format_backup_file_date(f.DateLastModified),
                    sizeStr: format_backup_size_mb(f.Size),
                    mtime: ts
                });
            }
        }
        out.sort(function (a, b) {
            if (b.mtime !== a.mtime) return b.mtime - a.mtime;
            return b.name.localeCompare(a.name);
        });
    } catch (e) { }
    return out;
}

function open_backup_restore_modal() {
    const srcBat = ROOT_DIR + "radobar_backup_restore.bat";
    if (!utils.IsFile(srcBat)) {
        open_confirm_dialog({
            title: L("modal_restore_title"),
            message: L("bkp_no_bat_msg"),
            yesText: "OK",
            noText: L("btn_cancel"),
            defaultYes: true
        }, null);
        return;
    }
    inputModalOpen = false;
    stop_input_caret_timer();
    confirmModalOpen = false;
    presetModalOpen = false;
    chapModalOpen = false;
    fontModalOpen = false;
    effectModalOpen = false;
    eqPresetModalOpen = false;
    if (typeof close_track_info_modal === "function") {
        close_track_info_modal(true);
    }
    if (typeof update_effect_preview_timer === "function") {
        update_effect_preview_timer();
    }
    clear_preview_effect_cache();

    restoreBackupList = scan_backup_archives();
    restoreSelectedIdx = restoreBackupList.length > 0 ? 0 : -1;
    restoreHoverIdx = -1;
    restoreDeleteHoverIdx = -1;
    restoreApplyHover = false;
    restoreCloseHover = false;
    restoreScroll = 0;
    restoreSbDrag = false;
    restoreModalOpen = true;
    window.NotifyOthers("modal_opened", "");
    window.Repaint();
}

function get_restore_modal_layout(w, h) {
    const headerH = 34;
    const footerH = 36;
    const rowH = PL_SETTINGS.presetRowHeight;
    const padY = 8;
    const maxPanelW = Math.max(250, w - 32);
    const mw = Math.min(PL_SETTINGS.presetModalWidth, maxPanelW);
    const maxListH = Math.max(rowH * 3, h - headerH - footerH - padY * 2 - 32);
    const maxRowsByHeight = Math.max(3, Math.floor(maxListH / rowH));
    const targetRows = Math.max(4, Math.min(PL_SETTINGS.presetMaxVisibleRows, maxRowsByHeight));
    const visibleRows = Math.min(Math.max(4, restoreBackupList.length), targetRows);
    const listH = visibleRows * rowH;
    const mh = headerH + padY + listH + padY + footerH;
    const mx = Math.floor((w - mw) / 2);
    const my = Math.max(12, Math.floor((h - mh) / 2));
    const maxScroll = Math.max(0, restoreBackupList.length - visibleRows);
    restoreScroll = Math.max(0, Math.min(restoreScroll, maxScroll));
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
        thumbH = Math.max(20, Math.round(sbH * (visibleRows / restoreBackupList.length)));
        maxThumbY = sbH - thumbH;
        thumbY = sbY + Math.round((restoreScroll / maxScroll) * maxThumbY);
    }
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
        applyRect: {
            x: mx + 12,
            y: my + mh - footerH + 4,
            w: mw - 24,
            h: footerH - 10
        }
    };
}

function set_restore_scroll_from_y(y, m) {
    if (!m.hasSb || m.sbRect.maxThumbY <= 0)
        return;
    const ratio = Math.max(0, Math.min(1, (y - m.sbRect.y - restoreSbGrabOffset) / m.sbRect.maxThumbY));
    restoreScroll = Math.round(ratio * m.maxScroll);
    window.Repaint();
}

function confirm_and_run_restore(idx) {
    if (idx < 0 || idx >= restoreBackupList.length)
        return;
    const item = restoreBackupList.at(idx);
    const zipName = item.name;
    open_confirm_dialog({
        title: L("bkp_restore_confirm_title"),
        message: L("bkp_restore_confirm_msg", zipName),
        yesText: L("btn_yes"),
        noText: L("btn_cancel"),
        defaultYes: true
    }, function () {
        const qt = String.fromCharCode(34);
        launch_radobar_backup_bat("restore " + qt + zipName + qt + " auto");
    }, function () {
        restoreModalOpen = true;
        window.NotifyOthers("modal_opened", "");
        window.Repaint();
    });
}

function draw_restore_modal(gr, w, h) {
    const m = get_restore_modal_layout(w, h);
    const txtRgb = uiTheme.text & 0x00FFFFFF;
    const subtleFill = ((28 << 24) | txtRgb) >>> 0;
    const mutedCol = ((145 << 24) | txtRgb) >>> 0;
    const bKey = "restore_shell_" + m.w + "x" + m.h + "_" + get_modal_theme_sig();
    const bmpW = m.w + 8;
    const bmpH = m.h + 8;
    if (!modalBaseBmp || modalBaseKey !== bKey) {
        clear_modal_base_bmp();
        modalBaseKey = bKey;
        const bmp = gdi.CreateImage(bmpW, bmpH);
        const bg = bmp.GetGraphics();
        const ox = m.x - 4;
        const oy = m.y - 2;
        const bgAlpha = Math.max(0, Math.min(255, PL_SETTINGS.presetBgAlpha));
        const modalBg = ((bgAlpha << 24) | (uiTheme.bg & 0x00FFFFFF)) >>> 0;
        const dividerCol = ((45 << 24) | txtRgb) >>> 0;

        draw_smooth_pill(bg, 0, 0, bmpW, bmpH, 8, 0x55000000);
        draw_smooth_pill(bg, m.x - ox, m.y - oy, m.w, m.h, 6, modalBg, uiTheme.accent, PL_SETTINGS.presetBorderWidth);
        bg.GdiDrawText(L("modal_restore_title"), fontPresetTitle, uiTheme.text, m.x - ox + 14, m.y - oy + 2, m.w - 50, m.headerH - 2, DT_LEFT | DT_VCENTER | DT_SINGLELINE);
        bg.FillSolidRect(m.x - ox + 12, m.y - oy + m.headerH, m.w - 24, 1, dividerCol);

        bmp.ReleaseGraphics(bg);
        modalBaseBmp = bmp;
    }
    gr.SetInterpolationMode(0);
    gr.DrawImage(modalBaseBmp, m.x - 4, m.y - 2, bmpW, bmpH, 0, 0, bmpW, bmpH);

    if (restoreCloseHover) {
        draw_smooth_pill(gr, m.closeRect.x, m.closeRect.y, m.closeRect.w, m.closeRect.h, 4, subtleFill);
    }
    draw_modal_cross(gr, m.closeRect.x + m.closeRect.w / 2, m.closeRect.y + m.closeRect.h / 2, 4.5, 1.5, uiTheme.text);

    const canApply = (restoreSelectedIdx >= 0 && restoreSelectedIdx < restoreBackupList.length);
    const apBg = canApply ? (restoreApplyHover ? uiTheme.accent : subtleFill) : (((14 << 24) | txtRgb) >>> 0);
    const apTxt = canApply ? (restoreApplyHover ? uiTheme.selText : uiTheme.text) : (((90 << 24) | txtRgb) >>> 0);
    draw_smooth_pill(gr, m.applyRect.x, m.applyRect.y, m.applyRect.w, m.applyRect.h, 5, apBg);
    gr.GdiDrawText(L("modal_restore_btn"), fontPresetBold, apTxt, m.applyRect.x + 4, m.applyRect.y, m.applyRect.w - 8, m.applyRect.h, DT_CENTER | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
    if (restoreBackupList.length === 0) {
        gr.GdiDrawText(L("modal_restore_empty"), fontPreset, mutedCol, m.x + 16, m.listY, m.w - 32, m.listH, DT_CENTER | DT_VCENTER | DT_SINGLELINE);
    } else {
        const rowLeft = m.x + 10;
        const rowRight = m.contentRight;
        const pillW = rowRight - rowLeft;
        const pillH = m.rowH - 4;
        const delW = 24;
        const sizeW = 62;
        const dateW = (pillW >= 360) ? 114 : 0;
        gr.SetSmoothingMode(4);
        for (let i = 0; i < m.visibleRows; i++) {
            const idx = restoreScroll + i;
            if (idx >= restoreBackupList.length)
                break;
            const item = restoreBackupList.at(idx);
            const ry = m.listY + i * m.rowH;
            const isSel = (restoreSelectedIdx === idx);
            const isHov = (restoreHoverIdx === idx || isSel);
            if (isHov) {
                gr.FillRoundRect(rowLeft, ry + 2, pillW, pillH, 5, 5, uiTheme.accent);
            }
            const rowTxtCol = isHov ? uiTheme.selText : uiTheme.text;
            const rowSubCol = isHov ? (((210 << 24) | (uiTheme.selText & 0x00FFFFFF)) >>> 0) : mutedCol;
            const checkW = 18;
            if (isSel) {
                const checkCol = isHov ? uiTheme.selText : uiTheme.accent;
                draw_modal_check(gr, rowLeft + 4 + checkW / 2, ry + m.rowH / 2, 8, 1.8, checkCol);
            }
            const textX = rowLeft + 6 + checkW;
            const sizeX = rowRight - delW - sizeW - 4;
            const dateX = sizeX - dateW - (dateW > 0 ? 6 : 0);
            const textW = Math.max(50, dateX - textX - 8);
            gr.GdiDrawText(item.label, isHov ? fontPresetBold : fontPreset, rowTxtCol, textX, ry, textW, m.rowH, DT_LEFT | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
            if (dateW > 0 && item.dateStr) {
                gr.GdiDrawText(item.dateStr, fontChapTime, rowSubCol, dateX, ry, dateW, m.rowH, DT_RIGHT | DT_VCENTER | DT_SINGLELINE);
            }
            gr.GdiDrawText(item.sizeStr, fontChapTime, rowSubCol, sizeX, ry, sizeW, m.rowH, DT_RIGHT | DT_VCENTER | DT_SINGLELINE);
            const delCol = (restoreDeleteHoverIdx === idx)
                ? PL_SETTINGS.presetDeleteHoverCol
                : (isHov ? uiTheme.selText : (((140 << 24) | txtRgb) >>> 0));
            draw_modal_cross(gr, rowRight - delW / 2, ry + m.rowH / 2, 4, 1.4, delCol);
        }
    }
    if (m.hasSb) {
        const sb = m.sbRect;
        const trackCol = (uiTheme.sliderBg !== undefined) ? uiTheme.sliderBg : 0xFF373A40;
        gr.FillRoundRect(sb.x, sb.y, sb.w, sb.h, 3, 3, trackCol);
        const rawAccent = (uiTheme.accent || 0xFFFF8C00) >>> 0;
        const thumbAlpha = (restoreSbDrag || restoreSbHover) ? 0xFF : 0xDD;
        const thumbCol = ((thumbAlpha << 24) | (rawAccent & 0x00FFFFFF)) >>> 0;
        gr.FillRoundRect(sb.x + 1, sb.thumbY + 1, Math.max(2, sb.w - 2), Math.max(12, sb.thumbH - 2), 2, 2, thumbCol);
    }
}
/* ============================================================================
1.3. МОДАЛЬНОЕ ОКНО НАСТРОЙКИ ЦВЕТОВ (COLORS DIALOG)
============================================================================ */
let colorsModalOpen = false;
let colorsDraft = null;
let colorsAutoMap = null;
let colorsBackupSnapshot = null;
let colorsHoverSlotIdx = -1;
let colorsHoverPart = ""; // "swatch" | "hex" | "auto"
let colorsMagicHover = false;
let colorsApplyHover = false;
let colorsCancelHover = false;
let colorsCloseHover = false;

function apply_magic_to_colors_draft() {
    if (!colorsDraft)
        return;
    const isLight = Math.random() < 0.22;
    const baseHue = Math.floor(Math.random() * 360);
    const bgSat = isLight ? (0.08 + Math.random() * 0.22) : (0.06 + Math.random() * 0.30);
    const bgLight = isLight ? (0.87 + Math.random() * 0.08) : (0.06 + Math.random() * 0.09);
    const bgCol = hsl_to_argb_int(baseHue, bgSat, bgLight);
    const textCol = isLight ? 0xFF141518 : 0xFFF4F5F7;

    const shiftOptions = new Array(35, 95, 145, 180, 215, 265, 315);
    const hueShift = shiftOptions.at(Math.floor(Math.random() * shiftOptions.length));
    const accentHue = (baseHue + hueShift + Math.floor(Math.random() * 24) - 12 + 360) % 360;
    const accentSat = 0.68 + Math.random() * 0.28;
    const accentLight = isLight ? (0.42 + Math.random() * 0.14) : (0.48 + Math.random() * 0.16);
    const accentCol = hsl_to_argb_int(accentHue, accentSat, accentLight);

    colorsDraft.bg = bgCol;
    colorsDraft.text = textCol;
    colorsDraft.accent = accentCol;
    if (colorsAutoMap) {
        colorsAutoMap.selText = true;
        colorsAutoMap.sliderFill = true;
        colorsAutoMap.sliderBg = true;
        colorsAutoMap.btnBg = true;
        colorsAutoMap.btnIcon = true;
    }
    recompute_auto_colors_in_draft();
    broadcast_colors_preview_state(colorsDraft);
}
let colorsEditSlotIdx = -1;
let colorsEditText = "";
let colorsEditCursor = 0;
let colorsEditSelectedAll = false;
let colorsEditCaretVisible = true;
let colorsEditCaretTimer = null;

const COLOR_SLOT_DEFS = new Array(
    { key: "bg", labelKey: "col_slot_bg", canAuto: false },
    { key: "text", labelKey: "col_slot_text", canAuto: false },
    { key: "accent", labelKey: "col_slot_accent", canAuto: false },
    { key: "selText", labelKey: "col_slot_sel_text", canAuto: true },
    { key: "sliderFill", labelKey: "col_slot_slider_fill", canAuto: true },
    { key: "sliderBg", labelKey: "col_slot_slider_bg", canAuto: true },
    { key: "btnBg", labelKey: "col_slot_btn_bg", canAuto: true },
    { key: "btnIcon", labelKey: "col_slot_btn_icon", canAuto: true }
);

const colorsWandIconCache = {};

function clear_colors_wand_cache() {
    for (const k in colorsWandIconCache) {
        if (Object.prototype.hasOwnProperty.call(colorsWandIconCache, k)) {
            const bmp = colorsWandIconCache[k];
            if (bmp && typeof bmp.Dispose === "function") {
                try { bmp.Dispose(); } catch (e) { }
            }
            delete colorsWandIconCache[k];
        }
    }
}

function get_smooth_magic_wand_bmp(size, col) {
    const s = Math.max(10, Math.round(size));
    const c = col >>> 0;
    const key = s + "_" + c;
    if (!colorsWandIconCache[key]) {
        const scale = 4;
        const big = s * scale;
        const bmp = gdi.CreateImage(big, big);
        const g = bmp.GetGraphics();
        g.SetSmoothingMode(4);
        const shift = -2;

        // Толстый наклонный стержень палочки со скруглёнными концами
        const x1 = 2.6 * scale + shift;
        const y1 = (s - 2.6) * scale + shift;
        const x2 = (s - 6.0) * scale + shift;
        const y2 = 6.0 * scale + shift;
        const rCap = 1.15 * scale;
        const dx = x2 - x1;
        const dy = y2 - y1;
        const len = Math.max(1, Math.sqrt(dx * dx + dy * dy));
        const nx = (-dy / len) * rCap;
        const ny = (dx / len) * rCap;

        g.FillPolygon(c, 0, [
            x1 + nx, y1 + ny,
            x2 + nx, y2 + ny,
            x2 - nx, y2 - ny,
            x1 - nx, y1 - ny
        ]);
        g.FillEllipse(x1 - rCap, y1 - rCap, rCap * 2, rCap * 2, c);
        g.FillEllipse(x2 - rCap, y2 - rCap, rCap * 2, rCap * 2, c);

        // Четырёхлучевая звёздочка (ромб с вогнутыми гранями)
        const drawStar4 = function (cx, cy, rOut) {
            const rIn = rOut * 0.34;
            g.FillPolygon(c, 0, [
                cx, cy - rOut,
                cx + rIn, cy - rIn,
                cx + rOut, cy,
                cx + rIn, cy + rIn,
                cx, cy + rOut,
                cx - rIn, cy + rIn,
                cx - rOut, cy,
                cx - rIn, cy - rIn
            ]);
        };

        // От самой маленькой справа (ближе к основанию) -> средней слева -> самой большой сверху-вправо
        drawStar4((s - 5.7) * scale + shift, 11.0 * scale + shift, 1.85 * scale);
        drawStar4((s - 10.2) * scale + shift, 4.4 * scale + shift, 2.35 * scale);
        drawStar4((s - 3.3) * scale + shift, 2.5 * scale + shift, 3.05 * scale);

        bmp.ReleaseGraphics(g);
        colorsWandIconCache[key] = bmp;
    }
    return colorsWandIconCache[key];
}

function compute_auto_color_for_key(key, draftObj) {
    const bg = ((draftObj && draftObj.bg) || 0xFF18191C) >>> 0;
    const txt = ((draftObj && draftObj.text) || 0xFFF4F5F7) >>> 0;
    const acc = ((draftObj && draftObj.accent) || 0xFFFF8C00) >>> 0;
    if (key === "selText") {
        return get_contrast_text_for_bg(acc);
    }
    if (key === "sliderFill") {
        return acc;
    }
    if (key === "sliderBg") {
        return mix_rgb_colors(bg, txt, 0.22);
    }
    if (key === "btnBg") {
        const luma = (((bg >> 16) & 0xFF) * 0.299 + ((bg >> 8) & 0xFF) * 0.587 + (bg & 0xFF) * 0.114);
        return mix_rgb_colors(bg, luma > 138 ? 0xFF000000 : 0xFFFFFFFF, luma > 138 ? 0.08 : 0.09);
    }
    if (key === "btnIcon") {
        return mix_rgb_colors(txt, bg, 0.12);
    }
    return 0xFF888888;
}

function recompute_auto_colors_in_draft() {
    if (!colorsDraft || !colorsAutoMap)
        return;
    for (let i = 0; i < COLOR_SLOT_DEFS.length; i++) {
        const def = COLOR_SLOT_DEFS.at(i);
        if (def.canAuto && colorsAutoMap[def.key]) {
            if (def.key === "btnBg" || def.key === "btnIcon") {
                colorsDraft[def.key] = 0;
            } else {
                colorsDraft[def.key] = compute_auto_color_for_key(def.key, colorsDraft);
            }
        }
    }
}

function get_draft_effective_color(key) {
    if (!colorsDraft)
        return 0xFF888888;
    if (colorsAutoMap && colorsAutoMap[key]) {
        return compute_auto_color_for_key(key, colorsDraft);
    }
    const v = (Number(colorsDraft[key]) || 0) >>> 0;
    if ((key === "btnBg" || key === "btnIcon") && v === 0) {
        return compute_auto_color_for_key(key, colorsDraft);
    }
    return v;
}

function format_argb_hex_str(colVal) {
    const c = (Number(colVal) || 0) >>> 0;
    const a = (c >>> 24) & 0xFF;
    const rgbHex = (c & 0x00FFFFFF).toString(16).toUpperCase().padStart(6, "0");
    if (a === 0xFF)
        return "#" + rgbHex;
    const aHex = a.toString(16).toUpperCase().padStart(2, "0");
    return "#" + aHex + rgbHex;
}

function parse_argb_hex_str(rawStr, fallbackCol) {
    let s = String(rawStr || "").trim().replace(/^0x/i, "").replace(/^#/, "");
    if (!s)
        return fallbackCol;
    if (/^[0-9a-fA-F]{6}$/.test(s)) {
        return ((0xFF << 24) | parseInt(s, 16)) >>> 0;
    }
    if (/^[0-9a-fA-F]{8}$/.test(s)) {
        return parseInt(s, 16) >>> 0;
    }
    return fallbackCol;
}

function stop_colors_edit_caret() {
    if (colorsEditCaretTimer) {
        window.ClearInterval(colorsEditCaretTimer);
        colorsEditCaretTimer = null;
    }
}

function start_colors_edit_caret() {
    stop_colors_edit_caret();
    colorsEditCaretVisible = true;
    colorsEditCaretTimer = window.SetInterval(function () {
        if (!colorsModalOpen || colorsEditSlotIdx < 0) {
            stop_colors_edit_caret();
            return;
        }
        colorsEditCaretVisible = !colorsEditCaretVisible;
        window.Repaint();
    }, 520);
}

function commit_colors_inline_edit(applyValue) {
    if (colorsEditSlotIdx < 0 || colorsEditSlotIdx >= COLOR_SLOT_DEFS.length) {
        colorsEditSlotIdx = -1;
        stop_colors_edit_caret();
        return;
    }
    if (applyValue && colorsDraft) {
        const def = COLOR_SLOT_DEFS.at(colorsEditSlotIdx);
        const curEff = get_draft_effective_color(def.key);
        const parsed = parse_argb_hex_str(colorsEditText, curEff);
        colorsDraft[def.key] = parsed;
        if (def.canAuto && colorsAutoMap) {
            colorsAutoMap[def.key] = false;
        }
        recompute_auto_colors_in_draft();
        broadcast_colors_preview_state(colorsDraft);
    }
    colorsEditSlotIdx = -1;
    colorsEditText = "";
    colorsEditCursor = 0;
    colorsEditSelectedAll = false;
    stop_colors_edit_caret();
}

function broadcast_colors_preview_state(targetObj) {
    if (!targetObj)
        return;
    uiTheme.bg = targetObj.bg;
    uiTheme.text = targetObj.text;
    uiTheme.accent = targetObj.accent;
    uiTheme.sliderFill = targetObj.sliderFill;
    uiTheme.sliderBg = targetObj.sliderBg;
    uiTheme.selText = targetObj.selText;
    uiTheme.btnBg = targetObj.btnBg || 0;
    uiTheme.btnIcon = targetObj.btnIcon || 0;
    reset_matte_cache();
    clear_smooth_pill_cache();
    clear_pl_row_bmp_cache();
    window.NotifyOthers("ui_theme_changed", JSON.stringify({
        bg: uiTheme.bg,
        text: uiTheme.text,
        accent: uiTheme.accent,
        sliderFill: uiTheme.sliderFill,
        sliderBg: uiTheme.sliderBg,
        selText: uiTheme.selText,
        btnBg: uiTheme.btnBg,
        btnIcon: uiTheme.btnIcon,
        _isColorPreview: true
    }));
    window.Repaint();
}

function open_colors_modal() {
    inputModalOpen = false;
    stop_input_caret_timer();
    confirmModalOpen = false;
    restoreModalOpen = false;
    presetModalOpen = false;
    chapModalOpen = false;
    fontModalOpen = false;
    effectModalOpen = false;
    eqPresetModalOpen = false;
    if (typeof close_track_info_modal === "function") {
        close_track_info_modal(true);
    }
    if (typeof update_effect_preview_timer === "function") {
        update_effect_preview_timer();
    }
    clear_preview_effect_cache();

    const snap = {
        bg: (uiTheme.bg || DEFAULT_THEME.bg) >>> 0,
        text: (uiTheme.text || DEFAULT_THEME.text) >>> 0,
        accent: (uiTheme.accent || DEFAULT_THEME.accent) >>> 0,
        selText: (uiTheme.selText || DEFAULT_THEME.selText) >>> 0,
        sliderFill: (uiTheme.sliderFill || uiTheme.accent || DEFAULT_THEME.sliderFill) >>> 0,
        sliderBg: (uiTheme.sliderBg || DEFAULT_THEME.sliderBg) >>> 0,
        btnBg: (uiTheme.btnBg || 0) >>> 0,
        btnIcon: (uiTheme.btnIcon || 0) >>> 0
    };
    colorsBackupSnapshot = Object.assign({}, snap);
    colorsDraft = Object.assign({}, snap);
    colorsAutoMap = {
        selText: (snap.selText >>> 0) === (compute_auto_color_for_key("selText", snap) >>> 0),
        sliderFill: (snap.sliderFill >>> 0) === (compute_auto_color_for_key("sliderFill", snap) >>> 0),
        sliderBg: (snap.sliderBg >>> 0) === (compute_auto_color_for_key("sliderBg", snap) >>> 0),
        btnBg: (snap.btnBg >>> 0) === 0,
        btnIcon: (snap.btnIcon >>> 0) === 0
    };
    colorsHoverSlotIdx = -1;
    colorsHoverPart = "";
    colorsMagicHover = false;
    colorsApplyHover = false;
    colorsCancelHover = false;
    colorsCloseHover = false;
    commit_colors_inline_edit(false);
    colorsModalOpen = true;
    window.NotifyOthers("colors_modal_state", "1");
    window.NotifyOthers("modal_opened", "");
    window.Repaint();
}

function close_colors_modal(applyChanges) {
    commit_colors_inline_edit(applyChanges);
    colorsModalOpen = false;
    window.NotifyOthers("colors_modal_state", "0");
    if (applyChanges && colorsDraft) {
        recompute_auto_colors_in_draft();
        uiTheme.bg = colorsDraft.bg;
        uiTheme.text = colorsDraft.text;
        uiTheme.accent = colorsDraft.accent;
        uiTheme.selText = colorsDraft.selText;
        uiTheme.sliderFill = colorsDraft.sliderFill;
        uiTheme.sliderBg = colorsDraft.sliderBg;
        uiTheme.btnBg = (colorsAutoMap && colorsAutoMap.btnBg) ? 0 : (colorsDraft.btnBg || 0);
        uiTheme.btnIcon = (colorsAutoMap && colorsAutoMap.btnIcon) ? 0 : (colorsDraft.btnIcon || 0);
        uiTheme.adaptiveCover = false;
        colorsDraft = null;
        colorsAutoMap = null;
        colorsBackupSnapshot = null;
        clear_modal_base_bmp();
        window.NotifyOthers("modal_closed", "");
        save_and_broadcast_theme();
    } else {
        if (colorsBackupSnapshot) {
            broadcast_colors_preview_state(colorsBackupSnapshot);
        }
        colorsDraft = null;
        colorsAutoMap = null;
        colorsBackupSnapshot = null;
        clear_modal_base_bmp();
        window.NotifyOthers("modal_closed", "");
        window.Repaint();
    }
}
function get_colors_modal_layout(w, h) {
    const headerH = 34;
    const footerH = 38;
    const padX = 16;
    const padY = 10;
    const centerGap = 32; // Ощутимый промежуток между левой и правой половинами
    const rowH = 40;
    const rowsPerCol = 4;
    const mw = Math.min(620, Math.max(460, w - 28));
    const gridH = rowsPerCol * rowH;
    const mh = headerH + padY + gridH + padY + footerH;
    const mx = Math.floor((w - mw) / 2);
    const my = Math.max(12, Math.floor((h - mh) / 2));
    const halfW = Math.floor((mw - padX * 2 - centerGap) / 2);
    const gridY = my + headerH + padY;
    // 4-колоночная сетка: [1: Название] [2: Квадратик + HEX + Палочка] |промежуток| [3: Название] [4: Квадратик + HEX + Палочка]
    const sideInset = 4;
    const swSize = 24;
    const hexW = 74;
    const wandW = 24;
    const ctrlColW = swSize + 6 + hexW + 5 + wandW;
    const labelColW = Math.max(64, halfW - ctrlColW - sideInset * 2 - 4);

    const slots = new Array();
    for (let i = 0; i < COLOR_SLOT_DEFS.length; i++) {
        const sideIdx = Math.floor(i / rowsPerCol); // 0 = левая пара колонок, 1 = правая пара колонок
        const rowIdx = i % rowsPerCol;
        const baseX = mx + padX + sideIdx * (halfW + centerGap);
        const sy = gridY + rowIdx * rowH;
        const itemH = rowH - 4;
        const ctrlX = baseX + halfW - sideInset - ctrlColW;
        const swX = ctrlX;
        const hexX = swX + swSize + 6;
        const wandX = hexX + hexW + 5;
        slots.push({
            idx: i,
            x: baseX,
            y: sy,
            w: halfW,
            h: itemH,
            labelRect: { x: baseX + 4, y: sy, w: labelColW, h: itemH },
            swatchRect: { x: swX, y: sy + Math.floor((itemH - swSize) / 2), w: swSize, h: swSize },
            hexRect: { x: hexX, y: sy + 6, w: hexW, h: itemH - 12 },
            autoRect: COLOR_SLOT_DEFS.at(i).canAuto ? { x: wandX, y: sy + 6, w: wandW, h: itemH - 12 } : null
        });
    }
    const btnGap = 10;
    const totalBtnW = mw - padX * 2;
    const magW = Math.max(84, Math.floor((totalBtnW - btnGap * 2) * 0.28));
    const remBtnW = totalBtnW - magW - btnGap * 2;
    const okW = Math.floor(remBtnW / 2);
    const canW = remBtnW - okW;
    const btnY = my + mh - footerH + 4;
    const btnH = footerH - 10;

    return {
        x: mx,
        y: my,
        w: mw,
        h: mh,
        headerH: headerH,
        gridY: gridY,
        gridH: gridH,
        centerDividerX: mx + padX + halfW + Math.floor(centerGap / 2),
        slots: slots,
        closeRect: { x: mx + mw - 32, y: my + 6, w: 24, h: 22 },
        okRect: { x: mx + padX, y: btnY, w: okW, h: btnH },
        magicRect: { x: mx + padX + okW + btnGap, y: btnY, w: magW, h: btnH },
        cancelRect: { x: mx + padX + okW + btnGap + magW + btnGap, y: btnY, w: canW, h: btnH }
    };
}
function draw_colors_modal(gr, w, h) {
    const m = get_colors_modal_layout(w, h);
    const txtRgb = uiTheme.text & 0x00FFFFFF;
    const subtleFill = ((28 << 24) | txtRgb) >>> 0;
    const subtleBorder = ((85 << 24) | txtRgb) >>> 0;
    const dividerCol = ((42 << 24) | txtRgb) >>> 0;
    const bKey = "colors_shell_" + m.w + "x" + m.h + "_" + get_modal_theme_sig();
    const bmpW = m.w + 8;
    const bmpH = m.h + 8;
    if (!modalBaseBmp || modalBaseKey !== bKey) {
        clear_modal_base_bmp();
        modalBaseKey = bKey;
        const bmp = gdi.CreateImage(bmpW, bmpH);
        const bg = bmp.GetGraphics();
        const ox = m.x - 4;
        const oy = m.y - 2;
        const bgAlpha = Math.max(0, Math.min(255, PL_SETTINGS.presetBgAlpha));
        const modalBg = ((bgAlpha << 24) | (uiTheme.bg & 0x00FFFFFF)) >>> 0;
        draw_modal_shadow(bg, m.x - ox, m.y - oy, m.w, m.h, 6);
        draw_smooth_pill(bg, m.x - ox, m.y - oy, m.w, m.h, 6, modalBg, uiTheme.accent, PL_SETTINGS.presetBorderWidth);
        bg.GdiDrawText(L("modal_colors_title"), fontPresetTitle, uiTheme.text, m.x - ox + 14, m.y - oy + 2, m.w - 50, m.headerH - 2, DT_LEFT | DT_VCENTER | DT_SINGLELINE);
        bg.FillSolidRect(m.x - ox + 12, m.y - oy + m.headerH, m.w - 24, 1, dividerCol);
        bg.FillSolidRect(m.centerDividerX - ox, m.gridY - oy + 4, 1, m.gridH - 12, dividerCol);
        bmp.ReleaseGraphics(bg);
        modalBaseBmp = bmp;
    }
    gr.SetInterpolationMode(0);
    gr.DrawImage(modalBaseBmp, m.x - 4, m.y - 2, bmpW, bmpH, 0, 0, bmpW, bmpH);
    if (colorsCloseHover) {
        draw_smooth_pill(gr, m.closeRect.x, m.closeRect.y, m.closeRect.w, m.closeRect.h, 4, subtleFill);
    }
    draw_modal_cross(gr, m.closeRect.x + m.closeRect.w / 2, m.closeRect.y + m.closeRect.h / 2, 4.5, 1.5, uiTheme.text);
    gr.SetSmoothingMode(4);
    for (let i = 0; i < m.slots.length; i++) {
        const slObj = m.slots.at(i);
        const def = COLOR_SLOT_DEFS.at(i);
        const isRowHov = (colorsHoverSlotIdx === i);
        if (isRowHov) {
            gr.FillRoundRect(slObj.x, slObj.y, slObj.w, slObj.h, 5, 5, ((16 << 24) | txtRgb) >>> 0);
        }
        // Колонка 1 / 3: Название параметра
        gr.GdiDrawText(L(def.labelKey), fontPreset, uiTheme.text, slObj.labelRect.x, slObj.labelRect.y, slObj.labelRect.w, slObj.labelRect.h, DT_LEFT | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
        // Колонка 2 / 4: Квадратик цвета + HEX-поле + Волшебная палочка
        const effCol = get_draft_effective_color(def.key);
        const sw = slObj.swatchRect;
        const swHov = (isRowHov && colorsHoverPart === "swatch");
        const swBorder = swHov ? uiTheme.accent : subtleBorder;
        const swBw = swHov ? 1.5 : 1.0;
        draw_smooth_pill(gr, sw.x, sw.y, sw.w, sw.h, 4, effCol, swBorder, swBw);
        const hr = slObj.hexRect;
        const isEditingThis = (colorsEditSlotIdx === i);
        const hexHov = isEditingThis || (isRowHov && colorsHoverPart === "hex");
        gr.FillRoundRect(hr.x, hr.y, hr.w, hr.h, 4, 4, hexHov ? uiTheme.accent : subtleFill);
        if (isEditingThis) {
            const txtCol = uiTheme.selText;
            const fullW = Math.ceil(gr.CalcTextWidth(colorsEditText, fontChapTime));
            const startX = hr.x + Math.max(4, Math.floor((hr.w - fullW) / 2));
            if (colorsEditSelectedAll && colorsEditText.length > 0) {
                const selBg = ((65 << 24) | (txtCol & 0x00FFFFFF)) >>> 0;
                gr.FillSolidRect(startX - 1, hr.y + 4, Math.min(hr.w - 6, fullW + 2), hr.h - 8, selBg);
            }
            gr.GdiDrawText(colorsEditText, fontChapTime, txtCol, hr.x + 2, hr.y, hr.w - 4, hr.h, DT_CENTER | DT_VCENTER | DT_SINGLELINE);
            if (!colorsEditSelectedAll && colorsEditCaretVisible) {
                const beforeW = Math.ceil(gr.CalcTextWidth(colorsEditText.slice(0, colorsEditCursor), fontChapTime));
                const cx = Math.max(hr.x + 3, Math.min(hr.x + hr.w - 4, startX + beforeW));
                gr.FillSolidRect(cx, hr.y + 5, 1.5, hr.h - 10, txtCol);
            }
        } else {
            const hexTxt = format_argb_hex_str(effCol);
            gr.GdiDrawText(hexTxt, fontChapTime, hexHov ? uiTheme.selText : uiTheme.text, hr.x + 2, hr.y, hr.w - 4, hr.h, DT_CENTER | DT_VCENTER | DT_SINGLELINE);
        }
        if (slObj.autoRect) {
            const ar = slObj.autoRect;
            const autoHov = (isRowHov && colorsHoverPart === "auto");
            const isAutoNow = Boolean(colorsAutoMap && colorsAutoMap[def.key]);
            const effBtnBg = get_draft_effective_color("btnBg");
            const effBtnIcon = get_draft_effective_color("btnIcon");
            const aBg = autoHov
                ? mix_rgb_colors(effBtnBg, uiTheme.accent, 0.85)
                : (isAutoNow ? mix_rgb_colors(effBtnBg, uiTheme.accent, 0.26) : effBtnBg);
            const aBorder = (autoHov || isAutoNow) ? uiTheme.accent : subtleBorder;
            const wandCol = autoHov
                ? (uiTheme.selText || get_contrast_text_for_bg(aBg))
                : effBtnIcon;
            const aBw = (autoHov || isAutoNow) ? 1.5 : 1.0;
            draw_smooth_pill(gr, ar.x, ar.y, ar.w, ar.h, 4, aBg, aBorder, aBw);
            const wandBox = 18;
            const wandBmp = get_smooth_magic_wand_bmp(wandBox, wandCol);
            if (wandBmp) {
                gr.SetInterpolationMode(7);
                gr.DrawImage(wandBmp, Math.round(ar.x + (ar.w - wandBox) / 2), Math.round(ar.y + (ar.h - wandBox) / 2), wandBox, wandBox, 0, 0, wandBmp.Width, wandBmp.Height);
            }
        }
    }
    const magBg = colorsMagicHover
        ? uiTheme.accent
        : (((215 << 24) | (uiTheme.accent & 0x00FFFFFF)) >>> 0);
    const magTxt = uiTheme.selText;
    draw_smooth_pill(gr, m.magicRect.x, m.magicRect.y, m.magicRect.w, m.magicRect.h, 5, magBg, uiTheme.accent, 1.0);
    gr.GdiDrawText(L("modal_presets_magic"), fontPresetBold, magTxt, m.magicRect.x + 4, m.magicRect.y, m.magicRect.w - 8, m.magicRect.h, DT_CENTER | DT_VCENTER | DT_SINGLELINE);

    const okBg = colorsApplyHover ? uiTheme.accent : subtleFill;
    const okTxt = colorsApplyHover ? uiTheme.selText : uiTheme.text;
    draw_smooth_pill(gr, m.okRect.x, m.okRect.y, m.okRect.w, m.okRect.h, 5, okBg);
    gr.GdiDrawText("OK", fontPresetBold, okTxt, m.okRect.x + 4, m.okRect.y, m.okRect.w - 8, m.okRect.h, DT_CENTER | DT_VCENTER | DT_SINGLELINE);

    const canBg = colorsCancelHover ? uiTheme.accent : subtleFill;
    const canTxt = colorsCancelHover ? uiTheme.selText : uiTheme.text;
    draw_smooth_pill(gr, m.cancelRect.x, m.cancelRect.y, m.cancelRect.w, m.cancelRect.h, 5, canBg);
    gr.GdiDrawText(L("btn_cancel"), fontPresetBold, canTxt, m.cancelRect.x + 4, m.cancelRect.y, m.cancelRect.w - 8, m.cancelRect.h, DT_CENTER | DT_VCENTER | DT_SINGLELINE);
}

/* ============================================================================
1.5. УНИВЕРСАЛЬНОЕ МОДАЛЬНОЕ ОКНО ВВОДА ТЕКСТА (INPUT DIALOG)
============================================================================ */
let inputModalOpen = false;
let inputDialogId = "";
let inputDialogTitle = "";
let inputDialogPrompt = "";
let inputDialogText = "";
let inputDialogCursor = 0;
let inputSelStart = 0;
let inputSelEnd = 0;
let inputMouseSelecting = false;
let inputScrollX = 0;
let inputDialogMeta = null;
let inputOkHover = false;
let inputCancelHover = false;
let inputCloseHover = false;
let inputLocalCallback = null;
let inputCancelCallback = null;
let inputCaretTimer = null;
let inputCaretVisible = true;

function get_input_font() {
    return (typeof font !== "undefined" && font) ? font : fontPreset;
}

function get_input_sel_range() {
    return {
        a: Math.min(inputSelStart, inputSelEnd),
        b: Math.max(inputSelStart, inputSelEnd)
    };
}

function has_input_selection() {
    return inputSelStart !== inputSelEnd;
}

function replace_input_selection(str) {
    const r = get_input_sel_range();
    inputDialogText = inputDialogText.slice(0, r.a) + str + inputDialogText.slice(r.b);
    inputDialogCursor = r.a + str.length;
    inputSelStart = inputDialogCursor;
    inputSelEnd = inputDialogCursor;
}

function is_word_sep_char(ch) {
    return !ch || " \t.,;:!?/\\|-_()[]{}<>\"'".indexOf(ch) >= 0;
}

function find_prev_word_pos(pos) {
    const t = inputDialogText;
    let i = Math.max(0, Math.min(t.length, pos));
    while (i > 0 && is_word_sep_char(t.charAt(i - 1))) {
        i--;
    }
    while (i > 0 && !is_word_sep_char(t.charAt(i - 1))) {
        i--;
    }
    return i;
}

function find_next_word_pos(pos) {
    const t = inputDialogText;
    const len = t.length;
    let i = Math.max(0, Math.min(len, pos));
    while (i < len && !is_word_sep_char(t.charAt(i))) {
        i++;
    }
    while (i < len && is_word_sep_char(t.charAt(i))) {
        i++;
    }
    return i;
}

function get_char_index_at_rel_x(relX) {
    const text = inputDialogText;
    if (!text || relX <= 0)
        return 0;
    const f = get_input_font();
    const tmpBmp = gdi.CreateImage(1, 1);
    const g = tmpBmp.GetGraphics();
    const totalW = g.CalcTextWidth(text, f);
    if (relX >= totalW) {
        tmpBmp.ReleaseGraphics(g);
        tmpBmp.Dispose();
        return text.length;
    }
    let lo = 0;
    let hi = text.length;
    while (lo < hi) {
        const mid = (lo + hi) >> 1;
        const wMid = g.CalcTextWidth(text.slice(0, mid), f);
        if (wMid < relX) {
            lo = mid + 1;
        } else {
            hi = mid;
        }
    }
    if (lo > 0) {
        const wPrev = g.CalcTextWidth(text.slice(0, lo - 1), f);
        const wCur = g.CalcTextWidth(text.slice(0, lo), f);
        if (Math.abs(relX - wPrev) <= Math.abs(wCur - relX)) {
            lo = lo - 1;
        }
    }
    tmpBmp.ReleaseGraphics(g);
    tmpBmp.Dispose();
    return lo;
}

function is_any_modal_open() {
    return Boolean(presetModalOpen || chapModalOpen || fontModalOpen || effectModalOpen || confirmModalOpen || inputModalOpen || eqPresetModalOpen || trackInfoModalOpen || restoreModalOpen || colorsModalOpen);
}

function stop_input_caret_timer() {
    if (inputCaretTimer) {
        window.ClearInterval(inputCaretTimer);
        inputCaretTimer = null;
    }
}

function start_input_caret_timer() {
    stop_input_caret_timer();
    inputCaretVisible = true;
    inputCaretTimer = window.SetInterval(function () {
        if (!inputModalOpen) {
            stop_input_caret_timer();
            return;
        }
        inputCaretVisible = !inputCaretVisible;
        window.Repaint();
    }, 520);
}

function open_input_dialog(opts, localCallback, cancelCallback) {
    confirmModalOpen = false;
    restoreModalOpen = false;
    colorsModalOpen = false;
    presetModalOpen = false;
    chapModalOpen = false;
    fontModalOpen = false;
    effectModalOpen = false;
    eqPresetModalOpen = false;
    if (typeof close_track_info_modal === "function") {
        close_track_info_modal(true);
    }
    if (typeof update_effect_preview_timer === "function") {
        update_effect_preview_timer();
    }
    clear_preview_effect_cache();

    inputDialogId = String((opts && opts.id) || "");
    inputDialogTitle = String((opts && opts.title) || "");
    inputDialogPrompt = String((opts && opts.prompt) || "");
    inputDialogText = String((opts && opts.value) || "");
    inputDialogMeta = (opts && opts.meta !== undefined) ? opts.meta : null;
    inputDialogCursor = inputDialogText.length;
    inputSelStart = 0;
    inputSelEnd = inputDialogText.length;
    inputMouseSelecting = false;
    inputScrollX = 0;
    inputOkHover = false;

    inputCancelHover = false;
    inputCloseHover = false;
    inputLocalCallback = (typeof localCallback === "function") ? localCallback : null;
    inputCancelCallback = (typeof cancelCallback === "function") ? cancelCallback : null;
    inputModalOpen = true;
    start_input_caret_timer();
    window.NotifyOthers("modal_opened", "");
    window.Repaint();
}

function close_input_dialog(accepted) {
    const id = inputDialogId;
    const val = inputDialogText;
    const meta = inputDialogMeta;
    const cb = inputLocalCallback;
    const cancelCb = inputCancelCallback;
    inputModalOpen = false;
    inputMouseSelecting = false;
    inputDialogId = "";
    inputDialogMeta = null;
    inputLocalCallback = null;
    inputCancelCallback = null;
    stop_input_caret_timer();

    window.NotifyOthers("modal_closed", "");
    window.Repaint();
    if (accepted) {
        if (cb) {
            cb(val, meta);
        } else if (id) {
            window.NotifyOthers("input_dialog_result", JSON.stringify({
                id: id,
                value: val,
                meta: meta
            }));
        }
    } else if (cancelCb) {
        cancelCb();
    }
}

function get_input_modal_layout(w, h) {
    const uiSz = (typeof uiTheme !== "undefined" && uiTheme && uiTheme.fontSize) ? uiTheme.fontSize : 13;
    const headerH = 34;
    const footerH = 38;
    const padX = 16;
    const padY = 10;
    const promptH = inputDialogPrompt ? Math.max(20, uiSz + 8) : 0;
    const boxH = Math.max(30, uiSz + 17);
    const mw = Math.min(460, Math.max(290, w - 32));
    const bodyH = promptH + (promptH > 0 ? 6 : 0) + boxH;
    const mh = headerH + padY + bodyH + padY + footerH;
    const mx = Math.floor((w - mw) / 2);
    const my = Math.max(12, Math.floor((h - mh) / 2));

    const promptY = my + headerH + padY;
    const boxY = promptY + (promptH > 0 ? (promptH + 6) : 0);

    const btnGap = 10;
    const btnW = Math.floor((mw - padX * 2 - btnGap) / 2);
    const btnH = footerH - 10;
    const btnY = my + mh - footerH + 4;

    return {
        x: mx,
        y: my,
        w: mw,
        h: mh,
        headerH: headerH,
        promptRect: {
            x: mx + padX,
            y: promptY,
            w: mw - padX * 2,
            h: promptH
        },
        boxRect: {
            x: mx + padX,
            y: boxY,
            w: mw - padX * 2,
            h: boxH
        },
        closeRect: {
            x: mx + mw - 32,
            y: my + 6,
            w: 24,
            h: 22
        },
        okRect: {
            x: mx + padX,
            y: btnY,
            w: btnW,
            h: btnH
        },
        cancelRect: {
            x: mx + padX + btnW + btnGap,
            y: btnY,
            w: btnW,
            h: btnH
        }
    };
}

function draw_input_modal(gr, w, h) {
    const m = get_input_modal_layout(w, h);
    const bgAlpha = Math.max(0, Math.min(255, PL_SETTINGS.presetBgAlpha));
    const modalBg = ((bgAlpha << 24) | (uiTheme.bg & 0x00FFFFFF)) >>> 0;
    const txtRgb = uiTheme.text & 0x00FFFFFF;
    const subtleFill = ((28 << 24) | txtRgb) >>> 0;
    const dividerCol = ((45 << 24) | txtRgb) >>> 0;

    draw_smooth_pill(gr, m.x - 4, m.y - 2, m.w + 8, m.h + 8, 8, 0x55000000);
    draw_smooth_pill(gr, m.x, m.y, m.w, m.h, 6, modalBg, uiTheme.accent, PL_SETTINGS.presetBorderWidth);

    gr.GdiDrawText(inputDialogTitle, fontPresetTitle, uiTheme.text, m.x + 14, m.y + 2, m.w - 50, m.headerH - 2, DT_LEFT | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
    gr.FillSolidRect(m.x + 12, m.y + m.headerH, m.w - 24, 1, dividerCol);

    if (inputCloseHover) {
        draw_smooth_pill(gr, m.closeRect.x, m.closeRect.y, m.closeRect.w, m.closeRect.h, 4, subtleFill);
    }
    draw_modal_cross(gr, m.closeRect.x + m.closeRect.w / 2, m.closeRect.y + m.closeRect.h / 2, 4.5, 1.5, uiTheme.text);

    const inpFont = get_input_font();
    if (m.promptRect.h > 0) {
        gr.GdiDrawText(inputDialogPrompt, inpFont, uiTheme.text, m.promptRect.x, m.promptRect.y, m.promptRect.w, m.promptRect.h, DT_LEFT | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
    }

    const bx = m.boxRect.x;
    const by = m.boxRect.y;
    const bw = m.boxRect.w;
    const bh = m.boxRect.h;
    draw_smooth_pill(gr, bx, by, bw, bh, 5, uiTheme.accent);

    const innerPad = 8;
    const innerX = bx + innerPad;
    const innerW = Math.max(20, bw - innerPad * 2);
    const fullW = Math.ceil(gr.CalcTextWidth(inputDialogText, inpFont));
    const cursorPx = Math.ceil(gr.CalcTextWidth(inputDialogText.slice(0, inputDialogCursor), inpFont));

    if (fullW <= innerW) {
        inputScrollX = 0;
    } else {
        if (cursorPx - inputScrollX > innerW - 4) {
            inputScrollX = Math.min(fullW - innerW + 6, cursorPx - innerW + 10);
        } else if (cursorPx - inputScrollX < 0) {
            inputScrollX = Math.max(0, cursorPx - 6);
        }
        inputScrollX = Math.max(0, Math.min(fullW - innerW + 6, inputScrollX));
    }
    const textBmp = gdi.CreateImage(innerW, bh);
    const tg = textBmp.GetGraphics();
    if (has_input_selection()) {
        const r = get_input_sel_range();
        const x1 = Math.floor(tg.CalcTextWidth(inputDialogText.slice(0, r.a), inpFont)) - inputScrollX;
        const x2 = Math.ceil(tg.CalcTextWidth(inputDialogText.slice(0, r.b), inpFont)) - inputScrollX;
        const sx1 = Math.max(0, x1);
        const sx2 = Math.min(innerW, x2);
        if (sx2 > sx1) {
            const selHighlight = ((65 << 24) | (uiTheme.selText & 0x00FFFFFF)) >>> 0;
            tg.FillSolidRect(sx1, 5, sx2 - sx1, bh - 10, selHighlight);
        }
    }
    tg.GdiDrawText(inputDialogText, inpFont, uiTheme.selText, -inputScrollX, 0, Math.max(innerW, fullW + 16), bh, DT_LEFT | DT_VCENTER | DT_SINGLELINE);
    if (!has_input_selection() && inputCaretVisible) {
        const cx = Math.max(0, Math.min(innerW - 2, cursorPx - inputScrollX));
        tg.FillSolidRect(cx, 6, 2, bh - 12, uiTheme.selText);
    }
    textBmp.ReleaseGraphics(tg);
    gr.DrawImage(textBmp, innerX, by, innerW, bh, 0, 0, innerW, bh);
    textBmp.Dispose();
    const okBg = inputOkHover ? uiTheme.accent : subtleFill;
    const okTxt = inputOkHover ? uiTheme.selText : uiTheme.text;
    draw_smooth_pill(gr, m.okRect.x, m.okRect.y, m.okRect.w, m.okRect.h, 5, okBg);
    gr.GdiDrawText("OK", fontPresetBold, okTxt, m.okRect.x + 4, m.okRect.y, m.okRect.w - 8, m.okRect.h, DT_CENTER | DT_VCENTER | DT_SINGLELINE);
    const canBg = inputCancelHover ? uiTheme.accent : subtleFill;
    const canTxt = inputCancelHover ? uiTheme.selText : uiTheme.text;
    draw_smooth_pill(gr, m.cancelRect.x, m.cancelRect.y, m.cancelRect.w, m.cancelRect.h, 5, canBg);
    gr.GdiDrawText(L("btn_cancel"), fontPresetBold, canTxt, m.cancelRect.x + 4, m.cancelRect.y, m.cancelRect.w - 8, m.cancelRect.h, DT_CENTER | DT_VCENTER | DT_SINGLELINE);
}
function handle_modal_char(code) {
    if (colorsModalOpen && colorsEditSlotIdx >= 0) {
        if (code < 32)
            return true;
        const ch = String.fromCharCode(code);
        if (!/[#0-9a-fA-F]/.test(ch))
            return true;
        if (colorsEditSelectedAll) {
            colorsEditText = ch.toUpperCase();
            colorsEditCursor = 1;
            colorsEditSelectedAll = false;
        } else if (colorsEditText.length < 9) {
            colorsEditText = colorsEditText.slice(0, colorsEditCursor) + ch.toUpperCase() + colorsEditText.slice(colorsEditCursor);
            colorsEditCursor++;
        }
        const def = COLOR_SLOT_DEFS.at(colorsEditSlotIdx);
        if (def && colorsDraft) {
            colorsDraft[def.key] = parse_argb_hex_str(colorsEditText, get_draft_effective_color(def.key));
            if (def.canAuto && colorsAutoMap) {
                colorsAutoMap[def.key] = false;
            }
            recompute_auto_colors_in_draft();
            broadcast_colors_preview_state(colorsDraft);
        }
        colorsEditCaretVisible = true;
        window.Repaint();
        return true;
    }
    if (!inputModalOpen)
        return false;
    if (code < 32)
        return true;
    const ch = String.fromCharCode(code);
    replace_input_selection(ch);
    inputCaretVisible = true;
    window.Repaint();
    return true;
}

function open_confirm_dialog(opts, localCallback, cancelCallback) {
    inputModalOpen = false;
    stop_input_caret_timer();
    restoreModalOpen = false;
    presetModalOpen = false;
    chapModalOpen = false;
    fontModalOpen = false;
    effectModalOpen = false;
    eqPresetModalOpen = false;
    if (typeof close_track_info_modal === "function") {
        close_track_info_modal(true);
    }
    if (typeof update_effect_preview_timer === "function") {
        update_effect_preview_timer();
    }
    clear_preview_effect_cache();
    confirmDialogId = String((opts && opts.id) || "");
    confirmDialogTitle = String((opts && opts.title) || "");
    confirmDialogMessage = String((opts && opts.message) || "");
    confirmYesLabel = String((opts && opts.yesText) || L("btn_yes"));
    confirmNoLabel = String((opts && opts.noText) || L("btn_cancel"));
    confirmSelectedBtn = (opts && opts.defaultYes) ? 0 : 1;
    confirmYesHover = false;
    confirmNoHover = false;
    confirmCloseHover = false;
    confirmUpdateLinks = (opts && Array.isArray(opts.updateLinks)) ? opts.updateLinks : new Array();
    confirmHoverLinkIdx = -1;
    confirmLocalCallback = (typeof localCallback === "function") ? localCallback : null;
    confirmCancelCallback = (typeof cancelCallback === "function") ? cancelCallback : null;
    confirmModalOpen = true;
    window.NotifyOthers("modal_opened", "");
    window.Repaint();
}
function close_confirm_dialog(accepted) {
    stop_confirm_spinner();
    const id = confirmDialogId;
    const cb = confirmLocalCallback;
    const cancelCb = confirmCancelCallback;
    confirmModalOpen = false;
    confirmDialogId = "";
    confirmUpdateLinks = new Array();
    confirmHoverLinkIdx = -1;
    confirmLocalCallback = null;
    confirmCancelCallback = null;

    window.NotifyOthers("modal_closed", "");
    window.Repaint();
    if (accepted) {
        if (cb) {
            cb();
        } else if (id) {
            window.NotifyOthers("confirm_dialog_result", id);
        }
    } else if (cancelCb) {
        cancelCb();
    }
}

function get_confirm_modal_layout(w, h) {
    const headerH = 34;
    const footerH = 38;
    const padX = 16;
    const padY = 12;
    const hasLinks = (confirmUpdateLinks && confirmUpdateLinks.length > 0);
    const mw = Math.min(hasLinks ? 460 : 440, Math.max(270, w - 32));
    const lines = confirmDialogMessage.split("\n");
    const lineStep = 20;
    const lineCount = Math.max(2, lines.length + (hasLinks ? 0 : 1));
    const bodyH = Math.max(46, Math.min(h - headerH - footerH - 40, lineCount * lineStep + 10));
    const mh = headerH + padY + bodyH + padY + footerH;
    const mx = Math.floor((w - mw) / 2);
    const my = Math.max(12, Math.floor((h - mh) / 2));
    const btnGap = 10;
    const btnW = Math.floor((mw - padX * 2 - btnGap) / 2);
    const btnH = footerH - 10;
    const btnY = my + mh - footerH + 4;
    const bodyRect = {
        x: mx + padX,
        y: my + headerH + padY,
        w: mw - padX * 2,
        h: bodyH
    };
    const linkRects = new Array();
    if (hasLinks) {
        const totalTxtH = lines.length * lineStep;
        const startY = bodyRect.y + Math.max(2, Math.floor((bodyRect.h - totalTxtH) / 2));
        const linkW = 96;
        let linkIdx = 0;
        for (let i = 0; i < lines.length; i++) {
            const ln = String(lines.at(i) || "");
            if (ln.indexOf("• ") === 0 && linkIdx < confirmUpdateLinks.length) {
                const url = String(confirmUpdateLinks.at(linkIdx) || "");
                if (url) {
                    linkRects.push({
                        x: bodyRect.x + bodyRect.w - linkW,
                        y: startY + i * lineStep,
                        w: linkW,
                        h: lineStep,
                        url: url
                    });
                }
                linkIdx++;
            }
        }
    }
    return {
        x: mx,
        y: my,
        w: mw,
        h: mh,
        headerH: headerH,
        lineStep: lineStep,
        bodyRect: bodyRect,
        linkRects: linkRects,
        closeRect: {
            x: mx + mw - 32,
            y: my + 6,
            w: 24,
            h: 22
        },
        yesRect: {
            x: mx + padX,
            y: btnY,
            w: btnW,
            h: btnH
        },
        noRect: {
            x: mx + padX + btnW + btnGap,
            y: btnY,
            w: btnW,
            h: btnH
        }
    };
}
function draw_confirm_modal(gr, w, h) {
    const m = get_confirm_modal_layout(w, h);
    const hasLinks = (m.linkRects && m.linkRects.length > 0);
    const cKey = "confirm_" + m.w + "x" + m.h + "_" + (hasLinks ? 1 : 0) + "_" + confirmDialogTitle + "_" + confirmDialogMessage + "_" + get_modal_theme_sig();
    const txtRgb = uiTheme.text & 0x00FFFFFF;
    const subtleFill = ((28 << 24) | txtRgb) >>> 0;
    const mutedCol = ((155 << 24) | txtRgb) >>> 0;

    const bmpW = m.w + 8;
    const bmpH = m.h + 8;
    if (!modalBaseBmp || modalBaseKey !== cKey) {
        clear_modal_base_bmp();
        modalBaseKey = cKey;
        const bmp = gdi.CreateImage(bmpW, bmpH);
        const bg = bmp.GetGraphics();
        const ox = m.x - 4;
        const oy = m.y - 2;
        const bgAlpha = Math.max(0, Math.min(255, PL_SETTINGS.presetBgAlpha));
        const modalBg = ((bgAlpha << 24) | (uiTheme.bg & 0x00FFFFFF)) >>> 0;
        const dividerCol = ((45 << 24) | txtRgb) >>> 0;

        draw_smooth_pill(bg, 0, 0, bmpW, bmpH, 8, 0x55000000);
        draw_smooth_pill(bg, m.x - ox, m.y - oy, m.w, m.h, 6, modalBg, uiTheme.accent, PL_SETTINGS.presetBorderWidth);
        bg.GdiDrawText(confirmDialogTitle, fontPresetTitle, uiTheme.text, m.x - ox + 14, m.y - oy + 2, m.w - 50, m.headerH - 2, DT_LEFT | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
        bg.FillSolidRect(m.x - ox + 12, m.y - oy + m.headerH, m.w - 24, 1, dividerCol);
        if (hasLinks) {
            const lines = confirmDialogMessage.split("\n");
            const totalTxtH = lines.length * m.lineStep;
            const startY = (m.bodyRect.y - oy) + Math.max(2, Math.floor((m.bodyRect.h - totalTxtH) / 2));
            for (let i = 0; i < lines.length; i++) {
                const ln = String(lines.at(i) || "");
                const maxLineW = (ln.indexOf("• ") === 0) ? (m.bodyRect.w - 102) : m.bodyRect.w;
                if (ln !== "") {
                    bg.GdiDrawText(ln, fontPreset, uiTheme.text, m.bodyRect.x - ox, startY + i * m.lineStep, maxLineW, m.lineStep, DT_LEFT | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
                }
            }
        } else {
            bg.GdiDrawText(confirmDialogMessage, fontPreset, uiTheme.text, m.bodyRect.x - ox, m.bodyRect.y - oy, m.bodyRect.w, m.bodyRect.h, DT_LEFT | DT_VCENTER | DT_WORDBREAK);
        }

        bmp.ReleaseGraphics(bg);
        modalBaseBmp = bmp;
    }
    gr.SetInterpolationMode(0);
    gr.DrawImage(modalBaseBmp, m.x - 4, m.y - 2, bmpW, bmpH, 0, 0, bmpW, bmpH);

    if (hasLinks) {
        const linkLabel = L("upd_whats_new") + " \u2197";
        for (let k = 0; k < m.linkRects.length; k++) {
            const lr = m.linkRects.at(k);
            const lCol = (confirmHoverLinkIdx === k) ? uiTheme.accent : mutedCol;
            gr.GdiDrawText(linkLabel, fontChapTime, lCol, lr.x, lr.y, lr.w, lr.h, DT_RIGHT | DT_VCENTER | DT_SINGLELINE);
        }
    }

    if (confirmSpinnerActive) {
        const spinTrack = ((45 << 24) | txtRgb) >>> 0;
        const mutedCol = ((155 << 24) | txtRgb) >>> 0;
        const rawAccent = (uiTheme.accent || 0xFFFF8C00) >>> 0;
        draw_ti_loading_spinner(gr, m.x + m.w - 50, m.bodyRect.y + Math.floor(m.bodyRect.h * 0.5), 14, confirmSpinnerAngle, rawAccent, spinTrack, confirmSpinnerStartMs, mutedCol);
    }

    if (confirmCloseHover) {
        draw_smooth_pill(gr, m.closeRect.x, m.closeRect.y, m.closeRect.w, m.closeRect.h, 4, subtleFill);
    }
    draw_modal_cross(gr, m.closeRect.x + m.closeRect.w / 2, m.closeRect.y + m.closeRect.h / 2, 4.5, 1.5, uiTheme.text);

    const yesActive = confirmYesHover || (confirmSelectedBtn === 0 && !confirmNoHover);
    const yesBg = yesActive ? uiTheme.accent : subtleFill;
    const yesTxt = yesActive ? uiTheme.selText : uiTheme.text;
    draw_smooth_pill(gr, m.yesRect.x, m.yesRect.y, m.yesRect.w, m.yesRect.h, 5, yesBg);
    gr.GdiDrawText(confirmYesLabel, fontPresetBold, yesTxt, m.yesRect.x + 4, m.yesRect.y, m.yesRect.w - 8, m.yesRect.h, DT_CENTER | DT_VCENTER | DT_SINGLELINE);

    const noActive = confirmNoHover || (confirmSelectedBtn === 1 && !confirmYesHover);
    const noBg = noActive ? uiTheme.accent : subtleFill;
    const noTxt = noActive ? uiTheme.selText : uiTheme.text;
    draw_smooth_pill(gr, m.noRect.x, m.noRect.y, m.noRect.w, m.noRect.h, 5, noBg);
    gr.GdiDrawText(confirmNoLabel, fontPresetBold, noTxt, m.noRect.x + 4, m.noRect.y, m.noRect.w - 8, m.noRect.h, DT_CENTER | DT_VCENTER | DT_SINGLELINE);
}

/* ============================================================================
2. МОДАЛЬНОЕ ОКНО ПРЕСЕТОВ ЦВЕТОВЫХ СХЕМ
============================================================================ */
let uiPresets = [];
let presetModalOpen = false;
let presetSelectedIdx = -1;
let lastAppliedPresetIdx = -1;
let presetHoverIdx = -1;
let presetDeleteHoverIdx = -1;
let presetSaveHover = false;
let presetOverwriteHover = false;
let presetMagicHover = false;
let presetCloseHover = false;

function hsl_to_argb_int(h, s, l) {
    h = ((h % 360) + 360) % 360;
    s = Math.max(0, Math.min(1, s));
    l = Math.max(0, Math.min(1, l));
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = l - c / 2;
    let r1 = 0, g1 = 0, b1 = 0;
    if (h < 60) {
        r1 = c; g1 = x; b1 = 0;
    } else if (h < 120) {
        r1 = x; g1 = c; b1 = 0;
    } else if (h < 180) {
        r1 = 0; g1 = c; b1 = x;
    } else if (h < 240) {
        r1 = 0; g1 = x; b1 = c;
    } else if (h < 300) {
        r1 = x; g1 = 0; b1 = c;
    } else {
        r1 = c; g1 = 0; b1 = x;
    }
    const r = Math.round((r1 + m) * 255);
    const g = Math.round((g1 + m) * 255);
    const b = Math.round((b1 + m) * 255);
    return ((0xFF << 24) | (r << 16) | (g << 8) | b) >>> 0;
}

function mix_rgb_colors(c1, c2, t) {
    const r1 = (c1 >> 16) & 0xFF, g1 = (c1 >> 8) & 0xFF, b1 = c1 & 0xFF;
    const r2 = (c2 >> 16) & 0xFF, g2 = (c2 >> 8) & 0xFF, b2 = c2 & 0xFF;
    const r = Math.round(r1 + (r2 - r1) * t);
    const g = Math.round(g1 + (g2 - g1) * t);
    const b = Math.round(b1 + (b2 - b1) * t);
    return ((0xFF << 24) | (r << 16) | (g << 8) | b) >>> 0;
}

function get_contrast_text_for_bg(col) {
    const r = (col >> 16) & 0xFF;
    const g = (col >> 8) & 0xFF;
    const b = col & 0xFF;
    const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return luma > 0.54 ? 0xFF000000 : 0xFFFFFFFF;
}

function apply_magic_random_theme() {
    const isLight = Math.random() < 0.22;
    const baseHue = Math.floor(Math.random() * 360);
    const bgSat = isLight ? (0.08 + Math.random() * 0.22) : (0.06 + Math.random() * 0.30);
    const bgLight = isLight ? (0.87 + Math.random() * 0.08) : (0.06 + Math.random() * 0.09);
    const bgCol = hsl_to_argb_int(baseHue, bgSat, bgLight);
    const textCol = isLight ? 0xFF141518 : 0xFFF4F5F7;

    const shiftOptions = new Array(35, 95, 145, 180, 215, 265, 315);

    const hueShift = shiftOptions.at(Math.floor(Math.random() * shiftOptions.length));
    const accentHue = (baseHue + hueShift + Math.floor(Math.random() * 24) - 12 + 360) % 360;
    const accentSat = 0.68 + Math.random() * 0.28;
    const accentLight = isLight ? (0.42 + Math.random() * 0.14) : (0.48 + Math.random() * 0.16);
    const accentCol = hsl_to_argb_int(accentHue, accentSat, accentLight);
    const selTextCol = get_contrast_text_for_bg(accentCol);
    const sliderBgCol = mix_rgb_colors(bgCol, textCol, 0.22);

    let chosenEffect = "none";
    if (typeof scan_available_effects === "function") {
        const effs = scan_available_effects();
        if (effs && effs.length > 0) {
            chosenEffect = effs.at(Math.floor(Math.random() * effs.length)).id;
        }
    }
    const newSeed = Math.floor(Math.random() * 1000000);

    uiTheme.bg = bgCol;
    uiTheme.text = textCol;
    uiTheme.accent = accentCol;
    uiTheme.sliderFill = accentCol;
    uiTheme.sliderBg = sliderBgCol;
    uiTheme.selText = selTextCol;
    uiTheme.effect = chosenEffect;
    uiTheme.effectSeed = newSeed;

    presetSelectedIdx = -1;
    lastAppliedPresetIdx = -1;
    if (typeof invalidate_effect_cache === "function") {
        invalidate_effect_cache(chosenEffect);
    }
    rebuild_pl_fonts();
    clear_img_cache();
    clamp_scroll();
    save_and_broadcast_theme();
}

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
    const pt = uiPresets.slice(idx, idx + 1).pop().theme || DEFAULT_THEME;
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
function open_rename_preset_dialog(idx, currentName) {
    open_input_dialog({
        title: L("modal_rename_preset_title"),
        prompt: L("modal_rename_preset_prompt"),
        value: currentName,
        meta: idx
    }, function (newName, targetIdx) {
        const clean = String(newName || "").trim();
        if (clean !== "" && targetIdx >= 0 && targetIdx < uiPresets.length) {
            const target = uiPresets.at(targetIdx);
            target.name = clean;
            delete target.id;
            save_presets(uiPresets);
        }
        presetModalOpen = true;
        window.NotifyOthers("modal_opened", "");
        window.Repaint();
    });
}
function save_current_as_preset() {
    const newTheme = Object.assign({}, DEFAULT_THEME, uiTheme);
    newTheme.effect = uiTheme.effect || "none";
    for (let i = 0; i < uiPresets.length; i++) {
        const item = uiPresets.slice(i, i + 1).pop();
        if (is_same_theme(item.theme, newTheme)) {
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
    const target = uiPresets.slice(presetSelectedIdx, presetSelectedIdx + 1).pop();
    target.theme = newTheme;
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
    const btnGap = 6;
    const totalBtnW = mw - 24;
    const magicBtnW = Math.max(66, Math.floor((totalBtnW - btnGap * 2) * 0.22));
    const remBtnW = totalBtnW - btnGap * 2 - magicBtnW;
    const saveBtnW = Math.floor(remBtnW * 0.56);
    const owBtnW = remBtnW - saveBtnW;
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
        },
        magicRect: {
            x: mx + 12 + saveBtnW + btnGap + owBtnW + btnGap,
            y: btnY,
            w: magicBtnW,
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
function draw_preset_single_row(g, m, idx, isHover, subtleFill, subtleBorder, txtRgb) {
    const p = uiPresets.at(idx);
    const t = p.theme || DEFAULT_THEME;
    const ry = m.listY + (idx - presetScroll) * m.rowH;
    const rowLeft = m.x + 10;
    const rowRight = m.contentRight;
    const pillW = rowRight - rowLeft;
    const pillH = m.rowH - 4;
    const swSize = PL_SETTINGS.presetSwatchSize;
    const swGap = 4;
    const isActive = is_same_theme(uiTheme, t);

    g.SetSmoothingMode(4);
    if (isHover) {
        g.FillRoundRect(rowLeft, ry + 2, pillW, pillH, 5, 5, uiTheme.accent);
    } else if (isActive) {
        g.FillRoundRect(rowLeft, ry + 2, pillW, pillH, 5, 5, subtleFill);
    }

    const rowTextCol = isHover ? uiTheme.selText : uiTheme.text;
    const checkW = 18;
    if (isActive) {
        const checkCol = isHover ? uiTheme.selText : uiTheme.accent;
        draw_modal_check(g, rowLeft + 4 + checkW / 2, ry + m.rowH / 2, 8, 1.8, checkCol);
    }
    const swatches = new Array(t.bg, t.text, t.accent);
    let sx = rowLeft + 6 + checkW;
    const sy = ry + Math.floor((m.rowH - swSize) / 2);
    const swBorder = isHover ? (((180 << 24) | (uiTheme.selText & 0x00FFFFFF)) >>> 0) : subtleBorder;
    for (let s = 0; s < swatches.length; s++) {
        const swCol = swatches.at(s);
        g.FillSolidRect(sx, sy, swSize, swSize, swCol);
        g.DrawRect(sx, sy, swSize - 1, swSize - 1, 1, swBorder);
        sx += swSize + swGap;
    }
    const delW = 24;
    const textX = sx + 8;
    const textW = Math.max(20, rowRight - textX - delW - 4);
    g.GdiDrawText(p.name, (isHover || isActive) ? fontPresetBold : fontPreset, rowTextCol, textX, ry, textW, m.rowH, DT_LEFT | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
    if (uiPresets.length > 1) {
        const delCol = (presetDeleteHoverIdx === idx)
            ? PL_SETTINGS.presetDeleteHoverCol
            : (isHover ? uiTheme.selText : (((140 << 24) | txtRgb) >>> 0));
        draw_modal_cross(g, rowRight - delW / 2, ry + m.rowH / 2, 4, 1.4, delCol);
    }
}

function draw_preset_modal(gr, w, h) {
    const m = get_preset_modal_layout(w, h);
    const dimAlpha = Math.max(0, Math.min(255, PL_SETTINGS.presetBackdropAlpha));
    if (dimAlpha > 0) {
        gr.FillSolidRect(0, 0, w, h, ((dimAlpha << 24) | 0x000000) >>> 0);
    }
    const txtRgb = uiTheme.text & 0x00FFFFFF;
    const subtleFill = ((28 << 24) | txtRgb) >>> 0;
    const subtleBorder = ((90 << 24) | txtRgb) >>> 0;

    const bKey = "preset_shell_" + m.w + "x" + m.h + "_" + get_modal_theme_sig();

    const bmpW = m.w + 8;
    const bmpH = m.h + 8;
    if (!modalBaseBmp || modalBaseKey !== bKey) {
        clear_modal_base_bmp();
        modalBaseKey = bKey;
        const bmp = gdi.CreateImage(bmpW, bmpH);
        const bg = bmp.GetGraphics();
        const ox = m.x - 4;
        const oy = m.y - 2;
        const bgAlpha = Math.max(0, Math.min(255, PL_SETTINGS.presetBgAlpha));
        const modalBg = ((bgAlpha << 24) | (uiTheme.bg & 0x00FFFFFF)) >>> 0;
        const dividerCol = ((45 << 24) | txtRgb) >>> 0;

        draw_smooth_pill(bg, 0, 0, bmpW, bmpH, 8, 0x55000000);
        draw_smooth_pill(bg, m.x - ox, m.y - oy, m.w, m.h, 6, modalBg, uiTheme.accent, PL_SETTINGS.presetBorderWidth);
        bg.GdiDrawText(L("modal_presets_title"), fontPresetTitle, uiTheme.text, m.x - ox + 14, m.y - oy + 2, m.w - 50, m.headerH - 2, DT_LEFT | DT_VCENTER | DT_SINGLELINE);
        bg.FillSolidRect(m.x - ox + 12, m.y - oy + m.headerH, m.w - 24, 1, dividerCol);

        bmp.ReleaseGraphics(bg);
        modalBaseBmp = bmp;
    }
    gr.SetInterpolationMode(0);
    gr.DrawImage(modalBaseBmp, m.x - 4, m.y - 2, bmpW, bmpH, 0, 0, bmpW, bmpH);

    if (presetCloseHover) {
        draw_smooth_pill(gr, m.closeRect.x, m.closeRect.y, m.closeRect.w, m.closeRect.h, 4, subtleFill);
    }
    draw_modal_cross(gr, m.closeRect.x + m.closeRect.w / 2, m.closeRect.y + m.closeRect.h / 2, 4.5, 1.5, uiTheme.text);

    const saveBg = presetSaveHover ? uiTheme.accent : subtleFill;
    const saveTxt = presetSaveHover ? uiTheme.selText : uiTheme.text;
    draw_smooth_pill(gr, m.saveRect.x, m.saveRect.y, m.saveRect.w, m.saveRect.h, 5, saveBg);
    gr.GdiDrawText(L("modal_presets_save"), fontPresetBold, saveTxt, m.saveRect.x + 4, m.saveRect.y, m.saveRect.w - 8, m.saveRect.h, DT_CENTER | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);

    const canOverwrite = (presetSelectedIdx >= 0 && presetSelectedIdx < uiPresets.length);
    const owBg = canOverwrite ? (presetOverwriteHover ? uiTheme.accent : subtleFill) : (((14 << 24) | txtRgb) >>> 0);
    const owTxt = canOverwrite ? (presetOverwriteHover ? uiTheme.selText : uiTheme.text) : (((90 << 24) | txtRgb) >>> 0);
    draw_smooth_pill(gr, m.overwriteRect.x, m.overwriteRect.y, m.overwriteRect.w, m.overwriteRect.h, 5, owBg);
    gr.GdiDrawText(L("modal_presets_overwrite"), fontPresetBold, owTxt, m.overwriteRect.x + 4, m.overwriteRect.y, m.overwriteRect.w - 8, m.overwriteRect.h, DT_CENTER | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);

    const magBg = presetMagicHover
        ? uiTheme.accent
        : (((215 << 24) | (uiTheme.accent & 0x00FFFFFF)) >>> 0);
    const magTxt = uiTheme.selText;
    draw_smooth_pill(gr, m.magicRect.x, m.magicRect.y, m.magicRect.w, m.magicRect.h, 5, magBg, uiTheme.accent, 1.0);
    gr.GdiDrawText(L("modal_presets_magic"), fontPresetBold, magTxt, m.magicRect.x + 4, m.magicRect.y, m.magicRect.w - 8, m.magicRect.h, DT_CENTER | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);

    for (let i = 0; i < m.visibleRows; i++) {
        const idx = presetScroll + i;
        if (idx >= uiPresets.length) break;
        const isRowHov = (presetHoverIdx === idx || presetSelectedIdx === idx);
        draw_preset_single_row(gr, m, idx, isRowHov, subtleFill, subtleBorder, txtRgb);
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
}



/* ============================================================================
3. МОДАЛЬНОЕ ОКНО ГЛАВ ПОДКАСТА
============================================================================ */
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
        const item = chapList.slice(i, i + 1).pop();
        if (sec + 0.25 >= item.start) {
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
    const chItem = chapList.slice(idx, idx + 1).pop();
    const targetSec = chItem.start;
    const np = fb.IsPlaying ? fb.GetNowPlaying() : null;
    const isSamePlaying = Boolean(np && (!chapTargetPath || normalize_fs_path(np.Path).toLowerCase() === normalize_fs_path(chapTargetPath).toLowerCase()));
    if (isSamePlaying) {
        fb.PlaybackTime = targetSec;
        update_current_track_position(true, false);
    } else if (chapTargetPlIndex >= 0 && chapTargetPlIndex < plman.PlaylistCount && chapTargetRowIndex >= 0) {
        const tList = plman.GetPlaylistItems(chapTargetPlIndex);
        if (chapTargetRowIndex < tList.Count) {
            const targetHandle = tList.Item(chapTargetRowIndex);
            remember_track(chapTargetPlIndex, chapTargetRowIndex, Math.floor(targetSec), Math.floor(targetHandle.Length), false);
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
    const txtRgb = uiTheme.text & 0x00FFFFFF;
    const subtleFill = ((28 << 24) | txtRgb) >>> 0;
    const mutedCol = ((165 << 24) | txtRgb) >>> 0;
    const headerTitle = chapEpisodeTitle
        ? L("modal_chapters_title_ep", chapList.length, chapEpisodeTitle)
        : L("modal_chapters_title", chapList.length);

    const chKey = "chap_shell_" + m.w + "x" + m.h + "_" + headerTitle + "_" + get_modal_theme_sig();
    const bmpW = m.w + 8;
    const bmpH = m.h + 8;
    if (!modalBaseBmp || modalBaseKey !== chKey) {
        clear_modal_base_bmp();
        modalBaseKey = chKey;
        const bmp = gdi.CreateImage(bmpW, bmpH);
        const bg = bmp.GetGraphics();
        const ox = m.x - 4;
        const oy = m.y - 2;
        const bgAlpha = Math.max(0, Math.min(255, PL_SETTINGS.chapBgAlpha));
        const modalBg = ((bgAlpha << 24) | (uiTheme.bg & 0x00FFFFFF)) >>> 0;
        const dividerCol = ((45 << 24) | txtRgb) >>> 0;

        draw_smooth_pill(bg, 0, 0, bmpW, bmpH, 8, 0x55000000);
        draw_smooth_pill(bg, m.x - ox, m.y - oy, m.w, m.h, 6, modalBg, uiTheme.accent, PL_SETTINGS.chapBorderWidth);
        bg.GdiDrawText(headerTitle, fontChapTitle, uiTheme.text, m.x - ox + 14, m.y - oy + 2, m.w - 50, m.headerH - 2, DT_LEFT | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
        bg.FillSolidRect(m.x - ox + 12, m.y - oy + m.headerH, m.w - 24, 1, dividerCol);

        bmp.ReleaseGraphics(bg);
        modalBaseBmp = bmp;
    }
    gr.SetInterpolationMode(0);
    gr.DrawImage(modalBaseBmp, m.x - 4, m.y - 2, bmpW, bmpH, 0, 0, bmpW, bmpH);

    if (chapCloseHover) {
        draw_smooth_pill(gr, m.closeRect.x, m.closeRect.y, m.closeRect.w, m.closeRect.h, 4, subtleFill);
    }
    draw_modal_cross(gr, m.closeRect.x + m.closeRect.w / 2, m.closeRect.y + m.closeRect.h / 2, 4.5, 1.5, uiTheme.text);

    const activeIdx = get_active_chapter_index_for_modal();
    const rowLeft = m.x + 10;
    const rowRight = m.contentRight;
    const timeColW = PL_SETTINGS.chapTimeColWidth;
    const pillW = rowRight - rowLeft;
    const pillH = m.rowH - 4;
    gr.SetSmoothingMode(4);
    for (let i = 0; i < m.visibleRows; i++) {
        const idx = chapScroll + i;
        if (idx >= chapList.length)
            break;
        const ch = chapList.slice(idx, idx + 1).pop();
        const ry = m.listY + i * m.rowH;
        const isHover = (chapHoverIdx === idx);
        const isActive = (idx === activeIdx);
        if (isHover) {
            gr.FillRoundRect(rowLeft, ry + 2, pillW, pillH, 5, 5, uiTheme.accent);
        } else if (isActive) {
            gr.FillRoundRect(rowLeft, ry + 2, pillW, pillH, 5, 5, subtleFill);
        }
        const checkW = 18;
        if (isActive) {
            const checkCol = isHover ? uiTheme.selText : uiTheme.accent;
            draw_modal_check(gr, rowLeft + 4 + checkW / 2, ry + m.rowH / 2, 8, 1.8, checkCol);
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
/* ============================================================================
4. МОДАЛЬНОЕ ОКНО ШРИФТА И РАЗМЕРА
============================================================================ */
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
let fontSbDrag = false;
let fontSbGrabOffset = 0;
let fontSbHover = false;
const fontPreviewItemCache = {};
let prevFontCacheKey = "";
let prevFontNormal = null;
let prevFontActive = null;
function get_preview_fonts(fam, sz) {
    const key = fam + "-" + sz;
    if (prevFontCacheKey !== key || !prevFontNormal || !prevFontActive) {
        if (prevFontNormal && typeof prevFontNormal.Dispose === "function") {
            try { prevFontNormal.Dispose(); } catch (e) { }
        }
        if (prevFontActive && typeof prevFontActive.Dispose === "function") {
            try { prevFontActive.Dispose(); } catch (e) { }
        }
        prevFontCacheKey = key;
        prevFontNormal = gdi.Font(fam, sz, 0);
        prevFontActive = gdi.Font(fam, sz, 0);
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
    const rowH = 26;
    const listRows = 8;
    const listH = listRows * rowH;
    const totalListH = listH;
    const previewH = 68;
    const mw = Math.min(PL_SETTINGS.fontModalWidth, Math.max(280, w - 32));
    const mh = headerH + pad + totalListH + pad + previewH + pad + footerH;
    const mx = Math.floor((w - mw) / 2);
    const my = Math.max(12, Math.floor((h - mh) / 2));
    const listY = my + headerH + pad;
    const sizeColW = 74;
    const famColW = mw - pad * 3 - sizeColW;
    const famX = mx + pad;
    const sizeX = famX + famColW + pad;
    const maxFamScroll = Math.max(0, PL_SETTINGS.fontList.length - listRows);
    fontListScroll = Math.max(0, Math.min(fontListScroll, maxFamScroll));
    const hasSb = maxFamScroll > 0;
    const sbW = 6;
    const sbX = famX + famColW - sbW - 2;
    const sbY = listY + 2;
    const sbH = Math.max(20, listH - 4);
    let thumbY = sbY;
    let thumbH = sbH;
    let maxThumbY = 0;
    if (hasSb) {
        thumbH = Math.max(20, Math.round(sbH * (listRows / PL_SETTINGS.fontList.length)));
        maxThumbY = sbH - thumbH;
        thumbY = sbY + Math.round((fontListScroll / maxFamScroll) * maxThumbY);
    }
    const previewY = listY + listH + pad;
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
        totalListH: totalListH,
        listRows: listRows,
        famX: famX,
        famW: famColW,
        famContentW: hasSb ? (famColW - sbW - 6) : famColW,
        sizeX: sizeX,
        sizeW: sizeColW,
        maxFamScroll: maxFamScroll,
        hasSb: hasSb,
        sbRect: { x: sbX, y: sbY, w: sbW, h: sbH, thumbY: thumbY, thumbH: thumbH, maxThumbY: maxThumbY },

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
function set_font_scroll_from_y(y, m) {
    if (!m.hasSb || m.sbRect.maxThumbY <= 0) return;
    const ratio = Math.max(0, Math.min(1, (y - m.sbRect.y - fontSbGrabOffset) / m.sbRect.maxThumbY));
    fontListScroll = Math.round(ratio * m.maxFamScroll);
    window.Repaint();
}

function draw_font_single_row(g, m, idx, isHover, subtleFill) {
    const fam = PL_SETTINGS.fontList.at(idx);
    const ry = m.listY + (idx - fontListScroll) * m.rowH;
    const isActive = (fam === fontSelectedFamily);
    const rowW = m.famContentW || m.famW;
    if (isHover) {
        g.FillRoundRect(m.famX, ry + 1, rowW, m.rowH - 2, 4, 4, uiTheme.accent);
    } else if (isActive) {
        g.FillRoundRect(m.famX, ry + 1, rowW, m.rowH - 2, 4, 4, subtleFill);
    }
    const col = isHover ? uiTheme.selText : (isActive ? uiTheme.accent : uiTheme.text);
    if (isActive) {
        draw_modal_check(g, m.famX + 12, ry + m.rowH / 2, 8, 1.8, col);
    }
    g.GdiDrawText(fam, get_font_item_font(fam), isHover ? uiTheme.selText : uiTheme.text, m.famX + 22, ry, rowW - 26, m.rowH, DT_LEFT | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
}


function draw_font_modal(gr, w, h) {
    const m = get_font_modal_layout(w, h);
    const dimAlpha = Math.max(0, Math.min(255, PL_SETTINGS.presetBackdropAlpha));
    if (dimAlpha > 0) {
        gr.FillSolidRect(0, 0, w, h, ((dimAlpha << 24) | 0x000000) >>> 0);
    }
    const txtRgb = uiTheme.text & 0x00FFFFFF;
    const subtleFill = ((28 << 24) | txtRgb) >>> 0;

    const bKey = "font_shell_" + m.w + "x" + m.h + "_" + fontSelectedFamily + "_" + fontSelectedSize + "_" +
        fontHoverSizeIdx + "_" + get_modal_theme_sig();

    const bmpW = m.w + 8;
    const bmpH = m.h + 8;
    if (!modalBaseBmp || modalBaseKey !== bKey) {
        clear_modal_base_bmp();
        modalBaseKey = bKey;
        const bmp = gdi.CreateImage(bmpW, bmpH);
        const bg = bmp.GetGraphics();
        const ox = m.x - 4;
        const oy = m.y - 2;
        const lm = Object.assign({}, m, {
            x: m.x - ox,
            y: m.y - oy,
            listY: m.listY - oy,
            famX: m.famX - ox,
            sizeX: m.sizeX - ox,
            previewRect: Object.assign({}, m.previewRect, { x: m.previewRect.x - ox, y: m.previewRect.y - oy })
        });
        const bgAlpha = Math.max(0, Math.min(255, PL_SETTINGS.presetBgAlpha));
        const modalBg = ((bgAlpha << 24) | (uiTheme.bg & 0x00FFFFFF)) >>> 0;
        const dividerCol = ((45 << 24) | txtRgb) >>> 0;
        draw_smooth_pill(bg, lm.x - 4, lm.y - 2, lm.w + 8, lm.h + 8, 8, 0x55000000);

        draw_smooth_pill(bg, lm.x, lm.y, lm.w, lm.h, 6, modalBg, uiTheme.accent, PL_SETTINGS.presetBorderWidth);
        bg.GdiDrawText(L("modal_font_title"), fontPresetTitle, uiTheme.text, lm.x + 14, lm.y + 2, lm.w - 50, lm.headerH - 2, DT_LEFT | DT_VCENTER | DT_SINGLELINE);
        bg.FillSolidRect(lm.x + 12, lm.y + lm.headerH, lm.w - 24, 1, dividerCol);
        const szCount = PL_SETTINGS.fontSizes.length;
        const szRowH = Math.floor(lm.totalListH / szCount);
        for (let s = 0; s < szCount; s++) {
            const sz = PL_SETTINGS.fontSizes.at(s);
            const sy = lm.listY + s * szRowH;
            const isHover = (fontHoverSizeIdx === s);
            const isActive = (sz === fontSelectedSize);
            if (isHover) {
                draw_smooth_pill(bg, lm.sizeX, sy + 1, lm.sizeW, szRowH - 2, 4, uiTheme.accent);
            } else if (isActive) {
                draw_smooth_pill(bg, lm.sizeX, sy + 1, lm.sizeW, szRowH - 2, 4, subtleFill);
            }
            const col = isHover ? uiTheme.selText : (isActive ? uiTheme.accent : uiTheme.text);
            bg.GdiDrawText(sz + " px", (isHover || isActive) ? fontPresetBold : fontPreset, col, lm.sizeX, sy, lm.sizeW, szRowH, DT_CENTER | DT_VCENTER | DT_SINGLELINE);
        }
        const pr = lm.previewRect;
        draw_smooth_pill(bg, pr.x, pr.y, pr.w, pr.h, 5, subtleFill);
        const halfH = Math.floor((pr.h - 6) / 2);
        const pFonts = get_preview_fonts(fontSelectedFamily, fontSelectedSize);
        draw_smooth_pill(bg, pr.x + 6, pr.y + 3, pr.w - 12, halfH, 4, uiTheme.accent);
        bg.GdiDrawText(PL_SETTINGS.fontPreviewEn, pFonts.active, uiTheme.selText, pr.x + 14, pr.y + 3, pr.w - 64, halfH, DT_LEFT | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
        bg.GdiDrawText("8:44", pFonts.active, uiTheme.selText, pr.x + pr.w - 56, pr.y + 3, 42, halfH, DT_RIGHT | DT_VCENTER | DT_SINGLELINE);
        const row2Y = pr.y + 3 + halfH;
        bg.GdiDrawText(PL_SETTINGS.fontPreviewRu, pFonts.normal, uiTheme.text, pr.x + 14, row2Y, pr.w - 64, halfH, DT_LEFT | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
        bg.GdiDrawText("4:17", pFonts.normal, uiTheme.text, pr.x + pr.w - 56, row2Y, 42, halfH, DT_RIGHT | DT_VCENTER | DT_SINGLELINE);
        bmp.ReleaseGraphics(bg);
        modalBaseBmp = bmp;
    }
    gr.SetInterpolationMode(0);
    gr.DrawImage(modalBaseBmp, m.x - 4, m.y - 2, bmpW, bmpH, 0, 0, bmpW, bmpH);

    if (fontCloseHover) {
        draw_smooth_pill(gr, m.closeRect.x, m.closeRect.y, m.closeRect.w, m.closeRect.h, 4, subtleFill);
    }
    draw_modal_cross(gr, m.closeRect.x + m.closeRect.w / 2, m.closeRect.y + m.closeRect.h / 2, 4.5, 1.5, uiTheme.text);

    const applyBg = fontApplyHover ? uiTheme.accent : subtleFill;
    const applyTxt = fontApplyHover ? uiTheme.selText : uiTheme.text;
    draw_smooth_pill(gr, m.applyRect.x, m.applyRect.y, m.applyRect.w, m.applyRect.h, 5, applyBg);
    gr.GdiDrawText(L("modal_font_apply", fontSelectedFamily, fontSelectedSize), fontPresetBold, applyTxt, m.applyRect.x + 4, m.applyRect.y, m.applyRect.w - 8, m.applyRect.h, DT_CENTER | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);

    for (let i = 0; i < m.listRows; i++) {
        const idx = fontListScroll + i;
        if (idx >= PL_SETTINGS.fontList.length) break;
        draw_font_single_row(gr, m, idx, fontHoverFamIdx === idx, subtleFill);
    }
    if (m.hasSb) {
        const sb = m.sbRect;
        const trackCol = (uiTheme.sliderBg !== undefined) ? uiTheme.sliderBg : 0xFF373A40;
        gr.FillRoundRect(sb.x, sb.y, sb.w, sb.h, 3, 3, trackCol);
        const rawAccent = (uiTheme.accent || 0xFFFF8C00) >>> 0;
        const thumbAlpha = (fontSbDrag || fontSbHover) ? 0xFF : 0xDD;
        const thumbCol = ((thumbAlpha << 24) | (rawAccent & 0x00FFFFFF)) >>> 0;
        gr.FillRoundRect(sb.x + 1, sb.thumbY + 1, Math.max(2, sb.w - 2), Math.max(12, sb.thumbH - 2), 2, 2, thumbCol);
    }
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
/* ============================================================================
5. МОДАЛЬНОЕ ОКНО ЭФФЕКТОВ ФОНА
============================================================================ */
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
let effectSbDrag = false;
let effectSbGrabOffset = 0;
let effectSbHover = false;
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
                    const m = get_effect_modal_layout(window.Width, window.Height);
                    if (m && m.previewRect && typeof window.RepaintRect === "function") {
                        window.RepaintRect(m.previewRect.x, m.previewRect.y, m.previewRect.w, m.previewRect.h);
                    } else {
                        window.Repaint();
                    }
                }
            }, 45);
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
function schedule_safe_gc() {
    if (typeof CollectGarbage === "function") {
        window.SetTimeout(function () {
            try { CollectGarbage(); } catch (e) { }
        }, 250);
    }
}

function close_effect_modal() {
    effectModalOpen = false;
    update_effect_preview_timer();
    clear_effect_preview_bmp();
    clear_preview_effect_cache();
    effectSbDrag = false;
    clear_modal_base_bmp();
    schedule_safe_gc();
    try {
        utils.WriteTextFile(THEME_FILE, JSON.stringify(uiTheme, null, 2));
    } catch (e) { }
    window.NotifyOthers("modal_closed", "");
    window.Repaint();
}

function close_secondary_modals() {
    restoreModalOpen = false;
    restoreSbDrag = false;
    presetModalOpen = false;
    presetSbDrag = false;
    chapModalOpen = false;
    chapSbDrag = false;
    fontModalOpen = false;
    fontSbDrag = false;
    eqPresetModalOpen = false;
    eqPresetSbDrag = false;
    close_colors_modal(false);
    clear_modal_base_bmp();
    schedule_safe_gc();
    window.NotifyOthers("modal_closed", "");
    window.Repaint();
}

function get_effect_modal_layout(w, h) {
    const headerH = 34;
    const footerH = 36;
    const pad = 10;
    const rowH = 26;
    const listRows = 7;
    const listH = listRows * rowH;
    const totalListH = listH;
    const previewH = 74;
    const mw = Math.min(PL_SETTINGS.effectModalWidth, Math.max(280, w - 32));
    const mh = headerH + pad + totalListH + pad + previewH + pad + footerH;
    const mx = Math.floor((w - mw) / 2);
    const my = Math.max(12, Math.floor((h - mh) / 2));
    const listY = my + headerH + pad;
    const listX = mx + pad;
    const listW = mw - pad * 2;
    const maxScroll = Math.max(0, effectItemsList.length - listRows);
    effectListScroll = Math.max(0, Math.min(effectListScroll, maxScroll));
    const hasSb = maxScroll > 0;
    const sbW = 7;
    const sbX = listX + listW - sbW - 2;
    const sbY = listY + 2;
    const sbH = Math.max(20, listH - 4);
    let thumbY = sbY;
    let thumbH = sbH;
    let maxThumbY = 0;
    if (hasSb) {
        thumbH = Math.max(20, Math.round(sbH * (listRows / effectItemsList.length)));
        maxThumbY = sbH - thumbH;
        thumbY = sbY + Math.round((effectListScroll / maxScroll) * maxThumbY);
    }
    const previewY = listY + listH + pad;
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
        totalListH: totalListH,
        listRows: listRows,
        listX: listX,
        listW: listW,
        listContentW: hasSb ? (listW - sbW - 7) : listW,
        maxScroll: maxScroll,
        hasSb: hasSb,
        sbRect: { x: sbX, y: sbY, w: sbW, h: sbH, thumbY: thumbY, thumbH: thumbH, maxThumbY: maxThumbY },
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
function set_effect_scroll_from_y(y, m) {
    if (!m.hasSb || m.sbRect.maxThumbY <= 0) return;
    const ratio = Math.max(0, Math.min(1, (y - m.sbRect.y - effectSbGrabOffset) / m.sbRect.maxThumbY));
    effectListScroll = Math.round(ratio * m.maxScroll);
    window.Repaint();
}

function draw_effect_modal(gr, w, h) {
    const m = get_effect_modal_layout(w, h);
    const dimAlpha = Math.max(0, Math.min(255, PL_SETTINGS.presetBackdropAlpha));
    if (dimAlpha > 0) {
        gr.FillSolidRect(0, 0, w, h, ((dimAlpha << 24) | 0x000000) >>> 0);
    }
    const txtRgb = uiTheme.text & 0x00FFFFFF;
    const subtleFill = ((28 << 24) | txtRgb) >>> 0;
    const subtleBorder = ((70 << 24) | txtRgb) >>> 0;

    let selName = L("effect_none");
    for (let k = 0; k < effectItemsList.length; k++) {
        const effItem = effectItemsList.slice(k, k + 1).pop();
        if (effItem.id.toLowerCase() === effectSelectedId.toLowerCase()) {
            selName = effItem.name;
            break;
        }
    }

    const bKey = "effect_shell_" + m.w + "x" + m.h + "_" + effectSelectedId + "_" + effectLastRenderMs + "_" + get_modal_theme_sig();

    const bmpW = m.w + 8;
    const bmpH = m.h + 8;
    if (!modalBaseBmp || modalBaseKey !== bKey) {
        clear_modal_base_bmp();
        modalBaseKey = bKey;
        const bmp = gdi.CreateImage(bmpW, bmpH);
        const bg = bmp.GetGraphics();
        const ox = m.x - 4;
        const oy = m.y - 2;
        const bgAlpha = Math.max(0, Math.min(255, PL_SETTINGS.presetBgAlpha));
        const modalBg = ((bgAlpha << 24) | (uiTheme.bg & 0x00FFFFFF)) >>> 0;
        const dividerCol = ((45 << 24) | txtRgb) >>> 0;

        draw_smooth_pill(bg, 0, 0, bmpW, bmpH, 8, 0x55000000);
        draw_smooth_pill(bg, m.x - ox, m.y - oy, m.w, m.h, 6, modalBg, uiTheme.accent, PL_SETTINGS.presetBorderWidth);
        const effHeader = effectLastRenderMs >= 0 ? L("modal_effects_title_ms", effectLastRenderMs) : L("modal_effects_title");
        bg.GdiDrawText(effHeader, fontPresetTitle, uiTheme.text, m.x - ox + 14, m.y - oy + 2, m.w - 50, m.headerH - 2, DT_LEFT | DT_VCENTER | DT_SINGLELINE);
        bg.FillSolidRect(m.x - ox + 12, m.y - oy + m.headerH, m.w - 24, 1, dividerCol);

        bmp.ReleaseGraphics(bg);
        modalBaseBmp = bmp;
    }
    gr.SetInterpolationMode(0);
    gr.DrawImage(modalBaseBmp, m.x - 4, m.y - 2, bmpW, bmpH, 0, 0, bmpW, bmpH);

    if (effectCloseHover) {
        draw_smooth_pill(gr, m.closeRect.x, m.closeRect.y, m.closeRect.w, m.closeRect.h, 4, subtleFill);
    }
    draw_modal_cross(gr, m.closeRect.x + m.closeRect.w / 2, m.closeRect.y + m.closeRect.h / 2, 4.5, 1.5, uiTheme.text);

    const applyBg = effectApplyHover ? uiTheme.accent : subtleFill;
    const applyTxt = effectApplyHover ? uiTheme.selText : uiTheme.text;
    draw_smooth_pill(gr, m.applyRect.x, m.applyRect.y, m.applyRect.w, m.applyRect.h, 5, applyBg);
    gr.GdiDrawText(L("modal_effects_apply", selName), fontPresetBold, applyTxt, m.applyRect.x, m.applyRect.y, m.applyRect.w, m.applyRect.h, DT_CENTER | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);


    const effRowW = m.listContentW || m.listW;
    for (let i = 0; i < m.listRows; i++) {
        const idx = effectListScroll + i;
        if (idx >= effectItemsList.length)
            break;
        const item = effectItemsList.slice(idx, idx + 1).pop();
        const ry = m.listY + i * m.rowH;
        const isHover = (effectHoverIdx === idx);
        const isActive = (item.id.toLowerCase() === effectSelectedId.toLowerCase());
        if (isHover) {
            gr.FillRoundRect(m.listX, ry + 1, effRowW, m.rowH - 2, 4, 4, uiTheme.accent);
        } else if (isActive) {
            gr.FillRoundRect(m.listX, ry + 1, effRowW, m.rowH - 2, 4, 4, subtleFill);
        }
        const col = isHover ? uiTheme.selText : (isActive ? uiTheme.accent : uiTheme.text);
        if (isActive) {
            draw_modal_check(gr, m.listX + 15, ry + m.rowH / 2, 8, 1.8, col);
        }
        let fileTagW = 0;
        if (isHover && item.id && item.id !== "none") {
            fileTagW = Math.ceil(gr.CalcTextWidth(item.id, fontChapTime)) + 12;
            const tagCol = ((0xBB << 24) | (uiTheme.selText & 0x00FFFFFF)) >>> 0;
            gr.GdiDrawText(item.id, fontChapTime, tagCol, m.listX + effRowW - fileTagW - 6, ry, fileTagW, m.rowH, DT_RIGHT | DT_VCENTER | DT_SINGLELINE);
        }
        const nameMaxW = Math.max(20, effRowW - 34 - fileTagW);
        gr.GdiDrawText(item.name, (isHover || isActive) ? fontPresetBold : fontPreset, isHover ? uiTheme.selText : uiTheme.text, m.listX + 26, ry, nameMaxW, m.rowH, DT_LEFT | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
    }
    if (m.hasSb) {
        const sb = m.sbRect;
        const trackCol = (uiTheme.sliderBg !== undefined) ? uiTheme.sliderBg : 0xFF373A40;
        gr.FillRoundRect(sb.x, sb.y, sb.w, sb.h, 3, 3, trackCol);
        const rawAccent = (uiTheme.accent || 0xFFFF8C00) >>> 0;
        const thumbAlpha = (effectSbDrag || effectSbHover) ? 0xFF : 0xDD;
        const thumbCol = ((thumbAlpha << 24) | (rawAccent & 0x00FFFFFF)) >>> 0;
        gr.FillRoundRect(sb.x + 1, sb.thumbY + 1, Math.max(2, sb.w - 2), Math.max(12, sb.thumbH - 2), 2, 2, thumbCol);
    }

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
        if (effectModalOpen) {
            window.Repaint();
        }
    }, 0);
}

/* ============================================================================
5.5. МОДАЛЬНОЕ ОКНО ПРЕСЕТОВ ЭКВАЛАЙЗЕРА (Data\EQ-Presets\*.feq)
============================================================================ */
let eqPresetModalOpen = false;
let eqPresetList = new Array();
let eqPresetEnabled = true;
let eqPresetActiveName = "";
let eqPresetCurrentBands = new Array(18).fill(0);
let eqPresetSelectedIdx = -1;
let eqPresetHoverIdx = -1;
let eqPresetDeleteHoverIdx = -1;
let eqPresetSaveHover = false;
let eqPresetOverwriteHover = false;
let eqPresetResetHover = false;
let eqPresetCloseHover = false;
let eqPresetScroll = 0;
let eqPresetSbDrag = false;
let eqPresetSbGrabOffset = 0;
let eqPresetSbHover = false;

function is_same_eq_bands_modal(b1, b2) {
    if (!b1 || !b2 || b1.length < 18 || b2.length < 18)
        return false;
    for (let i = 0; i < 18; i++) {
        if (Math.abs((Number(b1[i]) || 0) - (Number(b2[i]) || 0)) > 0.25)
            return false;
    }
    return true;
}

function apply_eq_preset_by_index(idx) {
    if (idx < 0 || idx >= eqPresetList.length)
        return;
    const item = eqPresetList.at(idx);
    eqPresetSelectedIdx = idx;
    eqPresetActiveName = item.name;
    eqPresetEnabled = true;
    eqPresetCurrentBands = item.vals.slice();
    window.NotifyOthers("apply_eq_preset_data", JSON.stringify({
        name: item.name,
        enabled: true,
        bands: item.vals
    }));
    window.Repaint();
}

function open_rename_eq_preset_dialog(idx, currentName) {
    open_input_dialog({
        title: L("modal_rename_preset_title"),
        prompt: L("modal_rename_preset_prompt"),
        value: currentName,
        meta: currentName
    }, function (newName, oldName) {
        const clean = String(newName || "").trim();
        if (clean !== "" && oldName && clean !== oldName) {
            window.NotifyOthers("eq_preset_file_action", JSON.stringify({
                op: "rename",
                oldName: oldName,
                newName: clean
            }));
        } else {
            eqPresetModalOpen = true;
            window.NotifyOthers("modal_opened", "");
            window.Repaint();
        }
    }, function () {
        eqPresetModalOpen = true;
        window.NotifyOthers("modal_opened", "");
        window.Repaint();
    });
}

function open_save_new_eq_preset_dialog() {
    open_input_dialog({
        title: L("eq_save_title"),
        prompt: L("eq_save_prompt"),
        value: eqPresetActiveName || "Custom EQ",
        meta: null
    }, function (newName) {
        const clean = String(newName || "").trim();
        if (clean !== "") {
            window.NotifyOthers("eq_preset_file_action", JSON.stringify({
                op: "save_new",
                name: clean
            }));
        } else {
            eqPresetModalOpen = true;
            window.NotifyOthers("modal_opened", "");
            window.Repaint();
        }
    }, function () {
        eqPresetModalOpen = true;
        window.NotifyOthers("modal_opened", "");
        window.Repaint();
    });
}

function get_eq_preset_modal_layout(w, h) {
    const headerH = 34;
    const footerH = 36;
    const rowH = PL_SETTINGS.presetRowHeight;
    const padY = 8;
    const maxPanelW = Math.max(280, w - 32);
    const mw = Math.min(Math.max(PL_SETTINGS.presetModalWidth, 500), maxPanelW);
    const maxListH = Math.max(rowH * 3, h - headerH - footerH - padY * 2 - 32);
    const maxRowsByHeight = Math.max(3, Math.floor(maxListH / rowH));
    const targetRows = Math.max(4, Math.min(PL_SETTINGS.presetMaxVisibleRows, maxRowsByHeight));
    const visibleRows = Math.min(Math.max(4, eqPresetList.length), targetRows);
    const listH = visibleRows * rowH;
    const mh = headerH + padY + listH + padY + footerH;
    const mx = Math.floor((w - mw) / 2);
    const my = Math.max(12, Math.floor((h - mh) / 2));
    const maxScroll = Math.max(0, eqPresetList.length - visibleRows);
    eqPresetScroll = Math.max(0, Math.min(eqPresetScroll, maxScroll));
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
        thumbH = Math.max(20, Math.round(sbH * (visibleRows / eqPresetList.length)));
        maxThumbY = sbH - thumbH;
        thumbY = sbY + Math.round((eqPresetScroll / maxScroll) * maxThumbY);
    }
    const btnGap = 6;
    const totalBtnW = mw - 24;
    const resetBtnW = Math.max(66, Math.floor((totalBtnW - btnGap * 2) * 0.24));
    const remBtnW = totalBtnW - btnGap * 2 - resetBtnW;
    const saveBtnW = Math.floor(remBtnW * 0.56);
    const owBtnW = remBtnW - saveBtnW;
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
        },
        resetRect: {
            x: mx + 12 + saveBtnW + btnGap + owBtnW + btnGap,
            y: btnY,
            w: resetBtnW,
            h: btnH
        }
    };
}

function set_eq_preset_scroll_from_y(y, m) {
    if (!m.hasSb || m.sbRect.maxThumbY <= 0)
        return;
    const ratio = Math.max(0, Math.min(1, (y - m.sbRect.y - eqPresetSbGrabOffset) / m.sbRect.maxThumbY));
    eqPresetScroll = Math.round(ratio * m.maxScroll);
    window.Repaint();
}

const eqMiniBarCache = {};

function clear_eq_mini_bar_cache() {
    for (const k in eqMiniBarCache) {
        if (Object.prototype.hasOwnProperty.call(eqMiniBarCache, k)) {
            const bmp = eqMiniBarCache[k];
            if (bmp && typeof bmp.Dispose === "function") {
                try { bmp.Dispose(); } catch (e) { }
            }
            delete eqMiniBarCache[k];
        }
    }
}

function get_eq_mini_bar_bmp(vals, barCol, midCol) {
    const key = vals.join(",") + "|" + (barCol >>> 0) + "|" + (midCol >>> 0);
    let bmp = eqMiniBarCache[key];
    if (!bmp) {
        const miniW = 54;
        const miniH = 14;
        bmp = gdi.CreateImage(miniW, miniH);
        const mg = bmp.GetGraphics();
        mg.FillSolidRect(0, Math.floor(miniH / 2), miniW, 1, midCol);
        for (let b = 0; b < 18; b++) {
            const v = Math.max(-20, Math.min(20, Number(vals[b]) || 0));
            const norm = (v + 20) / 40;
            const bh = Math.max(2, Math.round(norm * miniH));
            mg.FillSolidRect(b * 3, miniH - bh, 2, bh, barCol);
        }
        bmp.ReleaseGraphics(mg);
        eqMiniBarCache[key] = bmp;
    }
    return bmp;
}

function draw_eq_preset_single_row(g, m, idx, isHover, subtleFill, txtRgb) {
    const p = eqPresetList.at(idx);
    const ry = m.listY + (idx - eqPresetScroll) * m.rowH;
    const rowLeft = m.x + 10;
    const rowRight = m.contentRight;
    const pillW = rowRight - rowLeft;
    const pillH = m.rowH - 4;
    const isActive = (eqPresetActiveName && eqPresetActiveName === p.name) ||
        (!eqPresetActiveName && is_same_eq_bands_modal(eqPresetCurrentBands, p.vals));

    g.SetSmoothingMode(4);
    if (isHover) {
        g.FillRoundRect(rowLeft, ry + 2, pillW, pillH, 5, 5, uiTheme.accent);
    } else if (isActive) {
        g.FillRoundRect(rowLeft, ry + 2, pillW, pillH, 5, 5, subtleFill);
    }

    const rowTextCol = isHover ? uiTheme.selText : uiTheme.text;
    const checkW = 18;
    if (isActive) {
        const checkCol = isHover ? uiTheme.selText : uiTheme.accent;
        draw_modal_check(g, rowLeft + 4 + checkW / 2, ry + m.rowH / 2, 8, 1.8, checkCol);
    }

    const miniW = 54;
    const miniH = 14;
    const miniX = rowLeft + 6 + checkW;
    const miniY = ry + Math.floor((m.rowH - miniH) / 2);
    const miniBarCol = isHover ? uiTheme.selText : uiTheme.accent;
    const miniMidCol = isHover ? (((90 << 24) | (uiTheme.selText & 0x00FFFFFF)) >>> 0) : (((60 << 24) | txtRgb) >>> 0);
    const miniBmp = get_eq_mini_bar_bmp(p.vals, miniBarCol, miniMidCol);
    if (miniBmp) {
        g.SetInterpolationMode(0);
        g.DrawImage(miniBmp, miniX, miniY, miniW, miniH, 0, 0, miniW, miniH);
    }

    const delW = 24;
    const textX = miniX + miniW + 10;
    const textW = Math.max(20, rowRight - textX - delW - 4);
    g.GdiDrawText(p.name, (isHover || isActive) ? fontPresetBold : fontPreset, rowTextCol, textX, ry, textW, m.rowH, DT_LEFT | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);

    const delCol = (eqPresetDeleteHoverIdx === idx)
        ? PL_SETTINGS.presetDeleteHoverCol
        : (isHover ? uiTheme.selText : (((140 << 24) | txtRgb) >>> 0));
    draw_modal_cross(g, rowRight - delW / 2, ry + m.rowH / 2, 4, 1.4, delCol);
}

function draw_eq_preset_modal(gr, w, h) {
    const m = get_eq_preset_modal_layout(w, h);
    const txtRgb = uiTheme.text & 0x00FFFFFF;
    const subtleFill = ((28 << 24) | txtRgb) >>> 0;
    const bKey = "eq_preset_shell_" + m.w + "x" + m.h + "_" + get_modal_theme_sig();
    const bmpW = m.w + 8;
    const bmpH = m.h + 8;
    if (!modalBaseBmp || modalBaseKey !== bKey) {
        clear_modal_base_bmp();
        modalBaseKey = bKey;
        const bmp = gdi.CreateImage(bmpW, bmpH);
        const bg = bmp.GetGraphics();
        const ox = m.x - 4;
        const oy = m.y - 2;
        const bgAlpha = Math.max(0, Math.min(255, PL_SETTINGS.presetBgAlpha));
        const modalBg = ((bgAlpha << 24) | (uiTheme.bg & 0x00FFFFFF)) >>> 0;
        const dividerCol = ((45 << 24) | txtRgb) >>> 0;

        draw_smooth_pill(bg, 0, 0, bmpW, bmpH, 8, 0x55000000);
        draw_smooth_pill(bg, m.x - ox, m.y - oy, m.w, m.h, 6, modalBg, uiTheme.accent, PL_SETTINGS.presetBorderWidth);
        bg.GdiDrawText(L("modal_eq_presets_title"), fontPresetTitle, uiTheme.text, m.x - ox + 14, m.y - oy + 2, m.w - 50, m.headerH - 2, DT_LEFT | DT_VCENTER | DT_SINGLELINE);
        bg.FillSolidRect(m.x - ox + 12, m.y - oy + m.headerH, m.w - 24, 1, dividerCol);

        bmp.ReleaseGraphics(bg);
        modalBaseBmp = bmp;
    }
    gr.SetInterpolationMode(0);
    gr.DrawImage(modalBaseBmp, m.x - 4, m.y - 2, bmpW, bmpH, 0, 0, bmpW, bmpH);

    if (eqPresetCloseHover) {
        draw_smooth_pill(gr, m.closeRect.x, m.closeRect.y, m.closeRect.w, m.closeRect.h, 4, subtleFill);
    }
    draw_modal_cross(gr, m.closeRect.x + m.closeRect.w / 2, m.closeRect.y + m.closeRect.h / 2, 4.5, 1.5, uiTheme.text);

    const saveBg = eqPresetSaveHover ? uiTheme.accent : subtleFill;
    const saveTxt = eqPresetSaveHover ? uiTheme.selText : uiTheme.text;
    draw_smooth_pill(gr, m.saveRect.x, m.saveRect.y, m.saveRect.w, m.saveRect.h, 5, saveBg);
    gr.GdiDrawText(L("modal_presets_save"), fontPresetBold, saveTxt, m.saveRect.x + 4, m.saveRect.y, m.saveRect.w - 8, m.saveRect.h, DT_CENTER | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);

    const canOverwrite = (eqPresetSelectedIdx >= 0 && eqPresetSelectedIdx < eqPresetList.length);
    const owBg = canOverwrite ? (eqPresetOverwriteHover ? uiTheme.accent : subtleFill) : (((14 << 24) | txtRgb) >>> 0);
    const owTxt = canOverwrite ? (eqPresetOverwriteHover ? uiTheme.selText : uiTheme.text) : (((90 << 24) | txtRgb) >>> 0);
    draw_smooth_pill(gr, m.overwriteRect.x, m.overwriteRect.y, m.overwriteRect.w, m.overwriteRect.h, 5, owBg);
    gr.GdiDrawText(L("modal_presets_overwrite"), fontPresetBold, owTxt, m.overwriteRect.x + 4, m.overwriteRect.y, m.overwriteRect.w - 8, m.overwriteRect.h, DT_CENTER | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);

    const rstBg = eqPresetResetHover ? uiTheme.accent : subtleFill;
    const rstTxt = eqPresetResetHover ? uiTheme.selText : uiTheme.text;
    draw_smooth_pill(gr, m.resetRect.x, m.resetRect.y, m.resetRect.w, m.resetRect.h, 5, rstBg);
    gr.GdiDrawText(L("modal_eq_reset"), fontPresetBold, rstTxt, m.resetRect.x + 4, m.resetRect.y, m.resetRect.w - 8, m.resetRect.h, DT_CENTER | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);

    if (eqPresetList.length === 0) {
        const mutedCol = ((145 << 24) | txtRgb) >>> 0;
        gr.GdiDrawText(L("modal_eq_empty"), fontPreset, mutedCol, m.x + 16, m.listY, m.w - 32, m.listH, DT_CENTER | DT_VCENTER | DT_SINGLELINE);
    } else {
        for (let i = 0; i < m.visibleRows; i++) {
            const idx = eqPresetScroll + i;
            if (idx >= eqPresetList.length)
                break;
            const isRowHov = (eqPresetHoverIdx === idx || eqPresetSelectedIdx === idx);
            draw_eq_preset_single_row(gr, m, idx, isRowHov, subtleFill, txtRgb);
        }
    }
    if (m.hasSb) {
        const sb = m.sbRect;
        const trackCol = (uiTheme.sliderBg !== undefined) ? uiTheme.sliderBg : 0xFF373A40;
        gr.FillRoundRect(sb.x, sb.y, sb.w, sb.h, 3, 3, trackCol);
        const rawAccent = (uiTheme.accent || 0xFFFF8C00) >>> 0;
        const thumbAlpha = (eqPresetSbDrag || eqPresetSbHover) ? 0xFF : 0xDD;
        const thumbCol = ((thumbAlpha << 24) | (rawAccent & 0x00FFFFFF)) >>> 0;
        gr.FillRoundRect(sb.x + 1, sb.thumbY + 1, Math.max(2, sb.w - 2), Math.max(12, sb.thumbH - 2), 2, 2, thumbCol);
    }
}
/* ============================================================================
5.6. МОДАЛЬНОЕ ОКНО ИНФОРМАЦИИ О ТРЕКЕ, ПОИСКА И ЛИРИКИ
============================================================================ */
let trackInfoModalOpen = false;
let trackInfoData = {
    isRadio: false,
    artist: "",
    title: "",
    album: "",
    year: "",
    path: "",
    subSong: 0,
    plIndex: -1,
    rowIndex: -1
};
let trackInfoLyricsLines = new Array();
const trackInfoBioCache = {};
const trackInfoBioCacheKeys = new Array();
const MAX_BIO_CACHE = 10;

let trackInfoBioLines = new Array();
let trackInfoBioRaw = "";
let trackInfoBioUrl = "";
let trackInfoBioPhotoBmp = null;
let trackInfoBioMainFileUrl = "";
let trackInfoBioMainPhotoRect = null;
let trackInfoBioGallery = new Array();
let trackInfoBioGalleryHoverIdx = -2; // -1 = главное фото, >= 0 = индекс в gallery
let trackInfoBioGalleryTimer = null;
let trackInfoBioGalleryReqId = "";
let trackInfoBioActiveLang = "";
let trackInfoBioForcedLang = "";
let trackInfoBioResolvedArtist = "";
let trackInfoBioTriedArtists = new Array();
let trackInfoBioLoading = false;
let trackInfoBioOffline = false;
let trackInfoBioCopiedUntil = 0;
let trackInfoBioScroll = 0;
let trackInfoBioMaxScroll = 0;
let trackInfoBioSbDrag = false;
let trackInfoBioSbGrabOffset = 0;
let trackInfoBioSbHover = false;
let trackInfoBioLinkHover = false;
let trackInfoBioLangHover = false;
let trackInfoLyrLinkHover = false;
let trackInfoBioFetchTimer = null;
let trackInfoBioReqId = "";

function cleanup_track_info_bio_gallery_files(reqId) {
    if (!reqId) return;
    const tempDir = (typeof SYS_TEMP_DIR !== "undefined" ? SYS_TEMP_DIR : (ROOT_DIR + "Data" + BS));
    try {
        const fso = new ActiveXObject("Scripting.FileSystemObject");
        const baseFiles = [
            tempDir + "radobar_bgal_" + reqId + ".vbs",
            tempDir + "radobar_bgal_" + reqId + ".txt",
            tempDir + "radobar_bgal_" + reqId + ".txt.tmp"
        ];
        for (let i = 0; i < baseFiles.length; i++) {
            try { if (fso.FileExists(baseFiles[i])) fso.DeleteFile(baseFiles[i], true); } catch (e) { }
        }
        for (let g = 0; g < 6; g++) {
            const imgF = tempDir + "radobar_bgal_" + reqId + "_" + g + ".jpg";
            try { if (fso.FileExists(imgF)) fso.DeleteFile(imgF, true); } catch (e) { }
        }
    } catch (e) { }
}

function stop_track_info_bio_gallery_fetch() {
    if (trackInfoBioGalleryTimer) {
        window.ClearInterval(trackInfoBioGalleryTimer);
        trackInfoBioGalleryTimer = null;
    }
    if (trackInfoBioGalleryReqId) {
        const oldId = trackInfoBioGalleryReqId;
        trackInfoBioGalleryReqId = "";
        cleanup_track_info_bio_gallery_files(oldId);
        window.SetTimeout(function () {
            cleanup_track_info_bio_gallery_files(oldId);
        }, 2000);
    }
}

function clear_track_info_bio_gallery() {
    stop_track_info_bio_gallery_fetch();
    if (Array.isArray(trackInfoBioGallery)) {
        for (let i = 0; i < trackInfoBioGallery.length; i++) {
            const item = trackInfoBioGallery.at(i);
            if (item && item.bmp && typeof item.bmp.Dispose === "function") {
                try { item.bmp.Dispose(); } catch (e) { }
            }
        }
    }
    trackInfoBioGallery = new Array();
    trackInfoBioGalleryHoverIdx = -2;
}

function clear_track_info_bio_photo() {
    if (trackInfoBioPhotoBmp && typeof trackInfoBioPhotoBmp.Dispose === "function") {
        try { trackInfoBioPhotoBmp.Dispose(); } catch (e) { }
    }
    trackInfoBioPhotoBmp = null;
    trackInfoBioMainFileUrl = "";
    trackInfoBioMainPhotoRect = null;
    clear_track_info_bio_gallery();
}

function clear_bio_cache() {
    for (const k in trackInfoBioCache) {
        if (Object.prototype.hasOwnProperty.call(trackInfoBioCache, k)) {
            const entry = trackInfoBioCache[k];
            if (entry && entry.photo && typeof entry.photo.Dispose === "function") {
                try { entry.photo.Dispose(); } catch (e) { }
            }
            delete trackInfoBioCache[k];
        }
    }
    trackInfoBioCacheKeys.length = 0;
}

function get_bio_cache_key(lang, artist) {
    const a = String(artist || "").split("/")[0].split(";")[0].split(",")[0].trim().toLowerCase();
    if (!a) return "";
    return String(lang || "en").toLowerCase() + "|" + a;
}

function put_bio_cache(key, text, pageUrl, photoBmp) {
    if (!key) return;
    const idx = trackInfoBioCacheKeys.indexOf(key);
    if (idx >= 0) {
        trackInfoBioCacheKeys.splice(idx, 1);
    } else if (trackInfoBioCacheKeys.length >= MAX_BIO_CACHE) {
        const oldest = trackInfoBioCacheKeys.shift();
        if (oldest && trackInfoBioCache[oldest]) {
            if (trackInfoBioCache[oldest].photo && typeof trackInfoBioCache[oldest].photo.Dispose === "function") {
                try { trackInfoBioCache[oldest].photo.Dispose(); } catch (e) { }
            }
            delete trackInfoBioCache[oldest];
        }
    }
    trackInfoBioCache[key] = { text: text, url: pageUrl, photo: photoBmp || null };
    trackInfoBioCacheKeys.push(key);
}

let trackInfoSyncedLines = new Array();
let trackInfoActiveLineIdx = -1;
let trackInfoAutoScroll = true;
let trackInfoLyricsRaw = "";
let trackInfoSourceLabel = "";
let trackInfoLoading = false;
let trackInfoLyricsOffline = false;
let trackInfoCopiedUntil = 0;
let trackInfoScroll = 0;
let trackInfoTargetScroll = 0;
let trackInfoScrollAnimTimer = null;
let trackInfoLastAnimMs = 0;
let trackInfoMaxScroll = 0;
let trackInfoSbDrag = false;
let trackInfoSbGrabOffset = 0;
let trackInfoSbHover = false;
let trackInfoCloseHover = false;
let trackInfoHoverBtnId = "";
let trackInfoPressedBtnId = "";
let trackInfoMouseX = -1;
let trackInfoMouseY = -1;
let trackInfoFetchTimer = null;
let trackInfoReqId = "";
let trackInfoSpinAngle = 0;
let trackInfoSpinTimer = null;
let trackInfoBioStartMs = 0;
let trackInfoLyricsStartMs = 0;
let trackInfoSelPane = "";
let trackInfoSelAnchor = -1;
let trackInfoSelFocus = -1;
let trackInfoSelecting = false;
let trackInfoLyrHoverIdx = -1;

const TRACK_INFO_FADE_MS = 180; // Длительность плавного появления текста (мс)
let trackInfoBioAlpha = 255;
let trackInfoLyricsAlpha = 255;
let trackInfoFadeTimer = null;
let trackInfoLastFadeMs = 0;

function start_track_info_fade_timer() {
    if (trackInfoFadeTimer)
        return;
    trackInfoLastFadeMs = Date.now();
    trackInfoFadeTimer = window.SetInterval(function () {
        if (!trackInfoModalOpen) {
            window.ClearInterval(trackInfoFadeTimer);
            trackInfoFadeTimer = null;
            return;
        }
        const now = Date.now();
        const dt = Math.max(8, Math.min(80, now - trackInfoLastFadeMs));
        trackInfoLastFadeMs = now;
        const step = (255 / Math.max(40, TRACK_INFO_FADE_MS)) * dt;
        let active = false;
        if (trackInfoBioAlpha < 255) {
            trackInfoBioAlpha = Math.min(255, Math.round(trackInfoBioAlpha + step));
            active = true;
        }
        if (trackInfoLyricsAlpha < 255) {
            trackInfoLyricsAlpha = Math.min(255, Math.round(trackInfoLyricsAlpha + step));
            active = true;
        }
        const m = get_track_info_modal_layout(window.Width, window.Height);
        repaint_modal_rect(m);
        if (!active) {
            window.ClearInterval(trackInfoFadeTimer);
            trackInfoFadeTimer = null;
        }
    }, 16);
}

function get_track_info_line_at(pane, x, y, m) {
    if (pane === "bio") {
        const bbr = m.bioBodyRect;
        const bioBottom = bbr.y + bbr.h - 34;
        if (x < bbr.x || x > bbr.x + bbr.w || y < bbr.y || y > bioBottom)
            return -1;
        const idx = Math.floor((y - (bbr.y + 6) + trackInfoBioScroll) / m.lineH);
        return (idx >= 0 && idx < trackInfoBioLines.length) ? idx : -1;
    }
    if (pane === "lyrics") {
        const br = m.bodyRect;
        const lyrBottom = br.y + br.h - 34;
        if (x < br.x || x > br.x + br.w || y < br.y || y > lyrBottom)
            return -1;
        const idx = Math.floor((y - (br.y + 6) + trackInfoScroll) / m.lineH);
        return (idx >= 0 && idx < trackInfoLyricsLines.length) ? idx : -1;
    }
    if (pane === "meta") {
        const metaLines = get_track_info_meta_lines();
        if (metaLines.length === 0)
            return -1;
        const metaRightLimit = Math.min(m.infoRect.x + m.infoRect.w, m.buttonsLeftX - 10);
        if (x < m.infoRect.x || x > metaRightLimit || y < m.infoRect.y || y > m.infoRect.y + m.infoRect.h)
            return -1;
        const lineStep = 19;
        const totalMetaH = metaLines.length * lineStep;
        const startY = m.infoRect.y + Math.max(0, Math.floor((m.infoRect.h - totalMetaH) / 2));
        const idx = Math.floor((y - startY) / lineStep);
        return (idx >= 0 && idx < metaLines.length) ? idx : -1;
    }
    return -1;
}

function get_track_info_meta_lines() {
    const txtRgb = uiTheme.text & 0x00FFFFFF;
    const mutedCol = ((155 << 24) | txtRgb) >>> 0;
    const list = new Array();
    if (trackInfoData.artist) list.push({ text: trackInfoData.artist, col: uiTheme.text, f: fontPresetTitle });
    if (!trackInfoData.isRadio && trackInfoData.album) list.push({ text: trackInfoData.album, col: mutedCol, f: fontPreset });
    if (trackInfoData.title) list.push({ text: trackInfoData.title, col: uiTheme.text, f: trackInfoData.artist ? fontPreset : fontPresetTitle });
    if (trackInfoData.year) list.push({ text: trackInfoData.year, col: mutedCol, f: fontChapTime });
    return list;
}

function copy_track_info_selection() {
    if (!trackInfoSelPane || trackInfoSelAnchor < 0 || trackInfoSelFocus < 0)
        return false;
    const a = Math.min(trackInfoSelAnchor, trackInfoSelFocus);
    const b = Math.max(trackInfoSelAnchor, trackInfoSelFocus);
    const picked = new Array();
    if (trackInfoSelPane === "bio") {
        for (let i = a; i <= b && i < trackInfoBioLines.length; i++) {
            const it = trackInfoBioLines[i];
            picked.push((it && typeof it === "object") ? String(it.text || "") : String(it || ""));
        }
    } else if (trackInfoSelPane === "lyrics") {
        for (let i = a; i <= b && i < trackInfoLyricsLines.length; i++) {
            picked.push(String(trackInfoLyricsLines[i] || ""));
        }
    } else if (trackInfoSelPane === "meta") {
        const metaLines = get_track_info_meta_lines();
        for (let i = a; i <= b && i < metaLines.length; i++) {
            picked.push(String(metaLines[i].text || ""));
        }
    }
    const res = picked.join("\r\n").trim();
    if (!res)
        return false;
    try {
        if (typeof utils.SetClipboardText === "function") {
            utils.SetClipboardText(res);
            if (trackInfoSelPane === "bio")
                trackInfoBioCopiedUntil = Date.now() + 1400;
            else
                trackInfoCopiedUntil = Date.now() + 1400;
            window.Repaint();
            return true;
        }
    } catch (e) { }
    return false;
}

function update_track_info_spin_timer() {
    const needSpin = Boolean(trackInfoModalOpen && (trackInfoBioLoading || trackInfoLoading));
    if (needSpin) {
        if (!trackInfoSpinTimer) {
            trackInfoSpinTimer = window.SetInterval(function () {
                if (!trackInfoModalOpen || (!trackInfoBioLoading && !trackInfoLoading)) {
                    window.ClearInterval(trackInfoSpinTimer);
                    trackInfoSpinTimer = null;
                    return;
                }
                trackInfoSpinAngle = (trackInfoSpinAngle + 24) % 360;
                const m = get_track_info_modal_layout(window.Width, window.Height);
                repaint_modal_rect(m);
            }, 45);
        }
    } else if (trackInfoSpinTimer) {
        window.ClearInterval(trackInfoSpinTimer);
        trackInfoSpinTimer = null;
    }
}

const tiSpinnerCache = {};
let tiSpinnerCacheSig = "";

function clear_ti_spinner_ring_cache() {
    for (const k in tiSpinnerCache) {
        if (Object.prototype.hasOwnProperty.call(tiSpinnerCache, k)) {
            const bmp = tiSpinnerCache[k];
            if (bmp && typeof bmp.Dispose === "function") {
                try { bmp.Dispose(); } catch (e) { }
            }
            delete tiSpinnerCache[k];
        }
    }
    tiSpinnerCacheSig = "";
}

function get_ti_spinner_frame_bmp(size, accentCol, trackCol, stepIdx) {
    const sig = size + "_" + (accentCol >>> 0) + "_" + (trackCol >>> 0);
    if (tiSpinnerCacheSig !== sig) {
        clear_ti_spinner_ring_cache();
        tiSpinnerCacheSig = sig;
    }
    const key = String(stepIdx);
    if (!tiSpinnerCache[key]) {
        const scale = 4;
        const big = size * scale;
        const bmp = gdi.CreateImage(big, big);
        const g = bmp.GetGraphics();
        g.SetSmoothingMode(4);
        const shift = -2;
        const cx = big * 0.5 + shift;
        const cy = big * 0.5 + shift;
        const lw = Math.round(1.5 * scale);
        const r = (size * 0.5 - 3) * scale;

        g.DrawEllipse(cx - r, cy - r, r * 2, r * 2, lw, trackCol);

        const arcSegs = 36;
        const arcSpan = Math.PI * 0.72;
        const startRad = ((stepIdx * 15) * Math.PI) / 180;
        for (let j = 0; j < arcSegs; j++) {
            const t1 = j / arcSegs;
            const t2 = (j + 1) / arcSegs;
            const a1 = startRad + t1 * arcSpan;
            const a2 = startRad + t2 * arcSpan;
            const alpha = Math.max(40, Math.round(255 * t2));
            const segCol = ((alpha << 24) | (accentCol & 0x00FFFFFF)) >>> 0;
            g.DrawLine(
                cx + Math.cos(a1) * r,
                cy + Math.sin(a1) * r,
                cx + Math.cos(a2) * r,
                cy + Math.sin(a2) * r,
                lw,
                segCol
            );
        }

        bmp.ReleaseGraphics(g);
        tiSpinnerCache[key] = bmp;
    }
    return tiSpinnerCache[key];
}

function draw_ti_loading_spinner(gr, cx, cy, radius, angleDeg, accentCol, trackCol, startMs, textCol) {
    const box = Math.round(radius * 2 + 6);
    const stepIdx = Math.floor(((angleDeg % 360) + 360) % 360 / 15) % 24;
    const frameBmp = get_ti_spinner_frame_bmp(box, accentCol, trackCol, stepIdx);
    if (frameBmp) {
        gr.SetInterpolationMode(7);
        gr.DrawImage(frameBmp, Math.round(cx - box * 0.5), Math.round(cy - box * 0.5), box, box, 0, 0, frameBmp.Width, frameBmp.Height);
    }
    if (startMs > 0) {
        const secStr = ((Date.now() - startMs) / 1000).toFixed(1);
        const txtBox = Math.round(radius * 2);
        gr.GdiDrawText(secStr, fontChapTime, textCol, Math.round(cx - radius), Math.round(cy - radius), txtBox, txtBox, DT_CENTER | DT_VCENTER | DT_SINGLELINE);
    }
}

const tiRoundCircleCache = {};
const tiRoundIconCache = {};

function clear_track_info_round_caches() {
    for (const k in tiRoundCircleCache) {
        if (Object.prototype.hasOwnProperty.call(tiRoundCircleCache, k)) {
            try { tiRoundCircleCache[k].Dispose(); } catch (e) { }
            delete tiRoundCircleCache[k];
        }
    }
    for (const k in tiRoundIconCache) {
        if (Object.prototype.hasOwnProperty.call(tiRoundIconCache, k)) {
            try { tiRoundIconCache[k].Dispose(); } catch (e) { }
            delete tiRoundIconCache[k];
        }
    }
}

function get_ti_smooth_circle(size, bgCol, borderCol) {
    const key = size + "_" + (bgCol >>> 0) + "_" + (borderCol >>> 0);
    if (!tiRoundCircleCache[key]) {
        const scale = 4;
        const big = size * scale;
        const bmp = gdi.CreateImage(big, big);
        const g = bmp.GetGraphics();
        g.SetSmoothingMode(4);
        const shift = -2;
        const bw = 1.3 * scale;
        const outerD = big - 4;
        g.FillEllipse(2 + shift, 2 + shift, outerD, outerD, borderCol);
        const innerD = outerD - bw * 2;
        if (innerD > 0) {
            g.FillEllipse(2 + bw + shift, 2 + bw + shift, innerD, innerD, bgCol);
        }
        bmp.ReleaseGraphics(g);
        tiRoundCircleCache[key] = bmp;
    }
    return tiRoundCircleCache[key];
}

function get_ti_smooth_icon(iconType, size, col, isHover) {
    const key = iconType + "_" + size + "_" + (col >>> 0) + "_" + (isHover ? 1 : 0);
    if (!tiRoundIconCache[key]) {
        const scale = 4;
        const big = size * scale;
        const bmp = gdi.CreateImage(big, big);
        const g = bmp.GetGraphics();
        g.SetSmoothingMode(4);
        const shift = -2;
        const cx = big * 0.5 + shift;
        const cy = big * 0.5 + shift;
        const lw = Math.max(2, Math.round(1.4 * scale));

        if (iconType === "play") {
            const r = 4.6 * scale;
            g.FillPolygon(col, 0, [
                cx - r * 0.65, cy - r,
                cx + r * 1.05, cy,
                cx - r * 0.65, cy + r
            ]);
        } else if (iconType === "pause") {
            const bw = 2.2 * scale;
            const bh = 8.4 * scale;
            const gap = 2.2 * scale;
            g.FillSolidRect(cx - gap - bw * 0.5, cy - bh * 0.5, bw, bh, col);
            g.FillSolidRect(cx + gap - bw * 0.5, cy - bh * 0.5, bw, bh, col);
        } else if (iconType === "discogs") {
            const rOut = 6.2 * scale;
            const rMid = 2.6 * scale;
            const rIn = 1.1 * scale;
            const discCol = isHover ? 0xFF1E2024 : 0xFFE2E6EC;
            const labelCol = 0xFFD4AF37;
            g.DrawEllipse(cx - rOut, cy - rOut, rOut * 2, rOut * 2, lw, discCol);
            g.DrawEllipse(cx - rMid, cy - rMid, rMid * 2, rMid * 2, lw * 0.9, labelCol);
            g.FillEllipse(cx - rIn, cy - rIn, rIn * 2, rIn * 2, labelCol);
        } else if (iconType === "musicbrainz") {
            const mbCol = isHover ? 0xFFD95B26 : 0xFFEB743B;
            const nx = cx - 1.0 * scale;
            const rNote = 2.1 * scale;
            const x1 = nx - 2.6 * scale;
            const x2 = nx + 2.8 * scale;
            const yBot = cy + 3.6 * scale;
            const yTop = cy - 4.4 * scale;
            g.FillEllipse(x1 - rNote, yBot - rNote * 0.8, rNote * 2, rNote * 1.6, mbCol);
            g.FillEllipse(x2 - rNote, yBot - rNote * 0.8 - 1.2 * scale, rNote * 2, rNote * 1.6, mbCol);
            g.DrawLine(x1 + rNote * 0.7, yBot, x1 + rNote * 0.7, yTop, lw, mbCol);
            g.DrawLine(x2 + rNote * 0.7, yBot - 1.2 * scale, x2 + rNote * 0.7, yTop - 1.2 * scale, lw, mbCol);
            g.DrawLine(x1 + rNote * 0.5, yTop, x2 + rNote * 0.9, yTop - 1.2 * scale, lw * 1.4, mbCol);
        } else if (iconType === "youtube") {
            const rw = 12.2 * scale;
            const rh = 8.6 * scale;
            const ytRed = 0xFFFF1E1E;
            g.FillRoundRect(cx - rw * 0.5, cy - rh * 0.5, rw, rh, 2.4 * scale, 2.4 * scale, ytRed);
            const pr = 2.5 * scale;
            g.FillPolygon(0xFFFFFFFF, 0, [
                cx - pr * 0.55, cy - pr * 0.9,
                cx + pr * 0.95, cy,
                cx - pr * 0.55, cy + pr * 0.9
            ]);
        } else if (iconType === "yandex") {
            const yaBg = 0xFFFFCC00;
            const rBadge = 6.6 * scale;
            g.FillEllipse(cx - rBadge, cy - rBadge, rBadge * 2, rBadge * 2, yaBg);
            const fY = gdi.Font("Segoe UI", Math.round(9.5 * scale), 1);
            g.GdiDrawText("Я", fY, 0xFF141414, 0, shift - Math.round(0.4 * scale), big, big, DT_CENTER | DT_VCENTER | DT_SINGLELINE);
            if (typeof fY.Dispose === "function") { try { fY.Dispose(); } catch (e) { } }
        } else if (iconType === "google") {
            const gBlue = isHover ? 0xFF2B6DE0 : 0xFF4285F4;
            const fG = gdi.Font("Segoe UI", Math.round(11.5 * scale), 1);
            g.GdiDrawText("G", fG, gBlue, 0, shift, big, big, DT_CENTER | DT_VCENTER | DT_SINGLELINE);
            if (typeof fG.Dispose === "function") { try { fG.Dispose(); } catch (e) { } }
        } else if (iconType === "lrclib") {
            const lrcCol = isHover ? 0xFF10B981 : 0xFF34D399;
            const fL = gdi.Font("Segoe UI", Math.round(11.5 * scale), 1);
            g.GdiDrawText("L", fL, lrcCol, 0, shift, big, big, DT_CENTER | DT_VCENTER | DT_SINGLELINE);
            if (typeof fL.Dispose === "function") { try { fL.Dispose(); } catch (e) { } }
        } else if (iconType === "autoscroll") {
            const aCol = isHover ? 0xFF1E2024 : col;
            const lw = Math.max(1.2, 1.35 * scale);
            const dx = 4.2 * scale;
            const dy = 3.5 * scale;
            const yTop = cy - 3.8 * scale;
            const yBot = cy + 0.6 * scale;
            g.DrawLine(cx - dx, yTop, cx, yTop + dy, lw, aCol);
            g.DrawLine(cx, yTop + dy, cx + dx, yTop, lw, aCol);
            g.DrawLine(cx - dx, yBot, cx, yBot + dy, lw, aCol);
            g.DrawLine(cx, yBot + dy, cx + dx, yBot, lw, aCol);
        } else if (iconType === "copy") {
            const wBox = 6.6 * scale;
            const hBox = 8.0 * scale;
            const off = 2.2 * scale;
            g.DrawRoundRect(cx - wBox * 0.5 - off * 0.5, cy - hBox * 0.5 - off * 0.5, wBox, hBox, 1.2 * scale, 1.2 * scale, lw * 0.9, col);
            g.DrawRoundRect(cx - wBox * 0.5 + off * 0.7, cy - hBox * 0.5 + off * 0.7, wBox, hBox, 1.2 * scale, 1.2 * scale, lw * 0.9, col);
        } else if (iconType === "copied") {
            const k = 1.2 * scale;
            g.FillPolygon(col, 0, [
                cx - 4.2 * k, cy - 0.1 * k,
                cx - 3.1 * k, cy - 1.2 * k,
                cx - 1.0 * k, cy + 0.9 * k,
                cx + 3.5 * k, cy - 3.6 * k,
                cx + 4.6 * k, cy - 2.5 * k,
                cx - 1.0 * k, cy + 3.1 * k
            ]);
        }

        bmp.ReleaseGraphics(g);
        tiRoundIconCache[key] = bmp;
    }
    return tiRoundIconCache[key];
}

function draw_ti_round_button(gr, btn, isActive, isHover, isPressed) {
    const pScale = isPressed ? 0.91 : 1.0;
    const bw = Math.round(btn.w * pScale);
    const bh = Math.round(btn.h * pScale);
    const bx = btn.x + Math.floor((btn.w - bw) / 2);
    const by = btn.y + Math.floor((btn.h - bh) / 2) + (isPressed ? 1 : 0);

    const idleBg = 0xFF222428;
    const idleBorder = 0xFF555A64;
    const hoverBg = 0xFFE6E9EF;
    const activeBg = 0xFF343840;

    const bgCol = isHover ? hoverBg : (isActive ? activeBg : idleBg);
    const borderCol = (isHover || isActive) ? uiTheme.accent : idleBorder;
    const iconCol = isHover ? 0xFF1E2024 : (isActive ? uiTheme.accent : 0xFFC4C8D0);

    gr.SetInterpolationMode(7);
    const circleBmp = get_ti_smooth_circle(bw, bgCol, borderCol);
    gr.DrawImage(circleBmp, bx, by, bw, bh, 0, 0, circleBmp.Width, circleBmp.Height);

    const iconBmp = get_ti_smooth_icon(btn.icon, bw, iconCol, isHover);
    gr.DrawImage(iconBmp, bx, by, bw, bh, 0, 0, iconBmp.Width, iconBmp.Height);
}

function tr_ti(key, fallback) {
    if (typeof L === "function") {
        const val = L(key);
        if (val && val !== key)
            return val;
    }
    return fallback;
}

function cleanup_track_info_temp_files(reqId) {
    if (!reqId)
        return;
    const tempDir = (typeof SYS_TEMP_DIR !== "undefined" ? SYS_TEMP_DIR : (ROOT_DIR + "Data" + BS));
    try {
        const fso = new ActiveXObject("Scripting.FileSystemObject");
        const files = [
            tempDir + "radobar_lyr_" + reqId + ".vbs",
            tempDir + "radobar_lyr_" + reqId + ".txt",
            tempDir + "radobar_lyr_" + reqId + ".txt.tmp"
        ];
        for (let i = 0; i < files.length; i++) {
            try {
                if (fso.FileExists(files[i])) fso.DeleteFile(files[i], true);
            } catch (e) { }
        }
    } catch (e) { }
}

function stop_track_info_fetch() {
    if (trackInfoFetchTimer) {
        window.ClearInterval(trackInfoFetchTimer);
        trackInfoFetchTimer = null;
    }
    if (trackInfoReqId) {
        const oldId = trackInfoReqId;
        trackInfoReqId = "";
        cleanup_track_info_temp_files(oldId);
        window.SetTimeout(function () {
            cleanup_track_info_temp_files(oldId);
        }, 2500);
    }
    trackInfoLoading = false;
    trackInfoLyricsStartMs = 0;
    update_track_info_spin_timer();
}

function cleanup_track_info_bio_temp_files(reqId) {
    if (!reqId) return;
    const tempDir = (typeof SYS_TEMP_DIR !== "undefined" ? SYS_TEMP_DIR : (ROOT_DIR + "Data" + BS));
    try {
        const fso = new ActiveXObject("Scripting.FileSystemObject");
        const files = [
            tempDir + "radobar_bio_" + reqId + ".vbs",
            tempDir + "radobar_bio_" + reqId + ".txt",
            tempDir + "radobar_bio_" + reqId + ".txt.tmp",
            tempDir + "radobar_bio_" + reqId + ".jpg"
        ];
        for (let i = 0; i < files.length; i++) {
            try {
                if (fso.FileExists(files[i])) fso.DeleteFile(files[i], true);
            } catch (e) { }
        }
    } catch (e) { }
}

function stop_track_info_bio_fetch() {
    if (trackInfoBioFetchTimer) {
        window.ClearInterval(trackInfoBioFetchTimer);
        trackInfoBioFetchTimer = null;
    }
    if (trackInfoBioReqId) {
        const oldId = trackInfoBioReqId;
        trackInfoBioReqId = "";
        cleanup_track_info_bio_temp_files(oldId);
        window.SetTimeout(function () {
            cleanup_track_info_bio_temp_files(oldId);
        }, 1500);
        window.SetTimeout(function () {
            cleanup_track_info_bio_temp_files(oldId);
        }, 4000);
    }
    trackInfoBioLoading = false;
    trackInfoBioStartMs = 0;
    update_track_info_spin_timer();
}

function close_track_info_modal(silent) {
    if (!trackInfoModalOpen && !trackInfoFetchTimer && !trackInfoBioFetchTimer)
        return;
    trackInfoModalOpen = false;
    trackInfoSbDrag = false;
    trackInfoBioSbDrag = false;
    trackInfoSelecting = false;
    trackInfoLyrHoverIdx = -1;
    trackInfoSelPane = "";
    trackInfoSelAnchor = -1;
    trackInfoSelFocus = -1;
    trackInfoHoverBtnId = "";
    trackInfoPressedBtnId = "";
    if (trackInfoScrollAnimTimer) {
        window.ClearInterval(trackInfoScrollAnimTimer);
        trackInfoScrollAnimTimer = null;
    }
    if (trackInfoFadeTimer) {
        window.ClearInterval(trackInfoFadeTimer);
        trackInfoFadeTimer = null;
    }
    if (trackInfoSpinTimer) {
        window.ClearInterval(trackInfoSpinTimer);
        trackInfoSpinTimer = null;
    }
    stop_track_info_fetch();
    stop_track_info_bio_fetch();
    trackInfoLyricsLines = new Array();
    trackInfoSyncedLines = new Array();
    trackInfoActiveLineIdx = -1;
    trackInfoLyricsRaw = "";
    clear_track_info_bio_photo();
    trackInfoBioLines = new Array();
    trackInfoBioRaw = "";
    trackInfoBioUrl = "";
    trackInfoBioActiveLang = "";
    trackInfoBioForcedLang = "";
    trackInfoBioResolvedArtist = "";
    clear_modal_base_bmp();
    window.SetTimeout(cleanup_stale_track_info_temp_files, 1200);
    schedule_safe_gc();

    if (!silent) {
        window.NotifyOthers("modal_closed", "");
        window.Repaint();
    }
}

function is_track_info_target_playing() {
    if (!fb.IsPlaying)
        return false;
    const np = fb.GetNowPlaying();
    if (!np || !trackInfoData.path)
        return false;
    return String(np.Path).toLowerCase() === String(trackInfoData.path).toLowerCase() &&
        Number(np.SubSong || 0) === Number(trackInfoData.subSong || 0);
}

const LRC_TAG_RE = new RegExp("\\[(\\d{1,2}):(\\d{2})(?:\\.(\\d{1,3}))?\\]", "g");
const LRC_STRIP_RE = new RegExp("\\[\\d{1,2}:\\d{2}(?:\\.\\d{1,3})?\\]", "g");

function parse_synced_lrc_lines(lrcText, maxWidth) {
    const out = new Array();
    const raw = String(lrcText || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    const lines = raw.split("\n");
    const f = get_input_font();
    const tmp = gdi.CreateImage(1, 1);
    const g = tmp.GetGraphics();

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line)
            continue;
        LRC_TAG_RE.lastIndex = 0;
        const times = new Array();
        let match;
        while ((match = LRC_TAG_RE.exec(line)) !== null) {
            const mins = parseInt(match[1], 10) || 0;
            const secs = parseInt(match[2], 10) || 0;
            const msRaw = match[3] || "0";
            const frac = parseInt(msRaw, 10) / Math.pow(10, msRaw.length);
            times.push(mins * 60 + secs + frac);
        }
        if (times.length === 0)
            continue;
        const cleanTxt = line.replace(LRC_STRIP_RE, "").trim();
        if (!cleanTxt)
            continue;
        for (let t = 0; t < times.length; t++) {
            out.push({ time: times[t], text: cleanTxt });
        }
    }
    out.sort(function (a, b) { return a.time - b.time; });
    const wrapped = new Array();
    for (let j = 0; j < out.length; j++) {
        const item = out[j];
        if (g.CalcTextWidth(item.text, f) <= maxWidth) {
            wrapped.push({ time: item.time, text: item.text });
            continue;
        }
        const words = item.text.split(/\s+/);
        let cur = "";
        for (let w = 0; w < words.length; w++) {
            const word = words[w];
            const test = cur ? (cur + " " + word) : word;
            if (g.CalcTextWidth(test, f) <= maxWidth) {
                cur = test;
            } else {
                if (cur) wrapped.push({ time: item.time, text: cur });
                cur = word;
            }
        }
        if (cur) wrapped.push({ time: item.time, text: cur });
    }
    tmp.ReleaseGraphics(g);
    tmp.Dispose();
    return wrapped;
}

function wrap_lyrics_text_to_lines(rawText, maxWidth) {
    const out = new Array();
    const clean = String(rawText || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
    if (!clean)
        return out;
    const f = get_input_font();
    const tmp = gdi.CreateImage(1, 1);
    const g = tmp.GetGraphics();
    const paras = clean.split("\n");
    for (let i = 0; i < paras.length; i++) {
        const pLine = paras[i].trim();
        if (pLine === "") {
            out.push("");
            continue;
        }
        const wrapped = g.EstimateLineWrap(pLine, f, maxWidth);
        if (Array.isArray(wrapped) && wrapped.length >= 2) {
            for (let k = 0; k < wrapped.length; k += 2) {
                out.push(String(wrapped[k] || "").trim());
            }
        } else {
            out.push(pLine);
        }
    }
    tmp.ReleaseGraphics(g);
    tmp.Dispose();
    return out;
}

function is_wiki_article_photo_file(fileTitle, mainPageImageName) {
    const raw = String(fileTitle || "").trim();
    if (!raw) return false;
    const noPrefix = raw.replace(/^[^:]+:/, "");
    const low = noPrefix.toLowerCase();
    if (!/\.(jpg|jpeg|png|webp)$/.test(low))
        return false;
    if (mainPageImageName && low === String(mainPageImageName).toLowerCase())
        return false;
    if (/^(flag_of_|commons-logo|wikiquote-logo|wikisource-logo|wiktionary-logo|wikinews-logo|wikiversity-logo|wikibooks-logo|wikidata-logo|padlock|ambox|crystal_clear|nuvola_|gnome-|gtk-|fairuse|replace_this|no_free|question_book|speaker|loudspeaker|musical_note|treble_clef|star_|featured_article|good_article|semi-protection|edit-clear)/.test(low))
        return false;
    if (/(?:^|[_\s-])(icon|logo|flag|stub|banner|pictogram|symbol|emblem|coat_of_arms)(?:[_\s.-]|$)/.test(low))
        return false;
    return true;
}

function format_wiki_file_caption(fileTitle) {
    return String(fileTitle || "")
        .replace(/^[^:]+:/, "")
        .replace(/\.[a-z0-9]{2,5}$/i, "")
        .replace(/_/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}

function build_wiki_file_page_url(langCode, fileTitle) {
    const sl = String.fromCharCode(47);
    const dot = String.fromCharCode(46);
    const slug = encodeURIComponent(String(fileTitle || "").replace(/ /g, "_"));
    return "https:" + sl + sl + (langCode || "en") + dot + "wikipedia" + dot + "org" + sl + "wiki" + sl + slug;
}

function rebuild_track_info_bio_lines() {
    const m = get_track_info_modal_layout(window.Width, window.Height);
    const boxW = (m && m.bioBodyRect && m.bioBodyRect.w > 0) ? m.bioBodyRect.w : m.bodyRect.w;
    const textW = Math.max(120, boxW - 24);
    const photoOffX = trackInfoBioPhotoBmp ? (trackInfoBioPhotoBmp.Width + 10) : 0;
    const photoClearH = trackInfoBioPhotoBmp ? (trackInfoBioPhotoBmp.Height + 6) : 0;
    trackInfoBioLines = wrap_bio_text_with_photo(trackInfoBioRaw, textW, photoOffX, photoClearH, m.lineH, trackInfoBioGallery);
}

function wrap_bio_text_with_photo(rawText, fullWidth, photoOffsetX, photoClearH, lineH, galleryItems) {
    const out = new Array();
    const clean = String(rawText || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
    if (!clean)
        return out;
    const f = get_input_font();
    const tmp = gdi.CreateImage(1, 1);
    const g = tmp.GetGraphics();
    const paras = clean.split("\n");
    const narrowW = Math.max(80, fullWidth - photoOffsetX);

    const gal = Array.isArray(galleryItems) ? galleryItems : new Array();
    const nonEmptyParas = new Array();
    for (let p = 0; p < paras.length; p++) {
        if (paras[p].trim() !== "") nonEmptyParas.push(p);
    }
    const insertAfterParaMap = {};
    if (gal.length > 0 && nonEmptyParas.length >= 2) {
        const step = Math.max(1, Math.floor(nonEmptyParas.length / (gal.length + 1)));
        for (let gi = 0; gi < gal.length; gi++) {
            const targetIdx = Math.min(nonEmptyParas.length - 1, (gi + 1) * step - 1);
            const realParaIdx = nonEmptyParas.at(targetIdx);
            if (insertAfterParaMap[realParaIdx] === undefined) {
                insertAfterParaMap[realParaIdx] = gi;
            }
        }
    }

    for (let i = 0; i < paras.length; i++) {
        let rem = paras[i].trim();
        if (rem === "") {
            out.push({ text: "", sidePhoto: false });
            continue;
        }
        while (rem.length > 0) {
            const curY = out.length * lineH;
            const besidePhoto = (photoOffsetX > 0 && curY < photoClearH);
            const availW = besidePhoto ? narrowW : fullWidth;
            const wrapped = g.EstimateLineWrap(rem, f, availW);
            if (Array.isArray(wrapped) && wrapped.length >= 2) {
                const firstLine = String(wrapped[0] || "").trim();
                if (wrapped.length >= 4) {
                    rem = rem.slice(String(wrapped[0] || "").length).trim();
                } else {
                    rem = "";
                }
                out.push({ text: firstLine, sidePhoto: besidePhoto, justify: rem.length > 0 });
            } else {
                out.push({ text: rem, sidePhoto: besidePhoto, justify: false });
                rem = "";
            }
        }
        if (insertAfterParaMap[i] !== undefined) {
            const galIdx = insertAfterParaMap[i];
            const gItem = gal.at(galIdx);
            if (gItem && gItem.bmp) {
                const blockH = gItem.bmp.Height + 24;
                const slotCount = Math.max(2, Math.ceil(blockH / lineH));
                for (let s = 0; s < slotCount; s++) {
                    out.push({
                        text: "",
                        sidePhoto: false,
                        galleryIdx: galIdx,
                        gallerySlot: s,
                        gallerySlotsTotal: slotCount
                    });
                }
            }
        }
    }
    tmp.ReleaseGraphics(g);
    tmp.Dispose();
    return out;
}

function start_wikipedia_bio_gallery_fetch(langCode, fileTitlesArr) {
    stop_track_info_bio_gallery_fetch();
    if (!Array.isArray(fileTitlesArr) || fileTitlesArr.length === 0)
        return;
    if (typeof is_internet_allowed === "function" && !is_internet_allowed())
        return;

    const pageTitleArg = String(fileTitlesArr.at(0) || "").trim();
    const mainImgArg = String(fileTitlesArr.at(1) || "").trim();
    if (!pageTitleArg)
        return;

    const reqId = Date.now() + "_" + Math.floor(Math.random() * 100000);
    trackInfoBioGalleryReqId = reqId;
    const tempDir = (typeof SYS_TEMP_DIR !== "undefined" ? SYS_TEMP_DIR : (ROOT_DIR + "Data" + BS));
    const vbsPath = tempDir + "radobar_bgal_" + reqId + ".vbs";
    const outPath = tempDir + "radobar_bgal_" + reqId + ".txt";

    const sl = String.fromCharCode(47);
    const dot = String.fromCharCode(46);
    const proto = "https:" + sl + sl;
    const apiUrl = proto + (langCode || "en") + dot + "wikipedia" + dot + "org" + sl + "w" + sl + "api" + dot + "php?action=query&generator=images&gimlimit=20&prop=imageinfo&iiprop=url&iiurlwidth=360&utf8=1&format=json&titles=" + encodeURIComponent(pageTitleArg);
    const appVer = (typeof load_radobar_config === "function" && load_radobar_config().version) || "1.0";
    const userAgentStr = "Radobar" + sl + appVer;

    const vbsLines = [
        'On Error Resume Next',
        'Set http = CreateObject("WinHttp.WinHttpRequest.5.1")',
        'http.Option(9) = 2048',
        'http.SetTimeouts 4000, 4000, 6500, 6500',
        'http.Open "GET", "' + apiUrl + '", False',
        'http.SetRequestHeader "User-Agent", "' + userAgentStr + '"',
        'http.SetRequestHeader "Api-User-Agent", "' + userAgentStr + '"',
        'http.Send',
        'jsonTxt = ""',
        'If Err.Number = 0 And http.Status = 200 Then',
        '    Set stm = CreateObject("ADODB.Stream")',
        '    stm.Type = 1',
        '    stm.Open',
        '    stm.Write http.ResponseBody',
        '    stm.Position = 0',
        '    stm.Type = 2',
        '    stm.Charset = "utf-8"',
        '    jsonTxt = stm.ReadText',
        '    stm.Close',
        'End If',
        'bs = Chr(92)',
        'qt = Chr(34)',
        'Set re = New RegExp',
        're.Pattern = qt & "thumburl" & qt & bs & "s*:" & bs & "s*" & qt & "([^" & qt & "]+)" & qt',
        're.IgnoreCase = True',
        're.Global = True',
        'Set m = re.Execute(jsonTxt)',
        'savedList = ""',
        'savedCnt = 0',
        'For idx = 0 To m.Count - 1',
        '    If savedCnt >= 4 Then Exit For',
        '    u = Replace(m(idx).SubMatches(0), bs & "/", "/")',
        '    uLow = LCase(u)',
        '    If InStr(uLow, ".svg") = 0 And InStr(uLow, "flag_of_") = 0 And InStr(uLow, "logo") = 0 And InStr(uLow, "icon") = 0 And InStr(uLow, "padlock") = 0 And InStr(uLow, "ambox") = 0 Then',
        '        dst = "' + tempDir + 'radobar_bgal_' + reqId + '_" & savedCnt & ".jpg"',
        '        Err.Clear',
        '        Set h2 = CreateObject("WinHttp.WinHttpRequest.5.1")',
        '        h2.SetTimeouts 4000, 4000, 6500, 6500',
        '        h2.Open "GET", u, False',
        '        h2.SetRequestHeader "User-Agent", "' + userAgentStr + '"',
        '        h2.Send',
        '        If Err.Number = 0 And h2.Status = 200 Then',
        '            Set s2 = CreateObject("ADODB.Stream")',
        '            s2.Type = 1',
        '            s2.Open',
        '            s2.Write h2.ResponseBody',
        '            If s2.Size > 512 Then',
        '                s2.SaveToFile dst, 2',
        '                savedList = savedList & savedCnt & "|"',
        '                savedCnt = savedCnt + 1',
        '            End If',
        '            s2.Close',
        '        End If',
        '    End If',
        'Next',
        'Set outStm = CreateObject("ADODB.Stream")',
        'outStm.Type = 2',
        'outStm.Charset = "utf-8"',
        'outStm.Open',
        'outStm.WriteText savedList & vbLf & jsonTxt',
        'outStm.SaveToFile "' + outPath + '.tmp", 2',
        'outStm.Close',
        'Set fsoMove = CreateObject("Scripting.FileSystemObject")',
        'If fsoMove.FileExists("' + outPath + '") Then fsoMove.DeleteFile "' + outPath + '", True',
        'fsoMove.MoveFile "' + outPath + '.tmp", "' + outPath + '"'
    ];

    try {
        utils.WriteTextFile(vbsPath, vbsLines.join("\r\n"));
        const wsh = new ActiveXObject("WScript.Shell");
        wsh.Run('wscript.exe ' + sl + sl + 'B ' + sl + sl + 'Nologo "' + vbsPath + '"', 0, false);
        let ticks = 0;
        trackInfoBioGalleryTimer = window.SetInterval(function () {
            ticks++;
            if (!trackInfoModalOpen) {
                stop_track_info_bio_gallery_fetch();
                return;
            }
            if (utils.IsFile(outPath)) {
                let raw = "";
                try { raw = String(utils.ReadTextFile(outPath) || "").replace(/^\uFEFF/, ""); } catch (e) { }
                const nl = raw.indexOf("\n");
                const jsonPart = (nl >= 0 ? raw.slice(nl + 1) : "").trim();
                const urlMap = {};
                const titleListOrdered = new Array();
                if (jsonPart) {
                    try {
                        const parsed = JSON.parse(jsonPart);
                        const pages = parsed && parsed.query && parsed.query.pages;
                        if (pages) {
                            const pKeys = Object.keys(pages);
                            for (let k = 0; k < pKeys.length; k++) {
                                const po = pages[pKeys.at(k)];
                                if (po && po.title && is_wiki_article_photo_file(po.title, mainImgArg) && Array.isArray(po.imageinfo) && po.imageinfo.length > 0) {
                                    const ii = po.imageinfo.at(0);
                                    urlMap[po.title] = String(ii.descriptionurl || build_wiki_file_page_url(langCode, po.title));
                                    titleListOrdered.push(po.title);
                                    if (titleListOrdered.length >= 4) break;
                                }
                            }
                        }
                    } catch (e) { }
                }
                const loadedItems = new Array();
                for (let g = 0; g < 4; g++) {
                    const imgFile = tempDir + "radobar_bgal_" + reqId + "_" + g + ".jpg";
                    if (utils.IsFile(imgFile)) {
                        const rawBmp = load_image_unlocked(imgFile);
                        if (rawBmp) {
                            const maxW = 240;
                            const maxH = 148;
                            const sc = Math.min(1, Math.min(maxW / rawBmp.Width, maxH / rawBmp.Height));
                            const resized = rawBmp.Resize(
                                Math.max(1, Math.round(rawBmp.Width * sc)),
                                Math.max(1, Math.round(rawBmp.Height * sc))
                            );
                            if (resized !== rawBmp && typeof rawBmp.Dispose === "function") {
                                try { rawBmp.Dispose(); } catch (e) { }
                            }
                            const fTitle = titleListOrdered.at(g) || "";
                            loadedItems.push({
                                bmp: resized,
                                title: fTitle,
                                caption: format_wiki_file_caption(fTitle),
                                url: urlMap[fTitle] || build_wiki_file_page_url(langCode, fTitle),
                                rect: null
                            });
                        }
                    }
                }
                stop_track_info_bio_gallery_fetch();
                if (loadedItems.length > 0) {
                    clear_track_info_bio_gallery();
                    trackInfoBioGallery = loadedItems;
                    rebuild_track_info_bio_lines();
                    window.Repaint();
                }
            } else if (ticks >= 220) {
                stop_track_info_bio_gallery_fetch();
            }
        }, 60);
    } catch (e) {
        stop_track_info_bio_gallery_fetch();
    }
}
function draw_justified_bio_line(gr, text, fontObj, col, x, y, maxW, lineH) {
    const words = String(text || "").trim().split(/\s+/);
    if (words.length <= 1) {
        gr.GdiDrawText(text, fontObj, col, x, y, maxW, lineH, DT_LEFT | DT_VCENTER | DT_SINGLELINE);
        return;
    }
    let wordsW = 0;
    const widths = new Array();
    for (let i = 0; i < words.length; i++) {
        const w = gr.CalcTextWidth(words[i], fontObj);
        widths.push(w);
        wordsW += w;
    }
    const gaps = words.length - 1;
    const extraSpace = maxW - wordsW;
    if (extraSpace <= 0 || (extraSpace / gaps) > 18) {
        gr.GdiDrawText(text, fontObj, col, x, y, maxW, lineH, DT_LEFT | DT_VCENTER | DT_SINGLELINE);
        return;
    }
    const stepSpace = extraSpace / gaps;
    let curX = x;
    for (let i = 0; i < words.length; i++) {
        const w = widths[i];
        gr.GdiDrawText(words[i], fontObj, col, Math.round(curX), y, Math.ceil(w) + 4, lineH, DT_LEFT | DT_VCENTER | DT_SINGLELINE);
        curX += w + stepSpace;
    }
}

function apply_resized_bio_photo(srcBmp) {
    clear_track_info_bio_photo();
    if (!srcBmp) return;
    const maxW = 86;
    const maxH = 86;
    const s = Math.min(maxW / srcBmp.Width, maxH / srcBmp.Height);
    trackInfoBioPhotoBmp = srcBmp.Resize(
        Math.max(1, Math.round(srcBmp.Width * s)),
        Math.max(1, Math.round(srcBmp.Height * s))
    );
}

function set_track_info_bio(rawText, pageUrl, photoBmp, activeLang) {
    const withoutFooters = String(rawText || "")
        .replace(/\n={2,}\s*(?:Примечания|Ссылки|Литература|Источники|См\.\s*также|Дискография|Фильмография|Видеография|Туры|Награды(?:\s+и\s+номинации)?|(?:Концертная\s+)?[Вв]ременная\s+шкала|Хронология|References|External\s+links|Further\s+reading|See\s+also|Notes|Citations|Discography|Filmography|Videography|Tours|Awards(?:\s+and\s+nominations)?|Timeline|Band\s+members\s+timeline)\s*={2,}[\s\S]*$/i, "");
    const cleanedWiki = withoutFooters
        .replace(/[\u00A0\u2009\u202F]/g, " ")
        .replace(/&mdash;|&ndash;|\u2014/g, "\u2013")
        .replace(/^\s*[\u2191\^]\s*.*$/gm, "")
        .replace(/^={2,}\s*(.+?)\s*={2,}\s*$/gm, "\n$1:")
        .replace(/"([^"\n]+)"/g, function (_, inner) { return '"' + inner.replace(/^\s+|\s+$/g, "") + '"'; })
        .replace(/([^\s\(\[\{\n"«“])("[^"\n]+")/g, "$1 $2")
        .replace(/([^\s\(\[\{\n"«“])([«“])/g, "$1 $2")
        .replace(/\s+([»”])/g, "$1")
        .replace(/\n{3,}/g, "\n\n")
        .replace(/(?:\n+[^\n:]{1,60}:)+\s*$/g, "")
        .trim();
    trackInfoBioRaw = cleanedWiki;
    trackInfoBioUrl = String(pageUrl || "").trim();
    trackInfoBioActiveLang = String(activeLang || "").toLowerCase();
    trackInfoBioScroll = 0;
    if (trackInfoSelPane === "bio") {
        trackInfoSelPane = "";
        trackInfoSelAnchor = -1;
        trackInfoSelFocus = -1;
    }
    apply_resized_bio_photo(photoBmp);
    rebuild_track_info_bio_lines();
    if (trackInfoBioLines.length > 0) {

        trackInfoBioAlpha = 0;
        start_track_info_fade_timer();
    } else {
        trackInfoBioAlpha = 255;
    }
}


function on_track_info_lang_changed() {
    if (!trackInfoModalOpen) return;
    trackInfoBioForcedLang = "";
    if (trackInfoData.artist) {
        start_wikipedia_bio_fetch(trackInfoData.artist);
    }
    window.Repaint();
}

function get_dict_list_for_lang(langCode, keyName) {
    let raw = "";
    const curUiLang = (typeof uiTheme !== "undefined" && uiTheme && uiTheme.lang) ? String(uiTheme.lang).toLowerCase() : "en";
    if (langCode === curUiLang) {
        raw = tr_ti(keyName, "");
    } else if (typeof ROOT_DIR !== "undefined" && typeof BS !== "undefined") {
        try {
            const fPath = ROOT_DIR + "Data" + BS + "Langs" + BS + langCode + ".json";
            if (utils.IsFile(fPath)) {
                const obj = JSON.parse(String(utils.ReadTextFile(fPath) || "").replace(/^\uFEFF/, ""));
                if (obj && obj[keyName]) {
                    raw = String(obj[keyName]);
                }
            }
        } catch (e) { }
    }
    if (!raw)
        return new Array();
    const parts = raw.split("|");
    const out = new Array();
    for (let i = 0; i < parts.length; i++) {
        const item = String(parts.at(i) || "").trim();
        if (item) out.push(item);
    }
    return out;
}

function is_wiki_page_disambig(pObj, disambigMarkers) {
    if (!pObj || typeof pObj !== "object")
        return true;
    if (pObj.pageprops && Object.prototype.hasOwnProperty.call(pObj.pageprops, "disambiguation"))
        return true;
    const txt = String(pObj.extract || "");
    if (!txt)
        return true;
    if (Array.isArray(disambigMarkers)) {
        for (let i = 0; i < disambigMarkers.length; i++) {
            const mk = String(disambigMarkers.at(i) || "").trim();
            if (mk && txt.indexOf(mk) >= 0)
                return true;
        }
    }
    return false;
}

function is_wiki_page_relevant(pObj, minLen, requireMusic, articleLang) {
    if (!pObj || typeof pObj !== "object" || Object.prototype.hasOwnProperty.call(pObj, "missing"))
        return false;
    const clean = String(pObj.extract || "").trim();
    if (clean.length < minLen)
        return false;
    if (!requireMusic)
        return true;
    const lg = String(articleLang || "en").toLowerCase();
    const titleLow = String(pObj.title || "").toLowerCase();
    const sufList = get_dict_list_for_lang(lg, "wiki_disambig_suffixes");
    for (let s = 0; s < sufList.length; s++) {
        const suf = String(sufList.at(s) || "").trim().toLowerCase();
        if (suf && titleLow.indexOf(suf) >= 0) {
            return true;
        }
    }
    if (Array.isArray(pObj.categories) && pObj.categories.length > 0) {
        const catRoots = get_dict_list_for_lang(lg, "wiki_artist_categories");
        for (let c = 0; c < pObj.categories.length; c++) {
            const cObj = pObj.categories.at(c);
            const cTitle = String((cObj && cObj.title) || "").toLowerCase();
            if (!cTitle)
                continue;
            for (let k = 0; k < catRoots.length; k++) {
                const root = String(catRoots.at(k) || "").trim().toLowerCase();
                if (root && cTitle.indexOf(root) >= 0) {
                    return true;
                }
            }
        }
    }
    return false;
}

function is_wiki_title_matching_artist(pageTitle, artistName, strictMode) {
    if (!strictMode)
        return true;
    const tClean = clean_match_text(pageTitle);
    const aClean = clean_match_text(artistName);
    if (!tClean || !aClean)
        return false;
    if (tClean === aClean)
        return true;
    const aTokens = aClean.split(" ");
    const tTokens = tClean.split(" ");
    const sigA = new Array();
    for (let i = 0; i < aTokens.length; i++) {
        const tok = aTokens.at(i);
        if (!tok || tok === "the" || tok === "dj" || tok.length < 2)
            continue;
        sigA.push(tok);
    }
    if (sigA.length === 0) {
        return tClean === aClean;
    }
    for (let j = 0; j < sigA.length; j++) {
        if (tTokens.indexOf(sigA.at(j)) < 0)
            return false;
    }
    let extraTitleWords = 0;
    for (let k = 0; k < tTokens.length; k++) {
        const tTok = tTokens.at(k);
        if (!tTok || tTok === "the" || tTok === "dj" || tTok.length < 2)
            continue;
        if (sigA.indexOf(tTok) < 0) {
            extraTitleWords++;
        }
    }
    return extraTitleWords === 0;
}

function split_collab_artists_list(artistName) {
    const src = String(artistName || "").trim();
    if (!src)
        return new Array();
    const unified = src
        .replace(/\s+(?:feat\.?|ft\.?|featuring|vs\.?|versus|pres\.?|presents|with|при\s+уч\.?)\s+/gi, " , ")
        .replace(/\s+(?:&|and|и|\+|[x×])\s+/gi, " , ")
        .replace(/[;]/g, " , ");
    const parts = unified.split(",");
    const out = new Array();
    for (let i = 0; i < parts.length; i++) {
        const p = String(parts.at(i) || "").replace(/\s*[\(\[][^\)\]]*[\)\]]/g, " ").replace(/\s+/g, " ").trim();
        if (p && p.toLowerCase() !== src.toLowerCase() && out.indexOf(p) < 0) {
            out.push(p);
        }
    }
    return out;
}

function pick_best_wiki_page(pagesObj, preferredTitles, minLen, requireMusic, articleLang, disambigMarkers, artistName, strictSearchTitle, fromSearchStep) {
    if (!pagesObj || typeof pagesObj !== "object")
        return null;
    const pageKeys = Object.keys(pagesObj);
    const validPages = new Array();
    for (let i = 0; i < pageKeys.length; i++) {
        const pObj = pagesObj[pageKeys.at(i)];
        if (!pObj || typeof pObj !== "object" || Object.prototype.hasOwnProperty.call(pObj, "missing"))
            continue;
        if (is_wiki_page_disambig(pObj, disambigMarkers)) {
            if (typeof dbg_log === "function") {
                dbg_log("WIKI page=" + JSON.stringify(pObj.title || "") + " | disambig=1 | rel=0");
            }
            continue;
        }
        const titleOk = !fromSearchStep || is_wiki_title_matching_artist(pObj.title, artistName, strictSearchTitle);
        const isRel = titleOk && is_wiki_page_relevant(pObj, minLen, requireMusic, articleLang);
        if (typeof dbg_log === "function") {
            const catCnt = Array.isArray(pObj.categories) ? pObj.categories.length : 0;
            dbg_log("WIKI page=" + JSON.stringify(pObj.title || "") + " | len=" + String(pObj.extract || "").trim().length + " | cats=" + catCnt + " | titleOk=" + (titleOk ? 1 : 0) + " | rel=" + (isRel ? 1 : 0));
        }
        if (isRel) {
            validPages.push(pObj);
        }
    }
    if (validPages.length === 0)
        return null;
    if (Array.isArray(preferredTitles) && preferredTitles.length > 0) {
        for (let t = 0; t < preferredTitles.length; t++) {
            const prefLow = String(preferredTitles.at(t) || "").trim().toLowerCase();
            if (!prefLow)
                continue;
            for (let v = 0; v < validPages.length; v++) {
                const cand = validPages.at(v);
                if (String(cand.title || "").trim().toLowerCase() === prefLow) {
                    return cand;
                }
            }
        }
    }
    return validPages.at(0);
}

function build_wiki_api_url(wikiCfg, pathKey, langCode, encodedQuery, exChars, thumbSz) {
    const sl = String.fromCharCode(47);
    const dot = String.fromCharCode(46);
    const proto = "https:" + sl + sl;
    const rawHost = String((wikiCfg && wikiCfg.host) || ("{lang}" + dot + "wikipedia" + dot + "org")).trim();
    const host = rawHost.split("{lang}").join(langCode);
    const fullHost = (host.indexOf("://") >= 0) ? host : (proto + host);
    const defaultQueryPath = sl + "w" + sl + "api" + dot + "php?action=query&prop=extracts%7Cpageimages%7Cpageprops%7Ccategories&cllimit=50&clshow=!hidden&exlimit=max&explaintext=1&pithumbsize={thumb_size}&redirects=1&utf8=1&format=json&titles={query}";
    const defaultSearchPath = sl + "w" + sl + "api" + dot + "php?action=query&list=search&srlimit=5&srnamespace=0&utf8=1&format=json&srsearch={query}";
    let tpl = String((wikiCfg && wikiCfg[pathKey]) || (pathKey === "search_path" ? defaultSearchPath : defaultQueryPath));
    tpl = tpl
        .split("{lang}").join(langCode)
        .split("{extract_chars}").join(String(exChars))
        .split("{thumb_size}").join(String(thumbSz))
        .split("{query}").join(encodedQuery);
    return fullHost + (tpl.charAt(0) === sl ? tpl : (sl + tpl));
}

function normalize_wiki_artist_punct(rawArtist) {
    return String(rawArtist || "")
        .replace(/[\u2024\u2027\u00B7\u2219\uFF0E]/g, ".")
        .replace(/[\u2010\u2011\u2012\u2013\u2014\u2015\u2212]/g, "-")
        .replace(/[\u2018\u2019\u02BC\uFF07]/g, "'")
        .replace(/\s+/g, " ")
        .trim();
}

function start_wikipedia_bio_fetch(artist, explicitLang, isFallbackPass, isExactWikiTitle) {
    try {
        stop_track_info_bio_fetch();
        trackInfoBioOffline = false;
        const rawExtracted = isExactWikiTitle
            ? String(artist || "").trim()
            : ((typeof extract_primary_artist === "function")
                ? extract_primary_artist(artist)
                : String(artist || "").split(";").shift().split(",").shift().trim());
        const primaryArtist = normalize_wiki_artist_punct(rawExtracted);
        if (typeof dbg_log === "function") {
            dbg_log("WIKI start: raw=" + JSON.stringify(artist) + " -> primary=" + JSON.stringify(primaryArtist) + " | lang=" + (explicitLang || "auto") + " | fbPass=" + (isFallbackPass ? 1 : 0));
        }
        if (!primaryArtist) {
            set_track_info_bio("", "", null, "");
            return;
        }

        const wikiCfg = (typeof get_search_api_config === "function") ? get_search_api_config("wikipedia") : null;
        if (wikiCfg && wikiCfg.enabled === false) {
            if (typeof dbg_log === "function") dbg_log("WIKI disabled in search.json");
            set_track_info_bio("", "", null, "");
            return;
        }

        const uiRawLang = (typeof uiTheme !== "undefined" && uiTheme && uiTheme.lang) ? String(uiTheme.lang).trim().toLowerCase() : "en";
        const uiLangCode = uiRawLang.replace(/[^a-z0-9-]/g, "") || "en";
        const cfgFallbackLang = String((wikiCfg && wikiCfg.fallback_lang) || "en").trim().toLowerCase();
        const extraLangs = (wikiCfg && Array.isArray(wikiCfg.extra_fallback_langs)) ? wikiCfg.extra_fallback_langs : new Array();
        let fallbackLang = cfgFallbackLang;
        if (uiLangCode === cfgFallbackLang && extraLangs.length > 0) {
            fallbackLang = String(extraLangs[0] || "").trim().toLowerCase();
        }
        const targetLang = explicitLang ? String(explicitLang).trim().toLowerCase() : (trackInfoBioForcedLang || uiLangCode);
        const canTryFallback = Boolean(!isFallbackPass && !explicitLang && !trackInfoBioForcedLang && fallbackLang && targetLang !== fallbackLang);

        const cacheKey = get_bio_cache_key(targetLang, primaryArtist);
        if (cacheKey && Object.prototype.hasOwnProperty.call(trackInfoBioCache, cacheKey)) {
            const cached = trackInfoBioCache[cacheKey];
            if (cached && cached.text) {
                if (typeof dbg_log === "function") dbg_log("WIKI cache HIT: " + cacheKey + " (len=" + cached.text.length + ")");
                set_track_info_bio(cached.text, cached.url, cached.photo, cached.lang || targetLang);
                return;
            }
            if (cached && cached.empty) {
                if (typeof dbg_log === "function") dbg_log("WIKI cache EMPTY: " + cacheKey + " -> fallback=" + canTryFallback);
                if (canTryFallback) {
                    start_wikipedia_bio_fetch(artist, fallbackLang, true);
                    return;
                }
                const primLowCached = primaryArtist.toLowerCase();
                if (trackInfoBioTriedArtists.indexOf(primLowCached) < 0) {
                    trackInfoBioTriedArtists.push(primLowCached);
                }
                const splitDuetsCfg = (wikiCfg && wikiCfg.split_duets !== undefined) ? Boolean(wikiCfg.split_duets) : true;
                if (splitDuetsCfg) {
                    const fullSourceArtist = (trackInfoData && trackInfoData.artist) ? trackInfoData.artist : artist;
                    const duetParts = split_collab_artists_list(fullSourceArtist);
                    if (duetParts.length > 1) {
                        for (let dp = 0; dp < duetParts.length; dp++) {
                            const candMember = duetParts.at(dp);
                            const candLow = candMember.toLowerCase();
                            if (candLow === primLowCached || trackInfoBioTriedArtists.indexOf(candLow) >= 0)
                                continue;
                            trackInfoBioTriedArtists.push(candLow);
                            if (typeof dbg_log === "function") dbg_log("WIKI duet fallback -> " + JSON.stringify(candMember));
                            start_wikipedia_bio_fetch(candMember, trackInfoBioForcedLang, false);
                            return;
                        }
                    }
                }
                set_track_info_bio("", "", null, targetLang);
                return;
            }
        }

        if (typeof is_internet_allowed === "function" && !is_internet_allowed()) {
            trackInfoBioOffline = true;
            set_track_info_bio("", "", null, "");
            return;
        }

        trackInfoBioLoading = true;
        if (!isFallbackPass) {
            trackInfoBioStartMs = Date.now();
        }
        update_track_info_spin_timer();
        trackInfoBioRaw = "";
        trackInfoBioUrl = "";
        trackInfoBioLines = new Array();
        clear_track_info_bio_photo();

        const reqId = Date.now() + "_" + Math.floor(Math.random() * 100000);
        trackInfoBioReqId = reqId;
        const tempDir = (typeof SYS_TEMP_DIR !== "undefined" ? SYS_TEMP_DIR : (ROOT_DIR + "Data" + BS));
        const vbsPath = tempDir + "radobar_bio_" + reqId + ".vbs";
        const outPath = tempDir + "radobar_bio_" + reqId + ".txt";
        const imgOutPath = tempDir + "radobar_bio_" + reqId + ".jpg";

        const sl = String.fromCharCode(47);
        const dot = String.fromCharCode(46);
        const proto = "https:" + sl + sl;

        const exChars = (wikiCfg && wikiCfg.extract_chars) ? Number(wikiCfg.extract_chars) : 3000;
        const thumbSz = (wikiCfg && wikiCfg.thumb_size) ? Number(wikiCfg.thumb_size) : 240;
        const minExtractLen = (wikiCfg && wikiCfg.min_extract_len !== undefined) ? Number(wikiCfg.min_extract_len) : 110;
        const requireMusicCtx = (wikiCfg && wikiCfg.require_music_context !== undefined) ? Boolean(wikiCfg.require_music_context) : true;
        const strictSearchTitle = (wikiCfg && wikiCfg.strict_search_title !== undefined) ? Boolean(wikiCfg.strict_search_title) : true;
        const splitDuets = (wikiCfg && wikiCfg.split_duets !== undefined) ? Boolean(wikiCfg.split_duets) : true;
        const appVer = (typeof load_radobar_config === "function" && load_radobar_config().version) || "1.0";
        const userAgentStr = String((wikiCfg && wikiCfg.user_agent) || ("Radobar" + sl + appVer)).split('"').join("");
        const rawSteps = (wikiCfg && Array.isArray(wikiCfg.steps) && wikiCfg.steps.length > 0)
            ? wikiCfg.steps.slice().sort(function (a, b) { return (Number(a.priority) || 99) - (Number(b.priority) || 99); })
            : [
                { mode: "exact", template: "{artist}" },
                { mode: "disambig", template: "{artist} {suffix}" },
                { mode: "search", template: "\"{artist}\"" }
            ];

        const lg = targetLang;
        const queryPrefix = build_wiki_api_url(wikiCfg, "query_path", lg, "", exChars, thumbSz);
        const suffixes = get_dict_list_for_lang(lg, "wiki_disambig_suffixes");
        const hintList = get_dict_list_for_lang(lg, "wiki_search_hint");
        const hint = hintList.length > 0 ? hintList.at(0) : "";
        const allDisambigMarkers = get_dict_list_for_lang(lg, "wiki_disambig_markers");

        const rawTrackTitle = (trackInfoData && trackInfoData.title) ? String(trackInfoData.title).trim() : "";
        const cleanTrackTitle = normalize_wiki_artist_punct(
            rawTrackTitle.replace(/\s*[\(\[][^\)\]]*[\)\]]/g, " ").replace(/\s+/g, " ").trim()
        );
        const candidates = new Array();
        const batchTitles = new Array();
        const searchItems = new Array();
        for (let st = 0; st < rawSteps.length; st++) {
            const step = rawSteps.at(st);
            const mode = String(step.mode || "exact");
            const tpl = String(step.template || "{artist}");
            if (mode === "exact") {
                const qTitle = tpl.split("{artist}").join(primaryArtist).trim();
                if (qTitle && batchTitles.indexOf(qTitle) < 0) {
                    batchTitles.push(qTitle);
                }
            } else if (mode === "disambig") {
                for (let s = 0; s < suffixes.length; s++) {
                    const suf = String(suffixes.at(s) || "").trim();
                    if (suf) {
                        const qTitle = tpl.split("{artist}").join(primaryArtist).split("{suffix}").join(suf).trim();
                        if (qTitle && batchTitles.indexOf(qTitle) < 0) {
                            batchTitles.push(qTitle);
                        }
                    }
                }
            } else if (mode === "search_track") {
                if (cleanTrackTitle && cleanTrackTitle.length >= 2) {
                    const qSearchTr = tpl
                        .split("{artist}").join(primaryArtist)
                        .split("{title_clean}").join(cleanTrackTitle)
                        .split("{title}").join(rawTrackTitle)
                        .split("{search_hint}").join(hint)
                        .trim();
                    if (qSearchTr) {
                        const uTr = build_wiki_api_url(wikiCfg, "search_path", lg, encodeURIComponent(qSearchTr), exChars, thumbSz);
                        searchItems.push({ url: uTr, allowFullName: true });
                    }
                }
            } else if (mode === "search") {
                const qSearch = tpl.split("{artist}").join(primaryArtist).split("{search_hint}").join(hint).trim();
                if (qSearch) {
                    const u = build_wiki_api_url(wikiCfg, "search_path", lg, encodeURIComponent(qSearch), exChars, thumbSz);
                    searchItems.push({ url: u, allowFullName: false });
                }
            }
        }
        if (batchTitles.length > 0) {
            const exactTitle = batchTitles.at(0);
            const exactUrl = build_wiki_api_url(wikiCfg, "query_path", lg, encodeURIComponent(exactTitle), exChars, thumbSz);
            candidates.push({ lang: lg, kind: "exact", url: exactUrl, qPrefix: queryPrefix });
            if (batchTitles.length > 1) {
                const encodedSuf = new Array();
                for (let b = 1; b < batchTitles.length; b++) {
                    encodedSuf.push(encodeURIComponent(batchTitles.at(b)));
                }
                let disambigUrl = build_wiki_api_url(wikiCfg, "query_path", lg, encodedSuf.join("%7C"), exChars, thumbSz);
                if (disambigUrl.indexOf("exintro=") < 0) {
                    disambigUrl += "&exintro=1";
                }
                candidates.push({ lang: lg, kind: "batch", url: disambigUrl, qPrefix: queryPrefix });
            }
        }
        for (let su = 0; su < searchItems.length; su++) {
            const sObj = searchItems.at(su);
            candidates.push({
                lang: lg,
                kind: "search",
                url: sObj.url,
                qPrefix: queryPrefix,
                allowFullName: Boolean(sObj.allowFullName)
            });
        }

        const toVbsExpr = function (s) {
            const clean = String(s || "").split('"').join("").trim();
            if (!clean) return '""';
            let hasNonAscii = false;
            for (let k1 = 0; k1 < clean.length; k1++) {
                if (clean.charCodeAt(k1) > 127) {
                    hasNonAscii = true;
                    break;
                }
            }
            if (!hasNonAscii) return '"' + clean + '"';
            const parts = new Array();
            for (let k2 = 0; k2 < clean.length; k2++) {
                parts.push("ChrW(" + clean.charCodeAt(k2) + ")");
            }
            return parts.join("&");
        };

        const vbsMarkersArr = new Array();
        for (let mkIdx = 0; mkIdx < allDisambigMarkers.length; mkIdx++) {
            const mkClean = String(allDisambigMarkers.at(mkIdx) || "").split('"').join("").trim();
            if (mkClean) {
                vbsMarkersArr.push(toVbsExpr(mkClean));
            }
        }
        const catRootsList = get_dict_list_for_lang(lg, "wiki_artist_categories");
        const vbsArtistSignalsArr = new Array();
        for (let sIdx = 0; sIdx < suffixes.length; sIdx++) {
            const sufClean = String(suffixes.at(sIdx) || "").split('"').join("").trim();
            if (sufClean) {
                vbsArtistSignalsArr.push(toVbsExpr(sufClean));
            }
        }
        for (let cIdx2 = 0; cIdx2 < catRootsList.length; cIdx2++) {
            const catClean = String(catRootsList.at(cIdx2) || "").split('"').join("").trim();
            if (catClean) {
                vbsArtistSignalsArr.push(toVbsExpr(catClean));
                const catCap = catClean.charAt(0).toUpperCase() + catClean.slice(1);
                if (catCap !== catClean) {
                    vbsArtistSignalsArr.push(toVbsExpr(catCap));
                }
            }
        }

        const artistNormTokens = clean_match_text(primaryArtist).split(" ");
        const vbsArtistTokensArr = new Array();
        for (let atIdx = 0; atIdx < artistNormTokens.length; atIdx++) {
            const tok = String(artistNormTokens.at(atIdx) || "").trim();
            if (tok && tok !== "the" && tok !== "dj" && tok.length >= 2) {
                vbsArtistTokensArr.push(toVbsExpr(tok));
            }
        }

        const vbsLines = [
            'On Error Resume Next',
            'traceLog = ""',
            'Function HttpGetUtf8(tag, u)',
            '    HttpGetUtf8 = ""',
            '    Err.Clear',
            '    t0 = Timer',
            '    Set http = CreateObject("WinHttp.WinHttpRequest.5.1")',
            '    http.Option(9) = 2048',
            '    http.SetTimeouts 2500, 2500, 3500, 3500',
            '    http.Open "GET", u, False',
            '    http.SetRequestHeader "User-Agent", "' + userAgentStr + '"',
            '    http.SetRequestHeader "Api-User-Agent", "' + userAgentStr + '"',
            '    http.Send',
            '    dtMs = CLng((Timer - t0) * 1000)',
            '    If Err.Number <> 0 Then',
            '        traceLog = traceLog & tag & ":ERR=" & Err.Number & "(" & Replace(Err.Description, vbCrLf, " ") & ")(" & dtMs & "ms); "',
            '    ElseIf http.Status <> 200 Then',
            '        traceLog = traceLog & tag & ":HTTP=" & http.Status & "(" & dtMs & "ms); "',
            '    Else',
            '        Set stm = CreateObject("ADODB.Stream")',
            '        stm.Type = 1',
            '        stm.Open',
            '        stm.Write http.ResponseBody',
            '        stm.Position = 0',
            '        stm.Type = 2',
            '        stm.Charset = "utf-8"',
            '        HttpGetUtf8 = stm.ReadText',
            '        stm.Close',
            '        traceLog = traceLog & tag & ":200(len=" & Len(HttpGetUtf8) & ")(" & dtMs & "ms); "',
            '    End If',
            'End Function',
            'Function IsDisambigExtract(t)',
            '    IsDisambigExtract = False',
            '    If InStr(1, t, Chr(34) & "disambiguation" & Chr(34), 1) > 0 Then',
            '        IsDisambigExtract = True',
            '        Exit Function',
            '    End If',
            '    markers = Array(' + vbsMarkersArr.join(", ") + ')',
            '    For idx = 0 To UBound(markers)',
            '        If markers(idx) <> "" And InStr(1, t, markers(idx), 1) > 0 Then',
            '            IsDisambigExtract = True',
            '            Exit Function',
            '        End If',
            '    Next',
            'End Function',
            'Function HasArtistSignal(t)',
            '    signals = Array(' + vbsArtistSignalsArr.join(", ") + ')',
            '    If UBound(signals) < 0 Then',
            '        HasArtistSignal = True',
            '        Exit Function',
            '    End If',
            '    catKey = Chr(34) & "categories" & Chr(34) & ":"',
            '    catPos = InStr(1, t, catKey, 1)',
            '    If catPos = 0 Then',
            '        HasArtistSignal = False',
            '        Exit Function',
            '    End If',
            '    catBlock = Mid(t, catPos)',
            '    HasArtistSignal = False',
            '    For idx = 0 To UBound(signals)',
            '        If signals(idx) <> "" And InStr(1, catBlock, signals(idx), 1) > 0 Then',
            '            HasArtistSignal = True',
            '            Exit Function',
            '        End If',
            '    Next',
            'End Function',
            'Function FetchWikiQuery(tag, u, isSingle)',
            '    FetchWikiQuery = ""',
            '    txt = HttpGetUtf8(tag, u)',
            '    If txt <> "" Then',
            '        If InStr(txt, Chr(34) & "extract" & Chr(34) & ":" & Chr(34)) = 0 Then',
            '            traceLog = traceLog & tag & ":no_extract; "',
            '        ElseIf IsDisambigExtract(txt) Then',
            '            traceLog = traceLog & tag & ":disambig; "',
            '        ElseIf ' + (requireMusicCtx ? 'True' : 'False') + ' And Not HasArtistSignal(txt) Then',
            '            traceLog = traceLog & tag & ":no_artist_cat; "',
            '        Else',
            '            FetchWikiQuery = txt',
            '        End If',
            '    End If',
            'End Function',
            'Function EncodeUriSimple(s)',
            '    EncodeUriSimple = ""',
            '    If s = "" Then Exit Function',
            '    Set stm = CreateObject("ADODB.Stream")',
            '    stm.Type = 2',
            '    stm.Charset = "utf-8"',
            '    stm.Open',
            '    stm.WriteText s',
            '    stm.Position = 0',
            '    stm.Type = 1',
            '    If stm.Size > 3 Then stm.Position = 3',
            '    res = ""',
            '    Do While Not stm.EOS',
            '        bArr = stm.Read(1)',
            '        bVal = AscB(bArr)',
            '        If (bVal >= 48 And bVal <= 57) Or (bVal >= 65 And bVal <= 90) Or (bVal >= 97 And bVal <= 122) Or bVal = 45 Or bVal = 95 Or bVal = 46 Or bVal = 126 Then',
            '            res = res & Chr(bVal)',
            '        ElseIf bVal = 32 Then',
            '            res = res & "%20"',
            '        Else',
            '            res = res & "%" & Right("0" & Hex(bVal), 2)',
            '        End If',
            '    Loop',
            '    stm.Close',
            '    EncodeUriSimple = res',
            'End Function',
            'Function IsSearchTitleMatch(t, allowExtraWords)',
            '    reqTokens = Array(' + vbsArtistTokensArr.join(", ") + ')',
            '    If UBound(reqTokens) < 0 Then',
            '        IsSearchTitleMatch = True',
            '        Exit Function',
            '    End If',
            '    baseT = Trim(t)',
            '    pPos = InStr(baseT, "(")',
            '    If pPos > 1 Then baseT = Trim(Left(baseT, pPos - 1))',
            '    baseLow = LCase(baseT)',
            '    baseLow = Replace(baseLow, ".", " ")',
            '    baseLow = Replace(baseLow, ",", " ")',
            '    baseLow = Replace(baseLow, "-", " ")',
            '    IsSearchTitleMatch = True',
            '    For k = 0 To UBound(reqTokens)',
            '        If reqTokens(k) <> "" And InStr(1, " " & baseLow & " ", " " & reqTokens(k) & " ", 1) = 0 Then',
            '            IsSearchTitleMatch = False',
            '            Exit Function',
            '        End If',
            '    Next',
            '    If allowExtraWords Then Exit Function',
            '    words = Split(baseLow, " ")',
            '    extraCnt = 0',
            '    For w = 0 To UBound(words)',
            '        wd = Trim(words(w))',
            '        If Len(wd) >= 2 And wd <> "the" And wd <> "dj" Then',
            '            inReq = False',
            '            For k = 0 To UBound(reqTokens)',
            '                If wd = reqTokens(k) Then inReq = True',
            '            Next',
            '            If Not inReq Then extraCnt = extraCnt + 1',
            '        End If',
            '    Next',
            '    If extraCnt > 0 Then IsSearchTitleMatch = False',
            'End Function',
            'Function SearchAndFetchWiki(tag, searchUrl, qPrefix, allowExtraWords)',
            '    SearchAndFetchWiki = ""',
            '    sJson = HttpGetUtf8(tag, searchUrl)',
            '    If sJson <> "" Then',
            '        bs = Chr(92)',
            '        qt = Chr(34)',
            '        Set re = New RegExp',
            '        re.Pattern = qt & "title" & qt & bs & "s*:" & bs & "s*" & qt & "([^" & qt & "]+)" & qt',
            '        re.IgnoreCase = True',
            '        re.Global = True',
            '        Set m = re.Execute(sJson)',
            '        traceLog = traceLog & tag & ":hits=" & m.Count & "; "',
            '        If Not allowExtraWords And (m.Count = 0 Or m.Count < 5) Then stopSearch = True',
            '        For idx = 0 To m.Count - 1',
            '            foundTitle = Replace(m(idx).SubMatches(0), bs & qt, qt)',
            '            If foundTitle <> "" Then',
            '                If ' + (strictSearchTitle ? 'True' : 'False') + ' And Not IsSearchTitleMatch(foundTitle, allowExtraWords) Then',
            '                    traceLog = traceLog & tag & ":skip(" & foundTitle & "); "',
            '                Else',
            '                    candRes = FetchWikiQuery(tag & "(" & foundTitle & ")", qPrefix & EncodeUriSimple(foundTitle), True)',
            '                    If candRes <> "" Then',
            '                        SearchAndFetchWiki = candRes',
            '                        Exit For',
            '                    End If',
            '                End If',
            '            End If',
            '        Next',
            '    End If',
            'End Function',

            'Sub DownloadThumb(jsonTxt, dst)',
            '    bs = Chr(92)',
            '    qt = Chr(34)',
            '    Set re = New RegExp',
            '    re.Pattern = qt & "thumbnail" & qt & bs & "s*:" & bs & "s*" & bs & "{" & bs & "s*" & qt & "source" & qt & bs & "s*:" & bs & "s*" & qt & "([^" & qt & "]+)" & qt',
            '    re.IgnoreCase = True',
            '    Set m = re.Execute(jsonTxt)',
            '    If m.Count > 0 Then',
            '        u = Replace(m(0).SubMatches(0), bs & "/", "/")',
            '        Err.Clear',
            '        Set http = CreateObject("WinHttp.WinHttpRequest.5.1")',
            '        http.SetTimeouts 4000, 4000, 6500, 6500',
            '        http.Open "GET", u, False',
            '        http.SetRequestHeader "User-Agent", "' + userAgentStr + '"',
            '        http.Send',
            '        If Err.Number = 0 And http.Status = 200 Then',
            '            Set stm = CreateObject("ADODB.Stream")',
            '            stm.Type = 1',
            '            stm.Open',
            '            stm.Write http.ResponseBody',
            '            If stm.Size > 512 Then',
            '                stm.SaveToFile dst, 2',
            '            End If',
            '            stm.Close',
            '        End If',
            '    End If',
            'End Sub',
            'resText = ""',
            'usedLang = ""',
            'stopSearch = False'
        ];
        for (let cIdx = 0; cIdx < candidates.length; cIdx++) {
            const cand = candidates.at(cIdx);
            const cTag = cand.lang + ":" + cand.kind + "#" + (cIdx + 1);
            if (cand.kind === "search") {
                const allowExtraFlag = cand.allowFullName ? "True" : "False";
                const tagWithMarker = cand.allowFullName ? (cTag + "[trk]") : cTag;
                vbsLines.push(
                    'If resText = "" And Not stopSearch Then',
                    '    resText = SearchAndFetchWiki("' + tagWithMarker + '", "' + cand.url + '", "' + cand.qPrefix + '", ' + allowExtraFlag + ')',
                    '    If resText <> "" Then usedLang = "' + cand.lang + '"',
                    'End If'
                );
            }
            else {
                const isSingleFlag = (cand.kind === "exact") ? "True" : "False";
                vbsLines.push(
                    'If resText = "" Then',
                    '    resText = FetchWikiQuery("' + cTag + '", "' + cand.url + '", ' + isSingleFlag + ')',
                    '    If resText <> "" Then usedLang = "' + cand.lang + '"',
                    'End If'
                );
            }
        }
        const needSeparateLangLink = Boolean(isFallbackPass && lg === "en" && uiLangCode && uiLangCode !== "en");
        const llApiPrefix = proto + "en" + dot + "wikipedia" + dot + "org" + sl + "w" + sl + "api" + dot + "php?action=query&prop=langlinks&lllang=" + encodeURIComponent(uiLangCode) + "&lllimit=1&utf8=1&format=json&titles=";
        const tmpOutPath = outPath + ".tmp";
        vbsLines.push(
            'llJson = ""',
            'If resText <> "" Then',
            '    Call DownloadThumb(resText, "' + imgOutPath + '")',
            '    If ' + (needSeparateLangLink ? 'True' : 'False') + ' Then',
            '        bs = Chr(92)',
            '        qt = Chr(34)',
            '        Set reT = New RegExp',
            '        reT.Pattern = qt & "title" & qt & bs & "s*:" & bs & "s*" & qt & "([^" & qt & "]+)" & qt',
            '        reT.IgnoreCase = True',
            '        Set mT = reT.Execute(resText)',
            '        If mT.Count > 0 Then',
            '            enFoundTitle = Replace(mT(0).SubMatches(0), bs & qt, qt)',
            '            If enFoundTitle <> "" Then',
            '                llJson = HttpGetUtf8("en:ll", "' + llApiPrefix + '" & EncodeUriSimple(enFoundTitle))',
            '            End If',
            '        End If',
            '    End If',
            'End If',
            'Set outStm = CreateObject("ADODB.Stream")',
            'outStm.Type = 2',
            'outStm.Charset = "utf-8"',
            'outStm.Open',
            'outStm.WriteText usedLang & vbLf & traceLog & vbLf & Len(llJson) & vbLf & llJson & resText',
            'outStm.SaveToFile "' + tmpOutPath + '", 2',
            'outStm.Close',
            'Set fsoMove = CreateObject("Scripting.FileSystemObject")',
            'If fsoMove.FileExists("' + outPath + '") Then fsoMove.DeleteFile "' + outPath + '", True',
            'fsoMove.MoveFile "' + tmpOutPath + '", "' + outPath + '"'
        );
        try {
            utils.WriteTextFile(vbsPath, vbsLines.join("\r\n"));
            if (typeof dbg_log === "function") dbg_log("WIKI VBS run: cands=" + candidates.length + " | dir=" + tempDir);
            const wsh = new ActiveXObject("WScript.Shell");
            wsh.Run('wscript.exe ' + sl + sl + 'B ' + sl + sl + 'Nologo "' + vbsPath + '"', 0, false);
            let ticks = 0;
            trackInfoBioFetchTimer = window.SetInterval(function () {
                ticks++;
                if (!trackInfoModalOpen) {
                    stop_track_info_bio_fetch();
                    return;
                }
                if (utils.IsFile(outPath)) {
                    let rawOut = "";
                    try {
                        rawOut = String(utils.ReadTextFile(outPath) || "").replace(/^\uFEFF/, "");
                    } catch (e) { }
                    let loadedPhoto = null;
                    if (utils.IsFile(imgOutPath)) {
                        loadedPhoto = load_image_unlocked(imgOutPath);
                    }
                    stop_track_info_bio_fetch();
                    const nl1 = rawOut.indexOf("\n");
                    const resolvedLang = (nl1 >= 0 ? rawOut.slice(0, nl1).trim() : targetLang) || targetLang;
                    const rest1 = (nl1 >= 0 ? rawOut.slice(nl1 + 1) : "");
                    const nl2 = rest1.indexOf("\n");
                    const vbsTrace = nl2 >= 0 ? rest1.slice(0, nl2).trim() : "";
                    const rest2 = (nl2 >= 0 ? rest1.slice(nl2 + 1) : "");
                    const nl3 = rest2.indexOf("\n");
                    const llLen = nl3 >= 0 ? (parseInt(rest2.slice(0, nl3).trim(), 10) || 0) : 0;
                    const bodyAfterLen = nl3 >= 0 ? rest2.slice(nl3 + 1) : rest2;
                    const llRawJson = (llLen > 0) ? bodyAfterLen.slice(0, llLen).trim() : "";
                    const rawJson = (llLen > 0 ? bodyAfterLen.slice(llLen) : bodyAfterLen).trim();
                    let localizedLangTitle = "";
                    if (llRawJson) {
                        try {
                            const llParsed = JSON.parse(llRawJson);
                            const llPages = llParsed && llParsed.query && llParsed.query.pages;
                            if (llPages) {
                                const llKeys = Object.keys(llPages);
                                for (let lk = 0; lk < llKeys.length; lk++) {
                                    const lp = llPages[llKeys.at(lk)];
                                    if (lp && Array.isArray(lp.langlinks) && lp.langlinks.length > 0) {
                                        const llItem = lp.langlinks.at(0);
                                        const tVal = String((llItem && (llItem["*"] || llItem.title)) || "").trim();
                                        if (tVal) {
                                            localizedLangTitle = tVal;
                                            break;
                                        }
                                    }
                                }
                            }
                        } catch (e) { }
                    }
                    if (typeof dbg_log === "function" && vbsTrace) {
                        dbg_log("WIKI VBS: " + vbsTrace);
                    }
                    let bioExtract = "";
                    let bioPageUrl = "";
                    let mainImgFileUrl = "";
                    const galleryFileTitles = new Array();
                    if (rawJson) {
                        try {
                            const parsed = JSON.parse(rawJson);
                            const pages = parsed && parsed.query && parsed.query.pages;
                            if (pages) {
                                const fromTrkSearch = Boolean(vbsTrace && vbsTrace.indexOf("[trk](") >= 0);
                                const fromSearch = Boolean(!fromTrkSearch && vbsTrace && vbsTrace.indexOf(":search#") >= 0);
                                const bestPage = pick_best_wiki_page(pages, batchTitles, minExtractLen, requireMusicCtx, resolvedLang, allDisambigMarkers, primaryArtist, strictSearchTitle, fromSearch);
                                if (bestPage && bestPage.extract) {
                                    bioExtract = String(bestPage.extract).trim();
                                    if (bestPage.title) {
                                        const slug = encodeURIComponent(String(bestPage.title).replace(/ /g, "_"));
                                        const urlTpl = String((wikiCfg && wikiCfg.page_url) || (proto + "{lang}" + dot + "wikipedia" + dot + "org" + sl + "wiki" + sl + "{title_slug}"));
                                        bioPageUrl = urlTpl.split("{lang}").join(resolvedLang).split("{title_slug}").join(slug);
                                    }
                                    const mainPageImg = String(bestPage.pageimage || "").trim();
                                    if (mainPageImg) {
                                        mainImgFileUrl = build_wiki_file_page_url(resolvedLang, "File:" + mainPageImg);
                                    }
                                    if (bestPage.title) {
                                        galleryFileTitles.push(String(bestPage.title));
                                        galleryFileTitles.push(mainPageImg);
                                    }
                                }
                            }
                        } catch (e) { }
                    }
                    if (bioExtract) {
                        const resolvedKey = get_bio_cache_key(resolvedLang, primaryArtist);
                        put_bio_cache(resolvedKey, bioExtract, bioPageUrl, loadedPhoto);
                        if (cacheKey && cacheKey !== resolvedKey) {
                            put_bio_cache(cacheKey, bioExtract, bioPageUrl, null);
                        }
                        if (localizedLangTitle) {
                            if (typeof dbg_log === "function") {
                                dbg_log("WIKI langlink (" + uiLangCode + ") -> " + JSON.stringify(localizedLangTitle));
                            }
                            const uiEmptyKey = get_bio_cache_key(uiLangCode, primaryArtist);
                            if (uiEmptyKey && trackInfoBioCache[uiEmptyKey]) {
                                delete trackInfoBioCache[uiEmptyKey];
                            }
                            trackInfoBioResolvedArtist = localizedLangTitle;
                            start_wikipedia_bio_fetch(localizedLangTitle, uiLangCode, true, true);
                            return;
                        }
                        if (isFallbackPass && trackInfoData && trackInfoData.artist) {
                            const origUiKey = get_bio_cache_key(resolvedLang, trackInfoData.artist);
                            if (origUiKey && origUiKey !== resolvedKey) {
                                put_bio_cache(origUiKey, bioExtract, bioPageUrl, null);
                            }
                        }
                        set_track_info_bio(bioExtract, bioPageUrl, loadedPhoto, resolvedLang);
                        trackInfoBioMainFileUrl = mainImgFileUrl || bioPageUrl;
                        if (galleryFileTitles.length > 0) {
                            start_wikipedia_bio_gallery_fetch(resolvedLang, galleryFileTitles);
                        }

                    } else {
                        if (loadedPhoto && typeof loadedPhoto.Dispose === "function") {
                            try { loadedPhoto.Dispose(); } catch (e) { }
                        }
                        if (cacheKey) {
                            trackInfoBioCache[cacheKey] = { empty: true };
                        }
                        if (canTryFallback) {
                            start_wikipedia_bio_fetch(artist, fallbackLang, true);
                            return;
                        }
                        const primLow = primaryArtist.toLowerCase();
                        if (trackInfoBioTriedArtists.indexOf(primLow) < 0) {
                            trackInfoBioTriedArtists.push(primLow);
                        }
                        if (splitDuets) {
                            const fullSourceArtist = (trackInfoData && trackInfoData.artist) ? trackInfoData.artist : artist;
                            const duetParts = split_collab_artists_list(fullSourceArtist);
                            if (duetParts.length > 1) {
                                let nextMember = "";
                                for (let dp = 0; dp < duetParts.length; dp++) {
                                    const candMember = duetParts.at(dp);
                                    const candLow = candMember.toLowerCase();
                                    if (candLow === primLow || trackInfoBioTriedArtists.indexOf(candLow) >= 0)
                                        continue;
                                    nextMember = candMember;
                                    break;
                                }
                                if (nextMember) {
                                    trackInfoBioTriedArtists.push(nextMember.toLowerCase());
                                    if (typeof dbg_log === "function") dbg_log("WIKI duet fallback -> " + JSON.stringify(nextMember));
                                    start_wikipedia_bio_fetch(nextMember, trackInfoBioForcedLang, false);
                                    return;
                                }
                            }
                        }
                        set_track_info_bio("", "", null, targetLang);
                    }
                    window.Repaint();
                } else if (ticks >= 200) {
                    if (typeof dbg_log === "function") dbg_log("WIKI TIMEOUT (10s) -> fallback=" + canTryFallback);
                    stop_track_info_bio_fetch();
                    if (canTryFallback) {
                        start_wikipedia_bio_fetch(primaryArtist, fallbackLang, true);
                        return;
                    }
                    set_track_info_bio("", "", null, targetLang);
                    window.Repaint();
                }
            }, 50);
        } catch (e) {
            if (typeof dbg_log === "function") dbg_log("WIKI JS ERR: " + (e && e.message ? e.message : e));
            stop_track_info_bio_fetch();
            set_track_info_bio("", "", null, targetLang);
        }
    } catch (outerErr) {
        if (typeof dbg_log === "function") dbg_log("WIKI CRASH: " + (outerErr && outerErr.message ? outerErr.message : outerErr));
        stop_track_info_bio_fetch();
        set_track_info_bio("", "", null, "");
    }
}

function set_track_info_lyrics(rawText, srcLabel, syncedRaw) {

    trackInfoSourceLabel = String(srcLabel || "");
    trackInfoScroll = 0;
    trackInfoActiveLineIdx = -1;
    trackInfoAutoScroll = !trackInfoData.isRadio;
    if (trackInfoSelPane === "lyrics") {
        trackInfoSelPane = "";
        trackInfoSelAnchor = -1;
        trackInfoSelFocus = -1;
    }
    const m = get_track_info_modal_layout(window.Width, window.Height);
    const textW = Math.max(120, m.bodyRect.w - 24);

    LRC_STRIP_RE.lastIndex = 0;
    const hasTimecodes = !trackInfoData.isRadio && LRC_STRIP_RE.test(String(syncedRaw || rawText || ""));
    LRC_STRIP_RE.lastIndex = 0;
    if (hasTimecodes) {

        const lrcSrc = syncedRaw || rawText;
        trackInfoSyncedLines = parse_synced_lrc_lines(lrcSrc, textW);
        if (trackInfoSyncedLines.length > 0) {
            const plainArr = new Array();
            for (let i = 0; i < trackInfoSyncedLines.length; i++) {
                plainArr.push(trackInfoSyncedLines[i].text);
            }
            trackInfoLyricsLines = plainArr;
            trackInfoLyricsRaw = plainArr.join("\n");
            trackInfoLyricsAlpha = 0;
            start_track_info_fade_timer();
            tick_track_info_autoscroll(true);
            return;
        }
    }
    trackInfoSyncedLines = new Array();
    trackInfoLyricsRaw = String(rawText || "").replace(LRC_STRIP_RE, "").trim();
    trackInfoLyricsLines = wrap_lyrics_text_to_lines(trackInfoLyricsRaw, textW);
    if (trackInfoLyricsLines.length > 0) {
        trackInfoLyricsAlpha = 0;
        start_track_info_fade_timer();
    } else {
        trackInfoLyricsAlpha = 255;
    }
    tick_track_info_autoscroll();
}

function start_track_info_scroll_anim() {
    if (trackInfoScrollAnimTimer)
        return;
    trackInfoLastAnimMs = Date.now();
    trackInfoScrollAnimTimer = window.SetInterval(function () {
        if (!trackInfoModalOpen || !trackInfoAutoScroll || trackInfoSbDrag) {
            window.ClearInterval(trackInfoScrollAnimTimer);
            trackInfoScrollAnimTimer = null;
            return;
        }
        const now = Date.now();
        const dtScale = Math.max(0.25, Math.min(4.0, (now - trackInfoLastAnimMs) / 16.0));
        trackInfoLastAnimMs = now;
        const diff = trackInfoTargetScroll - trackInfoScroll;
        if (Math.abs(diff) < 0.5) {
            trackInfoScroll = trackInfoTargetScroll;
            window.ClearInterval(trackInfoScrollAnimTimer);
            trackInfoScrollAnimTimer = null;
        } else {
            const factor = 1.0 - Math.pow(1.0 - 0.18, dtScale);
            trackInfoScroll += diff * factor;
        }
        const m = get_track_info_modal_layout(window.Width, window.Height);
        repaint_modal_rect(m);
    }, 16);
}

function tick_track_info_autoscroll(snapImmediate) {
    if (!trackInfoModalOpen || trackInfoLyricsLines.length === 0)
        return;
    if (!is_track_info_target_playing()) {
        trackInfoActiveLineIdx = -1;
        return;
    }
    const pos = fb.PlaybackTime;
    const m = get_track_info_modal_layout(window.Width, window.Height);
    if (trackInfoSyncedLines.length > 0) {
        let found = -1;
        for (let i = 0; i < trackInfoSyncedLines.length; i++) {
            if (pos + 0.15 >= trackInfoSyncedLines[i].time) {
                found = i;
            } else {
                break;
            }
        }
        const lineChanged = (trackInfoActiveLineIdx !== found);
        trackInfoActiveLineIdx = found;
        if (trackInfoAutoScroll && found >= 0 && m.hasSb) {
            const targetY = found * m.lineH - Math.floor(m.bodyRect.h * 0.42);
            const clamped = Math.max(0, Math.min(trackInfoMaxScroll, targetY));
            trackInfoTargetScroll = clamped;
            if (snapImmediate) {
                trackInfoScroll = clamped;
            } else if (Math.abs(clamped - trackInfoScroll) >= 0.5) {
                start_track_info_scroll_anim();
            }
        }
        if (lineChanged) {
            repaint_modal_rect(m);
        }
    }
}

function get_track_info_duration_sec() {
    if (trackInfoData.isRadio)
        return 0;
    try {
        if (is_track_info_target_playing() && fb.PlaybackLength > 0) {
            return Math.round(fb.PlaybackLength);
        }
        if (typeof plman !== "undefined" && trackInfoData.plIndex >= 0 && trackInfoData.rowIndex >= 0) {
            const items = plman.GetPlaylistItems(trackInfoData.plIndex);
            if (items && trackInfoData.rowIndex < items.Count) {
                const len = Number(items.Item(trackInfoData.rowIndex).Length || 0);
                if (len > 0)
                    return Math.round(len);
            }
        }
    } catch (e) { }
    return 0;
}

function strip_tech_brackets_only(str) {
    return String(str || "").replace(/[\(\[]([^\)\]]*)[\)\]]/g, function (full, inner) {
        if (/\b(?:live|concert|acoustic|unplugged|remix|mix|edit|cover|karaoke|instrumental|demo|session|bootleg|tribute|remaster(?:ed)?|version|radio|club|extended|original|single|album|deluxe|bonus|feat\.?|ft\.?|featuring|\d{4})\b/i.test(inner)) {
            return " ";
        }
        return " " + inner + " ";
    });
}

function normalize_lrc_match_str(str) {
    return strip_tech_brackets_only(String(str || "").toLowerCase())
        .replace(/[^\p{L}\p{N}\s]+/gu, " ")
        .replace(/\s+/g, " ")
        .trim();
}

function normalize_lrc_match_fallback(str) {
    return strip_tech_brackets_only(String(str || "").toLowerCase())
        .replace(/[!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~«»—–·]+/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}

function clean_match_text(str) {
    try {
        return normalize_lrc_match_str(str);
    } catch (e) {
        return normalize_lrc_match_fallback(str);
    }
}

function calc_token_overlap(aStr, bStr) {
    const a = clean_match_text(aStr);
    const b = clean_match_text(bStr);
    if (!a || !b)
        return 0;
    if (a === b)
        return 1.0;
    const aTokens = a.split(" ");
    const bTokens = b.split(" ");
    let matched = 0;
    for (let i = 0; i < aTokens.length; i++) {
        const tok = aTokens.at(i);
        if (tok && bTokens.indexOf(tok) >= 0) {
            matched++;
        }
    }
    return matched / Math.max(aTokens.length, bTokens.length);
}

function has_alt_version_tag(str) {
    const low = String(str || "").toLowerCase();
    return /\b(live|concert|acoustic|unplugged|remix|mix|edit|cover|karaoke|instrumental|demo|session|bootleg|tribute)\b/.test(low);
}

function pick_best_lrclib_result(parsed, targetDur, toleranceSec, maxDiffSec, targetArtist, targetTitle, targetAlbum) {
    if (!parsed)
        return null;
    const list = Array.isArray(parsed) ? parsed : new Array(parsed);
    if (list.length === 0)
        return null;
    let bestItem = null;
    let bestScore = -9999;
    const tol = Math.max(1, Number(toleranceSec) || 6);
    const maxDiff = Math.max(tol, Number(maxDiffSec) || 15);
    const wantAltVersion = has_alt_version_tag(targetTitle) || has_alt_version_tag(targetAlbum);

    for (let i = 0; i < list.length; i++) {
        const it = list.at(i);
        if (!it || typeof it !== "object")
            continue;
        const candTitle = String(it.trackName || it.name || "");
        const candArtist = String(it.artistName || "");
        const candAlbum = String(it.albumName || "");
        const candDur = Number(it.duration) || 0;
        const hasSynced = Boolean(it.syncedLyrics && String(it.syncedLyrics).trim() !== "");
        const hasPlain = Boolean(it.plainLyrics && String(it.plainLyrics).trim() !== "");
        if (!hasSynced && !hasPlain) {
            if (typeof dbg_log === "function") dbg_log("LRC skip: no_text | " + JSON.stringify(candArtist + " - " + candTitle));
            continue;
        }
        const titleSim = targetTitle ? calc_token_overlap(targetTitle, candTitle) : 1.0;
        if (targetTitle && titleSim < 0.5) {
            if (typeof dbg_log === "function") dbg_log("LRC skip: titleSim=" + titleSim.toFixed(2) + " | " + JSON.stringify(candArtist + " - " + candTitle));
            continue;
        }

        const artistSim = targetArtist ? calc_token_overlap(targetArtist, candArtist) : 1.0;
        if (targetArtist && artistSim < 0.45) {
            if (typeof dbg_log === "function") dbg_log("LRC skip: artistSim=" + artistSim.toFixed(2) + " | " + JSON.stringify(candArtist + " - " + candTitle));
            continue;
        }

        const isExactNameMatch = Boolean(titleSim >= 0.85 && artistSim >= 0.85);
        let durMismatchForSync = false;
        if (targetDur > 0 && candDur > 0) {
            const diff = Math.abs(candDur - targetDur);
            if (diff > maxDiff) {
                if (!isExactNameMatch) {
                    if (typeof dbg_log === "function") dbg_log("LRC skip: dur_diff=" + diff + "s (cand=" + candDur + "s vs target=" + targetDur + "s, max=" + maxDiff + "s) | " + JSON.stringify(candArtist + " - " + candTitle));
                    continue;
                }
                durMismatchForSync = true;
            }
        }


        let score = 0;
        score += Math.round(titleSim * 45);
        score += Math.round(artistSim * 35);

        if (!it.instrumental)
            score += 15;
        if (hasSynced)
            score += 15;
        if (hasPlain)
            score += 5;

        const candIsAlt = has_alt_version_tag(candTitle) || has_alt_version_tag(candAlbum);
        if (!wantAltVersion && candIsAlt) {
            score -= 40;
        } else if (wantAltVersion && candIsAlt) {
            score += 15;
        }

        if (targetAlbum && candAlbum && clean_match_text(targetAlbum) === clean_match_text(candAlbum)) {
            score += 14;
        }

        if (targetDur > 0 && candDur > 0) {
            const diff = Math.abs(candDur - targetDur);
            if (diff <= tol)
                score += 25 - diff * 2;
            else
                score -= Math.min(25, Math.floor(diff / 2));
        }
        if (durMismatchForSync) {
            it._disableSync = true;
        }

        if (score > bestScore) {
            bestScore = score;
            bestItem = it;
        }

    }
    if (typeof dbg_log === "function") {
        if (bestItem && bestScore >= 35) {
            dbg_log("LRC PICK: score=" + Math.round(bestScore) + " | synced=" + (bestItem.syncedLyrics ? 1 : 0) + " | dur=" + Math.round(Number(bestItem.duration) || 0) + "s | " + JSON.stringify((bestItem.artistName || "") + " - " + (bestItem.trackName || bestItem.name || "")));
        } else {
            dbg_log("LRC EMPTY: bestScore=" + bestScore + " (need >= 35)");
        }
    }
    return (bestScore >= 35) ? bestItem : null;
}

function start_online_lyrics_fetch(artist, title, fallbackTagText) {
    stop_track_info_fetch();
    trackInfoLyricsOffline = false;
    const validFallback = (fallbackTagText && String(fallbackTagText).trim().length >= 15) ? String(fallbackTagText).trim() : "";
    if (!title) {
        if (validFallback) {
            set_track_info_lyrics(validFallback, tr_ti("modal_lyrics_tag_short", "Tag"), "");
        } else {
            set_track_info_lyrics("", "", "");
        }
        return;
    }
    if (typeof is_internet_allowed === "function" && !is_internet_allowed()) {
        if (validFallback) {
            set_track_info_lyrics(validFallback, tr_ti("modal_lyrics_tag_short", "Tag"), "");
        } else {
            trackInfoLyricsOffline = true;
            set_track_info_lyrics("", "", "");
        }
        return;
    }

    trackInfoLoading = true;
    trackInfoLyricsStartMs = Date.now();
    update_track_info_spin_timer();
    trackInfoLyricsRaw = "";
    trackInfoLyricsLines = new Array();
    trackInfoSyncedLines = new Array();
    trackInfoActiveLineIdx = -1;
    trackInfoSourceLabel = "";

    const reqId = Date.now() + "_" + Math.floor(Math.random() * 100000);
    trackInfoReqId = reqId;
    const tempDir = (typeof SYS_TEMP_DIR !== "undefined" ? SYS_TEMP_DIR : (ROOT_DIR + "Data" + BS));
    const vbsPath = tempDir + "radobar_lyr_" + reqId + ".vbs";
    const outPath = tempDir + "radobar_lyr_" + reqId + ".txt";

    const primaryArtist = (typeof extract_primary_artist === "function")
        ? extract_primary_artist(artist)
        : String(artist || "").split(";").shift().split(",").shift().trim();
    const cleanTitle = strip_tech_brackets_only(String(title || ""))
        .replace(/\s*[\(\[][^\)\]]*$/g, " ")
        .replace(/\s+(?:feat\.?|ft\.?|featuring|with|при\s+уч\.?)\s+.*$/i, " ")
        .replace(/\s+/g, " ")
        .trim();
    const albumStr = (!trackInfoData.isRadio && trackInfoData.album) ? String(trackInfoData.album).trim() : "";
    const durSec = get_track_info_duration_sec();
    if (typeof dbg_log === "function") {
        dbg_log("LRC start: art=" + JSON.stringify(primaryArtist) + " | tit=" + JSON.stringify(title) + " | clean=" + JSON.stringify(cleanTitle) + " | alb=" + JSON.stringify(albumStr) + " | dur=" + durSec + "s");
    }
    const sl = String.fromCharCode(47);
    const dot = String.fromCharCode(46);
    const proto = "https:" + sl + sl;

    const lrcCfg = (typeof get_search_api_config === "function") ? get_search_api_config("lrclib") : null;
    const tolSec = (lrcCfg && lrcCfg.duration_tolerance_sec) ? Number(lrcCfg.duration_tolerance_sec) : 6;
    const maxDiffSec = (lrcCfg && lrcCfg.max_duration_diff_sec) ? Number(lrcCfg.max_duration_diff_sec) : 15;
    const defaultSteps = [
        { type: "get", host: "lrclib.net", path: "/api/get?artist_name={artist}&track_name={title}&album_name={album}&duration={duration}" },
        { type: "get", host: "lrclib.net", path: "/api/get?artist_name={artist}&track_name={title}" },
        { type: "search", host: "lrclib.net", path: "/api/search?q={artist}+{title}" },
        { type: "search", host: "lrclib.net", path: "/api/search?q={artist}+{title_clean}" }
    ];
    const rawSteps = (lrcCfg && Array.isArray(lrcCfg.steps) && lrcCfg.steps.length > 0)
        ? lrcCfg.steps.slice().sort(function (a, b) { return (Number(a.priority) || 99) - (Number(b.priority) || 99); })
        : defaultSteps;

    const qFull = (primaryArtist && title) ? (primaryArtist + " " + title) : (title || primaryArtist);
    const qClean = (primaryArtist && cleanTitle && cleanTitle !== title) ? (primaryArtist + " " + cleanTitle) : "";
    const urlsToTry = new Array();
    for (let i = 0; i < rawSteps.length; i++) {
        const st = rawSteps.at(i);
        const tpl = (typeof build_url_from_cfg_entry === "function") ? build_url_from_cfg_entry(st) : String(st.url || "");
        if (!tpl) continue;
        if (tpl.indexOf("{album}") >= 0 && !albumStr) continue;
        if (tpl.indexOf("{duration}") >= 0 && durSec <= 0) continue;
        if (tpl.indexOf("{title_clean}") >= 0 && (!cleanTitle || cleanTitle === title)) continue;
        if (tpl.indexOf("{query_clean}") >= 0 && !qClean) continue;

        const u = tpl
            .split("{query}").join(encodeURIComponent(qFull))
            .split("{query_clean}").join(encodeURIComponent(qClean))
            .split("{artist}").join(encodeURIComponent(primaryArtist))
            .split("{title}").join(encodeURIComponent(title))
            .split("{title_clean}").join(encodeURIComponent(cleanTitle))
            .split("{album}").join(encodeURIComponent(albumStr))
            .split("{duration}").join(durSec > 0 ? String(durSec) : "");
        if (urlsToTry.indexOf(u) < 0) {
            urlsToTry.push(u);
        }
    }

    const vbsLines = [
        'On Error Resume Next',
        'traceLog = ""',
        'Function FetchUrl(tag, u)',
        '    FetchUrl = ""',
        '    Err.Clear',
        '    t0 = Timer',
        '    Set http = CreateObject("WinHttp.WinHttpRequest.5.1")',
        '    http.SetTimeouts 4000, 4000, 6000, 6000',
        '    http.Open "GET", u, False',
        '    http.SetRequestHeader "User-Agent", "Radobar/1.0"',
        '    http.Send',
        '    dtMs = CLng((Timer - t0) * 1000)',
        '    If Err.Number <> 0 Then',
        '        traceLog = traceLog & tag & ":ERR=" & Err.Number & "(" & dtMs & "ms); "',
        '    ElseIf http.Status <> 200 Then',
        '        traceLog = traceLog & tag & ":HTTP=" & http.Status & "(" & dtMs & "ms); "',
        '    Else',
        '        Set stm = CreateObject("ADODB.Stream")',
        '        stm.Type = 1',
        '        stm.Open',
        '        stm.Write http.ResponseBody',
        '        stm.Position = 0',
        '        stm.Type = 2',
        '        stm.Charset = "utf-8"',
        '        FetchUrl = stm.ReadText',
        '        stm.Close',
        '        traceLog = traceLog & tag & ":200(len=" & Len(FetchUrl) & ")(" & dtMs & "ms); "',
        '    End If',
        'End Function',
        'resText = ""'
    ];
    for (let uIdx = 0; uIdx < urlsToTry.length; uIdx++) {
        vbsLines.push(
            'If resText = "" Or Len(resText) <= 4 Then',
            '    resText = FetchUrl("step#" & ' + (uIdx + 1) + ', "' + urlsToTry[uIdx] + '")',
            'End If'
        );
    }
    const tmpOutPath = outPath + ".tmp";
    vbsLines.push(
        'Set outStm = CreateObject("ADODB.Stream")',
        'outStm.Type = 2',
        'outStm.Charset = "utf-8"',
        'outStm.Open',
        'outStm.WriteText traceLog & vbLf & resText',
        'outStm.SaveToFile "' + tmpOutPath + '", 2',
        'outStm.Close',
        'Set fsoMove = CreateObject("Scripting.FileSystemObject")',
        'If fsoMove.FileExists("' + outPath + '") Then fsoMove.DeleteFile "' + outPath + '", True',
        'fsoMove.MoveFile "' + tmpOutPath + '", "' + outPath + '"'
    );
    try {
        utils.WriteTextFile(vbsPath, vbsLines.join("\r\n"));
        const wsh = new ActiveXObject("WScript.Shell");
        wsh.Run('wscript.exe ' + sl + sl + 'B ' + sl + sl + 'Nologo "' + vbsPath + '"', 0, false);
        let ticks = 0;
        trackInfoFetchTimer = window.SetInterval(function () {
            ticks++;
            if (!trackInfoModalOpen) {
                stop_track_info_fetch();
                return;
            }
            if (utils.IsFile(outPath)) {
                let rawOut = "";
                try {
                    rawOut = String(utils.ReadTextFile(outPath) || "").replace(/^\uFEFF/, "");
                } catch (e) { }
                stop_track_info_fetch();
                const nl = rawOut.indexOf("\n");
                const vbsTrace = nl >= 0 ? rawOut.slice(0, nl).trim() : "";
                const rawJson = (nl >= 0 ? rawOut.slice(nl + 1) : rawOut).trim();
                if (typeof dbg_log === "function" && vbsTrace) {
                    dbg_log("LRC VBS: " + vbsTrace);
                }
                let plainStr = "";
                let syncedStr = "";
                if (rawJson) {
                    try {
                        const parsed = JSON.parse(rawJson);
                        const obj = pick_best_lrclib_result(parsed, durSec, tolSec, maxDiffSec, primaryArtist, title, albumStr);
                        if (obj) {
                            if (obj.plainLyrics && String(obj.plainLyrics).trim() !== "") {
                                plainStr = String(obj.plainLyrics).trim();
                            }
                            if (!obj._disableSync && obj.syncedLyrics && String(obj.syncedLyrics).trim() !== "") {
                                syncedStr = String(obj.syncedLyrics).trim();
                            }
                        }
                    } catch (e) { }
                }
                if (plainStr || syncedStr) {
                    set_track_info_lyrics(plainStr || syncedStr, tr_ti("modal_lyrics_web_short", "LRCLIB"), syncedStr);
                } else if (fallbackTagText) {
                    set_track_info_lyrics(fallbackTagText, tr_ti("modal_lyrics_tag_short", "Tag"), "");
                } else {
                    set_track_info_lyrics("", "", "");
                }
                window.Repaint();
            } else if (ticks >= 180) {
                stop_track_info_fetch();
                if (fallbackTagText) {
                    set_track_info_lyrics(fallbackTagText, tr_ti("modal_lyrics_tag_short", "Tag"), "");
                } else {
                    set_track_info_lyrics("", "", "");
                }
                window.Repaint();
            }
        }, 50);
    } catch (e) {
        stop_track_info_fetch();
        if (fallbackTagText) {
            set_track_info_lyrics(fallbackTagText, tr_ti("modal_lyrics_tag_short", "Tag"), "");
        } else {
            set_track_info_lyrics("", "", "");
        }
    }
}

function open_track_info_modal(payload) {
    const embPreview = String((payload && payload.embeddedLyrics) || "").trim();
    if (!trackInfoModalOpen && typeof is_internet_allowed === "function" && !is_internet_allowed() && embPreview.length < 15) {
        open_confirm_dialog({
            title: L("ti_offline_title"),
            message: L("ti_offline_msg"),
            yesText: L("btn_yes"),
            noText: L("btn_cancel"),
            defaultYes: true
        }, function () {
            if (typeof set_internet_allowed === "function") {
                set_internet_allowed(true);
                window.NotifyOthers("internet_allow_changed", "1");
            }
            window.NotifyOthers("modal_opened", "");
            open_track_info_modal(payload);
        });
        return;
    }
    inputModalOpen = false;
    stop_input_caret_timer();
    confirmModalOpen = false;
    restoreModalOpen = false;
    presetModalOpen = false;
    chapModalOpen = false;
    fontModalOpen = false;
    effectModalOpen = false;
    eqPresetModalOpen = false;
    if (typeof update_effect_preview_timer === "function") {
        update_effect_preview_timer();
    }
    clear_preview_effect_cache();
    trackInfoData = {
        isRadio: Boolean(payload && payload.isRadio),
        artist: String((payload && payload.artist) || "").trim(),
        title: String((payload && payload.title) || "").trim(),
        album: String((payload && payload.album) || "").trim(),
        year: String((payload && payload.year) || "").trim(),
        path: String((payload && payload.path) || ""),
        subSong: Number((payload && payload.subSong) || 0),
        plIndex: (payload && typeof payload.plIndex === "number") ? payload.plIndex : -1,
        rowIndex: (payload && typeof payload.rowIndex === "number") ? payload.rowIndex : -1
    };
    stop_track_info_fetch();
    stop_track_info_bio_fetch();
    clear_track_info_bio_photo();
    trackInfoLyricsLines = new Array();
    trackInfoSyncedLines = new Array();
    trackInfoLyricsRaw = "";
    trackInfoSourceLabel = "";
    trackInfoBioLines = new Array();
    trackInfoBioRaw = "";
    trackInfoBioUrl = "";
    trackInfoBioActiveLang = "";
    trackInfoBioOffline = false;
    trackInfoLyricsOffline = false;
    trackInfoScroll = 0;
    trackInfoMaxScroll = 0;
    trackInfoAutoScroll = true;
    trackInfoActiveLineIdx = -1;
    trackInfoCloseHover = false;
    trackInfoHoverBtnId = "";
    trackInfoPressedBtnId = "";
    trackInfoCopiedUntil = 0;
    trackInfoBioScroll = 0;
    trackInfoBioMaxScroll = 0;
    trackInfoBioCopiedUntil = 0;
    trackInfoBioLinkHover = false;
    trackInfoBioLangHover = false;
    trackInfoLyrLinkHover = false;
    trackInfoBioForcedLang = "";
    trackInfoBioResolvedArtist = "";
    trackInfoBioTriedArtists = new Array();
    trackInfoSelPane = "";
    trackInfoSelAnchor = -1;
    trackInfoSelFocus = -1;
    trackInfoSelecting = false;
    trackInfoLyrHoverIdx = -1;
    trackInfoBioAlpha = 255;
    trackInfoLyricsAlpha = 255;
    clear_modal_base_bmp();

    schedule_safe_gc();

    trackInfoModalOpen = true;
    if (typeof dbg_log === "function") {
        dbg_log("TI open: radio=" + (trackInfoData.isRadio ? 1 : 0) + " | art=" + JSON.stringify(trackInfoData.artist) + " | tit=" + JSON.stringify(trackInfoData.title) + " | alb=" + JSON.stringify(trackInfoData.album));
    }
    if (trackInfoData.artist) {
        start_wikipedia_bio_fetch(trackInfoData.artist);
    }
    const emb = String((payload && payload.embeddedLyrics) || "").trim();
    if (emb.length >= 15) {
        set_track_info_lyrics(emb, tr_ti("modal_lyrics_tag_short", "Tag"), emb);
    } else if (trackInfoData.isRadio && !trackInfoData.title) {
        set_track_info_lyrics("", "", "");
    } else {
        start_online_lyrics_fetch(trackInfoData.artist, trackInfoData.title, "");
    }
    window.Repaint();
}
function trigger_track_info_action(btnId) {
    if (btnId === "autoscroll") {
        trackInfoAutoScroll = true;
        trackInfoHoverBtnId = "";
        trackInfoPressedBtnId = "";
        tick_track_info_autoscroll(false);
        window.Repaint();
        return;
    }
    if (btnId === "copy") {
        if (trackInfoLyricsRaw !== "") {
            try {
                if (typeof utils.SetClipboardText === "function") {
                    const headerParts = new Array();
                    if (trackInfoData.artist && trackInfoData.title) {
                        headerParts.push(trackInfoData.artist + " - " + trackInfoData.title);
                    } else if (trackInfoData.title || trackInfoData.artist) {
                        headerParts.push(trackInfoData.title || trackInfoData.artist);
                    }
                    const subParts = new Array();
                    if (!trackInfoData.isRadio && trackInfoData.album) subParts.push(trackInfoData.album);
                    if (trackInfoData.year) subParts.push(trackInfoData.year);
                    if (subParts.length > 0) {
                        headerParts.push("(" + subParts.join(", ") + ")");
                    }
                    const fullCopyText = headerParts.length > 0
                        ? (headerParts.join(" ") + "\r\n\r\n" + trackInfoLyricsRaw)
                        : trackInfoLyricsRaw;
                    utils.SetClipboardText(fullCopyText);
                    trackInfoCopiedUntil = Date.now() + 1400;
                    window.Repaint();
                }
            } catch (e) { }
        }
        return;
    }
    if (btnId === "copy_bio") {
        if (trackInfoBioRaw !== "") {
            try {
                if (typeof utils.SetClipboardText === "function") {
                    const bioHeader = trackInfoData.artist
                        ? (trackInfoData.artist + " (Wikipedia)\r\n\r\n" + trackInfoBioRaw)
                        : trackInfoBioRaw;
                    utils.SetClipboardText(bioHeader);
                    trackInfoBioCopiedUntil = Date.now() + 1400;
                    window.Repaint();
                }
            } catch (e) { }
        }
        return;
    }
    const qBase = (trackInfoData.artist && trackInfoData.title)
        ? (trackInfoData.artist + " " + trackInfoData.title)
        : (trackInfoData.title || trackInfoData.artist || trackInfoData.album);
    const qSep = (trackInfoData.artist && trackInfoData.title)
        ? (trackInfoData.artist + " \u00B7 " + trackInfoData.title)
        : qBase;
    if (!qBase)
        return;
    const cleanT = String(trackInfoData.title || "").replace(/\s*[\(\[][^\)\]]*[\)\]]/g, " ").replace(/\s+/g, " ").trim();
    const searchVars = {
        query: qBase,
        query_sep: qSep,
        artist: trackInfoData.artist,
        title: trackInfoData.title,
        title_clean: cleanT || trackInfoData.title,
        album: trackInfoData.isRadio ? "" : trackInfoData.album
    };
    if (btnId === "google") {
        const isStationOnly = Boolean(trackInfoData.isRadio && !trackInfoData.artist && (!trackInfoData.title || trackInfoData.title === trackInfoData.album));
        open_track_search_url(isStationOnly ? "google_radio" : "google", qSep, isStationOnly ? "radio" : "", searchVars);
    } else {
        open_track_search_url(btnId, qBase, "", searchVars);
    }
}

function get_track_info_modal_layout(w, h) {
    const headerH = 0;
    const pad = 12;
    const isDualCol = Boolean(w >= 660);
    const mw = isDualCol
        ? Math.min(820, Math.max(620, w - 36))
        : Math.min(540, Math.max(320, w - 36));
    const mh = Math.min(540, Math.max(300, h - 32));
    const mx = Math.floor((w - mw) / 2);
    const my = Math.max(12, Math.floor((h - mh) / 2));
    const btnD = 26;
    const btnGap = 7;
    const closeW = 24;
    const closeH = 22;
    const closeRect = {
        x: mx + mw - pad - closeW,
        y: my + pad,
        w: closeW,
        h: closeH
    };
    const barY = my + pad;
    const isCopied = Date.now() < trackInfoCopiedUntil;
    const isBioCopied = Date.now() < trackInfoBioCopiedUntil;

    const isStationWithoutTrack = Boolean(trackInfoData.isRadio && !trackInfoData.title);
    const serviceDefs = isStationWithoutTrack
        ? new Array({ id: "google", icon: "google", tip: "Google" })
        : new Array(
            { id: "discogs", icon: "discogs", tip: "Discogs" },
            { id: "musicbrainz", icon: "musicbrainz", tip: "MusicBrainz" },
            { id: "youtube", icon: "youtube", tip: "YouTube" },
            { id: "yandex", icon: "yandex", tip: "Yandex Music" },
            { id: "google", icon: "google", tip: "Google" },
            { id: "lrclib", icon: "lrclib", tip: "LRCLIB" }
        );

    const totalTopW = serviceDefs.length * btnD + Math.max(0, serviceDefs.length - 1) * btnGap;
    const buttonsLeftX = closeRect.x - 10 - totalTopW;
    let curX = buttonsLeftX;
    const roundBtns = new Array();
    for (let i = 0; i < serviceDefs.length; i++) {
        const s = serviceDefs[i];
        roundBtns.push({
            id: s.id,
            icon: s.icon,
            tip: s.tip,
            active: false,
            x: curX,
            y: barY,
            w: btnD,
            h: btnD,
            cx: curX + btnD / 2,
            cy: barY + btnD / 2,
            r: btnD / 2
        });
        curX += btnD + btnGap;
    }

    let metaCount = 0;
    if (trackInfoData.artist) metaCount++;
    if (!trackInfoData.isRadio && trackInfoData.album) metaCount++;
    if (trackInfoData.title) metaCount++;
    if (trackInfoData.year) metaCount++;

    const hasCover = false;
    const infoY = my + pad;
    const textColH = Math.max(26, metaCount * 19);
    const infoH = Math.max(32, textColH);
    const colLabelH = isDualCol ? 26 : 0;
    const bodyY = infoY + infoH + 10 + colLabelH;
    const bodyH = Math.max(80, my + mh - bodyY - pad);

    const colGap = 10;
    const innerW = mw - pad * 2;
    let bioRect = { x: mx + pad, y: bodyY, w: 0, h: bodyH };
    let lyrRect = { x: mx + pad, y: bodyY, w: innerW, h: bodyH };

    if (isDualCol) {
        const halfW = Math.floor((innerW - colGap) / 2);
        bioRect = { x: mx + pad, y: bodyY, w: halfW, h: bodyH };
        lyrRect = { x: mx + pad + halfW + colGap, y: bodyY, w: innerW - halfW - colGap, h: bodyH };
    }

    const uiSz = (typeof uiTheme !== "undefined" && uiTheme && uiTheme.fontSize) ? uiTheme.fontSize : 13;
    const lineH = Math.max(18, uiSz + 6);

    const totalLinesH = trackInfoLyricsLines.length * lineH + (trackInfoLyricsRaw !== "" ? 46 : 12);
    trackInfoMaxScroll = Math.max(0, totalLinesH - lyrRect.h);
    trackInfoScroll = Math.max(0, Math.min(trackInfoScroll, trackInfoMaxScroll));
    const hasSb = trackInfoMaxScroll > 0;
    const sbW = 7;
    const sbX = lyrRect.x + lyrRect.w - sbW - 2;
    const sbY = lyrRect.y + 4;
    const sbH = Math.max(20, lyrRect.h - 8);
    let thumbY = sbY;
    let thumbH = sbH;
    let maxThumbY = 0;
    if (hasSb) {
        thumbH = Math.max(22, Math.round(sbH * (lyrRect.h / totalLinesH)));
        maxThumbY = sbH - thumbH;
        thumbY = sbY + Math.round((trackInfoScroll / trackInfoMaxScroll) * maxThumbY);
    }

    const bioPhotoBlockH = (isDualCol && trackInfoBioPhotoBmp) ? (trackInfoBioPhotoBmp.Height + 10) : 0;
    const totalBioTextH = trackInfoBioLines.length * lineH + (trackInfoBioRaw !== "" ? 46 : 12);
    const totalBioH = Math.max(bioPhotoBlockH + 12, totalBioTextH);
    trackInfoBioMaxScroll = isDualCol ? Math.max(0, totalBioH - bioRect.h) : 0;
    trackInfoBioScroll = Math.max(0, Math.min(trackInfoBioScroll, trackInfoBioMaxScroll));
    const hasBioSb = isDualCol && trackInfoBioMaxScroll > 0;
    const bioSbX = bioRect.x + bioRect.w - sbW - 2;
    const bioSbY = bioRect.y + 4;
    const bioSbH = Math.max(20, bioRect.h - 8);
    let bioThumbY = bioSbY;
    let bioThumbH = bioSbH;
    let bioMaxThumbY = 0;
    if (hasBioSb) {
        bioThumbH = Math.max(22, Math.round(bioSbH * (bioRect.h / totalBioH)));
        bioMaxThumbY = bioSbH - bioThumbH;
        bioThumbY = bioSbY + Math.round((trackInfoBioScroll / trackInfoBioMaxScroll) * bioMaxThumbY);
    }

    const copyBtnD = 26;
    const copyPad = 8;
    const lyrRightInset = hasSb ? (sbW + 6) : copyPad;
    const bioRightInset = hasBioSb ? (sbW + 6) : copyPad;

    if (isDualCol && trackInfoBioRaw !== "") {
        const copyBioX = bioRect.x + bioRect.w - bioRightInset - copyBtnD;
        const copyBioY = bioRect.y + bioRect.h - copyPad - copyBtnD;
        roundBtns.push({
            id: "copy_bio",
            icon: isBioCopied ? "copied" : "copy",
            tip: isBioCopied ? tr_ti("modal_lyrics_copied", "Copied") : tr_ti("modal_lyrics_copy", "Copy"),
            active: isBioCopied,
            x: copyBioX,
            y: copyBioY,
            w: copyBtnD,
            h: copyBtnD,
            cx: copyBioX + copyBtnD / 2,
            cy: copyBioY + copyBtnD / 2,
            r: copyBtnD / 2
        });
    }

    if (trackInfoLyricsRaw !== "") {
        const copyX = lyrRect.x + lyrRect.w - lyrRightInset - copyBtnD;
        const copyY = lyrRect.y + lyrRect.h - copyPad - copyBtnD;
        roundBtns.push({
            id: "copy",
            icon: isCopied ? "copied" : "copy",
            tip: isCopied ? tr_ti("modal_lyrics_copied", "Copied") : tr_ti("modal_lyrics_copy", "Copy"),
            active: isCopied,
            x: copyX,
            y: copyY,
            w: copyBtnD,
            h: copyBtnD,
            cx: copyX + copyBtnD / 2,
            cy: copyY + copyBtnD / 2,
            r: copyBtnD / 2
        });
        if (!trackInfoAutoScroll && trackInfoSyncedLines.length > 0 && is_track_info_target_playing() && hasSb) {
            const autoX = copyX - copyBtnD - 6;
            roundBtns.push({
                id: "autoscroll",
                icon: "autoscroll",
                tip: "",
                active: false,
                x: autoX,
                y: copyY,
                w: copyBtnD,
                h: copyBtnD,
                cx: autoX + copyBtnD / 2,
                cy: copyY + copyBtnD / 2,
                r: copyBtnD / 2
            });
        }
    }

    const linkBottomPad = 10;
    const linkLeftPad = 10;
    const linkH = 18;
    const bioLinkW = 78;
    const bioLinkRect = (isDualCol && trackInfoBioUrl !== "")
        ? {
            x: bioRect.x + linkLeftPad,
            y: bioRect.y + bioRect.h - linkBottomPad - linkH,
            w: bioLinkW,
            h: linkH
        }
        : { x: 0, y: 0, w: 0, h: 0 };

    const uiRawLg = (typeof uiTheme !== "undefined" && uiTheme && uiTheme.lang) ? String(uiTheme.lang).trim().toLowerCase() : "en";
    const uiLg = uiRawLg.replace(/[^a-z0-9-]/g, "") || "en";
    const curBioLg = trackInfoBioActiveLang || uiLg;
    const altBioLg = (curBioLg === "en") ? uiLg : "en";
    const canSwitchBioLang = Boolean(isDualCol && trackInfoData.artist !== "" && uiLg !== "en" && altBioLg !== curBioLg && !trackInfoBioLoading);
    const bioLangRect = canSwitchBioLang
        ? {
            x: (bioLinkRect.w > 0 ? (bioLinkRect.x + bioLinkRect.w + 4) : (bioRect.x + linkLeftPad)),
            y: bioRect.y + bioRect.h - linkBottomPad - linkH,
            w: 28,
            h: linkH,
            targetLang: altBioLg
        }
        : { x: 0, y: 0, w: 0, h: 0, targetLang: "" };

    const lyrLinkW = 76;
    const isWebLyrics = Boolean(trackInfoSourceLabel && trackInfoSourceLabel === tr_ti("modal_lyrics_web_short", "LRCLIB"));
    const lyrLinkRect = (trackInfoSourceLabel !== "")
        ? {
            x: lyrRect.x + linkLeftPad,
            y: lyrRect.y + lyrRect.h - linkBottomPad - linkH,
            w: lyrLinkW,
            h: linkH,
            clickable: isWebLyrics
        }
        : { x: 0, y: 0, w: 0, h: 0, clickable: false };

    return {
        x: mx,
        y: my,
        w: mw,
        h: mh,
        isDualCol: isDualCol,
        hasCover: hasCover,
        headerH: headerH,
        lineH: lineH,
        roundBtns: roundBtns,
        infoRect: {
            x: mx + pad,
            y: infoY,
            w: mw - pad * 2,
            h: infoH
        },
        buttonsLeftX: buttonsLeftX,
        bioBodyRect: bioRect,
        bioPhotoBlockH: bioPhotoBlockH,
        bioLinkRect: bioLinkRect,
        bioLangRect: bioLangRect,
        lyrLinkRect: lyrLinkRect,
        bodyRect: lyrRect,
        closeRect: closeRect,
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
        hasBioSb: hasBioSb,
        bioSbRect: {
            x: bioSbX,
            y: bioSbY,
            w: sbW,
            h: bioSbH,
            thumbY: bioThumbY,
            thumbH: bioThumbH,
            maxThumbY: bioMaxThumbY
        }
    };
}

function set_track_info_scroll_from_y(y, m) {
    if (!m.hasSb || m.sbRect.maxThumbY <= 0)
        return;
    const ratio = Math.max(0, Math.min(1, (y - m.sbRect.y - trackInfoSbGrabOffset) / m.sbRect.maxThumbY));
    trackInfoScroll = Math.round(ratio * trackInfoMaxScroll);
    trackInfoTargetScroll = trackInfoScroll;
    window.Repaint();
}

function set_track_info_bio_scroll_from_y(y, m) {
    if (!m.hasBioSb || m.bioSbRect.maxThumbY <= 0)
        return;
    const ratio = Math.max(0, Math.min(1, (y - m.bioSbRect.y - trackInfoBioSbGrabOffset) / m.bioSbRect.maxThumbY));
    trackInfoBioScroll = Math.round(ratio * trackInfoBioMaxScroll);
    window.Repaint();
}

function draw_track_info_modal(gr, w, h) {
    const m = get_track_info_modal_layout(w, h);
    const txtRgb = uiTheme.text & 0x00FFFFFF;
    const subtleFill = ((28 << 24) | txtRgb) >>> 0;
    const mutedCol = ((155 << 24) | txtRgb) >>> 0;
    const tiKey = "track_info_notitle_" + m.w + "x" + m.h + "_" + (m.isDualCol ? 2 : 1) + "_" + (m.hasCover ? 1 : 0) + "_" + m.bodyRect.y + "_" + get_modal_theme_sig();
    const bmpW = m.w + 8;
    const bmpH = m.h + 8;
    if (!modalBaseBmp || modalBaseKey !== tiKey) {
        clear_modal_base_bmp();
        modalBaseKey = tiKey;
        const bmp = gdi.CreateImage(bmpW, bmpH);
        const bg = bmp.GetGraphics();
        const ox = m.x - 4;
        const oy = m.y - 2;
        const bgAlpha = Math.max(0, Math.min(255, PL_SETTINGS.presetBgAlpha));
        const modalBg = ((bgAlpha << 24) | (uiTheme.bg & 0x00FFFFFF)) >>> 0;
        const boxFill = ((18 << 24) | txtRgb) >>> 0;
        const bw = PL_SETTINGS.presetBorderWidth || 1.5;
        draw_modal_shadow(bg, m.x - ox, m.y - oy, m.w, m.h, 6);
        draw_smooth_pill(bg, m.x - ox, m.y - oy, m.w, m.h, 6, modalBg, uiTheme.accent, bw);

        if (m.isDualCol) {
            const bbr = m.bioBodyRect;
            bg.FillSolidRect(bbr.x - ox, bbr.y - oy, bbr.w, bbr.h, boxFill);
        }
        const br = m.bodyRect;
        bg.FillSolidRect(br.x - ox, br.y - oy, br.w, br.h, boxFill);
        bmp.ReleaseGraphics(bg);
        modalBaseBmp = bmp;
    }
    gr.SetInterpolationMode(0);
    gr.DrawImage(modalBaseBmp, m.x - 4, m.y - 2, bmpW, bmpH, 0, 0, bmpW, bmpH);
    gr.SetSmoothingMode(4);
    if (trackInfoCloseHover) {
        gr.FillRoundRect(m.closeRect.x, m.closeRect.y, m.closeRect.w, m.closeRect.h, 4, 4, subtleFill);
    }
    draw_modal_cross(gr, m.closeRect.x + m.closeRect.w / 2, m.closeRect.y + m.closeRect.h / 2, 4.5, 1.5, uiTheme.text);

    for (let i = 0; i < m.roundBtns.length; i++) {
        const b = m.roundBtns[i];
        const isHov = (trackInfoHoverBtnId === b.id);
        const isPrs = (trackInfoPressedBtnId === b.id);
        draw_ti_round_button(gr, b, b.active, isHov, isPrs);
    }

    const metaX = m.infoRect.x;
    const metaRightLimit = Math.min(m.infoRect.x + m.infoRect.w, m.buttonsLeftX - 10);

    const metaW = Math.max(60, metaRightLimit - metaX);
    const metaLines = get_track_info_meta_lines();
    const hasMetaSel = (trackInfoSelPane === "meta" && trackInfoSelAnchor >= 0 && trackInfoSelFocus >= 0);
    const metaSelA = hasMetaSel ? Math.min(trackInfoSelAnchor, trackInfoSelFocus) : -1;
    const metaSelB = hasMetaSel ? Math.max(trackInfoSelAnchor, trackInfoSelFocus) : -1;
    const metaSelBg = ((70 << 24) | ((uiTheme.accent || 0xFFFF8C00) & 0x00FFFFFF)) >>> 0;
    const lineStep = 19;
    const totalMetaH = metaLines.length * lineStep;
    let curMetaY = m.infoRect.y + Math.max(0, Math.floor((m.infoRect.h - totalMetaH) / 2));
    for (let ml = 0; ml < metaLines.length; ml++) {
        if (hasMetaSel && ml >= metaSelA && ml <= metaSelB) {
            gr.FillSolidRect(metaX - 3, curMetaY, metaW + 6, lineStep, metaSelBg);
        }
        const item = metaLines[ml];
        gr.GdiDrawText(item.text, item.f, item.col, metaX, curMetaY, metaW, lineStep, DT_LEFT | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
        curMetaY += lineStep;
    }
    const inpFont = get_input_font();
    const trackCol = (uiTheme.sliderBg !== undefined) ? uiTheme.sliderBg : 0xFF373A40;
    const rawAccent = (uiTheme.accent || 0xFFFF8C00) >>> 0;
    if (m.isDualCol) {
        const bbr = m.bioBodyRect;
        const bioHeader = tr_ti("modal_bio_header", "Biography");
        gr.GdiDrawText(bioHeader, fontPresetBold, mutedCol, bbr.x + 2, bbr.y - 24, 150, 20, DT_LEFT | DT_VCENTER | DT_SINGLELINE);
        const lyrHeader = tr_ti("modal_lyrics_header", "Lyrics");
        const brHead = m.bodyRect;
        gr.GdiDrawText(lyrHeader, fontPresetBold, mutedCol, brHead.x + 2, brHead.y - 24, 160, 20, DT_LEFT | DT_VCENTER | DT_SINGLELINE);
        if (trackInfoBioLines.length === 0) {
            const bioStatus = trackInfoBioOffline
                ? tr_ti("offline_mode_status", "Offline mode (internet_allow.txt = 0)")
                : (trackInfoBioLoading
                    ? tr_ti("modal_bio_loading", "Searching for biography...")
                    : tr_ti("modal_bio_not_found", "Biography not found."));
            if (trackInfoBioLoading && !trackInfoBioOffline) {
                const spinTrack = ((45 << 24) | txtRgb) >>> 0;
                draw_ti_loading_spinner(gr, bbr.x + bbr.w * 0.5, bbr.y + bbr.h * 0.5 - 18, 15, trackInfoSpinAngle, rawAccent, spinTrack, trackInfoBioStartMs, mutedCol);
                gr.GdiDrawText(bioStatus, fontPreset, mutedCol, bbr.x + 12, bbr.y + 20, bbr.w - 24, bbr.h - 20, DT_CENTER | DT_VCENTER | DT_SINGLELINE);
            } else {
                gr.GdiDrawText(bioStatus, fontPreset, mutedCol, bbr.x + 12, bbr.y, bbr.w - 24, bbr.h, DT_CENTER | DT_VCENTER | DT_SINGLELINE);
            }
        } else {
            const bioAreaW = m.hasBioSb ? (bbr.w - 24) : (bbr.w - 16);
            const bioBottomLimit = bbr.y + bbr.h - 34;
            const photoPadX = trackInfoBioPhotoBmp ? (trackInfoBioPhotoBmp.Width + 10) : 0;
            trackInfoBioMainPhotoRect = null;
            if (trackInfoBioPhotoBmp) {
                const py = bbr.y + 8 - trackInfoBioScroll;
                const px = bbr.x + 10;
                if (py >= bbr.y + 2 && py + trackInfoBioPhotoBmp.Height <= bioBottomLimit) {
                    trackInfoBioMainPhotoRect = { x: px, y: py, w: trackInfoBioPhotoBmp.Width, h: trackInfoBioPhotoBmp.Height };
                    gr.SetInterpolationMode(0);
                    gr.DrawImage(trackInfoBioPhotoBmp, px, py, trackInfoBioPhotoBmp.Width, trackInfoBioPhotoBmp.Height, 0, 0, trackInfoBioPhotoBmp.Width, trackInfoBioPhotoBmp.Height, 0, trackInfoBioAlpha);
                    if (trackInfoBioGalleryHoverIdx === -1) {
                        gr.DrawRect(px, py, trackInfoBioPhotoBmp.Width - 1, trackInfoBioPhotoBmp.Height - 1, 1.5, rawAccent);
                    }
                }
            }
            for (let giClear = 0; giClear < trackInfoBioGallery.length; giClear++) {
                if (trackInfoBioGallery.at(giClear)) {
                    trackInfoBioGallery.at(giClear).rect = null;
                }
            }
            const bioFadeT = Math.max(0, Math.min(1, trackInfoBioAlpha / 255));
            const cardBgR = Math.round(((uiTheme.bg >> 16) & 0xFF) * 0.93 + ((txtRgb >> 16) & 0xFF) * 0.07);
            const cardBgG = Math.round(((uiTheme.bg >> 8) & 0xFF) * 0.93 + ((txtRgb >> 8) & 0xFF) * 0.07);
            const cardBgB = Math.round((uiTheme.bg & 0xFF) * 0.93 + (txtRgb & 0xFF) * 0.07);
            const bioTextCol = (0xFF000000 |
                (Math.round(cardBgR + (((txtRgb >> 16) & 0xFF) - cardBgR) * bioFadeT) << 16) |
                (Math.round(cardBgG + (((txtRgb >> 8) & 0xFF) - cardBgG) * bioFadeT) << 8) |
                Math.round(cardBgB + ((txtRgb & 0xFF) - cardBgB) * bioFadeT)) >>> 0;
            const bioSelBg = ((Math.round(70 * bioFadeT) << 24) | (rawAccent & 0x00FFFFFF)) >>> 0;
            const hasBioSel = (trackInfoSelPane === "bio" && trackInfoSelAnchor >= 0 && trackInfoSelFocus >= 0);
            const bioSelA = hasBioSel ? Math.min(trackInfoSelAnchor, trackInfoSelFocus) : -1;
            const bioSelB = hasBioSel ? Math.max(trackInfoSelAnchor, trackInfoSelFocus) : -1;
            const drawnGalleryIdxMap = {};
            const firstBioLine = Math.max(0, Math.floor(trackInfoBioScroll / m.lineH));
            for (let bl = firstBioLine; bl < trackInfoBioLines.length; bl++) {
                const bly = bbr.y + 6 + bl * m.lineH - trackInfoBioScroll;
                if (bly + m.lineH > bioBottomLimit)
                    break;
                if (bly < bbr.y + 2)
                    continue;
                const bItem = trackInfoBioLines[bl];
                if (bItem && typeof bItem === "object" && bItem.galleryIdx !== undefined) {
                    const gIdx = bItem.galleryIdx;
                    if (!drawnGalleryIdxMap[gIdx] && gIdx >= 0 && gIdx < trackInfoBioGallery.length) {
                        drawnGalleryIdxMap[gIdx] = true;
                        const gObj = trackInfoBioGallery.at(gIdx);
                        if (gObj && gObj.bmp) {
                            const blockTopY = bly - bItem.gallerySlot * m.lineH;
                            const imgW = gObj.bmp.Width;
                            const imgH = gObj.bmp.Height;
                            const imgX = bbr.x + Math.floor((bioAreaW + 16 - imgW) / 2);
                            const imgY = blockTopY + 3;
                            const capH = 16;
                            if (imgY >= bbr.y + 2 && imgY + imgH + capH <= bioBottomLimit) {
                                gObj.rect = { x: imgX, y: imgY, w: imgW, h: imgH + capH };
                                gr.SetInterpolationMode(7);
                                gr.DrawImage(gObj.bmp, imgX, imgY, imgW, imgH, 0, 0, imgW, imgH, 0, trackInfoBioAlpha);
                                const isGalHov = (trackInfoBioGalleryHoverIdx === gIdx);
                                const frameCol = isGalHov ? rawAccent : (((55 << 24) | txtRgb) >>> 0);
                                gr.DrawRect(imgX, imgY, imgW - 1, imgH - 1, isGalHov ? 1.5 : 1.0, frameCol);
                                if (gObj.caption) {
                                    const capCol = isGalHov ? rawAccent : mutedCol;
                                    gr.GdiDrawText(gObj.caption, fontChapTime, capCol, bbr.x + 12, imgY + imgH + 1, bioAreaW - 4, capH, DT_CENTER | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
                                }
                            }
                        }
                    }
                    continue;
                }
                const bLineTxt = (bItem && typeof bItem === "object") ? bItem.text : String(bItem || "");
                const isSide = Boolean(bItem && typeof bItem === "object" && bItem.sidePhoto);
                const isJustify = Boolean(bItem && typeof bItem === "object" && bItem.justify);
                const lineX = bbr.x + 10 + (isSide ? photoPadX : 0);
                const lineW = Math.max(40, bioAreaW - (isSide ? photoPadX : 0));
                if (hasBioSel && bl >= bioSelA && bl <= bioSelB) {
                    gr.FillSolidRect(lineX - 2, bly, lineW + 4, m.lineH, bioSelBg);
                }
                if (bLineTxt) {
                    if (isJustify) {
                        draw_justified_bio_line(gr, bLineTxt, inpFont, bioTextCol, lineX, bly, lineW, m.lineH);
                    } else {
                        gr.GdiDrawText(bLineTxt, inpFont, bioTextCol, lineX, bly, lineW, m.lineH, DT_LEFT | DT_VCENTER | DT_SINGLELINE);
                    }
                }
            }
        }
        if (m.bioLinkRect.w > 0) {
            const blr = m.bioLinkRect;
            const linkCol = trackInfoBioLinkHover ? uiTheme.accent : mutedCol;
            gr.GdiDrawText("Wikipedia \u2197", fontChapTime, linkCol, blr.x, blr.y, blr.w, blr.h, DT_LEFT | DT_VCENTER | DT_SINGLELINE);
        }
        if (m.bioLangRect.w > 0) {
            const blg = m.bioLangRect;
            const pillBg = trackInfoBioLangHover ? uiTheme.accent : subtleFill;
            const pillTxt = trackInfoBioLangHover ? uiTheme.selText : uiTheme.text;
            gr.FillRoundRect(blg.x, blg.y, blg.w, blg.h, 4, 4, pillBg);
            gr.GdiDrawText(blg.targetLang.toUpperCase(), fontChapTime, pillTxt, blg.x, blg.y, blg.w, blg.h, DT_CENTER | DT_VCENTER | DT_SINGLELINE);
        }
        if (m.hasBioSb) {
            const bsb = m.bioSbRect;
            gr.FillRoundRect(bsb.x, bsb.y, bsb.w, bsb.h, 3, 3, trackCol);
            const bThumbAlpha = (trackInfoBioSbDrag || trackInfoBioSbHover) ? 0xFF : 0xDD;
            const bThumbCol = ((bThumbAlpha << 24) | (rawAccent & 0x00FFFFFF)) >>> 0;
            gr.FillRoundRect(bsb.x + 1, bsb.thumbY + 1, Math.max(2, bsb.w - 2), Math.max(12, bsb.thumbH - 2), 2, 2, bThumbCol);
        }
    }
    const br = m.bodyRect;
    if (trackInfoLyricsLines.length === 0) {
        const statusMsg = trackInfoLyricsOffline
            ? tr_ti("offline_mode_status", "Offline mode (internet_allow.txt = 0)")
            : (trackInfoLoading
                ? tr_ti("modal_lyrics_loading", "Searching for lyrics...")
                : tr_ti("modal_lyrics_not_found", "Lyrics not found."));
        if (trackInfoLoading && !trackInfoLyricsOffline) {
            const spinTrack = ((45 << 24) | txtRgb) >>> 0;
            draw_ti_loading_spinner(gr, br.x + br.w * 0.5, br.y + br.h * 0.5 - 18, 15, trackInfoSpinAngle, rawAccent, spinTrack, trackInfoLyricsStartMs, mutedCol);
            gr.GdiDrawText(statusMsg, fontPreset, mutedCol, br.x + 12, br.y + 20, br.w - 24, br.h - 20, DT_CENTER | DT_VCENTER | DT_SINGLELINE);
        } else {
            gr.GdiDrawText(statusMsg, fontPreset, mutedCol, br.x + 12, br.y, br.w - 24, br.h, DT_CENTER | DT_VCENTER | DT_SINGLELINE);
        }
    } else {
        const textAreaW = m.hasSb ? (br.w - 24) : (br.w - 16);
        const lyrBottomLimit = br.y + br.h - 34;
        const lyrFadeT = Math.max(0, Math.min(1, trackInfoLyricsAlpha / 255));
        const lBgR = Math.round(((uiTheme.bg >> 16) & 0xFF) * 0.93 + ((txtRgb >> 16) & 0xFF) * 0.07);
        const lBgG = Math.round(((uiTheme.bg >> 8) & 0xFF) * 0.93 + ((txtRgb >> 8) & 0xFF) * 0.07);
        const lBgB = Math.round((uiTheme.bg & 0xFF) * 0.93 + (txtRgb & 0xFF) * 0.07);
        const lyrNormCol = (0xFF000000 |
            (Math.round(lBgR + (((txtRgb >> 16) & 0xFF) - lBgR) * lyrFadeT) << 16) |
            (Math.round(lBgG + (((txtRgb >> 8) & 0xFF) - lBgG) * lyrFadeT) << 8) |
            Math.round(lBgB + ((txtRgb & 0xFF) - lBgB) * lyrFadeT)) >>> 0;
        const lyrActCol = (0xFF000000 |
            (Math.round(lBgR + (((rawAccent >> 16) & 0xFF) - lBgR) * lyrFadeT) << 16) |
            (Math.round(lBgG + (((rawAccent >> 8) & 0xFF) - lBgG) * lyrFadeT) << 8) |
            Math.round(lBgB + ((rawAccent & 0xFF) - lBgB) * lyrFadeT)) >>> 0;
        const lyrSelBg = ((Math.round(70 * lyrFadeT) << 24) | (rawAccent & 0x00FFFFFF)) >>> 0;
        const lyrHovBg = ((Math.round(24 * lyrFadeT) << 24) | txtRgb) >>> 0;
        const hasLyrSel = (trackInfoSelPane === "lyrics" && trackInfoSelAnchor >= 0 && trackInfoSelFocus >= 0);
        const lyrSelA = hasLyrSel ? Math.min(trackInfoSelAnchor, trackInfoSelFocus) : -1;
        const lyrSelB = hasLyrSel ? Math.max(trackInfoSelAnchor, trackInfoSelFocus) : -1;
        const canSeekLrc = Boolean(trackInfoSyncedLines.length > 0 && is_track_info_target_playing());
        const firstLine = Math.max(0, Math.floor(trackInfoScroll / m.lineH));
        for (let l = firstLine; l < trackInfoLyricsLines.length; l++) {
            const ly = br.y + 6 + l * m.lineH - trackInfoScroll;
            if (ly + m.lineH > lyrBottomLimit)
                break;
            if (ly < br.y + 2)
                continue;
            const isLyrHov = Boolean(canSeekLrc && !trackInfoSelecting && l === trackInfoLyrHoverIdx && l < trackInfoSyncedLines.length);
            if (hasLyrSel && l >= lyrSelA && l <= lyrSelB) {
                gr.FillSolidRect(br.x + 8, ly, textAreaW + 4, m.lineH, lyrSelBg);
            } else if (isLyrHov) {
                gr.FillSolidRect(br.x + 8, ly, textAreaW + 4, m.lineH, lyrHovBg);
            }
            const lineTxt = trackInfoLyricsLines.at(l);
            if (lineTxt) {
                const isLineActive = (l === trackInfoActiveLineIdx);
                const lineCol = (isLineActive || isLyrHov) ? lyrActCol : lyrNormCol;
                let lineDrawW = textAreaW;
                if (isLyrHov) {
                    const timeStr = format_duration_sec(trackInfoSyncedLines.at(l).time);
                    const timeW = 40;
                    lineDrawW = Math.max(30, textAreaW - timeW - 4);
                    gr.GdiDrawText(timeStr, fontChapTime, mutedCol, br.x + 10 + textAreaW - timeW, ly, timeW, m.lineH, DT_RIGHT | DT_VCENTER | DT_SINGLELINE);
                }
                gr.GdiDrawText(lineTxt, inpFont, lineCol, br.x + 10, ly, lineDrawW, m.lineH, DT_LEFT | DT_VCENTER | DT_SINGLELINE);
            }
        }
    }
    if (m.lyrLinkRect.w > 0 && trackInfoSourceLabel !== "") {
        const llr = m.lyrLinkRect;
        const lyrSrcTxt = llr.clickable ? (trackInfoSourceLabel + " \u2197") : trackInfoSourceLabel;
        const lyrLinkCol = (llr.clickable && trackInfoLyrLinkHover) ? uiTheme.accent : mutedCol;
        gr.GdiDrawText(lyrSrcTxt, fontChapTime, lyrLinkCol, llr.x, llr.y, llr.w, llr.h, DT_LEFT | DT_VCENTER | DT_SINGLELINE);
    }
    if (m.hasSb) {
        const sb = m.sbRect;
        gr.FillRoundRect(sb.x, sb.y, sb.w, sb.h, 3, 3, trackCol);
        const thumbAlpha = (trackInfoSbDrag || trackInfoSbHover) ? 0xFF : 0xDD;
        const thumbCol = ((thumbAlpha << 24) | (rawAccent & 0x00FFFFFF)) >>> 0;
        gr.FillRoundRect(sb.x + 1, sb.thumbY + 1, Math.max(2, sb.w - 2), Math.max(12, sb.thumbH - 2), 2, 2, thumbCol);
    }
}

/* ============================================================================
6. ЕДИНЫЕ ОБРАБОТЧИКИ ВВОДА, УВЕДОМЛЕНИЙ И ОЧИСТКИ РЕСУРСОВ МОДАЛОК
============================================================================ */

function draw_active_modal(gr, w, h) {
    if (inputModalOpen) {
        draw_input_modal(gr, w, h);
    } else if (confirmModalOpen) {
        draw_confirm_modal(gr, w, h);
    } else if (restoreModalOpen) {
        draw_restore_modal(gr, w, h);
    } else if (colorsModalOpen) {
        draw_colors_modal(gr, w, h);
    } else if (presetModalOpen) {
        draw_preset_modal(gr, w, h);
    } else if (chapModalOpen) {
        draw_chap_modal(gr, w, h);
    } else if (fontModalOpen) {
        draw_font_modal(gr, w, h);
    } else if (effectModalOpen) {
        draw_effect_modal(gr, w, h);
    } else if (eqPresetModalOpen) {
        draw_eq_preset_modal(gr, w, h);
    } else if (trackInfoModalOpen) {
        draw_track_info_modal(gr, w, h);
    }
}

function handle_modal_lbtn_down(x, y) {
    if (trackInfoModalOpen) {
        const m = get_track_info_modal_layout(window.Width, window.Height);
        if (x < m.x || x > m.x + m.w || y < m.y || y > m.y + m.h) {
            close_track_info_modal(false);
            return true;
        }
        if (x >= m.closeRect.x && x <= m.closeRect.x + m.closeRect.w &&
            y >= m.closeRect.y && y <= m.closeRect.y + m.closeRect.h) {
            close_track_info_modal(false);
            return true;
        }
        for (let i = 0; i < m.roundBtns.length; i++) {
            const b = m.roundBtns[i];
            const dx = x - b.cx;
            const dy = y - b.cy;
            if (dx * dx + dy * dy <= b.r * b.r) {
                trackInfoPressedBtnId = b.id;
                trigger_track_info_action(b.id);
                window.Repaint();
                return true;
            }
        }
        if (trackInfoBioMainPhotoRect &&
            x >= trackInfoBioMainPhotoRect.x && x <= trackInfoBioMainPhotoRect.x + trackInfoBioMainPhotoRect.w &&
            y >= trackInfoBioMainPhotoRect.y && y <= trackInfoBioMainPhotoRect.y + trackInfoBioMainPhotoRect.h) {
            const openUrl = trackInfoBioMainFileUrl || trackInfoBioUrl;
            if (openUrl) {
                try {
                    const wsh = new ActiveXObject("WScript.Shell");
                    wsh.Run(openUrl);
                } catch (e) { }
            }
            return true;
        }
        for (let giClick = 0; giClick < trackInfoBioGallery.length; giClick++) {
            const gItem = trackInfoBioGallery.at(giClick);
            if (gItem && gItem.rect &&
                x >= gItem.rect.x && x <= gItem.rect.x + gItem.rect.w &&
                y >= gItem.rect.y && y <= gItem.rect.y + gItem.rect.h) {
                if (gItem.url) {
                    try {
                        const wsh = new ActiveXObject("WScript.Shell");
                        wsh.Run(gItem.url);
                    } catch (e) { }
                }
                return true;
            }
        }
        if (m.bioLinkRect.w > 0 && trackInfoBioUrl !== "" &&
            x >= m.bioLinkRect.x && x <= m.bioLinkRect.x + m.bioLinkRect.w &&
            y >= m.bioLinkRect.y && y <= m.bioLinkRect.y + m.bioLinkRect.h) {
            try {
                const wsh = new ActiveXObject("WScript.Shell");
                wsh.Run(trackInfoBioUrl);
            } catch (e) { }
            return true;
        }
        if (m.bioLangRect.w > 0 &&
            x >= m.bioLangRect.x && x <= m.bioLangRect.x + m.bioLangRect.w &&
            y >= m.bioLangRect.y && y <= m.bioLangRect.y + m.bioLangRect.h) {
            trackInfoBioForcedLang = m.bioLangRect.targetLang;
            trackInfoBioTriedArtists = new Array();
            const splitDuetsCfg = (typeof get_search_api_config === "function" && get_search_api_config("wikipedia") && get_search_api_config("wikipedia").split_duets !== undefined)
                ? Boolean(get_search_api_config("wikipedia").split_duets)
                : true;
            const duetMembers = splitDuetsCfg ? split_collab_artists_list(trackInfoData.artist) : new Array();
            let targetArtistForLang = (trackInfoBioForcedLang === "en")
                ? trackInfoData.artist
                : (trackInfoBioResolvedArtist || trackInfoData.artist);
            if (duetMembers.length > 1 && trackInfoBioActiveLang) {
                for (let dm = 0; dm < duetMembers.length; dm++) {
                    const mKey = get_bio_cache_key(trackInfoBioActiveLang, duetMembers.at(dm));
                    if (mKey && trackInfoBioCache[mKey] && trackInfoBioCache[mKey].text) {
                        targetArtistForLang = duetMembers.at(dm);
                        break;
                    }
                }
            }
            start_wikipedia_bio_fetch(targetArtistForLang, trackInfoBioForcedLang);
            window.Repaint();
            return true;
        }
        if (m.lyrLinkRect.w > 0 && m.lyrLinkRect.clickable &&
            x >= m.lyrLinkRect.x && x <= m.lyrLinkRect.x + m.lyrLinkRect.w &&
            y >= m.lyrLinkRect.y && y <= m.lyrLinkRect.y + m.lyrLinkRect.h) {
            trigger_track_info_action("lrclib");
            return true;
        }
        if (m.hasBioSb && x >= m.bioSbRect.x - 4 && x <= m.bioSbRect.x + m.bioSbRect.w + 4 &&
            y >= m.bioSbRect.y && y <= m.bioSbRect.y + m.bioSbRect.h) {
            trackInfoBioSbDrag = true;
            if (y >= m.bioSbRect.thumbY && y <= m.bioSbRect.thumbY + m.bioSbRect.thumbH) {
                trackInfoBioSbGrabOffset = y - m.bioSbRect.thumbY;
            } else {
                trackInfoBioSbGrabOffset = Math.round(m.bioSbRect.thumbH / 2);
                set_track_info_bio_scroll_from_y(y, m);
            }
            window.Repaint();
            return true;
        }
        if (m.hasSb && x >= m.sbRect.x - 4 && x <= m.sbRect.x + m.sbRect.w + 4 &&
            y >= m.sbRect.y && y <= m.sbRect.y + m.sbRect.h) {
            trackInfoAutoScroll = false;
            trackInfoSbDrag = true;
            if (y >= m.sbRect.thumbY && y <= m.sbRect.thumbY + m.sbRect.thumbH) {
                trackInfoSbGrabOffset = y - m.sbRect.thumbY;
            } else {
                trackInfoSbGrabOffset = Math.round(m.sbRect.thumbH / 2);
                set_track_info_scroll_from_y(y, m);
            }
            window.Repaint();
            return true;
        }
        const mLine = get_track_info_line_at("meta", x, y, m);
        if (mLine >= 0) {
            trackInfoSelPane = "meta";
            trackInfoSelAnchor = mLine;
            trackInfoSelFocus = mLine;
            trackInfoSelecting = true;
            repaint_modal_rect(m);
            return true;
        }
        if (m.isDualCol && trackInfoBioLines.length > 0 &&
            x >= m.bioBodyRect.x && x <= m.bioBodyRect.x + m.bioBodyRect.w &&
            y >= m.bioBodyRect.y && y <= m.bioBodyRect.y + m.bioBodyRect.h) {
            const bLine = get_track_info_line_at("bio", x, y, m);
            if (bLine >= 0) {
                trackInfoSelPane = "bio";
                trackInfoSelAnchor = bLine;
                trackInfoSelFocus = bLine;
                trackInfoSelecting = true;
            } else {
                trackInfoSelPane = "";
                trackInfoSelAnchor = -1;
                trackInfoSelFocus = -1;
            }
            repaint_modal_rect(m);
            return true;
        }
        if (x >= m.bodyRect.x && x <= m.bodyRect.x + m.bodyRect.w &&
            y >= m.bodyRect.y && y <= m.bodyRect.y + m.bodyRect.h) {
            if (trackInfoAutoScroll) {
                trackInfoAutoScroll = false;
            }
            if (trackInfoLyricsLines.length > 0) {
                const lLine = get_track_info_line_at("lyrics", x, y, m);
                if (lLine >= 0) {
                    trackInfoSelPane = "lyrics";
                    trackInfoSelAnchor = lLine;
                    trackInfoSelFocus = lLine;
                    trackInfoSelecting = true;
                } else {
                    trackInfoSelPane = "";
                    trackInfoSelAnchor = -1;
                    trackInfoSelFocus = -1;
                }
            }
            repaint_modal_rect(m);
            return true;
        }
        if (trackInfoSelPane !== "") {
            trackInfoSelPane = "";
            trackInfoSelAnchor = -1;
            trackInfoSelFocus = -1;
            repaint_modal_rect(m);
        }
        return true;
    }

    if (eqPresetModalOpen) {
        const m = get_eq_preset_modal_layout(window.Width, window.Height);
        if (x < m.x || x > m.x + m.w || y < m.y || y > m.y + m.h) {
            if (PL_SETTINGS.presetCloseOnOutsideClick) {
                close_secondary_modals();
            }
            return true;
        }
        if (x >= m.closeRect.x && x <= m.closeRect.x + m.closeRect.w &&
            y >= m.closeRect.y && y <= m.closeRect.y + m.closeRect.h) {
            close_secondary_modals();
            return true;
        }
        if (x >= m.saveRect.x && x <= m.saveRect.x + m.saveRect.w &&
            y >= m.saveRect.y && y <= m.saveRect.y + m.saveRect.h) {
            open_save_new_eq_preset_dialog();
            return true;
        }
        if (x >= m.overwriteRect.x && x <= m.overwriteRect.x + m.overwriteRect.w &&
            y >= m.overwriteRect.y && y <= m.overwriteRect.y + m.overwriteRect.h) {
            if (eqPresetSelectedIdx >= 0 && eqPresetSelectedIdx < eqPresetList.length) {
                const target = eqPresetList.at(eqPresetSelectedIdx);
                window.NotifyOthers("eq_preset_file_action", JSON.stringify({
                    op: "overwrite",
                    name: target.name
                }));
            }
            return true;
        }
        if (x >= m.resetRect.x && x <= m.resetRect.x + m.resetRect.w &&
            y >= m.resetRect.y && y <= m.resetRect.y + m.resetRect.h) {
            const zeros = new Array(18).fill(0);
            eqPresetSelectedIdx = -1;
            eqPresetActiveName = "";
            eqPresetCurrentBands = zeros;
            window.NotifyOthers("apply_eq_preset_data", JSON.stringify({
                name: "",
                enabled: true,
                bands: zeros
            }));
            window.Repaint();
            return true;
        }
        if (m.hasSb && x >= m.sbRect.x - 4 && x <= m.sbRect.x + m.sbRect.w + 4 &&
            y >= m.sbRect.y && y <= m.sbRect.y + m.sbRect.h) {
            eqPresetSbDrag = true;
            if (y >= m.sbRect.thumbY && y <= m.sbRect.thumbY + m.sbRect.thumbH) {
                eqPresetSbGrabOffset = y - m.sbRect.thumbY;
            } else {
                eqPresetSbGrabOffset = Math.round(m.sbRect.thumbH / 2);
                set_eq_preset_scroll_from_y(y, m);
            }
            window.Repaint();
            return true;
        }
        if (y >= m.listY && y < m.listY + m.visibleRows * m.rowH && x >= m.x + 10 && x < m.contentRight) {
            const row = Math.floor((y - m.listY) / m.rowH);
            const idx = eqPresetScroll + row;
            if (idx >= 0 && idx < eqPresetList.length) {
                const item = eqPresetList.at(idx);
                if (x >= m.contentRight - 26) {
                    const delName = item.name;
                    open_confirm_dialog({
                        title: L("eq_del_confirm_title"),
                        message: L("eq_del_confirm_msg", delName)
                    }, function () {
                        window.NotifyOthers("eq_preset_file_action", JSON.stringify({
                            op: "delete",
                            name: delName
                        }));
                    }, function () {
                        eqPresetModalOpen = true;
                        window.NotifyOthers("modal_opened", "");
                        window.Repaint();
                    });
                } else {
                    apply_eq_preset_by_index(idx);
                }
            }
        }
        return true;
    }
    if (inputModalOpen) {
        const m = get_input_modal_layout(window.Width, window.Height);
        if (x < m.x || x > m.x + m.w || y < m.y || y > m.y + m.h) {
            return true;
        }

        if (x >= m.closeRect.x && x <= m.closeRect.x + m.closeRect.w &&
            y >= m.closeRect.y && y <= m.closeRect.y + m.closeRect.h) {
            close_input_dialog(false);
            return true;
        }
        if (x >= m.okRect.x && x <= m.okRect.x + m.okRect.w &&
            y >= m.okRect.y && y <= m.okRect.y + m.okRect.h) {
            close_input_dialog(true);
            return true;
        }
        if (x >= m.cancelRect.x && x <= m.cancelRect.x + m.cancelRect.w &&
            y >= m.cancelRect.y && y <= m.cancelRect.y + m.cancelRect.h) {
            close_input_dialog(false);
            return true;
        }
        if (x >= m.boxRect.x && x <= m.boxRect.x + m.boxRect.w &&
            y >= m.boxRect.y && y <= m.boxRect.y + m.boxRect.h) {
            const relX = (x - (m.boxRect.x + 8)) + inputScrollX;
            const pos = get_char_index_at_rel_x(relX);
            if (utils.IsKeyPressed(VK_SHIFT)) {
                inputDialogCursor = pos;
                inputSelEnd = pos;
            } else {
                inputDialogCursor = pos;
                inputSelStart = pos;
                inputSelEnd = pos;
            }
            inputMouseSelecting = true;
            inputCaretVisible = true;
            window.Repaint();
            return true;
        }
        return true;
    }
    if (colorsModalOpen) {
        const m = get_colors_modal_layout(window.Width, window.Height);
        if (x < m.x || x > m.x + m.w || y < m.y || y > m.y + m.h) {
            return true;
        }
        if (colorsEditSlotIdx >= 0) {
            const activeSl = m.slots.at(colorsEditSlotIdx);
            const inActiveHex = (activeSl && x >= activeSl.hexRect.x && x <= activeSl.hexRect.x + activeSl.hexRect.w &&
                y >= activeSl.hexRect.y && y <= activeSl.hexRect.y + activeSl.hexRect.h);
            if (!inActiveHex) {
                commit_colors_inline_edit(true);
            }
        }
        if (x >= m.closeRect.x && x <= m.closeRect.x + m.closeRect.w &&
            y >= m.closeRect.y && y <= m.closeRect.y + m.closeRect.h) {
            close_colors_modal(false);
            return true;
        }
        if (x >= m.magicRect.x && x <= m.magicRect.x + m.magicRect.w &&
            y >= m.magicRect.y && y <= m.magicRect.y + m.magicRect.h) {
            apply_magic_to_colors_draft();
            return true;
        }
        if (x >= m.okRect.x && x <= m.okRect.x + m.okRect.w &&
            y >= m.okRect.y && y <= m.okRect.y + m.okRect.h) {
            close_colors_modal(true);
            return true;
        }
        if (x >= m.cancelRect.x && x <= m.cancelRect.x + m.cancelRect.w &&
            y >= m.cancelRect.y && y <= m.cancelRect.y + m.cancelRect.h) {
            close_colors_modal(false);
            return true;
        }
        for (let i = 0; i < m.slots.length; i++) {
            const slObj = m.slots.at(i);
            const def = COLOR_SLOT_DEFS.at(i);
            if (slObj.autoRect &&
                x >= slObj.autoRect.x && x <= slObj.autoRect.x + slObj.autoRect.w &&
                y >= slObj.autoRect.y && y <= slObj.autoRect.y + slObj.autoRect.h) {
                if (colorsDraft && colorsAutoMap) {
                    if (!colorsAutoMap[def.key]) {
                        colorsAutoMap[def.key] = true;
                        recompute_auto_colors_in_draft();
                        broadcast_colors_preview_state(colorsDraft);
                    }
                }
                return true;
            }
            if (x >= slObj.hexRect.x && x <= slObj.hexRect.x + slObj.hexRect.w &&
                y >= slObj.hexRect.y && y <= slObj.hexRect.y + slObj.hexRect.h) {
                if (colorsEditSlotIdx === i) {
                    colorsEditSelectedAll = !colorsEditSelectedAll;
                    colorsEditCursor = colorsEditText.length;
                    colorsEditCaretVisible = true;
                } else {
                    colorsEditSlotIdx = i;
                    colorsEditText = format_argb_hex_str(get_draft_effective_color(def.key));
                    colorsEditCursor = colorsEditText.length;
                    colorsEditSelectedAll = true;
                    start_colors_edit_caret();
                }
                window.Repaint();
                return true;
            }
            if ((x >= slObj.swatchRect.x && x <= slObj.swatchRect.x + slObj.swatchRect.w &&
                y >= slObj.swatchRect.y && y <= slObj.swatchRect.y + slObj.swatchRect.h) ||
                (x >= slObj.labelRect.x && x <= slObj.labelRect.x + slObj.labelRect.w &&
                    y >= slObj.labelRect.y && y <= slObj.labelRect.y + slObj.labelRect.h)) {
                const startCol = get_draft_effective_color(def.key);
                const picked = utils.ColourPicker(window.ID, startCol);
                if (picked !== undefined && picked !== null && colorsDraft) {
                    colorsDraft[def.key] = picked >>> 0;
                    if (def.canAuto && colorsAutoMap) {
                        colorsAutoMap[def.key] = false;
                    }
                    recompute_auto_colors_in_draft();
                    broadcast_colors_preview_state(colorsDraft);
                }
                return true;
            }

        }
        return true;
    }
    if (restoreModalOpen) {
        const m = get_restore_modal_layout(window.Width, window.Height);
        if (x < m.x || x > m.x + m.w || y < m.y || y > m.y + m.h) {
            close_secondary_modals();
            return true;
        }
        if (x >= m.closeRect.x && x <= m.closeRect.x + m.closeRect.w &&
            y >= m.closeRect.y && y <= m.closeRect.y + m.closeRect.h) {
            close_secondary_modals();
            return true;
        }
        if (x >= m.applyRect.x && x <= m.applyRect.x + m.applyRect.w &&
            y >= m.applyRect.y && y <= m.applyRect.y + m.applyRect.h) {
            if (restoreSelectedIdx >= 0 && restoreSelectedIdx < restoreBackupList.length) {
                confirm_and_run_restore(restoreSelectedIdx);
            }
            return true;
        }
        if (m.hasSb && x >= m.sbRect.x - 4 && x <= m.sbRect.x + m.sbRect.w + 4 &&
            y >= m.sbRect.y && y <= m.sbRect.y + m.sbRect.h) {
            restoreSbDrag = true;
            if (y >= m.sbRect.thumbY && y <= m.sbRect.thumbY + m.sbRect.thumbH) {
                restoreSbGrabOffset = y - m.sbRect.thumbY;
            } else {
                restoreSbGrabOffset = Math.round(m.sbRect.thumbH / 2);
                set_restore_scroll_from_y(y, m);
            }
            window.Repaint();
            return true;
        }
        if (y >= m.listY && y < m.listY + m.visibleRows * m.rowH && x >= m.x + 10 && x < m.contentRight) {
            const row = Math.floor((y - m.listY) / m.rowH);
            const idx = restoreScroll + row;
            if (idx >= 0 && idx < restoreBackupList.length) {
                const item = restoreBackupList.at(idx);
                if (x >= m.contentRight - 26) {
                    const delName = item.name;
                    const delPath = item.path;
                    open_confirm_dialog({
                        title: L("bkp_del_confirm_title"),
                        message: L("bkp_del_confirm_msg", delName)
                    }, function () {
                        try {
                            const fso = new ActiveXObject("Scripting.FileSystemObject");
                            if (delPath && fso.FileExists(delPath)) {
                                fso.DeleteFile(delPath, true);
                            }
                        } catch (e) { }
                        restoreBackupList = scan_backup_archives();
                        if (restoreSelectedIdx >= restoreBackupList.length) {
                            restoreSelectedIdx = restoreBackupList.length - 1;
                        }
                        restoreHoverIdx = -1;
                        restoreDeleteHoverIdx = -1;
                        restoreModalOpen = true;
                        window.NotifyOthers("modal_opened", "");
                        window.Repaint();
                    }, function () {
                        restoreHoverIdx = -1;
                        restoreDeleteHoverIdx = -1;
                        restoreModalOpen = true;
                        window.NotifyOthers("modal_opened", "");
                        window.Repaint();
                    });
                } else {
                    restoreSelectedIdx = idx;
                    window.Repaint();
                }
            }
        }
        return true;
    }

    if (confirmModalOpen) {
        const m = get_confirm_modal_layout(window.Width, window.Height);

        if (x < m.x || x > m.x + m.w || y < m.y || y > m.y + m.h) {
            close_confirm_dialog(false);
            return true;
        }
        if (m.linkRects && m.linkRects.length > 0) {
            for (let k = 0; k < m.linkRects.length; k++) {
                const lr = m.linkRects.at(k);
                if (x >= lr.x && x <= lr.x + lr.w && y >= lr.y && y <= lr.y + lr.h) {
                    try {
                        const wsh = new ActiveXObject("WScript.Shell");
                        wsh.Run(lr.url);
                    } catch (e) { }
                    return true;
                }
            }
        }
        if (x >= m.closeRect.x && x <= m.closeRect.x + m.closeRect.w &&
            y >= m.closeRect.y && y <= m.closeRect.y + m.closeRect.h) {
            close_confirm_dialog(false);
            return true;
        }
        if (x >= m.yesRect.x && x <= m.yesRect.x + m.yesRect.w &&
            y >= m.yesRect.y && y <= m.yesRect.y + m.yesRect.h) {
            close_confirm_dialog(true);
            return true;
        }
        if (x >= m.noRect.x && x <= m.noRect.x + m.noRect.w &&
            y >= m.noRect.y && y <= m.noRect.y + m.noRect.h) {
            close_confirm_dialog(false);
            return true;
        }
        return true;
    }
    if (presetModalOpen) {
        const m = get_preset_modal_layout(window.Width, window.Height);
        if (x < m.x || x > m.x + m.w || y < m.y || y > m.y + m.h) {
            if (PL_SETTINGS.presetCloseOnOutsideClick) {
                close_secondary_modals();
            }
            return true;
        }
        if (x >= m.closeRect.x && x <= m.closeRect.x + m.closeRect.w &&
            y >= m.closeRect.y && y <= m.closeRect.y + m.closeRect.h) {
            close_secondary_modals();
            return true;
        }
        if (x >= m.saveRect.x && x <= m.saveRect.x + m.saveRect.w &&
            y >= m.saveRect.y && y <= m.saveRect.y + m.saveRect.h) {
            save_current_as_preset();
            return true;
        }
        if (x >= m.overwriteRect.x && x <= m.overwriteRect.x + m.overwriteRect.w &&
            y >= m.overwriteRect.y && y <= m.overwriteRect.y + m.overwriteRect.h) {
            overwrite_selected_preset();
            return true;
        }
        if (x >= m.magicRect.x && x <= m.magicRect.x + m.magicRect.w &&
            y >= m.magicRect.y && y <= m.magicRect.y + m.magicRect.h) {
            apply_magic_random_theme();
            return true;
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
            return true;
        }
        if (y >= m.listY && y < m.listY + m.visibleRows * m.rowH && x >= m.x + 10 && x < m.contentRight) {
            const row = Math.floor((y - m.listY) / m.rowH);
            const idx = presetScroll + row;
            if (idx >= 0 && idx < uiPresets.length) {
                if (uiPresets.length > 1 && x >= m.contentRight - 26) {
                    const delName = uiPresets.at(idx).name;
                    open_confirm_dialog({
                        title: L("modal_del_preset_title"),
                        message: L("modal_del_preset_msg", delName)
                    }, function () {
                        if (idx >= 0 && idx < uiPresets.length && uiPresets.length > 1) {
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
                        }
                        presetHoverIdx = -1;
                        presetDeleteHoverIdx = -1;
                        presetModalOpen = true;
                        window.NotifyOthers("modal_opened", "");
                        window.Repaint();
                    }, function () {
                        presetHoverIdx = -1;
                        presetDeleteHoverIdx = -1;
                        presetModalOpen = true;
                        window.NotifyOthers("modal_opened", "");
                        window.Repaint();
                    });
                } else {
                    presetSelectedIdx = idx;
                    apply_preset_by_index(idx);
                }
            }
        }
        return true;
    }
    if (chapModalOpen) {
        const m = get_chap_modal_layout(window.Width, window.Height);
        if (x < m.x || x > m.x + m.w || y < m.y || y > m.y + m.h) {
            if (PL_SETTINGS.chapCloseOnOutsideClick) {
                close_secondary_modals();
            }
            return true;
        }
        if (x >= m.closeRect.x && x <= m.closeRect.x + m.closeRect.w &&
            y >= m.closeRect.y && y <= m.closeRect.y + m.closeRect.h) {
            close_secondary_modals();
            return true;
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
            return true;
        }
        if (y >= m.listY && y < m.listY + m.visibleRows * m.rowH && x >= m.x + 10 && x < m.contentRight) {
            const row = Math.floor((y - m.listY) / m.rowH);
            const idx = chapScroll + row;
            if (idx >= 0 && idx < chapList.length) {
                chapHoverIdx = idx;
                activate_chapter_by_index(idx);
            }
        }
        return true;
    }
    if (fontModalOpen) {
        const m = get_font_modal_layout(window.Width, window.Height);
        if (x < m.x || x > m.x + m.w || y < m.y || y > m.y + m.h) {
            close_secondary_modals();
            return true;
        }
        if (x >= m.closeRect.x && x <= m.closeRect.x + m.closeRect.w &&
            y >= m.closeRect.y && y <= m.closeRect.y + m.closeRect.h) {
            close_secondary_modals();
            return true;
        }
        if (x >= m.applyRect.x && x <= m.applyRect.x + m.applyRect.w &&
            y >= m.applyRect.y && y <= m.applyRect.y + m.applyRect.h) {
            apply_selected_font_settings();
            return true;
        }
        if (m.hasSb && x >= m.sbRect.x - 3 && x <= m.sbRect.x + m.sbRect.w + 3 &&
            y >= m.sbRect.y && y <= m.sbRect.y + m.sbRect.h) {
            fontSbDrag = true;
            if (y >= m.sbRect.thumbY && y <= m.sbRect.thumbY + m.sbRect.thumbH) {
                fontSbGrabOffset = y - m.sbRect.thumbY;
            } else {
                fontSbGrabOffset = Math.round(m.sbRect.thumbH / 2);
                set_font_scroll_from_y(y, m);
            }
            window.Repaint();
            return true;
        }
        if (y >= m.listY && y < m.listY + m.listH) {
            if (x >= m.famX && x <= m.famX + (m.famContentW || m.famW)) {
                const row = Math.floor((y - m.listY) / m.rowH);
                const idx = fontListScroll + row;
                if (idx >= 0 && idx < PL_SETTINGS.fontList.length) {
                    fontSelectedFamily = PL_SETTINGS.fontList.at(idx);
                    window.Repaint();
                }
                return true;
            }
            if (x >= m.sizeX && x <= m.sizeX + m.sizeW) {
                const szRowH = Math.floor(m.totalListH / PL_SETTINGS.fontSizes.length);
                const sIdx = Math.floor((y - m.listY) / szRowH);
                if (sIdx >= 0 && sIdx < PL_SETTINGS.fontSizes.length) {
                    fontSelectedSize = PL_SETTINGS.fontSizes.at(sIdx);
                    window.Repaint();
                }
                return true;
            }
        }
        return true;
    }
    if (effectModalOpen) {
        const m = get_effect_modal_layout(window.Width, window.Height);
        if (x < m.x || x > m.x + m.w || y < m.y || y > m.y + m.h) {
            close_effect_modal();
            return true;
        }
        if (x >= m.closeRect.x && x <= m.closeRect.x + m.closeRect.w &&
            y >= m.closeRect.y && y <= m.closeRect.y + m.closeRect.h) {
            close_effect_modal();
            return true;
        }
        if (x >= m.applyRect.x && x <= m.applyRect.x + m.applyRect.w &&
            y >= m.applyRect.y && y <= m.applyRect.y + m.applyRect.h) {
            apply_selected_effect_settings();
            return true;
        }
        if (m.hasSb && x >= m.sbRect.x - 3 && x <= m.sbRect.x + m.sbRect.w + 3 &&
            y >= m.sbRect.y && y <= m.sbRect.y + m.sbRect.h) {
            effectSbDrag = true;
            if (y >= m.sbRect.thumbY && y <= m.sbRect.thumbY + m.sbRect.thumbH) {
                effectSbGrabOffset = y - m.sbRect.thumbY;
            } else {
                effectSbGrabOffset = Math.round(m.sbRect.thumbH / 2);
                set_effect_scroll_from_y(y, m);
            }
            window.Repaint();
            return true;
        }
        if (y >= m.listY && y < m.listY + m.listH && x >= m.listX && x <= m.listX + (m.listContentW || m.listW)) {
            const row = Math.floor((y - m.listY) / m.rowH);
            const idx = effectListScroll + row;
            if (idx >= 0 && idx < effectItemsList.length) {
                effectSelectedId = effectItemsList.at(idx).id;
                effectPreviewSeed = Math.floor(Math.random() * 1000000);
                update_effect_preview_timer();
                const previewTheme = Object.assign({}, uiTheme, {
                    effect: effectSelectedId,
                    effectSeed: effectPreviewSeed
                });
                window.NotifyOthers("preload_effect", JSON.stringify(previewTheme));
                window.Repaint();
            }
            return true;
        }

        return true;
    }
    return false;
}
function handle_modal_lbtn_up() {
    if (inputModalOpen) {
        inputMouseSelecting = false;
        return true;
    }
    if (confirmModalOpen) {
        return true;
    }
    if (colorsModalOpen) {
        return true;
    }

    if (restoreModalOpen) {
        if (restoreSbDrag) {
            restoreSbDrag = false;
            window.Repaint();
        }
        return true;
    }

    if (presetModalOpen) {
        if (presetSbDrag) {
            presetSbDrag = false;
            window.Repaint();
        }
        return true;
    }
    if (chapModalOpen) {
        if (chapSbDrag) {
            chapSbDrag = false;
            window.Repaint();
        }
        return true;
    }
    if (fontModalOpen) {
        if (fontSbDrag) {
            fontSbDrag = false;
            window.Repaint();
        }
        return true;
    }
    if (effectModalOpen) {
        if (effectSbDrag) {
            effectSbDrag = false;
            window.Repaint();
        }
        return true;
    }
    if (eqPresetModalOpen) {
        if (eqPresetSbDrag) {
            eqPresetSbDrag = false;
            window.Repaint();
        }
        return true;
    }
    if (trackInfoModalOpen) {
        if (trackInfoSelecting) {
            trackInfoSelecting = false;
            if (trackInfoSelAnchor === trackInfoSelFocus) {
                const clickedPane = trackInfoSelPane;
                const clickedIdx = trackInfoSelAnchor;
                trackInfoSelPane = "";
                trackInfoSelAnchor = -1;
                trackInfoSelFocus = -1;
                if (clickedPane === "lyrics" && clickedIdx >= 0 && clickedIdx < trackInfoSyncedLines.length && is_track_info_target_playing()) {
                    const targetSec = Math.max(0, Number(trackInfoSyncedLines.at(clickedIdx).time) || 0);
                    fb.PlaybackTime = targetSec;
                    trackInfoAutoScroll = true;
                    tick_track_info_autoscroll(false);
                }
                window.Repaint();
            }
        }
        if (trackInfoSbDrag || trackInfoBioSbDrag || trackInfoPressedBtnId !== "") {
            trackInfoSbDrag = false;
            trackInfoBioSbDrag = false;
            trackInfoPressedBtnId = "";
            window.Repaint();
        }
        return true;
    }
    return false;
}

function handle_modal_lbtn_dblclk(x, y) {
    if (inputModalOpen) {
        const m = get_input_modal_layout(window.Width, window.Height);
        if (x >= m.boxRect.x && x <= m.boxRect.x + m.boxRect.w &&
            y >= m.boxRect.y && y <= m.boxRect.y + m.boxRect.h) {
            inputSelStart = 0;
            inputSelEnd = inputDialogText.length;
            inputDialogCursor = inputDialogText.length;
            window.Repaint();
        }
        return true;
    }
    if (presetModalOpen) {
        const m = get_preset_modal_layout(window.Width, window.Height);
        if (y >= m.listY && y < m.listY + m.visibleRows * m.rowH && x >= m.x + 10 && x < m.contentRight - 26) {
            const row = Math.floor((y - m.listY) / m.rowH);
            const idx = presetScroll + row;
            if (idx >= 0 && idx < uiPresets.length) {
                const target = uiPresets.at(idx);
                open_rename_preset_dialog(idx, target.name);
            }
        }
        return true;
    }
    if (eqPresetModalOpen) {
        const m = get_eq_preset_modal_layout(window.Width, window.Height);
        if (y >= m.listY && y < m.listY + m.visibleRows * m.rowH && x >= m.x + 10 && x < m.contentRight - 26) {
            const row = Math.floor((y - m.listY) / m.rowH);
            const idx = eqPresetScroll + row;
            if (idx >= 0 && idx < eqPresetList.length) {
                open_rename_eq_preset_dialog(idx, eqPresetList.at(idx).name);
            }
        }
        return true;
    }
    return is_any_modal_open();
}


function handle_modal_rbtn_up(x, y) {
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
    if (eqPresetModalOpen) {
        const m = get_eq_preset_modal_layout(window.Width, window.Height);
        if (y >= m.listY && y < m.listY + m.visibleRows * m.rowH && x >= m.x + 10 && x < m.contentRight - 26) {
            const row = Math.floor((y - m.listY) / m.rowH);
            const idx = eqPresetScroll + row;
            if (idx >= 0 && idx < eqPresetList.length) {
                eqPresetSelectedIdx = idx;
                window.Repaint();
            }
        }
        return true;
    }
    return is_any_modal_open();
}

let modalBaseBmp = null;
let modalBaseKey = "";

function clear_modal_base_bmp() {
    if (modalBaseBmp && typeof modalBaseBmp.Dispose === "function") {
        try {
            modalBaseBmp.Dispose();
        } catch (e) { }
    }
    modalBaseBmp = null;
    modalBaseKey = "";
}

function get_modal_theme_sig() {
    return (uiTheme.bg >>> 0) + "_" + (uiTheme.accent >>> 0) + "_" + (uiTheme.text >>> 0) + "_" +
        (uiTheme.selText >>> 0) + "_" + ((uiTheme.sliderBg || 0) >>> 0) + "_" +
        (uiTheme.fontFamily || "") + "_" + (uiTheme.fontSize || 13) + "_" + (uiTheme.lang || "");
}

function repaint_modal_rect(m) {
    if (m && typeof window.RepaintRect === "function") {
        window.RepaintRect(Math.max(0, m.x - 4), Math.max(0, m.y - 2), m.w + 8, m.h + 8);
    } else {
        window.Repaint();
    }
}

function repaint_modal_list_rows(m, scrollPos, visRows, idx1, idx2) {
    if (!m || typeof window.RepaintRect !== "function") {
        window.Repaint();
        return;
    }
    const targets = [idx1, idx2];
    for (let i = 0; i < targets.length; i++) {
        const idx = targets[i];
        if (idx >= scrollPos && idx < scrollPos + visRows) {
            const ry = m.listY + (idx - scrollPos) * m.rowH;
            window.RepaintRect(m.x + 8, ry, m.w - 16, m.rowH);
        }
    }
}

let lastModalMoveMs = 0;
function handle_modal_move(x, y, mask) {
    const nowModalMs = Date.now();
    if (!inputMouseSelecting && !trackInfoSelecting && !restoreSbDrag && !presetSbDrag && !chapSbDrag && !eqPresetSbDrag && !fontSbDrag && !effectSbDrag && !trackInfoSbDrag && !trackInfoBioSbDrag && (nowModalMs - lastModalMoveMs) < 35) {
        return true;
    }
    lastModalMoveMs = nowModalMs;
    if (trackInfoModalOpen) {
        trackInfoMouseX = x;
        trackInfoMouseY = y;
        const m = get_track_info_modal_layout(window.Width, window.Height);
        if (trackInfoSelecting) {
            if (mask & 1) {
                const hitLine = get_track_info_line_at(trackInfoSelPane, x, y, m);
                if (hitLine >= 0 && hitLine !== trackInfoSelFocus) {
                    trackInfoSelFocus = hitLine;
                    repaint_modal_rect(m);
                }
            } else {
                trackInfoSelecting = false;
            }
            return true;
        }
        if (trackInfoBioSbDrag) {
            if (mask & 1)
                set_track_info_bio_scroll_from_y(y, m);
            else
                trackInfoBioSbDrag = false;
            return true;
        }
        if (trackInfoSbDrag) {
            if (mask & 1)
                set_track_info_scroll_from_y(y, m);
            else
                trackInfoSbDrag = false;
            return true;
        }
        const prevCl = trackInfoCloseHover;
        const prevSb = trackInfoSbHover;
        const prevBioSb = trackInfoBioSbHover;
        const prevBioLink = trackInfoBioLinkHover;
        const prevLyrLink = trackInfoLyrLinkHover;
        const prevBtn = trackInfoHoverBtnId;
        const prevLyrHov = trackInfoLyrHoverIdx;
        const prevGalHov = trackInfoBioGalleryHoverIdx;
        trackInfoBioGalleryHoverIdx = -2;
        if (trackInfoBioMainPhotoRect &&
            x >= trackInfoBioMainPhotoRect.x && x <= trackInfoBioMainPhotoRect.x + trackInfoBioMainPhotoRect.w &&
            y >= trackInfoBioMainPhotoRect.y && y <= trackInfoBioMainPhotoRect.y + trackInfoBioMainPhotoRect.h) {
            trackInfoBioGalleryHoverIdx = -1;
        } else {
            for (let giHov = 0; giHov < trackInfoBioGallery.length; giHov++) {
                const gItem = trackInfoBioGallery.at(giHov);
                if (gItem && gItem.rect &&
                    x >= gItem.rect.x && x <= gItem.rect.x + gItem.rect.w &&
                    y >= gItem.rect.y && y <= gItem.rect.y + gItem.rect.h) {
                    trackInfoBioGalleryHoverIdx = giHov;
                    break;
                }
            }
        }

        trackInfoCloseHover = (x >= m.closeRect.x && x <= m.closeRect.x + m.closeRect.w &&
            y >= m.closeRect.y && y <= m.closeRect.y + m.closeRect.h);
        trackInfoSbHover = (m.hasSb && x >= m.sbRect.x - 4 && x <= m.sbRect.x + m.sbRect.w + 4 &&
            y >= m.sbRect.y && y <= m.sbRect.y + m.sbRect.h);
        trackInfoBioSbHover = (m.hasBioSb && x >= m.bioSbRect.x - 4 && x <= m.bioSbRect.x + m.bioSbRect.w + 4 &&
            y >= m.bioSbRect.y && y <= m.bioSbRect.y + m.bioSbRect.h);
        trackInfoBioLinkHover = (m.bioLinkRect.w > 0 &&
            x >= m.bioLinkRect.x && x <= m.bioLinkRect.x + m.bioLinkRect.w &&
            y >= m.bioLinkRect.y && y <= m.bioLinkRect.y + m.bioLinkRect.h);
        trackInfoLyrLinkHover = (m.lyrLinkRect.w > 0 && m.lyrLinkRect.clickable &&
            x >= m.lyrLinkRect.x && x <= m.lyrLinkRect.x + m.lyrLinkRect.w &&
            y >= m.lyrLinkRect.y && y <= m.lyrLinkRect.y + m.lyrLinkRect.h);
        trackInfoHoverBtnId = "";
        for (let i = 0; i < m.roundBtns.length; i++) {
            const b = m.roundBtns[i];
            const dx = x - b.cx;
            const dy = y - b.cy;
            if (dx * dx + dy * dy <= b.r * b.r) {
                trackInfoHoverBtnId = b.id;
                break;
            }
        }
        if (trackInfoPressedBtnId !== "" && trackInfoHoverBtnId !== trackInfoPressedBtnId) {
            trackInfoPressedBtnId = "";
        }
        trackInfoLyrHoverIdx = (trackInfoSyncedLines.length > 0 && is_track_info_target_playing() && !trackInfoSbHover && trackInfoHoverBtnId === "")
            ? get_track_info_line_at("lyrics", x, y, m)
            : -1;
        if (prevCl !== trackInfoCloseHover || prevSb !== trackInfoSbHover ||
            prevBioSb !== trackInfoBioSbHover || prevBioLink !== trackInfoBioLinkHover ||
            prevLyrLink !== trackInfoLyrLinkHover || prevBtn !== trackInfoHoverBtnId ||
            prevLyrHov !== trackInfoLyrHoverIdx || prevGalHov !== trackInfoBioGalleryHoverIdx) {
            repaint_modal_rect(m);
        }
        return true;
    }

    lastModalMoveMs = nowModalMs;
    if (inputModalOpen) {
        const m = get_input_modal_layout(window.Width, window.Height);
        if (inputMouseSelecting) {
            if (mask & 1) {
                const relX = (x - (m.boxRect.x + 8)) + inputScrollX;
                const pos = get_char_index_at_rel_x(relX);
                if (pos !== inputSelEnd) {
                    inputSelEnd = pos;
                    inputDialogCursor = pos;
                    inputCaretVisible = true;
                    repaint_modal_rect(m);
                }
            } else {
                inputMouseSelecting = false;
            }
            return true;
        }
        const cHov = (x >= m.closeRect.x && x <= m.closeRect.x + m.closeRect.w &&
            y >= m.closeRect.y && y <= m.closeRect.y + m.closeRect.h);
        const oHov = (x >= m.okRect.x && x <= m.okRect.x + m.okRect.w &&
            y >= m.okRect.y && y <= m.okRect.y + m.okRect.h);
        const canHov = (x >= m.cancelRect.x && x <= m.cancelRect.x + m.cancelRect.w &&
            y >= m.cancelRect.y && y <= m.cancelRect.y + m.cancelRect.h);
        if (cHov !== inputCloseHover || oHov !== inputOkHover || canHov !== inputCancelHover) {
            inputCloseHover = cHov;
            inputOkHover = oHov;
            inputCancelHover = canHov;
            repaint_modal_rect(m);
        }
        return true;
    }
    if (colorsModalOpen) {
        const m = get_colors_modal_layout(window.Width, window.Height);
        const prevCl = colorsCloseHover, prevMg = colorsMagicHover, prevOk = colorsApplyHover, prevCan = colorsCancelHover;
        const prevSlot = colorsHoverSlotIdx, prevPart = colorsHoverPart;
        colorsCloseHover = (x >= m.closeRect.x && x <= m.closeRect.x + m.closeRect.w && y >= m.closeRect.y && y <= m.closeRect.y + m.closeRect.h);
        colorsMagicHover = (x >= m.magicRect.x && x <= m.magicRect.x + m.magicRect.w && y >= m.magicRect.y && y <= m.magicRect.y + m.magicRect.h);
        colorsApplyHover = (x >= m.okRect.x && x <= m.okRect.x + m.okRect.w && y >= m.okRect.y && y <= m.okRect.y + m.okRect.h);
        colorsCancelHover = (x >= m.cancelRect.x && x <= m.cancelRect.x + m.cancelRect.w && y >= m.cancelRect.y && y <= m.cancelRect.y + m.cancelRect.h);
        colorsHoverSlotIdx = -1;
        colorsHoverPart = "";
        for (let i = 0; i < m.slots.length; i++) {
            const slObj = m.slots.at(i);
            if (x >= slObj.x && x <= slObj.x + slObj.w && y >= slObj.y && y <= slObj.y + slObj.h) {
                colorsHoverSlotIdx = i;
                if (slObj.autoRect && x >= slObj.autoRect.x && x <= slObj.autoRect.x + slObj.autoRect.w && y >= slObj.autoRect.y && y <= slObj.autoRect.y + slObj.autoRect.h) {
                    colorsHoverPart = "auto";
                } else if (x >= slObj.hexRect.x && x <= slObj.hexRect.x + slObj.hexRect.w && y >= slObj.hexRect.y && y <= slObj.hexRect.y + slObj.hexRect.h) {
                    colorsHoverPart = "hex";
                } else {
                    colorsHoverPart = "swatch";
                }
                break;
            }
        }
        if (prevCl !== colorsCloseHover || prevMg !== colorsMagicHover || prevOk !== colorsApplyHover || prevCan !== colorsCancelHover ||
            prevSlot !== colorsHoverSlotIdx || prevPart !== colorsHoverPart) {
            repaint_modal_rect(m);
        }
        return true;
    }
    if (restoreModalOpen) {
        const m = get_restore_modal_layout(window.Width, window.Height);
        if (restoreSbDrag) {
            if (mask & 1)
                set_restore_scroll_from_y(y, m);
            else
                restoreSbDrag = false;
            return true;
        }
        const prevSbH = restoreSbHover, prevClH = restoreCloseHover, prevApH = restoreApplyHover;
        restoreSbHover = (m.hasSb && x >= m.sbRect.x - 4 && x <= m.sbRect.x + m.sbRect.w + 4 &&
            y >= m.sbRect.y && y <= m.sbRect.y + m.sbRect.h);
        restoreCloseHover = (x >= m.closeRect.x && x <= m.closeRect.x + m.closeRect.w &&
            y >= m.closeRect.y && y <= m.closeRect.y + m.closeRect.h);
        restoreApplyHover = (x >= m.applyRect.x && x <= m.applyRect.x + m.applyRect.w &&
            y >= m.applyRect.y && y <= m.applyRect.y + m.applyRect.h);
        const prevHov = restoreHoverIdx;
        const prevDelHov = restoreDeleteHoverIdx;
        restoreHoverIdx = -1;
        restoreDeleteHoverIdx = -1;
        if (!restoreSbHover && y >= m.listY && y < m.listY + m.visibleRows * m.rowH && x >= m.x + 10 && x < m.contentRight) {
            const row = Math.floor((y - m.listY) / m.rowH);
            const idx = restoreScroll + row;
            if (idx >= 0 && idx < restoreBackupList.length) {
                restoreHoverIdx = idx;
                if (x >= m.contentRight - 26) {
                    restoreDeleteHoverIdx = idx;
                }
            }
        }
        if (prevSbH !== restoreSbHover || prevClH !== restoreCloseHover || prevApH !== restoreApplyHover) {
            repaint_modal_rect(m);
        } else if (prevHov !== restoreHoverIdx || prevDelHov !== restoreDeleteHoverIdx) {
            repaint_modal_list_rows(m, restoreScroll, m.visibleRows, prevHov, restoreHoverIdx);
        }
        return true;
    }
    if (confirmModalOpen) {
        const m = get_confirm_modal_layout(window.Width, window.Height);
        let newLinkHov = -1;
        if (m.linkRects && m.linkRects.length > 0) {
            for (let k = 0; k < m.linkRects.length; k++) {
                const lr = m.linkRects.at(k);
                if (x >= lr.x && x <= lr.x + lr.w && y >= lr.y && y <= lr.y + lr.h) {
                    newLinkHov = k;
                    break;
                }
            }
        }
        const cHov = (x >= m.closeRect.x && x <= m.closeRect.x + m.closeRect.w &&
            y >= m.closeRect.y && y <= m.closeRect.y + m.closeRect.h);
        const yHov = (x >= m.yesRect.x && x <= m.yesRect.x + m.yesRect.w &&
            y >= m.yesRect.y && y <= m.yesRect.y + m.yesRect.h);
        const nHov = (x >= m.noRect.x && x <= m.noRect.x + m.noRect.w &&
            y >= m.noRect.y && y <= m.noRect.y + m.noRect.h);
        if (newLinkHov !== confirmHoverLinkIdx || cHov !== confirmCloseHover || yHov !== confirmYesHover || nHov !== confirmNoHover) {
            confirmHoverLinkIdx = newLinkHov;
            confirmCloseHover = cHov;
            confirmYesHover = yHov;
            confirmNoHover = nHov;
            if (yHov)
                confirmSelectedBtn = 0;
            else if (nHov)
                confirmSelectedBtn = 1;
            repaint_modal_rect(m);
        }
        return true;
    }
    if (presetModalOpen) {
        const m = get_preset_modal_layout(window.Width, window.Height);
        if (presetSbDrag) {
            if (mask & 1)
                set_preset_scroll_from_y(y, m);
            else
                presetSbDrag = false;
            return true;
        }
        const prevSbH = presetSbHover, prevClH = presetCloseHover, prevSvH = presetSaveHover, prevOwH = presetOverwriteHover, prevMgH = presetMagicHover;
        presetSbHover = (m.hasSb && x >= m.sbRect.x - 4 && x <= m.sbRect.x + m.sbRect.w + 4 &&
            y >= m.sbRect.y && y <= m.sbRect.y + m.sbRect.h);
        presetCloseHover = (x >= m.closeRect.x && x <= m.closeRect.x + m.closeRect.w &&
            y >= m.closeRect.y && y <= m.closeRect.y + m.closeRect.h);
        presetSaveHover = (x >= m.saveRect.x && x <= m.saveRect.x + m.saveRect.w &&
            y >= m.saveRect.y && y <= m.saveRect.y + m.saveRect.h);
        presetOverwriteHover = (x >= m.overwriteRect.x && x <= m.overwriteRect.x + m.overwriteRect.w &&
            y >= m.overwriteRect.y && y <= m.overwriteRect.y + m.overwriteRect.h);
        presetMagicHover = (x >= m.magicRect.x && x <= m.magicRect.x + m.magicRect.w &&
            y >= m.magicRect.y && y <= m.magicRect.y + m.magicRect.h);
        const prevHov = presetHoverIdx;
        const prevDelHov = presetDeleteHoverIdx;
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
        const btnsChanged = (prevSbH !== presetSbHover || prevClH !== presetCloseHover || prevSvH !== presetSaveHover || prevOwH !== presetOverwriteHover || prevMgH !== presetMagicHover);
        if (btnsChanged) {
            repaint_modal_rect(m);
        } else if (prevHov !== presetHoverIdx || prevDelHov !== presetDeleteHoverIdx) {
            repaint_modal_list_rows(m, presetScroll, m.visibleRows, prevHov, presetHoverIdx);
        }
        return true;
    }
    if (chapModalOpen) {
        if (chapKeyboardNav && !chapSbDrag) {
            if (chapAnchorMouseX < 0) {
                chapAnchorMouseX = x;
                chapAnchorMouseY = y;
                return true;
            }
            if (Math.abs(x - chapAnchorMouseX) < 6 && Math.abs(y - chapAnchorMouseY) < 6) {
                return true;
            }
            chapKeyboardNav = false;
        }
        const m = get_chap_modal_layout(window.Width, window.Height);
        if (chapSbDrag) {
            if (mask & 1)
                set_chap_scroll_from_y(y, m);
            else
                chapSbDrag = false;
            return true;
        }
        const prevSbH = chapSbHover, prevClH = chapCloseHover;
        chapSbHover = (m.hasSb && x >= m.sbRect.x - 4 && x <= m.sbRect.x + m.sbRect.w + 4 &&
            y >= m.sbRect.y && y <= m.sbRect.y + m.sbRect.h);
        chapCloseHover = (x >= m.closeRect.x && x <= m.closeRect.x + m.closeRect.w &&
            y >= m.closeRect.y && y <= m.closeRect.y + m.closeRect.h);
        const prevChapHov = chapHoverIdx;
        chapHoverIdx = -1;
        if (!chapSbHover && y >= m.listY && y < m.listY + m.visibleRows * m.rowH && x >= m.x + 10 && x < m.contentRight) {
            const row = Math.floor((y - m.listY) / m.rowH);
            const idx = chapScroll + row;
            if (idx >= 0 && idx < chapList.length) {
                chapHoverIdx = idx;
            }
        }
        if (prevSbH !== chapSbHover || prevClH !== chapCloseHover) {
            repaint_modal_rect(m);
        } else if (prevChapHov !== chapHoverIdx) {
            repaint_modal_list_rows(m, chapScroll, m.visibleRows, prevChapHov, chapHoverIdx);
        }
        return true;
    }
    if (fontModalOpen) {
        const m = get_font_modal_layout(window.Width, window.Height);
        if (fontSbDrag) {
            if (mask & 1) set_font_scroll_from_y(y, m);
            else fontSbDrag = false;
            return true;
        }
        const prevSbH = fontSbHover;
        fontSbHover = (m.hasSb && x >= m.sbRect.x - 3 && x <= m.sbRect.x + m.sbRect.w + 3 &&
            y >= m.sbRect.y && y <= m.sbRect.y + m.sbRect.h);
        if (prevSbH !== fontSbHover) {
            repaint_modal_rect(m);
        }
        const prevFam = fontHoverFamIdx, prevSz = fontHoverSizeIdx, prevUp = fontUpHover, prevDn = fontDownHover;
        const prevClH = fontCloseHover, prevApH = fontApplyHover;
        fontCloseHover = (x >= m.closeRect.x && x <= m.closeRect.x + m.closeRect.w && y >= m.closeRect.y && y <= m.closeRect.y + m.closeRect.h);
        fontApplyHover = (x >= m.applyRect.x && x <= m.applyRect.x + m.applyRect.w && y >= m.applyRect.y && y <= m.applyRect.y + m.applyRect.h);
        fontHoverFamIdx = -1;
        fontHoverSizeIdx = -1;
        fontUpHover = false;
        fontDownHover = false;
        if (!fontSbHover && y >= m.listY && y < m.listY + m.listH) {
            if (x >= m.famX && x <= m.famX + (m.famContentW || m.famW)) {
                const idx = fontListScroll + Math.floor((y - m.listY) / m.rowH);
                if (idx >= 0 && idx < PL_SETTINGS.fontList.length)
                    fontHoverFamIdx = idx;
            } else if (x >= m.sizeX && x <= m.sizeX + m.sizeW) {
                const szRowH = Math.floor(m.totalListH / PL_SETTINGS.fontSizes.length);
                const sIdx = Math.floor((y - m.listY) / szRowH);
                if (sIdx >= 0 && sIdx < PL_SETTINGS.fontSizes.length)
                    fontHoverSizeIdx = sIdx;
            }
        }

        if (prevSz !== fontHoverSizeIdx || prevUp !== fontUpHover || prevDn !== fontDownHover ||
            prevClH !== fontCloseHover || prevApH !== fontApplyHover) {
            repaint_modal_rect(m);
        } else if (prevFam !== fontHoverFamIdx) {
            repaint_modal_list_rows(m, fontListScroll, m.listRows, prevFam, fontHoverFamIdx);
        }
        return true;
    }
    if (effectModalOpen) {
        const m = get_effect_modal_layout(window.Width, window.Height);
        if (effectSbDrag) {
            if (mask & 1) set_effect_scroll_from_y(y, m);
            else effectSbDrag = false;
            return true;
        }
        const prevSbH = effectSbHover;
        effectSbHover = (m.hasSb && x >= m.sbRect.x - 3 && x <= m.sbRect.x + m.sbRect.w + 3 &&
            y >= m.sbRect.y && y <= m.sbRect.y + m.sbRect.h);
        if (prevSbH !== effectSbHover) {
            repaint_modal_rect(m);
        }
        const prevEff = effectHoverIdx, prevEffUp = effectUpHover, prevEffDn = effectDownHover;
        const prevClH = effectCloseHover, prevApH = effectApplyHover;
        effectCloseHover = (x >= m.closeRect.x && x <= m.closeRect.x + m.closeRect.w && y >= m.closeRect.y && y <= m.closeRect.y + m.closeRect.h);
        effectApplyHover = (x >= m.applyRect.x && x <= m.applyRect.x + m.applyRect.w && y >= m.applyRect.y && y <= m.applyRect.y + m.applyRect.h);
        effectHoverIdx = -1;
        effectUpHover = false;
        effectDownHover = false;
        if (!effectSbHover && y >= m.listY && y < m.listY + m.listH && x >= m.listX && x <= m.listX + (m.listContentW || m.listW)) {
            const idx = effectListScroll + Math.floor((y - m.listY) / m.rowH);
            if (idx >= 0 && idx < effectItemsList.length)
                effectHoverIdx = idx;
        }

        if (prevEffUp !== effectUpHover || prevEffDn !== effectDownHover ||
            prevClH !== effectCloseHover || prevApH !== effectApplyHover) {
            repaint_modal_rect(m);
        } else if (prevEff !== effectHoverIdx) {
            repaint_modal_list_rows(m, effectListScroll, m.listRows, prevEff, effectHoverIdx);
        }
        return true;
    }
    if (eqPresetModalOpen) {
        const m = get_eq_preset_modal_layout(window.Width, window.Height);
        if (eqPresetSbDrag) {
            if (mask & 1)
                set_eq_preset_scroll_from_y(y, m);
            else
                eqPresetSbDrag = false;
            return true;
        }
        const prevSbH = eqPresetSbHover, prevClH = eqPresetCloseHover, prevSvH = eqPresetSaveHover, prevOwH = eqPresetOverwriteHover, prevRsH = eqPresetResetHover;
        eqPresetSbHover = (m.hasSb && x >= m.sbRect.x - 4 && x <= m.sbRect.x + m.sbRect.w + 4 &&
            y >= m.sbRect.y && y <= m.sbRect.y + m.sbRect.h);
        eqPresetCloseHover = (x >= m.closeRect.x && x <= m.closeRect.x + m.closeRect.w &&
            y >= m.closeRect.y && y <= m.closeRect.y + m.closeRect.h);
        eqPresetSaveHover = (x >= m.saveRect.x && x <= m.saveRect.x + m.saveRect.w &&
            y >= m.saveRect.y && y <= m.saveRect.y + m.saveRect.h);
        eqPresetOverwriteHover = (x >= m.overwriteRect.x && x <= m.overwriteRect.x + m.overwriteRect.w &&
            y >= m.overwriteRect.y && y <= m.overwriteRect.y + m.overwriteRect.h);
        eqPresetResetHover = (x >= m.resetRect.x && x <= m.resetRect.x + m.resetRect.w &&
            y >= m.resetRect.y && y <= m.resetRect.y + m.resetRect.h);
        const prevHov = eqPresetHoverIdx;
        const prevDelHov = eqPresetDeleteHoverIdx;
        eqPresetHoverIdx = -1;
        eqPresetDeleteHoverIdx = -1;
        if (!eqPresetSbHover && y >= m.listY && y < m.listY + m.visibleRows * m.rowH && x >= m.x + 10 && x < m.contentRight) {
            const row = Math.floor((y - m.listY) / m.rowH);
            const idx = eqPresetScroll + row;
            if (idx >= 0 && idx < eqPresetList.length) {
                eqPresetHoverIdx = idx;
                if (x >= m.contentRight - 26) {
                    eqPresetDeleteHoverIdx = idx;
                }
            }
        }
        const btnsChanged = (prevSbH !== eqPresetSbHover || prevClH !== eqPresetCloseHover || prevSvH !== eqPresetSaveHover || prevOwH !== eqPresetOverwriteHover || prevRsH !== eqPresetResetHover);
        if (btnsChanged) {
            repaint_modal_rect(m);
        } else if (prevHov !== eqPresetHoverIdx || prevDelHov !== eqPresetDeleteHoverIdx) {
            repaint_modal_list_rows(m, eqPresetScroll, m.visibleRows, prevHov, eqPresetHoverIdx);
        }
        return true;
    }
    return false;
}

let modalWheelRepaintTimer = null;
function schedule_modal_wheel_repaint(m) {
    if (modalWheelRepaintTimer)
        return;
    modalWheelRepaintTimer = window.SetTimeout(function () {
        modalWheelRepaintTimer = null;
        repaint_modal_rect(m);
    }, 16);
}

function handle_modal_wheel(delta) {
    if (inputModalOpen || confirmModalOpen) {
        return true;
    }
    if (restoreModalOpen) {
        const m = get_restore_modal_layout(window.Width, window.Height);
        if (m.hasSb) {
            restoreScroll = Math.max(0, Math.min(m.maxScroll, restoreScroll - (delta > 0 ? 1 : -1)));
            schedule_modal_wheel_repaint(m);
        }
        return true;
    }
    if (presetModalOpen) {
        const m = get_preset_modal_layout(window.Width, window.Height);
        if (m.hasSb) {
            presetScroll = Math.max(0, Math.min(m.maxScroll, presetScroll - (delta > 0 ? 1 : -1)));
            schedule_modal_wheel_repaint(m);
        }
        return true;
    }

    if (chapModalOpen) {
        const m = get_chap_modal_layout(window.Width, window.Height);
        if (m.hasSb) {
            chapScroll = Math.max(0, Math.min(m.maxScroll, chapScroll - (delta > 0 ? 1 : -1)));
            schedule_modal_wheel_repaint(m);
        }
        return true;
    }
    if (fontModalOpen) {
        const m = get_font_modal_layout(window.Width, window.Height);
        if (m.maxFamScroll > 0) {
            fontListScroll = Math.max(0, Math.min(m.maxFamScroll, fontListScroll - (delta > 0 ? 1 : -1)));
            schedule_modal_wheel_repaint(m);
        }
        return true;
    }
    if (effectModalOpen) {
        const m = get_effect_modal_layout(window.Width, window.Height);
        if (m.maxScroll > 0) {
            effectListScroll = Math.max(0, Math.min(m.maxScroll, effectListScroll - (delta > 0 ? 1 : -1)));
            schedule_modal_wheel_repaint(m);
        }
        return true;
    }
    if (eqPresetModalOpen) {
        const m = get_eq_preset_modal_layout(window.Width, window.Height);
        if (m.hasSb) {
            eqPresetScroll = Math.max(0, Math.min(m.maxScroll, eqPresetScroll - (delta > 0 ? 1 : -1)));
            schedule_modal_wheel_repaint(m);
        }
        return true;
    }
    if (trackInfoModalOpen) {
        const m = get_track_info_modal_layout(window.Width, window.Height);
        const overBio = m.isDualCol &&
            trackInfoMouseX >= m.bioBodyRect.x && trackInfoMouseX <= m.bioBodyRect.x + m.bioBodyRect.w &&
            trackInfoMouseY >= m.bioBodyRect.y && trackInfoMouseY <= m.bioBodyRect.y + m.bioBodyRect.h;
        if (overBio) {
            if (m.hasBioSb) {
                trackInfoBioScroll = Math.max(0, Math.min(trackInfoBioMaxScroll, trackInfoBioScroll - delta * m.lineH * 3));
                schedule_modal_wheel_repaint(m);
            }
        } else if (m.hasSb) {
            trackInfoAutoScroll = false;
            trackInfoScroll = Math.max(0, Math.min(trackInfoMaxScroll, trackInfoScroll - delta * m.lineH * 3));
            trackInfoTargetScroll = trackInfoScroll;
            schedule_modal_wheel_repaint(m);
        }
        return true;
    }
    return false;
}

function handle_modal_key_down(vk) {
    if (inputModalOpen) {
        if (vk === VK_ESCAPE) {
            close_input_dialog(false);
            return true;
        }
        if (vk === VK_RETURN) {
            close_input_dialog(true);
            return true;
        }
        const isCtrl = utils.IsKeyPressed(VK_CONTROL);
        const isShift = utils.IsKeyPressed(VK_SHIFT);
        if (isCtrl && vk === VK_A) {
            inputSelStart = 0;
            inputSelEnd = inputDialogText.length;
            inputDialogCursor = inputDialogText.length;
            window.Repaint();
            return true;
        }
        if (isCtrl && vk === 0x43) {
            try {
                if (typeof utils.SetClipboardText === "function" && inputDialogText !== "") {
                    const r = get_input_sel_range();
                    const copyTxt = has_input_selection() ? inputDialogText.slice(r.a, r.b) : inputDialogText;
                    if (copyTxt !== "") {
                        utils.SetClipboardText(copyTxt);
                    }
                }
            } catch (e) { }
            return true;
        }
        if (isCtrl && vk === 0x58) {
            try {
                if (typeof utils.SetClipboardText === "function" && inputDialogText !== "") {
                    const r = get_input_sel_range();
                    const cutTxt = has_input_selection() ? inputDialogText.slice(r.a, r.b) : inputDialogText;
                    if (cutTxt !== "") {
                        utils.SetClipboardText(cutTxt);
                    }
                }
            } catch (e) { }
            if (has_input_selection()) {
                replace_input_selection("");
            } else {
                inputDialogText = "";
                inputDialogCursor = 0;
                inputSelStart = 0;
                inputSelEnd = 0;
            }
            inputCaretVisible = true;
            window.Repaint();
            return true;
        }
        if (isCtrl && vk === 0x56) {
            try {
                const clip = (typeof utils.GetClipboardText === "function") ? String(utils.GetClipboardText() || "").split("\r").join("").split("\n").join(" ") : "";
                if (clip !== "") {
                    replace_input_selection(clip);
                    inputCaretVisible = true;
                    window.Repaint();
                }
            } catch (e) { }
            return true;
        }
        if (vk === 0x08) {
            if (has_input_selection()) {
                replace_input_selection("");
            } else if (inputDialogCursor > 0) {
                inputDialogText = inputDialogText.slice(0, inputDialogCursor - 1) + inputDialogText.slice(inputDialogCursor);
                inputDialogCursor--;
                inputSelStart = inputDialogCursor;
                inputSelEnd = inputDialogCursor;
            }
            inputCaretVisible = true;
            window.Repaint();
            return true;
        }
        if (vk === VK_DELETE) {
            if (has_input_selection()) {
                replace_input_selection("");
            } else if (inputDialogCursor < inputDialogText.length) {
                inputDialogText = inputDialogText.slice(0, inputDialogCursor) + inputDialogText.slice(inputDialogCursor + 1);
            }
            inputCaretVisible = true;
            window.Repaint();
            return true;
        }
        if (vk === 0x25) {
            if (isCtrl && isShift) {
                const nextPos = find_prev_word_pos(inputDialogCursor);
                inputDialogCursor = nextPos;
                inputSelEnd = nextPos;
            } else if (isCtrl) {
                const base = has_input_selection() ? get_input_sel_range().a : inputDialogCursor;
                const nextPos = find_prev_word_pos(base);
                inputDialogCursor = nextPos;
                inputSelStart = nextPos;
                inputSelEnd = nextPos;
            } else if (isShift) {
                if (inputDialogCursor > 0) {
                    inputDialogCursor--;
                    inputSelEnd = inputDialogCursor;
                }
            } else if (has_input_selection()) {
                const r = get_input_sel_range();
                inputDialogCursor = r.a;
                inputSelStart = r.a;
                inputSelEnd = r.a;
            } else if (inputDialogCursor > 0) {
                inputDialogCursor--;
                inputSelStart = inputDialogCursor;
                inputSelEnd = inputDialogCursor;
            }
            inputCaretVisible = true;
            window.Repaint();
            return true;
        }
        if (vk === 0x27) {
            if (isCtrl && isShift) {
                const nextPos = find_next_word_pos(inputDialogCursor);
                inputDialogCursor = nextPos;
                inputSelEnd = nextPos;
            } else if (isCtrl) {
                const base = has_input_selection() ? get_input_sel_range().b : inputDialogCursor;
                const nextPos = find_next_word_pos(base);
                inputDialogCursor = nextPos;
                inputSelStart = nextPos;
                inputSelEnd = nextPos;
            } else if (isShift) {
                if (inputDialogCursor < inputDialogText.length) {
                    inputDialogCursor++;
                    inputSelEnd = inputDialogCursor;
                }
            } else if (has_input_selection()) {
                const r = get_input_sel_range();
                inputDialogCursor = r.b;
                inputSelStart = r.b;
                inputSelEnd = r.b;
            } else if (inputDialogCursor < inputDialogText.length) {
                inputDialogCursor++;
                inputSelStart = inputDialogCursor;
                inputSelEnd = inputDialogCursor;
            }
            inputCaretVisible = true;
            window.Repaint();
            return true;
        }
        if (vk === 0x24) {
            inputDialogCursor = 0;
            if (isShift) {
                inputSelEnd = 0;
            } else {
                inputSelStart = 0;
                inputSelEnd = 0;
            }
            inputCaretVisible = true;
            window.Repaint();
            return true;
        }
        if (vk === 0x23) {
            inputDialogCursor = inputDialogText.length;
            if (isShift) {
                inputSelEnd = inputDialogText.length;
            } else {
                inputSelStart = inputDialogText.length;
                inputSelEnd = inputDialogText.length;
            }
            inputCaretVisible = true;
            window.Repaint();
            return true;
        }
        return true;
    }
    if (colorsModalOpen) {
        if (colorsEditSlotIdx >= 0) {
            const isCtrl = utils.IsKeyPressed(VK_CONTROL);
            if (vk === VK_ESCAPE) {
                commit_colors_inline_edit(false);
                window.Repaint();
                return true;
            }
            if (vk === VK_RETURN) {
                commit_colors_inline_edit(true);
                window.Repaint();
                return true;
            }
            if (isCtrl && vk === VK_A) {
                colorsEditSelectedAll = true;
                colorsEditCursor = colorsEditText.length;
                window.Repaint();
                return true;
            }
            if (isCtrl && vk === 0x43) {
                try {
                    if (typeof utils.SetClipboardText === "function" && colorsEditText !== "") {
                        utils.SetClipboardText(colorsEditText);
                    }
                } catch (e) { }
                return true;
            }
            if (isCtrl && vk === 0x56) {
                try {
                    const clip = (typeof utils.GetClipboardText === "function") ? String(utils.GetClipboardText() || "").trim() : "";
                    if (clip) {
                        const cleanHex = clip.replace(/[^#0-9a-fA-F]/g, "").slice(0, 9).toUpperCase();
                        if (cleanHex) {
                            colorsEditText = cleanHex;
                            colorsEditCursor = colorsEditText.length;
                            colorsEditSelectedAll = false;
                            const def = COLOR_SLOT_DEFS.at(colorsEditSlotIdx);
                            if (def && colorsDraft) {
                                colorsDraft[def.key] = parse_argb_hex_str(colorsEditText, colorsDraft[def.key], def.nullable);
                                broadcast_colors_preview_state(colorsDraft);
                            }
                            window.Repaint();
                        }
                    }
                } catch (e) { }
                return true;
            }
            if (vk === 0x08) {
                if (colorsEditSelectedAll) {
                    colorsEditText = "";
                    colorsEditCursor = 0;
                    colorsEditSelectedAll = false;
                } else if (colorsEditCursor > 0) {
                    colorsEditText = colorsEditText.slice(0, colorsEditCursor - 1) + colorsEditText.slice(colorsEditCursor);
                    colorsEditCursor--;
                }
                colorsEditCaretVisible = true;
                window.Repaint();
                return true;
            }
            if (vk === VK_DELETE) {
                if (colorsEditSelectedAll) {
                    colorsEditText = "";
                    colorsEditCursor = 0;
                    colorsEditSelectedAll = false;
                } else if (colorsEditCursor < colorsEditText.length) {
                    colorsEditText = colorsEditText.slice(0, colorsEditCursor) + colorsEditText.slice(colorsEditCursor + 1);
                }
                colorsEditCaretVisible = true;
                window.Repaint();
                return true;
            }
            if (vk === 0x25) {
                if (colorsEditSelectedAll) {
                    colorsEditSelectedAll = false;
                    colorsEditCursor = 0;
                } else if (colorsEditCursor > 0) {
                    colorsEditCursor--;
                }
                colorsEditCaretVisible = true;
                window.Repaint();
                return true;
            }
            if (vk === 0x27) {
                if (colorsEditSelectedAll) {
                    colorsEditSelectedAll = false;
                    colorsEditCursor = colorsEditText.length;
                } else if (colorsEditCursor < colorsEditText.length) {
                    colorsEditCursor++;
                }
                colorsEditCaretVisible = true;
                window.Repaint();
                return true;
            }
            return true;
        }
        if (vk === VK_ESCAPE) {
            close_colors_modal(false);
            return true;
        }
        if (vk === VK_RETURN) {
            close_colors_modal(true);
            return true;
        }
        return true;
    }

    if (restoreModalOpen) {
        if (vk === VK_SPACE)
            return true;
        if (vk === VK_ESCAPE) {
            close_secondary_modals();
            return true;
        }
        if ((vk === VK_UP || vk === VK_DOWN) && restoreBackupList.length > 0) {
            const delta = (vk === VK_UP) ? -1 : 1;
            const baseIdx = restoreSelectedIdx >= 0 ? restoreSelectedIdx : 0;
            const nextIdx = Math.max(0, Math.min(restoreBackupList.length - 1, baseIdx + delta));
            restoreSelectedIdx = nextIdx;
            const m = get_restore_modal_layout(window.Width, window.Height);
            if (nextIdx < restoreScroll)
                restoreScroll = nextIdx;
            else if (nextIdx >= restoreScroll + m.visibleRows)
                restoreScroll = nextIdx - m.visibleRows + 1;
            window.Repaint();
            return true;
        }
        if (vk === VK_RETURN && restoreSelectedIdx >= 0 && restoreSelectedIdx < restoreBackupList.length) {
            confirm_and_run_restore(restoreSelectedIdx);
            return true;
        }
        return true;
    }
    if (confirmModalOpen) {
        if (vk === VK_SPACE)
            return true;
        if (vk === VK_ESCAPE) {
            close_confirm_dialog(false);
            return true;
        }
        if (vk === 0x25 || vk === 0x27 || vk === VK_UP || vk === VK_DOWN) {
            confirmSelectedBtn = (confirmSelectedBtn === 0) ? 1 : 0;
            confirmYesHover = false;
            confirmNoHover = false;
            window.Repaint();
            return true;
        }
        if (vk === VK_RETURN) {
            close_confirm_dialog(confirmSelectedBtn === 0);
            return true;
        }
        return true;
    }
    if (presetModalOpen) {
        if (vk === VK_SPACE)
            return true;
        if (vk === VK_ESCAPE) {
            close_secondary_modals();
            return true;
        }
        if ((vk === VK_UP || vk === VK_DOWN) && uiPresets.length > 0) {
            const delta = (vk === VK_UP) ? -1 : 1;
            let baseIdx = presetSelectedIdx >= 0 ? presetSelectedIdx : presetHoverIdx;
            if (baseIdx < 0) {
                for (let k = 0; k < uiPresets.length; k++) {
                    const pItem = uiPresets.at(k);
                    if (is_same_theme(uiTheme, pItem.theme || DEFAULT_THEME)) {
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
            close_secondary_modals();
            return true;
        }

        return true;
    }
    if (chapModalOpen) {
        if (vk === VK_SPACE)
            return true;
        if (vk === VK_ESCAPE) {
            close_secondary_modals();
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
            close_secondary_modals();
            return true;
        }
        if ((vk === VK_UP || vk === VK_DOWN) && PL_SETTINGS.fontList.length > 0) {
            const delta = (vk === VK_UP) ? -1 : 1;
            const curIdx = PL_SETTINGS.fontList.indexOf(fontSelectedFamily);
            const nextIdx = Math.max(0, Math.min(PL_SETTINGS.fontList.length - 1, (curIdx < 0 ? 0 : curIdx + delta)));
            fontSelectedFamily = PL_SETTINGS.fontList.at(nextIdx);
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
                if (effectItemsList.at(k).id.toLowerCase() === effectSelectedId.toLowerCase()) {
                    curIdx = k;
                    break;
                }
            }
            const nextIdx = Math.max(0, Math.min(effectItemsList.length - 1, curIdx + delta));
            effectSelectedId = effectItemsList.at(nextIdx).id;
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
    if (trackInfoModalOpen) {
        if (vk === 0x43 && utils.IsKeyPressed(VK_CONTROL)) {
            copy_track_info_selection();
            return true;
        }
        if (vk === VK_ESCAPE) {
            if (trackInfoSelPane !== "") {
                trackInfoSelPane = "";
                trackInfoSelAnchor = -1;
                trackInfoSelFocus = -1;
                window.Repaint();
                return true;
            }
            close_track_info_modal(false);
            return true;
        }
        if (vk === VK_UP || vk === VK_DOWN) {
            const m = get_track_info_modal_layout(window.Width, window.Height);
            if (m.hasSb) {
                const dir = (vk === VK_UP) ? -1 : 1;
                trackInfoScroll = Math.max(0, Math.min(trackInfoMaxScroll, trackInfoScroll + dir * m.lineH * 2));
                window.Repaint();
            }
            return true;
        }
        return true;
    }
    if (eqPresetModalOpen) {
        if (vk === VK_SPACE)
            return true;
        if (vk === VK_ESCAPE) {
            close_secondary_modals();
            return true;
        }
        if ((vk === VK_UP || vk === VK_DOWN) && eqPresetList.length > 0) {
            const delta = (vk === VK_UP) ? -1 : 1;
            let baseIdx = eqPresetSelectedIdx >= 0 ? eqPresetSelectedIdx : eqPresetHoverIdx;
            const nextIdx = Math.max(0, Math.min(eqPresetList.length - 1, (baseIdx < 0 ? 0 : baseIdx + delta)));
            eqPresetHoverIdx = nextIdx;
            const m = get_eq_preset_modal_layout(window.Width, window.Height);
            if (nextIdx < eqPresetScroll)
                eqPresetScroll = nextIdx;
            else if (nextIdx >= eqPresetScroll + m.visibleRows)
                eqPresetScroll = nextIdx - m.visibleRows + 1;
            apply_eq_preset_by_index(nextIdx);
            return true;
        }
        if (vk === VK_RETURN) {
            if (eqPresetSelectedIdx >= 0 && eqPresetSelectedIdx < eqPresetList.length) {
                apply_eq_preset_by_index(eqPresetSelectedIdx);
            }
            return true;
        }
        return true;
    }
    return false;
}
function handle_modal_notify(name, info) {
    if (colorsModalOpen && (
        name === "open_input_dialog" ||
        name === "open_confirm_dialog" ||
        name === "start_update_check" ||
        name === "start_backup_create" ||
        name === "open_backup_restore" ||
        name === "open_theme_presets" ||
        name === "open_font_settings" ||
        name === "open_effect_settings" ||
        name === "open_podcast_chapters" ||
        name === "open_track_info_modal" ||
        name === "open_eq_presets"
    )) {
        return true;
    }
    if (name === "open_input_dialog") {
        try {
            const opts = JSON.parse(info);
            open_input_dialog(opts, null);
        } catch (e) { }
        return true;
    }
    if (name === "start_update_check") {
        start_radobar_update_check();
        return true;
    }
    if (name === "start_backup_create") {
        start_radobar_backup_create();
        return true;
    }
    if (name === "open_backup_restore") {
        open_backup_restore_modal();
        return true;
    }
    if (name === "open_colors_modal") {
        open_colors_modal();
        return true;
    }
    if (name === "open_confirm_dialog") {
        try {
            const opts = JSON.parse(info);
            open_confirm_dialog(opts, null);
        } catch (e) { }
        return true;
    }
    if (name === "open_theme_presets") {
        inputModalOpen = false;
        stop_input_caret_timer();
        confirmModalOpen = false;
        restoreModalOpen = false;
        chapModalOpen = false;
        fontModalOpen = false;
        effectModalOpen = false;
        eqPresetModalOpen = false;
        close_track_info_modal(true);
        clear_preview_effect_cache();
        uiPresets = load_presets();
        presetScroll = 0;
        presetSelectedIdx = -1;
        presetHoverIdx = -1;
        presetDeleteHoverIdx = -1;
        for (let k = 0; k < uiPresets.length; k++) {
            const pItem = uiPresets.at(k);
            if (is_same_theme(uiTheme, pItem.theme || DEFAULT_THEME)) {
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
        return true;
    }
    if (name === "open_font_settings") {
        inputModalOpen = false;
        stop_input_caret_timer();
        confirmModalOpen = false;
        restoreModalOpen = false;
        presetModalOpen = false;
        chapModalOpen = false;
        effectModalOpen = false;
        eqPresetModalOpen = false;
        close_track_info_modal(true);
        clear_preview_effect_cache();
        fontSelectedFamily = uiTheme.fontFamily || PL_SETTINGS.fontFamily;
        fontSelectedSize = uiTheme.fontSize || PL_SETTINGS.fontSize;
        const curIdx = PL_SETTINGS.fontList.indexOf(fontSelectedFamily);
        fontListScroll = curIdx >= 0 ? Math.max(0, curIdx - 2) : 0;
        fontHoverFamIdx = -1;
        fontHoverSizeIdx = -1;
        fontModalOpen = true;
        window.Repaint();
        return true;
    }
    if (name === "open_effect_settings") {
        inputModalOpen = false;
        stop_input_caret_timer();
        confirmModalOpen = false;
        restoreModalOpen = false;
        presetModalOpen = false;
        chapModalOpen = false;
        fontModalOpen = false;
        eqPresetModalOpen = false;
        close_track_info_modal(true);
        effectLastRenderMs = -1;
        effectItemsList = scan_available_effects();
        effectSelectedId = uiTheme.effect || "none";
        effectPreviewSeed = uiTheme.effectSeed || 90210;
        let curIdx = 0;
        for (let k = 0; k < effectItemsList.length; k++) {
            if (effectItemsList.at(k).id.toLowerCase() === effectSelectedId.toLowerCase()) {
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
        return true;
    }
    if (name === "open_podcast_chapters") {
        try {
            const payload = JSON.parse(info);
            if (payload && Array.isArray(payload.chapters) && payload.chapters.length > 0) {
                inputModalOpen = false;
                stop_input_caret_timer();
                confirmModalOpen = false;
                restoreModalOpen = false;
                presetModalOpen = false;
                fontModalOpen = false;
                effectModalOpen = false;
                eqPresetModalOpen = false;
                close_track_info_modal(true);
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
        return true;
    }
    if (name === "update_podcast_chapters") {
        try {
            const payload = JSON.parse(info);
            if (payload && Array.isArray(payload.chapters)) {
                if (chapModalOpen && chapTargetPath && payload.path &&
                    normalize_fs_path(chapTargetPath).toLowerCase() !== normalize_fs_path(payload.path).toLowerCase()) {
                    return true;
                }
                chapList = payload.chapters;
                chapEpisodeTitle = String(payload.title || "");
                if (chapList.length === 0) {
                    chapModalOpen = false;
                }
                window.Repaint();
            }
        } catch (e) { }
        return true;
    }
    if (name === "open_track_info_modal") {
        try {
            const payload = JSON.parse(info);
            open_track_info_modal(payload);
        } catch (e) { }
        return true;
    }
    if (name === "internet_allow_changed" && info === "1") {
        if (trackInfoModalOpen && (trackInfoBioOffline || trackInfoLyricsOffline)) {
            if (trackInfoData.artist) {
                start_wikipedia_bio_fetch(trackInfoData.artist);
            }
            if (!(trackInfoData.isRadio && !trackInfoData.title)) {
                start_online_lyrics_fetch(trackInfoData.artist, trackInfoData.title, "");
            }
            window.Repaint();
        }
        return true;
    }
    if (name === "update_track_info_modal") {
        if (trackInfoModalOpen) {
            try {
                const payload = JSON.parse(info);
                open_track_info_modal(payload);
            } catch (e) { }
        }
        return true;
    }
    if (name === "open_eq_presets") {

        try {
            const payload = JSON.parse(info);
            inputModalOpen = false;
            stop_input_caret_timer();
            confirmModalOpen = false;
            restoreModalOpen = false;
            presetModalOpen = false;
            chapModalOpen = false;
            fontModalOpen = false;
            effectModalOpen = false;
            close_track_info_modal(true);
            clear_preview_effect_cache();
            eqPresetList = Array.isArray(payload.presets) ? payload.presets : new Array();
            eqPresetEnabled = Boolean(payload.enabled);
            eqPresetActiveName = String(payload.activeName || "");
            eqPresetCurrentBands = Array.isArray(payload.bands) ? payload.bands : new Array(18).fill(0);
            eqPresetScroll = 0;
            eqPresetSelectedIdx = -1;
            eqPresetHoverIdx = -1;
            eqPresetDeleteHoverIdx = -1;
            for (let k = 0; k < eqPresetList.length; k++) {
                const item = eqPresetList.at(k);
                if ((eqPresetActiveName && item.name === eqPresetActiveName) ||
                    (!eqPresetActiveName && is_same_eq_bands_modal(eqPresetCurrentBands, item.vals))) {
                    eqPresetSelectedIdx = k;
                    eqPresetScroll = Math.max(0, k - 2);
                    break;
                }
            }
            eqPresetModalOpen = true;
            window.Repaint();
        } catch (e) { }
        return true;
    }
    if (name === "modal_char") {
        if (is_any_modal_open()) {
            handle_modal_char(Number(info));
        } else if (plSearchOpen) {
            handle_pl_search_char(Number(info));
        }
        return true;
    }
    if (name === "modal_key_down") {
        if (is_any_modal_open()) {
            handle_modal_key_down(Number(info));
        } else if (plSearchOpen) {
            handle_pl_search_keydown(Number(info));
        }
        return true;
    }
    return false;
}
/* ============================================================================
   7. ВСПЛЫВАЮЩИЙ ПОИСК / ФИЛЬТР ПО АКТИВНОМУ ПЛЕЙЛИСТУ (CTRL + F)
   ============================================================================ */
let plSearchOpen = false;
let plSearchQuery = "";
let plSearchCursor = 0;
let plSearchSelIdx = 0;
let plSearchCloseHover = false;
let plSearchCaretTimer = null;
let plSearchCaretVisible = true;

function stop_pl_search_caret() {
    if (plSearchCaretTimer) {
        window.ClearInterval(plSearchCaretTimer);
        plSearchCaretTimer = null;
    }
}

function start_pl_search_caret() {
    stop_pl_search_caret();
    plSearchCaretVisible = true;
    plSearchCaretTimer = window.SetInterval(function () {
        if (!plSearchOpen) {
            stop_pl_search_caret();
            return;
        }
        plSearchCaretVisible = !plSearchCaretVisible;
        const r = get_pl_search_rect(window.Width);
        if (typeof window.RepaintRect === "function") {
            window.RepaintRect(r.x - 4, r.y - 2, r.w + 8, r.h + 8);
        } else {
            window.Repaint();
        }
    }, 520);
}

function open_playlist_search() {
    if (is_any_modal_open()) {
        inputModalOpen = false;
        stop_input_caret_timer();
        confirmModalOpen = false;
        presetModalOpen = false;
        chapModalOpen = false;
        fontModalOpen = false;
        eqPresetModalOpen = false;
        effectModalOpen = false;
        close_track_info_modal(true);
        if (typeof update_effect_preview_timer === "function") {
            update_effect_preview_timer();
        }
        window.NotifyOthers("modal_closed", "");
    }
    if (!plSearchOpen) {
        plSearchOpen = true;
        plSearchQuery = "";
        plSearchCursor = 0;
        plSearchSelIdx = 0;
        plSearchCloseHover = false;
        if (typeof apply_playlist_search_filter === "function") {
            apply_playlist_search_filter(true);
        }
    }
    window.NotifyOthers("modal_opened", "");
    start_pl_search_caret();
    window.Repaint();
}

function close_playlist_search(restoreFocusToPlaying) {
    if (!plSearchOpen)
        return;
    plSearchOpen = false;
    plSearchQuery = "";
    plSearchCursor = 0;
    plSearchSelIdx = 0;
    plSearchCloseHover = false;
    stop_pl_search_caret();
    window.NotifyOthers("modal_closed", "");
    if (typeof apply_playlist_search_filter === "function") {
        apply_playlist_search_filter(false, restoreFocusToPlaying);
    }
    window.Repaint();
}

function get_pl_search_rect(w) {
    const sw = Math.min(430, Math.max(240, w - 36));
    const sh = 32;
    const sx = Math.floor((w - sw) / 2);
    const sy = 8;
    return {
        x: sx,
        y: sy,
        w: sw,
        h: sh,
        topOffset: sh + sy + 6,
        closeRect: {
            x: sx + sw - 28,
            y: sy + 4,
            w: 22,
            h: 24
        }
    };
}

let plSearchLensBmp = null;
let plSearchLensCol = 0;

function get_smooth_search_lens(col) {
    const c = col >>> 0;
    if (plSearchLensBmp && plSearchLensCol === c) {
        return plSearchLensBmp;
    }
    if (plSearchLensBmp && typeof plSearchLensBmp.Dispose === "function") {
        try {
            plSearchLensBmp.Dispose();
        } catch (e) { }
    }
    const size = 16;
    const scale = 4;
    const big = size * scale;
    const bmp = gdi.CreateImage(big, big);
    const g = bmp.GetGraphics();
    g.SetSmoothingMode(4);
    g.DrawEllipse(10, 10, 30, 30, 6.5, c);
    g.DrawLine(36, 36, 54, 54, 7.2, c);
    bmp.ReleaseGraphics(g);
    plSearchLensBmp = bmp;
    plSearchLensCol = c;
    return plSearchLensBmp;
}

function draw_pl_search_bar(gr, w) {
    if (!plSearchOpen || w <= 0)
        return;
    const r = get_pl_search_rect(w);
    const bgAlpha = Math.max(235, Math.min(255, PL_SETTINGS.presetBgAlpha));
    const barBg = ((bgAlpha << 24) | (uiTheme.bg & 0x00FFFFFF)) >>> 0;
    const txtRgb = uiTheme.text & 0x00FFFFFF;
    const subtleFill = ((28 << 24) | txtRgb) >>> 0;
    const mutedCol = ((135 << 24) | txtRgb) >>> 0;

    draw_smooth_pill(gr, r.x - 3, r.y - 1, r.w + 6, r.h + 6, 7, 0x55000000);
    draw_smooth_pill(gr, r.x, r.y, r.w, r.h, 6, barBg, uiTheme.accent, 1.5);

    const lensBmp = get_smooth_search_lens(uiTheme.accent);
    if (lensBmp) {
        gr.SetInterpolationMode(7);
        const lSize = 15;
        const lx = r.x + 8;
        const ly = r.y + Math.floor((r.h - lSize) / 2);
        gr.DrawImage(lensBmp, lx, ly, lSize, lSize, 0, 0, lensBmp.Width, lensBmp.Height);
    }


    if (plSearchCloseHover) {
        draw_smooth_pill(gr, r.closeRect.x, r.closeRect.y, r.closeRect.w, r.closeRect.h, 4, subtleFill);
    }
    draw_modal_cross(gr, r.closeRect.x + r.closeRect.w / 2, r.closeRect.y + r.closeRect.h / 2, 4.0, 1.4, uiTheme.text);

    const f = get_input_font();
    const totalCnt = (typeof allRows !== "undefined" && allRows) ? allRows.length : rows.length;
    const countTxt = plSearchQuery !== "" ? (rows.length + " / " + totalCnt) : String(totalCnt);
    const countW = Math.ceil(gr.CalcTextWidth(countTxt, fontChapTime)) + 10;
    const countX = r.closeRect.x - countW - 2;
    gr.GdiDrawText(countTxt, fontChapTime, mutedCol, countX, r.y, countW, r.h, DT_RIGHT | DT_VCENTER | DT_SINGLELINE);

    const textX = r.x + 28;
    const textW = Math.max(30, countX - textX - 6);
    if (plSearchQuery === "") {
        gr.GdiDrawText(L("pl_search_placeholder"), f, mutedCol, textX, r.y, textW, r.h, DT_LEFT | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
        if (plSearchCaretVisible) {
            gr.FillSolidRect(textX, r.y + 7, 1.5, r.h - 14, uiTheme.accent);
        }
    } else {
        const fullW = Math.ceil(gr.CalcTextWidth(plSearchQuery, f));
        const cursorPx = Math.ceil(gr.CalcTextWidth(plSearchQuery.slice(0, plSearchCursor), f));
        const shiftX = fullW > textW ? Math.max(0, Math.min(fullW - textW + 6, cursorPx - textW + 10)) : 0;

        const tb = gdi.CreateImage(textW, r.h);
        const tg = tb.GetGraphics();
        tg.GdiDrawText(plSearchQuery, f, uiTheme.text, -shiftX, 0, Math.max(textW, fullW + 12), r.h, DT_LEFT | DT_VCENTER | DT_SINGLELINE);
        if (plSearchCaretVisible) {
            const cx = Math.max(0, Math.min(textW - 2, cursorPx - shiftX));
            tg.FillSolidRect(cx, 7, 1.5, r.h - 14, uiTheme.accent);
        }
        tb.ReleaseGraphics(tg);
        gr.DrawImage(tb, textX, r.y, textW, r.h, 0, 0, textW, r.h);
        tb.Dispose();
    }
}

function handle_pl_search_char(code) {
    if (!plSearchOpen)
        return false;
    if (code < 32)
        return true;
    const ch = String.fromCharCode(code);
    plSearchQuery = plSearchQuery.slice(0, plSearchCursor) + ch + plSearchQuery.slice(plSearchCursor);
    plSearchCursor++;
    plSearchSelIdx = 0;
    plSearchCaretVisible = true;
    if (typeof apply_playlist_search_filter === "function") {
        apply_playlist_search_filter(false);
    }
    window.Repaint();
    return true;
}

function handle_pl_search_keydown(vk) {
    if (vk === VK_F && utils.IsKeyPressed(VK_CONTROL)) {
        open_playlist_search();
        return true;
    }
    if (!plSearchOpen)
        return false;

    if (vk === VK_ESCAPE) {
        close_playlist_search(true);
        return true;
    }
    const isCtrl = utils.IsKeyPressed(VK_CONTROL);
    if (isCtrl && vk === 0x56) {
        try {
            const clip = (typeof utils.GetClipboardText === "function") ? String(utils.GetClipboardText() || "").split("\r").join("").split("\n").join(" ") : "";
            if (clip !== "") {
                plSearchQuery = plSearchQuery.slice(0, plSearchCursor) + clip + plSearchQuery.slice(plSearchCursor);
                plSearchCursor += clip.length;
                plSearchSelIdx = 0;
                plSearchCaretVisible = true;
                if (typeof apply_playlist_search_filter === "function") {
                    apply_playlist_search_filter(false);
                }
                window.Repaint();
            }
        } catch (e) { }
        return true;
    }
    if (vk === 0x08) {
        if (plSearchCursor > 0) {
            plSearchQuery = plSearchQuery.slice(0, plSearchCursor - 1) + plSearchQuery.slice(plSearchCursor);
            plSearchCursor--;
            plSearchSelIdx = 0;
            plSearchCaretVisible = true;
            if (typeof apply_playlist_search_filter === "function") {
                apply_playlist_search_filter(false);
            }
            window.Repaint();
        }
        return true;
    }
    if (vk === VK_DELETE) {
        if (plSearchCursor < plSearchQuery.length) {
            plSearchQuery = plSearchQuery.slice(0, plSearchCursor) + plSearchQuery.slice(plSearchCursor + 1);
            plSearchSelIdx = 0;
            plSearchCaretVisible = true;
            if (typeof apply_playlist_search_filter === "function") {
                apply_playlist_search_filter(false);
            }
            window.Repaint();
        }
        return true;
    }
    if (vk === 0x25) {
        if (plSearchCursor > 0) {
            plSearchCursor--;
            plSearchCaretVisible = true;
            window.Repaint();
        }
        return true;
    }
    if (vk === 0x27) {
        if (plSearchCursor < plSearchQuery.length) {
            plSearchCursor++;
            plSearchCaretVisible = true;
            window.Repaint();
        }
        return true;
    }
    if (vk === 0x24) {
        plSearchCursor = 0;
        plSearchCaretVisible = true;
        window.Repaint();
        return true;
    }
    if (vk === 0x23) {
        plSearchCursor = plSearchQuery.length;
        plSearchCaretVisible = true;
        window.Repaint();
        return true;
    }
    if ((vk === VK_UP || vk === VK_DOWN) && rows.length > 0) {
        const delta = (vk === VK_UP) ? -1 : 1;
        plSearchSelIdx = Math.max(0, Math.min(rows.length - 1, plSearchSelIdx + delta));
        if (typeof scroll_to_row === "function") {
            scroll_to_row(plSearchSelIdx);
        }
        window.Repaint();
        return true;
    }
    if (vk === VK_RETURN && rows.length > 0) {
        const p = playlist();
        const picked = rows.at(Math.max(0, Math.min(rows.length - 1, plSearchSelIdx)));
        const realIdx = picked ? picked.realIdx : -1;
        close_playlist_search(false);
        if (p >= 0 && realIdx >= 0) {
            plman.ClearPlaylistSelection(p);
            plman.SetPlaylistSelectionSingle(p, realIdx, true);
            plman.SetPlaylistFocusItem(p, realIdx);
            mark_manual_track_switch();
            plman.ExecutePlaylistDefaultAction(p, realIdx);
        }
        return true;
    }
    return true;
}

function cleanup_stale_track_info_temp_files() {
    const dirs = [
        typeof SYS_TEMP_DIR !== "undefined" ? SYS_TEMP_DIR : "",
        ROOT_DIR + "Data" + BS,
        ROOT_DIR + "profile" + BS
    ];
    try {
        const fso = new ActiveXObject("Scripting.FileSystemObject");
        for (let d = 0; d < dirs.length; d++) {
            const dir = dirs[d];
            if (!dir) continue;
            const matches = utils.Glob(dir + "radobar_*.*");
            if (!Array.isArray(matches)) continue;
            for (let i = 0; i < matches.length; i++) {
                const fullPath = String(matches[i] || "");
                const slash = fullPath.lastIndexOf(BS);
                const name = (slash >= 0 ? fullPath.slice(slash + 1) : fullPath).toLowerCase();
                if (name.indexOf("radobar_bio_") === 0 ||
                    name.indexOf("radobar_lyr_") === 0 ||
                    name.indexOf("radobar_art_") === 0 ||
                    name.indexOf("radobar_chap_") === 0 ||
                    name.indexOf("radobar_job_") === 0 ||
                    name.indexOf("radobar_relay_") === 0) {
                    try {
                        if (fso.FileExists(fullPath)) fso.DeleteFile(fullPath, true);
                    } catch (e) { }
                }
            }
        }
    } catch (e) { }
}

cleanup_stale_track_info_temp_files();

function dispose_modals_resources() {
    stop_confirm_spinner();
    stop_update_check_poll();
    if (trackInfoSpinTimer) {
        window.ClearInterval(trackInfoSpinTimer);
        trackInfoSpinTimer = null;
    }
    if (trackInfoFadeTimer) {
        window.ClearInterval(trackInfoFadeTimer);
        trackInfoFadeTimer = null;
    }
    stop_track_info_fetch();
    stop_track_info_bio_fetch();
    clear_bio_cache();
    cleanup_stale_track_info_temp_files();
    clear_track_info_round_caches();
    stop_pl_search_caret();
    stop_input_caret_timer();
    stop_colors_edit_caret();

    if (effectPreviewAnimTimer) {
        window.ClearInterval(effectPreviewAnimTimer);
        effectPreviewAnimTimer = null;
    }
    if (modalWheelRepaintTimer) {
        window.ClearTimeout(modalWheelRepaintTimer);
        modalWheelRepaintTimer = null;
    }
    if (plSearchLensBmp && typeof plSearchLensBmp.Dispose === "function") {
        try { plSearchLensBmp.Dispose(); } catch (e) { }
    }
    plSearchLensBmp = null;
    plSearchLensCol = 0;

    if (prevFontNormal && typeof prevFontNormal.Dispose === "function") {
        try { prevFontNormal.Dispose(); } catch (e) { }
    }
    if (prevFontActive && typeof prevFontActive.Dispose === "function") {
        try { prevFontActive.Dispose(); } catch (e) { }
    }
    prevFontNormal = null;
    prevFontActive = null;
    prevFontCacheKey = "";

    for (const k in fontPreviewItemCache) {
        if (Object.prototype.hasOwnProperty.call(fontPreviewItemCache, k)) {
            const fObj = Object.getOwnPropertyDescriptor(fontPreviewItemCache, k).value;
            if (fObj && typeof fObj.Dispose === "function") {
                try { fObj.Dispose(); } catch (e) { }
            }
            Reflect.deleteProperty(fontPreviewItemCache, k);
        }
    }
    for (const k in modalCheckCache) {
        if (Object.prototype.hasOwnProperty.call(modalCheckCache, k)) {
            const bmp = Object.getOwnPropertyDescriptor(modalCheckCache, k).value;
            if (bmp && typeof bmp.Dispose === "function") {
                try {
                    bmp.Dispose();
                } catch (e) { }
            }
            Reflect.deleteProperty(modalCheckCache, k);
        }
    }
    const baseModalFonts = [fontPreset, fontPresetBold, fontPresetTitle, fontChap, fontChapBold, fontChapTime, fontChapTitle];
    for (let i = 0; i < baseModalFonts.length; i++) {
        const bf = baseModalFonts[i];
        if (bf && typeof bf.Dispose === "function") {
            try { bf.Dispose(); } catch (e) { }
        }
    }
    clear_ti_spinner_ring_cache();
    clear_eq_mini_bar_cache();
    clear_effect_preview_bmp();
    clear_modal_base_bmp();
    clear_colors_wand_cache();
}

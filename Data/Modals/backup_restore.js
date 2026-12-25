// Update checker and Backup/Restore modal module for Radobar
// Location: \Data\Modals\backup_restore.js

var updateCheckPollTimer = null;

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
   BACKUP & RESTORE MODAL
   ============================================================================ */
var restoreModalOpen = false;
var restoreBackupList = new Array();
var restoreSelectedIdx = -1;
var restoreHoverIdx = -1;
var restoreDeleteHoverIdx = -1;
var restoreApplyHover = false;
var restoreCloseHover = false;
var restoreScroll = 0;
var restoreSbDrag = false;
var restoreSbGrabOffset = 0;
var restoreSbHover = false;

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
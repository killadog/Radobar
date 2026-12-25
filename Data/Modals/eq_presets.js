// 18-band Equalizer presets modal (Data\EQ-Presets\*.feq) for Radobar
// Location: \Data\Modals\eq_presets.js

var eqPresetModalOpen = false;
var eqPresetList = new Array();
var eqPresetEnabled = true;
var eqPresetActiveName = "";
var eqPresetCurrentBands = new Array(18).fill(0);
var eqPresetSelectedIdx = -1;
var eqPresetHoverIdx = -1;
var eqPresetDeleteHoverIdx = -1;
var eqPresetSaveHover = false;
var eqPresetOverwriteHover = false;
var eqPresetResetHover = false;
var eqPresetCloseHover = false;
var eqPresetScroll = 0;
var eqPresetSbDrag = false;
var eqPresetSbGrabOffset = 0;
var eqPresetSbHover = false;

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

var eqMiniBarCache = {};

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
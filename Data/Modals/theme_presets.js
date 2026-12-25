// Colors editor modal and Theme Presets modal for Radobar
// Location: \Data\Modals\theme_presets.js

/* ============================================================================
   COLORS DIALOG
   ============================================================================ */
var colorsModalOpen = false;
var colorsDraft = null;
var colorsAutoMap = null;
var colorsBackupSnapshot = null;
var colorsHoverSlotIdx = -1;
var colorsHoverPart = ""; // "swatch" | "hex" | "auto"
var colorsMagicHover = false;
var colorsApplyHover = false;
var colorsCancelHover = false;
var colorsCloseHover = false;

var colorsEditSlotIdx = -1;
var colorsEditText = "";
var colorsEditCursor = 0;
var colorsEditSelectedAll = false;
var colorsEditCaretVisible = true;
var colorsEditCaretTimer = null;

var COLOR_SLOT_DEFS = new Array(
    { key: "bg", labelKey: "col_slot_bg", canAuto: false },
    { key: "text", labelKey: "col_slot_text", canAuto: false },
    { key: "accent", labelKey: "col_slot_accent", canAuto: false },
    { key: "selText", labelKey: "col_slot_sel_text", canAuto: true },
    { key: "sliderFill", labelKey: "col_slot_slider_fill", canAuto: true },
    { key: "sliderBg", labelKey: "col_slot_slider_bg", canAuto: true },
    { key: "btnBg", labelKey: "col_slot_btn_bg", canAuto: true },
    { key: "btnIcon", labelKey: "col_slot_btn_icon", canAuto: true }
);

var colorsWandIconCache = {};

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

        drawStar4((s - 5.7) * scale + shift, 11.0 * scale + shift, 1.85 * scale);
        drawStar4((s - 10.2) * scale + shift, 4.4 * scale + shift, 2.35 * scale);
        drawStar4((s - 3.3) * scale + shift, 2.5 * scale + shift, 3.05 * scale);

        bmp.ReleaseGraphics(g);
        colorsWandIconCache[key] = bmp;
    }
    return colorsWandIconCache[key];
}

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
    const centerGap = 32;
    const rowH = 40;
    const rowsPerCol = 4;
    const mw = Math.min(620, Math.max(460, w - 28));
    const gridH = rowsPerCol * rowH;
    const mh = headerH + padY + gridH + padY + footerH;
    const mx = Math.floor((w - mw) / 2);
    const my = Math.max(12, Math.floor((h - mh) / 2));
    const halfW = Math.floor((mw - padX * 2 - centerGap) / 2);
    const gridY = my + headerH + padY;
    const sideInset = 4;
    const swSize = 24;
    const hexW = 74;
    const wandW = 24;
    const ctrlColW = swSize + 6 + hexW + 5 + wandW;
    const labelColW = Math.max(64, halfW - ctrlColW - sideInset * 2 - 4);
    const slots = new Array();
    for (let i = 0; i < COLOR_SLOT_DEFS.length; i++) {
        const sideIdx = Math.floor(i / rowsPerCol);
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
        gr.GdiDrawText(L(def.labelKey), fontPreset, uiTheme.text, slObj.labelRect.x, slObj.labelRect.y, slObj.labelRect.w, slObj.labelRect.h, DT_LEFT | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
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
THEME PRESETS MODAL
============================================================================ */
var uiPresets = [];
var presetModalOpen = false;
var presetSelectedIdx = -1;
var lastAppliedPresetIdx = -1;
var presetHoverIdx = -1;
var presetDeleteHoverIdx = -1;
var presetSaveHover = false;
var presetOverwriteHover = false;
var presetMagicHover = false;
var presetCloseHover = false;
var presetScroll = 0;
var presetSbDrag = false;
var presetSbGrabOffset = 0;
var presetSbHover = false;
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
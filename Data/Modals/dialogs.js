// Base modal primitives, Confirm Dialog and Input Dialog for Radobar
// Location: \Data\js\Modals\dialogs.js

var DT_WORDBREAK = 0x10;

function draw_modal_cross(gr, cx, cy, halfSize, lw, col) {
    gr.SetSmoothingMode(4);
    gr.DrawLine(cx - halfSize, cy - halfSize, cx + halfSize, cy + halfSize, lw, col);
    gr.DrawLine(cx + halfSize, cy - halfSize, cx - halfSize, cy + halfSize, lw, col);
}

var modalCheckCache = {};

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
   1. UNIVERSAL CONFIRMATION DIALOG (CONFIRM DIALOG)
   ============================================================================ */
var confirmModalOpen = false;
var confirmDialogId = "";
var confirmDialogTitle = "";
var confirmDialogMessage = "";
var confirmYesLabel = "";
var confirmNoLabel = "";
var confirmSelectedBtn = 1;
var confirmYesHover = false;
var confirmNoHover = false;
var confirmCloseHover = false;
var confirmLocalCallback = null;
var confirmCancelCallback = null;
var confirmSpinnerActive = false;
var confirmSpinnerStartMs = 0;
var confirmSpinnerAngle = 0;
var confirmSpinnerTimer = null;
var confirmUpdateLinks = new Array();
var confirmHoverLinkIdx = -1;

function stop_confirm_spinner() {
    confirmSpinnerActive = false;
    confirmSpinnerStartMs = 0;
    if (confirmSpinnerTimer) {
        window.ClearInterval(confirmSpinnerTimer);
        confirmSpinnerTimer = null;
    }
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
   2. UNIVERSAL TEXT INPUT DIALOG (INPUT DIALOG)
   ============================================================================ */
var inputModalOpen = false;
var inputDialogId = "";
var inputDialogTitle = "";
var inputDialogPrompt = "";
var inputDialogText = "";
var inputDialogCursor = 0;
var inputSelStart = 0;
var inputSelEnd = 0;
var inputMouseSelecting = false;
var inputScrollX = 0;
var inputDialogMeta = null;
var inputOkHover = false;
var inputCancelHover = false;
var inputCloseHover = false;
var inputLocalCallback = null;
var inputCancelCallback = null;
var inputCaretTimer = null;
var inputCaretVisible = true;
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
    return !ch || (" \t.,;:!?/" + BS + "-_()[]{}<>" + String.fromCharCode(34) + "'").indexOf(ch) >= 0;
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

function is_any_modal_open() {
    return Boolean(
        (typeof presetModalOpen !== "undefined" && presetModalOpen) ||
        (typeof chapModalOpen !== "undefined" && chapModalOpen) ||
        (typeof fontModalOpen !== "undefined" && fontModalOpen) ||
        (typeof effectModalOpen !== "undefined" && effectModalOpen) ||
        (typeof confirmModalOpen !== "undefined" && confirmModalOpen) ||
        (typeof inputModalOpen !== "undefined" && inputModalOpen) ||
        (typeof eqPresetModalOpen !== "undefined" && eqPresetModalOpen) ||
        (typeof trackInfoModalOpen !== "undefined" && trackInfoModalOpen) ||
        (typeof restoreModalOpen !== "undefined" && restoreModalOpen) ||
        (typeof colorsModalOpen !== "undefined" && colorsModalOpen)
    );
}

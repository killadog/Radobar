// Floating playlist search / filter bar (Ctrl + F) for Radobar
// Location: \Data\Modals\playlist_search.js

var plSearchOpen = false;
var plSearchQuery = "";
var plSearchCursor = 0;
var plSearchSelIdx = 0;
var plSearchCloseHover = false;
var plSearchCaretTimer = null;
var plSearchCaretVisible = true;
var plSearchLensBmp = null;
var plSearchLensCol = 0;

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
        if (typeof close_track_info_modal === "function") {
            close_track_info_modal(true);
        }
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

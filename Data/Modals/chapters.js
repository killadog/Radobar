// Podcast chapters modal for Radobar
// Location: \Data\Modals\chapters.js

var chapList = [];
var chapEpisodeTitle = "";
var chapTargetPath = "";
var chapTargetPlIndex = -1;
var chapTargetRowIndex = -1;
var chapModalOpen = false;
var chapHoverIdx = -1;
var chapKeyboardNav = false;
var chapAnchorMouseX = -1;
var chapAnchorMouseY = -1;
var chapCloseHover = false;
var chapScroll = 0;
var chapSbDrag = false;
var chapSbGrabOffset = 0;
var chapSbHover = false;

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
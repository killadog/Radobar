// Font family and font size selector modal for Radobar
// Location: \Data\Modals\font_settings.js

var fontModalOpen = false;
var fontSelectedFamily = "Segoe UI";
var fontSelectedSize = 13;
var fontHoverFamIdx = -1;
var fontHoverSizeIdx = -1;
var fontCloseHover = false;
var fontApplyHover = false;
var fontListScroll = 0;
var fontUpHover = false;
var fontDownHover = false;
var fontSbDrag = false;
var fontSbGrabOffset = 0;
var fontSbHover = false;
var fontPreviewItemCache = {};
var prevFontCacheKey = "";
var prevFontNormal = null;
var prevFontActive = null;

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
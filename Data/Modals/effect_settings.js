// Background visual effects selector modal with live preview for Radobar
// Location: \Data\Modals\effect_settings.js

var effectModalOpen = false;
var effectPreviewAnimTimer = null;
var effectLastRenderMs = -1;
var effectItemsList = [];
var effectSelectedId = "none";
var effectPreviewSeed = 90210;
var effectHoverIdx = -1;
var effectCloseHover = false;
var effectApplyHover = false;
var effectListScroll = 0;
var effectUpHover = false;
var effectDownHover = false;
var effectSbDrag = false;
var effectSbGrabOffset = 0;
var effectSbHover = false;
var effectPreviewBmp = null;
var effectPreviewKey = "";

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

function close_effect_modal() {
    effectModalOpen = false;
    update_effect_preview_timer();
    clear_effect_preview_bmp();
    clear_preview_effect_cache();
    effectSbDrag = false;
    clear_modal_base_bmp();
    if (typeof schedule_safe_gc === "function") {
        schedule_safe_gc();
    }
    try {
        utils.WriteTextFile(THEME_FILE, JSON.stringify(uiTheme, null, 2));
    } catch (e) { }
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
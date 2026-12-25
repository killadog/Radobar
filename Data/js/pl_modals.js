/* Modal windows dispatcher & remaining modules for Playlist panel (JS Panel)
   Location: \Data\pl_modals.js */

const fontPreset = gdi.Font(PL_SETTINGS.fontFamily, PL_SETTINGS.presetFontSize, 0);
const fontPresetBold = gdi.Font(PL_SETTINGS.fontFamily, PL_SETTINGS.presetFontSize, 0);
const fontPresetTitle = gdi.Font(PL_SETTINGS.fontFamily, PL_SETTINGS.presetTitleFontSize, 0);
const fontChap = gdi.Font(PL_SETTINGS.fontFamily, PL_SETTINGS.chapFontSize, 0);
const fontChapBold = gdi.Font(PL_SETTINGS.fontFamily, PL_SETTINGS.chapFontSize, 0);
const fontChapTime = gdi.Font(PL_SETTINGS.fontFamily, PL_SETTINGS.chapTimeFontSize, 0);
const fontChapTitle = gdi.Font(PL_SETTINGS.fontFamily, PL_SETTINGS.chapTitleFontSize, 0);

function include_modal_module(relFile) {
    const p = ROOT_DIR + "Data" + BS + "Modals" + BS + relFile;
    if (utils.IsFile(p)) {
        include(p);
    } else {
        fb.ShowPopupMessage("File not found:\n" + p, "Radobar include error");
    }
}

include_modal_module("dialogs.js");
include_modal_module("backup_restore.js");
include_modal_module("theme_presets.js");
include_modal_module("chapters.js");
include_modal_module("font_settings.js");
include_modal_module("effect_settings.js");
include_modal_module("eq_presets.js");
include_modal_module("track_info.js");
include_modal_module("playlist_search.js");

function schedule_safe_gc() {
    if (typeof CollectGarbage === "function") {
        window.SetTimeout(function () {
            try { CollectGarbage(); } catch (e) { }
        }, 250);
    }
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

function handle_modal_char(code) {
    if (colorsModalOpen && colorsEditSlotIdx >= 0) {
        if (code < 32)
            return true;
        const ch = String.fromCharCode(code);
        if (/[#0-9a-fA-F]/.test(ch)) {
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
                colorsDraft[def.key] = parse_argb_hex_str(colorsEditText, colorsDraft[def.key], def.nullable);
                broadcast_colors_preview_state(colorsDraft);
            }
            colorsEditCaretVisible = true;
            window.Repaint();
        }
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

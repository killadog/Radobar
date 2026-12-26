/* ============================================================================
   5.6. TRACK INFO, ONLINE SEARCH, WIKIPEDIA BIO & LYRICS MODAL
   ============================================================================ */

// Track Info, Online Search, Wikipedia Bio & LRCLIB Lyrics modal for Radobar
// Location: \Data\Modals\track_info.js

var trackInfoModalOpen = false;
var trackInfoData = {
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
var trackInfoLyricsLines = new Array();
var trackInfoBioCache = {};
var trackInfoBioCacheKeys = new Array();
var MAX_BIO_CACHE = 10;

var trackInfoBioLines = new Array();
var trackInfoBioRaw = "";
var trackInfoBioUrl = "";
var trackInfoBioPhotoBmp = null;
var trackInfoBioMainFileUrl = "";
var trackInfoBioMainPhotoRect = null;
var trackInfoBioGallery = new Array();
var trackInfoBioGalleryHoverIdx = -2; // -1 = main photo, >= 0 = index in gallery
var trackInfoBioGalleryTimer = null;
var trackInfoBioGalleryReqId = "";
var trackInfoBioActiveLang = "";
var trackInfoBioForcedLang = "";
var trackInfoBioResolvedArtist = "";
var trackInfoBioTriedArtists = new Array();
var trackInfoBioLoading = false;
var trackInfoBioOffline = false;
var trackInfoBioCopiedUntil = 0;
var trackInfoBioScroll = 0;
var trackInfoBioMaxScroll = 0;
var trackInfoBioSbDrag = false;
var trackInfoBioSbGrabOffset = 0;
var trackInfoBioSbHover = false;
var trackInfoBioLinkHover = false;
var trackInfoBioLangHover = false;
var trackInfoLyrLinkHover = false;
var trackInfoBioFetchTimer = null;
var trackInfoBioReqId = "";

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

var trackInfoSyncedLines = new Array();
var trackInfoActiveLineIdx = -1;
var trackInfoAutoScroll = true;
var trackInfoLyricsRaw = "";
var trackInfoSourceLabel = "";
var trackInfoLoading = false;
var trackInfoLyricsOffline = false;
var trackInfoCopiedUntil = 0;
var trackInfoScroll = 0;
var trackInfoTargetScroll = 0;
var trackInfoScrollAnimTimer = null;
var trackInfoLastAnimMs = 0;
var trackInfoMaxScroll = 0;
var trackInfoSbDrag = false;
var trackInfoSbGrabOffset = 0;
var trackInfoSbHover = false;
var trackInfoCloseHover = false;
var trackInfoHoverBtnId = "";
var trackInfoPressedBtnId = "";
var trackInfoMouseX = -1;
var trackInfoMouseY = -1;
var trackInfoFetchTimer = null;
var trackInfoReqId = "";
var trackInfoSpinAngle = 0;
var trackInfoSpinTimer = null;
var trackInfoBioStartMs = 0;
var trackInfoLyricsStartMs = 0;
var trackInfoSelPane = "";
var trackInfoSelAnchor = -1;
var trackInfoSelFocus = -1;
var trackInfoSelecting = false;
var trackInfoLyrHoverIdx = -1;

var TRACK_INFO_FADE_MS = 180; // Text fade-in duration (ms)
var trackInfoBioAlpha = 255;
var trackInfoLyricsAlpha = 255;
var trackInfoFadeTimer = null;
var trackInfoLastFadeMs = 0;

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

var tiSpinnerCache = {};
var tiSpinnerCacheSig = "";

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

var tiRoundCircleCache = {};
var tiRoundIconCache = {};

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

var LRC_TAG_RE = new RegExp("\\[(\\d{1,2}):(\\d{2})(?:\\.(\\d{1,3}))?\\]", "g");
var LRC_STRIP_RE = new RegExp("\\[\\d{1,2}:\\d{2}(?:\\.\\d{1,3})?\\]", "g");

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
        .replace(/[;/]/g, " , ");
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
                if (typeof stat_track_event === "function") stat_track_event("wiki_cache");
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
            '    http.SetTimeouts 3000, 3000, 7000, 7000',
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
            if (typeof stat_track_event === "function" && !isFallbackPass) stat_track_event("wiki_req");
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
                    if (typeof stat_track_event === "function") {
                        let wMs = 0;
                        const mDur = vbsTrace.match(/\((\d+)ms\)/g);
                        if (mDur) {
                            for (let md = 0; md < mDur.length; md++) {
                                wMs += parseInt(mDur[md].replace(/[^\d]/g, ""), 10) || 0;
                            }
                        }
                        stat_track_event("wiki_net", { bytes: rawOut.length, ms: wMs });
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
                        if (typeof stat_track_event === "function") stat_track_event("wiki_ok");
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
                        if (typeof stat_track_event === "function") stat_track_event("wiki_miss");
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
    if (bestItem && bestScore >= 35) {
        bestItem._pickedScore = Math.round(bestScore);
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
        if (typeof stat_track_event === "function") stat_track_event("lrc_req");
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
                if (typeof stat_track_event === "function") {
                    let lMs = 0;
                    const mDurL = vbsTrace.match(/\((\d+)ms\)/g);
                    if (mDurL) {
                        for (let ml = 0; ml < mDurL.length; ml++) {
                            lMs += parseInt(mDurL[ml].replace(/[^\d]/g, ""), 10) || 0;
                        }
                    }
                    stat_track_event("lrc_net", { bytes: rawOut.length, ms: lMs });
                }
                if (typeof dbg_log === "function" && vbsTrace) {
                    dbg_log("LRC VBS: " + vbsTrace);
                }
                let plainStr = "";
                let syncedStr = "";
                let pickedScore = -1;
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
                            pickedScore = (typeof obj._pickedScore === "number") ? obj._pickedScore : 80;
                        }
                    } catch (e) { }
                }
                if (plainStr || syncedStr) {
                    if (typeof stat_track_event === "function") {
                        stat_track_event("lrc_pick", { synced: Boolean(syncedStr), score: pickedScore });
                    }
                    set_track_info_lyrics(plainStr || syncedStr, tr_ti("modal_lyrics_web_short", "LRCLIB"), syncedStr);
                } else if (fallbackTagText) {
                    if (typeof stat_track_event === "function") stat_track_event("lrc_miss");
                    set_track_info_lyrics(fallbackTagText, tr_ti("modal_lyrics_tag_short", "Tag"), "");
                } else {
                    if (typeof stat_track_event === "function") stat_track_event("lrc_miss");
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
                ? L("offline_mode_status")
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
            ? L("offline_mode_status")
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
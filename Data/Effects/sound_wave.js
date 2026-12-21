// @name.ru: Звуковая волна (анимация)
// @name.en: Sound Wave (animated)
// @animated: true

function swGetAuroraStrip(acRgb) {
    const w = 16;
    const h = 256;
    const key = "audio_horizon_strip_v2_" + (acRgb >>> 0);
    return get_or_create_effect_tile(key, w, h, function (g) {
        for (let y = 0; y < h; y++) {
            const t = y / (h - 1);
            const s = Math.sin(t * Math.PI);
            const bell = Math.pow(s, 2.6);
            const a = Math.round(220 * bell);
            if (a > 0) {
                g.FillSolidRect(0, y, w, 1, ((a << 24) | (acRgb & 0x00FFFFFF)) >>> 0);
            }
        }
    });
}

function swGetTotalWindowSize(w, h, pos) {
    let totalW = Math.max(w + pos.x, 900);
    let totalH = Math.max(h + pos.y, 620);
    const gap = (typeof PANEL_SPLIT_GAP === "number") ? PANEL_SPLIT_GAP : 2;
    if (typeof panelRectsMap === "object" && panelRectsMap) {
        const leftW = (panelRectsMap.pm && panelRectsMap.pm.w) || (panelRectsMap.vis && panelRectsMap.vis.w) || 0;
        const rightW = (panelRectsMap.pl && panelRectsMap.pl.w) || (panelRectsMap.np && panelRectsMap.np.w) || 0;
        if (leftW + rightW > 100) {
            totalW = leftW + rightW + gap;
        }

        const pmH = (panelRectsMap.pm && panelRectsMap.pm.h) || 0;
        const visH = (panelRectsMap.vis && panelRectsMap.vis.h) || 0;
        const leftH = (pmH > 0 && visH > 0) ? (pmH + visH + gap) : 0;

        const npH = (panelRectsMap.np && panelRectsMap.np.h) || 0;
        const plH = (panelRectsMap.pl && panelRectsMap.pl.h) || 0;
        const ctrlH = (panelRectsMap.ctrl && panelRectsMap.ctrl.h) || 0;
        const rightH = (npH > 0 && plH > 0 && ctrlH > 0) ? (npH + plH + ctrlH + gap * 2) : 0;

        const maxColH = Math.max(leftH, rightH);
        if (maxColH > 100) {
            totalH = maxColH;
        }
    }
    return {
        w: totalW,
        h: totalH
    };
}

function swRender(gr, w, h, theme) {
    const bgCol = (theme && theme.bg !== undefined) ? (theme.bg >>> 0) : 0xFF111113;
    const accentCol = (theme && theme.accent !== undefined) ? (theme.accent >>> 0) : 0xFFFF8C00;
    const acRgb = accentCol & 0x00FFFFFF;

    gr.FillSolidRect(0, 0, w, h, bgCol);

    const strip = swGetAuroraStrip(acRgb);
    if (!strip)
        return;

    const isPlaying = (typeof fb !== "undefined") && fb.IsPlaying && !fb.IsPaused;
    const audio = (typeof LIVE_AUDIO_STATE === "object" && LIVE_AUDIO_STATE) ? LIVE_AUDIO_STATE : null;
    const bass = (isPlaying && audio) ? audio.bass : 0;
    const mid = (isPlaying && audio) ? audio.mid : 0;
    const high = (isPlaying && audio) ? audio.high : 0;

    const pos = (typeof get_panel_global_pos === "function") ? get_panel_global_pos() : { x: 0, y: 0 };
    const isPreviewBox = (w <= 460 && h <= 100 && pos.x === 0 && pos.y === 0);
    const winSz = isPreviewBox ? null : swGetTotalWindowSize(w, h, pos);

    const sceneW = isPreviewBox ? w : winSz.w;
    const sceneH = isPreviewBox ? h : winSz.h;
    const offX = isPreviewBox ? 0 : pos.x;
    const offY = isPreviewBox ? 0 : pos.y;

    const t = Date.now() * 0.0018;
    const horizonY = (sceneH * 0.50) | 0;
    const colStep = isPreviewBox ? 12 : 64;
    const startCol = Math.floor(offX / colStep) - 1;
    const endCol = Math.floor((offX + w) / colStep) + 1;
    const invSceneW = 1.0 / Math.max(1, sceneW);
    const freq1 = isPreviewBox ? 0.018 : 0.007;
    const freq2 = isPreviewBox ? 0.036 : 0.015;
    const maxSwing = isPreviewBox ? 56 : ((sceneH * 0.68) | 0);
    const drawW = colStep + 8;
    const shiftAmp = isPreviewBox ? 10 : (24 + bass * 55);

    gr.SetInterpolationMode(0);

    for (let col = startCol; col <= endCol; col++) {
        const gx = col * colStep;
        const lx = gx - offX;
        if (lx + colStep < 0 || lx > w)
            continue;

        const normX = gx * invSceneW;
        const clampedX = normX < 0 ? 0 : (normX > 1 ? 1 : normX);
        const wBass = 1.0 - clampedX * 1.35;
        const wHigh = (clampedX - 0.25) * 1.35;
        const wMid = 1.0 - Math.abs(clampedX - 0.5) * 1.4;

        let bandVal =
            bass * (0.45 + (wBass > 0 ? wBass * 0.65 : 0)) +
            mid * (0.35 + (wMid > 0 ? wMid * 0.65 : 0)) +
            high * (0.25 + (wHigh > 0 ? wHigh * 0.75 : 0));
        if (bandVal > 1.0) bandVal = 1.0;

        const wave1 = Math.sin(gx * freq1 + t) * 0.5 + 0.5;
        const wave2 = Math.cos(gx * freq2 - t * 1.3) * 0.5 + 0.5;
        const ripple = 0.45 + 0.55 * (wave1 * 0.6 + wave2 * 0.4);

        const idleH = isPreviewBox ? (12 + ripple * 10) : (26 + ripple * 24);
        const beamH = (idleH + bandVal * ripple * maxSwing) | 0;
        const shiftY = ((wave1 - 0.5) * shiftAmp) | 0;

        const dstY = (horizonY + shiftY - (beamH >> 1) - offY) | 0;
        if (dstY + beamH < 0 || dstY > h)
            continue;

        const baseA = 42 + bandVal * 135;
        const alpha = (baseA * (0.65 + ripple * 0.35)) | 0;
        if (alpha <= 3)
            continue;

        gr.DrawImage(strip, lx - 4, dstY, drawW, beamH, 2, 0, 12, 256, 0, alpha > 225 ? 225 : alpha);
    }
}

function draw_matte_bg(gr, w, h, theme) {
    if (w <= 0 || h <= 0)
        return;
    swRender(gr, w, h, theme);
}

function draw_matte_overlay(gr, w, h, theme) {
    if (w <= 0 || h <= 0)
        return;
    swRender(gr, w, h, theme);
}

function reset_matte_cache() { }

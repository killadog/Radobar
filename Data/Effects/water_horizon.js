// @name.ru: Водная гладь и горизонт (анимация)
// @name.en: Water & Horizon (animated)
// @animated: true

let whRipplesCache = null;
let whStarsCache = null;
let whLastSeed = -1;
const whStaticBgCache = {};

function whIsLightBg(bgCol) {
    const r = (bgCol >> 16) & 0xFF;
    const g = (bgCol >> 8) & 0xFF;
    const b = bgCol & 0xFF;
    return (0.299 * r + 0.587 * g + 0.114 * b) > 135;
}

function whInitSceneData(seed) {
    const s = (seed >>> 0) || 642810;
    if (whRipplesCache && whStarsCache && whLastSeed === s) {
        return;
    }
    whLastSeed = s;
    let st = s;
    function rnd() {
        st = (Math.imul(st, 1664525) + 1013904223) >>> 0;
        return st / 4294967296;
    }

    // 1. Мерцающие звёзды в небе выше горизонта
    const stars = [];
    for (let k = 0; k < 56; k++) {
        stars.push({
            xNorm: rnd(),
            yNorm: 0.03 + rnd() * 0.90,
            freq: 0.7 + rnd() * 1.9,
            phase: rnd() * Math.PI * 2,
            big: rnd() < 0.30,
            accent: rnd() < 0.38
        });
    }
    whStarsCache = stars;

    // 2. Перспективная рябь на воде + блики лунной дорожки
    const list = [];
    const count = 64;
    for (let i = 0; i < count; i++) {
        const linear = (i + 0.5) / count;
        const depth = Math.pow(linear, 1.85);
        const inPathOnly = (i >= 44);
        list.push({
            depth: depth,
            xNorm: inPathOnly ? (0.56 + (rnd() - 0.5) * (0.04 + depth * 0.22)) : rnd(),
            lenFactor: inPathOnly ? (0.5 + rnd() * 0.7) : (0.65 + rnd() * 0.95),
            speed: inPathOnly
             ? ((0.004 + rnd() * 0.008) * (rnd() < 0.5 ? 1 : -1))
             : ((0.012 + rnd() * 0.020) * (rnd() < 0.5 ? 1 : -1)),
            swayAmp: inPathOnly ? (0.006 + rnd() * 0.014) : (0.012 + rnd() * 0.024),
            swayFreq: 0.55 + rnd() * 1.1,
            phase: rnd() * Math.PI * 2,
            pulseFreq: 0.9 + rnd() * 1.6,
            pulsePhase: rnd() * Math.PI * 2,
            isAccent: inPathOnly ? true : (rnd() < 0.55),
            inPathOnly: inPathOnly
        });
    }
    whRipplesCache = list;
}

function whGetTotalWindowSize(w, h, pos) {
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

function whLerpColor(c1, c2, t) {
    const k = Math.max(0, Math.min(1, t));
    const a1 = (c1 >>> 24) & 0xFF,
    r1 = (c1 >>> 16) & 0xFF,
    g1 = (c1 >>> 8) & 0xFF,
    b1 = c1 & 0xFF;
    const a2 = (c2 >>> 24) & 0xFF,
    r2 = (c2 >>> 16) & 0xFF,
    g2 = (c2 >>> 8) & 0xFF,
    b2 = c2 & 0xFF;
    return (((Math.round(a1 + (a2 - a1) * k) << 24) |
            (Math.round(r1 + (r2 - r1) * k) << 16) |
            (Math.round(g1 + (g2 - g1) * k) << 8) |
            Math.round(b1 + (b2 - b1) * k)) >>> 0);
}

function whGetStaticLayer(w, h, bgCol, accentCol, sceneW, sceneH, offX, offY, withBg) {
    const lightMode = whIsLightBg(bgCol);
    const acRgb = accentCol & 0x00FFFFFF;
    const key = w + "-" + h + "-" + (bgCol >>> 0) + "-" + acRgb + "-" + sceneW + "-" + sceneH + "-" + offX + "-" + offY + "-" + (withBg ? 1 : 0);

    if (whStaticBgCache[key]) {
        return whStaticBgCache[key];
    }

    const keys = Object.keys(whStaticBgCache);
    if (keys.length >= 8) {
        for (let i = 0; i < keys.length; i++) {
            try {
                whStaticBgCache[keys[i]].Dispose();
            } catch (e) {}
            delete whStaticBgCache[keys[i]];
        }
    }

    const bmp = gdi.CreateImage(w, h);
    const g = bmp.GetGraphics();
    g.SetSmoothingMode(4);

    if (withBg) {
        g.FillSolidRect(0, 0, w, h, bgCol);
    }

    const horizonY = Math.round(sceneH * 0.34);
    const sunX = Math.round(sceneW * 0.56);
    const localHorY = horizonY - offY;
    const localSunX = sunX - offX;
    const mult = withBg ? 1.0 : 0.42;

    // 1. Небо выше горизонта + плавное гало вокруг светила (без ступенек)
    if (localHorY > 0 && horizonY > 0) {
        const skyH = Math.min(h, localHorY);
        const t0 = Math.max(0, Math.min(1, offY / horizonY));
        const t1 = Math.max(0, Math.min(1, (offY + skyH) / horizonY));
        const skyTopGlobal = (((Math.round((lightMode ? 10 : 12) * mult)) << 24) | acRgb) >>> 0;
        const skyBotGlobal = (((Math.round((lightMode ? 48 : 56) * mult)) << 24) | acRgb) >>> 0;

        g.FillGradRect(0, 0, w, skyH, 90, whLerpColor(skyTopGlobal, skyBotGlobal, t0), whLerpColor(skyTopGlobal, skyBotGlobal, t1));

        // Плавное 24-ступенчатое гало над горизонтом
        const haloSteps = 24;
        for (let step = haloSteps; step >= 1; step--) {
            const k = step / haloSteps;
            const rx = Math.round(230 * k);
            const ry = Math.round(82 * k);
            const a = Math.max(1, Math.round((lightMode ? 4.5 : 5.5) * mult * Math.pow(1.0 - k * 0.75, 1.3)));
            const col = ((a << 24) | acRgb) >>> 0;
            g.FillEllipse(localSunX - rx, localHorY - ry, rx * 2, ry * 2, col);
        }

        // Диск Луны / Солнца у горизонта (обрезается линией воды)
        const discR = Math.max(14, Math.round(sceneH * 0.032));
        const discCy = localHorY - Math.round(discR * 0.35);
        if (discCy - discR < skyH) {
            const coreRgb = lightMode ? acRgb : 0xFFFFFF;
            const discBmp = gdi.CreateImage(w, skyH);
            const dg = discBmp.GetGraphics();
            dg.SetSmoothingMode(4);
            for (let s = 8; s >= 1; s--) {
                const rk = discR * (0.72 + s * 0.07);
                const da = Math.max(2, Math.round((s === 1 ? 54 : 12) * mult));
                dg.FillEllipse(localSunX - rk, discCy - rk, rk * 2, rk * 2, ((da << 24) | coreRgb) >>> 0);
            }
            discBmp.ReleaseGraphics(dg);
            g.DrawImage(discBmp, 0, 0, w, skyH, 0, 0, w, skyH);
            try {
                discBmp.Dispose();
            } catch (e) {}
        }
    }

    // 2. Линия горизонта с мягкой дымкой
    if (localHorY >= -4 && localHorY <= h + 4) {
        const hazeCol = (((Math.round((lightMode ? 20 : 26) * mult)) << 24) | acRgb) >>> 0;
        g.FillSolidRect(0, localHorY - 1, w, 3, hazeCol);
        const horLineCol = (((Math.round((lightMode ? 72 : 88) * mult)) << 24) | acRgb) >>> 0;
        g.FillSolidRect(0, localHorY, w, 1, horLineCol);
    }

    // 3. Вода ниже горизонта + бесшовный конус отражения лунной дорожки
    const waterTopLocal = Math.max(0, localHorY + 1);
    const waterTotalH = Math.max(1, sceneH - horizonY);
    if (waterTopLocal < h) {
        const waterHLocal = h - waterTopLocal;
        const wt0 = Math.max(0, Math.min(1, (offY + waterTopLocal - horizonY) / waterTotalH));
        const wt1 = Math.max(0, Math.min(1, (offY + h - horizonY) / waterTotalH));
        const wMult = withBg ? 1.0 : 0.50;
        const waterTopGlobal = (((Math.round((lightMode ? 24 : 32) * wMult)) << 24) | acRgb) >>> 0;
        const waterBotGlobal = (((Math.round((lightMode ? 5 : 7) * wMult)) << 24) | acRgb) >>> 0;

        g.FillGradRect(0, waterTopLocal, w, waterHLocal, 90, whLerpColor(waterTopGlobal, waterBotGlobal, wt0), whLerpColor(waterTopGlobal, waterBotGlobal, wt1));

        // Гладкий перспективный конус лунной дорожки (построчный горизонтальный градиент без колец)
        const clearCol = (acRgb) >>> 0;
        for (let py = waterTopLocal; py < h; py++) {
            const worldWaterY = (offY + py) - horizonY;
            if (worldWaterY < 0)
                continue;
            const d = Math.max(0, Math.min(1, worldWaterY / waterTotalH));
            // Ширина дорожки плавно расширяется от горизонта к переднему краю
            const halfW = Math.round(32 + Math.pow(d, 0.85) * 195);
            // Яркость плавно затухает с удалением от горизонта
            const centerAlpha = Math.round((lightMode ? 42 : 54) * wMult * Math.pow(1.0 - d * 0.62, 1.05));
            if (centerAlpha <= 1)
                continue;

            const centerCol = ((centerAlpha << 24) | acRgb) >>> 0;
            const leftX = localSunX - halfW;
            const rightX = localSunX + halfW;

            if (rightX > 0 && leftX < w) {
                g.FillGradRect(leftX, py, halfW, 1, 0, clearCol, centerCol);
                g.FillGradRect(localSunX, py, halfW, 1, 0, centerCol, clearCol);
            }
        }
    }

    bmp.ReleaseGraphics(g);
    whStaticBgCache[key] = bmp;
    return bmp;
}

function whRender(gr, w, h, theme, withBg) {
    const bgCol = (theme && theme.bg !== undefined) ? (theme.bg >>> 0) : 0xFF111113;
    const accentCol = (theme && theme.accent !== undefined) ? (theme.accent >>> 0) : 0xFFFF8C00;
    const seed = (theme && theme.effectSeed) || 642810;
    const lightMode = whIsLightBg(bgCol);
    const acRgb = accentCol & 0x00FFFFFF;
    const skyGlowRgb = lightMode ? 0x000000 : 0xFFFFFF;

    whInitSceneData(seed);

    const pos = (typeof get_panel_global_pos === "function") ? get_panel_global_pos() : {
        x: 0,
        y: 0
    };
    const winSz = whGetTotalWindowSize(w, h, pos);

    const isPreviewBox = (w <= 460 && h <= 100 && pos.x === 0 && pos.y === 0);
    const sceneW = isPreviewBox ? w : winSz.w;
    const sceneH = isPreviewBox ? h : winSz.h;
    const offX = isPreviewBox ? 0 : pos.x;
    const offY = isPreviewBox ? 0 : pos.y;

    // 1. Запечённый статичный слой (небо, светило, горизонт, отсвет воды)
    const staticBmp = whGetStaticLayer(w, h, bgCol, accentCol, sceneW, sceneH, offX, offY, withBg);
    gr.DrawImage(staticBmp, 0, 0, w, h, 0, 0, w, h);

    const horizonY = Math.round(sceneH * 0.34);
    const waterH = Math.max(20, sceneH - horizonY);
    const sunX = Math.round(sceneW * 0.56);
    const t = Date.now() * 0.001;
    // 2. Мерцающие звёзды в небе (строго выше горизонта)
    if (horizonY - offY > 0 && whStarsCache) {
        for (let sIdx = 0; sIdx < whStarsCache.length; sIdx++) {
            const st = whStarsCache[sIdx];
            const sx = Math.round(st.xNorm * sceneW - offX);
            const sy = Math.round(st.yNorm * horizonY - offY);
            if (sx < -2 || sx >= w + 2 || sy < -2 || sy >= h + 2 || sy >= horizonY - offY - 1)
                continue;
            const tw = 0.30 + 0.70 * (0.5 + 0.5 * Math.sin(t * st.freq + st.phase));
            const starRgb = st.accent ? acRgb : skyGlowRgb;
            const coreAlpha = Math.round((lightMode ? 185 : 235) * tw);
            const coreCol = ((coreAlpha << 24) | starRgb) >>> 0;
            if (st.big) {
                const haloAlpha = Math.round(coreAlpha * 0.38);
                const haloCol = ((haloAlpha << 24) | starRgb) >>> 0;
                gr.FillSolidRect(sx, sy, 2, 2, coreCol);
                gr.FillSolidRect(sx - 1, sy, 1, 2, haloCol);
                gr.FillSolidRect(sx + 2, sy, 1, 2, haloCol);
                gr.FillSolidRect(sx, sy - 1, 2, 1, haloCol);
                gr.FillSolidRect(sx, sy + 2, 2, 1, haloCol);
            } else {
                gr.FillSolidRect(sx, sy, 2, 2, coreCol);
            }
        }
    }
    // 3. Переливающиеся волновые полосы глубины моря
    const waveDepths = [0.12, 0.30, 0.52, 0.74, 0.91];
    const clearCol = (acRgb) >>> 0;
    for (let wIdx = 0; wIdx < waveDepths.length; wIdx++) {
        const baseD = waveDepths[wIdx];
        const drift = Math.sin(t * (0.42 + wIdx * 0.11) + wIdx * 1.7) * 0.032;
        const d = Math.max(0.03, Math.min(0.97, baseD + drift));
        const bandH = Math.max(12, Math.round(14 + d * 36));
        const centerY = Math.round(horizonY + d * waterH - offY);
        const topY = centerY - (bandH >> 1);
        const botY = centerY;
        if (topY + bandH < Math.max(0, horizonY - offY + 1) || topY > h)
            continue;
        const wavePulse = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * (0.65 + wIdx * 0.18) + wIdx * 2.1));
        const peakAlpha = Math.round((lightMode ? 18 : 25) * (0.6 + d * 0.5) * wavePulse);
        if (peakAlpha <= 2)
            continue;
        const crestCol = ((peakAlpha << 24) | acRgb) >>> 0;
        const halfH = Math.max(2, bandH >> 1);
        gr.FillGradRect(0, topY, w, halfH, 90, clearCol, crestCol);
        gr.FillGradRect(0, botY, w, halfH, 90, crestCol, clearCol);
    }
    // 4. Перспективная рябь и живая световая дорожка на воде
    const ripples = whRipplesCache;
    for (let i = 0; i < ripples.length; i++) {
        const rp = ripples[i];
        const d = rp.depth;
        const bobY = Math.sin(t * 0.85 + rp.phase) * (0.5 + d * 1.5);
        const worldY = horizonY + 2 + d * (waterH - 2) + bobY;
        const ly = Math.round(worldY - offY);
        if (ly < Math.max(-4, horizonY - offY + 1) || ly > h + 4)
            continue;
        const segW = Math.max(6, Math.round((12 + d * 78) * rp.lenFactor));
        const segH = d > 0.58 ? 2 : 1;
        let nx = (rp.xNorm + t * rp.speed + Math.sin(t * rp.swayFreq + rp.phase) * rp.swayAmp) % 1.0;
        if (nx < 0)
            nx += 1.0;
        const worldX = nx * sceneW;
        const lx = Math.round(worldX - offX - segW * 0.5);
        if (lx + segW < 0 || lx > w)
            continue;
        const distFromPath = Math.abs(worldX - sunX);
        const pathHalfW = 42 + d * 195;
        const inLightPath = distFromPath < pathHalfW;
        const pathBoost = inLightPath ? (1.0 - distFromPath / pathHalfW) : 0.0;
        const pulse = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * rp.pulseFreq + rp.pulsePhase));
        const baseAlpha = rp.inPathOnly
             ? (35 + d * 65) * pulse + pathBoost * 85 * pulse
             : (22 + d * 36) * pulse + pathBoost * 75 * pulse;
        const alpha = Math.max(12, Math.min(195, Math.round(baseAlpha)));
        const useAccent = rp.isAccent || (pathBoost > 0.22);
        const colRgb = (pathBoost > 0.65 && pulse > 0.72 && !lightMode) ? 0xFFFFFF : (useAccent ? acRgb : skyGlowRgb);
        const col = ((alpha << 24) | colRgb) >>> 0;
        gr.FillSolidRect(lx, ly, segW, segH, col);
    }
}
function draw_matte_bg(gr, w, h, theme) {
    if (w <= 0 || h <= 0)
        return;
    whRender(gr, w, h, theme, true);
}
function draw_matte_overlay(gr, w, h, theme) {
    if (w <= 0 || h <= 0)
        return;
    whRender(gr, w, h, theme, true);
}

function reset_matte_cache() {
    whRipplesCache = null;
    whStarsCache = null;
    for (const k in whStaticBgCache) {
        try {
            whStaticBgCache[k].Dispose();
        } catch (e) {}
        delete whStaticBgCache[k];
    }
}

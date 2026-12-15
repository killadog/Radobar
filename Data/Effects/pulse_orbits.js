// @name.ru: Пульсирующие орбиты (живой звук)
// @name.en: Pulse Orbits (live audio)
// @animated: true

const poParticleCount = 22;
let poParticlesCache = null;
let poLastSeed = -1;
let poLastTickMs = 0;
let poSmoothBass = 0;
let poSmoothMid = 0;
let poSmoothHigh = 0;
let poBeatPulse = 0;
let poPrevBass = 0;

function poIsLightBg(bgCol) {
    const r = (bgCol >> 16) & 0xFF;
    const g = (bgCol >> 8) & 0xFF;
    const b = bgCol & 0xFF;
    return (0.299 * r + 0.587 * g + 0.114 * b) > 135;
}

function poGetTotalWindowSize(w, h, pos) {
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

function poGetCoreSprite(size, rgbCol, lightMode) {
    const key = "po_core_v3_" + size + "_" + (rgbCol >>> 0) + "_" + (lightMode ? 1 : 0);
    return get_or_create_effect_tile(key, size, size, function (g) {
        g.SetSmoothingMode(4);
        const cx = size * 0.5;
        const cy = size * 0.5;
        const maxR = size * 0.48;
        const steps = 20;
        for (let i = steps; i >= 1; i--) {
            const k = i / steps;
            const r = maxR * k;
            const alpha = Math.max(1, Math.round((lightMode ? 22 : 28) * Math.pow(1.0 - k * 0.86, 1.7)));
            g.FillEllipse(cx - r, cy - r, r * 2, r * 2, ((alpha << 24) | (rgbCol & 0x00FFFFFF)) >>> 0);
        }
    });
}

function poGetMistRingSprite(size, rgbCol) {
    const key = "po_mistring_v1_" + size + "_" + (rgbCol >>> 0);
    return get_or_create_effect_tile(key, size, size, function (g) {
        g.SetSmoothingMode(4);
        const cx = size * 0.5;
        const cy = size * 0.5;
        const baseR = size * 0.42;
        const bandHalfW = size * 0.065;
        const layers = 11;
        for (let i = 0; i < layers; i++) {
            const norm = (i / (layers - 1)) * 2.0 - 1.0;
            const r = baseR + norm * bandHalfW;
            const bell = Math.cos(norm * Math.PI * 0.5);
            const alpha = Math.max(1, Math.round(26 * Math.pow(bell, 1.8)));
            const lw = Math.max(1.5, (bandHalfW * 2.2) / layers);
            g.DrawEllipse(cx - r, cy - r, r * 2, r * 2, lw, ((alpha << 24) | (rgbCol & 0x00FFFFFF)) >>> 0);
        }
    });
}

function poGetSparkSprite(size, rgbCol, isAccent) {
    const key = "po_spark_v3_" + size + "_" + (rgbCol >>> 0) + "_" + (isAccent ? 1 : 0);
    return get_or_create_effect_tile(key, size, size, function (g) {
        g.SetSmoothingMode(4);
        const cx = size * 0.5;
        const cy = size * 0.5;
        const haloR = size * 0.46;
        const haloAlpha = isAccent ? 80 : 48;
        g.FillEllipse(cx - haloR, cy - haloR, haloR * 2, haloR * 2, ((haloAlpha << 24) | (rgbCol & 0x00FFFFFF)) >>> 0);
        const coreR = Math.max(1.8, size * 0.24);
        g.FillEllipse(cx - coreR, cy - coreR, coreR * 2, coreR * 2, ((245 << 24) | (rgbCol & 0x00FFFFFF)) >>> 0);
    });
}

function poGetParticles(seed) {
    const s = (seed >>> 0) || 774411;
    if (poParticlesCache && poLastSeed === s) {
        return poParticlesCache;
    }
    poLastSeed = s;
    let st = s;
    function rnd() {
        st = (Math.imul(st, 1664525) + 1013904223) >>> 0;
        return st / 4294967296;
    }

    const list = new Array(poParticleCount);
    for (let i = 0; i < poParticleCount; i++) {
        const ringIdx = i % 4;
        const dir = (ringIdx % 2 === 0) ? 1 : -1;
        list[i] = {
            ring: ringIdx,
            ang: rnd() * Math.PI * 2,
            speed: (0.16 + rnd() * 0.22) * dir,
            phase: rnd() * Math.PI * 2,
            accent: rnd() < 0.68,
            big: rnd() < 0.45
        };
    }
    poParticlesCache = list;
    return list;
}

function poRender(gr, w, h, theme) {
    const bgCol = (theme && theme.bg !== undefined) ? (theme.bg >>> 0) : 0xFF111113;
    const accentCol = (theme && theme.accent !== undefined) ? (theme.accent >>> 0) : 0xFFFF8C00;
    const seed = (theme && theme.effectSeed) || 774411;
    const lightMode = poIsLightBg(bgCol);
    const acRgb = accentCol & 0x00FFFFFF;
    const baseRgb = lightMode ? 0x1A1A1E : 0xFFFFFF;

    gr.FillSolidRect(0, 0, w, h, bgCol);

    const now = Date.now();
    const dt = poLastTickMs > 0 ? Math.max(0.005, Math.min(0.1, (now - poLastTickMs) * 0.001)) : 0.03;
    poLastTickMs = now;
    const t = now * 0.001;

    const isPlaying = (typeof fb !== "undefined") && fb.IsPlaying && !fb.IsPaused;
    const audio = (typeof LIVE_AUDIO_STATE === "object" && LIVE_AUDIO_STATE) ? LIVE_AUDIO_STATE : null;
    const rawBass = (isPlaying && audio) ? audio.bass : 0;
    const rawMid = (isPlaying && audio) ? audio.mid : 0;
    const rawHigh = (isPlaying && audio) ? audio.high : 0;

    poSmoothBass = rawBass >= poSmoothBass ? (poSmoothBass + (rawBass - poSmoothBass) * 0.55) : (poSmoothBass * 0.85);
    poSmoothMid = rawMid >= poSmoothMid ? (poSmoothMid + (rawMid - poSmoothMid) * 0.45) : (poSmoothMid * 0.86);
    poSmoothHigh = rawHigh >= poSmoothHigh ? (poSmoothHigh + (rawHigh - poSmoothHigh) * 0.50) : (poSmoothHigh * 0.84);

    const bassDelta = rawBass - poPrevBass;
    poPrevBass = rawBass;
    if (bassDelta > 0.08 && rawBass > 0.28) {
        poBeatPulse = Math.min(1.0, poBeatPulse + bassDelta * 2.0);
    } else {
        poBeatPulse *= 0.85;
    }

    const bass = poSmoothBass;
    const mid = poSmoothMid;
    const high = poSmoothHigh;

    const pos = (typeof get_panel_global_pos === "function") ? get_panel_global_pos() : { x: 0, y: 0 };
    const winSz = poGetTotalWindowSize(w, h, pos);

    const isPreviewBox = (w <= 460 && h <= 100 && pos.x === 0 && pos.y === 0);
    const sceneW = isPreviewBox ? w : winSz.w;
    const sceneH = isPreviewBox ? h : winSz.h;
    const offX = isPreviewBox ? 0 : pos.x;
    const offY = isPreviewBox ? 0 : pos.y;

    const cx = Math.round(sceneW * 0.56) - offX;
    const cy = Math.round(sceneH * 0.50) - offY;
    const minSide = Math.min(sceneW, sceneH);

    gr.SetInterpolationMode(2);

    // 1. Пульсирующее центральное ядро-туманность
    const coreBaseSize = isPreviewBox ? 88 : Math.max(230, Math.round(minSide * 0.54));
    const coreScale = 0.90 + bass * 0.46 + poBeatPulse * 0.20;
    const coreDrawSize = Math.round(coreBaseSize * coreScale);
    const coreBmp = poGetCoreSprite(256, acRgb, lightMode);
    if (coreBmp) {
        const dx = cx - (coreDrawSize >> 1);
        const dy = cy - (coreDrawSize >> 1);
        if (dx + coreDrawSize > 0 && dx < w && dy + coreDrawSize > 0 && dy < h) {
            const coreAlpha = Math.min(255, Math.round(125 + bass * 130));
            gr.DrawImage(coreBmp, dx, dy, coreDrawSize, coreDrawSize, 0, 0, 256, 256, 0, coreAlpha);
        }
    }

    // 2. Четыре орбиты в виде мягкой светящейся дымки
    const ringRatios = isPreviewBox ? [0.22, 0.36, 0.52, 0.68] : [0.16, 0.28, 0.41, 0.55];
    const ringRadii = new Array(4);
    const mistSpriteAcc = poGetMistRingSprite(384, acRgb);
    const mistSpriteBase = poGetMistRingSprite(384, baseRgb);

    for (let rIdx = 0; rIdx < 4; rIdx++) {
        const breathe = Math.sin(t * (0.65 + rIdx * 0.16) + rIdx) * (isPreviewBox ? 1.5 : 4.5);
        const bandPush = (rIdx === 0 ? (bass * 1.15) : (rIdx === 1 ? mid : (rIdx === 2 ? (mid * 0.7 + high * 0.5) : high))) * (isPreviewBox ? 7 : 26);
        const rad = Math.max(10, minSide * ringRatios[rIdx] + breathe + bandPush);
        ringRadii[rIdx] = rad;

        const drawDiam = Math.round((rad / 0.42) * 2);
        const halfD = drawDiam >> 1;
        if (cx + halfD < 0 || cx - halfD > w || cy + halfD < 0 || cy - halfD > h) {
            continue;
        }
        const isAccRing = (rIdx === 0 || rIdx === 2);
        const spr = isAccRing ? mistSpriteAcc : mistSpriteBase;
        const mistAlpha = Math.min(255, Math.round((isAccRing ? 95 : 65) + (isAccRing ? (bass * 125 + poBeatPulse * 45) : (mid * 90 + high * 70))));
        if (spr && mistAlpha > 4) {
            gr.DrawImage(spr, cx - halfD, cy - halfD, drawDiam, drawDiam, 0, 0, 384, 384, 0, mistAlpha);
        }
    }

    gr.SetSmoothingMode(4);

    // 3. Радиальная аудио-корона вокруг первой орбиты
    const crownBaseR = ringRadii[0];
    const rayCount = isPreviewBox ? 24 : 36;
    const rayStep = (Math.PI * 2) / rayCount;
    const maxRayLen = isPreviewBox ? 14 : Math.round(minSide * 0.10);
    if (cx + crownBaseR + maxRayLen > 0 && cx - crownBaseR - maxRayLen < w &&
        cy + crownBaseR + maxRayLen > 0 && cy - crownBaseR - maxRayLen < h) {
        const rayAlpha = Math.min(210, Math.round(30 + (bass * 0.5 + mid * 0.5) * 165));
        const rayCol = ((rayAlpha << 24) | acRgb) >>> 0;
        const rotOffset = t * 0.22;
        for (let r = 0; r < rayCount; r++) {
            const ang = r * rayStep + rotOffset;
            const mod = r % 3;
            const bandVal = mod === 0 ? bass : (mod === 1 ? mid : high);
            const waveMod = 0.45 + 0.55 * Math.sin(r * 1.7 + t * 3.8);
            const rayLen = 2 + bandVal * waveMod * maxRayLen;
            const cosA = Math.cos(ang);
            const sinA = Math.sin(ang);
            const x1 = cx + cosA * crownBaseR;
            const y1 = cy + sinA * crownBaseR;
            const x2 = cx + cosA * (crownBaseR + rayLen);
            const y2 = cy + sinA * (crownBaseR + rayLen);
            gr.DrawLine(x1, y1, x2, y2, isPreviewBox ? 1.2 : 1.5, rayCol);
        }
    }
    // 4. Мягкие ударные волны от баса (в виде туманных колец)
    const shockMaxR = isPreviewBox ? (minSide * 0.74) : (minSide * 0.64);
    for (let wv = 0; wv < 2; wv++) {
        const prog = (t * 0.36 + wv * 0.5) % 1.0;
        const rad = 16 + prog * shockMaxR;
        const drawDiam = Math.round((rad / 0.42) * 2);
        const halfD = drawDiam >> 1;
        if (cx + halfD < 0 || cx - halfD > w || cy + halfD < 0 || cy - halfD > h) {
            continue;
        }
        const fade = Math.pow(1.0 - prog, 1.4);
        const waveAlpha = Math.min(245, Math.round((25 + bass * 180 + poBeatPulse * 55) * fade));
        if (mistSpriteAcc && waveAlpha > 5) {
            gr.DrawImage(mistSpriteAcc, cx - halfD, cy - halfD, drawDiam, drawDiam, 0, 0, 384, 384, 0, waveAlpha);
        }
    }
    // 5. Планеты-спутники, плавно кружащие строго по своим орбитам
    const particles = poGetParticles(seed);
    const omegaMult = 1.0 + mid * 0.35 + high * 0.55;
    const trailSteps = isPreviewBox ? 2 : 3;
    const twoPi = Math.PI * 2;
    for (let i = 0; i < poParticleCount; i++) {
        const p = particles[i];
        p.ang = (p.ang + dt * p.speed * omegaMult) % twoPi;
        const r = ringRadii[p.ring];
        const ang = p.ang;
        const px = cx + Math.cos(ang) * r;
        const py = cy + Math.sin(ang) * r;
        const spSize = p.big ? (isPreviewBox ? 10 : 16) : (isPreviewBox ? 7 : 12);
        const half = spSize >> 1;
        if (px + half + 24 < 0 || px - half - 24 > w || py + half + 24 < 0 || py - half - 24 > h) {
            continue;
        }
        const pRgb = p.accent ? acRgb : baseRgb;
        const pulse = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(t * 2.2 + p.phase));
        const alpha = Math.min(255, Math.round((165 + high * 90) * pulse));
        // Плавный световой шлейф строго по дуге орбиты
        const trailArc = (0.045 + high * 0.09) * (p.speed >= 0 ? -1 : 1);
        let prevX = px;
        let prevY = py;
        for (let tsIdx = 1; tsIdx <= trailSteps; tsIdx++) {
            const frac = tsIdx / trailSteps;
            const tAng = ang + trailArc * frac;
            const tx = cx + Math.cos(tAng) * r;
            const ty = cy + Math.sin(tAng) * r;
            const tAlpha = Math.max(4, Math.round(alpha * 0.42 * (1.0 - frac * 0.85)));
            gr.DrawLine(prevX, prevY, tx, ty, p.big ? 2.0 : 1.4, ((tAlpha << 24) | pRgb) >>> 0);
            prevX = tx;
            prevY = ty;
        }
        const sprite = poGetSparkSprite(spSize, pRgb, p.accent);
        if (alpha > 8) {
            gr.DrawImage(sprite, (px - half) | 0, (py - half) | 0, spSize, spSize, 0, 0, spSize, spSize, 0, alpha);
        }
    }
}
function draw_matte_bg(gr, w, h, theme) {
    if (w <= 0 || h <= 0) return;
    poRender(gr, w, h, theme);
}
function draw_matte_overlay(gr, w, h, theme) {
    if (w <= 0 || h <= 0) return;
    poRender(gr, w, h, theme);
}
function reset_matte_cache() {
    poParticlesCache = null;
    poLastSeed = -1;
    poLastTickMs = 0;
}
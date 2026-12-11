var PANEL_ROLE = "vis";
var _fbRoot = (fb.FoobarPath || "").replace(/\//g, "\\").replace(/\\+$/, "");
include(_fbRoot + "\\Data\\common.js");

window.DefineScript('Visualizer', {
    author: 'JS Panel'
});

/* ============================================================================
НАСТРОЙКИ ЖИВОГО ВИЗУАЛИЗАТОРА — можно менять значения ниже
============================================================================
--- ВЫБОР РЕЖИМА ---
mode              : Какой индикатор показывать:
'spectrum' — сегментный частотный анализатор на всю ширину
'meter'    — пик/RMS-метр со шкалой дБ на всю ширину
'both'     — оба рядом

--- НАСТРОЙКИ СЕГМЕНТНЫХ СТОЛБИКОВ ---
specBarsCount     : Количество столбиков (рекомендуется 12–20).
specSegments      : Количество делений по высоте в каждом столбике (12–16).
specGapX          : Расстояние между столбиками в пикселях.
specGapY          : Зазор между сегментами по вертикали в пикселях.
gainBoost         : Общий размах высоты столбиков (1.0 = стандарт, 1.35 = усиленный).

--- ПИКОВЫЕ ИНДИКАТОРЫ ("ШАПОЧКИ" / PEAK HOLD) ---
showPeakCaps      : true  — показывать зависающие пики над столбиками
false — классические столбики без пиков
peakHoldFrames    : Сколько кадров пик задерживается на вершине перед падением.
peakFallSpeed     : Скорость плавного опускания пика (0.015 — медленно, 0.04 — быстро).

--- ГРАДИЕНТ ЯРКОСТИ СТОЛБИКОВ (ОТ ТЁМНОГО СНИЗУ К СВЕТЛОМУ СВЕРХУ) ---
bottomBrightness  : Яркость самых нижних сегментов от 0.0 до 1.0.
topBrightness     : Яркость самых верхних сегментов от 0.1 до 1.0.
peakHighlight     : Осветление самых верхних пиков к белому от 0.0 до 1.0.

--- НАСТРОЙКИ ПИК-МЕТРА ---
meterBarsCount    : Количество полос пик-метра (2 = L/R RMS, либо 12).
meterBarGap       : Зазор между полосами пик-метра в пикселях.
showDbScale       : Показывать шкалу дБ справа (true / false).
dbTextWidth       : Ширина колонки под подписи "0dB .. -60dB".

--- ЦВЕТА И АНИМАЦИЯ ---
useThemeAccent    : true  — брать цвет столбиков из палитры темы (uiTheme.accent)
false — использовать свой цвет customColor ниже
customColor       : Свой цвет столбиков (если useThemeAccent: false).
fallSpeed         : Скорость плавного падения столбиков (0.06 — медленно, 0.16 — быстро).
fps               : Частота кадров анимации (30 или 45).
============================================================================ */

const VIS_SETTINGS = {
    mode: "spectrum",

    specBarsCount: 12,
    specSegments: 14,
    specGapX: 3,
    specGapY: 2,
    gainBoost: 1.0,

    showPeakCaps: true,
    peakHoldFrames: 12,
    peakFallSpeed: 0.022,

    bottomBrightness: 0.25,
    topBrightness: 1.0,
    peakHighlight: 0.35,

    meterBarsCount: 2,
    meterBarGap: 4,
    showDbScale: true,
    dbTextWidth: 36,

    useThemeAccent: true,
    customColor: 0xFFB0B5BC,
    fallSpeed: 0.095,
    fps: 35
};

function at(arr, idx) {
    if (!arr || idx < 0 || idx >= arr.length)
        return 0;
    return Number(arr.slice(idx, idx + 1).pop()) || 0;
}

// --- ЖИВОЙ АУДИО-ПОТОК ЧЕРЕЗ AUDIOWIZARD ---
let audioWiz = null;
let visDiagStatus = "";

try {
    audioWiz = new ActiveXObject("AudioWizard");
    if (audioWiz && typeof audioWiz.Init === "function") {
        audioWiz.Init(2048);
    }
} catch (e) {
    audioWiz = null;
    visDiagStatus = L("vis_err_ver");
}

// --- БЫСТРЫЙ 256-ТОЧЕЧНЫЙ FFT ДЛЯ ЧАСТОТНЫХ ПОЛОС ---
const FFT_SIZE = 256;
const FFT_HALF = 128;
const fftWindow = new Float32Array(FFT_SIZE);
const fftReal = new Float32Array(FFT_SIZE);
const fftImag = new Float32Array(FFT_SIZE);
const fftMag = new Float32Array(FFT_HALF);
const fftBitRev = new Uint16Array(FFT_SIZE);
const fftCos = new Float32Array(FFT_HALF);
const fftSin = new Float32Array(FFT_HALF);

(function init_fft_tables() {
    for (let i = 0; i < FFT_SIZE; i++) {
        fftWindow[i] = 0.5 * (1.0 - Math.cos((2.0 * Math.PI * i) / (FFT_SIZE - 1)));
        let rev = 0;
        let x = i;
        for (let b = 0; b < 8; b++) {
            rev = (rev << 1) | (x & 1);
            x >>= 1;
        }
        fftBitRev[i] = rev;
    }
    for (let k = 0; k < FFT_HALF; k++) {
        const angle = (-2.0 * Math.PI * k) / FFT_SIZE;
        fftCos[k] = Math.cos(angle);
        fftSin[k] = Math.sin(angle);
    }
})();

function compute_fft_magnitudes(rawSamples) {
    const total = rawSamples ? rawSamples.length : 0;
    if (total < 16)
        return false;

    const pairs = Math.floor(total / 2);
    const step = Math.max(1, Math.floor(pairs / FFT_SIZE));
    const startPair = Math.max(0, pairs - FFT_SIZE * step);

    for (let i = 0; i < FFT_SIZE; i++) {
        const pIdx = startPair + i * step;
        let mono = 0;
        if (pIdx < pairs) {
            const sL = rawSamples[pIdx * 2] || 0;
            const sR = rawSamples[pIdx * 2 + 1] || sL;
            mono = (sL + sR) * 0.5;
        }
        const rev = fftBitRev[i];
        fftReal[rev] = mono * fftWindow[i];
        fftImag[rev] = 0;
    }

    for (let size = 2; size <= FFT_SIZE; size <<= 1) {
        const half = size >> 1;
        const tabStep = FFT_SIZE / size;
        for (let i = 0; i < FFT_SIZE; i += size) {
            for (let j = 0; j < half; j++) {
                const k = j * tabStep;
                const cosA = fftCos[k];
                const sinA = fftSin[k];
                const evenIdx = i + j;
                const oddIdx = evenIdx + half;
                const oRe = fftReal[oddIdx];
                const oIm = fftImag[oddIdx];
                const tRe = oRe * cosA - oIm * sinA;
                const tIm = oRe * sinA + oIm * cosA;
                fftReal[oddIdx] = fftReal[evenIdx] - tRe;
                fftImag[oddIdx] = fftImag[evenIdx] - tIm;
                fftReal[evenIdx] += tRe;
                fftImag[evenIdx] += tIm;
            }
        }
    }

    const invNorm = 2.0 / FFT_SIZE;
    for (let b = 1; b < FFT_HALF; b++) {
        const re = fftReal[b];
        const im = fftImag[b];
        fftMag[b] = Math.sqrt(re * re + im * im) * invNorm;
    }
    return true;
}

function get_gradient_seg_color(baseCol, ratio, alpha) {
    const r0 = (baseCol >> 16) & 0xFF;
    const g0 = (baseCol >> 8) & 0xFF;
    const b0 = baseCol & 0xFF;

    const hl = Math.pow(ratio, 2.2) * Math.max(0, Math.min(1, VIS_SETTINGS.peakHighlight));
    const r = Math.round(r0 + (255 - r0) * hl);
    const g = Math.round(g0 + (255 - g0) * hl);
    const b = Math.round(b0 + (255 - b0) * hl);

    return ((alpha << 24) | (r << 16) | (g << 8) | b) >>> 0;
}

const fontDb = gdi.Font("Segoe UI", 9, 0);

let uiTheme = load_theme();
if (typeof set_active_language === "function") {
    set_active_language(uiTheme.lang || "ru");
}

if (uiTheme.visMode === "spectrum" || uiTheme.visMode === "meter" || uiTheme.visMode === "both") {
    VIS_SETTINGS.mode = uiTheme.visMode;
}

function set_vis_mode(newMode) {
    VIS_SETTINGS.mode = newMode;
    uiTheme.visMode = newMode;
    try {
        utils.WriteTextFile(THEME_FILE, JSON.stringify(uiTheme, null, 2));
    } catch (e) { }
    window.Repaint();
}

let smoothSpec = new Array(VIS_SETTINGS.specBarsCount).fill(0);
let peakSpec = new Array(VIS_SETTINGS.specBarsCount).fill(0);
let peakHoldCounters = new Array(VIS_SETTINGS.specBarsCount).fill(0);
let smoothMeter = new Array(VIS_SETTINGS.meterBarsCount).fill(0);

// Плавный авто-уровень (AGC), чтобы тихие потоки раскачивались, а громкие не залипали в потолок
let agcRefAmp = 0.08;

let visTimer = null;
let visPaused = false;

function db_to_norm(db) {
    if (db <= -60.0 || isNaN(db))
        return 0.0;
    return Math.max(0.0, Math.min(1.0, (db + 60.0) / 60.0));
}

function decay_bars() {
    let moving = false;
    for (let i = 0; i < smoothSpec.length; i++) {
        if (at(smoothSpec, i) > 0.005) {
            smoothSpec[i] = Math.max(0, at(smoothSpec, i) - VIS_SETTINGS.fallSpeed * 0.6);
            moving = true;
        } else {
            smoothSpec[i] = 0;
        }
        if (at(peakSpec, i) > 0.005) {
            peakSpec[i] = Math.max(0, at(peakSpec, i) - VIS_SETTINGS.peakFallSpeed * 1.4);
            moving = true;
        } else {
            peakSpec[i] = 0;
            peakHoldCounters[i] = 0;
        }
    }
    for (let i = 0; i < smoothMeter.length; i++) {
        if (at(smoothMeter, i) > 0.005) {
            smoothMeter[i] = Math.max(0, at(smoothMeter, i) - VIS_SETTINGS.fallSpeed * 0.6);
            moving = true;
        } else {
            smoothMeter[i] = 0;
        }
    }
    return moving;
}

function build_live_frame() {
    if (!audioWiz)
        return null;

    const raw = audioWiz.RawAudioData;
    const dbL = Number(audioWiz.LeftRMS);
    const dbR = Number(audioWiz.RightRMS);

    if ((!raw || raw.length === 0) && dbL <= -99.0 && dbR <= -99.0) {
        return null;
    }

    const barsCount = VIS_SETTINGS.specBarsCount;
    const bands = new Array(barsCount).fill(0);

    if (raw && raw.length >= 16 && compute_fft_magnitudes(raw)) {
        const minBin = 1;
        const maxBin = FFT_HALF - 1;
        const logMin = Math.log(minBin);
        const logMax = Math.log(maxBin);

        const rawBandAmps = new Array(barsCount).fill(0);
        let frameMaxAmp = 0.0001;

        for (let b = 0; b < barsCount; b++) {
            const t0 = b / barsCount;
            const t1 = (b + 1) / barsCount;
            let binStart = Math.floor(Math.exp(logMin + (logMax - logMin) * t0));
            let binEnd = Math.floor(Math.exp(logMin + (logMax - logMin) * t1));
            binStart = Math.max(minBin, Math.min(maxBin, binStart));
            binEnd = Math.max(binStart, Math.min(maxBin, binEnd));

            let sumSq = 0;
            let peakMag = 0;
            let cnt = 0;
            for (let k = binStart; k <= binEnd; k++) {
                const m = fftMag[k];
                sumSq += m * m;
                if (m > peakMag)
                    peakMag = m;
                cnt++;
            }
            const rmsMag = cnt > 0 ? Math.sqrt(sumSq / cnt) : 0;
            const bandEnergy = peakMag * 0.65 + rmsMag * 0.35;
            // Компенсация естественного спада высоких частот (pink-spectrum tilt +18 дБ к верху)
            const normPos = b / Math.max(1, barsCount - 1);
            const freqTilt = Math.pow(1.0 + normPos * 2.2, 2.1);
            const weighted = bandEnergy * freqTilt;
            rawBandAmps[b] = weighted;
            if (weighted > frameMaxAmp) {
                frameMaxAmp = weighted;
            }
        }
        // Обновляем плавный опорный уровень AGC (быстрая атака на пиках, медленный спад в тишине)
        if (frameMaxAmp > 0.001) {
            if (frameMaxAmp > agcRefAmp) {
                agcRefAmp = agcRefAmp + (frameMaxAmp - agcRefAmp) * 0.18;
            } else {
                agcRefAmp = Math.max(0.006, agcRefAmp * 0.992);
            }
        }
        const ref = Math.max(0.006, agcRefAmp * 1.12);
        for (let b = 0; b < barsCount; b++) {
            const wAmp = rawBandAmps[b];
            if (wAmp > 0.00015) {
                // Относительный уровень в дБ относительно текущего опорного уровня трека
                const relDb = 20.0 * (Math.log(wAmp / ref) / Math.LN10);
                // Диапазон от -34 дБ (нижний порог) до +1.5 дБ (пик удара)
                const norm = (relDb + 34.0) / 35.5;
                // Нелинейная кривая делает удары бочки/тарелок более упругими и живыми
                const shaped = norm > 0 ? Math.pow(Math.min(1.0, norm), 1.35) : 0;
                bands[b] = shaped;
            }
        }
    }
    return {
        normL: db_to_norm(dbL),
        normR: db_to_norm(dbR),
        bands: bands
    };
}
let lastIdleBgRepaint = 0;
function update_animation() {
    const isPlaying = fb.IsPlaying && !fb.IsPaused && !visPaused;
    const effInst = (typeof get_cached_effect_inst === "function" && uiTheme)
        ? get_cached_effect_inst(uiTheme.effect, false)
        : null;
    const isBgAnimated = Boolean(effInst && effInst.isAnimated);
    if (!isPlaying) {
        const barsMoving = decay_bars();
        if (barsMoving) {
            window.Repaint();
        } else if (isBgAnimated) {
            const now = Date.now();
            if (now - lastIdleBgRepaint >= 35) {
                lastIdleBgRepaint = now;
                window.Repaint();
            }
        }
        return;
    }
    const boost = VIS_SETTINGS.gainBoost || 1.0;
    const frame = build_live_frame();
    if (!frame) {
        decay_bars();
        window.Repaint();
        return;
    }
    for (let b = 0; b < VIS_SETTINGS.specBarsCount; b++) {
        const rawBand = at(frame.bands, b);
        const target = Math.max(0.0, Math.min(1.0, rawBand * boost));
        const curVal = at(smoothSpec, b);
        if (target >= curVal) {
            smoothSpec[b] = curVal + (target - curVal) * 0.78;
        } else {
            smoothSpec[b] = Math.max(0, curVal - VIS_SETTINGS.fallSpeed);
        }
        const curPeak = at(peakSpec, b);
        const curHold = at(peakHoldCounters, b);
        if (smoothSpec[b] >= curPeak) {
            peakSpec[b] = smoothSpec[b];
            peakHoldCounters[b] = VIS_SETTINGS.peakHoldFrames;
        } else if (curHold > 0) {
            peakHoldCounters[b] = curHold - 1;
        } else {
            peakSpec[b] = Math.max(smoothSpec[b], curPeak - VIS_SETTINGS.peakFallSpeed);
        }
    }
    for (let m = 0; m < VIS_SETTINGS.meterBarsCount; m++) {
        let target = 0;
        if (VIS_SETTINGS.meterBarsCount === 2) {
            target = (m === 0) ? frame.normL : frame.normR;
        } else {
            const bandIdx = Math.min(VIS_SETTINGS.specBarsCount - 1, Math.floor((m / VIS_SETTINGS.meterBarsCount) * VIS_SETTINGS.specBarsCount));
            target = Math.max(0.0, Math.min(1.0, at(frame.bands, bandIdx) * boost));
        }
        const curM = at(smoothMeter, m);
        if (target >= curM) {
            smoothMeter[m] = curM + (target - curM) * 0.78;
        } else {
            smoothMeter[m] = Math.max(0, curM - VIS_SETTINGS.fallSpeed * 0.9);
        }
    }
    window.Repaint();
}
function start_vis_timer() {
    if (visTimer)
        return;
    visTimer = window.SetInterval(update_animation, Math.round(1000 / VIS_SETTINGS.fps));
}
function draw_spectrum(gr, x, y, w, h, col) {
    const bars = VIS_SETTINGS.specBarsCount;
    const segs = VIS_SETTINGS.specSegments;
    const barW = Math.max(2, Math.floor((w - (bars - 1) * VIS_SETTINGS.specGapX) / bars));
    const segH = Math.max(2, Math.floor((h - (segs - 1) * VIS_SETTINGS.specGapY) / segs));
    const totalW = bars * barW + (bars - 1) * VIS_SETTINGS.specGapX;
    const startX = x + Math.floor((w - totalW) / 2);
    const minBr = Math.max(0.0, Math.min(1.0, VIS_SETTINGS.bottomBrightness));
    const maxBr = Math.max(minBr, Math.min(1.0, VIS_SETTINGS.topBrightness));
    for (let i = 0; i < bars; i++) {
        const bx = startX + i * (barW + VIS_SETTINGS.specGapX);
        const val = at(smoothSpec, i);
        const pkVal = at(peakSpec, i);
        const activeSegs = Math.round(val * segs);
        const peakSegIdx = VIS_SETTINGS.showPeakCaps
            ? Math.min(segs - 1, Math.round(pkVal * segs) - 1)
            : -1;
        for (let s = 0; s < segs; s++) {
            const sy = y + h - (s + 1) * segH - s * VIS_SETTINGS.specGapY;
            if (sy < y)
                break;
            if (s < activeSegs) {
                const ratio = segs > 1 ? s / (segs - 1) : 1.0;
                const brightness = minBr + ratio * (maxBr - minBr);
                const alpha = Math.round(brightness * 255);
                const segCol = get_gradient_seg_color(col, ratio, alpha);
                gr.FillSolidRect(bx, sy, barW, segH, segCol);
            } else if (VIS_SETTINGS.showPeakCaps && s === peakSegIdx && pkVal > 0.03) {
                const ratio = segs > 1 ? s / (segs - 1) : 1.0;
                const capCol = get_gradient_seg_color(col, Math.min(1.0, ratio + 0.25), 245);
                gr.FillSolidRect(bx, sy, barW, segH, capCol);
            }
        }
    }
}
function draw_meter(gr, x, y, w, h, col) {
    const dbW = VIS_SETTINGS.showDbScale ? VIS_SETTINGS.dbTextWidth : 0;
    const meterW = Math.max(10, w - dbW);
    const dbLabels = new Array("0dB", "-10dB", "-20dB", "-30dB", "-40dB", "-50dB", "-60dB");
    for (let d = 0; d < dbLabels.length; d++) {
        const ratio = d / (dbLabels.length - 1);
        const ly = Math.round(y + ratio * (h - 2));
        gr.FillSolidRect(x, ly, meterW + (VIS_SETTINGS.showDbScale ? 4 : 0), 1, RGBA(255, 255, 255, 38));
        if (VIS_SETTINGS.showDbScale) {
            const lbl = String(dbLabels.slice(d, d + 1).pop());
            gr.GdiDrawText(lbl, fontDb, RGBA(255, 255, 255, 145),
                x + meterW + 4, ly - 7, dbW - 4, 14, DT_LEFT | DT_VCENTER | DT_SINGLELINE);
        }
    }
    const bars = VIS_SETTINGS.meterBarsCount;
    const barW = Math.max(2, Math.floor((meterW - (bars - 1) * VIS_SETTINGS.meterBarGap) / bars));
    const minAlpha = Math.round(Math.max(0.05, Math.min(1.0, VIS_SETTINGS.bottomBrightness)) * 255);
    const maxAlpha = Math.round(Math.max(0.1, Math.min(1.0, VIS_SETTINGS.topBrightness)) * 255);
    for (let m = 0; m < bars; m++) {
        const bx = x + m * (barW + VIS_SETTINGS.meterBarGap);
        const bh = Math.round(at(smoothMeter, m) * h);
        if (bh > 0) {
            const by = y + h - bh;
            const topCol = get_gradient_seg_color(col, 1.0, maxAlpha);
            const botCol = ((minAlpha << 24) | (col & 0x00FFFFFF)) >>> 0;
            gr.FillGradRect(bx, by, barW, bh, 90, topCol, botCol);
            gr.DrawRect(bx, by, barW - 1, bh - 1, 1, RGBA(255, 255, 255, 90));
        }
    }
}
function on_paint(gr) {
    const w = window.Width,
        h = window.Height;
    if (w <= 0 || h <= 0)
        return;
    draw_matte_bg(gr, w, h, uiTheme);
    const pad = 6;
    const innerW = Math.max(10, w - pad * 2);
    const innerH = Math.max(10, h - pad * 2);
    const activeCol = VIS_SETTINGS.useThemeAccent ? uiTheme.accent : VIS_SETTINGS.customColor;
    if (VIS_SETTINGS.mode === "spectrum") {
        draw_spectrum(gr, pad, pad, innerW, innerH, activeCol);
    } else if (VIS_SETTINGS.mode === "meter") {
        draw_meter(gr, pad, pad, innerW, innerH, activeCol);
    } else {
        const splitX = Math.round(w * 0.45);
        gr.FillSolidRect(splitX, 0, 2, h, RGBA(255, 255, 255, 35));
        draw_spectrum(gr, pad, pad, Math.max(10, splitX - pad * 2), innerH, activeCol);
        draw_meter(gr, splitX + 2 + pad, pad, Math.max(10, w - splitX - 2 - pad * 2), innerH, activeCol);
    }
    if (visPaused) {
        gr.FillSolidRect(w - 14, 6, 2, 8, RGBA(255, 255, 255, 130));
        gr.FillSolidRect(w - 10, 6, 2, 8, RGBA(255, 255, 255, 130));
    }
    if (fb.IsPlaying && !fb.IsPaused && visDiagStatus) {
        gr.GdiDrawText(visDiagStatus, fontDb, RGBA(255, 255, 255, 110), 6, 4, w - 12, 16, DT_LEFT | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
    }
}
function on_mouse_lbtn_down(x, y) {
    visPaused = !visPaused;
    window.Repaint();
}
function on_mouse_rbtn_up(x, y) {
    if (utils.IsKeyPressed(VK_SHIFT))
        return false;
    const menu = window.CreatePopupMenu();
    menu.AppendMenuItem(VIS_SETTINGS.mode === "spectrum" ? 0x0008 : 0, 1, L("vis_spectrum"));
    menu.AppendMenuItem(VIS_SETTINGS.mode === "meter" ? 0x0008 : 0, 2, L("vis_meter"));
    menu.AppendMenuItem(VIS_SETTINGS.mode === "both" ? 0x0008 : 0, 3, L("vis_both"));
    const idx = menu.TrackPopupMenu(x, y);
    if (idx === 1) {
        set_vis_mode("spectrum");
    } else if (idx === 2) {
        set_vis_mode("meter");
    } else if (idx === 3) {
        set_vis_mode("both");
    }
    return true;
}
function on_notify_data(name, info) {
    if (handle_panel_geom_notify(name, info))
        return;
    if (name === "ui_theme_changed") {
        try {
            const parsed = JSON.parse(info);
            uiTheme = Object.assign(uiTheme, parsed);
            if (parsed._forceReloadEffect && typeof invalidate_effect_cache === "function") {
                invalidate_effect_cache(uiTheme.effect);
                delete uiTheme._forceReloadEffect;
            }
            if (uiTheme.visMode === "spectrum" || uiTheme.visMode === "meter" || uiTheme.visMode === "both") {
                VIS_SETTINGS.mode = uiTheme.visMode;
            }
            if (typeof set_active_language === "function" && uiTheme.lang) {
                set_active_language(uiTheme.lang);
            }
            reset_matte_cache();
            if (typeof bgCache !== "undefined")
                bgCache = null;
            window.Repaint();
        } catch (e) { }
    }
}
function on_playback_new_track() {
    agcRefAmp = 0.08;
    start_vis_timer();
}
function on_playback_pause(state) {
    window.Repaint();
}
function on_playback_stop(reason) {
    window.Repaint();
}

function on_drag_enter(action) {
    action.Effect = 0;
}

function on_drag_over(action) {
    action.Effect = 0;
}


function on_size() {
    get_panel_global_pos();
    window.Repaint();
}
function on_key_down(vk) {
    if (vk === VK_SPACE) {
        if (fb.IsPlaying)
            fb.PlayOrPause();
        else
            fb.Play();
        window.Repaint();
        return true;
    }
    if (vk === VK_RETURN) {
        const playing = plman.GetPlayingItemLocation();
        if (fb.IsPlaying && playing.IsValid && plman.ActivePlaylist !== playing.PlaylistIndex) {
            plman.ActivePlaylist = playing.PlaylistIndex;
        }
        window.NotifyOthers("scroll_to_playing", "");
        return true;
    }
    return false;
}
start_vis_timer();
function on_script_unload() {
    if (visTimer) {
        window.ClearInterval(visTimer);
        visTimer = null;
    }
    if (fontDb) {
        try {
            fontDb.Dispose();
        } catch (e) { }
    }
    audioWiz = null;
    reset_matte_cache(true);
}
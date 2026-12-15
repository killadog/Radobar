var PANEL_ROLE = "vis";
var _bsChar = String.fromCharCode(92);
var _fbRoot = (fb.FoobarPath || "").split("/").join(_bsChar).replace(/\\+$/, "");
include(_fbRoot + _bsChar + "Data" + _bsChar + "common.js");

window.DefineScript('Visualizer', {
    author: 'JS Panel'
});

/* ============================================================================
НАСТРОЙКИ ЖИВОГО ВИЗУАЛИЗАТОРА — можно менять значения ниже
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
    fallSpeed: 0.135,
    fps: 25
};

function at(arr, idx) {
    if (!arr || idx < 0 || idx >= arr.length)
        return 0;
    return Number(arr.slice(idx, idx + 1).pop()) || 0;
}

let audioWiz = null;
let visDiagStatus = "";

try {
    audioWiz = new ActiveXObject("AudioWizard");
    if (audioWiz && typeof audioWiz.Init === "function") {
        audioWiz.Init(1024);
    }
} catch (e) {
    audioWiz = null;
    visDiagStatus = L("vis_err_ver");
}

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
            const sL = rawSamples.at(pIdx * 2) ?? 0;
            const sR = rawSamples.at(pIdx * 2 + 1) ?? sL;
            mono = (sL + sR) * 0.5;
        }
        const rev = fftBitRev.at(i);
        fftReal[rev] = mono * fftWindow.at(i);
        fftImag[rev] = 0;
    }

    for (let size = 2; size <= FFT_SIZE; size <<= 1) {
        const half = size >> 1;
        const tabStep = FFT_SIZE / size;
        for (let i = 0; i < FFT_SIZE; i += size) {
            for (let j = 0; j < half; j++) {
                const k = j * tabStep;
                const cosA = fftCos.at(k);
                const sinA = fftSin.at(k);
                const evenIdx = i + j;
                const oddIdx = evenIdx + half;
                const oRe = fftReal.at(oddIdx);
                const oIm = fftImag.at(oddIdx);
                const tRe = oRe * cosA - oIm * sinA;
                const tIm = oRe * sinA + oIm * cosA;
                fftReal[oddIdx] = fftReal.at(evenIdx) - tRe;
                fftImag[oddIdx] = fftImag.at(evenIdx) - tIm;
                fftReal[evenIdx] += tRe;
                fftImag[evenIdx] += tIm;
            }
        }
    }

    const invNorm = 2.0 / FFT_SIZE;
    for (let b = 1; b < FFT_HALF; b++) {
        const re = fftReal.at(b);
        const im = fftImag.at(b);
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

let cachedBarBmp = null;
let cachedBarKey = "";

function clear_vis_bar_cache() {
    if (cachedBarBmp && typeof cachedBarBmp.Dispose === "function") {
        try {
            cachedBarBmp.Dispose();
        } catch (e) { }
    }
    cachedBarBmp = null;
    cachedBarKey = "";
}

const visPauseCircleCache = {};
function clear_vis_pause_cache() {
    for (const k in visPauseCircleCache) {
        if (Object.prototype.hasOwnProperty.call(visPauseCircleCache, k)) {
            const bmp = Object.getOwnPropertyDescriptor(visPauseCircleCache, k).value;
            if (bmp && typeof bmp.Dispose === "function") {
                try {
                    bmp.Dispose();
                } catch (e) { }
            }
            Reflect.deleteProperty(visPauseCircleCache, k);
        }
    }
}

function get_vis_pause_circle(size, bgCol, borderCol) {
    const key = size + "_" + (bgCol >>> 0) + "_" + (borderCol >>> 0);
    let cached = Object.prototype.hasOwnProperty.call(visPauseCircleCache, key)
        ? Object.getOwnPropertyDescriptor(visPauseCircleCache, key).value
        : null;
    if (!cached) {
        const scale = 4;
        const big = size * scale;
        const bmp = gdi.CreateImage(big, big);
        const g = bmp.GetGraphics();
        g.SetSmoothingMode(4);
        const shift = -2;
        const bw = 1.5 * scale;
        const outerD = big - 4;
        g.FillEllipse(2 + shift, 2 + shift, outerD, outerD, borderCol);
        const innerD = outerD - bw * 2;
        if (innerD > 0) {
            g.FillEllipse(2 + bw + shift, 2 + bw + shift, innerD, innerD, bgCol);
        }
        bmp.ReleaseGraphics(g);
        Object.defineProperty(visPauseCircleCache, key, {
            value: bmp,
            writable: true,
            enumerable: true,
            configurable: true
        });
        cached = bmp;
    }
    return cached;
}

function blend_vis_col(c1, c2, t) {
    if (t <= 0.01)
        return c1;
    if (t >= 0.99)
        return c2;
    const a1 = (c1 >>> 24) & 0xFF, r1 = (c1 >>> 16) & 0xFF, g1 = (c1 >>> 8) & 0xFF, b1 = c1 & 0xFF;
    const a2 = (c2 >>> 24) & 0xFF, r2 = (c2 >>> 16) & 0xFF, g2 = (c2 >>> 8) & 0xFF, b2 = c2 & 0xFF;
    return (((Math.round(a1 + (a2 - a1) * t) << 24) |
        (Math.round(r1 + (r2 - r1) * t) << 16) |
        (Math.round(g1 + (g2 - g1) * t) << 8) |
        Math.round(b1 + (b2 - b1) * t)) >>> 0);
}

let visPauseHover = false;
let visPausePressed = false;
let visPauseHoverT = 0.0;
let visPauseAnimTimer = null;

function ensure_vis_pause_anim() {
    if (visPauseAnimTimer)
        return;
    visPauseAnimTimer = window.SetInterval(function () {
        const target = visPauseHover ? 1.0 : 0.0;
        const diff = target - visPauseHoverT;
        if (Math.abs(diff) <= 0.14) {
            visPauseHoverT = target;
            window.ClearInterval(visPauseAnimTimer);
            visPauseAnimTimer = null;
        } else {
            visPauseHoverT += diff > 0 ? 0.14 : -0.14;
        }
        window.Repaint();
    }, 16);
}

function get_vis_pause_rect(w, h) {
    const rowH = Math.floor((h - 14) / 3);
    const baseD3 = Math.max(22, Math.min(32, rowH - 6));
    const size = Math.max(18, Math.round(baseD3 * 0.75));
    const y = 5 + Math.floor((rowH - size) / 2);
    const x = w - size - 6;
    return {
        x: x,
        y: y,
        w: size,
        h: size,
        cx: x + size / 2,
        cy: y + size / 2,
        r: size / 2
    };
}

function hit_vis_pause_btn(x, y) {
    if (!visPaused)
        return false;
    const b = get_vis_pause_rect(window.Width, window.Height);
    const dx = x - b.cx;
    const dy = y - b.cy;
    return (dx * dx + dy * dy <= b.r * b.r);
}


function get_cached_spectrum_bar(barW, h, segs, segH, gapY, col) {
    const key = barW + "x" + h + "_" + segs + "_" + segH + "_" + gapY + "_" + (col >>> 0);
    if (cachedBarBmp && cachedBarKey === key) {
        return cachedBarBmp;
    }
    clear_vis_bar_cache();
    cachedBarKey = key;

    const bmp = gdi.CreateImage(barW, h);
    const g = bmp.GetGraphics();
    const minBr = Math.max(0.0, Math.min(1.0, VIS_SETTINGS.bottomBrightness));
    const maxBr = Math.max(minBr, Math.min(1.0, VIS_SETTINGS.topBrightness));

    for (let s = 0; s < segs; s++) {
        const sy = h - (s + 1) * segH - s * gapY;
        if (sy < 0)
            break;
        const ratio = segs > 1 ? s / (segs - 1) : 1.0;
        const brightness = minBr + ratio * (maxBr - minBr);
        const alpha = Math.round(brightness * 255);
        const segCol = get_gradient_seg_color(col, ratio, alpha);
        g.FillSolidRect(0, sy, barW, segH, segCol);
    }

    bmp.ReleaseGraphics(g);
    cachedBarBmp = bmp;
    return bmp;
}

const fontDb = gdi.Font("Segoe UI", 9, 0);

let uiTheme = load_theme();
if (typeof set_active_language === "function") {
    set_active_language(uiTheme.lang || "en");
}
let isModalOpenInPlaylist = false;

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
const bandBinRanges = new Array();
let bandBinCount = 0;
function ensure_band_bins(barsCount) {
    if (bandBinCount === barsCount && bandBinRanges.length === barsCount)
        return;
    bandBinCount = barsCount;
    bandBinRanges.length = 0;
    const minBin = 1;
    const maxBin = FFT_HALF - 1;
    const logMin = Math.log(minBin);
    const logMax = Math.log(maxBin);
    for (let b = 0; b < barsCount; b++) {
        const t0 = b / barsCount;
        const t1 = (b + 1) / barsCount;
        let binStart = Math.floor(Math.exp(logMin + (logMax - logMin) * t0));
        let binEnd = Math.floor(Math.exp(logMin + (logMax - logMin) * t1));
        binStart = Math.max(minBin, Math.min(maxBin, binStart));
        binEnd = Math.max(binStart, Math.min(maxBin, binEnd));
        const normPos = b / Math.max(1, barsCount - 1);
        const freqTilt = Math.pow(1.0 + normPos * 2.2, 2.1);
        bandBinRanges.push({
            s: binStart,
            e: binEnd,
            tilt: freqTilt
        });
    }
}
const rawBandAmpsBuf = new Float32Array(32);
const bandsNormBuf = new Float32Array(32);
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
    ensure_band_bins(barsCount);
    for (let b = 0; b < barsCount; b++) {
        bandsNormBuf[b] = 0;
    }
    if (raw && raw.length >= 16 && compute_fft_magnitudes(raw)) {
        let frameMaxAmp = 0.0001;
        for (let b = 0; b < barsCount; b++) {
            const br = bandBinRanges.at(b);
            let sumSq = 0;
            let peakMag = 0;
            let cnt = 0;
            for (let k = br.s; k <= br.e; k++) {
                const m = fftMag.at(k);
                sumSq += m * m;
                if (m > peakMag)
                    peakMag = m;
                cnt++;
            }
            const rmsMag = cnt > 0 ? Math.sqrt(sumSq / cnt) : 0;
            const bandEnergy = peakMag * 0.65 + rmsMag * 0.35;
            const weighted = bandEnergy * br.tilt;
            rawBandAmpsBuf[b] = weighted;
            if (weighted > frameMaxAmp) {
                frameMaxAmp = weighted;
            }
        }
        if (frameMaxAmp > 0.001) {
            if (frameMaxAmp > agcRefAmp) {
                agcRefAmp = agcRefAmp + (frameMaxAmp - agcRefAmp) * 0.18;
            } else {
                agcRefAmp = Math.max(0.006, agcRefAmp * 0.992);
            }
        }
        const ref = Math.max(0.006, agcRefAmp * 1.12);
        for (let b = 0; b < barsCount; b++) {
            const wAmp = rawBandAmpsBuf.at(b);
            if (wAmp > 0.00015) {
                const relDb = 20.0 * (Math.log(wAmp / ref) / Math.LN10);
                const norm = (relDb + 34.0) / 35.5;
                bandsNormBuf[b] = norm > 0 ? Math.pow(Math.min(1.0, norm), 1.35) : 0;
            }
        }
    }
    return {
        normL: db_to_norm(dbL),
        normR: db_to_norm(dbR),
        bands: bandsNormBuf
    };
}

let lastBgMasterTickMs = 0;
let bgMasterFrameSeq = 0;
let lastBandsNotifyMs = 0;
let lastVisUpdateMs = 0;

function is_vis_timer_needed() {
    const audioPlaying = fb.IsPlaying && !fb.IsPaused;
    const visActive = audioPlaying && !visPaused;
    if (visActive)
        return true;
    const effInst = (typeof get_cached_effect_inst === "function" && uiTheme)
        ? get_cached_effect_inst(uiTheme.effect, false)
        : null;
    return Boolean(effInst && effInst.isAnimated);
}

function update_animation() {
    if (typeof window !== "undefined" && !window.IsVisible) {
        return;
    }
    const now = Date.now();
    lastVisUpdateMs = now;
    const audioPlaying = fb.IsPlaying && !fb.IsPaused;
    const visActive = audioPlaying && !visPaused;
    const effInst = (typeof get_cached_effect_inst === "function" && uiTheme)
        ? get_cached_effect_inst(uiTheme.effect, false)
        : null;
    const isBgAnimated = Boolean(effInst && effInst.isAnimated);
    const frame = audioPlaying ? build_live_frame() : null;

    if (isBgAnimated) {
        const bgInterval = audioPlaying ? 85 : 65;
        if (now - lastBgMasterTickMs >= bgInterval) {
            lastBgMasterTickMs = now;
            bgMasterFrameSeq++;
            if (frame) {
                const bLow = (frame.bands.at(0) + frame.bands.at(1) + frame.bands.at(2)) / 3.0;
                const bMid = (frame.bands.at(4) + frame.bands.at(5) + frame.bands.at(6) + frame.bands.at(7)) / 4.0;
                const bHigh = (frame.bands.at(9) + frame.bands.at(10) + frame.bands.at(11)) / 3.0;
                window.NotifyOthers("live_audio_bands", bLow.toFixed(3) + "|" + bMid.toFixed(3) + "|" + bHigh.toFixed(3));
            } else if (now - lastBandsNotifyMs >= 200) {
                lastBandsNotifyMs = now;
                window.NotifyOthers("live_audio_bands", "0|0|0");
            }
            window.NotifyOthers("bg_master_tick", String(bgMasterFrameSeq));
        }
    }

    if (!visActive) {
        const barsMoving = decay_bars();
        if (barsMoving) {
            window.Repaint();
        } else if (!isBgAnimated && visTimer) {
            window.ClearInterval(visTimer);
            visTimer = null;
        }
        return;
    }
    const boost = VIS_SETTINGS.gainBoost || 1.0;
    if (!frame) {
        decay_bars();
        window.Repaint();
        return;
    }
    for (let b = 0; b < VIS_SETTINGS.specBarsCount; b++) {
        const rawBand = frame.bands.at(b) || 0;
        const target = Math.max(0.0, Math.min(1.0, rawBand * boost));
        const curVal = at(smoothSpec, b);
        if (target >= curVal) {
            smoothSpec[b] = curVal + (target - curVal) * 0.78;
        } else {
            smoothSpec[b] = Math.max(0, curVal - VIS_SETTINGS.fallSpeed);
        }
        const curPeak = at(peakSpec, b);
        const curHold = at(peakHoldCounters, b);
        if (smoothSpec.at(b) >= curPeak) {
            peakSpec[b] = smoothSpec.at(b);
            peakHoldCounters[b] = VIS_SETTINGS.peakHoldFrames;
        } else if (curHold > 0) {
            peakHoldCounters[b] = curHold - 1;
        } else {
            peakSpec[b] = Math.max(smoothSpec.at(b), curPeak - VIS_SETTINGS.peakFallSpeed);
        }
    }
    for (let m = 0; m < VIS_SETTINGS.meterBarsCount; m++) {
        let target = 0;
        if (VIS_SETTINGS.meterBarsCount === 2) {
            target = (m === 0) ? frame.normL : frame.normR;
        } else {
            const bandIdx = Math.min(VIS_SETTINGS.specBarsCount - 1, Math.floor((m / VIS_SETTINGS.meterBarsCount) * VIS_SETTINGS.specBarsCount));
            target = Math.max(0.0, Math.min(1.0, (frame.bands.at(bandIdx) || 0) * boost));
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
    const gapY = VIS_SETTINGS.specGapY;
    const barW = Math.max(2, Math.floor((w - (bars - 1) * VIS_SETTINGS.specGapX) / bars));
    const segH = Math.max(2, Math.floor((h - (segs - 1) * gapY) / segs));
    const totalW = bars * barW + (bars - 1) * VIS_SETTINGS.specGapX;
    const startX = x + Math.floor((w - totalW) / 2);
    const barBmp = get_cached_spectrum_bar(barW, h, segs, segH, gapY, col);
    for (let i = 0; i < bars; i++) {
        const bx = startX + i * (barW + VIS_SETTINGS.specGapX);
        const val = at(smoothSpec, i);
        const pkVal = at(peakSpec, i);
        const litH = Math.min(h, Math.round(val * h));
        if (litH > 0 && barBmp) {
            const srcY = h - litH;
            gr.DrawImage(barBmp, bx, y + srcY, barW, litH, 0, srcY, barW, litH);
        }
        if (VIS_SETTINGS.showPeakCaps && pkVal > 0.03) {
            const peakY = y + h - Math.min(h, Math.round(pkVal * h));
            const capY = Math.max(y, Math.min(y + h - segH, peakY));
            if (capY < y + h - litH - 1) {
                const capCol = get_gradient_seg_color(col, Math.min(1.0, pkVal + 0.25), 245);
                gr.FillSolidRect(bx, capY, barW, segH, capCol);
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
    if (typeof dbg_paint_start === "function") dbg_paint_start();
    const w = window.Width,
        h = window.Height;
    if (w <= 0 || h <= 0) {
        if (typeof dbg_paint_end === "function") dbg_paint_end();
        return;
    }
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
        const b = get_vis_pause_rect(w, h);
        const pScale = visPausePressed ? 0.90 : 1.0;
        const t = visPauseHoverT * (visPausePressed ? 0.65 : 1.0);
        const bw = Math.round(b.w * pScale);
        const bh = Math.round(b.h * pScale);
        const bx = b.x + Math.floor((b.w - bw) / 2);
        const by = b.y + Math.floor((b.h - bh) / 2) + (visPausePressed ? 1 : 0);

        const bgCol = blend_vis_col(0xFF343840, 0xFFD8DCE3, t);
        gr.SetInterpolationMode(7);
        const cBmp = get_vis_pause_circle(bw, bgCol, uiTheme.accent);
        gr.DrawImage(cBmp, bx, by, bw, bh, 0, 0, cBmp.Width, cBmp.Height);

        const barCol = blend_vis_col(0xFFC4C8D0, 0xFF1E2024, t);
        const barW = 2;
        const barH = 8;
        const gap = 3;
        const totalBarsW = barW * 2 + gap;
        const barsX = bx + Math.floor((bw - totalBarsW) / 2);
        const barsY = by + Math.floor((bh - barH) / 2);
        gr.FillSolidRect(barsX, barsY, barW, barH, barCol);
        gr.FillSolidRect(barsX + barW + gap, barsY, barW, barH, barCol);
    }
    if (fb.IsPlaying && !fb.IsPaused && visDiagStatus) {
        gr.GdiDrawText(visDiagStatus, fontDb, RGBA(255, 255, 255, 110), 6, 4, w - 12, 16, DT_LEFT | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
    }
    if (typeof dbg_paint_end === "function") dbg_paint_end();
}
function on_mouse_lbtn_down(x, y) {
    if (hit_vis_pause_btn(x, y)) {
        visPausePressed = true;
        window.Repaint();
        return;
    }
    visPaused = !visPaused;
    if (!visPaused) {
        visPauseHover = false;
        visPausePressed = false;
        visPauseHoverT = 0.0;
        start_vis_timer();
    }
    window.Repaint();
}
function on_mouse_move(x, y) {
    const overBtn = hit_vis_pause_btn(x, y);
    if (visPausePressed && !overBtn) {
        visPausePressed = false;
        window.Repaint();
    }
    if (overBtn !== visPauseHover) {
        visPauseHover = overBtn;
        ensure_vis_pause_anim();
    }
}
function on_mouse_lbtn_up(x, y) {
    if (visPausePressed) {
        const wasOver = hit_vis_pause_btn(x, y);
        visPausePressed = false;
        if (wasOver) {
            visPaused = false;
            visPauseHover = false;
            visPauseHoverT = 0.0;
            start_vis_timer();
        }
        window.Repaint();
    }
}

function on_mouse_leave() {
    if (visPauseHover) {
        visPauseHover = false;
        ensure_vis_pause_anim();
    }
    visPausePressed = false;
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
    if (name === "vis_starve_kick") {
        if (typeof dbg_count_notify === "function") {
            dbg_count_notify();
        }
        if ((Date.now() - lastVisUpdateMs) >= 45 && is_vis_timer_needed()) {
            update_animation();
        }
        return;
    }
    if (handle_panel_geom_notify(name, info))
        return;


    if (name === "modal_closed") {
        isModalOpenInPlaylist = false;
        return;
    }
    if (name === "modal_opened" || name === "open_theme_presets" || name === "open_font_settings" || name === "open_effect_settings" || name === "open_input_dialog" || name === "open_confirm_dialog") {
        isModalOpenInPlaylist = true;
        return;
    }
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
            clear_vis_bar_cache();
            clear_vis_pause_cache();
            reset_matte_cache();
            if (is_vis_timer_needed()) {
                start_vis_timer();
            }
            window.Repaint();
        } catch (e) { }
    }
}
function on_playback_new_track() {
    agcRefAmp = 0.08;
    if (is_vis_timer_needed()) {
        start_vis_timer();
    }
}
function on_playback_pause(state) {
    if (!state) {
        start_vis_timer();
    }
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
    clear_vis_bar_cache();
    window.Repaint();
}

function on_char(code) {
    if (forward_modal_char(code, isModalOpenInPlaylist))
        return true;
}

function on_key_down(vk) {
    if (forward_modal_keydown(vk, isModalOpenInPlaylist))
        return true;
    return handle_common_keydown(vk);
}


function on_focus(is_focused) {
    if (is_focused && is_vis_timer_needed()) {
        start_vis_timer();
        window.Repaint();
    }
}

if (is_vis_timer_needed()) {
    start_vis_timer();
}

function on_script_unload() {
    if (visTimer) {
        window.ClearInterval(visTimer);
        visTimer = null;
    }
    if (visPauseAnimTimer) {
        window.ClearInterval(visPauseAnimTimer);
        visPauseAnimTimer = null;
    }
    clear_vis_bar_cache();
    clear_vis_pause_cache();
    audioWiz = null;
    reset_matte_cache(true);
}
var PANEL_ROLE = "vis";
var _fbRoot = (fb.FoobarPath || "").replace(/\//g, "\\").replace(/\\+$/, "");
include(_fbRoot + "\\Data\\common.js");

window.DefineScript('Visualizer', {
    author: 'JS Panel'
});

/* ============================================================================
НАСТРОЙКИ УМНОГО ВИЗУАЛИЗАТОРА — можно менять значения ниже
============================================================================
--- ВЫБОР РЕЖИМА ---
mode              : Какой индикатор показывать:
'spectrum' — сегментная бегущая волна на всю ширину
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
meterBarsCount    : Количество полос пик-метра (2 = Peak и RMS, либо 12).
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
    gainBoost: 1.05,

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
    fallSpeed: 0.085,
    fps: 35
};

function at(arr, idx) {
    if (!arr || idx < 0 || idx >= arr.length)
        return 0;
    return Number(arr.slice(idx, idx + 1).pop()) || 0;
}

// --- ЗАГРУЗКА WAVEFORM (PEAKS + RMS) ДЛЯ ТЕКУЩЕГО ТРЕКА ---
let waveData = null;
let waveToken = 0;
let waveDiagStatus = "";
let isStreamMode = false;

function request_track_waveform() {
    const token = ++waveToken;
    waveData = null;
    waveDiagStatus = "";
    isStreamMode = false;

    const h = fb.GetNowPlaying();
    if (!h)
        return;

    const len = fb.PlaybackLength;
    const rawPath = String(h.Path || "").toLowerCase();
    if (len <= 0 || rawPath.indexOf("http://") === 0 || rawPath.indexOf("https://") === 0) {
        isStreamMode = true;
        return;
    }

    if (typeof utils === "undefined" || typeof utils.GetWaveformAsync !== "function") {
        waveDiagStatus = L("vis_err_ver");
        return;
    }

    const points = Math.max(400, Math.min(5000, Math.round(len * 20)));
    utils.GetWaveformAsync(h, points).then(function (w) {
        if (token !== waveToken)
            return;
        if (w && w.peaks && w.peaks.length > 0) {
            waveData = w;
            waveDiagStatus = "";
        } else {
            waveDiagStatus = L("vis_err_no_wave");
        }
        window.Repaint();
    }, function (err) {
        if (token !== waveToken)
            return;
        waveDiagStatus = err && err.message ? String(err.message) : L("vis_err_analysis");
        window.Repaint();
    });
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

let visTimer = null;
let visPaused = false;
let streamPhase = 0;

function linear_to_db_norm(amp) {
    if (amp <= 0.0005)
        return 0.0;
    const db = 20.0 * (Math.log(amp) / Math.LN10);
    return Math.max(0.0, Math.min(1.0, (db + 54.0) / 54.0));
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

function build_current_frame() {
    const barsCount = VIS_SETTINGS.specBarsCount;
    const bands = new Array(barsCount);

    if (waveData && waveData.peaks && waveData.peaks.length > 0 && fb.PlaybackLength > 0) {
        const total = waveData.peaks.length;
        const ratio = Math.max(0, Math.min(1, fb.PlaybackTime / fb.PlaybackLength));
        const curIdx = Math.min(total - 1, Math.floor(ratio * total));
        const prevIdx = Math.max(0, curIdx - 1);

        const curPeak = at(waveData.peaks, curIdx);
        const prevPeak = at(waveData.peaks, prevIdx);
        const curRms = waveData.rms ? at(waveData.rms, curIdx) : curPeak * 0.72;

        // Локальный уровень за ~1.5 сек (30 отсчётов), чтобы выделять каждый удар даже на плотном мастеринге
        let sumRms = 0;
        let cnt = 0;
        const winStart = Math.max(0, curIdx - 25);
        const winEnd = Math.min(total - 1, curIdx + 5);
        for (let k = winStart; k <= winEnd; k++) {
            sumRms += waveData.rms ? at(waveData.rms, k) : at(waveData.peaks, k) * 0.72;
            cnt++;
        }
        const localAvg = cnt > 0 ? (sumRms / cnt) : curRms;

        // Импульс бочки: превышение текущего RMS над локальным фоном + резкий фронт пика
        const punchRms = Math.max(0, curRms - localAvg * 0.82) * 3.4;
        const punchPeak = Math.max(0, curPeak - prevPeak) * 2.6;
        const kick = Math.min(1.0, Math.pow(Math.min(1.0, punchRms + punchPeak * 0.65), 1.35));

        // Базовая плотность (сжатая по квадрату, чтобы в паузах столбики опускались)
        const baseLevel = Math.pow(curRms, 2.2) * 0.65;

        // Верха: быстрые скачки пиков (хэты/перкуссия)
        const hiHat = Math.min(1.0, Math.pow(Math.min(1.0, Math.abs(curPeak - prevPeak) * 2.8), 1.4));

        for (let b = 0; b < barsCount; b++) {
            const pos = barsCount > 1 ? b / (barsCount - 1) : 0;
            let val = 0;
            if (pos < 0.35) {
                // Левая зона — чёткий кач бочки
                const k = pos / 0.35;
                val = baseLevel * 0.55 + kick * (1.05 - 0.20 * k);
            } else if (pos < 0.72) {
                // Середина — снейр / вокал / синтезатор
                const k = (pos - 0.35) / 0.37;
                val = baseLevel * 0.45 + kick * (0.55 - 0.25 * k) + hiHat * (0.25 + 0.25 * k);
            } else {
                // Правая зона — тарелки и перкуссия
                const k = (pos - 0.72) / 0.28;
                val = baseLevel * 0.25 + hiHat * (0.75 - 0.15 * k);
            }
            const mod = 0.82 + 0.18 * Math.sin(b * 2.4 + curIdx * 0.55);
            bands[b] = Math.max(0.0, Math.min(1.0, val * mod));
        }

        // Для пик-метра справа также усиливаем динамику удара
        const meterPeak = Math.min(1.0, Math.pow(curPeak, 1.8) * 0.55 + kick * 0.55);
        const meterRms = Math.min(1.0, Math.pow(curRms, 2.0) * 0.75 + kick * 0.25);

        return {
            peakL: meterPeak,
            peakR: meterRms,
            bands: bands
        };
    }

    if (isStreamMode) {
        streamPhase += 0.22;
        const beat = Math.pow(Math.max(0, Math.sin(streamPhase * 1.4)), 4.0);
        for (let b = 0; b < barsCount; b++) {
            const env = 1.0 - (b / Math.max(1, barsCount)) * 0.45;
            const wave = 0.5 + 0.5 * Math.sin(streamPhase * (1.2 + b * 0.17) + b * 1.9);
            bands[b] = Math.max(0.05, Math.min(0.92, (beat * 0.65 + wave * 0.28) * env));
        }
        return {
            peakL: Math.min(1.0, 0.35 + beat * 0.6),
            peakR: Math.min(1.0, 0.30 + beat * 0.45),
            bands: bands
        };
    }

    return null;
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
    const frame = build_current_frame();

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
            smoothSpec[b] = curVal + (target - curVal) * 0.72;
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

    const normL = linear_to_db_norm(frame.peakL);
    const normR = linear_to_db_norm(frame.peakR);
    for (let m = 0; m < VIS_SETTINGS.meterBarsCount; m++) {
        let target = 0;
        if (VIS_SETTINGS.meterBarsCount === 2) {
            target = (m === 0) ? normL : normR;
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
    if (fb.IsPlaying && !fb.IsPaused && waveDiagStatus) {
        gr.GdiDrawText(waveDiagStatus, fontDb, RGBA(255, 255, 255, 110), 6, 4, w - 12, 16, DT_LEFT | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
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
    request_track_waveform();
    start_vis_timer();
}
function on_playback_pause(state) {
    window.Repaint();
}
function on_playback_stop(reason) {
    if (reason !== 2) {
        waveToken++;
        waveData = null;
        waveDiagStatus = "";
        isStreamMode = false;
    }
    window.Repaint();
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
if (fb.IsPlaying) {
    request_track_waveform();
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
    waveData = null;
    reset_matte_cache(true);
}

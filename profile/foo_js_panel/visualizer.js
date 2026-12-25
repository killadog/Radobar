var PANEL_ROLE = "vis";
var _bsChar = String.fromCharCode(92);
var _fbRoot = (fb.FoobarPath || "").split("/").join(_bsChar).replace(/\\+$/, "");
include(_fbRoot + _bsChar + "Data" + _bsChar + "js" + _bsChar + "common.js");

window.DefineScript('Visualizer', {
    author: 'JS Panel'
});

/* ============================================================================
НАСТРОЙКИ ЖИВОГО ВИЗУАЛИЗАТОРА И ЭКВАЛАЙЗЕРА — можно менять значения ниже
============================================================================ */

const VIS_SETTINGS = {
    mode: "spectrum",

    specBarsCount: 18,
    specSegments: 14,
    specGapX: 2,
    specGapY: 2,
    gainBoost: 1.0,

    showPeakCaps: true,
    peakHoldFrames: 4,
    peakFallSpeed: 0.032,


    bottomBrightness: 0.25,
    topBrightness: 1.0,
    peakHighlight: 0.35,

    meterBarsCount: 2,
    meterBarGap: 4,
    showDbScale: true,
    dbTextWidth: 36,

    eqSegments: 14,
    eqGapX: 2,
    eqGapY: 2,
    eqBarBrightness: 0.55,

    useThemeAccent: true,
    customColor: 0xFFB0B5BC,
    fallSpeed: 0.135,
    fps: 25
};

/* ============================================================================
   ВЕРТИКАЛЬНАЯ ПАНЕЛЬ СТАТУСА
   ============================================================================ */
const STATUS_BAR_W = 24;
const STATUS_BTN_SIZE = 20;
const STATUS_BTN_PAD = 4;

let stHoverId = "";
let stPressedId = "";
let stHoverLevels = { pause: 0.0, eq: 0.0, text: 0.0 };
let stAnimTimer = null;
let lastStAnimMs = 0;

function ensure_status_anim() {
    if (stAnimTimer) return;
    lastStAnimMs = Date.now();
    stAnimTimer = window.SetInterval(function () {
        const now = Date.now();
        const dtScale = Math.max(0.25, Math.min(4.0, (now - lastStAnimMs) / 16.0));
        lastStAnimMs = now;
        let activeCount = 0;
        const step = 0.14 * dtScale;
        const ids = ["pause", "eq", "text"];
        for (let i = 0; i < ids.length; i++) {
            const id = ids[i];
            const target = (stHoverId === id) ? 1.0 : 0.0;
            const cur = stHoverLevels[id] || 0.0;
            const diff = target - cur;
            if (Math.abs(diff) <= step) {
                stHoverLevels[id] = target;
            } else {
                stHoverLevels[id] = cur + (diff > 0 ? step : -step);
                activeCount++;
            }
        }
        window.Repaint();
        if (activeCount === 0) {
            window.ClearInterval(stAnimTimer);
            stAnimTimer = null;
        }
    }, 16);
}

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

/* ============================================================================
   18-ПОЛОСНЫЙ ЭКВАЛАЙЗЕР И ПРЕСЕТЫ (Data\EQ-Presets\*.feq)
   ============================================================================ */
const EQ_FREQS = new Array("55", "77", "110", "156", "220", "311", "440", "622", "880", "1.2k", "1.8k", "2.5k", "3.5k", "5k", "7k", "10k", "14k", "20k");
const EQ_BANDS_COUNT = 18;
const EQ_PRESETS_DIR = ROOT_DIR + "Data" + BS + "EQ-Presets" + BS;
const EQ_LAUNCH_VBS = ROOT_DIR + "Data" + BS + "eq_launch.vbs";
const EQ_BRIDGE_PS1 = ROOT_DIR + "Data" + BS + "eq_bridge.ps1";
const EQ_CMD_FILE = SYS_TEMP_DIR + "radobar_eq_cmd.txt";

let eqModeActive = false;
let eqEnabled = true;
let eqBands = new Array(18).fill(0);
let eqActivePresetName = "";
let eqDragBand = -1;
let eqHoverBand = -1;
let eqMouseX = -1;
let eqMouseY = -1;
let eqBridgeStarted = false;
let eqWindowInitialized = false;
let eqSyncTimer = null;
let eqDragPending = false;
let eqDragPendingTimer = null;

function parse_feq_file(fullPath) {
    try {
        if (!utils.IsFile(fullPath))
            return null;
        const raw = String(utils.ReadTextFile(fullPath) || "").replace(/^\uFEFF/, "");
        const lines = raw.split("\n");
        const vals = new Array();
        for (let i = 0; i < lines.length; i++) {
            const s = lines[i].replace("\r", "").trim().replace(",", ".");
            if (s === "")
                continue;
            const num = parseFloat(s);
            if (!isNaN(num)) {
                vals.push(Math.max(-20, Math.min(20, num)));
            }
            if (vals.length >= EQ_BANDS_COUNT)
                break;
        }
        if (vals.length !== EQ_BANDS_COUNT)
            return null;
        return vals;
    } catch (e) { }
    return null;
}

function write_feq_file(fullPath, bandsArr) {
    try {
        const fso = new ActiveXObject("Scripting.FileSystemObject");
        if (!fso.FolderExists(EQ_PRESETS_DIR)) {
            fso.CreateFolder(EQ_PRESETS_DIR);
        }
        const lines = new Array();
        for (let i = 0; i < EQ_BANDS_COUNT; i++) {
            const v = Math.max(-20, Math.min(20, Number(bandsArr[i]) || 0));
            lines.push(String(Math.round(v)));
        }
        utils.WriteTextFile(fullPath, lines.join("\r\n") + "\r\n");
        return true;
    } catch (e) { }
    return false;
}

function sanitize_eq_preset_filename(rawName) {
    const clean = String(rawName || "")
        .split(BS).join("_")
        .split("/").join("_")
        .replace(/[:*?"<>|]/g, "_")
        .replace(/\.feq$/i, "")
        .trim();
    return clean;
}

function scan_eq_presets() {
    const found = new Array();
    try {
        const fso = new ActiveXObject("Scripting.FileSystemObject");
        if (fso.FolderExists(EQ_PRESETS_DIR)) {
            const folder = fso.GetFolder(EQ_PRESETS_DIR);
            const fc = new Enumerator(folder.Files);
            for (; !fc.atEnd(); fc.moveNext()) {
                const f = fc.item();
                if (!f)
                    continue;
                const fname = String(f.Name || "");
                if (fname.toLowerCase().endsWith(".feq")) {
                    const vals = parse_feq_file(String(f.Path));
                    if (vals) {
                        found.push({
                            name: fname.slice(0, -4),
                            file: fname,
                            path: String(f.Path),
                            vals: vals
                        });
                    }
                }
            }
        }
    } catch (e) { }
    found.sort(function (a, b) {
        const la = a.name.toLowerCase();
        const lb = b.name.toLowerCase();
        if (la < lb) return -1;
        if (la > lb) return 1;
        if (a.name < b.name) return -1;
        if (a.name > b.name) return 1;
        return 0;
    });
    return found;
}

function is_same_eq_bands(b1, b2) {
    if (!b1 || !b2 || b1.length < EQ_BANDS_COUNT || b2.length < EQ_BANDS_COUNT)
        return false;
    for (let i = 0; i < EQ_BANDS_COUNT; i++) {
        if (Math.abs((Number(b1[i]) || 0) - (Number(b2[i]) || 0)) > 0.25)
            return false;
    }
    return true;
}

function load_eq_state() {
    let loadedFromCfg = false;
    try {
        const rbCfg = (typeof load_radobar_config === "function") ? load_radobar_config() : null;
        const data = (rbCfg && rbCfg.eq && typeof rbCfg.eq === "object") ? rbCfg.eq : null;
        if (data) {
            if (typeof data.enabled === "boolean")
                eqEnabled = data.enabled;
            if (typeof data.presetName === "string")
                eqActivePresetName = data.presetName;
            if (Array.isArray(data.bands) && data.bands.length === EQ_BANDS_COUNT) {
                for (let i = 0; i < EQ_BANDS_COUNT; i++) {
                    eqBands[i] = Math.max(-20, Math.min(20, Number(data.bands[i]) || 0));
                }
                loadedFromCfg = true;
            }
        }
    } catch (e) { }

    if (!loadedFromCfg) {
        const defaultBassVals = parse_feq_file(EQ_PRESETS_DIR + "bass.feq") ||
            [7, 6, 5, 4, 2, 0, -3, -5, -5, -4, -2, 0, 2, 4, 5, 6, 7, 7];
        eqEnabled = true;
        eqActivePresetName = "bass";
        for (let i = 0; i < EQ_BANDS_COUNT; i++) {
            eqBands[i] = Math.max(-20, Math.min(20, Number(defaultBassVals[i]) || 0));
        }
        save_eq_state();
    }
    window.NotifyOthers("eq_bands_changed", eqBands.some(b => Math.abs(b) > 0.1) ? "1" : "0");
}


function save_eq_state() {
    try {
        if (typeof load_radobar_config === "function" && typeof save_radobar_config === "function") {
            const rbCfg = load_radobar_config();
            rbCfg.eq = {
                enabled: eqEnabled,
                presetName: eqActivePresetName,
                bands: eqBands.slice()
            };
            save_radobar_config(rbCfg);
        }
    } catch (e) { }
}

function ensure_eq_bridge_and_sync(openEqWindowIfNeeded) {
    const strVals = new Array();
    for (let i = 0; i < EQ_BANDS_COUNT; i++) {
        const val = eqEnabled ? Number(eqBands[i] || 0) : 0;
        strVals.push(val.toFixed(1));
    }
    const payload = (eqEnabled ? "1" : "0") + "|" + strVals.join(",");

    try {
        utils.WriteTextFile(EQ_CMD_FILE, payload);
    } catch (e) { }

    let justLaunchedBridge = false;
    if (!eqBridgeStarted && utils.IsFile(EQ_BRIDGE_PS1) && utils.IsFile(EQ_LAUNCH_VBS)) {
        eqBridgeStarted = true;
        justLaunchedBridge = true;
        try {
            const wsh = new ActiveXObject("WScript.Shell");
            const sl = String.fromCharCode(47);
            const cmd = 'wscript.exe ' + sl + sl + 'B ' + sl + sl + 'Nologo "' + EQ_LAUNCH_VBS + '" "' + EQ_BRIDGE_PS1 + '" "' + EQ_CMD_FILE + '"';
            wsh.Run(cmd, 0, false);
        } catch (e) {
            eqBridgeStarted = false;
            justLaunchedBridge = false;
        }
    }
    if (openEqWindowIfNeeded) {
        eqWindowInitialized = true;
        if (justLaunchedBridge) {
            window.SetTimeout(function () {
                try {
                    fb.RunMainMenuCommand("View/DSP/Equalizer");
                } catch (e) { }
            }, 1400);
        } else {
            try {
                fb.RunMainMenuCommand("View/DSP/Equalizer");
            } catch (e) { }
        }
    }

}

function schedule_eq_sync(openEqWin) {
    if (eqSyncTimer) {
        window.ClearTimeout(eqSyncTimer);
        eqSyncTimer = null;
    }
    eqSyncTimer = window.SetTimeout(function () {
        eqSyncTimer = null;
        ensure_eq_bridge_and_sync(Boolean(openEqWin));
        save_eq_state();
        window.NotifyOthers("eq_bands_changed", eqBands.some(b => Math.abs(b) > 0.1) ? "1" : "0");
    }, 25);
}



function broadcast_eq_presets_modal() {
    const list = scan_eq_presets();
    isModalOpenInPlaylist = true;
    window.NotifyOthers("open_eq_presets", JSON.stringify({
        enabled: eqEnabled,
        activeName: eqActivePresetName,
        bands: eqBands,
        presets: list
    }));
}

function toggle_eq_mode(forceState) {
    const next = (forceState !== undefined) ? Boolean(forceState) : !eqModeActive;
    if (eqModeActive === next)
        return;
    eqModeActive = next;
    eqDragBand = -1;
    eqHoverBand = -1;
    if (eqModeActive) {
        ensure_eq_bridge_and_sync(!eqWindowInitialized);
    }
    window.NotifyOthers("eq_mode_changed", eqModeActive ? "1" : "0");
    if (is_vis_timer_needed()) {
        start_vis_timer();
    }
    window.Repaint();
}

load_eq_state();
if (eqEnabled && eqBands.some(b => Math.abs(b) > 0.1)) {
    window.SetTimeout(function () {
        if (!eqWindowInitialized) {
            ensure_eq_bridge_and_sync(true);
        }
    }, 600);
}

/* ============================================================================
   FFT И ВИЗУАЛИЗАТОР
   ============================================================================ */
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
const stBtnBitmapCache = {};
function clear_status_btn_cache() {
    for (const k in stBtnBitmapCache) {
        if (Object.prototype.hasOwnProperty.call(stBtnBitmapCache, k)) {
            const bmp = Object.getOwnPropertyDescriptor(stBtnBitmapCache, k).value;
            if (bmp && typeof bmp.Dispose === "function") {
                try { bmp.Dispose(); } catch (e) { }
            }
            Reflect.deleteProperty(stBtnBitmapCache, k);
        }
    }
}

function blend_vis_col(c1, c2, t) {
    if (t <= 0.01) return c1;
    if (t >= 0.99) return c2;
    const a1 = (c1 >>> 24) & 0xFF, r1 = (c1 >>> 16) & 0xFF, g1 = (c1 >>> 8) & 0xFF, b1 = c1 & 0xFF;
    const a2 = (c2 >>> 24) & 0xFF, r2 = (c2 >>> 16) & 0xFF, g2 = (c2 >>> 8) & 0xFF, b2 = c2 & 0xFF;
    return (((Math.round(a1 + (a2 - a1) * t) << 24) |
        (Math.round(r1 + (r2 - r1) * t) << 16) |
        (Math.round(g1 + (g2 - g1) * t) << 8) |
        Math.round(b1 + (b2 - b1) * t)) >>> 0);
}

function get_smooth_status_circle(size, bgCol, borderCol) {
    const key = "c_" + size + "_" + (bgCol >>> 0) + "_" + (borderCol >>> 0);
    if (!stBtnBitmapCache[key]) {
        const scale = 4;
        const big = size * scale;
        const bmp = gdi.CreateImage(big, big);
        const g = bmp.GetGraphics();
        g.SetSmoothingMode(4);
        const shift = -2;
        const bw = 1.0 * scale;
        const outerD = big - 4;
        g.FillEllipse(2 + shift, 2 + shift, outerD, outerD, borderCol);
        const innerD = outerD - bw * 2;
        if (innerD > 0) {
            g.FillEllipse(2 + bw + shift, 2 + bw + shift, innerD, innerD, bgCol);
        }
        bmp.ReleaseGraphics(g);
        stBtnBitmapCache[key] = bmp;
    }
    return stBtnBitmapCache[key];
}

function get_smooth_status_icon(type, size, iconCol) {
    const key = "i_" + type + "_" + size + "_" + (iconCol >>> 0);
    if (!stBtnBitmapCache[key]) {
        const scale = 4;
        const big = size * scale;
        const bmp = gdi.CreateImage(big, big);
        const g = bmp.GetGraphics();
        g.SetSmoothingMode(4);
        const shift = -2;
        const cx = big * 0.5 + shift;
        const cy = big * 0.5 + shift;

        if (type === "pause") {
            const barW = 1.2 * scale;
            const barH = 7.4 * scale;
            const gap = 2.6 * scale;
            const topY = cy - barH * 0.5;
            g.FillSolidRect(cx - gap * 0.5 - barW, topY, barW, barH, iconCol);
            g.FillSolidRect(cx + gap * 0.5, topY, barW, barH, iconCol);
        } else if (type === "eq") {
            const barW = 1.0 * scale;
            const gap = 2.0 * scale;
            const totalW = barW * 3 + gap * 2;
            const sx = cx - totalW * 0.5;
            const baseY = Math.round((cy + 4.0 * scale) / scale) * scale + shift;
            const h1 = 4.0 * scale;
            const h2 = 8.0 * scale;
            const h3 = 5.0 * scale;
            g.FillSolidRect(sx, baseY - h1, barW, h1, iconCol);
            g.FillSolidRect(sx + barW + gap, baseY - h2, barW, h2, iconCol);
            g.FillSolidRect(sx + (barW + gap) * 2, baseY - h3, barW, h3, iconCol);
        }
        bmp.ReleaseGraphics(g);
        stBtnBitmapCache[key] = bmp;
    }
    return stBtnBitmapCache[key];
}

function draw_styled_status_btn(gr, type, rect, isActive, hoverT, isPressed) {
    const pScale = isPressed ? 0.91 : 1.0;
    const t = hoverT * (isPressed ? 0.65 : 1.0);
    const bw = Math.round(rect.w * pScale);
    const bh = Math.round(rect.h * pScale);
    const bx = rect.x + Math.floor((rect.w - bw) / 2);
    const by = rect.y + Math.floor((rect.h - bh) / 2) + (isPressed ? 1 : 0);

    const idleBg = 0xFF222428;
    const idleBorder = 0xFF555A64;
    const hoverBg = 0xFFE6E9EF;
    const activeBg = 0xFF343840;
    const activeHoverBg = 0xFFD8DCE3;

    const bgCol = isActive
        ? blend_vis_col(activeBg, activeHoverBg, t)
        : blend_vis_col(idleBg, hoverBg, t);
    const borderCol = isActive
        ? uiTheme.accent
        : blend_vis_col(idleBorder, uiTheme.accent, t);

    gr.SetInterpolationMode(7);
    const circleBmp = get_smooth_status_circle(bw, bgCol, borderCol);
    gr.DrawImage(circleBmp, bx, by, bw, bh, 0, 0, circleBmp.Width, circleBmp.Height);

    const idleIconCol = 0xFFC4C8D0;
    const hoverIconCol = 0xFF1E2024;
    if (t > 0.01) {
        const hAlpha = Math.round(255 * Math.min(1, t));
        const bAlpha = 255 - hAlpha;
        if (bAlpha > 0) {
            const bIcon = get_smooth_status_icon(type, bw, idleIconCol);
            gr.DrawImage(bIcon, bx, by, bw, bh, 0, 0, bIcon.Width, bIcon.Height, 0, bAlpha);
        }
        const hIcon = get_smooth_status_icon(type, bw, hoverIconCol);
        gr.DrawImage(hIcon, bx, by, bw, bh, 0, 0, hIcon.Width, hIcon.Height, 0, hAlpha);
    } else {
        const bIcon = get_smooth_status_icon(type, bw, idleIconCol);
        gr.DrawImage(bIcon, bx, by, bw, bh, 0, 0, bIcon.Width, bIcon.Height, 0, 255);
    }
}

function get_status_pause_rect() {
    const sz = STATUS_BTN_SIZE;
    const x = Math.floor((STATUS_BAR_W - sz) / 2); // 2 px слева и справа
    const y = x; // 2 px сверху (как с боков)
    return { x: x, y: y, w: sz, h: sz, cx: x + sz / 2, cy: y + sz / 2, r: sz / 2 };
}

function get_status_eq_rect() {
    const sz = STATUS_BTN_SIZE;
    const x = Math.floor((STATUS_BAR_W - sz) / 2); // 2 px слева и справа
    const y = window.Height - sz - x; // 2 px снизу (как с боков)
    return { x: x, y: y, w: sz, h: sz, cx: x + sz / 2, cy: y + sz / 2, r: sz / 2 };
}

function get_status_text_rect() {
    const sidePad = Math.floor((STATUS_BAR_W - STATUS_BTN_SIZE) / 2); // 2 px
    const topMargin = sidePad + STATUS_BTN_SIZE + 4; // 26 px
    const botMargin = sidePad + STATUS_BTN_SIZE + 4; // 26 px
    const areaH = Math.max(16, window.Height - topMargin - botMargin);
    return { x: 0, y: topMargin, w: STATUS_BAR_W, h: areaH };
}

function hit_status_bar_element(x, y) {
    if (x < 0 || x > STATUS_BAR_W) return "";
    if (!eqModeActive) {
        const p = get_status_pause_rect();
        const pdx = x - p.cx, pdy = y - p.cy;
        if (pdx * pdx + pdy * pdy <= (p.r + 2) * (p.r + 2)) return "pause";
    }
    const e = get_status_eq_rect();
    const edx = x - e.cx, edy = y - e.cy;
    if (edx * edx + edy * edy <= (e.r + 2) * (e.r + 2)) return "eq";

    const tr = get_status_text_rect();
    if (y >= tr.y && y <= tr.y + tr.h) return "text";
    return "";
}

function get_cached_spectrum_bar(barW, h, segs, segH, gapY, col) {
    const key = barW + "x" + h + "-" + segs + "-" + segH + "-" + gapY + "-" + (col >>> 0);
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

const fontStatus = gdi.Font("Segoe UI", 12, 0);

let stTickerOffset = 0;
let stTickerSpan = 0;
let stTickerLastTick = 0;
let stTickerTimer = null;
let stTickerExitMode = false;
let stTickerHidden = false;
let stTickerEntryMode = false;

let stStaticBmp = null;
let stStaticKey = "";
let stLoopBmp = null;
let stLoopKey = "";
let stMeasuredText = "";
let stMeasuredW = 0;

function clear_status_marquee_bmps() {
    if (stStaticBmp && typeof stStaticBmp.Dispose === "function") {
        try { stStaticBmp.Dispose(); } catch (e) { }
    }
    stStaticBmp = null;
    stStaticKey = "";

    if (stLoopBmp && typeof stLoopBmp.Dispose === "function") {
        try { stLoopBmp.Dispose(); } catch (e) { }
    }
    stLoopBmp = null;
    stLoopKey = "";
}

function get_status_word_bmp(text, col, sw, fullW) {
    const wordLen = Math.max(1, fullW + 4);
    const key = text + "|" + (col >>> 0) + "|" + sw + "x" + wordLen;
    if (stLoopBmp && stLoopKey === key) return stLoopBmp;
    if (stLoopBmp && typeof stLoopBmp.Dispose === "function") {
        try { stLoopBmp.Dispose(); } catch (e) { }
    }
    stLoopKey = key;

    const bmp = gdi.CreateImage(wordLen, sw);
    const g = bmp.GetGraphics();
    const flags = DT_LEFT | DT_VCENTER | DT_SINGLELINE | 0x00000800;
    g.GdiDrawText(text, fontStatus, col, 0, 0, wordLen, sw, flags);
    bmp.ReleaseGraphics(g);

    // 3 = 270° (низ букв вправо, читается сверху вниз)
    bmp.RotateFlip(3);
    stLoopBmp = bmp;
    return stLoopBmp;
}

function draw_clipped_status_word(gr, bmp, x, drawY, topClip, botClip, sw) {
    if (!bmp) return;
    const h = bmp.Height;
    const visTop = Math.max(topClip, drawY);
    const visBot = Math.min(botClip, drawY + h);
    const visH = visBot - visTop;
    if (visH <= 0) return;
    const srcY = visTop - drawY;
    gr.SetInterpolationMode(0);
    gr.DrawImage(bmp, x, visTop, sw, visH, 0, srcY, sw, visH);
}

function stop_status_marquee() {
    if (stTickerTimer) {
        window.ClearInterval(stTickerTimer);
        stTickerTimer = null;
    }
    stTickerOffset = 0;
    stTickerSpan = 0;
    stTickerExitMode = false;
    stTickerHidden = false;
    stTickerEntryMode = false;
}

function step_status_marquee(now) {
    if (stTickerSpan <= 0) {
        if (stTickerTimer) {
            window.ClearInterval(stTickerTimer);
            stTickerTimer = null;
        }
        return false;
    }
    const tr = get_status_text_rect();
    const wordLen = stMeasuredW + 4;
    const wantPaused = Boolean(visPaused || !fb.IsPlaying || fb.IsPaused);

    if (wantPaused) {
        if (stTickerHidden) {
            stTickerLastTick = now;
            return false;
        }
        stTickerExitMode = true;
    } else if (stTickerExitMode || stTickerHidden) {
        if (stTickerHidden) {
            // Старт строго от верхнего края области (сразу под кнопкой паузы)
            stTickerOffset = -wordLen;
        }
        stTickerExitMode = false;
        stTickerHidden = false;
    }

    if (stTickerLastTick === 0) {
        stTickerLastTick = now;
        return false;
    }
    const dtSec = Math.max(0.005, Math.min(0.1, (now - stTickerLastTick) / 1000));
    stTickerLastTick = now;
    stTickerOffset += 28 * dtSec;

    if (stTickerExitMode) {
        // На паузе: текущее слово плавно уползает вниз до нижней границы и скрывается
        if (stTickerOffset >= tr.h) {
            stTickerOffset = tr.h;
            stTickerHidden = true;
        }
        return true;
    }

    // Обычный бесконечный цикл сверху вниз
    if (stTickerOffset >= stTickerSpan) {
        stTickerOffset -= stTickerSpan;
    }
    return true;
}

function ensure_status_marquee() {
    if (visTimer) {
        if (stTickerTimer) {
            window.ClearInterval(stTickerTimer);
            stTickerTimer = null;
        }
        return;
    }
    if (stTickerTimer) return;
    stTickerLastTick = Date.now();
    stTickerTimer = window.SetInterval(function () {
        if (typeof window !== "undefined" && !window.IsVisible) {
            stTickerLastTick = Date.now();
            return;
        }
        if (visTimer || stTickerSpan <= 0) {
            window.ClearInterval(stTickerTimer);
            stTickerTimer = null;
            return;
        }
        if (step_status_marquee(Date.now())) {
            const tr = get_status_text_rect();
            if (typeof window.RepaintRect === "function") {
                window.RepaintRect(0, tr.y, STATUS_BAR_W, tr.h);
            } else {
                window.Repaint();
            }
        }
    }, 40);
}

let fontEqInfo = gdi.Font("Segoe UI", 11, 0);
function rebuild_vis_fonts() {
    const fam = (uiTheme && uiTheme.fontFamily) ? uiTheme.fontFamily : "Segoe UI";
    const sz = (uiTheme && typeof uiTheme.fontSize === "number") ? uiTheme.fontSize : 13;
    fontEqInfo = gdi.Font(fam, Math.max(9, sz - 2), 0);
}

let uiTheme = load_theme();
rebuild_vis_fonts();
if (typeof set_active_language === "function") {
    set_active_language(uiTheme.lang || "en");
}
let isModalOpenInPlaylist = false;
let isColorsModalOpen = false;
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
let visAppFocused = true;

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
let lastVisFrameMs = 0;

function is_bg_effect_animated() {
    const effInst = (typeof get_cached_effect_inst === "function" && uiTheme)
        ? get_cached_effect_inst(uiTheme.effect, false)
        : null;
    return Boolean(effInst && effInst.isAnimated);
}
function tick_bg_master_if_needed(now, audioPlaying, prebuiltFrame) {
    if (!is_bg_effect_animated())
        return;
    const bgInterval = 38;
    if (now - lastBgMasterTickMs < bgInterval)
        return;
    lastBgMasterTickMs = now;
    bgMasterFrameSeq++;
    const frame = prebuiltFrame !== undefined ? prebuiltFrame : (audioPlaying ? build_live_frame() : null);
    let bandsPayload = "0|0|0";
    if (frame) {
        const bLow = (frame.bands.at(0) + frame.bands.at(1) + frame.bands.at(2) + frame.bands.at(3)) / 4.0;
        const bMid = (frame.bands.at(6) + frame.bands.at(7) + frame.bands.at(8) + frame.bands.at(9) + frame.bands.at(10)) / 5.0;
        const bHigh = (frame.bands.at(13) + frame.bands.at(14) + frame.bands.at(15) + frame.bands.at(16)) / 4.0;
        bandsPayload = bLow.toFixed(2) + "|" + bMid.toFixed(2) + "|" + bHigh.toFixed(2);
        if (typeof LIVE_AUDIO_STATE !== "undefined") {
            LIVE_AUDIO_STATE.bass = bLow;
            LIVE_AUDIO_STATE.mid = bMid;
            LIVE_AUDIO_STATE.high = bHigh;
        }
    } else if (typeof LIVE_AUDIO_STATE !== "undefined") {
        LIVE_AUDIO_STATE.bass = 0;
        LIVE_AUDIO_STATE.mid = 0;
        LIVE_AUDIO_STATE.high = 0;
    }
    window.NotifyOthers("bg_master_tick", bgMasterFrameSeq + "|" + bandsPayload);
}
function is_vis_timer_needed() {
    const audioPlaying = fb.IsPlaying && !fb.IsPaused;
    const visActive = audioPlaying && !visPaused && !eqModeActive;
    if (visActive)
        return true;
    return is_bg_effect_animated();
}
function update_animation() {
    if (typeof window !== "undefined" && !window.IsVisible) {
        return;
    }
    const now = Date.now();
    const marqueeMoved = (stTickerSpan > 0 && !stTickerHidden);
    const audioPlaying = fb.IsPlaying && !fb.IsPaused;

    const visActive = audioPlaying && !visPaused && !eqModeActive;
    const isBgAnimated = is_bg_effect_animated();
    const frame = audioPlaying ? build_live_frame() : null;
    if (isBgAnimated) {
        tick_bg_master_if_needed(now, audioPlaying, frame);
    }

    if (eqModeActive) {

        if (isBgAnimated) {
            window.Repaint();
        } else if (visTimer) {
            window.ClearInterval(visTimer);
            visTimer = null;
        }
        return;
    }
    if (!visActive) {
        const barsMoving = decay_bars();
        if (barsMoving || marqueeMoved || isBgAnimated) {
            window.Repaint();
        } else if (visTimer) {
            window.ClearInterval(visTimer);
            visTimer = null;
        }
        return;
    }

    const frameIntervalMs = 1000 / Math.max(10, VIS_SETTINGS.fps || 25);
    const dtScale = lastVisFrameMs > 0
        ? Math.max(0.5, Math.min(4.5, (now - lastVisFrameMs) / frameIntervalMs))
        : 1.0;
    lastVisFrameMs = now;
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
            smoothSpec[b] = Math.max(0, curVal - VIS_SETTINGS.fallSpeed * dtScale);
        }
        const curPeak = at(peakSpec, b);
        const curHold = at(peakHoldCounters, b);
        if (smoothSpec.at(b) >= curPeak) {
            peakSpec[b] = smoothSpec.at(b);
            peakHoldCounters[b] = VIS_SETTINGS.peakHoldFrames;
        } else if (curHold > 0) {
            peakHoldCounters[b] = curHold - 1;
        } else {
            peakSpec[b] = Math.max(smoothSpec.at(b), curPeak - VIS_SETTINGS.peakFallSpeed * dtScale);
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
            smoothMeter[m] = Math.max(0, curM - VIS_SETTINGS.fallSpeed * 0.9 * dtScale);
        }
    }
    window.Repaint();
}
function start_vis_timer() {
    if (visTimer)
        return;
    visTimer = window.SetInterval(update_animation, Math.round(1000 / VIS_SETTINGS.fps));
}
function get_eq_layout(w, h) {
    const pad = 3;
    const x = pad;
    const y = pad + 2;
    const areaW = Math.max(10, w - STATUS_BAR_W - pad * 2);
    const areaH = Math.max(10, h - y - pad);
    const gapX = VIS_SETTINGS.eqGapX;
    const barW = Math.max(2, Math.floor((areaW - (EQ_BANDS_COUNT - 1) * gapX) / EQ_BANDS_COUNT));
    const totalW = EQ_BANDS_COUNT * barW + (EQ_BANDS_COUNT - 1) * gapX;
    const startX = STATUS_BAR_W + pad + Math.floor((areaW - totalW) / 2);
    return {
        pad: pad,
        startX: startX,
        y: y,
        totalW: totalW,
        areaH: areaH,
        barW: barW,
        gapX: gapX
    };
}
function draw_equalizer_ui(gr, w, h, activeCol) {
    const m = get_eq_layout(w, h);
    const txtRgb = uiTheme.text & 0x00FFFFFF;
    const mutedCol = ((145 << 24) | txtRgb) >>> 0;
    const rawSliderRgb = (uiTheme.sliderBg !== undefined ? uiTheme.sliderBg : txtRgb) & 0x00FFFFFF;
    const trackCol = ((36 << 24) | rawSliderRgb) >>> 0;
    const normalHoverCol = get_hover_color(activeCol, VIS_SETTINGS.eqBarBrightness);
    const barBaseRgb = eqEnabled ? (normalHoverCol & 0x00FFFFFF) : txtRgb;
    const barBaseAlpha = eqEnabled ? ((normalHoverCol >>> 24) || 140) : 95;
    const midY = m.y + Math.round(m.areaH / 2);
    gr.FillSolidRect(m.startX - 2, midY, m.totalW + 4, 1, ((55 << 24) | txtRgb) >>> 0);
    const focusBand = eqDragBand >= 0 ? eqDragBand : eqHoverBand;
    for (let i = 0; i < EQ_BANDS_COUNT; i++) {
        const bx = m.startX + i * (m.barW + m.gapX);
        const db = Number(eqBands[i] || 0);
        const norm = Math.max(-20, Math.min(20, db));
        const isFocus = (i === focusBand);
        gr.FillSolidRect(bx, m.y, m.barW, m.areaH, isFocus ? (((65 << 24) | txtRgb) >>> 0) : trackCol);

        const fillRatio = (norm + 20) / 40;
        const fillH = Math.max(0, Math.round(fillRatio * m.areaH));
        const fillY = m.y + m.areaH - fillH;
        const segH = 1;
        const gapY = 1;
        const totalSeg = Math.max(0, Math.round(fillRatio * (m.areaH / (segH + gapY))));
        const accentCol = activeCol;
        for (let s = 0; s < totalSeg; s++) {
            const sy = m.y + m.areaH - (s + 1) * (segH + gapY) + gapY;
            if (sy < m.y) break;
            gr.FillSolidRect(bx, sy, m.barW, segH, accentCol);
        }
        const knobY = Math.round(m.y + m.areaH - fillH - 3);
        const knobCol = isFocus ? 0xFFFFFFFF : (eqEnabled ? activeCol : mutedCol);
        gr.FillSolidRect(bx, knobY, m.barW, 3, knobCol);
    }
    draw_eq_tooltip(gr, w, h, activeCol);
}

function draw_eq_tooltip(gr, w, h, activeCol) {
    const bandIdx = eqDragBand >= 0 ? eqDragBand : eqHoverBand;
    if (bandIdx < 0 || bandIdx >= EQ_BANDS_COUNT || eqMouseX < 0 || eqMouseY < 0)
        return;

    const rawFreq = String(EQ_FREQS[bandIdx] || "");
    const freqStr = rawFreq.endsWith("k")
        ? (rawFreq.slice(0, -1) + " " + L("unit_khz"))
        : (rawFreq + " " + L("unit_hz"));

    const dbVal = Number(eqBands[bandIdx] || 0);
    const dbFormatted = (Math.abs(dbVal) < 0.05)
        ? "0"
        : ((dbVal > 0 ? "+" : "") + (Number.isInteger(dbVal) ? String(dbVal) : dbVal.toFixed(1)));
    const label = freqStr + ": " + dbFormatted + " " + L("unit_db");

    const padX = 6;
    const boxH = 18;
    const textW = Math.ceil(gr.CalcTextWidth(label, fontEqInfo));
    const boxW = textW + padX * 2;

    let tx = eqMouseX + 12;
    if (tx + boxW > w - 4) {
        tx = Math.max(STATUS_BAR_W + 4, eqMouseX - boxW - 10);
    }
    let ty = eqMouseY - boxH - 6;
    if (ty < 3) {
        ty = Math.min(h - boxH - 3, eqMouseY + 14);
    }

    const bgCol = ((235 << 24) | (uiTheme.bg & 0x00FFFFFF)) >>> 0;
    gr.FillSolidRect(tx, ty, boxW, boxH, bgCol);
    gr.DrawRect(tx, ty, boxW - 1, boxH - 1, 1, activeCol);
    gr.GdiDrawText(label, fontEqInfo, uiTheme.text, tx + padX, ty, textW, boxH, DT_LEFT | DT_VCENTER | DT_SINGLELINE);
}

function update_eq_from_mouse(x, y, forceSingleBand) {
    const m = get_eq_layout(window.Width, window.Height);
    const step = m.barW + m.gapX;
    let bIdx = Math.floor((x - m.startX) / step);
    bIdx = Math.max(0, Math.min(EQ_BANDS_COUNT - 1, bIdx));
    if (forceSingleBand && eqDragBand >= 0) {
        bIdx = eqDragBand;
    }
    const ratio = Math.max(0, Math.min(1, 1.0 - (y - m.y) / m.areaH));
    const rawDb = -20 + ratio * 40;
    const snappedDb = Math.abs(rawDb) < 0.7 ? 0 : Math.round(rawDb * 2) / 2;
    eqBands[bIdx] = snappedDb;
    eqActivePresetName = "";
    eqHoverBand = bIdx;
    schedule_eq_sync(false);
    window.Repaint();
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
            const capH = Math.max(1, Math.round(segH / 3));
            const peakY = y + h - Math.min(h, Math.round(pkVal * h));
            const capY = Math.max(y, Math.min(y + h - capH, peakY));
            if (capY < y + h - litH - 1) {
                const capCol = get_gradient_seg_color(col, pkVal * 0.75, 145);
                gr.FillSolidRect(bx, capY, barW, capH, capCol);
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

/* ============================================================================
   ВЕРТИКАЛЬНАЯ ПАНЕЛЬ СТАТУСА
   ============================================================================ */
function draw_status_bar(gr, activeCol, txtRgb) {
    const sw = STATUS_BAR_W;
    const darkBg = (typeof is_dark_color === "function") ? is_dark_color(uiTheme.bg) : true;
    const tr = get_status_text_rect();

    /* ---- ВЕРХ: кнопка паузы (только в режиме визуализатора) ---- */

    if (!eqModeActive) {
        const pRect = get_status_pause_rect();
        draw_styled_status_btn(gr, "pause", pRect, visPaused, stHoverLevels.pause || 0, stPressedId === "pause");
    }

    /* ---- СЕРЕДИНА: вертикальный текст (всегда ползёт, кликабелен -> пресеты) ---- */
    let statusText = eqActivePresetName;
    if (!statusText && (eqModeActive || eqBands.some(b => Math.abs(b) > 0.1))) {
        statusText = "EQ";
    }
    if (statusText) {
        step_status_marquee(Date.now());
        const baseTextCol = darkBg
            ? (eqEnabled ? RGB(205, 208, 214) : RGB(105, 108, 114))
            : (eqEnabled ? RGB(45, 48, 54) : RGB(140, 145, 152));
        const hoverTextCol = darkBg
            ? (eqEnabled ? RGB(255, 255, 255) : RGB(165, 168, 174))
            : (eqEnabled ? RGB(0, 0, 0) : RGB(90, 95, 102));
        const statusCol = blend_vis_col(baseTextCol, hoverTextCol, stHoverLevels.text || 0);

        const topMargin = tr.y;
        const areaH = tr.h;
        if (stMeasuredText !== statusText) {
            stMeasuredText = statusText;
            stMeasuredW = Math.ceil(gr.CalcTextWidth(statusText, fontStatus));
        }
        const fullTextW = stMeasuredW;

        const loopGap = 24;
        const wordLen = fullTextW + 4;
        const nextSpan = Math.max(areaH, wordLen + loopGap);
        if (stTickerSpan !== nextSpan) {
            stTickerSpan = nextSpan;
            const wantPausedNow = Boolean(visPaused || !fb.IsPlaying || fb.IsPaused);
            if (wantPausedNow) {
                stTickerOffset = areaH;
                stTickerExitMode = true;
                stTickerHidden = true;
            } else {
                stTickerOffset = -wordLen;
                stTickerExitMode = false;
                stTickerHidden = false;
            }
        }
        ensure_status_marquee();

        if (!stTickerHidden) {
            const wordBmp = get_status_word_bmp(statusText, statusCol, sw, fullTextW);
            const curY = topMargin + Math.round(stTickerOffset);
            const botClip = topMargin + areaH;
            draw_clipped_status_word(gr, wordBmp, 0, curY, topMargin, botClip, sw);
            if (!stTickerExitMode) {
                // Вторая копия идёт следом сверху для бесшовного цикла
                draw_clipped_status_word(gr, wordBmp, 0, curY - stTickerSpan, topMargin, botClip, sw);
            }
        }
    } else if (stTickerSpan > 0) {
        stop_status_marquee();
    }

    /* ---- НИЗ: кнопка вкл/выкл EQ ---- */
    const eRect = get_status_eq_rect();
    draw_styled_status_btn(gr, "eq", eRect, eqEnabled, stHoverLevels.eq || 0, stPressedId === "eq");
}

function on_paint(gr) {
    if (typeof dbg_paint_start === "function") dbg_paint_start();
    const w = window.Width,
        h = window.Height;
    if (w <= 0 || h <= 0) {
        if (typeof dbg_paint_end === "function") dbg_paint_end();
        return;
    }
    if (eqModeActive) {
        tick_bg_master_if_needed(Date.now(), fb.IsPlaying && !fb.IsPaused, undefined);
    }
    draw_matte_bg(gr, w, h, uiTheme);

    const activeCol = VIS_SETTINGS.useThemeAccent ? uiTheme.accent : VIS_SETTINGS.customColor;
    const txtRgb = uiTheme.text & 0x00FFFFFF;

    /* ---- Рисуем вертикальную панель статуса ---- */
    draw_status_bar(gr, activeCol, txtRgb);

    const pad = 3;
    const innerW = Math.max(10, w - STATUS_BAR_W - pad * 2);
    const innerH = Math.max(10, h - pad * 2);

    if (eqModeActive) {
        draw_equalizer_ui(gr, w, h, activeCol);
        if (typeof dbg_paint_end === "function") dbg_paint_end();
        return;
    }

    if (VIS_SETTINGS.mode === "spectrum") {
        draw_spectrum(gr, STATUS_BAR_W + pad, pad, innerW, innerH, activeCol);
    } else if (VIS_SETTINGS.mode === "meter") {
        draw_meter(gr, STATUS_BAR_W + pad, pad, innerW, innerH, activeCol);
    } else {
        const splitX = STATUS_BAR_W + pad + Math.round((innerW - pad) * 0.45);
        gr.FillSolidRect(splitX, 0, 2, h, RGBA(255, 255, 255, 35));
        draw_spectrum(gr, STATUS_BAR_W + pad, pad, Math.max(10, splitX - STATUS_BAR_W - pad * 2), innerH, activeCol);
        draw_meter(gr, splitX + 2 + pad, pad, Math.max(10, w - splitX - 2 - pad * 2), innerH, activeCol);
    }

    /* ---- Диагностика (если audioWiz не инициализирован) ---- */
    if (fb.IsPlaying && !fb.IsPaused && visDiagStatus) {
        gr.GdiDrawText(visDiagStatus, fontDb, RGBA(255, 255, 255, 110), STATUS_BAR_W + 6, 4, w - 12, 16, DT_LEFT | DT_VCENTER | DT_SINGLELINE | DT_END_ELLIPSIS);
    }
    if (typeof dbg_paint_end === "function") dbg_paint_end();
}
function on_mouse_lbtn_down(x, y) {
    if (typeof dbg_mark_user_click === "function") dbg_mark_user_click();
    const stHit = hit_status_bar_element(x, y);
    if (stHit === "pause") {
        stPressedId = "pause";
        visPaused = !visPaused;
        if (!visPaused || is_vis_timer_needed()) {
            start_vis_timer();
        }
        window.Repaint();
        return;
    }
    if (stHit === "eq") {
        stPressedId = "eq";
        eqEnabled = !eqEnabled;
        schedule_eq_sync(eqEnabled && !eqWindowInitialized);
        window.Repaint();
        return;
    }
    if (stHit === "text") {
        if (!isColorsModalOpen) {
            broadcast_eq_presets_modal();
        }
        return;
    }
    if (x <= STATUS_BAR_W) {
        return;
    }
    if (eqModeActive) {
        const m = get_eq_layout(window.Width, window.Height);
        if (y >= m.y - 4 && y <= m.y + m.areaH + 4 && x >= m.startX - 4 && x <= m.startX + m.totalW + 4) {
            eqDragPending = true;
            if (eqDragPendingTimer) {
                window.ClearTimeout(eqDragPendingTimer);
                eqDragPendingTimer = null;
            }
            eqDragPendingTimer = window.SetTimeout(function () {
                eqDragPending = false;
                const m2 = get_eq_layout(window.Width, window.Height);
                const step = m2.barW + m2.gapX;
                eqDragBand = Math.max(0, Math.min(EQ_BANDS_COUNT - 1, Math.floor((x - m2.startX) / step)));
                update_eq_from_mouse(x, y, false);
            }, 200);
        }
        return;
    }
    visPaused = !visPaused;
    if (!visPaused || is_vis_timer_needed()) {
        start_vis_timer();
    }
    window.Repaint();
}

function on_mouse_lbtn_dblclk(x, y) {
    if (x <= STATUS_BAR_W) {
        return;
    }
    if (eqModeActive) {
        if (eqDragPendingTimer) {
            window.ClearTimeout(eqDragPendingTimer);
            eqDragPendingTimer = null;
        }
        eqDragPending = false;
        eqDragBand = -1;
        toggle_eq_mode(false);
        return;
    }
    visPaused = false;
    toggle_eq_mode(true);
}

let lastVisMouseMoveMs = 0;
function on_mouse_move(x, y, mask) {
    const nowMs = Date.now();
    if (eqDragBand < 0 && (nowMs - lastVisMouseMoveMs) < 16) {
        return;
    }
    lastVisMouseMoveMs = nowMs;
    const nextStHover = hit_status_bar_element(x, y);
    if (stPressedId !== "" && nextStHover !== stPressedId) {
        stPressedId = "";
        window.Repaint();
    }
    if (nextStHover !== stHoverId) {
        stHoverId = nextStHover;
        ensure_status_anim();
    }
    if (eqModeActive) {
        eqMouseX = x;
        eqMouseY = y;
        if (eqDragPending) return;
        const m = get_eq_layout(window.Width, window.Height);
        if (eqDragBand >= 0 && (mask & 1)) {
            update_eq_from_mouse(x, y, false);
            return;
        }
        let nextHov = -1;
        if (y >= m.y - 4 && y <= m.y + m.areaH + 4 && x >= m.startX && x <= m.startX + m.totalW) {
            const step = m.barW + m.gapX;
            nextHov = Math.max(0, Math.min(EQ_BANDS_COUNT - 1, Math.floor((x - m.startX) / step)));
        }
        if (nextHov !== eqHoverBand || nextHov >= 0) {
            eqHoverBand = nextHov;
            window.Repaint();
        }
    }
}

function on_mouse_lbtn_up(x, y) {
    if (stPressedId !== "") {
        stPressedId = "";
        window.Repaint();
    }
    if (eqDragPending) {
        if (eqDragPendingTimer) {
            window.ClearTimeout(eqDragPendingTimer);
            eqDragPendingTimer = null;
        }
        eqDragPending = false;
    }
    if (eqModeActive) {
        eqDragBand = -1;
    }
}

function on_mouse_leave() {
    if (stHoverId !== "") {
        stHoverId = "";
        ensure_status_anim();
    }
    stPressedId = "";
    if (eqDragPending) {
        if (eqDragPendingTimer) {
            window.ClearTimeout(eqDragPendingTimer);
            eqDragPendingTimer = null;
        }
        eqDragPending = false;
    }
    eqMouseX = -1;
    eqMouseY = -1;
    if (eqHoverBand !== -1) {
        eqHoverBand = -1;
        window.Repaint();
    }
}

function on_mouse_wheel(step) {
    if (eqModeActive && eqHoverBand >= 0 && eqHoverBand < EQ_BANDS_COUNT) {
        const cur = Number(eqBands[eqHoverBand] || 0);
        eqBands[eqHoverBand] = Math.max(-20, Math.min(20, cur + (step > 0 ? 1 : -1)));
        eqActivePresetName = "";
        schedule_eq_sync(false);
        window.Repaint();
    }
}
function on_mouse_rbtn_up(x, y) {
    if (typeof dbg_mark_user_click === "function") dbg_mark_user_click();
    if (utils.IsKeyPressed(VK_SHIFT))
        return false;
    const menu = window.CreatePopupMenu();
    if (eqModeActive) {
        const eqModalLock = isColorsModalOpen ? 0x0001 : 0;
        menu.AppendMenuItem(eqModalLock, 14, L("eq_ctx_presets_modal"));
        menu.AppendMenuItem(eqModalLock, 15, L("eq_ctx_save_preset"));
        menu.AppendMenuSeparator();
        menu.AppendMenuItem(0, 11, L("eq_ctx_reset"));
        menu.AppendMenuSeparator();
        menu.AppendMenuItem(0, 13, L("eq_ctx_back_vis"));
        const idx = menu.TrackPopupMenu(x, y);
        if (idx === 14) {
            broadcast_eq_presets_modal();
        } else if (idx === 15) {
            isModalOpenInPlaylist = true;
            window.NotifyOthers("open_input_dialog", JSON.stringify({
                id: "vis_save_eq_preset",
                title: L("eq_save_title"),
                prompt: L("eq_save_prompt"),
                value: eqActivePresetName || "Custom EQ"
            }));
        } else if (idx === 11) {
            for (let b = 0; b < EQ_BANDS_COUNT; b++) eqBands[b] = 0;
            eqActivePresetName = "";
            schedule_eq_sync(!eqWindowInitialized);
            window.Repaint();
        } else if (idx === 13) {
            toggle_eq_mode(false);
        }
        return true;
    }

    menu.AppendMenuItem(VIS_SETTINGS.mode === "spectrum" ? 0x0008 : 0, 1, L("vis_spectrum"));
    menu.AppendMenuItem(VIS_SETTINGS.mode === "meter" ? 0x0008 : 0, 2, L("vis_meter"));
    menu.AppendMenuItem(VIS_SETTINGS.mode === "both" ? 0x0008 : 0, 3, L("vis_both"));
    menu.AppendMenuSeparator();
    menu.AppendMenuItem(0, 4, L("eq_ctx_open_eq"));
    const idx = menu.TrackPopupMenu(x, y);
    if (idx === 1) {
        set_vis_mode("spectrum");
    } else if (idx === 2) {
        set_vis_mode("meter");
    } else if (idx === 3) {
        set_vis_mode("both");
    } else if (idx === 4) {
        visPaused = false;
        toggle_eq_mode(true);
    }
    return true;
}
function on_notify_data(name, info) {
    if (handle_panel_geom_notify(name, info))
        return;
    if (name === "toggle_vis_eq_mode") {
        if (!isColorsModalOpen) {
            broadcast_eq_presets_modal();
        }
        return;
    }
    if (name === "input_dialog_result") {
        try {
            const res = JSON.parse(info);
            if (res && res.id === "vis_save_eq_preset") {
                const base = sanitize_eq_preset_filename(res.value);
                if (base) {
                    let finalName = base;
                    let cnt = 2;
                    while (utils.IsFile(EQ_PRESETS_DIR + finalName + ".feq")) {
                        finalName = base + " (" + cnt + ")";
                        cnt++;
                    }
                    if (write_feq_file(EQ_PRESETS_DIR + finalName + ".feq", eqBands)) {
                        eqActivePresetName = finalName;
                        save_eq_state();
                        window.Repaint();
                    }
                }
            }
        } catch (e) { }
        return;
    }


    if (name === "apply_eq_preset_data") {
        try {
            const payload = JSON.parse(info);
            if (payload) {
                if (typeof payload.enabled === "boolean") {
                    eqEnabled = payload.enabled;
                }
                if (Array.isArray(payload.bands) && payload.bands.length === EQ_BANDS_COUNT) {
                    for (let b = 0; b < EQ_BANDS_COUNT; b++) {
                        eqBands[b] = Math.max(-20, Math.min(20, Number(payload.bands[b]) || 0));
                    }
                }
                if (payload.name !== undefined) {
                    eqActivePresetName = String(payload.name || "");
                }
                schedule_eq_sync(!eqWindowInitialized);
                window.Repaint();
            }
        } catch (e) { }
        return;
    }
    if (name === "eq_preset_file_action") {
        try {
            const act = JSON.parse(info);
            if (!act || !act.op)
                return;
            if (act.op === "save_new") {
                const base = sanitize_eq_preset_filename(act.name) || "Preset";
                let finalName = base;
                let cnt = 2;
                while (utils.IsFile(EQ_PRESETS_DIR + finalName + ".feq")) {
                    finalName = base + " (" + cnt + ")";
                    cnt++;
                }
                if (write_feq_file(EQ_PRESETS_DIR + finalName + ".feq", eqBands)) {
                    eqActivePresetName = finalName;
                    save_eq_state();
                    window.Repaint();
                }
                broadcast_eq_presets_modal();
            } else if (act.op === "overwrite" && act.name) {
                const clean = sanitize_eq_preset_filename(act.name);
                if (clean && write_feq_file(EQ_PRESETS_DIR + clean + ".feq", eqBands)) {
                    eqActivePresetName = clean;
                    save_eq_state();
                    window.Repaint();
                }
                broadcast_eq_presets_modal();
            } else if (act.op === "delete" && act.name) {
                const clean = sanitize_eq_preset_filename(act.name);
                const targetPath = EQ_PRESETS_DIR + clean + ".feq";
                try {
                    const fso = new ActiveXObject("Scripting.FileSystemObject");
                    if (fso.FileExists(targetPath)) {
                        fso.DeleteFile(targetPath, true);
                    }
                } catch (e) { }
                if (eqActivePresetName === clean) {
                    eqActivePresetName = "";
                    save_eq_state();
                    window.Repaint();
                }
                broadcast_eq_presets_modal();
            } else if (act.op === "rename" && act.oldName && act.newName) {
                const oldClean = sanitize_eq_preset_filename(act.oldName);
                const newClean = sanitize_eq_preset_filename(act.newName);
                if (oldClean && newClean && oldClean !== newClean) {
                    const oldPath = EQ_PRESETS_DIR + oldClean + ".feq";
                    const newPath = EQ_PRESETS_DIR + newClean + ".feq";
                    try {
                        const fso = new ActiveXObject("Scripting.FileSystemObject");
                        if (fso.FileExists(oldPath) && !fso.FileExists(newPath)) {
                            fso.MoveFile(oldPath, newPath);
                            if (eqActivePresetName === oldClean) {
                                eqActivePresetName = newClean;
                                save_eq_state();
                                window.Repaint();
                            }
                        }
                    } catch (e) { }
                }
                broadcast_eq_presets_modal();
            }
        } catch (e) { }
        return;
    }
    if (name === "colors_modal_state") {
        isColorsModalOpen = (info === "1");
        return;
    }
    if (name === "modal_closed") {
        isModalOpenInPlaylist = false;
        isColorsModalOpen = false;
        return;
    }
    if (name === "modal_opened" || name === "open_theme_presets" || name === "open_font_settings" || name === "open_effect_settings" || name === "open_eq_presets" || name === "open_input_dialog" || name === "open_confirm_dialog" || name === "open_track_info_modal") {
        isModalOpenInPlaylist = true;
        return;
    }
    if (name === "ui_theme_changed") {
        rebuild_vis_fonts();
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
            clear_status_btn_cache();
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
    if (is_vis_timer_needed()) {
        start_vis_timer();
    }
    window.Repaint();
}
function on_playback_stop(reason) {
    if (is_vis_timer_needed()) {
        start_vis_timer();
    }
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
    if (typeof dbg_trace_focus === "function") dbg_trace_focus(is_focused);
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
    if (stAnimTimer) {
        window.ClearInterval(stAnimTimer);
        stAnimTimer = null;
    }
    if (eqSyncTimer) {
        window.ClearTimeout(eqSyncTimer);
        eqSyncTimer = null;
    }
    clear_vis_bar_cache();
    clear_status_btn_cache();

    audioWiz = null;
    reset_matte_cache(true);
    stop_status_marquee();
    clear_status_marquee_bmps();
}

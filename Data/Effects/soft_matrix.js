// @name.ru: Мягкая матрица (анимация)
// @name.en: Soft Matrix (animated)
// @animated: true

const smStep = 34;
const smPeriod = 14;

let smRowsCache = null;
let smLastSeed = -1;
let smLastBgCol = -1;
let smLastLightMode = false;

function smIsLightBg(bgCol) {
    const c = bgCol >>> 0;
    if (smLastBgCol === c) {
        return smLastLightMode;
    }
    smLastBgCol = c;
    const r = (c >> 16) & 0xFF;
    const g = (c >> 8) & 0xFF;
    const b = c & 0xFF;
    smLastLightMode = (0.299 * r + 0.587 * g + 0.114 * b) > 135;
    return smLastLightMode;
}

function smGetActiveRows(seed) {
    const s = (seed >>> 0) || 409182;
    if (smRowsCache && smLastSeed === s) {
        return smRowsCache;
    }
    smLastSeed = s;
    let st = s;
    function rnd() {
        st = (Math.imul(st, 1664525) + 1013904223) >>> 0;
        return st / 4294967296;
    }

    const rows = new Array(smPeriod);
    for (let r = 0; r < smPeriod; r++) {
        const activeCols = new Array();
        for (let c = 0; c < smPeriod; c++) {
            const isAct = rnd() < 0.23;
            const freq = 0.48 + rnd() * 0.82;
            const phase = rnd() * Math.PI * 2;
            const accent = rnd() < 0.68;
            const cubic = rnd() >= 0.35;
            if (isAct) {
                activeCols.push({
                    col: c,
                    freq: freq,
                    phase: phase,
                    accent: accent,
                    cubic: cubic
                });
            }
        }
        rows[r] = activeCols;
    }
    smRowsCache = rows;
    return rows;
}

function smGetBaseTile(bgCol, lightMode, withBg) {
    const count = 6;
    const ts = smStep * count;
    const cacheName = "soft-matrix-grid-v2-" + (withBg ? (bgCol >>> 0) : "ov") + "-" + (lightMode ? "L" : "D");

    return get_or_create_effect_tile(cacheName, ts, ts, function (g) {
        if (withBg) {
            g.FillSolidRect(0, 0, ts, ts, bgCol);
        }
        const seamCol = lightMode ? ((20 << 24) | 0x000000) >>> 0 : ((24 << 24) | 0x000000) >>> 0;
        const hiCol = lightMode ? ((32 << 24) | 0xFFFFFF) >>> 0 : ((14 << 24) | 0xFFFFFF) >>> 0;

        for (let r = 0; r < count; r++) {
            const y = r * smStep;
            for (let c = 0; c < count; c++) {
                const x = c * smStep;
                g.DrawRect(x, y, smStep - 2, smStep - 2, 1, seamCol);
                g.DrawLine(x + 1, y + 1, x + smStep - 3, y + 1, 1, hiCol);
            }
        }
    });
}

function smRender(gr, w, h, theme, withBg) {
    const bgCol = (theme && theme.bg !== undefined) ? (theme.bg >>> 0) : 0xFF111113;
    const accentCol = (theme && theme.accent !== undefined) ? (theme.accent >>> 0) : 0xFFFF8C00;
    const seed = (theme && theme.effectSeed) || 409182;
    const lightMode = smIsLightBg(bgCol);
    const acRgb = accentCol & 0x00FFFFFF;
    const neutralRgb = lightMode ? 0x000000 : 0xFFFFFF;

    draw_tiled_effect(gr, w, h, smGetBaseTile(bgCol, lightMode, withBg));

    const pos = (typeof get_panel_global_pos === "function") ? get_panel_global_pos() : { x: 0, y: 0 };
    const activeRows = smGetActiveRows(seed);
    const t = Date.now() * 0.001;
    const bassVal = (typeof LIVE_AUDIO_STATE !== "undefined" && LIVE_AUDIO_STATE)
        ? (Number(LIVE_AUDIO_STATE.bass) || 0)
        : 0;
    const bassBoost = (bassVal > 0 ? (bassVal > 1 ? 1 : bassVal) : 0) * 0.22;
    const step = smStep;
    const innerSz = step - 3;
    const periodPx = smPeriod * step;

    const startRow = Math.floor(pos.y / step);
    const endRow = Math.floor((pos.y + h) / step);
    const firstBlock = Math.floor(pos.x / periodPx);
    const lastBlock = Math.floor((pos.x + w) / periodPx);

    const maxAcAlpha = (lightMode ? 54 : 64) * (1.0 + bassBoost);
    const maxNtAlpha = lightMode ? 22 : 28;

    for (let row = startRow; row <= endRow; row++) {
        const ly = row * step - pos.y + 1;
        let gy = row % smPeriod;
        if (gy < 0) gy += smPeriod;
        const rowList = activeRows[gy];
        const rLen = rowList.length;
        if (rLen === 0) continue;

        for (let b = firstBlock; b <= lastBlock; b++) {
            const blockBaseX = b * periodPx - pos.x + 1;
            for (let i = 0; i < rLen; i++) {
                const cell = rowList[i];
                const lx = blockBaseX + cell.col * step;
                if (lx + innerSz <= 0 || lx >= w) continue;

                const wave = 0.5 + 0.5 * Math.sin(t * cell.freq + cell.phase);
                const w2 = wave * wave;
                const k = cell.cubic ? (w2 * wave) : w2;
                if (k <= 0.15) continue;

                const peak = cell.accent ? maxAcAlpha : maxNtAlpha;
                const alpha = (peak * k) | 0;
                if (alpha <= 7) continue;

                const rgb = cell.accent ? acRgb : neutralRgb;
                gr.FillSolidRect(lx, ly, innerSz, innerSz, (((alpha > 90 ? 90 : alpha) << 24) | rgb) >>> 0);
            }
        }
    }
}

function draw_matte_bg(gr, w, h, theme) {
    if (w <= 0 || h <= 0) return;
    smRender(gr, w, h, theme, true);
}

function draw_matte_overlay(gr, w, h, theme) {
    if (w <= 0 || h <= 0) return;
    smRender(gr, w, h, theme, false);
}

function reset_matte_cache() {
    smRowsCache = null;
    smLastBgCol = -1;
}

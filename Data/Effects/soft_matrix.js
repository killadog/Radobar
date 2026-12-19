// @name.ru: Мягкая матрица (анимация)
// @name.en: Soft Matrix (animated)
// @animated: true

const smStep = 34;
const smPeriod = 14;

let smCellsCache = null;
let smLastSeed = -1;

function smIsLightBg(bgCol) {
    const r = (bgCol >> 16) & 0xFF;
    const g = (bgCol >> 8) & 0xFF;
    const b = bgCol & 0xFF;
    return (0.299 * r + 0.587 * g + 0.114 * b) > 135;
}

function smGetCells(seed) {
    const s = (seed >>> 0) || 409182;
    if (smCellsCache && smLastSeed === s) {
        return smCellsCache;
    }
    smLastSeed = s;
    let st = s;
    function rnd() {
        st = (Math.imul(st, 1664525) + 1013904223) >>> 0;
        return st / 4294967296;
    }

    const total = smPeriod * smPeriod;
    const list = new Array(total);
    for (let i = 0; i < total; i++) {
        list[i] = {
            active: rnd() < 0.23,
            freq: 0.48 + rnd() * 0.82,
            phase: rnd() * Math.PI * 2,
            accent: rnd() < 0.68,
            cubic: rnd() >= 0.35
        };
    }
    smCellsCache = list;
    return list;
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
    const cells = smGetCells(seed);
    const t = Date.now() * 0.001;
    const bassBoost = (typeof LIVE_AUDIO_STATE !== "undefined" && LIVE_AUDIO_STATE)
        ? Math.max(0, Math.min(1, Number(LIVE_AUDIO_STATE.bass) || 0)) * 0.22
        : 0;
    const step = smStep;
    const innerSz = step - 3;

    const startCol = Math.floor(pos.x / step);
    const endCol = Math.floor((pos.x + w) / step);
    const startRow = Math.floor(pos.y / step);
    const endRow = Math.floor((pos.y + h) / step);

    const maxAcAlpha = (lightMode ? 54 : 64) * (1.0 + bassBoost);
    const maxNtAlpha = lightMode ? 22 : 28;

    for (let row = startRow; row <= endRow; row++) {
        const ly = row * step - pos.y + 1;
        let gy = row % smPeriod;
        if (gy < 0) gy += smPeriod;
        const rowOff = gy * smPeriod;

        for (let col = startCol; col <= endCol; col++) {
            let gx = col % smPeriod;
            if (gx < 0) gx += smPeriod;

            const cell = cells[rowOff + gx];
            if (!cell.active) continue;

            const wave = 0.5 + 0.5 * Math.sin(t * cell.freq + cell.phase);
            const w2 = wave * wave;
            const k = cell.cubic ? (w2 * wave) : w2;
            if (k <= 0.15) continue;

            const peak = cell.accent ? maxAcAlpha : maxNtAlpha;
            const alpha = Math.min(90, (peak * k) | 0);
            if (alpha <= 7) continue;

            const lx = col * step - pos.x + 1;
            const rgb = cell.accent ? acRgb : neutralRgb;
            gr.FillSolidRect(lx, ly, innerSz, innerSz, ((alpha << 24) | rgb) >>> 0);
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
    smCellsCache = null;
}

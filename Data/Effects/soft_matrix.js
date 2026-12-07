// @name.ru: Мягкая матрица (анимация)
// @name.en: Soft Matrix (animated)
// @animated: true

const smStep = 28;
const smPeriod = 14; // Бесшовный макро-блок 14x14 ячеек (392x392 px)
const smBaseCache = {};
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
        // 24% ячеек периодически «дышат» (оптимально для скорости и чистоты рисунка)
        const active = rnd() < 0.24;
        list[i] = {
            active: active,
            freq: 0.5 + rnd() * 0.85,
            phase: rnd() * Math.PI * 2,
            accent: rnd() < 0.68,
            power: rnd() < 0.35 ? 1.7 : 2.4
        };
    }
    smCellsCache = list;
    return list;
}

// Запекаем статичный рельеф микроплитки 8x8 (224x224 px)
function smGetBaseTile(lightMode) {
    const key = lightMode ? "L" : "D";
    if (smBaseCache[key]) {
        return smBaseCache[key];
    }

    const count = 8;
    const ts = smStep * count;
    const bmp = gdi.CreateImage(ts, ts);
    const g = bmp.GetGraphics();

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

    bmp.ReleaseGraphics(g);
    smBaseCache[key] = bmp;
    return bmp;
}

function smRender(gr, w, h, theme, withBg) {
    const bgCol = (theme && theme.bg !== undefined) ? (theme.bg >>> 0) : 0xFF111113;
    const accentCol = (theme && theme.accent !== undefined) ? (theme.accent >>> 0) : 0xFFFF8C00;
    const seed = (theme && theme.effectSeed) || 409182;
    const lightMode = smIsLightBg(bgCol);
    const acRgb = accentCol & 0x00FFFFFF;
    const neutralRgb = lightMode ? 0x000000 : 0xFFFFFF;

    if (withBg) {
        gr.FillSolidRect(0, 0, w, h, bgCol);
    }

    const pos = (typeof get_panel_global_pos === "function") ? get_panel_global_pos() : { x: 0, y: 0 };
    const tile = smGetBaseTile(lightMode);
    const ts = tile.Width;

    const ox = ((pos.x % ts) + ts) % ts;
    const oy = ((pos.y % ts) + ts) % ts;
    for (let y = -oy; y < h; y += ts) {
        const dstY = Math.max(0, y);
        const srcY = dstY - y;
        const dh = Math.min(ts - srcY, h - dstY);
        if (dh <= 0) continue;
        for (let x = -ox; x < w; x += ts) {
            const dstX = Math.max(0, x);
            const srcX = dstX - x;
            const dw = Math.min(ts - srcX, w - dstX);
            if (dw <= 0) continue;
            gr.DrawImage(tile, dstX, dstY, dw, dh, srcX, srcY, dw, dh);
        }
    }

    const cells = smGetCells(seed);
    const t = Date.now() * 0.001;
    const step = smStep;
    const innerSz = step - 3;

    const startCol = Math.floor(pos.x / step);
    const endCol = Math.floor((pos.x + w) / step);
    const startRow = Math.floor(pos.y / step);
    const endRow = Math.floor((pos.y + h) / step);

    const maxAcAlpha = lightMode ? 54 : 64;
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
            const k = Math.pow(wave, cell.power);
            if (k <= 0.06) continue;

            const peak = cell.accent ? maxAcAlpha : maxNtAlpha;
            const alpha = Math.round(peak * k);
            if (alpha <= 3) continue;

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
    for (const k in smBaseCache) {
        try { smBaseCache[k].Dispose(); } catch (e) {}
        delete smBaseCache[k];
    }
}

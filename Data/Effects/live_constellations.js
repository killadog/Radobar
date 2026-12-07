// @name.ru: Живые созвездия (анимация)
// @name.en: Living Constellations (animated)
// @animated: true

const lcCellSize = 460;
let lcNodesCache = null;
let lcLastSeed = -1;
const lcDotSpriteCache = {};

function lcIsLightBg(bgCol) {
    const r = (bgCol >> 16) & 0xFF;
    const g = (bgCol >> 8) & 0xFF;
    const b = bgCol & 0xFF;
    return (0.299 * r + 0.587 * g + 0.114 * b) > 135;
}

function lcGetDotSprite(size, rgbCol, isAccent, lightMode) {
    const key = size + "-" + (rgbCol >>> 0) + "-" + (isAccent ? 1 : 0) + "-" + (lightMode ? 1 : 0);
    if (!lcDotSpriteCache[key]) {
        const bmp = gdi.CreateImage(size, size);
        const g = bmp.GetGraphics();
        g.SetSmoothingMode(4);
        const cx = size * 0.5;
        const cy = size * 0.5;

        const haloR = size * 0.46;
        const haloAlpha = isAccent ? (lightMode ? 55 : 65) : (lightMode ? 26 : 34);
        g.FillEllipse(cx - haloR, cy - haloR, haloR * 2, haloR * 2, ((haloAlpha << 24) | (rgbCol & 0x00FFFFFF)) >>> 0);

        const coreR = Math.max(1.6, size * 0.22);
        const coreAlpha = isAccent ? (lightMode ? 200 : 225) : (lightMode ? 120 : 140);
        g.FillEllipse(cx - coreR, cy - coreR, coreR * 2, coreR * 2, ((coreAlpha << 24) | (rgbCol & 0x00FFFFFF)) >>> 0);

        bmp.ReleaseGraphics(g);
        lcDotSpriteCache[key] = bmp;
    }
    return lcDotSpriteCache[key];
}

function lcGetNodes(seed) {
    const s = (seed >>> 0) || 314159;
    if (lcNodesCache && lcLastSeed === s) {
        return lcNodesCache;
    }
    lcLastSeed = s;
    let st = s;
    function rnd() {
        st = (Math.imul(st, 1664525) + 1013904223) >>> 0;
        return st / 4294967296;
    }

    const nodes = [];
    const count = 11;
    for (let i = 0; i < count; i++) {
        nodes.push({
            bx: rnd() * lcCellSize,
            by: rnd() * lcCellSize,
            ax: 28 + rnd() * 44,
            ay: 28 + rnd() * 44,
            fx: (0.28 + rnd() * 0.42) * (rnd() < 0.5 ? 1 : -1),
            fy: (0.28 + rnd() * 0.42) * (rnd() < 0.5 ? 1 : -1),
            px: rnd() * Math.PI * 2,
            py: rnd() * Math.PI * 2,
            accent: rnd() < 0.48,
            big: rnd() < 0.4
        });
    }
    lcNodesCache = nodes;
    return nodes;
}

function lcRender(gr, w, h, theme) {
    const bgCol = (theme && theme.bg !== undefined) ? (theme.bg >>> 0) : 0xFF111113;
    const accentCol = (theme && theme.accent !== undefined) ? (theme.accent >>> 0) : 0xFFFF8C00;
    const seed = (theme && theme.effectSeed) || 314159;
    const lightMode = lcIsLightBg(bgCol);
    const acRgb = accentCol & 0x00FFFFFF;
    const baseRgb = lightMode ? 0x000000 : 0xFFFFFF;

    const nodes = lcGetNodes(seed);
    const t = Date.now() * 0.001;
    const ts = lcCellSize;
    const halfTs = ts * 0.5;
    const count = nodes.length;

    const curX = new Float32Array(count);
    const curY = new Float32Array(count);
    for (let i = 0; i < count; i++) {
        const n = nodes[i];
        let x = (n.bx + Math.sin(t * n.fx + n.px) * n.ax) % ts;
        let y = (n.by + Math.cos(t * n.fy + n.py) * n.ay) % ts;
        if (x < 0) x += ts;
        if (y < 0) y += ts;
        curX[i] = x;
        curY[i] = y;
    }

    const maxDist = 155;
    const maxDistSq = maxDist * maxDist;
    const edges = [];

    for (let i = 0; i < count; i++) {
        const x1 = curX[i];
        const y1 = curY[i];
        const ac1 = nodes[i].accent;
        for (let j = i + 1; j < count; j++) {
            let dx = curX[j] - x1;
            let dy = curY[j] - y1;
            if (dx > halfTs) dx -= ts;
            else if (dx < -halfTs) dx += ts;
            if (dy > halfTs) dy -= ts;
            else if (dy < -halfTs) dy += ts;

            const d2 = dx * dx + dy * dy;
            if (d2 > 9 && d2 < maxDistSq) {
                const k = 1.0 - Math.sqrt(d2) / maxDist;
                const bothAc = ac1 && nodes[j].accent;
                const oneAc = ac1 || nodes[j].accent;
                const alpha = Math.max(5, Math.round((bothAc ? 110 : (oneAc ? 68 : 50)) * k));
                const lineRgb = (bothAc || (oneAc && k > 0.45)) ? acRgb : baseRgb;
                const lineCol = ((alpha << 24) | lineRgb) >>> 0;
                edges.push(x1, y1, x1 + dx, y1 + dy, bothAc ? 1.4 : 1.0, lineCol);
            }
        }
    }

    const pos = (typeof get_panel_global_pos === "function") ? get_panel_global_pos() : { x: 0, y: 0 };
    const startCol = Math.floor(pos.x / ts) - 1;
    const endCol = Math.floor((pos.x + w) / ts) + 1;
    const startRow = Math.floor(pos.y / ts) - 1;
    const endRow = Math.floor((pos.y + h) / ts) + 1;

    for (let row = startRow; row <= endRow; row++) {
        const baseY = row * ts - pos.y;
        for (let col = startCol; col <= endCol; col++) {
            const baseX = col * ts - pos.x;

            for (let e = 0; e < edges.length; e += 6) {
                const x1 = baseX + edges[e];
                const y1 = baseY + edges[e + 1];
                const x2 = baseX + edges[e + 2];
                const y2 = baseY + edges[e + 3];
                if ((x1 < -4 && x2 < -4) || (x1 > w + 4 && x2 > w + 4) ||
                    (y1 < -4 && y2 < -4) || (y1 > h + 4 && y2 > h + 4)) {
                    continue;
                }
                gr.DrawLine(x1, y1, x2, y2, edges[e + 4], edges[e + 5]);
            }

            for (let i = 0; i < count; i++) {
                const x = baseX + curX[i];
                const y = baseY + curY[i];
                if (x < -12 || x > w + 12 || y < -12 || y > h + 12) continue;
                const n = nodes[i];
                const spSize = n.big ? 14 : 10;
                const half = spSize >> 1;
                const sprite = lcGetDotSprite(spSize, n.accent ? acRgb : baseRgb, n.accent, lightMode);
                gr.DrawImage(sprite, Math.round(x - half), Math.round(y - half), spSize, spSize, 0, 0, spSize, spSize);
            }
        }
    }
}

function draw_matte_bg(gr, w, h, theme) {
    if (w <= 0 || h <= 0) return;
    const bgCol = (theme && theme.bg !== undefined) ? (theme.bg >>> 0) : 0xFF111113;
    gr.FillSolidRect(0, 0, w, h, bgCol);
    lcRender(gr, w, h, theme);
}

function draw_matte_overlay(gr, w, h, theme) {
    if (w <= 0 || h <= 0) return;
    lcRender(gr, w, h, theme);
}

function reset_matte_cache() {
    lcNodesCache = null;
    for (const k in lcDotSpriteCache) {
        try { lcDotSpriteCache[k].Dispose(); } catch (e) {}
        delete lcDotSpriteCache[k];
    }
}

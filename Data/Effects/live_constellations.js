// @name.ru: Живые созвездия (анимация)
// @name.en: Living Constellations (animated)
// @animated: true

const lcCellSize = 460;
const lcNodeCount = 11;
const lcCurX = new Float32Array(lcNodeCount);
const lcCurY = new Float32Array(lcNodeCount);
const lcEdges = new Float64Array(lcNodeCount * lcNodeCount * 6);

let lcNodesCache = null;
let lcLastSeed = -1;

function lcIsLightBg(bgCol) {
    const r = (bgCol >> 16) & 0xFF;
    const g = (bgCol >> 8) & 0xFF;
    const b = bgCol & 0xFF;
    return (0.299 * r + 0.587 * g + 0.114 * b) > 135;
}

function lcGetDotSprite(size, rgbCol, isAccent, lightMode) {
    const key = "lc-dot-" + size + "-" + (rgbCol >>> 0) + "-" + (isAccent ? 1 : 0) + "-" + (lightMode ? 1 : 0);
    return get_or_create_effect_tile(key, size, size, function (g) {
        const cx = size * 0.5;
        const cy = size * 0.5;

        const haloR = size * 0.46;
        const haloAlpha = isAccent ? (lightMode ? 55 : 65) : (lightMode ? 26 : 34);
        g.FillEllipse(cx - haloR, cy - haloR, haloR * 2, haloR * 2, ((haloAlpha << 24) | (rgbCol & 0x00FFFFFF)) >>> 0);

        const coreR = Math.max(1.6, size * 0.22);
        const coreAlpha = isAccent ? (lightMode ? 200 : 225) : (lightMode ? 120 : 140);
        g.FillEllipse(cx - coreR, cy - coreR, coreR * 2, coreR * 2, ((coreAlpha << 24) | (rgbCol & 0x00FFFFFF)) >>> 0);
    });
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

    const nodes = new Array(lcNodeCount);
    for (let i = 0; i < lcNodeCount; i++) {
        nodes[i] = {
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
        };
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

    for (let i = 0; i < lcNodeCount; i++) {
        const n = nodes[i];
        let x = (n.bx + Math.sin(t * n.fx + n.px) * n.ax) % ts;
        let y = (n.by + Math.cos(t * n.fy + n.py) * n.ay) % ts;
        if (x < 0) x += ts;
        if (y < 0) y += ts;
        lcCurX[i] = x;
        lcCurY[i] = y;
    }

    const maxDist = 155;
    const maxDistSq = maxDist * maxDist;
    const invMaxDistSq = 1.0 / maxDistSq;
    let edgePtr = 0;

    for (let i = 0; i < lcNodeCount; i++) {
        const x1 = lcCurX[i];
        const y1 = lcCurY[i];
        const ac1 = nodes[i].accent;
        for (let j = i + 1; j < lcNodeCount; j++) {
            let dx = lcCurX[j] - x1;
            let dy = lcCurY[j] - y1;
            if (dx > halfTs) dx -= ts;
            else if (dx < -halfTs) dx += ts;
            if (dy > halfTs) dy -= ts;
            else if (dy < -halfTs) dy += ts;

            const d2 = dx * dx + dy * dy;
            if (d2 > 9 && d2 < maxDistSq) {
                const k = 1.0 - d2 * invMaxDistSq;
                const ac2 = nodes[j].accent;
                const bothAc = ac1 && ac2;
                const oneAc = ac1 || ac2;
                const alpha = Math.max(5, ((bothAc ? 110 : (oneAc ? 68 : 50)) * k) | 0);
                const lineRgb = (bothAc || (oneAc && k > 0.35)) ? acRgb : baseRgb;

                lcEdges[edgePtr] = x1;
                lcEdges[edgePtr + 1] = y1;
                lcEdges[edgePtr + 2] = x1 + dx;
                lcEdges[edgePtr + 3] = y1 + dy;
                lcEdges[edgePtr + 4] = bothAc ? 1.4 : 1.0;
                lcEdges[edgePtr + 5] = ((alpha << 24) | lineRgb) >>> 0;
                edgePtr += 6;
            }
        }
    }

    const pos = (typeof get_panel_global_pos === "function") ? get_panel_global_pos() : { x: 0, y: 0 };
    const startCol = Math.floor(pos.x / ts) - 1;
    const endCol = Math.floor((pos.x + w) / ts) + 1;
    const startRow = Math.floor(pos.y / ts) - 1;
    const endRow = Math.floor((pos.y + h) / ts) + 1;
    const margin = maxDist + 14;

    for (let row = startRow; row <= endRow; row++) {
        const baseY = row * ts - pos.y;
        if (baseY > h + margin || baseY + ts < -margin) continue;

        for (let col = startCol; col <= endCol; col++) {
            const baseX = col * ts - pos.x;
            if (baseX > w + margin || baseX + ts < -margin) continue;

            for (let e = 0; e < edgePtr; e += 6) {
                const x1 = baseX + lcEdges[e];
                const y1 = baseY + lcEdges[e + 1];
                const x2 = baseX + lcEdges[e + 2];
                const y2 = baseY + lcEdges[e + 3];
                if ((x1 < -4 && x2 < -4) || (x1 > w + 4 && x2 > w + 4) ||
                    (y1 < -4 && y2 < -4) || (y1 > h + 4 && y2 > h + 4)) {
                    continue;
                }
                gr.DrawLine(x1, y1, x2, y2, lcEdges[e + 4], lcEdges[e + 5]);
            }

            for (let i = 0; i < lcNodeCount; i++) {
                const x = baseX + lcCurX[i];
                const y = baseY + lcCurY[i];
                if (x < -12 || x > w + 12 || y < -12 || y > h + 12) continue;
                const n = nodes[i];
                const spSize = n.big ? 14 : 10;
                const half = spSize >> 1;
                const sprite = lcGetDotSprite(spSize, n.accent ? acRgb : baseRgb, n.accent, lightMode);
                gr.DrawImage(sprite, (x - half) | 0, (y - half) | 0, spSize, spSize, 0, 0, spSize, spSize);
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
    lcLastSeed = -1;
}

// @name.ru: Стеклянные соты (анимация)
// @name.en: Glass Honeycomb (animated)
// @animated: true

const hgRadius = 32;
const hgStepX = Math.round(hgRadius * 1.5);
const hgStepY = Math.round(hgRadius * Math.sqrt(3));
const hgGlowLevels = 8;

const hgZoneW = 680;
const hgZoneH = 480;
let hgNodesCache = null;
let hgNodesSeed = -1;

function hgIsLightBg(bgCol) {
    const r = (bgCol >> 16) & 0xFF;
    const g = (bgCol >> 8) & 0xFF;
    const b = bgCol & 0xFF;
    return (0.299 * r + 0.587 * g + 0.114 * b) > 135;
}

function hgGetHexPoints(cx, cy, r) {
    const pts = new Array(12);
    for (let i = 0; i < 6; i++) {
        const ang = (Math.PI / 3) * i;
        pts[i * 2] = cx + r * Math.cos(ang);
        pts[i * 2 + 1] = cy + r * Math.sin(ang);
    }
    return pts;
}

function hgDrawHex(g, cx, cy, r, lineW, col) {
    const pts = hgGetHexPoints(cx, cy, r);
    for (let i = 0; i < 6; i++) {
        const j = (i + 1) % 6;
        g.DrawLine(pts[i * 2], pts[i * 2 + 1], pts[j * 2], pts[j * 2 + 1], lineW, col);
    }
}

function hgGetNodes(seed) {
    const s = (seed >>> 0) || 13579;
    if (hgNodesCache && hgNodesSeed === s) {
        return hgNodesCache;
    }
    hgNodesSeed = s;
    let st = s;
    function rnd() {
        st = (Math.imul(st, 1664525) + 1013904223) >>> 0;
        return st / 4294967296;
    }

    const list = [];
    const count = 5;
    for (let i = 0; i < count; i++) {
        const rad = 145 + rnd() * 65;
        list.push({
            bx: ((i + 0.5) / count) * hgZoneW + (rnd() - 0.5) * 90,
            by: rnd() * hgZoneH,
            ax: 95 + rnd() * 110,
            ay: 75 + rnd() * 95,
            fx: (0.22 + rnd() * 0.28) * (rnd() < 0.5 ? 1 : -1),
            fy: (0.19 + rnd() * 0.26) * (rnd() < 0.5 ? 1 : -1),
            px: rnd() * Math.PI * 2,
            py: rnd() * Math.PI * 2,
            rad: rad,
            radSq: rad * rad,
            invRadSq: 1.0 / (rad * rad),
            pulseFreq: 0.45 + rnd() * 0.55,
            pulsePhase: rnd() * Math.PI * 2
        });
    }
    hgNodesCache = list;
    return list;
}

function hgGetGridTile(lightMode) {
    const cacheName = "glass-hex-crystal-v6-" + (lightMode ? "L" : "D");
    const tw = hgStepX * 4;
    const th = hgStepY * 4;

    return get_or_create_effect_tile(cacheName, tw, th, function (g) {
        const ss = 2;
        const bigW = tw * ss;
        const bigH = th * ss;

        const bigBmp = gdi.CreateImage(bigW, bigH);
        const bg = bigBmp.GetGraphics();
        bg.SetSmoothingMode(4);

        const bodyCol = ((lightMode ? 10 : 12) << 24 | 0x000000) >>> 0;
        const topFacetCol = ((lightMode ? 24 : 16) << 24 | 0xFFFFFF) >>> 0;
        const botFacetCol = ((lightMode ? 16 : 22) << 24 | 0x000000) >>> 0;
        const outerBevel = ((lightMode ? 32 : 34) << 24 | 0x000000) >>> 0;
        const innerSpec = ((lightMode ? 48 : 20) << 24 | 0xFFFFFF) >>> 0;

        const rS = hgRadius * ss;
        const sxS = hgStepX * ss;
        const syS = hgStepY * ss;

        for (let row = -1; row <= 4; row++) {
            for (let col = -1; col <= 4; col++) {
                const cx = col * sxS;
                const cy = row * syS + ((col & 1) ? (syS * 0.5) : 0);

                const outerPts = hgGetHexPoints(cx, cy, rS - 2.4);
                const innerPts = hgGetHexPoints(cx, cy, rS - 8.5);

                bg.FillPolygon(bodyCol, 0, outerPts);

                bg.FillPolygon(topFacetCol, 0, [
                    outerPts[6], outerPts[7],
                    outerPts[8], outerPts[9],
                    outerPts[10], outerPts[11],
                    innerPts[10], innerPts[11],
                    innerPts[8], innerPts[9],
                    innerPts[6], innerPts[7]
                ]);

                bg.FillPolygon(botFacetCol, 0, [
                    outerPts[0], outerPts[1],
                    outerPts[2], outerPts[3],
                    outerPts[4], outerPts[5],
                    innerPts[4], innerPts[5],
                    innerPts[2], innerPts[3],
                    innerPts[0], innerPts[1]
                ]);

                hgDrawHex(bg, cx, cy, rS - 2.2, 2.0, outerBevel);
                hgDrawHex(bg, cx, cy, rS - 8.5, 1.2, innerSpec);
            }
        }

        bigBmp.ReleaseGraphics(bg);
        g.SetInterpolationMode(7);
        g.DrawImage(bigBmp, 0, 0, tw, th, 0, 0, bigW, bigH);
        try {
            bigBmp.Dispose();
        } catch (e) {}
    });
}

function hgGetGlowAtlas(acRgb, lightMode) {
    const sz = 72;
    const key = "glass-hex-atlas-v6-" + (acRgb >>> 0) + "-" + (lightMode ? "L" : "D");
    return get_or_create_effect_tile(key, sz * hgGlowLevels, sz, function (g) {
        g.SetSmoothingMode(4);
        const cy = sz * 0.5;
        const baseOuterA = lightMode ? 20 : 24;
        const baseInnerA = lightMode ? 32 : 38;
        const baseRimA = lightMode ? 110 : 130;

        for (let lvl = 0; lvl < hgGlowLevels; lvl++) {
            const k = (lvl + 1) / hgGlowLevels;
            const cx = lvl * sz + sz * 0.5;

            const outerA = Math.max(2, Math.round(baseOuterA * k));
            const innerA = Math.max(3, Math.round(baseInnerA * k));
            const rimA = Math.max(8, Math.round(baseRimA * k));

            g.FillPolygon(((outerA << 24) | acRgb) >>> 0, 0, hgGetHexPoints(cx, cy, hgRadius - 1.5));
            g.FillPolygon(((innerA << 24) | acRgb) >>> 0, 0, hgGetHexPoints(cx, cy, hgRadius - 6.0));
            hgDrawHex(g, cx, cy, hgRadius - 1.4, 1.5, ((rimA << 24) | acRgb) >>> 0);

            if (!lightMode) {
                const pts = hgGetHexPoints(cx, cy, hgRadius - 2.2);
                const specA = Math.max(6, Math.round(85 * k));
                const specCol = ((specA << 24) | 0xFFFFFF) >>> 0;
                g.DrawLine(pts[6], pts[7], pts[8], pts[9], 1.4, specCol);
                g.DrawLine(pts[8], pts[9], pts[10], pts[11], 1.4, specCol);
            }
        }
    });
}

function hgRender(gr, w, h, theme, withBg) {
    const bgCol = (theme && theme.bg !== undefined) ? (theme.bg >>> 0) : 0xFF111113;
    const accentCol = (theme && theme.accent !== undefined) ? (theme.accent >>> 0) : 0xFFFF8C00;
    const seed = (theme && theme.effectSeed) || 13579;
    const lightMode = hgIsLightBg(bgCol);
    const acRgb = accentCol & 0x00FFFFFF;

    if (withBg) {
        gr.FillSolidRect(0, 0, w, h, bgCol);
    }

    draw_tiled_effect(gr, w, h, hgGetGridTile(lightMode));

    const pos = (typeof get_panel_global_pos === "function") ? get_panel_global_pos() : { x: 0, y: 0 };
    const atlas = hgGetGlowAtlas(acRgb, lightMode);
    const gSz = atlas.Height;
    const gHalf = gSz * 0.5;
    const t = Date.now() * 0.001;

    const nodes = hgGetNodes(seed);
    const nodeCount = nodes.length;
    const activeNodes = new Array(nodeCount);
    for (let i = 0; i < nodeCount; i++) {
        const n = nodes[i];
        let nx = (n.bx + Math.sin(t * n.fx + n.px) * n.ax) % hgZoneW;
        let ny = (n.by + Math.cos(t * n.fy + n.py) * n.ay) % hgZoneH;
        if (nx < 0) nx += hgZoneW;
        if (ny < 0) ny += hgZoneH;
        const pulse = 0.65 + 0.35 * (0.5 + 0.5 * Math.sin(t * n.pulseFreq + n.pulsePhase));
        activeNodes[i] = {
            x: nx,
            y: ny,
            rad: n.rad,
            radSq: n.radSq,
            invRadSq: n.invRadSq,
            gain: pulse
        };
    }

    const startCol = Math.floor(pos.x / hgStepX) - 1;
    const endCol = Math.floor((pos.x + w) / hgStepX) + 1;
    const startRow = Math.floor(pos.y / hgStepY) - 1;
    const endRow = Math.floor((pos.y + h) / hgStepY) + 1;
    const halfZoneW = hgZoneW * 0.5;
    const halfZoneH = hgZoneH * 0.5;

    for (let col = startCol; col <= endCol; col++) {
        const gx = col * hgStepX;
        const lx = gx - pos.x;
        const oddShift = (col & 1) ? (hgStepY * 0.5) : 0;
        let wx = gx % hgZoneW;
        if (wx < 0) wx += hgZoneW;

        for (let row = startRow; row <= endRow; row++) {
            const gy = row * hgStepY + oddShift;
            let wy = gy % hgZoneH;
            if (wy < 0) wy += hgZoneH;

            let maxK = 0;
            for (let nIdx = 0; nIdx < nodeCount; nIdx++) {
                const nd = activeNodes[nIdx];
                let dx = Math.abs(wx - nd.x);
                if (dx > halfZoneW) dx = hgZoneW - dx;
                if (dx >= nd.rad) continue;

                let dy = Math.abs(wy - nd.y);
                if (dy > halfZoneH) dy = hgZoneH - dy;
                if (dy >= nd.rad) continue;

                const d2 = dx * dx + dy * dy;
                if (d2 < nd.radSq) {
                    const u = 1.0 - d2 * nd.invRadSq;
                    const smooth = u * u * nd.gain;
                    if (smooth > maxK) maxK = smooth;
                }
            }

            if (maxK > 0.08) {
                const lvl = Math.min(hgGlowLevels - 1, (maxK * hgGlowLevels) | 0);
                const ly = gy - pos.y;
                gr.DrawImage(atlas, (lx - gHalf) | 0, (ly - gHalf) | 0, gSz, gSz, lvl * gSz, 0, gSz, gSz);
            }
        }
    }
}

function draw_matte_bg(gr, w, h, theme) {
    if (w <= 0 || h <= 0) return;
    hgRender(gr, w, h, theme, true);
}

function draw_matte_overlay(gr, w, h, theme) {
    if (w <= 0 || h <= 0) return;
    hgRender(gr, w, h, theme, false);
}

function reset_matte_cache() {
    hgNodesCache = null;
}

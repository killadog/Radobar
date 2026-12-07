// @name.ru: Стеклянные соты (анимация)
// @name.en: Glass Honeycomb (animated)
// @animated: true

const hgRadius = 25;
const hgStepX = Math.round(hgRadius * 1.5); // 38 px
const hgStepY = Math.round(hgRadius * Math.sqrt(3)); // 43 px
const hgGlowSpriteCache = {};

const hgZoneW = 620;
const hgZoneH = 440;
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
    const count = 6;
    for (let i = 0; i < count; i++) {
        list.push({
            bx: ((i + 0.5) / count) * hgZoneW + (rnd() - 0.5) * 90,
            by: rnd() * hgZoneH,
            ax: 95 + rnd() * 110,
            ay: 75 + rnd() * 95,
            fx: (0.22 + rnd() * 0.28) * (rnd() < 0.5 ? 1 : -1),
            fy: (0.19 + rnd() * 0.26) * (rnd() < 0.5 ? 1 : -1),
            px: rnd() * Math.PI * 2,
            py: rnd() * Math.PI * 2,
            rad: 135 + rnd() * 65,
            pulseFreq: 0.45 + rnd() * 0.55,
            pulsePhase: rnd() * Math.PI * 2
        });
    }
    hgNodesCache = list;
    return list;
}

// 1. Тайл толстого граненого стекла с фасками и каустическим бликом
function hgGetGridTile(lightMode) {
    const cacheName = "glass-hex-crystal-v4-" + (lightMode ? "L" : "D");
    const tw = hgStepX * 4;
    const th = hgStepY * 4;

    return get_or_create_effect_tile(cacheName, tw, th, function (g) {
        const ss = 2;
        const bigW = tw * ss;
        const bigH = th * ss;

        const bigBmp = gdi.CreateImage(bigW, bigH);
        const bg = bigBmp.GetGraphics();
        bg.SetSmoothingMode(4);

        const bodyCol = lightMode ? ((10 << 24) | 0x000000) >>> 0 : ((12 << 24) | 0x000000) >>> 0;
        const topFacetCol = lightMode ? ((24 << 24) | 0xFFFFFF) >>> 0 : ((16 << 24) | 0xFFFFFF) >>> 0;
        const botFacetCol = lightMode ? ((16 << 24) | 0x000000) >>> 0 : ((22 << 24) | 0x000000) >>> 0;
        const outerBevel = lightMode ? ((32 << 24) | 0x000000) >>> 0 : ((34 << 24) | 0x000000) >>> 0;
        const innerSpec = lightMode ? ((48 << 24) | 0xFFFFFF) >>> 0 : ((20 << 24) | 0xFFFFFF) >>> 0;

        const rS = hgRadius * ss;
        const sxS = hgStepX * ss;
        const syS = hgStepY * ss;

        for (let row = -1; row <= 4; row++) {
            for (let col = -1; col <= 4; col++) {
                const cx = col * sxS;
                const cy = row * syS + ((col & 1) ? (syS * 0.5) : 0);

                const outerPts = hgGetHexPoints(cx, cy, rS - 2.4);
                const innerPts = hgGetHexPoints(cx, cy, rS - 7.5);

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
                hgDrawHex(bg, cx, cy, rS - 7.5, 1.2, innerSpec);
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

// 2. Спрайт преломления света внутри стеклянной соты
function hgGetGlowSprite(acRgb, lightMode) {
    const key = "v4-" + (acRgb >>> 0) + "-" + (lightMode ? "L" : "D");
    if (hgGlowSpriteCache[key]) {
        return hgGlowSpriteCache[key];
    }

    const keys = Object.keys(hgGlowSpriteCache);
    if (keys.length >= 6) {
        for (let i = 0; i < keys.length; i++) {
            try {
                hgGlowSpriteCache[keys[i]].Dispose();
            } catch (e) {}
            delete hgGlowSpriteCache[keys[i]];
        }
    }

    const sz = 58;
    const cx = sz * 0.5;
    const cy = sz * 0.5;
    const bmp = gdi.CreateImage(sz, sz);
    const g = bmp.GetGraphics();
    g.SetSmoothingMode(4);

    const outerFillA = lightMode ? 22 : 26;
    const innerFillA = lightMode ? 36 : 42;
    g.FillPolygon(((outerFillA << 24) | acRgb) >>> 0, 0, hgGetHexPoints(cx, cy, hgRadius - 1.5));
    g.FillPolygon(((innerFillA << 24) | acRgb) >>> 0, 0, hgGetHexPoints(cx, cy, hgRadius - 5.2));

    const rimCol = ((lightMode ? 125 : 145) << 24 | acRgb) >>> 0;
    hgDrawHex(g, cx, cy, hgRadius - 1.4, 1.5, rimCol);

    if (!lightMode) {
        const pts = hgGetHexPoints(cx, cy, hgRadius - 2.2);
        const specCol = ((95 << 24) | 0xFFFFFF) >>> 0;
        g.DrawLine(pts[6], pts[7], pts[8], pts[9], 1.4, specCol);
        g.DrawLine(pts[8], pts[9], pts[10], pts[11], 1.4, specCol);
    }

    bmp.ReleaseGraphics(g);
    hgGlowSpriteCache[key] = bmp;
    return bmp;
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

    const pos = (typeof get_panel_global_pos === "function") ? get_panel_global_pos() : {
        x: 0,
        y: 0
    };
    const tile = hgGetGridTile(lightMode);
    const tw = tile.Width;
    const th = tile.Height;

    // 1. Выкладка стеклянной плитки
    const ox = ((pos.x % tw) + tw) % tw;
    const oy = ((pos.y % th) + th) % th;
    for (let y = -oy; y < h; y += th) {
        const dstY = Math.max(0, y);
        const srcY = dstY - y;
        const dh = Math.min(th - srcY, h - dstY);
        if (dh <= 0)
            continue;
        for (let x = -ox; x < w; x += tw) {
            const dstX = Math.max(0, x);
            const srcX = dstX - x;
            const dw = Math.min(tw - srcX, w - dstX);
            if (dw <= 0)
                continue;
            gr.DrawImage(tile, dstX, dstY, dw, dh, srcX, srcY, dw, dh);
        }
    }

    // 2. Несколько независимых световых островов, ползающих по всей плоскости
    const glowBmp = hgGetGlowSprite(acRgb, lightMode);
    const gSz = glowBmp.Width;
    const gHalf = gSz * 0.5;
    const t = Date.now() * 0.001;

    const nodes = hgGetNodes(seed);
    const activeNodes = new Array(nodes.length);
    for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        let nx = (n.bx + Math.sin(t * n.fx + n.px) * n.ax) % hgZoneW;
        let ny = (n.by + Math.cos(t * n.fy + n.py) * n.ay) % hgZoneH;
        if (nx < 0)
            nx += hgZoneW;
        if (ny < 0)
            ny += hgZoneH;
        const pulse = 0.65 + 0.35 * (0.5 + 0.5 * Math.sin(t * n.pulseFreq + n.pulsePhase));
        activeNodes[i] = {
            x: nx,
            y: ny,
            rad: n.rad,
            invRad: 1.0 / n.rad,
            gain: pulse
        };
    }

    const startCol = Math.floor(pos.x / hgStepX) - 1;
    const endCol = Math.floor((pos.x + w) / hgStepX) + 1;
    const startRow = Math.floor(pos.y / hgStepY) - 1;
    const endRow = Math.floor((pos.y + h) / hgStepY) + 1;

    for (let col = startCol; col <= endCol; col++) {
        const gx = col * hgStepX;
        const lx = gx - pos.x;
        const oddShift = (col & 1) ? (hgStepY * 0.5) : 0;
        let wx = gx % hgZoneW;
        if (wx < 0)
            wx += hgZoneW;

        for (let row = startRow; row <= endRow; row++) {
            const gy = row * hgStepY + oddShift;
            let wy = gy % hgZoneH;
            if (wy < 0)
                wy += hgZoneH;

            let maxK = 0;
            for (let nIdx = 0; nIdx < activeNodes.length; nIdx++) {
                const nd = activeNodes[nIdx];
                let dx = Math.abs(wx - nd.x);
                if (dx > hgZoneW * 0.5)
                    dx = hgZoneW - dx;
                if (dx >= nd.rad)
                    continue;

                let dy = Math.abs(wy - nd.y);
                if (dy > hgZoneH * 0.5)
                    dy = hgZoneH - dy;
                if (dy >= nd.rad)
                    continue;

                const dist = Math.sqrt(dx * dx + dy * dy);
                if (dist < nd.rad) {
                    const u = 1.0 - dist * nd.invRad;
                    const smooth = u * u * (3.0 - 2.0 * u) * nd.gain;
                    if (smooth > maxK)
                        maxK = smooth;
                }
            }

            if (maxK > 0.04) {
                const alpha = Math.min(255, Math.round(maxK * 225));
                const ly = gy - pos.y;
                gr.DrawImage(glowBmp, Math.round(lx - gHalf), Math.round(ly - gHalf), gSz, gSz, 0, 0, gSz, gSz, 0, alpha);
            }
        }
    }
}

function draw_matte_bg(gr, w, h, theme) {
    if (w <= 0 || h <= 0)
        return;
    hgRender(gr, w, h, theme, true);
}

function draw_matte_overlay(gr, w, h, theme) {
    if (w <= 0 || h <= 0)
        return;
    hgRender(gr, w, h, theme, false);
}
function reset_matte_cache() {
    hgNodesCache = null;
    for (const k in hgGlowSpriteCache) {
        try {
            hgGlowSpriteCache[k].Dispose();
        } catch (e) {}
        delete hgGlowSpriteCache[k];
    }
}

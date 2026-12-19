// @name.ru: Стеклянные соты (анимация)
// @name.en: Glass Honeycomb (animated)
// @animated: true

const hgRadius = 40;
const hgStepX = Math.round(hgRadius * 1.5);
const hgStepY = Math.round(hgRadius * Math.sqrt(3));
const hgGlowLevels = 6;
const hgSpriteSz = 80;

const hgZoneW = 760;
const hgZoneH = 540;

let hgNodesCache = null;
let hgNodesSeed = -1;

let hgLastTick = -1;
let hgLastTickSeed = -1;
let hgActiveNodesCache = null;

let hgCellLvlBuf = new Uint8Array(4096);
let hgDirtyList = new Int32Array(2048);
let hgSpritesCache = null;
let hgSpritesKey = "";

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
    const count = 3;
    for (let i = 0; i < count; i++) {
        const rad = 115 + rnd() * 40;
        list.push({
            bx: ((i + 0.5) / count) * hgZoneW + (rnd() - 0.5) * 90,
            by: rnd() * hgZoneH,
            ax: 105 + rnd() * 110,
            ay: 85 + rnd() * 95,
            fx: (0.20 + rnd() * 0.25) * (rnd() < 0.5 ? 1 : -1),
            fy: (0.18 + rnd() * 0.24) * (rnd() < 0.5 ? 1 : -1),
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
    hgLastTick = -1;
    return list;
}

function hgGetActiveNodes(seed) {
    const s = (seed >>> 0) || 13579;
    const tick = (Date.now() / 45) | 0;
    if (hgActiveNodesCache && hgLastTick === tick && hgLastTickSeed === s) {
        return hgActiveNodesCache;
    }
    hgLastTick = tick;
    hgLastTickSeed = s;

    const nodes = hgGetNodes(s);
    const nodeCount = nodes.length;
    if (!hgActiveNodesCache || hgActiveNodesCache.length !== nodeCount) {
        hgActiveNodesCache = new Array(nodeCount);
    }

    const t = Date.now() * 0.001;
    const bassBoost = (typeof LIVE_AUDIO_STATE !== "undefined" && LIVE_AUDIO_STATE)
        ? Math.max(0, Math.min(1, Number(LIVE_AUDIO_STATE.bass) || 0)) * 0.25
        : 0;
    for (let i = 0; i < nodeCount; i++) {
        const n = nodes[i];
        let nx = (n.bx + Math.sin(t * n.fx + n.px) * n.ax) % hgZoneW;
        let ny = (n.by + Math.cos(t * n.fy + n.py) * n.ay) % hgZoneH;
        if (nx < 0)
            nx += hgZoneW;
        if (ny < 0)
            ny += hgZoneH;
        const pulse = Math.min(1.15, 0.58 + 0.35 * (0.5 + 0.5 * Math.sin(t * n.pulseFreq + n.pulsePhase)) + bassBoost);
        hgActiveNodesCache[i] = {
            x: nx,
            y: ny,
            rad: n.rad,
            radSq: n.radSq,
            invRadSq: n.invRadSq,
            gain: pulse
        };
    }
    return hgActiveNodesCache;
}

function hgGetSolidGridTile(bgCol, lightMode) {
    const cacheName = "glass-hex-solid-v9-" + (bgCol >>> 0) + "-" + (lightMode ? "L" : "D");
    const tw = hgStepX * 4;
    const th = hgStepY * 4;

    return get_or_create_effect_tile(cacheName, tw, th, function (g) {
        const ss = 2;
        const bigW = tw * ss;
        const bigH = th * ss;

        const bigBmp = gdi.CreateImage(bigW, bigH);
        const bg = bigBmp.GetGraphics();
        bg.SetSmoothingMode(4);
        bg.FillSolidRect(0, 0, bigW, bigH, bgCol);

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

                const outerPts = hgGetHexPoints(cx, cy, rS - 2.6);
                const innerPts = hgGetHexPoints(cx, cy, rS - 9.5);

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

                hgDrawHex(bg, cx, cy, rS - 2.4, 2.0, outerBevel);
                hgDrawHex(bg, cx, cy, rS - 9.5, 1.2, innerSpec);
            }
        }

        bigBmp.ReleaseGraphics(bg);
        g.SetInterpolationMode(7);
        g.DrawImage(bigBmp, 0, 0, tw, th, 0, 0, bigW, bigH);
        try {
            bigBmp.Dispose();
        } catch (e) { }
    });
}

function hgGetLevelSprite(lvl, acRgb, lightMode) {
    const key = "glass-hex-lvl-v9-" + lvl + "-" + (acRgb >>> 0) + "-" + (lightMode ? "L" : "D");
    return get_or_create_effect_tile(key, hgSpriteSz, hgSpriteSz, function (g) {
        g.SetSmoothingMode(4);
        const cx = hgSpriteSz * 0.5;
        const cy = hgSpriteSz * 0.5;
        const k = Math.pow((lvl + 1) / hgGlowLevels, 1.35);

        const baseOuterA = lightMode ? 22 : 26;
        const baseInnerA = lightMode ? 34 : 40;
        const baseRimA = lightMode ? 115 : 135;

        const outerA = Math.max(2, Math.round(baseOuterA * k));
        const innerA = Math.max(3, Math.round(baseInnerA * k));
        const rimA = Math.max(8, Math.round(baseRimA * k));

        g.FillPolygon(((outerA << 24) | acRgb) >>> 0, 0, hgGetHexPoints(cx, cy, hgRadius - 1.6));
        g.FillPolygon(((innerA << 24) | acRgb) >>> 0, 0, hgGetHexPoints(cx, cy, hgRadius - 7.0));
        hgDrawHex(g, cx, cy, hgRadius - 1.5, 1.6, ((rimA << 24) | acRgb) >>> 0);

        if (!lightMode) {
            const pts = hgGetHexPoints(cx, cy, hgRadius - 2.4);
            const specA = Math.max(6, Math.round(85 * k));
            const specCol = ((specA << 24) | 0xFFFFFF) >>> 0;
            g.DrawLine(pts[6], pts[7], pts[8], pts[9], 1.4, specCol);
            g.DrawLine(pts[8], pts[9], pts[10], pts[11], 1.4, specCol);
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
        draw_tiled_effect(gr, w, h, hgGetSolidGridTile(bgCol, lightMode));
    }

    const pos = (typeof get_panel_global_pos === "function") ? get_panel_global_pos() : { x: 0, y: 0 };
    const spKey = (acRgb >>> 0) + "-" + (lightMode ? "L" : "D");
    if (!hgSpritesCache || hgSpritesKey !== spKey) {
        hgSpritesKey = spKey;
        hgSpritesCache = new Array(hgGlowLevels);
        for (let l = 0; l < hgGlowLevels; l++) {
            hgSpritesCache[l] = hgGetLevelSprite(l, acRgb, lightMode);
        }
    }
    const sprites = hgSpritesCache;
    const gSz = hgSpriteSz;
    const gHalf = gSz * 0.5;

    const activeNodes = hgGetActiveNodes(seed);
    const nodeCount = activeNodes.length;

    const startCol = Math.floor(pos.x / hgStepX) - 1;
    const endCol = Math.floor((pos.x + w) / hgStepX) + 1;
    const startRow = Math.floor(pos.y / hgStepY) - 1;
    const endRow = Math.floor((pos.y + h) / hgStepY) + 1;

    const colsSpan = endCol - startCol + 1;
    const rowsSpan = endRow - startRow + 1;
    const totalCells = colsSpan * rowsSpan;
    if (totalCells <= 0)
        return;

    if (hgCellLvlBuf.length < totalCells) {
        hgCellLvlBuf = new Uint8Array(totalCells + 512);
    }
    if (hgDirtyList.length < totalCells) {
        hgDirtyList = new Int32Array(totalCells + 512);
    }

    let dirtyCount = 0;

    const minTileX = Math.floor(pos.x / hgZoneW) - 1;
    const maxTileX = Math.floor((pos.x + w) / hgZoneW) + 1;
    const minTileY = Math.floor(pos.y / hgZoneH) - 1;
    const maxTileY = Math.floor((pos.y + h) / hgZoneH) + 1;

    for (let nIdx = 0; nIdx < nodeCount; nIdx++) {
        const nd = activeNodes[nIdx];
        const rad = nd.rad;
        const radSq = nd.radSq;
        const invRadSq = nd.invRadSq;
        const gain = nd.gain;

        for (let tx = minTileX; tx <= maxTileX; tx++) {
            const worldNodeX = tx * hgZoneW + nd.x;
            if (worldNodeX + rad < pos.x - hgStepX || worldNodeX - rad > pos.x + w + hgStepX) {
                continue;
            }
            const c0 = Math.max(startCol, Math.floor((worldNodeX - rad) / hgStepX));
            const c1 = Math.min(endCol, Math.ceil((worldNodeX + rad) / hgStepX));
            for (let ty = minTileY; ty <= maxTileY; ty++) {
                const worldNodeY = ty * hgZoneH + nd.y;
                if (worldNodeY + rad < pos.y - hgStepY || worldNodeY - rad > pos.y + h + hgStepY) {
                    continue;
                }
                const r0 = Math.max(startRow, Math.floor((worldNodeY - rad) / hgStepY) - 1);
                const r1 = Math.min(endRow, Math.ceil((worldNodeY + rad) / hgStepY) + 1);
                for (let col = c0; col <= c1; col++) {
                    const gx = col * hgStepX;
                    const dx = gx - worldNodeX;
                    const dx2 = dx * dx;
                    if (dx2 >= radSq)
                        continue;
                    const oddShift = (col & 1) ? (hgStepY * 0.5) : 0;
                    const colOffset = (col - startCol) * rowsSpan;
                    for (let row = r0; row <= r1; row++) {
                        const gy = row * hgStepY + oddShift;
                        const dy = gy - worldNodeY;
                        const d2 = dx2 + dy * dy;
                        if (d2 >= radSq)
                            continue;
                        const u = 1.0 - d2 * invRadSq;
                        const smooth = u * u * gain;
                        if (smooth <= 0.16)
                            continue;
                        const lvl = Math.min(hgGlowLevels, ((smooth * hgGlowLevels) | 0) + 1);
                        const cellIdx = colOffset + (row - startRow);
                        const prevLvl = hgCellLvlBuf[cellIdx];
                        if (prevLvl === 0) {
                            hgDirtyList[dirtyCount++] = cellIdx;
                            hgCellLvlBuf[cellIdx] = lvl;
                        } else if (lvl > prevLvl) {
                            hgCellLvlBuf[cellIdx] = lvl;
                        }
                    }
                }
            }
        }
    }
    gr.SetInterpolationMode(0);
    for (let d = 0; d < dirtyCount; d++) {
        const cellIdx = hgDirtyList[d];
        const lvl = hgCellLvlBuf[cellIdx] - 1;
        hgCellLvlBuf[cellIdx] = 0;
        const cRel = (cellIdx / rowsSpan) | 0;
        const rRel = cellIdx - cRel * rowsSpan;
        const col = startCol + cRel;
        const row = startRow + rRel;
        const lx = col * hgStepX - pos.x;
        const ly = row * hgStepY + ((col & 1) ? (hgStepY * 0.5) : 0) - pos.y;
        const sp = sprites[lvl];
        gr.DrawImage(sp, (lx - gHalf) | 0, (ly - gHalf) | 0, gSz, gSz, 0, 0, gSz, gSz);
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
    hgActiveNodesCache = null;
    hgSpritesCache = null;
    hgSpritesKey = "";
    hgLastTick = -1;
}
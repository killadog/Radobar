// @name.ru: Световые орбы (анимация)
// @name.en: Ambient Orbs (animated)
// @animated: true

const aoZoneW = 980;
const aoZoneH = 660;
let aoOrbsCache = null;
let aoLastSeed = -1;

function aoIsLightBg(bgCol) {
    const r = (bgCol >> 16) & 0xFF;
    const g = (bgCol >> 8) & 0xFF;
    const b = bgCol & 0xFF;
    return (0.299 * r + 0.587 * g + 0.114 * b) > 135;
}

function aoShiftHueRgb(rgb, degShift, satScale, lightShift) {
    let r = ((rgb >> 16) & 0xFF) / 255;
    let g = ((rgb >> 8) & 0xFF) / 255;
    let b = (rgb & 0xFF) / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    let h = 0, s = 0, l = (max + min) * 0.5;
    if (max !== min) {
        const d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
        else if (max === g) h = ((b - r) / d + 2) / 6;
        else h = ((r - g) / d + 4) / 6;
    }
    h = (((h * 360 + degShift) % 360 + 360) % 360) / 360;
    s = Math.max(0.18, Math.min(1.0, s * satScale));
    l = Math.max(0.22, Math.min(0.78, l + lightShift));

    function hue2rgb(p, q, t) {
        if (t < 0) t += 1;
        if (t > 1) t -= 1;
        if (t < 1 / 6) return p + (q - p) * 6 * t;
        if (t < 1 / 2) return q;
        if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
        return p;
    }
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    const nr = Math.round(hue2rgb(p, q, h + 1 / 3) * 255);
    const ng = Math.round(hue2rgb(p, q, h) * 255);
    const nb = Math.round(hue2rgb(p, q, h - 1 / 3) * 255);
    return ((nr << 16) | (ng << 8) | nb) >>> 0;
}

function aoGetOrbSprite(size, rgbCol, peakAlpha) {
    const key = "ao-orb-v4-" + size + "-" + (rgbCol >>> 0) + "-a" + peakAlpha;
    return get_or_create_effect_tile(key, size, size, function (g) {
        g.SetSmoothingMode(4);
        const cx = size * 0.5;
        const cy = size * 0.5;
        const maxR = size * 0.495;
        const steps = 64;
        const rgb = rgbCol & 0x00FFFFFF;

        for (let i = steps; i >= 1; i--) {
            const t = i / steps;
            const rad = maxR * t;
            const gauss = Math.exp(-t * t * 4.35) * (1.0 - t * t);
            const alpha = Math.round(peakAlpha * Math.max(0, gauss));
            if (alpha < 1) continue;
            g.FillEllipse(cx - rad, cy - rad, rad * 2, rad * 2, ((alpha << 24) | rgb) >>> 0);
        }
    });
}

function aoGetOrbs(seed) {
    const s = (seed >>> 0) || 847291;
    if (aoOrbsCache && aoLastSeed === s) {
        return aoOrbsCache;
    }
    aoLastSeed = s;
    let st = s;
    function rnd() {
        st = (Math.imul(st, 1664525) + 1013904223) >>> 0;
        return st / 4294967296;
    }

    const list = [];
    const count = 7;
    for (let i = 0; i < count; i++) {
        list.push({
            bx: ((i + 0.5) / count) * aoZoneW,
            by: (0.18 + (i % 3) * 0.31) * aoZoneH + (rnd() - 0.5) * 90,
            ax: 165 + rnd() * 115,
            ay: 110 + rnd() * 95,
            fx: (0.14 + rnd() * 0.14) * (rnd() < 0.5 ? 1 : -1),
            fy: (0.12 + rnd() * 0.14) * (rnd() < 0.5 ? 1 : -1),
            px: rnd() * Math.PI * 2,
            py: rnd() * Math.PI * 2,
            size: i % 2 === 0 ? 380 : 320,
            colorMode: i % 3
        });
    }
    aoOrbsCache = list;
    return list;
}

function aoRender(gr, w, h, theme, withBg) {
    const bgCol = (theme && theme.bg !== undefined) ? (theme.bg >>> 0) : 0xFF111113;
    const accentCol = (theme && theme.accent !== undefined) ? (theme.accent >>> 0) : 0xFFFF8C00;
    const seed = (theme && theme.effectSeed) || 847291;
    const lightMode = aoIsLightBg(bgCol);
    const acRgb = accentCol & 0x00FFFFFF;

    if (withBg) {
        gr.FillSolidRect(0, 0, w, h, bgCol);
    }

    const altRgb1 = aoShiftHueRgb(acRgb, 38, 0.92, lightMode ? -0.04 : 0.05);
    const altRgb2 = aoShiftHueRgb(acRgb, -42, 0.88, lightMode ? -0.03 : 0.04);

    const peakMain = withBg ? (lightMode ? 11 : 13) : (lightMode ? 7 : 9);
    const peakAlt = withBg ? (lightMode ? 10 : 12) : (lightMode ? 6 : 8);

    const pos = (typeof get_panel_global_pos === "function") ? get_panel_global_pos() : { x: 0, y: 0 };
    const t = Date.now() * 0.001;
    const orbs = aoGetOrbs(seed);
    gr.SetInterpolationMode(0);

    for (let i = 0; i < orbs.length; i++) {
        const o = orbs[i];
        const phX = t * o.fx + o.px;
        const phY = t * o.fy + o.py;
        let nx = (o.bx + (Math.sin(phX) + 0.32 * Math.sin(phX * 2.1 + 0.7)) * o.ax) % aoZoneW;
        let ny = (o.by + (Math.cos(phY) + 0.32 * Math.cos(phY * 1.9 + 1.1)) * o.ay) % aoZoneH;
        if (nx < 0) nx += aoZoneW;
        if (ny < 0) ny += aoZoneH;

        const sz = o.size;
        const half = sz * 0.5;
        const orbRgb = o.colorMode === 0 ? acRgb : (o.colorMode === 1 ? altRgb1 : altRgb2);
        const orbPeak = o.colorMode === 0 ? peakMain : peakAlt;
        const sprite = aoGetOrbSprite(sz, orbRgb, orbPeak);

        const minTx = Math.floor((pos.x - half - nx) / aoZoneW);
        const maxTx = Math.floor((pos.x + w + half - nx) / aoZoneW);
        const minTy = Math.floor((pos.y - half - ny) / aoZoneH);
        const maxTy = Math.floor((pos.y + h + half - ny) / aoZoneH);

        for (let ty = minTy; ty <= maxTy; ty++) {
            const ly = (ny + ty * aoZoneH - pos.y - half) | 0;
            if (ly + sz < 0 || ly > h) continue;

            for (let tx = minTx; tx <= maxTx; tx++) {
                const lx = (nx + tx * aoZoneW - pos.x - half) | 0;
                if (lx + sz < 0 || lx > w) continue;

                gr.DrawImage(sprite, lx, ly, sz, sz, 0, 0, sz, sz);
            }
        }
    }
}

function draw_matte_bg(gr, w, h, theme) {
    if (w <= 0 || h <= 0) return;
    aoRender(gr, w, h, theme, true);
}

function draw_matte_overlay(gr, w, h, theme) {
    if (w <= 0 || h <= 0) return;
    aoRender(gr, w, h, theme, false);
}

function reset_matte_cache() {
    aoOrbsCache = null;
}

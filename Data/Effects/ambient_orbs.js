// @name.ru: Световые орбы (анимация)
// @name.en: Ambient Orbs (animated)
// @animated: true

const aoZoneW = 860;
const aoZoneH = 560;
let aoOrbsCache = null;
let aoLastSeed = -1;

function aoIsLightBg(bgCol) {
    const r = (bgCol >> 16) & 0xFF;
    const g = (bgCol >> 8) & 0xFF;
    const b = bgCol & 0xFF;
    return (0.299 * r + 0.587 * g + 0.114 * b) > 135;
}

function aoGetOrbSprite(size, rgbCol, peakAlpha) {
    const key = "ao-orb-v2-" + size + "-" + (rgbCol >>> 0) + "-a" + peakAlpha;
    return get_or_create_effect_tile(key, size, size, function (g) {
        g.SetSmoothingMode(4);
        const cx = size * 0.5;
        const cy = size * 0.5;
        const maxR = size * 0.48;
        const steps = 16;
        const rgb = rgbCol & 0x00FFFFFF;

        for (let i = steps; i >= 1; i--) {
            const t = i / steps;
            const rad = maxR * t;
            const falloff = 1.0 - t * 0.72;
            const alpha = Math.max(1, Math.round(peakAlpha * falloff));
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
    const count = 5;
    for (let i = 0; i < count; i++) {
        list.push({
            bx: ((i + 0.5) / count) * aoZoneW,
            by: (0.22 + (i % 2) * 0.52) * aoZoneH + (rnd() - 0.5) * 90,
            ax: 130 + rnd() * 90,
            ay: 90 + rnd() * 75,
            fx: (0.20 + rnd() * 0.18) * (rnd() < 0.5 ? 1 : -1),
            fy: (0.16 + rnd() * 0.18) * (rnd() < 0.5 ? 1 : -1),
            px: rnd() * Math.PI * 2,
            py: rnd() * Math.PI * 2,
            size: i % 2 === 0 ? 360 : 300,
            isAltColor: (i === 1 || i === 3)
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

    const r = (acRgb >> 16) & 0xFF;
    const g = (acRgb >> 8) & 0xFF;
    const b = acRgb & 0xFF;
    const altRgb = (((Math.min(255, Math.round(r * 0.60 + 60))) << 16) |
                    ((Math.min(255, Math.round(g * 0.75 + 50))) << 8) |
                    (Math.min(255, Math.round(b * 0.85 + 80)))) >>> 0;

    const peakMain = withBg ? (lightMode ? 11 : 14) : (lightMode ? 7 : 9);
    const peakAlt = withBg ? (lightMode ? 9 : 12) : (lightMode ? 6 : 8);

    const pos = (typeof get_panel_global_pos === "function") ? get_panel_global_pos() : { x: 0, y: 0 };
    const t = Date.now() * 0.001;
    const orbs = aoGetOrbs(seed);

    for (let i = 0; i < orbs.length; i++) {
        const o = orbs[i];
        let nx = (o.bx + Math.sin(t * o.fx + o.px) * o.ax) % aoZoneW;
        let ny = (o.by + Math.cos(t * o.fy + o.py) * o.ay) % aoZoneH;
        if (nx < 0) nx += aoZoneW;
        if (ny < 0) ny += aoZoneH;

        const sz = o.size;
        const half = sz * 0.5;
        const sprite = aoGetOrbSprite(sz, o.isAltColor ? altRgb : acRgb, o.isAltColor ? peakAlt : peakMain);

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

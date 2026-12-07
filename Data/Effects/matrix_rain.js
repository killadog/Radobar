// @name.ru: Матрица (анимация)
// @name.en: Matrix Rain (animated)
// @animated: true

/* ============================================================================
НАСТРОЙКИ ЭФФЕКТА «МАТРИЦА» — можно менять значения ниже
============================================================================
glyphs          : Набор символов (японская катакана + цифры и знаки).
                  Примечание: шрифт "MS Gothic" или "Yu Gothic UI" лучше всего
                  отображает японские иероглифы без квадратиков.
fontFamily      : Шрифт для символов ("MS Gothic", "Yu Gothic UI", "Consolas").
fontSize        : Размер символов в пикселях (рекомендуется 12–16).
colWidth        : Ширина одной колонки в пикселях (обычно fontSize + 4).
rowHeight       : Высота одной строки в пикселях (обычно fontSize + 5).

density         : Плотность дождя от 0.1 до 1.0 (0.65 = 65% колонок активны,
                  1.0 = дождь идёт во всех колонках подряд).
minSpeed        : Минимальная скорость падения капель (пикселей в секунду).
maxSpeed        : Максимальная скорость падения капель (пикселей в секунду).
minTrailLen     : Минимальная длина хвоста капли (в символах, от 4 до 24).
maxTrailLen     : Максимальная длина хвоста капли (в символах, до 24).
swapRateMin     : Мин. скорость мерцания/смены символов в ленте (раз в секунду).
swapRateMax     : Макс. скорость мерцания/смены символов в ленте (раз в секунду).

headBrightness  : Осветление головного (нижнего) символа к белому (0.0 .. 1.0).
headAlpha       : Непрозрачность головного символа (0 .. 255).
trailMaxAlpha   : Максимальная непрозрачность хвоста сразу за головой (0 .. 255).
trailFadePower  : Плавность затухания хвоста (1.0 = линейно, 1.6 = резкий спад).
overlayAlpha    : Яркость эффекта поверх светлого центра списка треков (0 .. 255).
============================================================================ */

const MR_SETTINGS = {
    glyphs: "ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ0123456789Z<>+-=*:",
    fontFamily: "MS Gothic",
    fontSize: 13,
    colWidth: 17,
    rowHeight: 18,

    density: 0.65,
    minSpeed: 80,
    maxSpeed: 230,
    minTrailLen: 9,
    maxTrailLen: 18,
    swapRateMin: 1.5,
    swapRateMax: 4.0,

    headBrightness: 0.82,
    headAlpha: 245,
    trailMaxAlpha: 205,
    trailFadePower: 1.5,
    overlayAlpha: 145
};

const MR_STRIP_VARIANTS = 8;

let mrStripsAtlas = null;
let mrAtlasKey = "";
let mrColsCache = null;
let mrLastSeed = -1;

// Запекаем 8 готовых вертикальных лент-шлейфов (1 вызов DrawImage на весь столбец)
function mrGetStripsAtlas(accentCol) {
    const ar = (accentCol >> 16) & 0xFF;
    const ag = (accentCol >> 8) & 0xFF;
    const ab = accentCol & 0xFF;
    const maxLen = Math.max(4, Math.min(32, MR_SETTINGS.maxTrailLen));
    const minLen = Math.max(2, Math.min(maxLen, MR_SETTINGS.minTrailLen));
    const cw = Math.max(8, MR_SETTINGS.colWidth);
    const rh = Math.max(8, MR_SETTINGS.rowHeight);

    const key = [
        ar, ag, ab,
        MR_SETTINGS.fontFamily, MR_SETTINGS.fontSize,
        cw, rh, minLen, maxLen,
        MR_SETTINGS.headBrightness, MR_SETTINGS.headAlpha,
        MR_SETTINGS.trailMaxAlpha, MR_SETTINGS.trailFadePower
    ].join("_");

    if (mrStripsAtlas && mrAtlasKey === key) {
        return mrStripsAtlas;
    }

    if (mrStripsAtlas) {
        try {
            mrStripsAtlas.Dispose();
        } catch (e) {}
        mrStripsAtlas = null;
    }

    const aw = MR_STRIP_VARIANTS * cw;
    const ah = maxLen * rh;

    const bmp = gdi.CreateImage(aw, ah);
    const g = bmp.GetGraphics();
    const fnt = gdi.Font(MR_SETTINGS.fontFamily, MR_SETTINGS.fontSize, 1);

    const hbBoost = Math.max(0, Math.min(1, MR_SETTINGS.headBrightness));
    const hr = Math.min(255, Math.round(ar + (255 - ar) * hbBoost));
    const hg = Math.min(255, Math.round(ag + (255 - ag) * hbBoost));
    const hb = Math.min(255, Math.round(ab + (255 - ab) * hbBoost));

    let st = 1337;
    function rnd() {
        st = (Math.imul(st, 1664525) + 1013904223) >>> 0;
        return st / 4294967296;
    }

    const glyphStr = MR_SETTINGS.glyphs || "01";
    const count = glyphStr.length;
    const span = Math.max(1, maxLen - minLen + 1);

    for (let v = 0; v < MR_STRIP_VARIANTS; v++) {
        const len = minLen + (v % span);
        const px = v * cw;
        for (let step = 0; step < len; step++) {
            const rowFromTop = (maxLen - 1) - step;
            const py = rowFromTop * rh;

            let col;
            if (step === 0) {
                const ha = Math.max(10, Math.min(255, Math.round(MR_SETTINGS.headAlpha)));
                col = ((ha << 24) | (hr << 16) | (hg << 8) | hb) >>> 0;
            } else {
                const t = 1.0 - (step / len);
                const alpha = Math.max(10, Math.min(255, Math.round(Math.pow(t, MR_SETTINGS.trailFadePower) * MR_SETTINGS.trailMaxAlpha)));
                col = ((alpha << 24) | (ar << 16) | (ag << 8) | ab) >>> 0;
            }

            const ch = glyphStr.charAt(Math.floor(rnd() * count));
            g.GdiDrawText(ch, fnt, col, px, py, cw, rh, 0x1 | 0x4 | 0x20);
        }
    }

    bmp.ReleaseGraphics(g);
    mrStripsAtlas = bmp;
    mrAtlasKey = key;
    return mrStripsAtlas;
}

function mrInitCols(seed) {
    const s = (seed >>> 0) || 90210;
    const cfgSig = s + "_" + MR_SETTINGS.density + "_" + MR_SETTINGS.minSpeed + "_" + MR_SETTINGS.maxSpeed;
    if (mrColsCache && mrLastSeed === cfgSig) {
        return mrColsCache;
    }
    mrLastSeed = cfgSig;

    let st = s;
    function rnd() {
        st = (Math.imul(st, 1664525) + 1013904223) >>> 0;
        return st / 4294967296;
    }

    const maxCols = 220;
    const dens = Math.max(0.05, Math.min(1.0, MR_SETTINGS.density));
    const minSpd = Math.max(10, MR_SETTINGS.minSpeed);
    const maxSpd = Math.max(minSpd, MR_SETTINGS.maxSpeed);
    const minSwp = Math.max(0.1, MR_SETTINGS.swapRateMin);
    const maxSwp = Math.max(minSwp, MR_SETTINGS.swapRateMax);

    const cols = [];
    for (let c = 0; c < maxCols; c++) {
        cols.push({
            skip: rnd() > dens,
            speed: minSpd + rnd() * (maxSpd - minSpd),
            cyclePx: 640 + Math.floor(rnd() * 480),
            phasePx: rnd() * 1100,
            variant: Math.floor(rnd() * MR_STRIP_VARIANTS),
            swapRate: minSwp + rnd() * (maxSwp - minSwp)
        });
    }
    mrColsCache = cols;
    return mrColsCache;
}

function mrRender(gr, w, h, theme, withBg) {
    if (w <= 0 || h <= 0)
        return;

    const bgCol = (theme && theme.bg !== undefined) ? (theme.bg >>> 0) : 0xFF111113;
    const accentCol = (theme && theme.accent !== undefined) ? (theme.accent >>> 0) : 0xFF00FF41;
    const seed = (theme && theme.effectSeed) || 90210;

    if (withBg) {
        gr.FillSolidRect(0, 0, w, h, bgCol);
    }

    const atlas = mrGetStripsAtlas(accentCol);
    const cols = mrInitCols(seed);
    if (!atlas || !cols)
        return;

    const pos = (typeof get_panel_global_pos === "function") ? get_panel_global_pos() : { x: 0, y: 0 };
    const isPreviewBox = (w <= 460 && h <= 100 && pos.x === 0 && pos.y === 0);
    const offX = isPreviewBox ? 0 : (pos.x || 0);
    const offY = isPreviewBox ? 0 : (pos.y || 0);

    const cw = Math.max(8, MR_SETTINGS.colWidth);
    const rh = Math.max(8, MR_SETTINGS.rowHeight);
    const maxLen = Math.max(4, Math.min(32, MR_SETTINGS.maxTrailLen));
    const stripH = maxLen * rh;

    const nowSec = Date.now() * 0.001;
    const totalCols = cols.length;
    const drawAlpha = withBg ? 255 : Math.max(0, Math.min(255, Math.round(MR_SETTINGS.overlayAlpha)));

    const firstCol = Math.max(0, Math.floor(offX / cw));
    const lastCol = Math.floor((offX + w) / cw);

    for (let col = firstCol; col <= lastCol; col++) {
        const cfg = cols[col % totalCols];
        if (!cfg || cfg.skip)
            continue;

        const localX = col * cw - offX;
        const cycle = cfg.cyclePx;
        const headGlobalY = (nowSec * cfg.speed + cfg.phasePx) % cycle;

        const vIdx = (cfg.variant + Math.floor(nowSec * cfg.swapRate)) % MR_STRIP_VARIANTS;
        const srcX = vIdx * cw;

        for (let k = -1; k <= 1; k++) {
            const bottomY = headGlobalY + k * cycle - offY;
            const topY = bottomY - stripH;
            if (bottomY < 0 || topY > h)
                continue;

            gr.DrawImage(
                atlas,
                localX, Math.round(topY), cw, stripH,
                srcX, 0, cw, stripH,
                0, drawAlpha
            );
        }
    }
}

function draw_matte_bg(gr, w, h, theme) {
    if (w <= 0 || h <= 0)
        return;
    mrRender(gr, w, h, theme, true);
}

function draw_matte_overlay(gr, w, h, theme) {
    if (w <= 0 || h <= 0)
        return;
    mrRender(gr, w, h, theme, false);
}

function reset_matte_cache() {
    mrColsCache = null;
    if (mrStripsAtlas) {
        try {
            mrStripsAtlas.Dispose();
        } catch (e) {}
        mrStripsAtlas = null;
    }
    mrAtlasKey = "";
}

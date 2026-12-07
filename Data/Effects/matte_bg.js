// @name.ru: Матовый шум
// @name.en: Matte Noise
/* ============================================================================
   НАСТРОЙКИ ТЕКСТУРЫ (можно менять значения ниже и сохранить файл)
   ============================================================================
   tileSize         : Размер базового квадрата текстуры в пикселях (128, 256 и т.д.).
                      При увеличении в 2 раза (с 128 до 256) умножайте totalDots и
                      scratchesCount на 4, чтобы сохранить плотность рисунка.
   totalDots        : Общее количество точек на один квадрат.
   darkRatio        : Доля тёмных точек от 0.0 до 1.0 (0.5 = 50% тёмных и 50% светлых).
   maxContrast      : Максимальная контрастность точек от 0.1 до 1.0 (0.5 = 50% от фона).
   bigDotChance     : Шанс появления крупных точек 2x2 и 3x2 (0.0 = только 1px, 0.30 = много).
   craterChance     : Шанс «микрократера» (тёмная точка + светлый блик рядом для 3D-объёма).
   scratchesCount   : Количество тонких микроцарапин на квадрат (0 = убрать царапины).
   scratchAngle     : Направление царапин:
                      'random'     — в случайные стороны (эффект потёртого пластика/камня)
                      'horizontal' — горизонтальная шлифовка (эффект брашированного металла)
                      'diagonal'   — диагональные потёртости
   randomizeOnStart : true  — при каждом запуске плеера и смене любого цвета генерировать
                              новый случайный узор (параметр seed при этом игнорируется)
                      false — «заморозить» один постоянный узор по числу из параметра seed
   seed             : Стартовое число («зерно») для фиксированного узора.
                      Работает ТОЛЬКО если randomizeOnStart: false. Можно вписать любое
                      целое число (например: 123, 7391, 99999), чтобы подобрать свой узор.
   ============================================================================ */

const MATTE_SETTINGS = {
    tileSize:         256,
    totalDots:        440,
    darkRatio:        0.50,
    maxContrast:      0.50,
    bigDotChance:     0.30,
    craterChance:     0.25,
    scratchesCount:   56,
    scratchAngle:     'random',
    randomizeOnStart: true,
    seed:             7391
};

let _matteTile = null;
let _matteTileBg = null;
let _noiseTile = null;

function reset_matte_cache() {
    if (_noiseTile && typeof _noiseTile.Dispose === "function") {
        try { _noiseTile.Dispose(); } catch (e) {}
    }
    _noiseTile = null;

    if (_matteTile && typeof _matteTile.Dispose === "function") {
        try { _matteTile.Dispose(); } catch (e) {}
    }
    _matteTile = null;
    _matteTileBg = null;
}

function _draw_wrapped_rect(g, ts, x, y, w, h, col) {
    for (let ox = -ts; ox <= ts; ox += ts) {
        for (let oy = -ts; oy <= ts; oy += ts) {
            const rx = x + ox;
            const ry = y + oy;
            if (rx + w > 0 && rx < ts && ry + h > 0 && ry < ts) {
                g.FillSolidRect(rx, ry, w, h, col);
            }
        }
    }
}

function _get_noise_tile() {
    if (_noiseTile) return _noiseTile;

    const cfg = MATTE_SETTINGS;
    const ts = cfg.tileSize;
    const bmp = gdi.CreateImage(ts, ts);
    const g = bmp.GetGraphics();

    let rnd;
    if (cfg.randomizeOnStart) {
        rnd = Math.random;
    } else {
        let seed = cfg.seed;
        rnd = function () {
            seed = (seed * 16807) % 2147483647;
            return (seed - 1) / 2147483646;
        };
    }

    const maxAlpha = Math.round(255 * Math.max(0.05, Math.min(1.0, cfg.maxContrast)));
    const minAlpha = Math.max(12, Math.round(maxAlpha * 0.25));

    // 1. Разноразмерные точки и 3D-кратеры
    for (let i = 0; i < cfg.totalDots; i++) {
        const isDark = rnd() < cfg.darkRatio;

        let dotW = 1, dotH = 1;
        const sizeRoll = rnd();
        if (sizeRoll < cfg.bigDotChance * 0.3) {
            dotW = rnd() > 0.5 ? 3 : 2;
            dotH = dotW === 3 ? 2 : 3;
        } else if (sizeRoll < cfg.bigDotChance) {
            dotW = 2;
            dotH = 2;
        }

        const sizeFactor = (dotW === 1 && dotH === 1) ? 1.0 : (dotW === 2 && dotH === 2 ? 0.68 : 0.48);
        const alpha = Math.floor((minAlpha + rnd() * (maxAlpha - minAlpha)) * sizeFactor);
        const col = ((alpha << 24) | (isDark ? 0x000000 : 0xFFFFFF)) >>> 0;

        const dx = Math.floor(rnd() * ts);
        const dy = Math.floor(rnd() * ts);

        _draw_wrapped_rect(g, ts, dx, dy, dotW, dotH, col);

        if (isDark && dotW <= 2 && rnd() < cfg.craterChance) {
            const hlAlpha = Math.floor(alpha * 0.75);
            const hlCol = ((hlAlpha << 24) | 0xFFFFFF) >>> 0;
            _draw_wrapped_rect(g, ts, dx + dotW, dy + dotH, 1, 1, hlCol);
        }
    }

    // 2. Тонкие микроцарапины / потёртости
    for (let s = 0; s < cfg.scratchesCount; s++) {
        const isDark = rnd() < cfg.darkRatio;
        const len = 3 + Math.floor(rnd() * 5);
        const alpha = Math.floor(minAlpha + rnd() * (maxAlpha * 0.65 - minAlpha));
        const col = ((alpha << 24) | (isDark ? 0x000000 : 0xFFFFFF)) >>> 0;

        let sx = Math.floor(rnd() * ts);
        let sy = Math.floor(rnd() * ts);

        let stepX = 1, stepY = 0;
        if (cfg.scratchAngle === 'diagonal') {
            stepX = 1;
            stepY = rnd() > 0.5 ? 1 : -1;
        } else if (cfg.scratchAngle === 'random') {
            const dir = Math.floor(rnd() * 4);
            if (dir === 0) { stepX = 1; stepY = 0; }
            else if (dir === 1) { stepX = 0; stepY = 1; }
            else if (dir === 2) { stepX = 1; stepY = 1; }
            else { stepX = 1; stepY = -1; }
        }

        for (let p = 0; p < len; p++) {
            _draw_wrapped_rect(g, ts, sx + p * stepX, sy + p * stepY, 1, 1, col);
        }
    }

    bmp.ReleaseGraphics(g);
    _noiseTile = bmp;
    return _noiseTile;
}

// Для панелей со сплошным фоном
function draw_matte_bg(gr, w, h, theme) {
    if (w <= 0 || h <= 0) return;
    const bgCol = theme ? theme.bg : 0xFF111113;

    const ts = MATTE_SETTINGS.tileSize;
    if (!_matteTile || _matteTileBg !== bgCol) {
        if (_matteTile && typeof _matteTile.Dispose === "function") {
            try { _matteTile.Dispose(); } catch (e) {}
        }
        const bmp = gdi.CreateImage(ts, ts);
        const g = bmp.GetGraphics();
        g.FillSolidRect(0, 0, ts, ts, bgCol);
        g.DrawImage(_get_noise_tile(), 0, 0, ts, ts, 0, 0, ts, ts);
        bmp.ReleaseGraphics(g);
        _matteTile = bmp;
        _matteTileBg = bgCol;
    }

    for (let y = 0; y < h; y += ts) {
        for (let x = 0; x < w; x += ts) {
            const cw = Math.min(ts, w - x);
            const ch = Math.min(ts, h - y);
            gr.DrawImage(_matteTile, x, y, cw, ch, 0, 0, cw, ch);
        }
    }
}

// Для центральной панели с градиентом (накладывает текстуру поверх градиента)
function draw_matte_overlay(gr, w, h, theme) {
    if (w <= 0 || h <= 0) return;
    const tile = _get_noise_tile();
    const ts = MATTE_SETTINGS.tileSize;
    for (let y = 0; y < h; y += ts) {
        for (let x = 0; x < w; x += ts) {
            const cw = Math.min(ts, w - x);
            const ch = Math.min(ts, h - y);
            gr.DrawImage(tile, x, y, cw, ch, 0, 0, cw, ch);
        }
    }
}

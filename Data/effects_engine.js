// Движок фоновых эффектов для панелей foobar2000 (JS Panel)
// Расположение: \Data\effects_engine.js

const FX_RAM_CACHE = {};
const FX_RAM_KEYS = new Array();
const MAX_FX_RAM_TILES = 36;

function put_fx_ram_cache(ramKey, bmp) {
    const existingIdx = FX_RAM_KEYS.indexOf(ramKey);
    if (existingIdx >= 0) {
        FX_RAM_KEYS.splice(existingIdx, 1);
    } else if (FX_RAM_KEYS.length >= MAX_FX_RAM_TILES) {
        const oldestKey = FX_RAM_KEYS.shift();
        if (oldestKey && Object.prototype.hasOwnProperty.call(FX_RAM_CACHE, oldestKey)) {
            const oldBmp = Object.getOwnPropertyDescriptor(FX_RAM_CACHE, oldestKey).value;
            if (oldBmp && typeof oldBmp.Dispose === "function") {
                try {
                    oldBmp.Dispose();
                } catch (e) { }
            }
            Reflect.deleteProperty(FX_RAM_CACHE, oldestKey);
        }
    }
    Object.defineProperty(FX_RAM_CACHE, ramKey, {
        value: bmp,
        writable: true,
        enumerable: true,
        configurable: true
    });
    FX_RAM_KEYS.push(ramKey);
}

function clear_shared_tile_ram_cache() {
    for (const k in FX_RAM_CACHE) {
        if (Object.prototype.hasOwnProperty.call(FX_RAM_CACHE, k)) {
            const bmp = Object.getOwnPropertyDescriptor(FX_RAM_CACHE, k).value;
            if (bmp && typeof bmp.Dispose === "function") {
                try {
                    bmp.Dispose();
                } catch (e) { }
            }
            Reflect.deleteProperty(FX_RAM_CACHE, k);
        }
    }
    FX_RAM_KEYS.length = 0;
}

function get_or_create_effect_tile(cacheName, w, h, drawFn) {
    const ramKey = cacheName + "-" + w + "x" + h;

    if (Object.prototype.hasOwnProperty.call(FX_RAM_CACHE, ramKey)) {
        const idx = FX_RAM_KEYS.indexOf(ramKey);
        if (idx >= 0 && idx < FX_RAM_KEYS.length - 1) {
            FX_RAM_KEYS.splice(idx, 1);
            FX_RAM_KEYS.push(ramKey);
        }
        return Object.getOwnPropertyDescriptor(FX_RAM_CACHE, ramKey).value;
    }

    const bmp = gdi.CreateImage(w, h);
    const g = bmp.GetGraphics();
    g.SetSmoothingMode(4);
    if (typeof drawFn === "function") {
        drawFn(g, w, h);
    }
    bmp.ReleaseGraphics(g);

    put_fx_ram_cache(ramKey, bmp);
    return bmp;
}

let tiledFullBmp = null;
let tiledFullKey = "";

function clear_tiled_full_bmp() {
    if (tiledFullBmp && typeof tiledFullBmp.Dispose === "function") {
        try {
            tiledFullBmp.Dispose();
        } catch (e) { }
    }
    tiledFullBmp = null;
    tiledFullKey = "";
}

function render_tiled_loop(gr, w, h, tile, ox, oy) {
    const tw = tile.Width;
    const th = tile.Height;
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
}

function draw_tiled_effect(gr, w, h, tile) {
    if (!tile || w <= 0 || h <= 0)
        return;
    const tw = tile.Width;
    const th = tile.Height;
    if (tw <= 0 || th <= 0)
        return;

    const pos = (typeof get_panel_global_pos === "function") ? get_panel_global_pos() : { x: 0, y: 0 };
    const ox = ((pos.x % tw) + tw) % tw;
    const oy = ((pos.y % th) + th) % th;

    if (tw <= 320 && th <= 320) {
        const effId = (typeof uiTheme !== "undefined" && uiTheme) ? String(uiTheme.effect || "") : "";
        const bgCol = (typeof uiTheme !== "undefined" && uiTheme && uiTheme.bg !== undefined) ? (uiTheme.bg >>> 0) : 0;
        const fullKey = effId + "|" + bgCol + "|" + w + "x" + h + "|" + ox + "," + oy;
        if (!tiledFullBmp || tiledFullKey !== fullKey) {
            clear_tiled_full_bmp();
            tiledFullKey = fullKey;
            const bmp = gdi.CreateImage(w, h);
            const cg = bmp.GetGraphics();
            render_tiled_loop(cg, w, h, tile, ox, oy);
            bmp.ReleaseGraphics(cg);
            tiledFullBmp = bmp;
        }
        if (tiledFullBmp) {
            gr.SetInterpolationMode(0);
            gr.DrawImage(tiledFullBmp, 0, 0, w, h, 0, 0, w, h);
            return;
        }
    }
    render_tiled_loop(gr, w, h, tile, ox, oy);
}

const effectInstancesCache = {};
let bgAnimActiveEffect = "";

function on_bg_master_tick(bucketStr) {
    if (typeof window === "undefined" || !window.IsVisible)
        return;
    const role = get_panel_role_internal();
    if (role === "vis")
        return;
    const eff = (typeof uiTheme !== "undefined" && uiTheme) ? uiTheme.effect : "none";
    const inst = get_cached_effect_inst(eff, false);
    if (!inst || !inst.isAnimated)
        return;
    const seq = Number(bucketStr) || 0;
    const isPlaying = (typeof fb !== "undefined") && fb.IsPlaying && !fb.IsPaused;
    if (!isPlaying && (seq % 2) !== 0)
        return;
    if (role === "pl" && typeof is_any_modal_open === "function" && is_any_modal_open() && (seq % 3) !== 0)
        return;
    window.Repaint();
}

function purge_inactive_effect_caches(activeEffectFile) {
    const activeKey = String(activeEffectFile || "none").trim().toLowerCase();
    for (const k in effectInstancesCache) {
        if (k !== activeKey && Object.prototype.hasOwnProperty.call(effectInstancesCache, k)) {
            const inst = Object.getOwnPropertyDescriptor(effectInstancesCache, k).value;
            if (inst && inst.reset) {
                try {
                    inst.reset();
                } catch (e) { }
            }
            Reflect.deleteProperty(effectInstancesCache, k);
        }
    }
}

function update_bg_anim_timer(effectFile) {
    const id = String(effectFile || "none").trim();
    purge_inactive_effect_caches(id);
    get_cached_effect_inst(id);
    bgAnimActiveEffect = id;
}

function get_cached_effect_inst(effectFile, forceReload) {
    const id = String(effectFile || "none").trim();
    if (!id || id.toLowerCase() === "none")
        return null;
    const key = id.toLowerCase();

    if (!forceReload && Object.prototype.hasOwnProperty.call(effectInstancesCache, key)) {
        return Object.getOwnPropertyDescriptor(effectInstancesCache, key).value;
    }

    const fullPath = EFFECTS_DIR + id;
    const sl = String.fromCharCode(47);
    const dblSl = sl + sl;
    try {
        if (utils.IsFile(fullPath)) {
            const code = String(utils.ReadTextFile(fullPath) || "").replace(/^\uFEFF/, "");
            const head = code.slice(0, 300);
            const isAnim = head.indexOf(dblSl) >= 0 && /@animated\s*:\s*true/i.test(head);
            const NL = String.fromCharCode(10);
            const factory = new Function(
                "gdi", "utils", "fb", "window", "RGB", "RGBA", "get_panel_global_pos", "get_or_create_effect_tile", "draw_tiled_effect", "PANEL_SPLIT_GAP", "panelRectsMap", "LIVE_AUDIO_STATE",
                NL + code + NL + "return {" +
                " isAnimated: " + (isAnim ? "true" : "false") + "," +
                " drawBg: typeof draw_matte_bg === 'function' ? draw_matte_bg : null," +
                " drawOverlay: typeof draw_matte_overlay === 'function' ? draw_matte_overlay : null," +
                " reset: typeof reset_matte_cache === 'function' ? reset_matte_cache : null" +
                "};");
            const inst = factory(gdi, utils, fb, window, RGB, RGBA, get_panel_global_pos, get_or_create_effect_tile, draw_tiled_effect, typeof PANEL_SPLIT_GAP === "number" ? PANEL_SPLIT_GAP : 2, panelRectsMap, typeof LIVE_AUDIO_STATE !== "undefined" ? LIVE_AUDIO_STATE : null);

            Object.defineProperty(effectInstancesCache, key, {
                value: inst,
                writable: true,
                enumerable: true,
                configurable: true
            });
            return inst;
        }
    } catch (e) { }

    Object.defineProperty(effectInstancesCache, key, {
        value: null,
        writable: true,
        enumerable: true,
        configurable: true
    });
    return null;
}

function invalidate_effect_cache(effectFile) {
    const id = String(effectFile || "").trim().toLowerCase();
    if (id && Object.prototype.hasOwnProperty.call(effectInstancesCache, id)) {
        const inst = Object.getOwnPropertyDescriptor(effectInstancesCache, id).value;
        if (inst && inst.reset) {
            try {
                inst.reset();
            } catch (e) { }
        }
        Reflect.deleteProperty(effectInstancesCache, id);
    }
    clear_shared_tile_ram_cache();
    clear_tiled_full_bmp();
    bgAnimActiveEffect = "";
}

function clear_preview_effect_cache() { }

function get_preview_effect_inst(effectFile) {
    return get_cached_effect_inst(effectFile, false);
}

function reset_matte_cache(forceDisposeAll) {
    clear_tiled_full_bmp();
    if (forceDisposeAll) {
        clear_shared_tile_ram_cache();
        for (const k in effectInstancesCache) {
            if (Object.prototype.hasOwnProperty.call(effectInstancesCache, k)) {
                const inst = Object.getOwnPropertyDescriptor(effectInstancesCache, k).value;
                if (inst && inst.reset) {
                    try {
                        inst.reset();
                    } catch (e) { }
                }
            }
        }
        return;
    }
    if (typeof uiTheme !== "undefined" && uiTheme) {
        update_bg_anim_timer(uiTheme.effect);
    }
}

function draw_matte_bg(gr, w, h, theme) {
    if (w <= 0 || h <= 0)
        return;
    const eff = theme ? theme.effect : "none";
    if (eff !== bgAnimActiveEffect) {
        update_bg_anim_timer(eff);
    }
    const inst = get_cached_effect_inst(eff, false);
    if (inst && inst.drawBg) {
        inst.drawBg(gr, w, h, theme);
    } else {
        gr.FillSolidRect(0, 0, w, h, theme ? theme.bg : 0xFF111113);
    }
}
function draw_matte_overlay(gr, w, h, theme) {
    if (w <= 0 || h <= 0 || !theme)
        return;
    const eff = theme.effect || "none";
    if (eff !== bgAnimActiveEffect) {
        update_bg_anim_timer(eff);
    }
    const inst = get_cached_effect_inst(eff, false);
    if (inst && inst.drawOverlay) {
        inst.drawOverlay(gr, w, h, theme);
    }
}
function scan_available_effects() {
    const foundFiles = new Array();
    try {
        const gFiles = utils.Glob(EFFECTS_DIR + "*.js");
        if (gFiles && typeof gFiles.length === "number") {
            for (let i = 0; i < gFiles.length; i++) {
                const item = gFiles.at(i);
                if (item)
                    foundFiles.push(String(item));
            }
        }
    } catch (e) { }
    if (foundFiles.length === 0) {
        try {
            const fso = new ActiveXObject("Scripting.FileSystemObject");
            if (fso.FolderExists(EFFECTS_DIR)) {
                const folder = fso.GetFolder(EFFECTS_DIR);
                const fc = new Enumerator(folder.Files);
                for (; !fc.atEnd(); fc.moveNext()) {
                    const f = fc.item();
                    if (f && String(f.Name).toLowerCase().endsWith(".js")) {
                        foundFiles.push(String(f.Path));
                    }
                }
            }
        } catch (e) { }
    }
    const langCode = (typeof i18nActiveCode === "string" && i18nActiveCode)
        ? i18nActiveCode.toLowerCase()
        : "ru";
    const sl = String.fromCharCode(47);
    const dblSl = sl + sl;
    const effectEntries = new Array();
    for (let i = 0; i < foundFiles.length; i++) {
        const fullPath = foundFiles.at(i);
        if (!fullPath || !utils.IsFile(fullPath))
            continue;
        const fileName = fullPath.slice(fullPath.lastIndexOf(BS) + 1);
        const nameMap = {};
        try {
            const txt = String(utils.ReadTextFile(fullPath) || "").replace(/^\uFEFF/, "");
            const lines = txt.split("\n");
            const maxLines = Math.min(lines.length, 10);
            for (let l = 0; l < maxLines; l++) {
                const line = lines.at(l).replace("\r", "").trim();
                if (line.indexOf(dblSl) !== 0)
                    continue;
                const body = line.slice(2).trim();
                const colonPos = body.indexOf(":");
                if (body.indexOf("@name") === 0 && colonPos > 5) {
                    const tagPart = body.slice(5, colonPos).trim();
                    const tagLang = tagPart.indexOf(".") === 0 ? tagPart.slice(1).toLowerCase() : "default";
                    const val = body.slice(colonPos + 1).trim();
                    if (val) {
                        Object.defineProperty(nameMap, tagLang, {
                            value: val,
                            writable: true,
                            enumerable: true,
                            configurable: true
                        });
                    }
                }
            }
        } catch (e) { }
        let displayName = (Object.prototype.hasOwnProperty.call(nameMap, langCode) ? Object.getOwnPropertyDescriptor(nameMap, langCode).value : "") ||
            (Object.prototype.hasOwnProperty.call(nameMap, "en") ? Object.getOwnPropertyDescriptor(nameMap, "en").value : "") ||
            (Object.prototype.hasOwnProperty.call(nameMap, "default") ? Object.getOwnPropertyDescriptor(nameMap, "default").value : "");
        if (!displayName) {
            const trKey = "effect_name_" + fileName.toLowerCase();
            const trVal = (typeof L === "function") ? L(trKey) : trKey;
            if (trVal && trVal !== trKey) {
                displayName = trVal;
            }
        }
        if (!displayName) {
            displayName = fileName.slice(0, -3);
        }
        effectEntries.push({
            id: fileName,
            name: displayName
        });
    }
    effectEntries.sort(function (a, b) {
        return a.name.localeCompare(b.name, langCode);
    });
    const noneName = (typeof L === "function") ? L("effect_none") : "Нет";
    return Array.of({
        id: "none",
        name: noneName
    }).concat(effectEntries);
}
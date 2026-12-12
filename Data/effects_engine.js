// Движок фоновых эффектов для панелей foobar2000 (JS Panel)
// Расположение: \Data\effects_engine.js

const FX_RAM_CACHE = {};
const FX_RAM_KEYS = [];
const MAX_FX_RAM_TILES = 12;

function put_fx_ram_cache(ramKey, bmp) {
    const existingIdx = FX_RAM_KEYS.indexOf(ramKey);
    if (existingIdx >= 0) {
        FX_RAM_KEYS.splice(existingIdx, 1);
    } else if (FX_RAM_KEYS.length >= MAX_FX_RAM_TILES) {
        const oldestKey = FX_RAM_KEYS.shift();
        if (oldestKey && FX_RAM_CACHE[oldestKey]) {
            try {
                FX_RAM_CACHE[oldestKey].Dispose();
            } catch (e) { }
            delete FX_RAM_CACHE[oldestKey];
        }
    }
    FX_RAM_CACHE[ramKey] = bmp;
    FX_RAM_KEYS.push(ramKey);
}

function clear_shared_tile_ram_cache() {
    for (const k in FX_RAM_CACHE) {
        if (FX_RAM_CACHE[k] && typeof FX_RAM_CACHE[k].Dispose === "function") {
            try {
                FX_RAM_CACHE[k].Dispose();
            } catch (e) { }
        }
        delete FX_RAM_CACHE[k];
    }
    FX_RAM_KEYS.length = 0;
}

function get_or_create_effect_tile(cacheName, w, h, drawFn) {
    const ramKey = cacheName + "-" + w + "x" + h;

    if (FX_RAM_CACHE[ramKey]) {
        const idx = FX_RAM_KEYS.indexOf(ramKey);
        if (idx >= 0 && idx < FX_RAM_KEYS.length - 1) {
            FX_RAM_KEYS.splice(idx, 1);
            FX_RAM_KEYS.push(ramKey);
        }
        return FX_RAM_CACHE[ramKey];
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

const effectInstancesCache = {};
let bgAnimTimer = null;
let bgAnimActiveEffect = "";
let animFrameBmp = null;
let animFrameKey = "";

function clear_anim_frame_bmp() {
    if (animFrameBmp && typeof animFrameBmp.Dispose === "function") {
        try {
            animFrameBmp.Dispose();
        } catch (e) { }
    }
    animFrameBmp = null;
    animFrameKey = "";
}

function get_bg_anim_step_ms(role) {
    const isPlaying = (typeof fb !== "undefined") && fb.IsPlaying && !fb.IsPaused;
    return isPlaying ? ((role === "pl") ? 110 : 80) : 55;
}

function update_bg_anim_timer(effectFile) {
    const id = String(effectFile || "none").trim();
    const inst = get_cached_effect_inst(id);
    const role = get_panel_role_internal();
    const needAnim = Boolean(inst && inst.isAnimated && role !== "vis");

    if (needAnim) {
        bgAnimActiveEffect = id;
        if (!bgAnimTimer && typeof window !== "undefined") {
            let lastBucket = -1;
            bgAnimTimer = window.SetInterval(function () {
                if (typeof window === "undefined" || !window.IsVisible)
                    return;
                const stepMs = get_bg_anim_step_ms(role);
                const bucket = (Date.now() / stepMs) | 0;
                if (bucket !== lastBucket) {
                    lastBucket = bucket;
                    window.Repaint();
                }
            }, 25);
        }
    } else {
        bgAnimActiveEffect = id;
        clear_anim_frame_bmp();
        if (bgAnimTimer && typeof window !== "undefined") {
            window.ClearInterval(bgAnimTimer);
            bgAnimTimer = null;
        }
    }
}


function get_cached_effect_inst(effectFile, forceReload) {
    const id = String(effectFile || "none").trim();
    if (!id || id.toLowerCase() === "none")
        return null;
    const key = id.toLowerCase();

    if (!forceReload && effectInstancesCache[key] !== undefined) {
        return effectInstancesCache[key];
    }

    const fullPath = EFFECTS_DIR + id;
    try {
        if (utils.IsFile(fullPath)) {
            const code = String(utils.ReadTextFile(fullPath) || "").replace(/^\uFEFF/, "");
            const isAnim = /\/\/\s*@animated\s*:\s*true/i.test(code.slice(0, 300));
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

            effectInstancesCache[key] = inst;
            return inst;
        }
    } catch (e) { }

    effectInstancesCache[key] = null;
    return null;
}

function invalidate_effect_cache(effectFile) {
    const id = String(effectFile || "").trim().toLowerCase();
    if (id && effectInstancesCache[id]) {
        const inst = effectInstancesCache[id];
        if (inst && inst.reset) {
            try {
                inst.reset();
            } catch (e) { }
        }
        delete effectInstancesCache[id];
    }
    clear_shared_tile_ram_cache();
    clear_anim_frame_bmp();
    bgAnimActiveEffect = "";
}

function clear_preview_effect_cache() { }

function get_preview_effect_inst(effectFile) {
    return get_cached_effect_inst(effectFile, false);
}

function reset_matte_cache(forceDisposeAll) {
    clear_anim_frame_bmp();
    if (forceDisposeAll) {
        if (bgAnimTimer && typeof window !== "undefined") {
            window.ClearInterval(bgAnimTimer);
            bgAnimTimer = null;
        }
        clear_shared_tile_ram_cache();
        for (const k in effectInstancesCache) {
            const inst = effectInstancesCache[k];
            if (inst && inst.reset) {
                try {
                    inst.reset();
                } catch (e) { }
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
        if (inst.isAnimated) {
            const role = get_panel_role_internal();
            const stepMs = get_bg_anim_step_ms(role);
            const bucket = (Date.now() / stepMs) | 0;
            const pos = (typeof get_panel_global_pos === "function") ? get_panel_global_pos() : { x: 0, y: 0 };
            const fKey = "bg-" + eff + "-" + w + "x" + h + "-" + pos.x + "," + pos.y + "-" + bucket + "-" + ((theme && theme.bg) >>> 0) + "-" + ((theme && theme.accent) >>> 0);
            if (!animFrameBmp || animFrameKey !== fKey) {
                clear_anim_frame_bmp();
                const bmp = gdi.CreateImage(w, h);
                const bgGr = bmp.GetGraphics();
                inst.drawBg(bgGr, w, h, theme);
                bmp.ReleaseGraphics(bgGr);
                animFrameBmp = bmp;
                animFrameKey = fKey;
            }
            gr.DrawImage(animFrameBmp, 0, 0, w, h, 0, 0, w, h);
            return;
        }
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
        if (inst.isAnimated) {
            const role = get_panel_role_internal();
            const stepMs = get_bg_anim_step_ms(role);
            const bucket = (Date.now() / stepMs) | 0;
            const pos = (typeof get_panel_global_pos === "function") ? get_panel_global_pos() : { x: 0, y: 0 };
            const fKey = "ov-" + eff + "-" + w + "x" + h + "-" + pos.x + "," + pos.y + "-" + bucket + "-" + ((theme && theme.bg) >>> 0) + "-" + ((theme && theme.accent) >>> 0);
            if (!animFrameBmp || animFrameKey !== fKey) {
                clear_anim_frame_bmp();
                const bmp = gdi.CreateImage(w, h);
                const ovGr = bmp.GetGraphics();
                inst.drawOverlay(ovGr, w, h, theme);
                bmp.ReleaseGraphics(ovGr);
                animFrameBmp = bmp;
                animFrameKey = fKey;
            }
            gr.DrawImage(animFrameBmp, 0, 0, w, h, 0, 0, w, h);
            return;
        }
        inst.drawOverlay(gr, w, h, theme);
    }
}

function scan_available_effects() {
    const foundFiles = [];
    try {
        const gFiles = utils.Glob(EFFECTS_DIR + "*.js");
        if (gFiles && typeof gFiles.length === "number") {
            for (let i = 0; i < gFiles.length; i++) {
                if (gFiles[i])
                    foundFiles.push(String(gFiles[i]));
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

    const effectEntries = [];
    for (let i = 0; i < foundFiles.length; i++) {
        const fullPath = foundFiles[i];
        if (!fullPath || !utils.IsFile(fullPath))
            continue;
        const fileName = fullPath.slice(fullPath.lastIndexOf(BS) + 1);
        const nameMap = {};

        try {
            const txt = String(utils.ReadTextFile(fullPath) || "").replace(/^\uFEFF/, "");
            const lines = txt.split("\n");
            const maxLines = Math.min(lines.length, 10);
            for (let l = 0; l < maxLines; l++) {
                const line = lines[l].replace("\r", "").trim();
                if (line.indexOf("//") !== 0)
                    continue;
                const m = line.match(/^\/\/\s*@name(?:\.([a-z0-9_-]+))?\s*:\s*(.+)$/i);
                if (m) {
                    const tagLang = m[1] ? m[1].toLowerCase() : "default";
                    const val = m[2].trim();
                    if (val)
                        nameMap[tagLang] = val;
                }
            }
        } catch (e) { }

        let displayName = nameMap[langCode] || nameMap["en"] || nameMap["default"] || "";

        if (!displayName) {
            const trKey = "effect_name_" + fileName.toLowerCase();
            const trVal = (typeof L === "function") ? L(trKey) : trKey;
            if (trVal && trVal !== trKey) {
                displayName = trVal;
            }
        }

        if (!displayName) {
            displayName = fileName.replace(/\.js$/i, "");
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
    return [{
        id: "none",
        name: noneName
    }
    ].concat(effectEntries);
}

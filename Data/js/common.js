// Общая библиотека для панелей Radobar (JS Panel)
// Расположение: \Data\common.js

const BS = String.fromCharCode(92);

// --- БАЗОВЫЕ КОНСТАНТЫ ---
const DT_LEFT = 0x0;
const DT_CENTER = 0x1;
const DT_RIGHT = 0x2;
const DT_VCENTER = 0x4;
const DT_SINGLELINE = 0x20;
const DT_END_ELLIPSIS = 0x8000;

const VK_RETURN = 0x0D;
const VK_SHIFT = 0x10;
const VK_CONTROL = 0x11;
const VK_ESCAPE = 0x1B;
const VK_SPACE = 0x20;
const VK_UP = 0x26;
const VK_DOWN = 0x28;
const VK_DELETE = 0x2E;
const VK_A = 0x41;
const VK_F = 0x46;
const VK_F2 = 0x71;
const VK_OEM_3 = 0xC0;

const IMG_EXTS = ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif', 'jfif'];

const AUDIO_ONLY_EXTS = {
    mp3: 1,
    flac: 1,
    wav: 1,
    ogg: 1,
    opus: 1,
    m4a: 1,
    aac: 1,
    wma: 1,
    ape: 1,
    wv: 1,
    alac: 1,
    aiff: 1,
    mpc: 1
};

const AUDIO_EXTS = Object.assign({}, AUDIO_ONLY_EXTS, {
    m3u: 1,
    m3u8: 1,
    pls: 1,
    fpl: 1,
    cue: 1
});

// --- ЦВЕТА ---
function RGB(r, g, b) {
    return 0xff000000 | (r << 16) | (g << 8) | b;
}

function RGBA(r, g, b, a) {
    return ((a << 24) | (r << 16) | (g << 8) | b) >>> 0;
}

function get_hover_color(accentCol, brightness) {
    const k = Math.max(0, Math.min(1, brightness));
    const alpha = Math.round(255 * k);
    return ((alpha << 24) | (accentCol & 0x00FFFFFF)) >>> 0;
}

function is_dark_color(col) {
    const r = (col >> 16) & 0xFF;
    const g = (col >> 8) & 0xFF;
    const b = col & 0xFF;
    return (0.299 * r + 0.587 * g + 0.114 * b) < 128;
}

// --- ПОРТАТИВНЫЕ ПУТИ ---

const ROOT_DIR = (function () {
    const p = String(fb.FoobarPath || "").split("/").join(BS);
    return p.endsWith(BS) ? p : (p + BS);
})();

const JSON_DIR = ROOT_DIR + "Data" + BS + "json" + BS;
const THEME_FILE = JSON_DIR + "ui_theme.json";
const PRESETS_FILE = JSON_DIR + "ui_presets.json";
const TRAFFIC_FILE = JSON_DIR + "radio_traffic.json";
const RADOBAR_CFG_FILE = JSON_DIR + "radobar.json";
const LEGACY_INTERNET_FILE = ROOT_DIR + "Data" + BS + "internet_allow.txt";
const LEGACY_VERSION_FILE = ROOT_DIR + "Data" + BS + "radobar_version.txt";
const LEGACY_EQ_STATE_FILE = ROOT_DIR + "Data" + BS + "eq_state.json";

const DEFAULT_RADOBAR_CFG = {
    version: "",
    internet_allow: true,
    debug_hud: false,
    hud_state: null,
    eq: null
};

function save_radobar_config(cfg) {
    try {
        const clean = Object.assign({}, DEFAULT_RADOBAR_CFG, cfg || {});
        let jsonStr = JSON.stringify(clean, null, 2);
        jsonStr = jsonStr.replace(/"bands":\s*\[[^\]]*\]/g, function (m) {
            return m.replace(/\s+/g, " ").replace(/\[\s+/g, "[").replace(/\s+\]/g, "]");
        });
        utils.WriteTextFile(RADOBAR_CFG_FILE, jsonStr);
    } catch (e) { }
}

function migrate_legacy_radobar_files(targetObj) {
    let changed = false;
    let fso = null;
    try {
        fso = new ActiveXObject("Scripting.FileSystemObject");
    } catch (e) { }

    try {
        if (utils.IsFile(LEGACY_INTERNET_FILE)) {
            const legacyRaw = String(utils.ReadTextFile(LEGACY_INTERNET_FILE) || "").replace(/^\uFEFF/, "").trim().toLowerCase();
            targetObj.internet_allow = !(legacyRaw === "0" || legacyRaw === "false" || legacyRaw === "no" || legacyRaw === "off");
            if (fso && fso.FileExists(LEGACY_INTERNET_FILE)) fso.DeleteFile(LEGACY_INTERNET_FILE, true);
            changed = true;
        }
    } catch (e) { }

    try {
        if (utils.IsFile(LEGACY_VERSION_FILE)) {
            const verRaw = String(utils.ReadTextFile(LEGACY_VERSION_FILE) || "").replace(/^\uFEFF/, "").trim();
            if (verRaw) targetObj.version = verRaw;
            if (fso && fso.FileExists(LEGACY_VERSION_FILE)) fso.DeleteFile(LEGACY_VERSION_FILE, true);
            changed = true;
        }
    } catch (e) { }

    try {
        if (utils.IsFile(LEGACY_EQ_STATE_FILE)) {
            const eqRaw = String(utils.ReadTextFile(LEGACY_EQ_STATE_FILE) || "").replace(/^\uFEFF/, "").trim();
            if (eqRaw) {
                const eqParsed = JSON.parse(eqRaw);
                if (eqParsed && typeof eqParsed === "object") {
                    targetObj.eq = eqParsed;
                }
            }
            if (fso && fso.FileExists(LEGACY_EQ_STATE_FILE)) fso.DeleteFile(LEGACY_EQ_STATE_FILE, true);
            changed = true;
        }
    } catch (e) { }

    return changed;
}

function load_radobar_config() {
    try {
        if (utils.IsFile(RADOBAR_CFG_FILE)) {
            const raw = String(utils.ReadTextFile(RADOBAR_CFG_FILE) || "").replace(/^\uFEFF/, "").trim();
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && typeof parsed === "object") {
                    const merged = Object.assign({}, DEFAULT_RADOBAR_CFG, parsed);
                    if (migrate_legacy_radobar_files(merged)) {
                        save_radobar_config(merged);
                    }
                    return merged;
                }
            }
        }
    } catch (e) { }

    const fresh = Object.assign({}, DEFAULT_RADOBAR_CFG);
    migrate_legacy_radobar_files(fresh);
    save_radobar_config(fresh);
    return fresh;
}

function is_internet_allowed() {
    const cfg = load_radobar_config();
    return cfg.internet_allow !== false;
}

function set_internet_allowed(allow) {
    const cfg = load_radobar_config();
    cfg.internet_allow = Boolean(allow);
    save_radobar_config(cfg);
}

function is_debug_hud_saved() {
    const cfg = load_radobar_config();
    return cfg.debug_hud === true;
}

function set_debug_hud_saved(enabled) {
    const cfg = load_radobar_config();
    cfg.debug_hud = Boolean(enabled);
    save_radobar_config(cfg);
}

function load_debug_hud_state() {
    const cfg = load_radobar_config();
    return (cfg && cfg.hud_state && typeof cfg.hud_state === "object") ? cfg.hud_state : null;
}

function save_debug_hud_state(st) {
    const cfg = load_radobar_config();
    cfg.hud_state = st || null;
    save_radobar_config(cfg);
}

const LAST_TRACKS_FILE = JSON_DIR + "playlist_last_tracks.json";
const LOCKS_FILE = JSON_DIR + "playlist_locks.json";
const FOLDER_LINKS_FILE = JSON_DIR + "playlist_folders.json";

function load_playlist_locks() {
    try {
        if (utils.IsFile(LOCKS_FILE)) {
            const obj = JSON.parse(utils.ReadTextFile(LOCKS_FILE));
            if (obj && typeof obj === "object")
                return obj;
        }
    } catch (e) { }
    return {};
}

function save_playlist_locks(locks) {
    try {
        utils.WriteTextFile(LOCKS_FILE, JSON.stringify(locks, null, 2));
    } catch (e) { }
}

function is_playlist_locked(idx, locksMap) {
    if (idx < 0 || idx >= plman.PlaylistCount)
        return false;
    if (plman.IsPlaylistLocked(idx))
        return true;
    const plName = plman.GetPlaylistName(idx);
    const map = locksMap || load_playlist_locks();
    return Boolean(Object.prototype.hasOwnProperty.call(map, plName) && Object.getOwnPropertyDescriptor(map, plName).value);
}

const RADIO_NAMES_FILE = JSON_DIR + "radio_names.json";
const EFFECTS_DIR = ROOT_DIR + "Data" + BS + "Effects" + BS;
const RADIO_DIR = ROOT_DIR + "Data" + BS + "Radio_Covers" + BS;

const radioCoverPathCache = {};

function find_radio_cover_file(rawStationName) {
    if (!rawStationName)
        return "";
    const src = String(rawStationName).trim();
    if (!src)
        return "";
    const cacheKey = src.toLowerCase();
    if (Object.prototype.hasOwnProperty.call(radioCoverPathCache, cacheKey)) {
        const cached = Object.getOwnPropertyDescriptor(radioCoverPathCache, cacheKey).value;
        if (cached && utils.IsFile(cached)) {
            return cached;
        }
        Reflect.deleteProperty(radioCoverPathCache, cacheKey);
    }

    const nameUnderscore = src.split(BS).join("_").split("/").join("_").replace(/[:*?"<>|]/g, "_").trim();
    const nameStripped = src.split(BS).join("").split("/").join("").replace(/[:*?"<>|]/g, "_").trim();
    const candidates = nameUnderscore ? [nameUnderscore] : [];
    if (nameStripped && nameStripped !== nameUnderscore) {
        candidates.push(nameStripped);
    }

    for (let c = 0; c < candidates.length; c++) {
        const baseName = candidates[c];
        for (let i = 0; i < IMG_EXTS.length; i++) {
            const p = RADIO_DIR + baseName + "." + IMG_EXTS[i];
            if (utils.IsFile(p)) {
                Object.defineProperty(radioCoverPathCache, cacheKey, {
                    value: p,
                    writable: true,
                    enumerable: true,
                    configurable: true
                });
                return p;
            }
        }
    }
    return "";
}

function load_radio_names_map() {
    try {
        if (utils.IsFile(RADIO_NAMES_FILE)) {
            const obj = JSON.parse(utils.ReadTextFile(RADIO_NAMES_FILE));
            if (obj && typeof obj === "object")
                return obj;
        }
    } catch (e) { }
    return {};
}

function save_radio_names_map(map) {
    try {
        utils.WriteTextFile(RADIO_NAMES_FILE, JSON.stringify(map, null, 2));
    } catch (e) { }
}

function get_radio_station_entry(map, url) {
    if (!map || !url || !Object.prototype.hasOwnProperty.call(map, url)) {
        return { name: "", manual: false };
    }
    const raw = Object.getOwnPropertyDescriptor(map, url).value;
    if (typeof raw === "string") {
        return { name: raw.trim(), manual: true };
    }
    if (raw && typeof raw === "object") {
        return {
            name: String(raw.name || "").trim(),
            manual: Boolean(raw.manual)
        };
    }
    return { name: "", manual: false };
}

const SYS_TEMP_DIR = (function () {
    const fso = new ActiveXObject("Scripting.FileSystemObject");
    const candidates = new Array();
    let sysDrive = "C:";
    try {
        const winDir = String(fso.GetSpecialFolder(0).Path || "");
        if (winDir && winDir.indexOf(":") === 1) {
            sysDrive = winDir.slice(0, 2);
        }
    } catch (e) { }

    // 1. Если Radobar лежит внутри C:\Users\<User>\..., берём этого пользователя напрямую из пути
    const usersPrefix = (sysDrive + BS + "Users" + BS).toLowerCase();
    const lowRoot = ROOT_DIR.toLowerCase();
    if (lowRoot.indexOf(usersPrefix) === 0) {
        const rest = ROOT_DIR.slice(usersPrefix.length);
        const slashIdx = rest.indexOf(BS);
        if (slashIdx > 0) {
            const uName = rest.slice(0, slashIdx);
            candidates.push(sysDrive + BS + "Users" + BS + uName + BS + "AppData" + BS + "Local" + BS + "Temp");
        }
    }

    // 2. Перебор папок в C:\Users\ (исключая системные)
    try {
        const usersDir = sysDrive + BS + "Users";
        if (fso.FolderExists(usersDir)) {
            const subEnum = new Enumerator(fso.GetFolder(usersDir).SubFolders);
            for (; !subEnum.atEnd(); subEnum.moveNext()) {
                const uf = subEnum.item();
                const un = String(uf.Name || "").toLowerCase();
                if (un === "public" || un === "default" || un === "default user" || un === "all users")
                    continue;
                candidates.push(String(uf.Path) + BS + "AppData" + BS + "Local" + BS + "Temp");
            }
        }
    } catch (e) { }

    // 3. Резерв: C:\Windows\Temp
    candidates.push(sysDrive + BS + "Windows" + BS + "Temp");

    for (let i = 0; i < candidates.length; i++) {
        const raw = String(candidates[i] || "").trim();
        if (!raw) continue;
        const norm = raw.endsWith(BS) ? raw : (raw + BS);
        if (norm.toLowerCase().indexOf(lowRoot) !== 0 && fso.FolderExists(norm)) {
            return norm;
        }
    }
    return ROOT_DIR + "Data" + BS;
})();

function load_image_unlocked(filePath, maxDim) {
    if (!filePath || !utils.IsFile(filePath))
        return null;
    const raw = gdi.Image(filePath);
    if (!raw)
        return null;
    let copy = null;
    try {
        const limit = maxDim || 160;
        if (raw.Width > limit || raw.Height > limit) {
            const s = Math.min(limit / raw.Width, limit / raw.Height);
            copy = raw.Resize(Math.max(1, Math.round(raw.Width * s)), Math.max(1, Math.round(raw.Height * s)));
        } else {
            copy = raw.Clone(0, 0, raw.Width, raw.Height);
        }
    } catch (e) { }
    try {
        raw.Dispose();
    } catch (e) { }
    return copy;
}

function is_http_url(str) {
    if (!str)
        return false;
    const low = String(str).trim().toLowerCase();
    return low.indexOf("http://") === 0 || low.indexOf("https://") === 0;
}

function is_raw_url(str, url) {
    if (!str)
        return true;
    const s = String(str).trim();
    return s === "" || s === url || is_http_url(s);
}

function normalize_fs_path(rawPath) {
    let p = String(rawPath || "").trim();
    if (p.toLowerCase().indexOf("file://") === 0) {
        p = p.slice(7);
    }
    while (p.startsWith(BS) || p.startsWith("/")) {
        p = p.slice(1);
    }
    return p.split("/").join(BS);
}

function normalize_track_key(rawPath, subSong) {
    let p = String(rawPath || "").toLowerCase().split('/').join(BS).trim();
    if (p.indexOf("file:" + BS + BS) === 0) {
        p = p.slice(7);
    }
    const marker = BS + "data" + BS + "music" + BS;
    const idx = p.lastIndexOf(marker);
    if (idx >= 0) {
        p = "data" + BS + "music" + BS + p.slice(idx + marker.length);
    } else if (p.indexOf("data" + BS + "music" + BS) !== 0) {
        const plainIdx = p.lastIndexOf("data" + BS + "music" + BS);
        if (plainIdx >= 0) {
            p = p.slice(plainIdx);
        }
    }
    return subSong !== undefined ? (p + "|" + subSong) : p;
}

// --- ТЕМЫ И ПРЕСЕТЫ ---
const DEFAULT_THEME = {
    bg: 4279112474,
    accent: 4278244095,
    sliderFill: 4278244095,
    sliderBg: 4280824898,
    text: 4293457144,
    selText: 4278190080,
    btnBg: 0,
    btnIcon: 0,
    effect: "night_fireflies.js",
    fontFamily: "Segoe UI",
    fontSize: 13,
    effectSeed: 90210,
    lang: "en",
};

function load_theme() {
    try {
        if (utils.IsFile(THEME_FILE)) {
            const parsed = JSON.parse(utils.ReadTextFile(THEME_FILE));
            if (parsed.slider && !parsed.sliderFill) {
                parsed.sliderFill = parsed.slider;
            }
            return Object.assign({}, DEFAULT_THEME, parsed);
        }
    } catch (e) { }
    return Object.assign({}, DEFAULT_THEME);
}

function save_presets(list) {
    try {
        utils.WriteTextFile(PRESETS_FILE, JSON.stringify(list, null, 2));
    } catch (e) { }
}

function load_presets() {
    try {
        if (utils.IsFile(PRESETS_FILE)) {
            const list = JSON.parse(utils.ReadTextFile(PRESETS_FILE));
            if (Array.isArray(list) && list.length > 0) {
                if (typeof L === "function") {
                    for (let i = 0; i < list.length; i++) {
                        if (list[i] && list[i].id) {
                            list[i].name = L(list[i].id);
                        }
                    }
                }
                return list;
            }
        }
    } catch (e) { }
    const fallbackName = (typeof L === "function") ? L("preset_dark_amber") : "Dark Amber";
    const fresh = [{
        id: "preset_dark_amber",
        name: fallbackName,
        theme: Object.assign({}, DEFAULT_THEME)
    }];
    save_presets(fresh);
    return fresh;
}


function describe_color(col) {
    const r = (col >> 16) & 0xFF;
    const g = (col >> 8) & 0xFF;
    const b = col & 0xFF;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    const sat = max === 0 ? 0 : (max - min) / max;

    if (max < 36 || luma < 0.10)
        return L("color_black");
    if (min > 235 && sat < 0.12)
        return L("color_white");

    if (sat < 0.16) {
        if (luma < 0.25)
            return L("color_dark_gray");
        if (luma < 0.65)
            return L("color_gray");
        return L("color_light_gray");
    }

    let h = 0;
    const d = max - min;
    if (max === r)
        h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
    else if (max === g)
        h = ((b - r) / d + 2) * 60;
    else
        h = ((r - g) / d + 4) * 60;

    if (luma > 0.76 && sat < 0.48 && h >= 22 && h <= 65)
        return L("color_beige");
    if (h < 15 || h >= 345)
        return (max < 150) ? L("color_maroon") : L("color_red");
    if (h < 42)
        return (max < 150) ? L("color_brown") : L("color_orange");
    if (h < 68)
        return L("color_yellow");
    if (h < 160)
        return (max < 130) ? L("color_dark_green") : L("color_green");
    if (h < 200)
        return L("color_cyan");
    if (h < 255)
        return (max < 140) ? L("color_dark_blue") : L("color_blue");
    if (h < 300)
        return L("color_purple");
    return L("color_pink");

}

function generate_preset_name(t) {
    return describe_color(t.bg) + " / " + describe_color(t.text) + " / " + describe_color(t.accent);
}

function normalize_effect_id(t) {
    if (!t)
        return "none";
    const e = String(t.effect || "").trim();
    return (!e || e.toLowerCase() === "none") ? "none" : e.toLowerCase();
}

function is_same_theme(t1, t2) {
    return (t1.bg >>> 0) === (t2.bg >>> 0) &&
        (t1.accent >>> 0) === (t2.accent >>> 0) &&
        (t1.text >>> 0) === (t2.text >>> 0) &&
        (t1.selText >>> 0) === (t2.selText >>> 0) &&
        ((t1.sliderFill || t1.accent) >>> 0) === ((t2.sliderFill || t2.accent) >>> 0) &&
        ((t1.sliderBg || 0xFF373A40) >>> 0) === ((t2.sliderBg || 0xFF373A40) >>> 0) &&
        ((t1.btnBg || 0) >>> 0) === ((t2.btnBg || 0) >>> 0) &&
        ((t1.btnIcon || 0) >>> 0) === ((t2.btnIcon || 0) >>> 0) &&
        normalize_effect_id(t1) === normalize_effect_id(t2) &&
        (t1.fontFamily || "Segoe UI") === (t2.fontFamily || "Segoe UI") &&
        (t1.fontSize || 13) === (t2.fontSize || 13);
}

// --- БЕСШОВНАЯ КООРДИНАТНАЯ СЕТКА ПАНЕЛЕЙ ---
const panelRectsMap = {};

function get_panel_role_internal() {
    if (typeof PANEL_ROLE === "string" && PANEL_ROLE !== "")
        return PANEL_ROLE;
    return "unknown";
}
function broadcast_my_geom(askOthers) {
    if (typeof window === "undefined")
        return;
    const w = window.Width;
    const h = window.Height;
    if (w <= 0 || h <= 0)
        return;
    const role = get_panel_role_internal();
    panelRectsMap[role] = {
        w: w,
        h: h
    };
    try {
        window.NotifyOthers("panel_geom_sync", JSON.stringify({
            role: role,
            w: w,
            h: h,
            ask: Boolean(askOthers)
        }));
    } catch (e) { }
}

const LIVE_AUDIO_STATE = {
    bass: 0,
    mid: 0,
    high: 0
};

function handle_panel_geom_notify(name, info) {
    if (typeof handle_debug_hud_notify === "function" && handle_debug_hud_notify(name, info)) {
        return true;
    }
    if (typeof handle_stat_notify === "function" && handle_stat_notify(name, info)) {
        return true;
    }
    if (typeof dbg_count_notify === "function") {
        dbg_count_notify();
    }
    if (name === "bg_master_tick") {
        const parts = String(info || "").split("|");
        if (parts.length >= 4) {
            LIVE_AUDIO_STATE.bass = Number(parts[1]) || 0;
            LIVE_AUDIO_STATE.mid = Number(parts[2]) || 0;
            LIVE_AUDIO_STATE.high = Number(parts[3]) || 0;
        }
        if (typeof on_bg_master_tick === "function") {
            on_bg_master_tick(parts[0]);
        }
        return true;
    }

    if (name === "live_audio_bands") {
        const parts = String(info || "").split("|");
        if (parts.length >= 3) {
            LIVE_AUDIO_STATE.bass = Number(parts[0]) || 0;
            LIVE_AUDIO_STATE.mid = Number(parts[1]) || 0;
            LIVE_AUDIO_STATE.high = Number(parts[2]) || 0;
        }
        return true;
    }
    if (name === "panel_geom_sync") {
        try {
            const d = JSON.parse(info);
            if (d && d.role) {
                const prev = panelRectsMap[d.role];
                const changed = !prev || prev.w !== d.w || prev.h !== d.h;
                if (changed) {
                    panelRectsMap[d.role] = {
                        w: d.w,
                        h: d.h
                    };
                    if (typeof window !== "undefined")
                        window.Repaint();
                }
                if (d.ask) {
                    broadcast_my_geom(false);
                }
            }
        } catch (e) { }
        return true;
    }
    if (name === "preload_effect") {
        try {
            const previewTheme = JSON.parse(info);
            if (typeof invalidate_effect_cache === "function") {
                invalidate_effect_cache(previewTheme.effect);
            }
            const inst = get_cached_effect_inst(previewTheme.effect);
            if (inst && inst.drawBg) {

                const tmp = gdi.CreateImage(8, 8);
                const g = tmp.GetGraphics();
                inst.drawBg(g, 8, 8, previewTheme);
                tmp.ReleaseGraphics(g);
                try {
                    tmp.Dispose();
                } catch (e) { }
            }
        } catch (e) { }
        return true;
    }
    return false;
}

const PANEL_SPLIT_GAP = 2;

function get_panel_global_pos() {
    const w = (typeof window !== "undefined") ? window.Width : 0;
    const h = (typeof window !== "undefined") ? window.Height : 0;
    const role = get_panel_role_internal();
    if (w > 0 && h > 0) {
        const cur = panelRectsMap[role];
        if (!cur || cur.w !== w || cur.h !== h) {
            broadcast_my_geom(true);
        }
    }
    const leftColW = (panelRectsMap.pm && panelRectsMap.pm.w) || (panelRectsMap.vis && panelRectsMap.vis.w) || 0;
    const pmH = (panelRectsMap.pm && panelRectsMap.pm.h) || 0;
    const npH = (panelRectsMap.np && panelRectsMap.np.h) || 0;
    const plH = (panelRectsMap.pl && panelRectsMap.pl.h) || 0;
    const splitGap = PANEL_SPLIT_GAP;
    if (role === "pm")
        return {
            x: 0,
            y: 0
        };
    if (role === "vis")
        return {
            x: 0,
            y: pmH > 0 ? (pmH + splitGap) : 0
        };
    if (role === "np")
        return {
            x: leftColW > 0 ? (leftColW + splitGap) : 0,
            y: 0
        };
    if (role === "pl")
        return {
            x: leftColW > 0 ? (leftColW + splitGap) : 0,
            y: npH > 0 ? (npH + splitGap) : 0
        };
    if (role === "ctrl")
        return {
            x: leftColW > 0 ? (leftColW + splitGap) : 0,
            y: (npH > 0 && plH > 0) ? (npH + plH + splitGap * 2) : 0
        };
    return {
        x: 0,
        y: 0
    };
}

window.SetTimeout(function () {
    broadcast_my_geom(true);
    if (typeof window !== "undefined")
        window.Repaint();
}, 100);
window.SetTimeout(function () {
    broadcast_my_geom(true);
    if (typeof window !== "undefined")
        window.Repaint();
}, 600);

function handle_common_keydown(vk) {
    if (typeof handle_debug_hud_keydown === "function" && handle_debug_hud_keydown(vk)) {
        return true;
    }
    if (vk === VK_F && utils.IsKeyPressed(VK_CONTROL)) {
        if (typeof window !== "undefined") {
            window.NotifyOthers("open_playlist_search", "");
        }
        return true;
    }
    if (vk === VK_SPACE) {
        if (fb.IsPlaying)
            fb.PlayOrPause();
        else
            fb.Play();
        if (typeof window !== "undefined")
            window.Repaint();
        return true;
    }
    if (vk === VK_RETURN) {
        const playing = plman.GetPlayingItemLocation();
        if (fb.IsPlaying && playing.IsValid && plman.ActivePlaylist !== playing.PlaylistIndex) {
            plman.ActivePlaylist = playing.PlaylistIndex;
        }
        if (typeof window !== "undefined")
            window.NotifyOthers("scroll_to_playing", "");
        return true;
    }
    return false;
}

function forward_modal_char(code, isModalOpen) {
    if (!isModalOpen)
        return false;
    if (typeof window !== "undefined") {
        window.NotifyOthers("modal_char", String(code));
    }
    return true;
}

function forward_modal_keydown(vk, isModalOpen) {
    if (typeof handle_debug_hud_keydown === "function" && handle_debug_hud_keydown(vk)) {
        return true;
    }
    if (vk === VK_F && utils.IsKeyPressed(VK_CONTROL)) {
        if (typeof window !== "undefined") {
            window.NotifyOthers("open_playlist_search", "");
        }
        return true;
    }
    if (!isModalOpen)
        return false;
    if (typeof window !== "undefined") {
        window.NotifyOthers("modal_key_down", String(vk));
    }
    return true;
}

const SEARCH_CFG_FILE = JSON_DIR + "search.json";
let searchCfgCache = null;

function build_url_from_cfg_entry(entry) {
    if (!entry) return "";
    if (typeof entry === "string") return entry;
    if (entry.url) return String(entry.url);
    if (entry.host) {
        const sl = String.fromCharCode(47);
        const p = String(entry.path || "");
        const sub = entry.subdomain ? (String(entry.subdomain).trim() + ".") : "";
        let h = String(entry.host).trim().replace(/^https?:\/\//i, "");
        if (sub && h.toLowerCase().indexOf(sub.toLowerCase()) !== 0) {
            h = sub + h;
        }
        return "https:" + sl + sl + h + (p.charAt(0) === sl ? p : (sl + p));
    }
    return "";
}

function load_search_config() {
    if (searchCfgCache)
        return searchCfgCache;
    try {
        if (utils.IsFile(SEARCH_CFG_FILE)) {
            const raw = String(utils.ReadTextFile(SEARCH_CFG_FILE) || "").replace(/^\uFEFF/, "");
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === "object") {
                searchCfgCache = parsed;
                return searchCfgCache;
            }
        }
    } catch (e) { }
    searchCfgCache = {
        web_links: {
            discogs: { priority: 1, host: "https://discogs.com", path: "/search/?q={query}&type=all" },
            musicbrainz: { priority: 2, host: "musicbrainz.org", path: "/search?query={query}&type=recording" },
            youtube: { priority: 3, host: "https://youtube.com", path: "/results?search_query={query}" },
            yandex: { priority: 4, host: "music.yandex.ru", path: "/search?text={query}" },
            google: { priority: 5, host: "www.google.com", path: "/search?q={google_query}" },
            google_radio: { priority: 6, host: "www.google.com", path: "/search?q={google_query}" },
            lrclib: { priority: 7, host: "lrclib.net", path: "/search/{query}" }
        },
        api: {}
    };
    return searchCfgCache;
}

function format_search_template(tpl, vars) {
    let out = String(tpl || "");
    if (!out || !vars)
        return out;
    for (const k in vars) {
        if (Object.prototype.hasOwnProperty.call(vars, k)) {
            const val = encodeURIComponent(String(vars[k] || "").trim());
            out = out.split("{" + k + "}").join(val);
        }
    }
    return out;
}

function S(key, vars) {
    const cfg = load_search_config();
    const links = (cfg && cfg.web_links) ? cfg.web_links : {};
    const entry = links[String(key || "").trim()];
    const tpl = build_url_from_cfg_entry(entry);
    if (!tpl)
        return "";
    return format_search_template(tpl, vars || {});
}

function get_search_api_config(section) {
    const cfg = load_search_config();
    const api = (cfg && cfg.api) ? cfg.api : {};
    return api[String(section || "").trim()] || null;
}

function build_google_music_query(rawQuery, extraMode) {
    const src = String(rawQuery || "").trim();
    if (!src)
        return "";
    const qt = String.fromCharCode(34);
    if (extraMode === "radio") {
        return qt + src.split(qt).join("") + qt + " radio";
    }
    let parts = [];
    if (src.indexOf("\u00B7") >= 0) {
        parts = src.split("\u00B7");
    } else if (src.indexOf(" - ") >= 0) {
        parts = src.split(" - ");
    } else if (src.indexOf(" \u2013 ") >= 0) {
        parts = src.split(" \u2013 ");
    } else if (src.indexOf(" \u2014 ") >= 0) {
        parts = src.split(" \u2014 ");
    }
    const cleanParts = [];
    for (let i = 0; i < parts.length; i++) {
        const p = String(parts[i] || "").split(qt).join("").replace(/\s+/g, " ").trim();
        if (p)
            cleanParts.push(qt + p + qt);
    }
    if (cleanParts.length >= 2) {
        return cleanParts.join(" ") + " song OR track";
    }
    const single = src.split("\u00B7").join(" ").split(qt).join("").replace(/\s+/g, " ").trim();
    return qt + single + qt + " song OR track";
}

function open_track_search_url(siteId, rawQuery, extraMode, varsObj) {
    const keyMap = {
        1: "discogs",
        2: "musicbrainz",
        3: "youtube",
        4: "yandex",
        5: (extraMode === "radio") ? "google_radio" : "google",
        6: "lrclib"
    };
    const svcKey = typeof siteId === "string" ? siteId : (keyMap[siteId] || "");
    if (!svcKey)
        return;
    const clean = String(rawQuery || "").split("\u00B7").join(" ").replace(/\s+/g, " ").trim();
    if (!clean && !varsObj)
        return;
    const gQuery = build_google_music_query(rawQuery, extraMode);
    const vars = Object.assign({
        query: clean,
        query_sep: String(rawQuery || "").trim(),
        google_query: gQuery,
        artist: "",
        title: "",
        title_clean: "",
        album: ""
    }, varsObj || {});
    const targetUrl = S(svcKey, vars);
    if (targetUrl !== "") {
        try {
            const wsh = new ActiveXObject("WScript.Shell");
            wsh.Run(targetUrl);
        } catch (e) { }
    }
}

function is_music_playlist_for_megashuffle(p) {
    if (p < 0 || p >= plman.PlaylistCount)
        return false;
    const list = plman.GetPlaylistItems(p);
    const total = list.Count;
    if (total === 0)
        return false;
    const plName = plman.GetPlaylistName(p);
    try {
        if (utils.IsFile(LAST_TRACKS_FILE)) {
            const data = JSON.parse(utils.ReadTextFile(LAST_TRACKS_FILE));
            if (data && typeof data === "object" && data[plName] && data[plName].podcast === true) {
                return false;
            }
        }
    } catch (e) { }
    const sample = Math.min(total, 30);
    let radioCnt = 0;
    for (let i = 0; i < sample; i++) {
        if (is_http_url(list[i].Path)) {
            radioCnt++;
        }
    }
    return radioCnt <= sample / 2;
}

function parse_radio_stream_meta(rawStreamStr, stationName) {
    let s = String(rawStreamStr || "").trim();
    const st = String(stationName || "").trim();
    if (!s || is_http_url(s) || (st && s.toLowerCase() === st.toLowerCase())) {
        return { artist: "", title: "", hasTrack: false };
    }
    const seps = [" \u00B7 ", " - ", " \u2013 ", " \u2014 "];
    for (let i = 0; i < seps.length; i++) {
        const sep = seps[i];
        const idx = s.indexOf(sep);
        if (idx > 0) {
            const left = s.slice(0, idx).trim();
            const right = s.slice(idx + sep.length).trim();
            if (left && right) {
                if (st && left.toLowerCase() === st.toLowerCase()) {
                    return parse_radio_stream_meta(right, st);
                }
                if (st && right.toLowerCase() === st.toLowerCase()) {
                    return parse_radio_stream_meta(left, st);
                }
                return { artist: left, title: right, hasTrack: true };
            }
        }
    }
    return { artist: "", title: s, hasTrack: true };
}

function extract_primary_artist(rawArtist) {
    let s = String(rawArtist || "").trim();
    if (!s)
        return "";
    // 1. Отрезаем уточнения в скобках: "Artist (Official)" -> "Artist"
    s = s.replace(/\s*[\(\[][^\)\]]*[\)\]]/g, " ");
    // 2. Отрезаем фиты и коллаборации: feat., ft., featuring, vs., pres., x (и ", with ")
    s = s.replace(/\s+(?:feat\.?|ft\.?|featuring|vs\.?|versus|pres\.?|presents|при\s+уч\.?)\s+.*$/i, "");
    s = s.replace(/,\s+with\s+.*$/i, "");
    s = s.replace(/\s+[x×]\s+.*$/i, "");
    // 3. Отрезаем перечисления через ";", "," или "/" (если это два имени, а не аббревиатура вроде "AC/DC")
    s = s.split(";").shift().split(",").shift().trim();
    if (s.indexOf("/") >= 0) {
        const parts = s.split("/");
        const left = String(parts[0] || "").trim();
        const right = String(parts[1] || "").trim();
        if (left.length > 3 || right.length > 3) {
            s = left;
        }
    }
    return s.replace(/\s+/g, " ").trim();
}

// --- BACKGROUND EFFECTS ENGINE INCLUDE ---
(function () {
    const effectsEnginePath = ROOT_DIR + "Data" + BS + "js" + BS + "effects_engine.js";
    if (utils.IsFile(effectsEnginePath)) {
        include(effectsEnginePath);
    }
})();

// --- LOCALIZATION (I18N) MODULE INCLUDE ---
(function () {
    const i18nPath = ROOT_DIR + "Data" + BS + "js" + BS + "i18n.js";
    if (utils.IsFile(i18nPath)) {
        include(i18nPath);
    }
})();

(function () {
    const dbgHudPath = ROOT_DIR + "Data" + BS + "js" + BS + "debug_hud.js";
    if (utils.IsFile(dbgHudPath)) {
        include(dbgHudPath);
    }
    const statPath = ROOT_DIR + "Data" + BS + "js" + BS + "stat.js";
    if (utils.IsFile(statPath)) {
        include(statPath);
    }
})();


// --- SHARED ONLINE ARTWORK FETCHER (ITUNES + DEEZER, ZERO DISK CACHE) ---
function clear_online_art_disk_cache() { }

function cleanup_online_art_temp_files(reqId) {
    if (!reqId)
        return;
    try {
        const fso = new ActiveXObject("Scripting.FileSystemObject");
        const f1 = SYS_TEMP_DIR + "radobar_art_" + reqId + ".vbs";
        const f2 = SYS_TEMP_DIR + "radobar_art_" + reqId + ".done";
        const f3 = SYS_TEMP_DIR + "radobar_art_" + reqId + ".jpg";
        if (fso.FileExists(f1)) fso.DeleteFile(f1, true);
        if (fso.FileExists(f2)) fso.DeleteFile(f2, true);
        if (fso.FileExists(f3)) fso.DeleteFile(f3, true);
    } catch (e) { }
}

function fetch_online_cover_async(opts, onComplete) {
    if (!is_internet_allowed()) {
        if (typeof onComplete === "function") onComplete("");
        return null;
    }
    const artCfg = get_search_api_config("artwork");
    if (artCfg && artCfg.enabled === false) {
        if (typeof onComplete === "function") onComplete("");
        return null;
    }

    const artist = String((opts && opts.artist) || "").trim();
    const title = String((opts && opts.title) || "").trim();
    const album = (!opts || !opts.isRadio) ? String((opts && opts.album) || "").trim() : "";

    if (!title && !artist) {
        if (typeof onComplete === "function") onComplete("");
        return null;
    }

    const primaryArtist = extract_primary_artist(artist);
    const cleanTitle = title.replace(/\s*[\(\[][^\)\]]*[\)\]]/g, " ").replace(/\s+/g, " ").trim();

    const qMain = (primaryArtist && title) ? (primaryArtist + " " + title) : (title || primaryArtist);
    const qAlt = (primaryArtist && cleanTitle && cleanTitle !== title) ? (primaryArtist + " " + cleanTitle) : "";
    const qAlbum = (primaryArtist && album) ? (primaryArtist + " " + album) : "";

    const sl = String.fromCharCode(47);
    const dot = String.fromCharCode(46);
    const proto = "https:" + sl + sl;
    const itunesDefHost = "itunes" + dot + "apple" + dot + "com";
    const deezerDefHost = "api" + dot + "deezer" + dot + "com";

    const defaultSteps = [
        { priority: 1, parser: "itunes", require: "query", host: itunesDefHost, path: sl + "search?media=music&entity=song&limit=3&term={query}" },
        { priority: 2, parser: "itunes", require: "query_clean", host: itunesDefHost, path: sl + "search?media=music&entity=song&limit=3&term={query_clean}" },
        { priority: 3, parser: "itunes", require: "query_album", host: itunesDefHost, path: sl + "search?media=music&entity=album&limit=2&term={query_album}" },
        { priority: 4, parser: "deezer", require: "query", host: deezerDefHost, path: sl + "search?limit=3&q={query}" }
    ];

    const rawSteps = (artCfg && Array.isArray(artCfg.steps) && artCfg.steps.length > 0)
        ? artCfg.steps.slice().sort(function (a, b) { return (Number(a.priority) || 99) - (Number(b.priority) || 99); })
        : defaultSteps;

    const reqValues = {
        query: qMain,
        query_clean: qAlt,
        query_album: qAlbum,
        artist: primaryArtist,
        title: title,
        title_clean: (cleanTitle && cleanTitle !== title) ? cleanTitle : "",
        album: album
    };

    const resolvedSteps = new Array();
    for (let i = 0; i < rawSteps.length; i++) {
        const st = rawSteps[i];
        const reqKey = String(st.require || "").trim();
        if (reqKey && !reqValues[reqKey])
            continue;
        const tpl = build_url_from_cfg_entry(st);
        if (!tpl)
            continue;
        if (tpl.indexOf("{query_clean}") >= 0 && !qAlt)
            continue;
        if (tpl.indexOf("{query_album}") >= 0 && !qAlbum)
            continue;
        if (tpl.indexOf("{album}") >= 0 && !album)
            continue;
        if (tpl.indexOf("{title_clean}") >= 0 && !reqValues.title_clean)
            continue;

        const finalUrl = format_search_template(tpl, reqValues);
        const parserKind = String(st.parser || "itunes").trim().toLowerCase();
        if (finalUrl) {
            resolvedSteps.push({ url: finalUrl, parser: parserKind });
        }
    }

    if (resolvedSteps.length === 0) {
        if (typeof onComplete === "function") onComplete("");
        return null;
    }

    const userAgentStr = String((artCfg && artCfg.user_agent) || "Radobar/1.0").split('"').join("");
    const itunesTargetSz = String((artCfg && artCfg.itunes_size) || "500x500bb").split('"').join("").trim() || "500x500bb";
    const itunesPlainSz = itunesTargetSz.replace(/bb$/i, "");

    const reqId = Date.now() + "_" + Math.floor(Math.random() * 100000);
    const vbsPath = SYS_TEMP_DIR + "radobar_art_" + reqId + ".vbs";
    const donePath = SYS_TEMP_DIR + "radobar_art_" + reqId + ".done";
    const cachedImgPath = SYS_TEMP_DIR + "radobar_art_" + reqId + ".jpg";

    const vbsLines = [
        'On Error Resume Next',
        'Function HttpGetText(u)',
        '    HttpGetText = ""',
        '    Err.Clear',
        '    Set http = CreateObject("WinHttp.WinHttpRequest.5.1")',
        '    http.SetTimeouts 4000, 4000, 6000, 6000',
        '    http.Open "GET", u, False',
        '    http.SetRequestHeader "User-Agent", "' + userAgentStr + '"',
        '    http.Send',
        '    If Err.Number = 0 And http.Status = 200 Then',
        '        Set stm = CreateObject("ADODB.Stream")',
        '        stm.Type = 1',
        '        stm.Open',
        '        stm.Write http.ResponseBody',
        '        stm.Position = 0',
        '        stm.Type = 2',
        '        stm.Charset = "utf-8"',
        '        HttpGetText = stm.ReadText',
        '        stm.Close',
        '    End If',
        'End Function',
        'Function DownloadImg(u, dst)',
        '    DownloadImg = False',
        '    If u = "" Then Exit Function',
        '    Err.Clear',
        '    Set http = CreateObject("WinHttp.WinHttpRequest.5.1")',
        '    http.SetTimeouts 4000, 4000, 7000, 7000',
        '    http.Open "GET", u, False',
        '    http.SetRequestHeader "User-Agent", "' + userAgentStr + '"',
        '    http.Send',
        '    If Err.Number = 0 And http.Status = 200 Then',
        '        Set stm = CreateObject("ADODB.Stream")',
        '        stm.Type = 1',
        '        stm.Open',
        '        stm.Write http.ResponseBody',
        '        If stm.Size > 1024 Then',
        '            stm.SaveToFile dst, 2',
        '            DownloadImg = True',
        '        End If',
        '        stm.Close',
        '    End If',
        'End Function',
        'Function ExtractItunesUrl(jsonTxt)',
        '    ExtractItunesUrl = ""',
        '    bs = Chr(92)',
        '    qt = Chr(34)',
        '    Set re = New RegExp',
        '    re.Pattern = qt & "artworkUrl100" & qt & bs & "s*:" & bs & "s*" & qt & "([^" & qt & "]+)" & qt',
        '    re.IgnoreCase = True',
        '    Set m = re.Execute(jsonTxt)',
        '    If m.Count > 0 Then',
        '        u = Replace(m(0).SubMatches(0), bs & "/", "/")',
        '        u = Replace(u, "100x100bb", "' + itunesTargetSz + '")',
        '        u = Replace(u, "100x100", "' + itunesPlainSz + '")',
        '        ExtractItunesUrl = u',
        '    End If',
        'End Function',
        'Function ExtractDeezerUrl(jsonTxt)',
        '    ExtractDeezerUrl = ""',
        '    bs = Chr(92)',
        '    qt = Chr(34)',
        '    Set re = New RegExp',
        '    re.Pattern = qt & "cover_big" & qt & bs & "s*:" & bs & "s*" & qt & "([^" & qt & "]+)" & qt',
        '    re.IgnoreCase = True',
        '    Set m = re.Execute(jsonTxt)',
        '    If m.Count > 0 Then',
        '        ExtractDeezerUrl = Replace(m(0).SubMatches(0), bs & "/", "/")',
        '    End If',
        'End Function',
        'artUrl = ""'
    ];

    for (let sIdx = 0; sIdx < resolvedSteps.length; sIdx++) {
        const stepObj = resolvedSteps[sIdx];
        const fnName = (stepObj.parser === "deezer") ? "ExtractDeezerUrl" : "ExtractItunesUrl";
        vbsLines.push(
            'If artUrl = "" Then',
            '    res = HttpGetText("' + stepObj.url + '")',
            '    artUrl = ' + fnName + '(res)',
            'End If'
        );
    }

    vbsLines.push(
        'ok = DownloadImg(artUrl, "' + cachedImgPath + '")',
        'Set fso = CreateObject("Scripting.FileSystemObject")',
        'Set tf = fso.CreateTextFile("' + donePath + '", True)',
        'If ok Then tf.WriteLine "OK" Else tf.WriteLine "NONE"',
        'tf.Close'
    );

    try {
        if (typeof stat_track_event === "function") stat_track_event("cover_req");
        utils.WriteTextFile(vbsPath, vbsLines.join("\r\n"));
        const wsh = new ActiveXObject("WScript.Shell");
        wsh.Run('wscript.exe ' + sl + sl + 'B ' + sl + sl + 'Nologo "' + vbsPath + '"', 0, false);

        let ticks = 0;
        let canceled = false;
        const pollTimer = window.SetInterval(function () {
            if (canceled) {
                window.ClearInterval(pollTimer);
                cleanup_online_art_temp_files(reqId);
                window.SetTimeout(function () {
                    cleanup_online_art_temp_files(reqId);
                }, 2500);
                return;
            }
            ticks++;
            if (utils.IsFile(donePath)) {
                window.ClearInterval(pollTimer);
                let status = "";
                try {
                    status = String(utils.ReadTextFile(donePath) || "").trim();
                } catch (e) { }
                const resultPath = (status === "OK" && utils.IsFile(cachedImgPath)) ? cachedImgPath : "";
                if (typeof stat_track_event === "function") {
                    if (resultPath) {
                        let fSize = 0;
                        try {
                            const fsoSz = new ActiveXObject("Scripting.FileSystemObject");
                            fSize = Number(fsoSz.GetFile(resultPath).Size) || 0;
                        } catch (e) { }
                        stat_track_event("cover_ok", { bytes: fSize });
                    } else {
                        stat_track_event("cover_miss");
                    }
                }
                if (typeof onComplete === "function") {
                    onComplete(resultPath);
                }
                window.SetTimeout(function () {
                    cleanup_online_art_temp_files(reqId);
                }, 1500);
            }
            else if (ticks >= 180) {
                window.ClearInterval(pollTimer);
                cleanup_online_art_temp_files(reqId);
                if (typeof onComplete === "function") {
                    onComplete("");
                }
            }
        }, 50);

        return function cancel_fetch() {
            canceled = true;
        };
    } catch (e) {
        cleanup_online_art_temp_files(reqId);
        if (typeof onComplete === "function") onComplete("");
        return null;
    }
}



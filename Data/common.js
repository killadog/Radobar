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
const VK_F2 = 0x71;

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

const THEME_FILE = ROOT_DIR + "Data" + BS + "ui_theme.json";
const PRESETS_FILE = ROOT_DIR + "Data" + BS + "ui_presets.json";
const TRAFFIC_FILE = ROOT_DIR + "Data" + BS + "radio_traffic.json";
const LAST_TRACKS_FILE = ROOT_DIR + "Data" + BS + "playlist_last_tracks.json";
const LOCKS_FILE = ROOT_DIR + "Data" + BS + "playlist_locks.json";
const FOLDER_LINKS_FILE = ROOT_DIR + "Data" + BS + "playlist_folders.json";
const EFFECTS_DIR = ROOT_DIR + "Data" + BS + "Effects" + BS;
const RADIO_DIR = ROOT_DIR + "Data" + BS + "Radio_Covers" + BS;

const SYS_TEMP_DIR = (function () {
    try {
        const fso = new ActiveXObject("Scripting.FileSystemObject");
        const tmpFolder = fso.GetSpecialFolder(2);
        if (tmpFolder && tmpFolder.Path) {
            const p = String(tmpFolder.Path);
            return p.endsWith(BS) ? p : (p + BS);
        }
    } catch (e) {}
    return ROOT_DIR + "Data" + BS;
})();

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
    const marker = BS + "music" + BS;
    const idx = p.lastIndexOf(marker);
    if (idx >= 0) {
        p = "music" + BS + p.slice(idx + marker.length);
    } else if (p.indexOf("music" + BS) !== 0) {
        const plainIdx = p.lastIndexOf("music" + BS);
        if (plainIdx >= 0) {
            p = p.slice(plainIdx);
        }
    }
    return subSong !== undefined ? (p + "|" + subSong) : p;
}

// --- ТЕМЫ И ПРЕСЕТЫ ---
const DEFAULT_THEME = {
    bg: 0xFF111113,
    accent: 0xFFFF8C00,
    sliderFill: 0xFFFF8C00,
    sliderBg: 0xFF373A40,
    text: 0xFFF5F5F5,
    selText: 0xFF000000,
    effect: "carbon_mesh.js",
    effectSeed: 90210,
    fontFamily: "Segoe UI",
    fontSize: 13,
    lang: "en",
};

const BUILTIN_PRESETS = [{
        id: "preset_dark_amber",
        name: "Dark Amber",
        theme: {
            bg: 0xFF111113,
            accent: 0xFFFF8C00,
            sliderFill: 0xFFFF8C00,
            sliderBg: 0xFF373A40,
            text: 0xFFF5F5F5,
            selText: 0xFF000000,
            effect: "carbon_mesh.js",
            fontFamily: "Segoe UI",
            fontSize: 13
        }
    }, {
        id: "preset_cold_neon",
        name: "Cold Neon",
        theme: {
            bg: 0xFF0E131A,
            accent: 0xFF00D2FF,
            sliderFill: 0xFF00D2FF,
            sliderBg: 0xFF283442,
            text: 0xFFE8F4F8,
            selText: 0xFF000000,
            effect: "matte_bg.js",
            fontFamily: "Segoe UI",
            fontSize: 13
        }
    }, {
        id: "preset_emerald_graphite",
        name: "Emerald Graphite",
        theme: {
            bg: 0xFF121614,
            accent: 0xFF2ECC71,
            sliderFill: 0xFF2ECC71,
            sliderBg: 0xFF2E3833,
            text: 0xFFF0F5F2,
            selText: 0xFF000000,
            effect: "matte_bg.js",
            fontFamily: "Segoe UI",
            fontSize: 13
        }
    }, {
        id: "preset_vintage_bordeaux",
        name: "Vintage Bordeaux",
        theme: {
            bg: 0xFF1A1114,
            accent: 0xFFFF4D6D,
            sliderFill: 0xFFFF4D6D,
            sliderBg: 0xFF3D2930,
            text: 0xFFF8EDF0,
            selText: 0xFF000000,
            effect: "matte_bg.js",
            fontFamily: "Segoe UI",
            fontSize: 13
        }
    }
];

function load_theme() {
    try {
        if (utils.IsFile(THEME_FILE)) {
            const parsed = JSON.parse(utils.ReadTextFile(THEME_FILE));
            if (parsed.slider && !parsed.sliderFill) {
                parsed.sliderFill = parsed.slider;
            }
            return Object.assign({}, DEFAULT_THEME, parsed);
        }
    } catch (e) {}
    return Object.assign({}, DEFAULT_THEME);
}

function save_presets(list) {
    try {
        utils.WriteTextFile(PRESETS_FILE, JSON.stringify(list, null, 2));
    } catch (e) {}
}

function get_localized_builtin_presets() {
    const copy = JSON.parse(JSON.stringify(BUILTIN_PRESETS));
    if (typeof L === "function") {
        for (let i = 0; i < copy.length; i++) {
            if (copy[i].id) {
                copy[i].name = L(copy[i].id);
            }
        }
    }
    return copy;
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
    } catch (e) {}
    const fresh = get_localized_builtin_presets();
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
    } catch (e) {}
}
function handle_panel_geom_notify(name, info) {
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
        } catch (e) {}
        return true;
    }
    if (name === "preload_effect") {
        try {
            const previewTheme = JSON.parse(info);
            const inst = get_cached_effect_inst(previewTheme.effect);
            if (inst && inst.drawBg) {
                const tmp = gdi.CreateImage(8, 8);
                const g = tmp.GetGraphics();
                inst.drawBg(g, 8, 8, previewTheme);
                tmp.ReleaseGraphics(g);
                try {
                    tmp.Dispose();
                } catch (e) {}
            }
        } catch (e) {}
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

// --- ПОДКЛЮЧЕНИЕ ДВИЖКА ФОНОВЫХ ЭФФЕКТОВ ---
(function () {
    const effectsEnginePath = ROOT_DIR + "Data" + BS + "effects_engine.js";
    if (utils.IsFile(effectsEnginePath)) {
        include(effectsEnginePath);
    }
})();

// --- ПОДКЛЮЧЕНИЕ МОДУЛЯ МУЛЬТИЯЗЫЧНОСТИ ---
(function () {
    const i18nPath = ROOT_DIR + "Data" + BS + "i18n.js";
    if (utils.IsFile(i18nPath)) {
        include(i18nPath);
    }
})();

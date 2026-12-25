// Модуль мультиязычности интерфейса для панелей foobar2000 (JS Panel)
// Расположение: \Data\i18n.js

const LANGS_DIR = ROOT_DIR + "Data" + BS + "Langs" + BS;
const i18nDictCache = {};
let i18nActiveCode = "en";
let i18nActiveDict = null;
let i18nFallbackDict = null;
let i18nLastErr = "";

function load_lang_dict_by_code(code) {
    const cleanCode = String(code || "en").trim().toLowerCase();
    if (i18nDictCache[cleanCode]) {
        return i18nDictCache[cleanCode];
    }
    const fullPath = LANGS_DIR + cleanCode + ".json";
    try {
        if (!utils.IsFile(fullPath)) {
            i18nLastErr = "File not found: " + fullPath;
            return null;
        }
        const raw = String(utils.ReadTextFile(fullPath) || "").replace(/^\uFEFF/, "");
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
            i18nDictCache[cleanCode] = parsed;
            return parsed;
        }
    } catch (e) {
        i18nLastErr = "JSON error (" + cleanCode + "): " + e.message;
    }
    return null;
}

function set_active_language(code) {
    const cleanCode = String(code || "en").trim().toLowerCase();
    if (!i18nFallbackDict) {
        i18nFallbackDict = load_lang_dict_by_code("en") || {};
    }
    const loaded = load_lang_dict_by_code(cleanCode);
    if (loaded) {
        i18nActiveCode = cleanCode;
        i18nActiveDict = loaded;
    } else {
        i18nActiveCode = "en";
        i18nActiveDict = i18nFallbackDict;
    }
}

function L(key) {
    if (!i18nActiveDict) {
        const initCode = (typeof uiTheme !== "undefined" && uiTheme && uiTheme.lang) ? uiTheme.lang : "en";
        set_active_language(initCode);
    }
    let str = (i18nActiveDict && i18nActiveDict[key] !== undefined)
     ? String(i18nActiveDict[key])
     : ((i18nFallbackDict && i18nFallbackDict[key] !== undefined) ? String(i18nFallbackDict[key]) : String(key));

    if (arguments.length > 1) {
        for (let i = 1; i < arguments.length; i++) {
            const token = "{" + (i - 1) + "}";
            str = str.split(token).join(String(arguments[i]));
        }
    }
    return str;
}

function scan_available_languages() {
    const foundFiles = [];
    try {
        const gFiles = utils.Glob(LANGS_DIR + "*.json");
        if (gFiles && typeof gFiles.length === "number") {
            for (let i = 0; i < gFiles.length; i++) {
                if (gFiles[i])
                    foundFiles.push(String(gFiles[i]));
            }
        }
    } catch (e) {}
    if (foundFiles.length === 0) {
        try {
            const fso = new ActiveXObject("Scripting.FileSystemObject");
            if (fso.FolderExists(LANGS_DIR)) {
                const folder = fso.GetFolder(LANGS_DIR);
                const fc = new Enumerator(folder.Files);
                for (; !fc.atEnd(); fc.moveNext()) {
                    const f = fc.item();
                    if (f && String(f.Name).toLowerCase().endsWith(".json")) {
                        foundFiles.push(String(f.Path));
                    }
                }
            }
        } catch (e) {}
    }

    const list = [];
    for (let i = 0; i < foundFiles.length; i++) {
        const fullPath = foundFiles[i];
        if (!fullPath || !utils.IsFile(fullPath))
            continue;
        const fileName = fullPath.slice(fullPath.lastIndexOf(BS) + 1);
        const code = fileName.replace(/\.json$/i, "").toLowerCase();
        const dict = load_lang_dict_by_code(code);
        const langName = (dict && dict["@lang"]) ? String(dict["@lang"]) : (i18nLastErr || code.toUpperCase());
        list.push({
            code: code,
            name: langName
        });
    }

    list.sort(function (a, b) {
        return a.name.localeCompare(b.name);
    });

    if (list.length === 0 && i18nLastErr) {
        list.push({
            code: "en",
            name: i18nLastErr
        });
    }

    return list;
}

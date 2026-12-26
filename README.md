[English](#english) | [Русский](#русский)

<div align="center">
   
# Radobar

**Rad**ical **o**verhaul for foo**bar** — a lightweight JS UI script suite and portable x64 setup for foobar2000

![](https://img.shields.io/badge/foobar2000-x64-blue)
![](https://img.shields.io/badge/JS%20Panel-1.17%2B-blue)
![](https://img.shields.io/badge/Windows-10%20%7C%2011-blue)

[Key Features](#en-features) · [Quick Start](#en-quickstart) · [Data\Music](#en-music) · [Radio Covers](#en-radio) · [Hotkeys & Controls](#en-hotkeys) · [Custom Effects & Languages](#en-custom) · [F.A.Q.](#en-faq) · [Repository Structure](#en-structure) · [Credits & License](#en-credits)

<img src="img/Radobar_Preview.webp" alt="Radobar preview" />

<details>

<summary><b>📸 More Screenshots — Equalizer, Track Info & Lyrics, Themes, Backup & Restore</b></summary>
<br>

| Built-in 18-Band Graphic Equalizer | Track Info, Artist Bio & Synced Lyrics |
| :---: | :---: |
| <img src="img/eq_view.png" alt="18-Band Equalizer" /> | <img src="img/track_info.png" alt="Track Info & Lyrics" width="410" /> |

| Color Presets & Magic Theme Roulette | GUI Backup & Restore Manager |
| :---: | :---: |
| <img src="img/themes_magic.png" alt="Color Presets & Magic" width="410" /> | <img src="img/backup_restore.png" alt="Backup & Restore" width="410" /> |

</details>

</div>

---


## <a id="english"></a>English

**Radobar** is a modular UI and script suite for **[foobar2000](https://foobar2000.org) (x64)** built around a single component — **[JS Panel](https://github.com/santiagorod92/foo_js_panel) (foo_js_panel)**. Designed with a seamless unified background across all 5 panels, customizable color schemes and live animated wallpapers, a smart podcast mode, and single-file deployment.

> **Note:** No binary files (`foobar2000.exe` or `.dll`) are stored in this repository. The installer script automatically checks for updates and downloads foobar2000 (x64), `foo_js_panel`, the latest Radobar release (including self-updating the installer script itself), and a temporary portable copy of `7-Zip` (used strictly in `%TEMP%` to unpack installers and archives, then automatically deleted) directly from their official sources.


---

### <a id="en-features"></a>✨ Key Features
* **Single-Component Architecture & Crisp Vector UI:** All logic and UI run purely on `foo_js_panel` without legacy 32-bit plugins, external utilities, or bitmap icon packs — all control icons are rendered procedurally via supersampled GDI+ vector primitives.
* **Seamless Background & Effects:** A unified coordinate grid synchronizes static and animated background effects (`Data\Effects\*.js`) across all 5 panels with zero seams or borders.
* **Live 18-Band Visualizer & Built-in Graphic Equalizer:** Real-time 18-band FFT spectrum analyzer, dB peak meter, and an integrated 18-band graphic equalizer with `.feq` preset manager (`Data\EQ-Presets\`), curve drawing, and a vertical status sidebar.
* **Themes, Adaptive Cover Mode & Unified Color Editor:** Built-in color scheme presets, **Adaptive theme (from cover)** that extracts a multi-swatch palette from the active track or radio cover art, an all-in-one **Colors...** modal with live preview, inline HEX editing (`#RRGGBB` / `#AARRGGBB`), auto-contrast magic wand toggles, **Magic** palette generator, dynamic ambient cover glow, and on-the-fly font switching.
* **3-Mode Shuffle & Mega Shuffle:** Switch between Off, standard playlist Shuffle, and **Mega Shuffle** (randomly plays tracks across all music playlists while automatically excluding podcasts and internet radio).
* **Per-Playlist Playback Memory:** Automatically remembers the last played track and playback timestamp for every playlist so you can resume right where you left off (pressing **Stop** resets the saved timestamp).
* **Smart Podcast Mode:** Remembers playback position per episode, displays individual progress bars and a "Played" badge in the list (hovering over a played episode reveals its full duration), auto-stops after the current episode finishes and skips directly to the next unplayed episode, and parses **ID3v2 CHAP** chapters with interactive seeking.
* **Internet Radio & Online Track Search:** Tracks session and total listening time/traffic, lets you manually rename radio stations (`F2` or Right-click -> *Rename station...*, stored in `Data\json\radio_names.json`), loads custom station covers from `Data\Radio_Covers\`, and searches information about playing or selected tracks on **Discogs**, **MusicBrainz**, **YouTube**, **Yandex Music**, and **Google**.
* **Interactive Track Info Card & Configurable Lookups:** Clicking the top *Now Playing* bar (or *Right-click -> Track info & lyrics...*) opens a two-column card with category-verified artist biography (Wikipedia with photo, cross-language `langlinks` fallback, collaboration artist splitting, and language toggle), synced/plain lyrics (embedded tags or LRCLIB) with click-to-seek on synced LRC lines, mouse text selection (`Ctrl + C`), and quick search buttons.
* **Offline Mode, In-App Update Checker & Profiler HUD (`Data\json\radobar.json`):** Toggle **Internet access** on/off, run **Check for updates...**, or toggle the interactive **Profiler HUD** (`Ctrl + ~` with `ALL` / `WIKI` / `LRCLIB` / `STAT` tabs, resizing, scrolling, `Shift + Wheel` opacity, and one-click `CPY` log export) directly from **Gear -> Settings**.
* **Playlist Protection & Management:** Lock playlists against accidental changes (lock icon), rename playlists (`F2`), and delete tracks directly from disk to the Recycle Bin via the context menu.
* **Visual Hierarchy & Missing File Alerts:** Dimmed display of secondary tags (album and year) for easier scanning of artists and track titles, plus automatic highlighting (**`×`**) of missing local files with instant updates when window focus returns.
* **Folder Auto-Sync & Portability:** Link playlists to local folders (`Data\Music\...`) with recursive subfolder scanning and automatic path repair when moving Radobar to another drive or PC.
* **Multilingual Interface:** Instant switching between **English** and **Russian** (`Data\Langs\`), with easy support for adding custom language dictionaries.
* **Backup & Restore:** Create custom-named or timestamped `.zip` backups and restore your entire configuration, databases, and playlists from a 3-column manager directly under **Gear -> Settings** or via the standalone `radobar_backup_restore.bat` script.

---

### <a id="en-quickstart"></a>🚀 Quick Start (Single-File Installation & Update)
1. Download **`radobar_install_update.bat`** from the [latest release](https://github.com/killadog/Radobar/releases/latest) (or from this repository) and place it into any empty folder.
2. Run **`radobar_install_update.bat`**.
   * **Execution Mode:** At startup, choose between full automatic mode (`Y`, default — just press **Enter**) or interactive mode (`n`) to confirm or skip each outdated component individually before downloading. You can also run `radobar_install_update.bat /auto` to skip the prompt completely.
3. The script will automatically:
   * Check for a newer version of **`radobar_install_update.bat`** itself on GitHub Releases and seamlessly self-update before proceeding.
   * Check installed versions of **foobar2000 (x64)**, **`foo_js_panel`**, and **Radobar**, skipping components that are already up to date.
   * Download and extract missing or updated components in portable mode (zero registry entries or file associations) while preserving all your settings, databases, and playlists.
   * Offer to create a directory junction (`Data\Music`) pointing to your system `Music` folder on first install (default is `Y` — Yes).
   * Display a summary with elapsed time, downloaded traffic volume, and the status of each component.
4. Launch `foobar2000.exe` (or simply press `Enter` at the end of the script).

*Tip: Running `radobar_install_update.bat` again at any time will check for updates to foobar2000, `foo_js_panel` and Radobar, updating **only** what is outdated.*

---

### <a id="en-music"></a>📂 Why the `Data\Music` folder?
The **`Data\Music`** folder (or a directory junction to your main music library) serves as a single entry point for full Radobar portability:
* **Drive-Letter Independence:** If you move the player folder to a USB drive, another partition, or another PC (where your music folder has a different drive letter or path), the scripts automatically repair paths specifically for tracks stored inside `Data\Music` (or linked via a directory junction).
* **Convenience Without Duplicating Files:** You don't need to copy gigabytes of music into the player folder — simply create a directory junction via the installer (or manually using `mklink /J`), and the player will treat your library as a local folder while the backup script (`radobar_backup_restore.bat`) automatically skips it when creating backups.

---

### <a id="en-radio"></a>📻 Why the `Data\Radio_Covers` Folder?
Most internet radio stations do not broadcast album art in the stream and provide minimal metadata (often only setting the basic `Track Title` field upon connection and overwriting it with the current song title later).

To display clean station logos both in the playlist and in the top panel:
1. When a stream starts for the first time, the script captures the initial station name from the **`Track Title`** tag (before it changes to the currently playing song) and caches it.
2. Place an image file (`.png`, `.jpg`, `.webp`, etc.) into **`Data\Radio_Covers\`** and name it **exactly as shown in `Track Title`** (for example, `Mixadance Fm.png`, replacing Windows-forbidden characters `\ / : * ? " < > |` with `_`).
3. Radobar will automatically load that image for the station.
4. When migrating to a clean installation or another PC, transfer `Data\Radio_Covers\` together with `Data\json\radio_names.json` (or use `radobar_backup_restore.bat`, which preserves both) so station names and covers load immediately before pressing Play.

---

### <a id="en-hotkeys"></a>🛠 Hotkeys & Controls
* **`Space`** — Play / Pause.
* **`Ctrl + F`** — Open instant playlist search/filter bar (`Up`/`Down` to navigate, `Enter` to play, `Esc` to close).
* **`Ctrl + ~`** — Toggle built-in real-time Profiler HUD (FPS, frame render time, categorized `ALL` / `WIKI` / `LRCLIB` / `STAT` logs, resizable window, scrollable log history, `Shift` + Wheel opacity adjustment, mouse drag-selection with `Ctrl + C`, and **`CPY`** / **`CLR`** buttons).
* **`Enter`** — Jump to the currently playing track (or play the selected track).
* **`F2` / `Delete`** — Rename / delete playlist with confirmation (in Playlist Manager), or rename radio station / remove tracks (in Playlist).
* **Visualizer & Equalizer Controls:** **Left-click** — Pause/resume animation; **Double-click** — Toggle between Visualizer and 18-band Equalizer; **Right-click** — Switch mode (*Spectrum*, *Peak Meter*, *Both*), save the current EQ curve as a `.feq` preset, or open the EQ Presets modal. Hovering or adjusting any EQ band displays a live **Hz / dB tooltip** at the cursor.
* **Visualizer Status Sidebar:** Top button pauses/resumes visualizer animation; bottom button toggles EQ bypass on/off; clicking the scrolling preset ticker opens the EQ Presets modal (also accessible via the **EQ** button in the bottom controls bar).
* **Shuffle Button (3 states)** — Cycle between **Off** -> **Playlist Shuffle** -> **Mega Shuffle** (all music playlists, skipping podcasts and radio).
* **Mouse Wheel over Seekbar** — Seek ±10 sec (`Shift` + Wheel — ±60 sec).
* **Hover over Track Counter (in Playlist Manager)** — Display total duration of the entire playlist.
* **Hover over Radio Timer / Traffic (in Top Panel)** — Display cumulative all-time listening duration and traffic (`Σ`). Reset stats via Right-click.

---

### <a id="en-custom"></a>🎨 Creating Custom Background Effects & Languages
* **Custom Effects:** Drop `.js` file into `Data\Effects\`, and it will automatically appear in the effects menu. Include metadata comments at the top of your file:
  ```javascript
  // @name.en: My Custom Effect (animated)
  // @name.ru: Мой эффект (анимация)
  // @animated: true   // Optional: omit for static cached textures

  function draw_matte_bg(gr, w, h, theme) { /* render solid panels */ }
  function draw_matte_overlay(gr, w, h, theme) { /* render playlist overlay */ }
  function reset_matte_cache() { /* dispose GDI resources */ }
  ```
  Use `get_panel_global_pos()`, `PANEL_SPLIT_GAP`, and `panelRectsMap` to align patterns seamlessly across panel borders.
* **Custom Languages:** Copy `Data\Langs\ru.json` to `<code>.json` (e.g., `jp.json`), set `"@lang": "Japanese"`, and the language will appear in the menu automatically.

---

### <a id="en-faq"></a>❓ F.A.Q.
* **The visualizer does not react to audio or shows a version error:**
  Make sure `foo_js_panel` **v1.17.0 or newer (x64)** is installed — older releases lack the `AudioWizard` interface required for real-time FFT capture. Run `radobar_install_update.bat` to update the component automatically.
* **Podcast chapters (`ID3v2 CHAP`) are not showing up:**
  Chapter parsing relies on the built-in Windows Script Host (`wscript.exe`) to read tags without downloading entire multi-hundred-megabyte files into memory. Ensure WSH is not disabled by system policies and that **Podcast mode** is enabled for the playlist (*Right-click playlist -> Podcast mode*).
* **Windows SmartScreen warns when launching `.bat` files:**
  This is standard Windows behavior for unsigned batch scripts downloaded from the internet. Click **More info → Run anyway** (the entire installer source code is plain text inside `radobar_install_update.bat`).
* **How do I update Radobar without losing my themes, EQ presets, radio names, or podcast progress?**
  Use **Gear -> Settings -> Check for updates...** inside the player (or run `radobar_install_update.bat` directly). It updates core files and scripts while preserving all user data in `Data\json\` (`radobar.json`, `ui_theme.json`, `ui_presets.json`, `radio_names.json`, `playlist_last_tracks.json`, `playlist_locks.json`, `playlist_folders.json`) and custom `.feq` presets.


* **How do I move the build to another drive or PC?**
  Copy the entire Radobar folder (or restore a `.zip` archive created with `radobar_backup_restore.bat`). Tracks located inside `Data\Music\` (or its junction) will automatically repair their paths on startup even if the drive letter changes.

---

### <a id="en-structure"></a>📁 Repository Structure

```text
├── radobar_install_update.bat   # Self-updating automated portable installer & updater
├── radobar_backup_restore.bat   # Interactive & CLI backup/restore manager (\Backup\*.zip)
├── Data\
│   ├── eq_bridge.ps1            # Background PowerShell bridge for native DSP Equalizer sync
│   ├── eq_launch.vbs            # Windowless launcher for the DSP Equalizer bridge
│   ├── read_chapters.vbs        # Fast ID3v2 CHAP podcast chapter parser
│   ├── Effects\                 # Static & animated background effects (*.js)
│   ├── EQ-Presets\              # 18-band equalizer presets (*.feq)
│   ├── img\                     # System tray & auxiliary icons
│   ├── js\
│   │   ├── common.js            # Shared constants, themes, presets, legacy migration & grid
│   │   ├── debug_hud.js         # Resizable FPS/frame-time profiler & categorized log HUD (Ctrl + ~)
│   │   ├── effects_engine.js    # Modular background rendering engine
│   │   ├── i18n.js              # Localization engine
│   │   ├── pl_modals.js         # Core modal window host & dispatcher
│   │   └── stat.js              # Telemetry counters & session statistics
│   ├── json\
│   │   ├── radobar.json         # Unified settings, version, EQ state, HUD state & offline toggle
│   │   ├── radio_names.json     # Custom & cached radio station names
│   │   ├── search.json          # Configurable search URLs & API lookup priorities
│   │   └── ui_presets.json      # Default theme presets template
│   ├── Langs\                   # Language dictionaries (en.json, ru.json) 
│   ├── Modals\
│   │   ├── backup_restore.js    # 3-column GUI backup & restore manager
│   │   ├── chapters.js          # Podcast ID3v2 CHAP chapter selector
│   │   ├── dialogs.js           # Confirmation, rename & prompt dialogs
│   │   ├── effect_settings.js   # Background effect & animation settings modal
│   │   ├── eq_presets.js        # 18-band EQ preset manager (.feq)
│   │   ├── font_settings.js     # On-the-fly UI font selector
│   │   ├── playlist_search.js   # Instant playlist search/filter bar (Ctrl + F)
│   │   ├── theme_presets.js     # Unified color editor, presets & Magic palette roulette
│   │   └── track_info.js        # Two-column Track Info, Wikipedia bio & synced LRC lyrics card
│   └── Radio_Covers\            # Custom cover images for radio stations
└── profile\
    ├── config.sqlite            # Base foobar2000 configuration
    ├── theme.fth                # Default UI panel layout
    ├── playlists-v2.0\          # Starter playlists (included on clean install)
    └── foo_js_panel\            # Panel scripts (controls, now_playing, playlist,
                                   playlist_manager, visualizer)
```

---

### <a id="en-credits"></a>🙏 Credits & License
* **Components & Assets:**
  * [foobar2000](https://foobar2000.org) — audio player by [Peter Pawlowski](https://perkele.cc).
  * [JS Panel](https://github.com/santiagorod92/foo_js_panel) (foo_js_panel) — component by [Santiago Rodriguez](https://santirod.com).

* **Online Data Sources & Attribution:**
  * [Wikipedia](https://wikipedia.org) / [MediaWiki API](https://mediawiki.org) — artist bios and thumbnails; article text is licensed under [CC BY-SA 4.0](https://creativecommons.org).
  * [LRCLIB](https://lrclib.net) — plain and synced (`LRC`) lyrics database.
  * [iTunes Search API](https://apple.com) & [Deezer API](https://deezer.com) — cover lookup when local art is missing.
* **License:** Distributed under the [MIT License](LICENSE).

## <a id="русский"></a>Русский

<div align="center">

# Radobar

**Rad**ical **o**verhaul for foo**bar** — лёгкий набор JS-скриптов и портативная x64-сборка для foobar2000

![](https://img.shields.io/badge/foobar2000-x64-blue)
![](https://img.shields.io/badge/JS%20Panel-1.17%2B-blue)
![](https://img.shields.io/badge/Windows-10%20%7C%2011-blue)

[Возможности](#ru-features) · [Быстрый старт](#ru-quickstart) · [Папка Data\Music](#ru-music) · [Обложки радио](#ru-radio) · [Управление](#ru-hotkeys) · [Свои эффекты и языки](#ru-custom) · [F.A.Q.](#ru-faq) · [Структура](#ru-structure) · [Благодарности и лицензия](#ru-credits)


</div>

---

**Radobar** — модульный интерфейс и набор скриптов для **[foobar2000](https://foobar2000.org) (x64)**, построенный вокруг одного-единственного компонента — **[JS Panel](https://github.com/santiagorod92/foo_js_panel) (`foo_js_panel`)**. Сборка отличается единым бесшовным фоном для всех 5 панелей, гибкой системой тем и анимированных обоев, умным режимом подкастов и развёртыванием с помощью одного файла.

> **Примечание:** В репозитории не хранятся бинарные файлы (`foobar2000.exe` и `.dll`). Установочный скрипт сам проверяет актуальные версии и скачивает foobar2000 (x64), компонент `foo_js_panel`, последний релиз Radobar (включая самообновление самого установщика перед стартом), а также временную портативную копию `7-Zip` (используется исключительно во временной папке `%TEMP%` для распаковки установщиков и архивов, после чего автоматически удаляется) напрямую из официальных источников.

---

### <a id="ru-features"></a>✨ Основные возможности
* **Архитектура на одном компоненте и векторный UI:** Вся логика и интерфейс работают на `foo_js_panel` без устаревших 32-битных плагинов, внешних утилит и растровых иконок — все кнопки отрисовываются процедурно через векторные примитивы GDI+ со сглаживанием.
* **Бесшовный фон и эффекты:** Единая координатная сетка синхронизирует статичные и анимированные фоновые эффекты (`Data\Effects\*.js`) между всеми 5 панелями без стыков и рамок.
* **Живой 18-полосный визуализатор и встроенный эквалайзер:** Частотный FFT-анализатор спектра, пик-метр в дБ и встроенный 18-полосный графический эквалайзер с менеджером `.feq`-пресетов (`Data\EQ-Presets\`) и боковой статус-панелью.
* **Темы, адаптивная палитра и редактор цветов:** Встроенные пресеты цветовых схем, **Адаптивная тема (по обложке)**, автоматически подбирающая палитру интерфейса под обложку трека или радиостанции, единое окно **Цвета...** с живым предпросмотром, инлайн-редактированием HEX (`#RRGGBB` / `#AARRGGBB`), автоподбором зависимых цветов (кнопка волшебной палочки), генератором **Magic**, динамическим свечением вокруг обложки и сменой шрифтов на лету.
* **Трёхрежимный Shuffle:** Переключение между режимами «Выкл», обычным случайным порядком в текущем плейлисте и **Мегашаффлом** (случайный выбор треков по всем музыкальным плейлистам с автоматическим исключением подкастов и радио).
* **Память позиции в каждом плейлисте:** Для каждого плейлиста автоматически запоминается последний проигранный трек и позиция воспроизведения в нём (кнопка **Stop** сбрасывает сохранённую позицию текущего трека).
* **Умный режим подкастов:** Запоминание позиции воспроизведения каждого выпуска, индивидуальные прогресс-бары и отметка «Прослушано» в списке (при наведении на прослушанный выпуск показывается его полная длительность), автостоп после окончания выпуска с автоматическим переходом к следующему непрослушанному выпуску, а также чтение глав **ID3v2 CHAP** с навигацией.
* **Интернет-радио и поиск треков в сети:** Подсчёт трафика и времени прослушивания, ручное переименование радиостанций (`F2` или ПКМ -> *Переименовать станцию...* с сохранением в `Data\json\radio_names.json`), подхват логотипов из `Data\Radio_Covers\` и быстрый поиск информации об играющих или выбранных треках на **Discogs**, **MusicBrainz**, **YouTube**, **Яндекс Музыка** и **Google**.
* **Карточка трека и настраиваемый онлайн-поиск:** Клик по верхней панели *Now Playing* (или *ПКМ -> Информация и текст трека...*) открывает двухколоночную карточку с проверкой категорий музыкальных статей в Wikipedia (фото, межуязыковой фоллбэк `langlinks`, разбор совместных треков через `/` и переключатель языка), обычным или синхронизированным текстом песни (вшитые теги или LRCLIB) с перемоткой по клику на LRC-строчки, выделением текста (`Ctrl + C`) и кнопками быстрого поиска.
* **Оффлайн-режим, проверка обновлений и Профайлер HUD (`Data\json\radobar.json`):** В подменю **Шестерёнка -> Настройки** можно в один клик включать/отключать **Доступ в интернет**, проверять наличие обновлений всех компонентов и переключать **Профайлер HUD** (`Ctrl + ~` со вкладками `ALL` / `WIKI` / `LRCLIB` / `STAT`, изменением размера, прокруткой, прозрачностью по `Shift + Wheel` и кнопкой копирования лога `CPY`).
* **Защита и управление плейлистами:** Блокировка плейлистов от случайных изменений (иконка замка), переименование плейлистов (`F2`), удаление треков с диска в Корзину из контекстного меню.
* **Визуальная иерархия и индикация пропавших файлов:** Приглушённое отображение второстепенных тегов (альбом и год) для быстрой читаемости исполнителя и названия трека, а также автоматическая пометка недоступных локальных файлов (**`×`**) с мгновенным обновлением при возврате фокуса в окно плеера.
* **Автосинхронизация с папками и портативность:** Привязка плейлистов к папкам (`Data\Music\...`) с рекурсивным сканированием подпапок и автоматическим восстановлением путей при переносе Radobar на другой диск или ПК.
* **Мультиязычный интерфейс:** Мгновенное переключение между **русским** и **английским** языками (`Data\Langs\`) с возможностью легко добавить свой словарь.
* **Резервное копирование и восстановление:** Создание именованных или датированных `.zip`-копий сборки и откат к любой точке из удобного списка прямо в меню **Шестерёнка -> Настройки** или автономно через `radobar_backup_restore.bat`.

---

### <a id="ru-quickstart"></a>🚀 Быстрый старт (установка и обновление одним файлом)
1. Скачайте **`radobar_install_update.bat`** из [последнего релиза](https://github.com/killadog/Radobar/releases/latest) (или из этого репозитория) и поместите его в любую пустую папку.
2. Запустите **`radobar_install_update.bat`**. 
   * **Выбор режима работы:** При запуске выберите полный автомат (`Y`, по умолчанию — просто нажмите **Enter**) или интерактивный режим (`n`), чтобы вручную подтверждать или пропускать скачивание каждого устаревшего компонента. Для запуска без вопроса используйте ключ `radobar_install_update.bat /auto`.
3. Скрипт автоматически:
   * Проверит наличие новой версии самого **`radobar_install_update.bat`** в последнем релизе на GitHub и при необходимости обновит себя перед запуском.
   * Проверит установленные версии **foobar2000 (x64)**, **foo_js_panel** и **Radobar**, пропуская компоненты, которые уже обновлены до последней версии.
   * Скачает и распакует недостающие или обновлённые компоненты в портативном режиме (без записей в реестр и изменения ассоциаций файлов), сохранив все ваши настройки, базы и плейлисты.
   * При первой установке предложит создать символьную ссылку (`Data\Music`) на вашу системную папку «Музыка» (по умолчанию `Y` — да).
   * Выведет итоговую сводку с временем выполнения, объёмом скачанного трафика и статусом каждого компонента.
4. Запустите `foobar2000.exe` (или просто нажмите `Enter` в конце работы скрипта).

> *Совет: Повторный запуск `radobar_install_update.bat` проверит обновления foobar2000, `foo_js_panel` и Radobar, обновив **только то**, что устарело.*

---

### <a id="ru-music"></a>📂 Зачем нужна папка `Data\Music`?
Папка **`Data\Music`** (или символьная ссылка на вашу основную медиатеку) служит единой точкой входа для полной портативности Radobar:
* **Независимость от буквы диска:** Если вы перенесёте папку с плеером на флешку, другой диск или другой компьютер (где у вашей папки с музыкой поменялась буква диска или путь), скрипты автоматически восстановят пути именно для треков, находящихся внутри папки `Data\Music` (или подключённой через junction папки с музыкой).
* **Удобство без дублирования файлов:** Вам не нужно копировать гигабайты музыки внутрь папки с плеером — достаточно создать символьную ссылку (`junction`) через установщик (или вручную командой `mklink /J`), и плеер будет работать с вашей библиотекой как со своей локальной папкой, а скрипт бэкапа (`radobar_backup_restore.bat`) автоматически пропустит её при создании резервных копий.

---

### <a id="ru-radio"></a>📻 Зачем нужна папка `Data\Radio_Covers`?
Большинство интернет-радиостанций не передают обложки в потоке и отдают весьма скудные метаданные (часто только базовое поле `Track Title` при подключении, а при смене композиций затирают его текущим треком).

Чтобы у радиостанций отображались аккуратные логотипы как в списке, так и в верхней панели:
1. При первом запуске потока скрипт фиксирует исходное название станции из тега **`Track Title`** (до того, как оно сменится названием текущей песни) и кэширует его.
2. Положите файл изображения (`.png`, `.jpg`, `.webp` и др.) в папку **`Data\Radio_Covers\`** и назовите его **точно так же, как указано в `Track Title`** (например, `Mixadance Fm.png`, заменив запрещённые в Windows символы `\ / : * ? " < > |` на `_`).
3. Radobar автоматически подхватит эту картинку для станции.
4. При переносе на чистую установку или другой ПК переносите `Data\Radio_Covers\` вместе с `Data\json\radio_names.json` (или используйте `radobar_backup_restore.bat`, который сохраняет оба) — тогда названия и логотипы станций отобразятся сразу, ещё до нажатия Play.

---

### <a id="ru-hotkeys"></a>🛠 Горячие клавиши и управление
* **`Space`** — воспроизведение / пауза.
* **`Ctrl + F`** — быстрый поиск и фильтрация треков в активном плейлисте (`Вверх`/`Вниз` — навигация, `Enter` — запуск, `Esc` — закрыть).
* **`Ctrl + ~`** — включить/выключить встроенный HUD-профайлер производительности (FPS, время отрисовки кадра, вкладки логов `ALL` / `WIKI` / `LRCLIB` / `STAT`, свободное изменение размера окна, прокрутка истории, прозрачность фона по `Shift` + колесо мыши, выделение строк мышью с копированием по `Ctrl + C`, а также кнопки **`CPY`** и **`CLR`**).
* **`Enter`** — перейти к играющему треку (или запустить выделенный).
* **`F2` / `Delete`** — переименование / удаление плейлиста с подтверждением (в менеджере), либо переименование радиостанции / удаление треков (в списке).
* **Визуализатор и эквалайзер:** **ЛКМ** — пауза/возобновление анимации; **Двойной клик** — переключение между визуализатором и 18-полосным эквалайзером; **ПКМ** — выбор режима (*Спектр*, *Пик-метр*, *Оба*), сохранение текущей настройки в `.feq`-пресет или открытие списка пресетов EQ. При наведении и настройке полос у курсора отображается **подсказка с частотой и уровнем (Гц / дБ)**.
* **Боковая панель визуализатора:** Верхняя кнопка ставит визуализатор на паузу; нижняя включает/отключает эквалайзер; клик по бегущей строке активного пресета открывает окно выбора пресетов (также открывается кнопкой **EQ** на пульте управления).
* **Кнопка Shuffle (3 режима)** — переключение **Выкл** -> **Shuffle по плейлисту** -> **Мегашаффл** (по всем музыкальным плейлистам без радио и подкастов).
* **Колесо прокрутки мыши над полосой прогресса** — перемотка на ±10 сек (`Shift` + колесо — ±60 сек).
* **Наведение на счётчик треков (в менеджере плейлистов)** — показать общую длительность всего плейлиста.
* **Наведение на таймер / трафик радио (в верхней панели)** — показать суммарное время и трафик за всё время (`Σ`); сброс статистики — через ПКМ.

---

### <a id="ru-custom"></a>🎨 Создание своих фоновых эффектов и языков
* **Свои эффекты:** Положите `.js`-файл в папку `Data\Effects\`, и он автоматически появится в меню выбора эффектов. Укажите метаданные в первых строках файла:
  ```javascript
  // @name.ru: Мой эффект (анимация)
  // @name.en: My Custom Effect (animated)
  // @animated: true   // Необязательно: уберите для статичных кэшируемых текстур

  function draw_matte_bg(gr, w, h, theme) { /* отрисовка сплошных панелей */ }
  function draw_matte_overlay(gr, w, h, theme) { /* наложение поверх списка треков */ }
  function reset_matte_cache() { /* освобождение GDI-ресурсов */ }
  ```
  Для бесшовной стыковки рисунка между панелями используйте `get_panel_global_pos()`, `PANEL_SPLIT_GAP` и `panelRectsMap`.
* **Свои языки:** Скопируйте `Data\Langs\ru.json` в `<code>.json` (например, `jp.json`), задайте `"@lang": "Японский"`, и язык сразу появится в меню.

---

### <a id="ru-faq"></a>❓ F.A.Q.
* **Визуализатор не реагирует на звук или пишет ошибку версии:**
  Убедитесь, что установлен компонент `foo_js_panel` версии **1.17.0 или выше (x64)** — в более старых версиях отсутствует интерфейс `AudioWizard` для захвата аудиопотока. Запустите `radobar_install_update.bat`, чтобы автоматически обновить компонент.
* **Не отображаются главы (`ID3v2 CHAP`) в MP3-подкастах:**
  Для быстрого чтения глав без выкачивания файла целиком в память используется встроенный в Windows сервер сценариев (`wscript.exe`). Убедитесь, что Windows Script Host не отключён политиками безопасности, а для плейлиста включён режим **«Подкаст»** (*ПКМ по плейлисту -> Подкаст*).
* **Windows SmartScreen предупреждает при запуске `.bat`-файла:**
  Это стандартная реакция Windows на скачанные из интернета пакетные файлы без цифровой подписи. Нажмите **Подробнее → Выполнить в любом случае** (весь код открыт внутри `radobar_install_update.bat` и читается любым текстовым редактором).
* **Как обновить сборку, не потеряв свои темы, пресеты EQ, названия радиостанций и прогресс подкастов?**
   Нажмите **Шестерёнка -> Настройки -> Проверить обновления...** прямо в плеере (или запустите `radobar_install_update.bat`) — скрипт обновит ядро и скрипты до актуального релиза, но сохранит все пользовательские файлы в `Data\json\` (`radobar.json`, `ui_theme.json`, `ui_presets.json`, `radio_names.json`, `playlist_last_tracks.json`, `playlist_locks.json`, `playlist_folders.json`) и ваши `.feq`-пресеты.
* **Как перенести сборку на другой диск или ПК?**
  Скопируйте папку **Radobar** целиком (или распакуйте `.zip`-архив, созданный через `radobar_backup_restore.bat`). Если музыка хранится в `Data\Music\` (или подключена через junction), пути к трекам восстановятся автоматически при запуске, даже если изменилась буква диска.

---

### <a id="ru-structure"></a>📁 Структура репозитория

```text
├── radobar_install_update.bat   # Самообновляющийся портативный установщик и апдейтер
├── radobar_backup_restore.bat   # Создание и восстановление .zip-копий сборки в \Backup
├── Data\
│   ├── eq_bridge.ps1            # Фоновый PowerShell-мост синхронизации со штатным DSP Equalizer
│   ├── eq_launch.vbs            # Скрытый запуск моста эквалайзера
│   ├── read_chapters.vbs        # Быстрый парсер глав подкастов ID3v2 CHAP
│   ├── Effects\                 # Статичные и анимированные фоновые эффекты (*.js)
│   ├── EQ-Presets\              # Пресеты 18-полосного эквалайзера (*.feq)
│   ├── img\                     # Иконка системного трея и вспомогательные ресурсы
│   ├── js\
│   │   ├── common.js            # Общие константы, темы, пресеты, миграция и координатная сетка
│   │   ├── debug_hud.js         # Масштабируемый HUD-профайлер FPS и логов по категориям (Ctrl + ~)
│   │   ├── effects_engine.js    # Модульный движок фоновых эффектов
│   │   ├── i18n.js              # Движок локализации
│   │   ├── pl_modals.js         # Базовый хост и диспетчер модальных окон
│   │   └── stat.js              # Счётчики телеметрии и статистики сессии
│   ├── json\
│   │   ├── radobar.json         # Единый файл настроек, версии, состояния EQ, HUD и сетевого режима
│   │   ├── radio_names.json     # Пользовательские и кэшированные названия радиостанций
│   │   ├── search.json          # Конфигурация поисковых ссылок и приоритетов API
│   │   └── ui_presets.json      # Базовый шаблон пресетов оформления
│   ├── Langs\                   # Языковые словари (en.json, ru.json)
│   ├── Modals\
│   │   ├── backup_restore.js    # GUI-менеджер резервных копий
│   │   ├── chapters.js          # Навигатор по главам подкастов ID3v2 CHAP
│   │   ├── dialogs.js           # Диалоги подтверждения, переименования и ввода
│   │   ├── effect_settings.js   # Настройки фоновых эффектов и анимации
│   │   ├── eq_presets.js        # Менеджер пресетов 18-полосного эквалайзера (.feq)
│   │   ├── font_settings.js     # Выбор шрифтов интерфейса на лету
│   │   ├── playlist_search.js   # Панель мгновенного поиска по плейлисту (Ctrl + F)
│   │   ├── theme_presets.js     # Редактор цветов, пресеты и Magic-рулетка палитр
│   │   └── track_info.js        # Карточка трека: биография из Wikipedia и синхронные тексты LRC
│   └── Radio_Covers\            # Пользовательские обложки для радиостанций
└── profile\
    ├── config.sqlite            # Базовая конфигурация foobar2000
    ├── theme.fth                # Разметка панелей Default UI
    ├── playlists-v2.0\          # Стартовые плейлисты (копируются при чистой установке)
    └── foo_js_panel\            # Скрипты 5 панелей (controls, now_playing, playlist,
                                   playlist_manager, visualizer)
```
---

### <a id="ru-credits"></a>🙏 Благодарности и лицензия

* **Компоненты и ресурсы:**
  * **[foobar2000](https://foobar2000.org)** — аудиоплеер от [Peter Pawlowski](https://perkele.cc).
  * **[JS Panel](https://github.com/santiagorod92/foo_js_panel) (`foo_js_panel`)** — компонент от [Santiago Rodriguez](https://santirod.com).
  
* **Онлайн-источники данных и лицензии:**
  * [Wikipedia](https://wikipedia.org) / [MediaWiki API](https://mediawiki.org) — биографии и фото артистов; тексты статей доступны по лицензии [CC BY-SA 4.0](https://creativecommons.org).
  * [LRCLIB](https://lrclib.net) — открытая база обычных и синхронизированных (`LRC`) текстов песен.
  * [iTunes Search API](https://apple.com) и [Deezer API](https://deezer.com) — поиск обложек при отсутствии локального изображения.
* **Лицензия:** Распространяется под [лицензией MIT](LICENSE).
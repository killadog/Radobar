[English](#english) | [Русский](#русский)

<div align="center">
   
# Radobar

**Rad**ical **o**verhaul for foo**bar** — a lightweight JS UI script suite and portable x64 setup for foobar2000

![](https://img.shields.io/badge/foobar2000-x64-blue)
![](https://img.shields.io/badge/JS%20Panel-1.13%2B-blue)
![](https://img.shields.io/badge/Windows-10%20%7C%2011-blue)

[Key Features](#en-features) · [Quick Start](#en-quickstart) · [Data\Music](#en-music) · [Radio Covers](#en-radio) · [Hotkeys & Controls](#en-hotkeys) · [Visualizer](#en-visualizer) · [Custom Effects & Languages](#en-custom) · [Repository Structure](#en-structure) · [Credits & License](#en-credits)

<img src="img/Radobar_Preview.webp" alt="Radobar preview" width="800" />

</div>

---


## <a id="english"></a>English

**Radobar** is a modular UI and script suite for **[foobar2000](https://foobar2000.org) (x64)** built around a single component — **[JS Panel](https://github.com/santiagorod92/foo_js_panel) (foo_js_panel)**. Designed with a seamless unified background across all 5 panels, customizable color schemes and live animated wallpapers, a smart podcast mode, and single-file deployment.

> **Note:** No binary files (`foobar2000.exe` or `.dll`) are stored in this repository. The installer script automatically checks for updates and downloads foobar2000 (x64), `foo_js_panel`, the latest Radobar release, and a temporary portable copy of `7-Zip` (used strictly in `%TEMP%` to unpack installers and archives, then automatically deleted) directly from their official sources.

---

### <a id="en-features"></a>✨ Key Features
* **Single-Component Architecture:** All logic and UI run purely on `foo_js_panel` without legacy 32-bit plugins or external utilities.
* **Seamless Background & Effects:** A unified coordinate grid synchronizes static and animated background effects (`Data\Effects\*.js`) across all 5 panels with zero seams or borders.
* **Themes, Fonts & Cover Glow:** Built-in color scheme presets, a custom color picker, dynamic ambient glow around the album art matching its colors, and on-the-fly font switching.
* **Per-Playlist Playback Memory:** Automatically remembers the last played track and playback timestamp for every playlist so you can resume right where you left off.
* **Smart Podcast Mode:** Remembers playback position per episode, displays individual progress bars and a "Played" badge in the list, auto-stops after the current episode finishes, and parses **ID3v2 CHAP** chapters with interactive seeking.
* **Internet Radio Support:** Tracks session and total listening time/traffic, caches station names (`Data\radio_names.json`), and loads custom station covers from `Data\Radio_Covers\`.
* **Playlist Protection & Management:** Lock playlists against accidental changes (lock icon) and delete tracks directly from disk to the Recycle Bin via the context menu.
* **Folder Auto-Sync & Portability:** Link playlists to local folders (`Data\Music\...`) with recursive subfolder scanning and automatic path repair when moving Radobar to another drive or PC.
* **Multilingual Interface:** Instant switching between **English** and **Russian** (`Data\Langs\`), with easy support for adding custom language dictionaries.
* **One-Click Backup:** Back up your entire configuration, databases, and playlists in one click (`radobar_backup.bat`).

---

### <a id="en-quickstart"></a>🚀 Quick Start (Single-File Installation & Update)
1. Download **`radobar_install_update.bat`** from the latest release (or from this repository) and place it into any empty folder.
2. Run **`radobar_install_update.bat`**.
   > *Note on Windows SmartScreen / Antivirus:* Because `.bat` files downloaded from the internet are unsigned, Windows SmartScreen may display a warning (*"Windows protected your PC"*). Click **More info → Run anyway**.

   * **Execution Mode:** At startup, choose between full automatic mode (`Y`, default — just press **Enter**) or interactive mode (`n`) to confirm or skip each outdated component individually before downloading. You can also run `radobar_install_update.bat /auto` to skip the prompt completely.
   
3. The script will automatically:
   * Check installed versions of **foobar2000 (x64)**, **`foo_js_panel`**, and **Radobar**, skipping components that are already up to date.
   * Download and extract missing or updated components in portable mode (zero registry entries or file associations) while preserving all your settings, databases, and playlists.
   * Offer to create a directory junction (`Data\Music`) pointing to your system `Music` folder on first install (default is `Y` — Yes).
   * Display a summary with elapsed time, downloaded traffic volume, and the status of each component.
4. Launch `foobar2000.exe` (or simply press `Enter` at the end of the script).

*Tip: Running `radobar_install_update.bat` again at any time will check for updates to foobar2000, `foo_js_panel` and Radobar, updating **only** what is outdated.*

---

### <a id="en-music"></a>📂 Why the `Data\Music` folder?
The **`Data\Music`** folder (or a directory junction to your main music library) serves as a single entry point for full Radobar portability:
* **Drive-Letter Independence:** If you move the player folder to a USB drive, another partition, or another PC (where your music folder has a different drive letter or path), the scripts automatically repair paths for all tracks in playlists linked to `Data\Music`.
* **Convenience Without Duplicating Files:** You don't need to copy gigabytes of music into the player folder — simply create a directory junction via the installer (or manually using `mklink /J`), and the player will treat your library as a local folder while the backup script (`radobar_backup.bat`) automatically skips it when creating backups.

---

### <a id="en-radio"></a>📻 Why the `Data\Radio_Covers` Folder?
Most internet radio stations do not broadcast album art in the stream and provide minimal metadata (often only setting the basic `Track Title` field upon connection and overwriting it with the current song title later).

To display clean station logos both in the playlist and in the top panel:
1. When a stream starts for the first time, the script captures the initial station name from the **`Track Title`** tag (before it changes to the currently playing song) and caches it.
2. Place an image file (`.png`, `.jpg`, `.webp`, etc.) into **`Data\Radio_Covers\`** and name it **exactly as shown in `Track Title`** (for example, `Mixadance Fm.png`, replacing Windows-forbidden characters `\ / : * ? " < > |` with `_`).
3. Radobar will automatically load that image for the station.

---

### <a id="en-hotkeys"></a>🛠 Hotkeys & Controls
* **`Space`** — Play / Pause.
* **`Enter`** — Jump to the currently playing track (or play the selected track).
* **`F2` / `Delete`** — Rename / remove playlist (in Playlist Manager) or remove tracks (in Playlist).
* **Mouse Wheel over Seekbar** — Seek ±10 sec (`Shift` + Wheel — ±60 sec).
* **Left-click on Visualizer** — Pause/resume animation; **Right-click** — Switch mode (*Spectrum*, *Peak Meter*, *Both*).
* **Hover over Track Counter (in Playlist Manager)** — Display total duration of the entire playlist.
* **Hover over Radio Timer / Traffic (in Top Panel)** — Display cumulative all-time listening duration and traffic (`Σ`). Reset stats via Right-click.

---

### <a id="en-visualizer"></a>📊 About the Visualizer & Replacing It with a Third-Party Component
Currently, the `foo_js_panel` scripting API does not provide direct out-of-the-box access to the live audio stream (real-time PCM/FFT data). Therefore, **Radobar's** built-in visualizer is written in pure JS and renders using the track's pre-calculated peak and RMS envelope (`utils.GetWaveformAsync`), while using rhythmic simulation for internet radio streams. This ensures minimal CPU usage, native x64 support without extra plugins, and a unified seamless background.

If you prefer a classic real-time FFT spectrum analyzer or oscilloscope, you can easily replace the bottom-left panel with any built-in or third-party foobar2000 component (such as the native *Spectrum* element or [`foo_vis_spectrum_analyzer`](https://github.com/stuerp/foo_vis_spectrum_analyzer)):
1. Open **View → Layout → Enable layout editing mode** in the player's top menu.
2. Right-click the visualizer panel and select **Replace UI Element...**
3. Pick your desired visualization element from the list, then turn off layout editing mode (**View → Layout → Enable layout editing mode**).

> *Note:* Replacing the panel with a third-party UI element will disable Radobar's unified seamless background and color scheme in that area (it will use the selected component's own background instead).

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

### <a id="en-structure"></a>📁 Repository Structure
```text
├── radobar_install_update.bat   # Automated portable installer & updater
├── radobar_backup.bat           # Creates timestamped backups in \Backup
├── Data\
│   ├── common.js                # Shared constants, themes, presets & coordinate grid
│   ├── effects_engine.js        # Modular background rendering engine
│   ├── i18n.js                  # Localization engine
│   ├── read_chapters.vbs        # Fast ID3v2 CHAP podcast chapter parser
│   ├── ui_presets.json          # Default theme presets template
│   ├── Effects\                 # Static & animated background effects (*.js)
│   ├── Langs\                   # Language dictionaries (en.json, ru.json)
│   ├── Radio_Covers\            # Custom cover images for radio stations
│   └── img\                     # UI control icons
└── profile\
    ├── config.sqlite            # Base foobar2000 configuration
    ├── theme.fth                # Default UI panel layout
    └── foo_js_panel\            # Panel scripts (controls, now_playing, playlist,
                                   playlist_manager, visualizer)
```

---

### <a id="en-credits"></a>🙏 Credits & License
* **Components & Assets:**
  * [foobar2000](https://foobar2000.org) — audio player by [Peter Pawlowski](https://perkele.cc).
  * [JS Panel](https://github.com/santiagorod92/foo_js_panel) (foo_js_panel) — component by [Santiago Rodriguez](https://santirod.com).
  * [Eole](https://github.com/Ottodix/Eole-foobar-theme) — UI control icons (Data\img\Eole) are borrowed from the Eole theme by [Ottodix](https://github.com/Ottodix).

* **License:** Distributed under the **MIT License**. See `LICENSE` for details.

## <a id="русский"></a>Русский

<div align="center">

# Radobar

**Rad**ical **o**verhaul for foo**bar** — лёгкий набор JS-скриптов и портативная x64-сборка для foobar2000

![](https://img.shields.io/badge/foobar2000-x64-blue)
![](https://img.shields.io/badge/JS%20Panel-1.13%2B-blue)
![](https://img.shields.io/badge/Windows-10%20%7C%2011-blue)

[Возможности](#ru-features) · [Быстрый старт](#ru-quickstart) · [Папка Data\Music](#ru-music) · [Обложки радио](#ru-radio) · [Управление](#ru-hotkeys) · [Визуализатор](#ru-visualizer) · [Свои эффекты и языки](#ru-custom) · [Структура](#ru-structure) · [Благодарности и лицензия](#ru-credits)


</div>

---

**Radobar** — модульный интерфейс и набор скриптов для **[foobar2000](https://foobar2000.org) (x64)**, построенный вокруг одного-единственного компонента — **[JS Panel](https://github.com/santiagorod92/foo_js_panel) (`foo_js_panel`)**. Сборка отличается единым бесшовным фоном для всех 5 панелей, гибкой системой тем и анимированных обоев, умным режимом подкастов и развёртыванием с помощью одного файла.

> **Примечание:** В репозитории не хранятся бинарные файлы (`foobar2000.exe` и `.dll`). Установочный скрипт сам проверяет актуальные версии и скачивает foobar2000 (x64), компонент `foo_js_panel`, последний релиз Radobar, а также временную портативную копию `7-Zip` (используется исключительно во временной папке `%TEMP%` для распаковки установщиков и архивов, после чего автоматически удаляется) напрямую из официальных источников.

---

### <a id="ru-features"></a>✨ Основные возможности
* **Архитектура на одном компоненте:** Вся логика и интерфейс работают на `foo_js_panel` без устаревших 32-битных плагинов и внешних утилит.
* **Бесшовный фон и эффекты:** Единая координатная сетка синхронизирует статичные и анимированные фоновые эффекты (`Data\Effects\*.js`) между всеми 5 панелями без стыков и рамок.
* **Темы, шрифты и подсветка обложек:** Встроенные пресеты цветовых схем, палитра настроек, динамическое свечение вокруг обложки в тон арта и смена шрифтов на лету.
* **Память позиции в каждом плейлисте:** Для каждого плейлиста автоматически запоминается последний проигранный трек и позиция воспроизведения в нём, чтобы при возврате к плейлисту можно было продолжить с того же места.
* **Умный режим подкастов:** Запоминание позиции воспроизведения каждого выпуска, индивидуальные прогресс-бары и отметка «Прослушано» в списке, автостоп после окончания выпуска, а также чтение глав **ID3v2 CHAP** с навигацией.
* **Поддержка интернет-радио:** Подсчёт трафика и времени прослушивания за сеанс и за всё время, кэширование названий станций (`Data\radio_names.json`) и подхват пользовательских обложек из `Data\Radio_Covers\`.
* **Защита и управление плейлистами:** Блокировка плейлистов от случайных изменений (иконка замка), удаление треков с диска в Корзину из контекстного меню.
* **Автосинхронизация с папками и портативность:** Привязка плейлистов к папкам (`Data\Music\...`) с рекурсивным сканированием подпапок и автоматическим восстановлением путей при переносе Radobar на другой диск или ПК.
* **Мультиязычный интерфейс:** Мгновенное переключение между **русским** и **английским** языками (`Data\Langs\`) с возможностью легко добавить свой словарь.
* **Резервное копирование сборки:** в один клик (`radobar_backup.bat`).

---

### <a id="ru-quickstart"></a>🚀 Быстрый старт (установка и обновление одним файлом)
1. Скачайте **`radobar_install_update.bat`** из последнего релиза (или из этого репозитория) и поместите его в любую пустую папку.
2. Запустите **`radobar_install_update.bat`**.
   > *Примечание про Windows SmartScreen / антивирусы:* Поскольку скачанные из интернета `.bat`-файлы не имеют цифровой подписи, фильтр Windows SmartScreen может показать предупреждение (*«Система Windows защитила ваш компьютер»*). Нажмите **Подробнее → Выполнить в любом случае**.
   
   * **Выбор режима работы:** При запуске выберите полный автомат (`Y`, по умолчанию — просто нажмите **Enter**) или интерактивный режим (`n`), чтобы вручную подтверждать или пропускать скачивание каждого устаревшего компонента. Для запуска без вопроса используйте ключ `radobar_install_update.bat /auto`.

3. Скрипт автоматически:
   * Проверит установленные версии **foobar2000 (x64)**, **foo_js_panel** и **Radobar**, пропуская компоненты, которые уже обновлены до последней версии.
   * Скачает и распакует недостающие или обновлённые компоненты в портативном режиме (без записей в реестр и изменения ассоциаций файлов), сохранив все ваши настройки, базы и плейлисты.
   * При первой установке предложит создать символьную ссылку (`Data\Music`) на вашу системную папку «Музыка» (по умолчанию `Y` — да).
   * Выведет итоговую сводку с временем выполнения, объёмом скачанного трафика и статусом каждого компонента.
4. Запустите `foobar2000.exe` (или просто нажмите `Enter` в конце работы скрипта).

> *Совет: Повторный запуск `radobar_install_update.bat` проверит обновления foobar2000, `foo_js_panel` и Radobar, обновив **только то**, что устарело.*

---

### <a id="ru-music"></a>📂 Зачем нужна папка `Data\Music`?
Папка **`Data\Music`** (или символьная ссылка на вашу основную медиатеку) служит единой точкой входа для полной портативности Radobar:
* **Независимость от буквы диска:** Если вы перенесёте папку с плеером на флешку, другой диск или другой компьютер (где у вашей папки с музыкой поменялась буква диска или путь), скрипты автоматически восстановят пути ко всем трекам в плейлистах, привязанным к `Data\Music`.
* **Удобство без дублирования файлов:** Вам не нужно копировать гигабайты музыки внутрь папки с плеером — достаточно создать символьную ссылку (`junction`) через установщик (или вручную командой `mklink /J`), и плеер будет работать с вашей библиотекой как со своей локальной папкой, а скрипт бэкапа (`radobar_backup.bat`) автоматически пропустит её при создании резервных копий.

---

### <a id="ru-radio"></a>📻 Зачем нужна папка `Data\Radio_Covers`?
Большинство интернет-радиостанций не передают обложки в потоке и отдают весьма скудные метаданные (часто только базовое поле `Track Title` при подключении, а при смене композиций затирают его текущим треком).

Чтобы у радиостанций отображались аккуратные логотипы как в списке, так и в верхней панели:
1. При первом запуске потока скрипт фиксирует исходное название станции из тега **`Track Title`** (до того, как оно сменится названием текущей песни) и кэширует его.
2. Положите файл изображения (`.png`, `.jpg`, `.webp` и др.) в папку **`Data\Radio_Covers\`** и назовите его **точно так же, как указано в `Track Title`** (например, `Mixadance Fm.png`, заменив запрещённые в Windows символы `\ / : * ? " < > |` на `_`).
3. Radobar автоматически подхватит эту картинку для станции.

---

### <a id="ru-hotkeys"></a>🛠 Горячие клавиши и управление
* **`Space`** — воспроизведение / пауза.
* **`Enter`** — перейти к играющему треку (или запустить выделенный).
* **`F2` / `Delete`** — переименование / удаление плейлиста (в менеджере) или удаление треков (в списке).
* **Колесо прокрутки мыши над полосой прогресса** — перемотка на ±10 сек (`Shift` + колесо — ±60 сек).
* **Клик по визуализатору** — пауза/возобновление анимации; **ПКМ** — выбор режима (*Спектр*, *Пик-метр*, *Оба*).
* **Наведение на счётчик треков (в менеджере плейлистов)** — показать общую длительность всего плейлиста.
* **Наведение на таймер / трафик радио (в верхней панели)** — показать суммарное время и трафик за всё время (`Σ`); сброс статистики — через ПКМ.

---

### <a id="ru-visualizer"></a>📊 О визуализаторе и замене его на сторонний компонент
На данный момент скриптовый API компонента `foo_js_panel` не предоставляет прямого доступа к живому звуковому потоку (PCM/FFT-данным в реальном времени) из коробки. Поэтому встроенный визуализатор **Radobar** построен на чистом JS и работает по предрасчитанной огибающей пиков и RMS трека (`utils.GetWaveformAsync`), а для потокового радио использует ритмическую симуляцию. Это обеспечивает минимальную нагрузку на процессор, работу на x64 без лишних плагинов и поддержку единого фонового эффекта.

Если вам нужен классический частотный FFT-анализатор или осциллограф в реальном времени, вы легко можете заменить нижнюю левую панель на любой штатный или сторонний компонент foobar2000 (например, встроенный *Spectrum* или компоненту [`foo_vis_spectrum_analyzer`](https://github.com/stuerp/foo_vis_spectrum_analyzer)):
1. Откройте в верхнем меню плеера **View → Layout → Enable layout editing mode**.
2. Кликните правой кнопкой мыши по панели визуализатора и выберите **Replace UI Element...**
3. Выберите нужный элемент визуализации из списка и снова отключите режим редактирования макета (**View → Layout → Enable layout editing mode**).

> *Обратите внимание:* при замене панели на сторонний UI-элемент в этой области перестанет отображаться единый бесшовный фон и цветовая схема Radobar (они заменятся фоном выбранного компонента).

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

### <a id="ru-structure"></a>📁 Структура репозитория
```text
├── radobar_install_update.bat   # Автоматический портативный установщик и апдейтер
├── radobar_backup.bat           # Создание резервных копий с датой и временем в \Backup
├── Data\
│   ├── common.js                # Общие константы, темы, пресеты и координатная сетка
│   ├── effects_engine.js        # Модульный движок фоновых эффектов
│   ├── i18n.js                  # Движок локализации
│   ├── read_chapters.vbs        # Быстрый парсер глав подкастов ID3v2 CHAP
│   ├── ui_presets.json          # Базовый шаблон пресетов оформления
│   ├── Effects\                 # Статичные и анимированные фоновые эффекты (*.js)
│   ├── Langs\                   # Языковые словари (en.json, ru.json)
│   ├── Radio_Covers\            # Пользовательские обложки для радиостанций
│   └── img\                     # Иконки кнопок управления
└── profile\
    ├── config.sqlite            # Базовая конфигурация foobar2000
    ├── theme.fth                # Разметка панелей Default UI
    └── foo_js_panel\            # Скрипты 5 панелей (controls, now_playing, playlist,
                                   playlist_manager, visualizer)
```

---

### <a id="ru-credits"></a>🙏 Благодарности и лицензия

* **Компоненты и ресурсы:**
  * **[foobar2000](https://foobar2000.org)** — аудиоплеер от [Peter Pawlowski](https://perkele.cc).
  * **[JS Panel](https://github.com/santiagorod92/foo_js_panel) (`foo_js_panel`)** — компонент от [Santiago Rodriguez](https://santirod.com).
  * **[Eole](https://github.com/Ottodix/Eole-foobar-theme)** — иконки кнопок управления (`Data\img\Eole`) позаимствованы из темы оформления Eole от [Ottodix](https://github.com/Ottodix).
* **Лицензия:** Распространяется под лицензией **MIT**. Подробности в файле `LICENSE`.
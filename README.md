<div align="center">

<img src="assets/icon.png" alt="XenoWeather" width="128" />

# XenoWeather

**The unofficial solar-system weather service** · a weather app that is really an alien travel ad

[![Release](https://img.shields.io/github/v/release/gebilaowang66662/XenoWeather?style=flat-square&color=6f3f15&label=release)](https://github.com/gebilaowang66662/XenoWeather/releases)
[![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20Android-4a6fa5?style=flat-square)](https://github.com/gebilaowang66662/XenoWeather/releases)
[![Stations](https://img.shields.io/badge/stations-15-c08a4a?style=flat-square)](#stations)
[![Stars](https://img.shields.io/github/stars/gebilaowang66662/XenoWeather?style=flat-square&color=d4a017)](https://github.com/gebilaowang66662/XenoWeather/stargazers)

[![Bilibili](https://img.shields.io/badge/Bilibili-00A1D6?style=flat-square&logo=bilibili&logoColor=white)](https://m.bilibili.com/space/13968192)
[![GitHub](https://img.shields.io/badge/GitHub-181717?style=flat-square&logo=github&logoColor=white)](https://github.com/gebilaowang66662)
[![Releases](https://img.shields.io/badge/Download-Releases-2ea44f?style=flat-square&logo=github&logoColor=white)](https://github.com/gebilaowang66662/XenoWeather/releases)
[![Issues](https://img.shields.io/badge/Feedback-Issues-8a63d2?style=flat-square)](https://github.com/gebilaowang66662/XenoWeather/issues)

[简体中文](README.zh-CN.md) · **English**

</div>

---

XenoWeather broadcasts the "live weather" of **15 observatories across the solar system** on one immersive screen: solar flares, sulphuric-acid rain on Venus, planet-wide dust storms on Mars, Jupiter's Great Red Spot, the ice geysers of Enceladus… The weather, alerts and observing sequences are **100% fictional entertainment**; the facts in the planet dossiers come from NASA.

## Screenshots

| Home (phone) | Desktop |
| --- | --- |
| ![Phone home](screenshots/mobile-390.png) | ![Desktop home](screenshots/desktop-1440.png) |

| Stations | 15-day forecast |
| --- | --- |
| ![Stations](screenshots/destinations-390.png) | ![15-day forecast](screenshots/sheet-390.png) |

| Settings | Planet dossier | Custom station |
| --- | --- | --- |
| ![Settings](screenshots/settings-390.png) | ![Dossier](screenshots/science-390.png) | ![Editor](screenshots/editor-390.png) |

More in `screenshots/`: `desktop-immersive.png` (hover labels), `desktop-chart.png` (temperature curve), `desktop-photo-final.png` (picture + ambilight).

## Run it

A zero-dependency static site: open `index.html` directly (it also works over `file://`).

A local HTTP server is recommended when testing the real-weather providers:

```powershell
python -m http.server 8123
# then open http://127.0.0.1:8123
```

## Stations

| # | Body | Station |
| --- | --- | --- |
| 01 | Sun | Photosphere Observatory |
| 02 | Mercury | Caloris Basin |
| 03 | Venus | Maxwell Montes |
| 04 | Earth | Pacific Array |
| 05 | Moon | Mare Tranquillitatis Base |
| 06 | Mars | Olympus Mons |
| 07 | Io | Loki Patera |
| 08 | Jupiter | Great Red Spot |
| 09 | Europa | Chaos Terrain |
| 10 | Saturn | Ring Gap Observatory |
| 11 | Titan | Kraken Mare |
| 12 | Enceladus | South Pole Tiger Stripes |
| 13 | Uranus | Polar Storm Eye |
| 14 | Neptune | Great Dark Spot |
| 15 | Pluto | Sputnik Planitia |

> The numbering matches the default order. Use **Stations → Sort** to arrange them however you like.

## Features

- **15 stations**: the Sun, the eight planets, the Moon, Io, Europa, Titan, Enceladus and Pluto.
- **Inside-out default order**: Sun → Mercury → Venus → Earth → Moon → Mars → Io → Jupiter → Europa → Saturn → Titan → Enceladus → Uranus → Neptune → Pluto.
- **Station search**: filter instantly by body name, station name, English name or coordinates.
- **Drag to sort**: open **Stations → Sort** and drag the handle in the corner of each card (touch and keyboard arrows both work). **Done** syncs the order to the home dots, the prev/next buttons and swipe navigation; one click restores the default.
- **Custom stations**: shown as planet tiles, editable from the corner of each tile; the dashed tile at the end creates a new one; **Manage** enables multi-select deletion. Sky, horizon and accent colours, weather icon, particle effect, terrain and sky body are all configurable. The 15 built-in stations cannot be deleted.
- **AI fill**: inside the custom-station editor, **AI fill** copies a field spec plus an example JSON. Send it to any AI, paste the JSON it returns and hit **Fill** to populate the whole form.
- **Planet dossiers**: every body has a science page with diameter, mass, surface gravity, orbital period, temperature and atmosphere, each with its data source.
- **List / chart toggle**: the "Next up" panel cross-fades between the daily list and a 7-day temperature curve.
- **Splash screen**: a ~1 second brand animation on launch, then it fades out.
- **Real Earth weather**: Open-Meteo (no key), QWeather, Caiyun and OpenWeatherMap, driven by a city search or the current location; the settings button only appears on Earth, and the badge reads **syncing / online / offline · provider**.
- **Full weather set**: clear, partly cloudy, overcast, drizzle, light/moderate/heavy rain, showers, thunderstorms, hail, freezing rain, sleet, light snow, blizzard, fog, gale, tornado, frost and more.
- **Weather drives the scene**: every condition has its own sky palette, **separately for day and night**, and cloud cover, rain, snow, storms, fog and hail each drive their own particle effect.
- **GPU scene**: sky, sun and clouds are drawn by one full-screen shader; switching stations glides the sun to its new position over 600 ms (the 1.0.9 behaviour).
- **Pictures + ambilight**: any station can show a photo or video background whose edge colours bleed outwards. The spread maths mirrors the youtube-ambilight plugin: `spread` 0–400, per-layer step `edge/100`, adjustable **fade start / fade curve**, and the falloff finishes outside the window. Rendered on WebGL, with a DOM layer fallback when GPU rendering is off.
- **Bundled example pictures**: 23 public-domain NASA/JPL images available straight from the picker; delete one with × and a **Restore examples** tile appears.
- **Video cache**: network videos are downloaded once and played locally. The cache travels with the app (next to the exe on desktop, the app's private `files/video-cache` on Android); settings show its size, can open the folder and prune unused files, and deleting a record deletes its cached file.
- **Sound**: off by default; when enabled a volume slider controls it (element volume on desktop, the system media stream on Android).
- **Settings panel**: the gear in the top-right corner opens **Weather data / Language / Sponsor / About**; the sponsor page embeds the WeChat and Alipay QR codes.
- **Context menu**: cut, copy, paste and select-all in inputs; right-click copies selected text.
- **UI language**: Simplified Chinese and English switch instantly.
- **Three temperature units**: °C / °F / K, converted across the whole app.
- **Responsive**: verified at 320 / 390 / 576 phone widths and the 1440 desktop two-column layout.
- **Accessible**: native `<dialog>`, keyboard operation, visible focus styles and `prefers-reduced-motion`.

## Real weather (Earth)

Open the gear icon (only visible on Earth) → enable the switch → pick a provider → search a city or use my location.

| Provider | Key required | Forecast days | Notes |
| --- | --- | --- | --- |
| Open-Meteo | No | 16 days | Free and open, worldwide coverage |
| QWeather | Yes | 15 days (falls back to 7/3) | Better inside China; needs an API key and a dedicated API host. Only the free forecast endpoints are used (now + daily) |
| Caiyun | Yes | 15 days | Minute-level precipitation in China. **Caiyun does not send CORS headers, so a direct browser call is blocked** — set your own proxy URL in settings; the Android build can use a native proxy |
| OpenWeatherMap | Yes | 5 days | A free key is enough. The official host is `api.openweathermap.org`; `cn-api.*` is not official and a wrong host falls back automatically |

Notes:

- If the QWeather 15-day endpoint is not permitted, it falls back to 7 then 3 days instead of going offline
- Failures report a readable cause: invalid key (401), forbidden/paid (403), rate limited (429), CORS blocked, and so on
- Proxy URLs may use a template such as `https://your-proxy/?url={url}`, where `{url}` is replaced with the encoded original request
- City lookup uses Open-Meteo Geocoding; the coordinates are then handed to the selected provider
- Search accepts Chinese, pinyin and English; a single character such as "上" still previews hits from the built-in city list
- The built-in city list lives in `js/cities.js` (~110 cities with pinyin) so a city can be picked offline
- Each provider keeps its own key and host locally, so switching providers never loses them
- The station title becomes a real place with a sci-fi suffix, e.g. "Earth · Shanghai Outpost"
- Status badge: **syncing / online / offline · provider**

Note: `file://` and the Android WebView do not grant geolocation; use the city search there. Over `https` or `localhost` geolocation works directly.

When real weather is on, the scene follows it, with a separate palette for day and night:

| Weather | Sky and clouds | Air effect |
| --- | --- | --- |
| Clear | Bright blue gradient, strong sun, very few clouds | none |
| Partly cloudy | Blue-grey gradient, a few clouds | light haze |
| Overcast | Grey-blue, denser clouds | grey veil |
| Rain | Dark blue-grey, darkened clouds | rain curtain + droplets |
| Thunderstorm | Deep purple-black, darkest clouds | storm curtain + lightning |
| Snow | Cold grey-blue, whitened clouds | snow curtain + flakes |
| Fog | Grey-white, softened clouds | thick white fog |
| Haze / dust | Yellow-brown gradient | warm dust veil |
| Gale | Cyan-grey gradient | green-cyan veil |

Every background is generated from CSS gradients and Canvas / WebGL; no external images are involved.

## Science sources

- [NASA NSSDCA Planetary Fact Sheet](https://nssdc.gsfc.nasa.gov/planetary/factsheet/)
- [NASA NSSDCA Sun Fact Sheet](https://nssdc.gsfc.nasa.gov/planetary/factsheet/sunfact.html)
- Titan, Europa, Io and Enceladus use physical parameters published by NASA / JPL

The dossiers are factual; the weather, alerts and timings on the station pages remain fictional entertainment.

## Desktop (Electron)

The web files are unchanged; Electron is only a shell:

```text
XenoWeather/
├─ index.html / css / js      ← shared by the web and desktop builds
├─ electron/
│  ├─ main.js                 ← window, native requests, video cache
│  └─ preload.js              ← exposes window.xenoFetch / window.xenoDesktop
├─ package.json               ← start and packaging scripts
└─ dist/win-unpacked/         ← build output
```

Run it during development (the window reloads when a web file changes):

```powershell
cd XenoWeather
electron .
```

Build an unpacked directory or the portable zip:

```powershell
npm run dist:dir   # dist\win-unpacked\XenoWeather.exe
npm run dist       # dist\XenoWeather-<version>-win-x64.zip
```

Notes:

- Frameless, immersive window: the top bar drags the window, minimise / maximise / close live on the right
- Temperature, stations and settings start as round icon buttons and expand into labelled pills on hover or keyboard focus
- Requests go through the main process, so the desktop build is **not subject to CORS** and Caiyun needs no proxy
- Videos are cached in `media-cache/` next to the exe; move the folder and the cache comes along
- The executable is not code-signed, so Windows shows "unknown publisher" on first run — choose **More info → Run anyway**

## Project layout

```text
.
├─ index.html                 # page skeleton and all dialogs
├─ css/styles.css             # theme variables, glass UI, scene and motion
├─ css/console.css            # top bar, search, sort, settings, editor, dossier
├─ css/portraits.css          # pictures and ambilight
├─ css/custom.css             # custom-station tiles
├─ js/data.js                 # base station data
├─ js/bodies.js               # remaining bodies + theme derivation
├─ js/science.js              # 15 science dossiers
├─ js/store.js                # local persistence for order, customs, settings
├─ js/i18n*.js                # Chinese / English UI and scene strings
├─ js/cities.js               # built-in city list (Chinese / pinyin)
├─ js/weather.js              # multi-provider weather API
├─ js/sky.js                  # canvas stars, particles and lightning
├─ js/scenewgl.js             # GPU sky, sun and clouds
├─ js/portraits.js            # pictures, ambilight, video cache
├─ js/washgl.js               # WebGL pass-through shader for the ambilight
├─ js/presets.js              # bundled example pictures
├─ js/viewport.js             # visual viewport and keyboard handling
├─ js/station-editor.js       # custom station management (with AI fill)
├─ js/settings.js             # real-weather settings
├─ js/app.js                  # main UI, forecast model and interaction
├─ electron/                  # desktop shell: window, requests, video cache
├─ assets/
│  ├─ photos/                 # 15 built-in planet photos
│  ├─ presets/                # 23 removable example pictures
│  ├─ sponsor/                # WeChat / Alipay QR codes
│  └─ icon.png
├─ android-build/             # Android WebView shell
└─ screenshots/
```

## Custom stations

Fill in a body name, a station name, a temperature and a weather description; leave the rest empty to use the defaults. The colours derive the whole sky, cloud, ridge and accent set. Custom stations live in `localStorage` on your machine — nothing is uploaded and no network is used.

## iOS

Open [the Xcode project](ios-build/XenoWeather.xcodeproj), select an iPhone or iPad simulator and press **⌘R**. The SwiftUI and WKWebView target bundles the shared web app and supports iOS 16 or later. See [iOS build and test notes](ios-build/README.md).

## Android

`android-build/` is the Android WebView shell. `MainActivity` owns the window, the status bar, the location bridge, the video cache and loading the web app from `appassets.androidplatform.net`; the web files are shared with the desktop build.

Installable APKs are on the [Releases](https://github.com/gebilaowang66662/XenoWeather/releases) page (versionCode 98 / versionName 1.10.55, minSdk 24 / targetSdk 36).

Rebuild without Gradle, using the local Android SDK's `aapt2` / `d8` / `zipalign` / `apksigner`:

```powershell
powershell -ExecutionPolicy Bypass -File android-build\build-apk.ps1
# -SdkPath points at a different SDK location
```

Install by copying the APK to the phone and allowing "install unknown apps". Known Android limits: the WebView does not grant geolocation over `file://`, so use the city search; Caiyun sends no CORS headers inside the WebView and needs a proxy URL.

<details>
<summary>☕ Support this project</summary>

Sponsoring is completely optional and never unlocks anything.

<p align="center">
  <img src="assets/sponsor/wechat.png" alt="WeChat tip" width="200" />
  <img src="assets/sponsor/alipay.png" alt="Alipay tip" width="200" />
</p>

<p align="center">WeChat · Alipay</p>

</details>

---

**XENO-7 atmosphere simulator** · all weather is for entertainment only.


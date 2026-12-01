```markdown
# XenoWeather

> An unofficial Solar System weather station · A recreational web app that turns weather forecasts into alien travel ads.

XenoWeather uses a single immersive screen to broadcast the "real-time weather" of **15 celestial body observation stations** across the Solar System: solar flares, Venusian sulfuric acid rain, Martian global dust storms, Jupiter's Great Red Spot, Enceladus's ice geysers... The weather, warnings, and observation timelines are **100% fictional entertainment content**; the science data in the planetary archives comes from NASA.

## Interface

| Home (Mobile) | Desktop |
| --- | --- |
| ![Mobile home](screenshots/mobile-390.png) | ![Desktop home](screenshots/desktop-1440.png) |

| Observation Stations | 15-Day Forecast |
| --- | --- |
| ![Observation stations](screenshots/destinations-390.png) | ![15-day forecast](screenshots/sheet-390.png) |

| Settings | Planetary Archives | Custom Observation Station |
| --- | --- | --- |
| ![Settings](screenshots/settings-390.png) | ![Planetary archives](screenshots/science-390.png) | ![Editor](screenshots/editor-390.png) |

More screenshots in `screenshots/`: `desktop-immersive.png` (floating labels), `desktop-chart.png` (temperature curve).

## Running

Zero-dependency static site; open `index.html` directly (it also works under `file://`).

Using local HTTP is recommended for testing real weather APIs:

```powershell
python -m http.server 8123
# Open http://127.0.0.1:8123
```

## Observation Stations

| # | Celestial Body | Observation Station |
| --- | --- | --- |
| 01 | Sun | Photosphere Observatory |
| 02 | Mercury | Caloris Basin |
| 03 | Venus | Maxwell Montes |
| 04 | Earth | Pacific Observatory |
| 05 | Moon | Mare Tranquillitatis Base |
| 06 | Mars | Olympus Mons |
| 07 | Io | Loki Patera |
| 08 | Jupiter | Great Red Spot |
| 09 | Europa | Chaos Terrain |
| 10 | Saturn | Ring Gap Observatory |
| 11 | Titan | Kraken Mare |
| 12 | Enceladus | South Polar Tiger Stripes |
| 13 | Uranus | Polar Storm Eye |
| 14 | Neptune | Great Dark Spot |
| 15 | Pluto | Sputnik Planitia |

> Numbers match the default order. You can change it to your preferred order in "Select Observation Station → Sort".

## Features

- **15 observation stations**: Sun, the eight planets, Moon, Io, Enceladus, plus the existing Titan, Europa, and Pluto.
- **Default order from inside out**: Sun → Mercury → Venus → Earth → Moon → Mars → Io → Jupiter → Europa → Saturn → Titan → Enceladus → Uranus → Neptune → Pluto.
- **Observation station search**: instant filtering by celestial body name, station name, English name, or coordinates.
- **Drag to sort**: on the "Select Observation Station" page, tap "Sort" and drag the handle at the bottom-right of each card to reorder planets (touch supported, keyboard arrow keys supported), no extra panel needed; tap "Done" when finished, and the order syncs to the home page dots, left/right buttons, keyboard ← →, and swipe gestures; one-click restore to default.
- **Custom observation stations**: displayed as planet tiles, each editable directly from its bottom-right corner; the dashed tile at the bottom shows only "+" for creating a new one; "Manage" at the top-right enters batch mode for select-all and batch deletion; supports custom sky color, horizon color, and accent color, with selectable weather icons, particle effects, surface types, and skyline planets; the other 15 fixed stations cannot be deleted.
- **Planetary archives**: each celestial body has a science data page listing diameter, mass, surface gravity, orbital period, temperature, atmospheric composition, etc., with data sources cited.
- **List / curve toggle**: the "Up Next" panel can fade between a day-by-day list and a 7-day temperature curve; the curve height matches the list, and the temperature axis fills the panel without fluctuating.
- **Splash screen**: shows a ~1 second brand animation on launch, then fades out automatically.
- **Real Earth weather**: supports four providers—Open-Meteo (no key required), QWeather, Caiyun Weather, and OpenWeatherMap—displaying current conditions and multi-day forecasts by city or current location; the settings button appears only on the Earth page, with status shown as "Syncing / Online / Offline · Provider".
- **Sci-fi place names**: Earth observation stations are automatically named after the selected city, e.g. "Earth · Shanghai Outpost", "Earth · Beijing Core", "Earth · Guangzhou Node", "Earth · Lhasa Tower".
- **Weather and scene sync**: when real weather is sunny, the sky no longer rains; cloud cover, rainfall, snowfall, thunderstorms, fog, and hail each correspond to different particle effects, with different color schemes for day and night.
- **Full weather types**: clear, partly cloudy, overcast, drizzle, light rain, moderate rain, heavy rain, showers, thundershowers, hail, freezing rain, sleet, light snow, blizzard, fog, high wind, tornado, frost, etc.
- **Settings panel**: the gear icon at the top-right is always present, divided into four pages: "Weather Data / Language / Sponsor / About"; language is switched via Chinese/English cards, and the sponsor page embeds WeChat / Alipay QR codes.
- **Context menu**: right-clicking input fields provides cut, copy, paste, select all; right-clicking selected text allows copying.
- **Interface language**: instant switching between Simplified Chinese and English (UI text and buttons; celestial body names and weather descriptions remain in Chinese for now).
- **Three temperature units**: °C / °F / K, converted site-wide.
- **Responsive**: verified at 320 / 390 / 576 mobile widths and 1440 desktop two-column layout.
- **Accessibility**: native `<dialog>`, keyboard operation, focus styles, `prefers-reduced-motion`.

## Real Weather (Earth)

Settings entry: gear icon at top-right (**only shown on the Earth observation station**) → turn on the switch → select a provider → search for a city or use my location.

| Provider | Requires Key | Forecast Days | Notes |
| --- | --- | --- | --- |
| Open-Meteo | No | 16 days | Free and open, global coverage |
| QWeather | Yes | 15 days (can fall back to 7/3 days) | More accurate in China; requires API Key and dedicated API Host. Uses only the free "Weather Forecast" API (current + daily), does not call paid services |
| Caiyun Weather | Yes | 15 days | Minute-level precipitation in China. **Caiyun's API does not return CORS headers, so direct browser access is blocked**; you need to fill in your own proxy address in settings; the Android version can use a native proxy |
| OpenWeatherMap | Yes | 5 days | Free Key upon registration. Official domain `api.openweathermap.org`; `cn-api.*` is not official, and entering it incorrectly will automatically fall back to the official domain |

Notes:

- If QWeather's 15-day API has no permission, it automatically falls back to 7 days, then 3 days, without taking the whole page offline
- Request failures provide readable reasons: invalid Key (401), no permission/paid (403), rate limited (429), CORS blocked, etc.
- Proxy addresses support templates, e.g. `https://your-proxy/?url={url}`, where `{url}` is replaced with the encoded original request URL

- City search uniformly uses Open-Meteo Geocoding, then passes the latitude/longitude to the selected provider
- City search supports Chinese, pinyin, and English; typing just one character (e.g. "上") also gives a preview from the built-in city table, because Open-Meteo requires at least two characters to return results
- The built-in city table is in `js/cities.js` (about 110 common cities, including pinyin), so you can select a city even offline
- Each provider's Key / Host is stored separately on this device, so switching providers does not lose them
- The observation station title becomes a real place name + sci-fi suffix, such as "Earth · Shanghai Outpost"
- Status badge: **Syncing / Online / Offline · Provider**
- Open-Meteo attribution: **Weather data © Open-Meteo.com, CC BY 4.0**

Note: Under `file://` or Android WebView, the browser does not grant location permission; please use city search; under `https` / `localhost`, you can locate directly.

When real weather is active, the scene switches with the weather, and each weather type has its own background:

| Weather | Sky and Clouds | Air Effects |
| --- | --- | --- |
| Clear | Bright blue gradient, strong sunlight, very low cloud cover | None |
| Partly cloudy | Blue-gray gradient, few clouds | Slight white mist |
| Overcast | Gray-blue, denser clouds | Gray thin veil |
| Rain | Dark blue-gray, darkened clouds | Rain veil + raindrop particles |
| Thunderstorm | Deep purple-black, darkest clouds | Thunderstorm veil + lightning |
| Snow | Cold gray-blue, whitened clouds | Snow veil + snowflakes |
| Fog | Gray-white, softened clouds | Dense white fog layer |
| Haze / dust | Yellow-brown gradient | Warm sand veil |
| High wind | Cyan-gray gradient | Cyan-green thin veil |

Day and night each have their own color scheme; all backgrounds are generated by CSS gradients and Canvas, with no external images.

## Science Data Sources

- [NASA NSSDCA Planetary Fact Sheet](https://nssdc.gsfc.nasa.gov/planetary/factsheet/) (updated 2026-11-13)
- [NASA NSSDCA Sun Fact Sheet](https://nssdc.gsfc.nasa.gov/planetary/factsheet/sunfact.html) (updated 2024-05-09)
- Titan, Europa, Io, and Enceladus use physical parameters published by NASA / JPL

The planetary archives are factual data; the weather, warnings, and timelines on the observation station pages remain fictional entertainment.

## Desktop Version (Electron)

The web files remain unchanged; Electron is just an outer container:

```text
XenoWeather/
├─ index.html / css / js      ← shared by web and desktop versions
├─ electron/
│  ├─ main.js                 ← window, native requests, auto-refresh
│  └─ preload.js              ← exposes window.xenoFetch
├─ package.json               ← launch and packaging scripts
└─ dist/win-unpacked/         ← packaging output
```

Development run (no packaging, window auto-refreshes after web changes):

```powershell
cd XenoWeather
electron .
```

Package into a desktop directory:

```powershell
npm run dist:dir
# Output: dist\win-unpacked\XenoWeather.exe
```

Package into a portable green version (recommended):

```powershell
npm run dist
# Output: dist\XenoWeather-1.0.0-win-x64.zip
# Double-click XenoWeather\XenoWeather.exe after extraction
```

Optional single-file portable version (NSIS self-extracting stub; some machines / antivirus software may report `NSIS Error`):

```powershell
npm run dist:portable
# Output: dist\XenoWeather-1.0.0-portable.exe
```

Notes:

- The window uses a borderless immersive design: the top bar is draggable, with minimize / maximize / close buttons on the right
- The settings button is fixed at the far right of the top bar and always visible
- The temperature / observation station / settings buttons are icon circles by default (desktop 48, mobile 44, small screen 38), expanding into capsules with names on hover or keyboard focus; temperature shows "Celsius °C / Fahrenheit °F / Kelvin K"
- The user data directory falls back in order: `%APPDATA%\\XenoWeather` → temp directory → `XenoWeatherData` next to the exe, to avoid failure to start when the config directory is not writable
- The desktop version sends requests through the main process, **not subject to CORS**, so Caiyun Weather does not need a proxy field
- Domain whitelist: Open-Meteo, QWeather, Caiyun, OpenWeatherMap
- Web version behavior is unchanged: opening in a browser still uses fetch + proxy fallback
- Packaging currently skips exe icon/resource editing (`signAndEditExecutable: false`), so the icon is Electron's default; enable it again if you need a custom icon
- The exe is not code-signed, so Windows will show "Unknown publisher" on first run; click "More info → Run anyway"; if still blocked, right-click the exe → Properties → check "Unblock"
- The single-file portable version first extracts the 375 MB program to `%TEMP%`; real-time antivirus scanning or low disk space may cause an `NSIS Error`, in which case please use the green zip version instead
- The Android version continues to use the same web files; after changes, copy them again and build the APK

## Structure

```text
.
├─ index.html                 # Page skeleton and all dialogs
├─ css/styles.css             # Theme variables, glassmorphism, scenes and animations
├─ css/console.css            # Top bar, search, sorting, settings, editor, archives, scrollbars
├─ css/custom.css             # Custom observation station planet tiles
├─ js/data.js                 # Original 8 observation stations
├─ js/bodies.js               # 7 added celestial bodies + theme color derivation
├─ js/science.js              # 15 science data entries
├─ js/store.js                # Local persistence for sorting / custom stations / settings
├─ js/i18n.js                 # Chinese/English UI text
├─ js/cities.js               # Built-in city table (Chinese / pinyin, for search preview)
├─ js/weather.js              # Multi-provider weather APIs
├─ js/sky.js                  # Canvas starfield, particles, and lightning
├─ js/station-editor.js       # Custom observation station management
├─ js/settings.js             # Real weather settings
├─ js/app.js                  # Main UI, forecast model, and interactions
├─ electron/                  # Desktop shell: window + native requests + auto-refresh
├─ package.json               # Electron launch and packaging config
├─ dist/                      # Packaging output (generated after build)
│  ├─ win-unpacked/XenoWeather.exe
│  ├─ XenoWeather-1.0.0-android.apk       # Android installer
│  ├─ XenoWeather-1.0.0-win-x64.zip       # Green version, ready to use after extraction
│  └─ XenoWeather-1.0.0-source.zip
├─ assets/favicon.svg
├─ assets/sponsor/            # WeChat / Alipay QR codes
├─ assets/icon.png            # Desktop icon source file
├─ android-build/             # Android WebView shell, assets/ synced with the web version
└─ screenshots/
```

## Custom Observation Stations

When creating a new one, just fill in the celestial body name, observation station name, temperature, and weather description; other fields left blank will use default values. Colors are used to derive the entire sky, clouds, ridges, and accent colors. Custom stations are saved in local `localStorage`, not uploaded, and not networked.

## Android

`android-build/` is an Android WebView shell: `MainActivity` only handles the window, status bar, and loading `file:///android_asset/index.html`; the web files are shared with the desktop version.


Rebuild (no Gradle required, using the local Android SDK's `aapt2` / `d8` / `zipalign` / `apksigner`):

```powershell
powershell -ExecutionPolicy Bypass -File android-build\build-apk.ps1
# Use -SdkPath to specify the SDK location (default E:\(F)GE REN XIB XI\code\AndroidSDK)
```

The script syncs web resources → aapt2 compile/link → javac → d8 → merge classes.dex → zipalign → sign with `android-build/xenoweather.keystore` (password `xenoweather`), and copies the output to `dist/`.

> Packaging depends on 7-Zip (searches in order: 7z.exe, 7za.exe, C:\Program Files\7-Zip, electron-builder cache). aapt2 on Windows writes assets with backslash paths; the script instead uses 7-Zip to append assets and classes.dex, and keeps resources.arsc uncompressed; otherwise targetSdk 30+ will report INSTALL_PARSE_FAILED or resource 404.

---

**XENO-7 Atmospheric Simulator** · All weather is for entertainment only.
```

At the very top of both the Chinese and English READMEs, add a line of blue text for switching between them. For example:

Chinese README top:
```markdown
[**简体中文**](README.md) | [English](README.en.md)
```

English README top:
```markdown
[简体中文](README.md) | [**English**](README.en.md)
```

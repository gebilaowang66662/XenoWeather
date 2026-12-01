[简体中文](https://github.com/gebilaowang66662/XenoWeather/blob/main/README.zh-CN.md)
[English](https://github.com/gebilaowang66662/XenoWeather/blob/main/README.md)

------------------------------------------------------------------------------------------

# XenoWeather

> An unofficial Solar System weather station · A recreational web app that turns weather forecasts into alien travel ads.

XenoWeather uses a single immersive screen to broadcast the "real-time weather" of **15 celestial observation stations** across the solar system: solar flares, Venusian sulfuric acid rain, Martian global dust storms, Jupiter's Great Red Spot, Enceladus's ice geysers… The weather, alerts, and observation timelines are **100% fictional entertainment content—except for Earth**; the science data in the planetary archives comes from NASA.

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

## Sponsor

Feed the deekseep

<img width="300" height="500" alt="mm_facetoface_collect_qrcode_1795942018409" src="https://github.com/user-attachments/assets/a1f564c9-2232-47dd-8865-e04ac8574c99" />
<img width="300" height="400" alt="1795942041736" src="https://github.com/user-attachments/assets/a95a9c97-35e6-4191-b59d-94fe4b30bccc" />


XENO-7 Atmospheric Simulator · All weather is for entertainment only.

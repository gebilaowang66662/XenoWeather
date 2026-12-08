# XenoWeather Android shell

Minimal offline Android WebView wrapper for the XenoWeather static app.

- Package: `com.xenoweather.app`
- Launcher activity: `com.xenoweather.app.MainActivity`
- minSdk: 24
- targetSdk: 34
- Runtime files: `assets/index.html`, `assets/css/`, `assets/js/`, `assets/assets/`
- Output: `build/apk/XenoWeather-<version>-android.apk (built by build-apk.ps1)` (build products are not kept in the repo)
- Signing: local debug keystore (`debug.keystore`)

The APK is built with the local Android SDK's `aapt2`（编译资源、链接并打包 `assets/`）、`d8`（把
`src/**/*.java` 编译出的 class 转成 `classes.dex`）、`zipalign` 与 `apksigner`；`build/add-dex.py`
负责把 dex 写回 apk。全程不需要 Gradle 或 Android Studio。

The WebView explicitly enables JavaScript, DOM storage and local file access, then loads:

```text
file:///android_asset/index.html
```

`assets/` mirrors the current web app (15 bodies, search, sorting, custom stations, real
weather, settings, planet dossier); only those runtime files are copied in, so screenshots
and desktop build output are intentionally excluded.

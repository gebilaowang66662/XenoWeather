# XenoWeather changelog

## 1.10.31

* Earth: each fictional weather now picks its own sky (clear / partly / overcast / rain /
  storm / snow / fog / haze / wind) instead of always using the cloudy one.
* Earth: the night scene and its is-night overlay now apply like every other station.
* QWeather: fog / rain / snow / thunder codes have no night variant, so the scan was
  always lit as day; it now follows the observation clock.

## 1.10.30

* Android: dialogs stay inside the visible viewport when the keyboard opens, so the
  API key field is no longer hidden behind it.
* Forecast sheet: dropped the redundant Open-Meteo credit line.

## 1.10.29

* Cache: a button opens the cache folder (desktop) or copies its path (Android).
* Cache: pruning reports how many files and how many bytes it removed, and keeps
  every file a record still points at.

## 1.10.28

* Cache: the settings dialog really shows the cache size now (the handlers sat behind
  the picker guard and never ran).
* Cache: a new build folder pulls cache files from sibling XenoWeather folders, so
  updating no longer loses videos.
* Media: Android reads the current system volume into the slider before adjusting it.

## 1.10.27

* Cache: records resolve their file by name in the current cache folder on every
  launch, so renaming or moving the portable folder keeps playback working.
* Media: Android ships with the volume at 50% (it drives the system stream).

## 1.10.26

* Cache: files from the old %APPDATA% location are copied next to the app on
  first launch, and record URLs are rewritten to the portable path.
* Media: the volume slider drives the Android music stream (setStreamVolume), so
  it works on phones as well as on the desktop.

## 1.10.25

* Cache: the video cache now lives next to the app (media-cache/), so the folder is
  portable; Android stores it in the private files dir instead of the cache dir.
* Cache: deleting a video record also deletes its cached file; the settings dialog
  shows the cache size and can prune everything no record points at.
* Media: a volume slider next to the sound switch, and sound starts off.
* Custom stations: an AI assist block copies a fill-in spec and applies the JSON a
  model returns.

## 1.10.24

* Video cache: progress now lives outside the dossier, so closing it no longer hides
  the download; a status row returns when the dossier is reopened and a toast
  confirms completion.
* Video cache: fixed a use-before-initialisation in the Android polling loop that
  broke every native cache poll.

## 1.10.23

* Ambilight: the values tuned on each side are now the shipped defaults (desktop and
  phone sets are kept separately); the panel reset button restores them.
* Pictures: sound starts enabled, matching the tuned state.

## 1.10.22

* Pictures: Europa replaced too (single disc cropped out of the JPL two-view image),
  so all five requested bodies now ship with a centred full-disc picture.
* Pictures: 23 bundled example images, two per body where NASA has a clean one.
* Android: the build script copies `assets/presets` (the phone showed black because
  the folder was missing from the APK).

## 1.10.21

* Ambilight: the settings panel no longer leaves the enable checkbox visible while a
  slider is dragged (tuning mode now hides the summary too, also on WebViews).
* Ambilight: "Reset" control added to the panel, back to the shipped defaults.
* Ambilight: mask padding is capped (1400 px) so a huge spread cannot allocate a
  multi-thousand-pixel mask on a phone.
* Pictures: new NASA/JPL full-disc images for Venus, Moon, Io and Saturn, framed with
  the whole body centred and clear of the edges.
* Pictures: bundled example images (`assets/presets/`) shown in the picker, removable
  and restorable (hidden ids live in `xeno.portrait.hidden`).
* Pictures: uploads are stored at 2560 px on desktop / 1400 px on phones (was 900)
  and JPEG quality 0.86 (was 0.78).
* Pictures: black-bar controls are video-only; a still picture is never cropped by them.

## 1.10.20

* Ambilight: the fade mask is drawn on a canvas padded by the reach, so
  `Spread fade start/curve` finish outside the window instead of leaving dark bands.

## 1.10.19

* Uploads: larger stored copies (see 1.10.21) and bars excluded for stills.

## 1.10.18

* Ambilight: fixed `ReferenceError: sw is not defined` in the compose (the whole stack
  silently fell back to a flat colour field, so every structural slider looked dead).
* Ambilight: fade/curve/source now invalidate the compose cache.

## 1.10.17

* Ambilight: plugin parity - spread 0-400, `edge/100` layer step, frame-based glow,
  `spreadFadeStart` / `spreadFadeCurve` sliders, glow reaches the window edges.

## 1.10.16

* Scene: 1.0.9-style sun glide on station change (600 ms uniform tween, GPU).
* Ambilight: black base instead of the accent wash; dead `layerAlpha()` removed.
* Portraits: a broken video no longer leaves the particle loop paused.

## 1.10.15

* Packaging: removed `signAndEditExecutable: false` (the packaged app could not start).
* Startup failures now show a native dialog instead of exiting silently.
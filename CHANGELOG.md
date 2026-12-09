## 1.10.88

* Nebula: the gas mask sat above the noise range on some mobile GPUs, which
  blanked every nebula; the threshold is normalised and a faint base layer was
  added so the gas always shows.
* Nebula: the spectral class now changes the gas itself - molecular, dark, HII,
  reflection and planetary each get their own colour and density.
* Nebula: removed the twinkling star grid that read as a lattice of dots.
* Clusters are drawn only in CSS now, so the rotating shader grid is gone; the
  star tiles are tiled twice with an offset so no lattice shows.
* Type variants (nebula class, L/T/Y, binary/triple) redraw when only the
  variant changes, so switching a class no longer keeps the old frame.
* Cluster star tiles are brighter, with a soft glow per member.
* New build-all.ps1: one command produces the APK plus the Windows and source
  packages.
# XenoWeather changelog

## 1.10.61

* 星系团 is bright again; CSS-only bodies get a visible sky body so their idle
  motion shows; the comet is framed in the centre instead of the top-right.
* The station editor clears the notification bar and its selects are restyled.

## 1.10.60

* Animation pass over every body kind: granulation, pulses, rotating beams,
  orbiting discs, expanding shells, twinkling nodes, drifting dust and orbital
  trails, per the design list.
* 变星 now has five distinct light curves (sine, fast sine, sawtooth, eclipse
  dip, flare spikes) and a light echo ring.
* 星系团 is visible again: bigger, brighter members plus a pulsing intracluster
  glow.
* CSS-only bodies (dwarf, moon, asteroid, station) get their own idle motion.

## 1.10.59

* Variants now look different: L/T/Y brown dwarfs change colour, triple and
  quadruple systems show three and four stars, GRB and FRB have their own shapes,
  planetary nebulae a tighter ring, and the three large-scale flavours differ.
* Every body kind animates (ellipticals twist, clusters twinkle, structures
  drift, binaries orbit).
* 大尺度结构 is much brighter; it used to be nearly invisible.
* The station strip: arrows sit next to the dots, dragging the dots scrubs
  through stations, and a tap jumps straight to one.

## 1.10.58

* Six more body types: 遗迹 (supernova remnant / planetary nebula), 瞬变源
  (supernova / GRB / FRB), 大尺度结构 (ISM / dark halo / cosmic web),
  褐矮星, 多星系统 and 变星, each with its own sky rendering.
* 小行星/矮行星 gain an orbital family, comets an origin, quasars an AGN type
  and host, planets a ring system, nebulae a spectral class.
* The station dot strip scrolls instead of running off the screen, and follows
  the current station.

## 1.10.57

* Galaxies and clusters are framed on their own centre instead of the sun anchor:
  the old anchor sat at 82%/14%, so on phones most of the disc was off-screen.
  The sky glow behind them is also much dimmer.

## 1.10.56

* New body types: 星系 (spiral / elliptical / irregular / interacting) and 星系团
  (cluster / supercluster), each with its own sky rendering and dossier fields.
* Type fields can now render as a dropdown when they describe fixed choices.

## 1.10.55

* Video downloads keep their progress row and a cancel button when the dossier or
  the whole page is closed and reopened: the job is written to localStorage, the
  main process keeps a status registry, and reopening re-attaches, finishes the
  bookkeeping, or cancels. Only cancelling stops it.

## 1.10.54

* Bodies that fill the sky (stars, white dwarfs, neutron stars, pulsars, black
  holes, quasars, nebulae) no longer offer a sky orb: the AI prompt tells the
  model to write orb: none, the editor locks the select, and pasted results are
  corrected on import.

## 1.10.53

* About: a 检查更新 button asks the GitHub release feed for the newest tag and
  reports either 'up to date' or a link to the new build; the version number is
  read from `js/data.js` instead of being hard-coded.

## 1.10.52

* Custom bodies: the editor gains a 天际行星 colour field that tints the sky orb
  (lightened rim, base colour, darkened limb) on top of the size/opacity presets.

## 1.10.51

* Custom bodies: the sky orb finally renders - the theme now carries an orb size
  and opacity instead of defaulting to zero.
* AI fill: one prompt now lists every body type with its own data fields, so a
  single copy can answer 'give me a black hole' or any other type.

## 1.10.50

* Charts: axis ticks use compact e-notation (`1.2e6`) and the gutter is
  estimated from the real character width, so the curve keeps its original
  left edge instead of sliding right.

## 1.10.49

* Charts: the temperature axis measures its widest label first, so scientific
  ticks such as 1.2x10^6 get a wider gutter and stop running into the plot.
  Both the panel curve and the 15-day sheet use the same routine.

## 1.10.48

* Temperatures use two decimals in the hero and fall back to one when the value
  would cross the screen edge; the compact rows keep one decimal with a smaller
  face so the columns still fit.
* Typography: both stacks are pure system fonts (nothing is bundled), with
  `system-ui` / `-apple-system` added explicitly.

## 1.10.47

* Temperatures of 10 000 and above switch to scientific notation: the hero shows
  the mantissa with a small x10^n, compact rows use 1.2x10^4 style superscripts.

## 1.10.46

* Home (phone): the same breathing room now sits between the field note and the
  switcher row (28px, 16px on short screens), matching the desktop layout.

## 1.10.45

* Home (phone): the chips are a fixed two-row grid - pressure + wind on the
  first line, visibility on the second - so every station has the same height.
* Home (desktop): the reserved air now sits under the field note and above the
  switcher; the chips stay on one line.

## 1.10.44

* Home: the station switcher no longer jumps between stations. The temperature
  block, the chip rows and the field note each reserve their tallest variant, and
  the note is clamped to two lines.

## 1.10.43

* Home: the "Next up" panel now uses the same frosted glass as the metric chips
  (blur 14px, 7% white, hairline inset border), on desktop and Android.
* Cleanup: removed an invalid leftover `.forecast-panel::before` rule.

## 1.10.42

* Android: the WebView keeps its native overscroll, so a fling ends with the
  stretch / rubber band instead of a dead stop.
* CSS: `body` no longer sets `overscroll-behavior-y: contain`, which had
  disabled the page-level pull.

## 1.10.41

* Dialogs: the pinned bars now follow the planet-dossier pattern - the panel
  loses its top padding, the bar carries its own padding and fades into the
  content over 16px, so it no longer paints over the first card row or the AI box.
* Editor: the save row bleeds to the panel bottom, so no strip of content
  remains under it.

## 1.10.40

* Android: the dialog panel height now subtracts `--safe-top`, so the station
  list sits below the notification bar instead of overlapping it.

## 1.10.39

* Android: dialogs keep a minimum status-bar clearance even when the injected
  `--safe-top` is missing.

## 1.10.38

* Android: dialogs keep a minimum status-bar clearance even when the injected
  `--safe-top` is missing, so the station list no longer touches the
  notification bar.

## 1.10.37

* Editor: the pinned save row paints an opaque band above and below itself, so
  form fields no longer ghost through the gap or the panel padding.

## 1.10.36

* Dialogs: the pinned header + search block is now one opaque sticky panel that
  also covers the padding strip above it, so scrolled cards no longer peek out.
* Editor: the pinned title and the cancel/save row use an opaque background too.

## 1.10.35

* GPU scene: the star and red-giant discs now have limb darkening, granulation and
  a defined edge instead of a soft additive wash; both types also carry their own
  sun position and size.
* Dialogs: the observatory list keeps its title and search row pinned, and the
  body editor keeps its title and the cancel/save row pinned while scrolling.

## 1.10.34

* Android: the IME height is reported by the native shell (Android 15 ignores
  adjustResize in edge-to-edge), and dialogs are anchored to the visual viewport,
  so the last fields and the save row stay above the keyboard.
* Editor: focusing a field scrolls the panel, never the dialog box.

## 1.10.33

* Editor: the form stays inside the visible viewport when the keyboard opens, and
  the focused field is scrolled back into view (three timed passes).
* AI fill: the prompt now lists the real option values for icon / effect /
  terrain / orb, includes the atmosphere field and a type-aware `data` example;
  invalid select or colour values are skipped instead of blanking the field.
* Custom bodies: added the clear button next to the AI fill action.

## 1.10.32

* Custom bodies: added a body type (14 kinds from planet to quasar) with its own
  data fields and default scene, plus a clear button that resets the form.
* GPU scene: stars, red giants, white dwarfs, neutron stars / pulsars, black
  holes, quasars, nebulae and comets are now drawn by the scene shader.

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
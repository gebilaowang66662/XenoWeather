# XenoWeather changelog

## 1.10.235

* The planet dossier (行星影像 / 天体信息) and the observatory chooser
  (内置观测站 / 自定义天体) now use the same paged, collapsible side rail as
  settings. Only the active page is displayed; switching tabs replaces the
  content instead of stacking both pages in one scroll area.
* Each dialog keeps a fixed-height panel and scrolls only its inner content
  area, so the scrollbar is contained inside the panel and aligned with the
  settings dialog instead of extending past the modal.
* On desktop, the four window controls (fullscreen, minimize, maximize, close)
  are moved into the topmost open dialog so their hover hide/show behaviour
  works above the dialog and backdrop. They return to the top bar when the
  dialog closes.
* Regression checks: 120 (the old scroll-position assertions were replaced by
  page-visibility checks, plus a window-control relocation/reveal check).

## 1.10.234

* Station 3D viewer lighting now uses two generated equirectangular
  environment maps through PMREM (image-based lighting) and ACES Filmic tone
  mapping. The two presets are 太阳光 (side-lit warm sun and a dark space
  environment) and 棚拍 (neutral studio softboxes with a brighter frontal
  fill); the choice is saved in localStorage and switches both the environment
  and the lamp setup. The existing lighting simulation switch still selects
  side-lit versus evenly-lit inspection. The space-preview lighting is
  unchanged.
* 3D model picker layout: the filtered model tiles now wrap in a responsive
  four/seven-column grid instead of hiding in a horizontal rail, the picker
  hint is shorter, and the lighting presets use a compact segmented control
  under the simulation switch.
* 3D model zoom: the wheel/pinch zoom range now reaches a much closer
  close-up (previously it stopped at 0.55× the fitted distance). A per-model
  clearance limit keeps the camera just outside the model surface, so the
  closest view still fills the screen without crossing the geometry.
* Regression checks: 119 (environment maps and ACES presence, preset switch
  state/localStorage/exposure, extreme zoom, plus the existing lighting and
  model-picker checks).

## 1.10.233

* Viewing mode entry: the old top-bar / window-control eye is no longer a
  launch button. A 观赏模式 inline link now sits immediately to the right of
  the 行星档案 link in the hero, styled the same for phone and desktop. The
  eye buttons are kept only as the exit control while viewing.
* Desktop viewing drag: an invisible 48px strip at the top edge of the window
  is draggable during viewing, so the frameless window can be moved again while
  the viewing chrome itself is hidden. The window buttons and exit eye sit
  above the strip.
* 3D model imports: an imported GLB is now stored against the body whose picker
  imported it and is only offered in that body's rail (another body can still
  import its own copy). Previously imported models used by only one body are
  adopted automatically; the picker hint and import toast state the ownership.
* Regression checks: 115 (viewing entry placement, old-eye hiding, exit eye,
  desktop drag region, import ownership).

## 1.10.232

* Space preview: custom bodies no longer orbit the Sun on outer rings. They now
  sit in a separate field outside the solar system with only a faint field
  boundary, and the right-hand list labels the group as outside. The list also
  shows the 18 major solar-system bodies without a station model (4 dwarf
  planets and 14 large moons), with names and a scope note; small moons,
  asteroids and comets are not counted.
* Single-station 3D preview: the mode bar now has a 速度 button that opens a
  0–4× animation-speed slider (0 pauses). The setting drives the automatic
  spin and any built-in glTF model animation, is saved in localStorage and
  persists across stations. The six-button bar is compacted for 320px phones.
* Planet imagery 3D picker: generic and white model tiles are filtered to the
  body's type (rock for terrestrial bodies and moons, gas for gas and ice
  giants, ringed for Saturn; the Sun keeps only its own station model), so the
  rail no longer shows all six variants at once. Custom bodies use their
  selected body type, and an already-selected model stays visible.
* Regression checks: 111.

## 1.10.231

* The space preview no longer keeps the current station's ambient recording
  playing while it is open. Opening the preview fades out the source, and
  closing it resumes the selected sound for the current station. Selecting a
  body in the preview updates the station before the dialog closes, so the new
  station's sound choice is the one that resumes.
* In the single-station 3D view, the directional lighting now rotates with the
  model, so the illuminated side follows middle-mouse or two-finger rotation
  instead of staying fixed to the camera frame.
* Sorting observatories: while dragging a card past the top or bottom edge of
  the list, the list slowly auto-scrolls so off-screen cards remain reachable;
  the dragged card keeps following the pointer and reordering as it scrolls.
* Regression checks: 103 (space-preview entry from viewing, dialog visibility,
  pan/rotate/reset gesture mappings, station lighting following the model,
  ambient pause/resume, mode-bar buttons, credit fade, sorting auto-scroll).

## 1.10.230

* Space preview (M3) now opens from the viewing mode bar (2D / 3D / 光照 /
  重置 / 空间预览) instead of the home page. Closing the preview returns to
  viewing, and the preview dialog is no longer hidden by the viewing-mode
  dialog rule.
* M3 controls: single-finger or left-mouse drag pans; two-finger or
  middle-mouse drag rotates 360 degrees; wheel or pinch zooms; a reset button
  in the top-right recentres the view.
* The station 3D view uses the same mapping: left-mouse drag pans, middle-mouse
  drag rotates, one-finger drag on the planet pans, two-finger drag rotates,
  and wheel/pinch zooms. Empty-stage horizontal swipes still change stations.
  The viewing bar now has a 重置 button for the station 3D view.
* The bottom "银河背景" credit now fades together with the 2D / 3D / lighting
  buttons when the viewing chrome goes idle.
* Phone layout: the five-button viewing bar no longer wraps or squeezes its
  labels; the preview header/list respect the status-bar inset and the list
  follows the header height.
* Regression checks: 96 (viewing-mode M3 entry, dialog visibility, gesture
  mappings, reset buttons, credit fade).

## 1.10.229

* 3D lighting simulation: a shared switch (in the 3D picker, the space preview,
  and a "光照" quick toggle on the 3D viewing mode bar) lights the sun-facing
  side of models with a low ambient fill. Turn it off to inspect the whole
  model evenly. The choice is global and stored in xeno.lighting.sim.
* The 3D viewing stage now uses "The Milky Way panorama" (ESO/S. Brunier,
  CC BY 4.0, resized 3200 x 1600) as its backdrop, with a visible credit line.
* M3 space preview: a full-screen 3D solar-system overview. All 15 built-in
  bodies use their station GLBs (moons orbit their parent), custom stations sit
  on outer rings, and a right-hand category list (star / planets / dwarf
  planets / moons / custom) runs alongside drag and wheel/pinch orbit controls.
  Clicking a body in the scene or the list closes the preview and enters
  viewing for that station. On phones the list is collapsed by default and
  opens with the list button.
* Regression checks: 85 (space-preview scene/list/click, galaxy backdrop,
  shared lighting switch and 3D quick toggle, i18n).
* Phone layout: the space-preview header, list and HUD respect the status-bar
  and gesture insets, and the 3D backdrop credit now sits above the
  2D / 3D / lighting bar instead of being covered by it.

## 1.10.228

* Sound: the 声音 rail gained a global "播放环境声" master switch. Turning it
  off keeps every body's sound choice and the volume and mutes viewing mode.
* 行星影像 gained an "自动切换" setting: toggle + interval (5-600 s, quick
  15/30/60/120), stored in xeno.viewing.rotate (0 = off). The interval restarts
  after a station change. This is a timed switch; the ambient clip still loops.
* Custom 3D models: removed the 16 MB hard cap. Imports now ask for
  confirmation at 32 MB on phones / 64 MB on desktop, with a stronger warning at
  128 MB / 256 MB. Storage or parse failures still fail cleanly; there is no
  fixed file-size cap left (memory and browser storage are the real limits).
* Shared collapsible section rail: planet dossier (行星影像 / 天体信息),
  observatory chooser (内置观测站 / 自定义天体) and settings (the old top tab row
  moved into the rail, with 天气数据 first). Desktop shows a left rail that
  collapses to icons; screens up to 900 px use a sticky horizontal bar under the
  sticky header so the content width is not reduced. Clicking jumps with smooth
  scrolling (with an instant fallback), and the active item follows the scroll.
* The planet dossier now scrolls back to the top when stepping planets, keeping
  the rail in sync.
* Regression checks: 74 (ambient master switch, auto-advance, model size
  warnings, sidebars/jumps/collapse, timer switch).

## 1.10.227

* Built-in ambient recordings are now tied to their own bodies, like the 3D
  station models: Sun (Cassini flare radio), Earth (chorus), Mars (Perseverance
  wind), Jupiter (chorus), Saturn (kilometric radio), Io (Galileo plasma
  waves), Europa (Juno waves), Enceladus (Cassini ion cyclotron waves) and
  Titan (Huygens radar). Mercury, Venus, Moon, Uranus, Neptune and Pluto have no
  suitable public recording yet and show no built-in tile; custom uploads still
  work on every station. A leftover cross-body built-in choice from
  1.10.225/226 is ignored.
* Credits for all recordings are in assets/audio/README.txt (NASA / JPL-Caltech,
  NASA PDS, University of Iowa Space Audio CC BY 4.0, ESA for the Huygens
  radar).
* Regression checks: 59 (per-body picker mapping and shipped sound files).

## 1.10.226

* Ambient sound: leaving viewing mode now suspends the Web Audio context after
  the short fade, which releases the Android media stream and audio focus.
  Re-entering viewing resumes the context. 1.10.225 stopped the source but left
  the AAudio stream running.
* Regression checks: 56 (adds the audio-context suspension check).

## 1.10.225

* Ambient sound per station (M2). The dossier's image settings gained a
  "声音" section above the 3D picker: none, three bundled NASA / PDS
  recordings (Solar flare, Saturn radio, Huygens radar) and custom audio
  uploads. The choice is per station; the picker also stores a volume, and
  the old video-sound block is now labelled "视频声音".
* Viewing mode loops the selected sound through Web Audio: fade in on entry,
  fade out on exit, crossfade on a station change, pause when the app is
  hidden. Custom sounds are validated (MP3 / WAV / OGG, max 12MB) and kept in
  IndexedDB (xeno-sounds); built-in credits are in assets/audio/README.txt
  (NASA / ESA / JPL / University of Arizona, PDS Atmospheres Node).
* Regression checks: 55 (sound picker, selection and volume, playback start and
  stop, custom sound import/delete).

## 1.10.224

* Desktop custom-station editor: the season ("生效月份") cell now spans its
  row like it does on phones. With flex 0 0 auto and the two month selects
  using flex-basis 0, the selects collapsed to their arrow width and the month
  text was clipped on wide screens.
* Regression checks: 49 (adds the desktop season-row width).

## 1.10.223

* Earth and every other textured sphere were mirrored east-to-west: the map's
  left edge ended up on the right of the globe. The sphere UV now puts the
  map's central meridian in front of the camera with east running to the right
  (all station, generic and clay models rebuilt).
* Saturn looked static because its map is almost purely zonal: the model did
  spin, but no surface feature could show it. Its map (and the generic ringed
  map) gained a few faint white storm ovals and streaks so the rotation is
  visible; those details are artistic, not observations.
* Desktop: the top-bar unit / observatory / settings pills animate again. A
  viewing.css rule was replacing the pills' transition with the viewing fade,
  so the hover expand/collapse snapped; width, padding and gap transitions are
  kept alongside the fade now.
* Regression checks: 48 (adds the top-bar pill transition).

## 1.10.222

* One 3D model per built-in station (15 total): textured spheres built from
  NASA / Solar System Scope / Sketchfab CC BY 4.0 maps, Saturn with its rings.
  The 3D picker now starts with a tile labelled with the station's name.
* White ("clay") models: clay-rock, clay-gas and clay-ringed use grayscale
  detail maps multiplied by a tint. The tint follows the station's accent
  colour by default and can be overridden with a colour picker; it is stored
  per station in xeno.media. A 颜色 / 跟随强调色 row appears for those models.
* Mobile custom-station editor: the two season selects no longer overflow the
  dialog; they share the season row instead (the dialog's select width rule had
  out-ranked the season rule).
* Texture credits updated (NASA, Solar System Scope, Shady Tex, Nestaeric,
  CC BY 4.0); details in assets/models3d/README.txt.
* Regression checks grew to 47 (station models, textures, white-model tint).

## 1.10.221

* 3D planet models. The dossier's image picker gained a 3D section under the
  video link: none, three built-in models (rocky, gas, ringed) or a custom
  .glb import. The selection is per station (xeno.media); custom GLBs are
  stored in IndexedDB (16 MB cap) and listed for every station.
* Three.js + GLTFLoader are vendored (js/vendor/three-bundle.min.js, ~709 KB)
  and loaded on first use. Built-in models ship in assets/models3d; textures
  are Solar System Scope (CC BY 4.0), credited in the picker and README.
* Viewing mode: a floating 2D / 3D switch (auto-hides with the eye). In 3D a
  drag on the planet rotates the model, a swipe on the empty stage changes
  stations, the wheel / pinch zooms, a double-click resets, glTF animations
  loop and static models turn slowly. A station without a 3D model stays 2D.
  The 3D layer registers with XenoLayers.
* CSP now allows blob: connections so GLB-embedded textures can load.
* Android gesture navigation owns the extreme screen edges (Back), so the 3D
  viewer switches stations with a swipe on the empty space around the planet;
  the old edge swipe still works where the system passes the edge through.
* Regression suite grew from 30 to 41 checks (3D layer, model picker, hit test,
  custom GLB import/delete); tools/README.md documents the fixed test routine.

## 1.10.220

* Share code text is back (copy / paste to preview and import) without the QR
  code; JSON file export/import is unchanged.
* Weather tag editor reorganised into rows: custom icon sits beside the preset
  icon, description and detail share a row, particle/time/chance share a row,
  and the season range has its own row.

## 1.10.219

* Removed the QR code / share-code route: the share dialog now only exports and
  imports JSON files (import still previews bodies and handles name clashes).
* Viewing mode: the eye hides after 3 s and returns on a tap or mouse move, the
  page cannot scroll, the phone eye stays put, swiping left/right changes
  stations and the first entry shows a swipe hint.
* Dossier: every station gained an observation timeline (data in js/timeline.js).
* Weather tags can carry a custom icon (emoji or a small PNG/SVG) and a season
  (month window); the five scripted events are now built from the same tag
  shape, so events and station weather share one model.
* Schema v2: saved settings and custom stations carry a version and are migrated
  on read/import; js/schema.js owns the migrations.
* Tools: tools/regress.js + npm test run 28 headless checks; js/layers.js defines
  the visual-layer contract for the future 3D renderer; js/text.js is the single
  i18n helper for runtime UI; the weather icon map moved to js/icons.js.

## 1.10.202

* While dragging an ambilight slider the line under the video link field is gone:
  the sound switch and the ambilight block kept their top border even when their
  contents were hidden for tuning mode.

## 1.10.198

* The city search field is as tall as the API key field (44 px touch target), and
  the result list scrolls inside its own box (46 vh, touch-action: pan-y) so the
  rows below the fold are reachable on a phone.

## 1.10.180

* The console uninstaller leaves the folder before deleting it, so the folder
  itself is removed as well instead of being left behind empty.

## 1.10.179

* The console uninstaller now finishes the job: cmd needs CRLF, so the packaged
  script was one broken line, and the final folder removal retries for a few
  seconds while Windows releases the last handles.

## 1.10.178

* The uninstaller now runs in a visible console window and prints its progress:
  closing the app, deleting the program, deleting the data, deleting the folder.
  The in-app button launches the same script (keep/purge passed through), so both
  entry points behave identically.

## 1.10.177

* Restored the uninstall dialog handler: rewriting the startUninstall block had
  deleted runUninstallFlow and the data-dir IPC again, so the dialog entry point
  threw a ReferenceError while the scripted modes kept working.

## 1.10.176

* "Keep the data" no longer deletes the folder itself: it removes the program and
  leaves XenoWeatherData plus the uninstaller in place, while the full removal
  still takes everything.

## 1.10.175

* The uninstall cleanup waits for the app processes to exit and retries for up to
  thirty seconds, so the exe and its locked DLLs are actually removed.

## 1.10.174

* The uninstall cleanup actually runs: a plain child process is torn down when the
  Electron process exits, so the helper is now launched through cmd /c start and
  survives long enough to remove the folder.

## 1.10.173

* The uninstaller works: the helpers were defined inside installVideoCache(), so
  --uninstall threw "runUninstallFlow is not defined" and left the process
  running. Cleanup now runs as a detached PowerShell script with retries, because
  cmd.exe mangled the long quoted command and the DLLs stay locked for a moment.
* --uninstall=keep / --uninstall=purge run the removal without the dialog.

## 1.10.172

* Portable desktop build: the profile (settings, custom planets, imported images)
  lives in XenoWeatherData\ next to the executable, so nothing is written to
  AppData. The first start copies an existing %APPDATA%\XenoWeather profile and
  the newest sibling version folder, so upgrades keep the data.
* The package now ships uninstall.cmd / 卸载.cmd: it asks whether to keep the data
  and removes the program folder even though Windows cannot delete a running exe.
* Settings → About shows the data folder and offers the uninstaller.

## 1.10.171

* The location line keeps showing the saved position instead of "not set" on
  every start: the element is runtime-owned (`data-i18n-skip`) and the settings
  panel now renders it after the provider block, whose translation pass used to
  overwrite it.

## 1.10.170

* Fixed the AI fill-in writing only the weather tags: applying a preset still
  called the removed preset-chip helper, and the resulting ReferenceError aborted
  the rest of the import. The whole payload lands now.

## 1.10.169

* The AI fill-in accepts what chat models actually send back: fenced blocks,
  curly quotes, trailing commas, comments and a wrapper such as {"data": {...}}.
  A parse failure now says what went wrong instead of a generic message.

## 1.10.168

* A picture added to a dossier appears immediately: the object URL is created as
  soon as the blob is stored, instead of waiting for the asynchronous read-back.
  Videos never had the problem because their URL is created synchronously.

## 1.10.167

* A custom station tile now uses exactly the paint of the big destination cards
  (same --c1/--c2/--c3 gradient plus the top-right highlight), so the two always
  match.
* The blanket "every child above the scrim" rule broke the absolutely positioned
  top row in the selection layout; only the text is lifted now.

## 1.10.165

* The station tile gradient travels through a CSS variable as well as the inline
  shorthand, so selection mode keeps the colours instead of falling back to the
  flat base. Verified with a device screenshot in both modes.

## 1.10.164

* Verified on the device that the custom tile keeps its gradient in selection
  mode once the lifted colours and the base background are in place; only the
  check mark and the accent ring change.

## 1.10.162

* The tile gradient lifts a near-black sky colour until it is readable, so a
  station whose top colour is #000000 no longer renders as an empty black card.

## 1.10.161

* Custom station tiles no longer render as flat black when the station's sky
  colour is (near) black: the card gradient's first stop is lifted, while the
  scene keeps the colour the user picked.

## 1.10.159

* Station cards are no longer each promoted to their own compositing layer
  (console.css overrode the earlier attempt). Android runs out of compositor
  tiles with sixteen promoted cards, which is what blanked them mid-scroll.

## 1.10.158

* Ambilight on a station change is finally consistent: picture and glow appear
  together, the edge no longer grows and shrinks, and the sliders work again.

## 1.10.157

* The primed composition is consumed once, for the switch itself. Reusing it on
  every rebuild froze the glow, which is why only the master switch responded.

## 1.10.156

* Restored the prime call that the 1.10.154 cleanup removed by accident (the glow
  was arriving a beat after the picture), and re-upload the primed texture after
  layoutStage, which can clear the canvas.

## 1.10.155

* The exact composition is reused for the first frame instead of being computed
  twice; the second pass is what made the glow late.

## 1.10.154

* Cleanup after the ambilight investigation: the two ineffective switch-time
  helpers (is-switching transitions, early variable refresh) are reverted and the
  temporary probes are gone. Only the real fix from 1.10.153 remains.

## 1.10.153

* Fixed the ambilight "grows, then shrinks" on every station change: the still
  picture was primed with the live-frame options (200 px / 12 layers) and then
  replaced by the exact composition (420 px / 24 layers). Priming now uses the
  same options, so the first painted frame is already the final one.

## 1.10.152

* A station change no longer cross-fades the previous glow: the fade layer is a
  snapshot of the old picture, so its coverage made the edge look like it was
  sliding.

## 1.10.151

* The preview sheet is skipped when the exact composition is already primed;
  painting a full-bleed preview over it read as the glow shrinking.

## 1.10.150

* (reverted in 1.10.154) Refreshing the ambilight variables before the reveal.

## 1.10.149

* The wash no longer eases its transform: scale is geometry, easing it made the
  backdrop breathe.

## 1.10.148

* (reverted in 1.10.154) A switch-time class that disabled every transition.

## 1.10.147

* The dossier atmosphere rows fall back to a base colour when a station has no
  theme colours, so a custom card is never an empty tile.

## 1.10.146

* Android: the video-cache path line clears when the settings window closes.
* Android: planet cards no longer turn blank while scrolling (the GPU layer
  budget ran out with 15 gradient cards).

## 1.10.145

* New stations sort after every built-in again: appending to an empty order list
  had pushed them in front of the Sun.
* Android: "open folder" prints the cache path under the video-cache line and
  copies it, instead of doing nothing.

## 1.10.144

* Export feedback is a line of text above the custom-station hint.
* The dossier atmosphere colours use the per-gas element colours (fixed).

## 1.10.143

* Import can no longer shadow a built-in station: an imported id that collides
  with a built-in is re-keyed.

## 1.10.142

* Export feedback is a toast now; the in-dialog hint was painted behind the modal
  editor panel.
* Dossier atmosphere rows are coloured per gas with approximate CPK element
  colours (oxygen red, nitrogen blue, hydrogen off-white, sulphur yellow ...)
  instead of one accent colour.
* Import / export are bound when the app starts, so they work without opening the
  editor first.

## 1.10.140

* Import / export moved next to the Select button again; the export button only
  appears in selection mode and exports the ticked stations.
* Dossier atmosphere rows now use the scene accent for the names and the
  percentages as well; color-mix() was silently dropped by the WebView, which is
  why only the bars had changed.

## 1.10.136

* Custom station management is a selection mode now: press Select (formerly
  Manage), tick the stations you want, and the Export button appears with the
  count. Export writes only the ticked stations when there are any.
* Android can export: the JSON is written to Download/XenoWeather through a
  native bridge, because a WebView cannot download a blob.
* "Open folder" for the video cache asks the system file picker on Android
  instead of only showing the path.
* The unsaved-changes prompt is an in-app dialog instead of the system alert.
* Weather tags wrap more cleanly, with the label ellipsised and the numbers kept
  on one line.

## 1.10.135

* Custom stations can be exported to a JSON file and imported back; importing
  merges by id (new stations are added, known ones updated).
* Closing the editor with unsaved changes now asks before throwing them away.
* The weather tag row holds the "+ Add" chip: the tag editor only unfolds while
  adding or editing, and the commit button reads Update in edit mode.
* Weather presets moved inside that editor: a preset chip shows its weather glyph
  and fills description, detail and particle effect in one click.
* Tags show their weather icon, and the x is a full-height hit target instead of
  a tiny glyph.

## 1.10.134

* A station can carry several weather tags now. Pick an icon and type the text
  (or a detail line), press Add, and the entry becomes a tag; click a tag to edit
  it, click its x to remove it. The first tag is the current weather and drives
  the scene effect.
* Every weather entry stores label, icon, detail, particle effect, time window
  (all day / daytime / night / dawn / dusk) and a chance percentage.
* The 15-day forecast is weighted by those percentages instead of picking
  uniformly; the primary weather occupies its share of the pool, the rest split
  what is left.
* Old stations migrate automatically: their single condition becomes the first
  tag, and their secondary weather becomes the second.
* The AI prompt asks for a weather array and the result fills the tag list.

## 1.10.133

* The weather preset picker is a row of chips now: 30 weather presets and 25
  icon presets. A weather chip writes the description, icon, effect, detail and
  secondary weather; an icon chip only changes the icon, so a custom description
  can be typed next to it. The active chip is highlighted and typing a custom
  text clears it.

## 1.10.132

* The station editor has a weather preset picker: 30 sci-fi weather types
  (diamond rain, aurora tide, methane drizzle, rust storm, plasma rain,
  micrometeor rain ...) that fill the description, icon, particle effect, detail
  line and secondary weather in one go.
* Weather detail and secondary weather are editable now instead of being fixed
  defaults; the secondary one feeds the 15-day forecast.
* The AI fill-in prompt asks for the preset and both new weather fields.
* The ambilight panel starts folded every time a station's dossier is opened.

## 1.10.130

* Mobile video limit raised from 80 MB to 1 GB (desktop stays at 4 GB). Measured
  on a real phone: IndexedDB writes at ~147 MB/s against a 10 GB quota, so a
  1 GB import takes about seven seconds.
* Imports over 200 MB now show a timed notice ("importing, please wait …
  512.0 MB · 3s") - IndexedDB reports no progress, so a large copy used to look
  like a freeze. The same notice covers the desktop media-cache copy.
* The IndexedDB fallback keeps its own ceiling: 1 GB on Android (where it is the
  normal path) and 80 MB on desktop (where it is only a last resort).

## 1.10.129

* The video-cache line showed the raw placeholders ("video cache {size}
  ({count} files)"): the local translation helper accepted only a fallback
  string and swallowed the variables.
* About gained a feedback block: e-mail, QQ and GitHub links.

## 1.10.128

* Sponsor panel reworked: an early-access line sits under the intro, the old
  "sponsoring unlocks nothing" note and the long Xianyu sentence are gone, and
  every card caption now reads "sponsors get the next version early".
* Xianyu added as a third sponsor card with its QR code, plus an icon and the
  same early-access note in the About panel.

## 1.10.127

* Custom observation stations no longer show Chinese alert text in English
  mode ("Custom observation notice / data comes from your local custom
  settings").
* A station change waits for the new picture to finish decoding before the
  stage is revealed, which removes the black flash behind the photo.

## 1.10.126

* Still pictures have their glow composed BEFORE they are revealed, so the swap
  lands on a finished texture instead of a black edge.
* Videos and animated pictures keep the previous glow and cross-fade it out when
  the first real frame arrives; the accent-colour placeholder is gone.

## 1.10.125

* A reveal-time preview is painted instead of blanking the canvas, and the GL
  surface is restored as soon as a real texture lands.

## 1.10.124

* Tuning a video on a phone is finally live: dragging a slider fires touchmove,
  which the scroll guard treated as a scroll and froze the glow for the whole
  drag.
* Live frames (video, animated pictures) compose on a smaller canvas with fewer
  layers; the default refresh rate went from 8 to 15 fps.

## 1.10.123

* Scrolling no longer makes the backdrop twitch: touch, wheel and fling arm the
  pause, and whole-wash rebuilds wait until the gesture settles.

## 1.10.122

* Diagnostic build, same as 1.10.120, with the cost probe wired to the live wash.

## 1.10.121

* Live-frame compositions trimmed to 200 px / 12 layers on phones and 460 px /
  20 layers on desktop; a 420 px stack cost ~130 ms per frame on a phone.

## 1.10.120

* Diagnostic build: the compose cost is published so the live refresh rate can
  be tuned against real measurements.

## 1.10.119

* The video glow is driven by decoded frames (`requestVideoFrameCallback`)
  instead of a fixed 125 ms timer, and the effective rate is the requested rate
  or the measured compose cost, whichever is slower.

## 1.10.118

* Desktop videos larger than 20 MB are imported into the portable media-cache
  (hard link when on the same volume, copy otherwise), so they travel with the
  application folder instead of pointing at a path that may move.
* Brightness, saturation, noise and the master switch now hit the shader
  uniforms directly instead of waiting for a recompose.

## 1.10.117

* Desktop video limit raised from 80 MB to 4 GB: the desktop already referenced
  the picked file on disk, so the old cap was the only obstacle. Error messages
  are now platform-aware.

## 1.10.116

* A station change blanks the previous glow immediately and starts the animated
  decoder at once; a cheap compose runs on the next frame instead of waiting for
  an idle callback, and the decoder clock is anchored to the picture.

## 1.10.115

* Diagnostic build: the animated decoder exposes its state for tooling.

## 1.10.114

* The animated decoder survives a ticker restart, so a setting change no longer
  replays the animation from its first frame, out of step with the picture.

## 1.10.113

* The scroll pause listens to touch and wheel gestures as well: Android throttles
  scroll events during a flick, so a scroll-only listener never heard them.

## 1.10.112

* Animated glow decoding runs on an absolute clock: a chain of timeouts
  accumulated the decode cost and could fall seconds behind.
* A scroll pause keeps the glow from composing while the page moves.

## 1.10.111

* Animated pictures repaint the glow when a decoded frame lands instead of on a
  fixed slow timer, which is what made it trail the picture.

## 1.10.110

* Animated pictures get a real ambilight: the GIF/WebP frames are decoded with
  `ImageDecoder` (the canvas `drawImage` of an animated `<img>` returns only the
  first frame on both Chromium and the Android WebView), sampled into a small
  canvas at the file's own timing.

## 1.10.109

* The live glow keeps running while the dossier is open - that panel is exactly
  where the result is judged - and still pauses for other dialogs.

## 1.10.108

* Frame-rate slider reaches 60 fps (the interval floor was 33 ms).
* Slider readouts update before the recompose runs, so the number no longer
  waits for a 100 ms compose.
* The ambilight panel stays expanded when the picker is rebuilt (video start and
  stop used to fold it back up).

## 1.10.107

* The preview and the exact composition cross-fade over 180 ms instead of
  swapping in a single frame.
* A compose under 8 ms (cache hit) skips the preview, and the frame-rate readout
  shows "fps" from the first render instead of a percentage.

## 1.10.106

* Animated pictures use the GPU ambilight path and are refreshed from the live
  image.

## 1.10.105

* Blur no longer saturates: the downscale factor was capped at 14, so every
  radius past ~31 px produced the same picture.
* Spread and edge stopped responding until a restart because the layer budget
  decayed and never reset, and because the composition cache did not include it
  and kept serving the degraded canvas.
* New quality settings: frame rate for the video glow and a resolution slider
  for the composition and GPU canvas.

## 1.10.104

* The provider-switch hint, the "prompt copied" hint and the failure reason are
  translated.

## 1.10.103

* Weather tab finished in English: the API key and host placeholders, the
  "needs no key" note and the provider descriptions.

## 1.10.89 - 1.10.102

* Full English pass: station editor hints, options and placeholders, settings
  panels (cache, providers, status lines, token, my location, proxy), the
  observatory/toolbar labels ("Sites") and the scene labels (薄云, 弱风).
* Video ambilight sliders work while a video plays: the live ticker used to
  overwrite the composed texture with a plain colour field.
* Layer count capped (240 -> 48, 24 on phones) with step compensation, which
  made the sliders responsive again.
* Sound and volume controls hide while a slider is being dragged.
* A video's letterbox crop no longer leaks onto the next station's picture.
* The build script also drops the source archive into dist.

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

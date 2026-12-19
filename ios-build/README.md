# XenoWeather for iOS

Open [XenoWeather.xcodeproj](XenoWeather.xcodeproj) in Xcode, select an iPhone or iPad simulator and press **⌘R**. The minimum deployment target is iOS 16. A simulator build requires no signing team. For a physical device, select your team under **Signing & Capabilities** and use a bundle ID registered to that team. Keep personal signing settings out of the shared project.

## Architecture

SwiftUI hosts a WKWebView. The **Bundle Web** build phase copies the root entry point and the css, js and assets folders into the application's Web directory. There is no staging copy or JavaScript build step. Keep the target marketing version in sync with the upstream release when preparing a build.

- The local main frame alone can use the native bridge. WebKit file access is scoped to Web. User-activated HTTPS links open outside the app.
- The weather bridge accepts only the supported providers' HTTPS endpoints. It uses an ephemeral URLSession, rejects redirects and does not accept custom proxy URLs. The shared settings store persists provider keys and the selected place in WebKit local storage. These values are not in Keychain.
- Location is requested only by the location button. The selected weather provider receives coordinates when real weather is enabled. City search works without location permission.
- Direct HTTPS videos with a video MIME type can be imported after confirmation. Downloads are limited to 80 MiB and do not follow redirects or resume across launches. The existing IndexedDB media store owns the imported file. Remove it from the station's media picker. Desktop cache-folder controls are hidden on iOS.

## Verification

Run the following from the repository root on macOS with Xcode installed.

```sh
ios-build/Tests/check.sh
xcodebuild -project ios-build/XenoWeather.xcodeproj -scheme XenoWeather \
  -configuration Release -destination 'generic/platform=iOS' \
  -derivedDataPath ios-build/DerivedData CODE_SIGNING_ALLOWED=NO build
```

The first command builds for the simulator, compares packaged resources with the repository, checks the Swift weather endpoint policy, and runs the JavaScriptCore tests with mocked WebKit messages. The second checks an unsigned device build. Neither command installs the app or requires live API keys.

Before distribution, test on a physical device. Check station switching, forecast charts, the editor keyboard, persistence after relaunch, and the layout around the camera cutout. On Earth, test city search, denied and granted location, live weather and offline fallback. Import a short HTTPS MP4, cancel a second import, relaunch, and delete the saved video. Verify signing and the release version with the maintainer.

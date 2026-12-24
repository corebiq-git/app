# CM Calc Pro

**Powered by COREBIQ**

CM Calc Pro is an offline Android calculator with a standard keypad, memory controls, a copy button, and a local history of the last 100 completed calculations. The Business tab calculates GST-inclusive and GST-exclusive amounts, discounts, markups, and selling prices at a target gross margin.

## Build

1. Clone the COREBIQ app repository and open `tools/calculator/android` in Android Studio with JDK 17 or newer. The build packages the web calculator and the repository’s shared CSS, fonts, and brand assets for offline operation.
2. Install Android SDK Platform 36 and Build Tools 36.0.0. The app runs on Android 8.0 (API 26) and later.
3. Run `./gradlew :app:assembleDebug :app:bundleRelease` or use `gradlew.bat` on Windows.

The debug APK is written to `app/build/outputs/apk/debug/app-debug.apk`. The unsigned Play bundle is written to `app/build/outputs/bundle/release/app-release.aab` and uses application ID `com.corebiq.calciq`. Sign the bundle with the upload key for CM Calc Pro before submitting it in Play Console. The debug APK uses application ID `com.corebiq.calciq.debug`.

## Calculation and storage

- The Standard tab uses multiplication and division precedence. For example, `200 + 10%` gives `220`. Results are rounded to a maximum of 16 decimal places after evaluation.
- The Business tab uses the rate entered by the user. It rounds the final amount to two decimal places and calculates the displayed difference from that rounded amount. A target gross margin is profit divided by the selling price.
- Memory, history, and the current calculation are stored on the device. The app requires no network permission.

The Android build packages `/css/app.css` and `/css/index.css`, along with the shared COREBIQ logos. The calculator uses JSBI for arithmetic across Android WebView versions. Its license is in `tools/calculator/vendor`. Font licenses are in `tools/calculator/fonts`.

# CM Browser Pro

An Android browser project styled from the supplied CM logo and browser home-screen reference. The app uses Android System WebView for web pages and a custom mobile home screen.

The interface uses a Gemini-inspired dark Material 3 palette, Google Sans / Inter / Roboto typography, charcoal tonal surfaces, pale blue accents, monochrome browser controls, and a custom CM launcher icon.

## Included features

- Google search by default, with Bing and DuckDuckGo selectable in the menu
- Address and search bar with voice input through Android speech recognition
- Multiple tabs, including private tabs
- Quick links for YouTube, Dribbble, Pinterest, Behance, Instagram, and Facebook
- User-added home-screen shortcuts
- On-device bookmarks, recent history, and a reading list
- Reader view, find-in-page, page sharing, desktop-site toggle, file upload, and downloads
- Clear browsing data action and Android WebView Safe Browsing support
- Open supported HTTP and HTTPS links from other Android apps

## Privacy behavior

Bookmarks, history, and the reading list are stored in app preferences on the device. Private tabs are excluded from CM Browser Pro history and use no-cache WebView settings with site storage disabled. Android WebView does not provide a separate cookie jar per WebView, so private tabs can still use existing site cookies; websites can also identify visits. The app explains this in its browser information screen.

## Build the APK

The latest debug APK is published as a direct download: https://github.com/corebiq-git/app/releases/download/cm-browser-pro-v1.0.2/CM-Browser-Pro-v1.0.2.apk

Open the `CM-Browser-Pro` folder in Android Studio, install Android SDK Platform 36, and sync the project. The project uses Android Gradle Plugin 9.5.3 and Java 17; this plugin line requires Gradle 9.6.0 and Build Tools 36.0.0. The official Android Gradle Plugin release notes list the current compatibility requirements: https://developer.android.com/build/releases/agp-9-5-0-release-notes. Then choose **Build > Build Bundle(s) / APK(s) > Build APK(s)**. Android Studio places the debug APK at:

```text
app/build/outputs/apk/debug/app-debug.apk
```

For release distribution, use **Build > Generate Signed Bundle / APK** and sign with a keystore that you control. Do not share a private signing key.

The `corebiq-git/app` repository includes a root-level GitHub Actions workflow that builds this project's debug APK on pushes to `codex/cm-browser-pro-apk-20261208`, uploads it as the `CM-Browser-Pro-debug` workflow artifact, and publishes it as a GitHub release download.

## Project layout

```text
app/src/main/AndroidManifest.xml
app/src/main/java/com/corebiq/cmbrowserpro/MainActivity.java
app/src/main/assets/home.html
app/src/main/res/
```

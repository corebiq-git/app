# TASKY · Powered by COREBIQ

TASKY is a native Android productivity app for tasks, reminders, written notes, voice recordings and photos. The interface uses the supplied TASKY artwork and the gold-and-charcoal capture icon style.

## Install and run

- Android 8.0 or later is supported. The production package is `com.corebiq.tasky` and targets Android 16, API level 36.
- After building, open `app/build/outputs/apk/debug/app-debug.apk` on Android or run `adb install -r app/build/outputs/apk/debug/app-debug.apk`. This APK uses the test package `com.corebiq.tasky.debug`. The Play version uses the production package and has separate data.
- Capture a task, voice note, written note or photo from Home. Use Planner to filter by day or status and Notes to find saved notes. Entries are stored in an on-device SQLite database with private attachments.
- The top bar and search field stay visible as you scroll Home, Planner and Notes.
- In the top-right menu, tap **More tools from COREBIQ → Visit us** to open [corebiq.com](https://corebiq.com) in your browser.
- The first scheduled reminder prompts for notification access where Android requires it. Reminder times are approximate and may be delayed by Android. Reminders are restored after a device reboot or an app update while the scheduled time is still in the future.

## Build from source

Install JDK 17 or 21, Android SDK Platform 36, and Android SDK Build-Tools 36.0.0. Open this folder in Android Studio, or set `ANDROID_HOME` to the SDK path and use the included Gradle wrapper.

```sh
./gradlew :app:assembleDebug :app:bundleRelease :app:lintRelease
```

On Windows, use `gradlew.bat`. The debug APK is written to `app/build/outputs/apk/debug/` and the unsigned release bundle to `app/build/outputs/bundle/release/`.

## Publish to Google Play

1. Confirm that `com.corebiq.tasky` is available or already belongs to your Play Console app. Change it before the first release if necessary.
2. To sign the release in Android Studio, use **Build → Generate Signed App Bundle or APK → Android App Bundle**, select the release variant, and sign with COREBIQ’s Play upload key. You can also sign the generated unsigned bundle with the JDK:

   ```sh
   jarsigner -keystore /path/to/upload-key.jks \
     -signedjar TASKY-1.0.2-release.aab app/build/outputs/bundle/release/app-release.aab upload
   jarsigner -verify TASKY-1.0.2-release.aab
   ```

   Replace `upload` with the keystore alias. Keep the keystore and passwords outside the project.
3. Host `release/privacy-policy.html` at a public HTTPS URL. Enter that URL, the COREBIQ support contact, and store metadata in Play Console. Use the listing text, icon and feature graphic in `release/`. The in-app policy is under the top-right menu.
4. Complete the Play Console declarations for the version you ship. This build stores tasks, photos and voice recordings on-device and has no network permission, tracking SDKs, account or ads.
5. Upload the signed bundle to an internal test release, verify reminders, voice and camera on physical Android devices, and complete any account-specific testing requirements before promoting it to production.

[Google Play target API requirements](https://developer.android.com/google/play/requirements/target-sdk)  
[Google Play app signing](https://developer.android.com/studio/publish/app-signing)  
[Google Play User Data policy](https://support.google.com/googleplay/android-developer/answer/10144311)

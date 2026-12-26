# CM Contact Pro 1.0

[Web app](https://app.corebiq.com/tools/contacts/) · [Test APK](https://app.corebiq.com/tools/contacts/CM-Contact-Pro.apk)

The Android 8+ app stores contacts in private preferences and imports individual phone numbers with the Android picker. The web version uses local storage on app.corebiq.com. The lists are separate. Clearing browser data or uninstalling the app removes the corresponding list. Calls open the dialler and WhatsApp links open a chat.

APK SHA-256: f53b9b7307075c26b6bd316b83074cf4cc9ff7c70d95323283f92d4eaa6dc0b6

For a local test build, run `SDK=/path/to/sdk bash build.sh` from android with Java 21, zip, ecj.jar under SDK, Android 35 platform under SDK/android-35 and build tools 35 under SDK/android-15. A fresh local test key cannot update the published test build in place. Keep signing keys out of Git.

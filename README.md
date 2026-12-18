# VYORA Android

Native Android music player for automatically discovering music stored on the device.

## Current implementation
- Requests Android audio-library permission.
- Scans the device audio MediaStore automatically; no per-song file picker.
- Reads available file names and durations, with a filename-based artist/title fallback.
- Searches the local library and refreshes when the app returns to foreground.
- Plays local content URIs with background playback and lock-screen media controls.
- Local music is not uploaded.

## Build
The `native-android` branch includes a GitHub Actions workflow to produce an Android debug APK. The native app is separate from the existing VYORA web preview while native functionality is validated.

## Known limitation
This first native milestone uses Android's indexed audio library. Accurate embedded artist/album tags and artwork need a richer native MediaStore metadata pass and validation on a physical Android device.

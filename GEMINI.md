# GEMINI.md — VYORA7

## Project identity
VYORA7 is a native Android music-player project. The native app lives on the `native-android` branch and uses Expo / React Native. This trial branch is based on that native implementation.

## Working rules
- Inspect relevant files and existing behavior before editing.
- Keep changes focused, small, and reversible.
- Preserve local-first music-library behavior and background playback.
- Do not add manual song-import steps when the existing Android media-library scan can discover files automatically.
- Do not route playback through YouTube. Search integrations, if present, must remain separate from local-file playback.
- Do not upload local audio, personal media metadata, credentials, or device data to external services without explicit approval.
- Never commit secrets, API keys, signing credentials, or access tokens.
- Do not modify payment, account, or unrelated infrastructure; this is a music-player project.
- Work only on the current `nvidia-agent-skills` trial branch. Do not switch to or modify `main`, `development`, or `native-android`.
- Do not deploy, publish, release an APK, or merge branches without separate explicit approval.
- Explain risks and ask before adding a new permission, external service, paid API, or data-collection behavior.

## Verification
- Read the package scripts before choosing checks.
- Run the narrowest relevant lint, type-check, and test commands available.
- For Android/native behavior, distinguish static code review from a real device/emulator test; never claim device verification unless it was actually run.
- Summarize changed files, checks run, failures, and remaining risks.

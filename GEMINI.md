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


## Gemini CLI multi-agent team

Project-level specialists are defined in `.gemini/agents/`:
- `codebase-auditor`: read-only architecture and root-cause investigation.
- `android-audio-specialist`: Android media discovery and background playback.
- `ui-ux-specialist`: music-player UI, search, accessibility, and mobile usability.
- `test-build-specialist`: type checks, Expo validation, CI, and Android build diagnosis.
- `privacy-security-reviewer`: read-only privacy, permissions, dependency, and secret review.

Orchestration rules:
- The primary Gemini CLI session is the project manager. It owns the plan, assigns one bounded task at a time, checks evidence, and integrates results.
- Run read-only investigations in parallel only when they do not depend on each other.
- Do not run two agents that can edit the same files at the same time. Use sequential edits and review the diff after each task.
- Require each specialist to return: findings, exact files touched (if any), checks run, results, unresolved risks, and recommended next step.
- The manager must independently review changes and run the relevant checks before accepting them.
- Keep all work on `nvidia-agent-skills`. Never modify `main`, `development`, or `native-android`.
- No commits, pushes, merges, deployments, releases, real signing, or secret use without separate explicit approval.
- Do not claim an agent ran unless Gemini CLI actually discovers and invokes it.

To load or refresh the project agents in Gemini CLI, run `/agents reload`, then `/agents list`.

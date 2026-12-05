# Expo SDK 55 → 57 → 58 upgrade

Objective: take Greeb Transcript from SDK 54 to SDK 58 with the same verified flow used for 54.
Branch: `chore/upgrade-expo-sdk-58`. Delivery: single PR to `develop`, one work-unit commit per checkpoint.
Checks: `npx expo-doctor@latest`, `npx tsc --noEmit`, `gradlew assembleDebug -PreactNativeArchitectures=arm64-v8a`, on-device smoke test.

## Specs

- **S1** Route is 54 → 55 → 57 → 58. Skip SDK 56. Evidence: `.agents/skills/expo-upgrade/SKILL.md:29`
  — "skip SDK 56 and upgrade directly to SDK 57. Don't use `expo@57.0.8` or below", because
  SDK 55 + Hermes V1, all SDK 56, and SDK 57 before `expo@57.0.9` have a Hermes V1 memory
  regression that hits apps importing `react-native-worklets`/`react-native-reanimated` — this
  app imports both.
- **S2** Same verified flow per checkpoint: bump deps → `expo-doctor` → `tsc --noEmit` →
  `expo prebuild -p android` → native build → on-device smoke test → commit → tag.
  (User: "replicar este flujo".)
- **S3** Keep `android/` tracked, but run `expo prebuild -p android --clean`. Corrected
  2026-12-04: every native difference previously assumed "manual" is config-driven and
  regenerates identically — `android.permissions` → `app.json`, `READ_MEDIA_*` → `expo-media-library`,
  `Vosk_models` → `react-native-vosk`, `versionName` → `app.json version`, scheme filters →
  `app.json scheme`, splashscreen registration → `expo-splash-screen`, transparent status/nav bars →
  `expo-splash-screen` + edge-to-edge. A non-clean prebuild does **not** migrate Kotlin/Gradle
  templates, which is exactly what broke the SDK 55 build (stale `ReactNativeHostWrapper`).
- **S4** Remove the app.json fields SDK 55 deleted from the schema: `newArchEnabled` (top level
  and `android`), and `edgeToEdgeEnabled`. New Architecture is mandatory from 55 and
  edge-to-edge is mandatory on Android 16+. Leaving them may fail `prebuild`.
- **S5** From SDK 55 every `expo-*` package uses the SDK major as its own major (e.g.
  `expo-camera@^55.0.0`). Version numbers changing wholesale is expected, not drift.
- **S6** Stop on error: an unresolved `expo-doctor` or `tsc --noEmit` error blocks the next step.
  Stop and ask before any complex native breaking change.
- **S7** No phase starts with a dirty `git status`. One atomic commit per verified checkpoint and
  a `checkpoint-sdk-NN` tag only after the device smoke test passes.
- **S8** `react-native-vosk@2.2.0` must still link under New Architecture and transcribe at every
  checkpoint. If it breaks, STOP and ask; the `feature/whisper-migration` branch is an escape
  hatch, but switching engines is a product decision.
- **S9** Per checkpoint the device smoke test covers: Vosk transcript, `expo-speech-recognition`
  transcript, and history write + read after restart.
- **S10** Repo conventions: `pnpm` 11.18.0, code comments in Spanish, no AI attribution in commits,
  commit messages via `git commit -F <file>` because the shell mangles quotes.

Verified version map (api.expo.dev, 2026-12-03):

| SDK | expo | react-native | react |
|-----|------|--------------|-------|
| 54 (current) | 54.0.38 | 0.81.5 | 19.1.0 |
| 55 | 55.0.32 | 0.83.10 | 19.2.0 |
| 57 | 57.0.34 | 0.86.3 | 19.2.3 |
| 58 | 58.1.1 | 0.88.1 | 19.3.0 |

## Tasks

| ID | Task | Specs | Route | Status |
|----|------|-------|-------|--------|
| T1 | SDK 55: bump deps, fix app.json schema, bump expo-speech-recognition to ^3.1.3 | S1,S4,S5,S10 | inline | done |
| T2 | SDK 55: expo-doctor + tsc clean | S6 | inline | done |
| T3 | SDK 55: prebuild android `--clean`, review native diff | S3 | inline | done |
| T4 | SDK 55: native build arm64-v8a | S8 | inline | in-progress (attempt 2) |
| T5 | SDK 55: device smoke test (Vosk, expo engine, history) | S9 | inline | pending |
| T6 | SDK 55: commit + tag `checkpoint-sdk-55` | S7 | inline | pending |
| T7 | SDK 57: bump deps + expo-speech-recognition ^57, doctor, tsc | S1,S5,S6 | inline | pending |
| T8 | SDK 57: prebuild android, review diff | S3 | inline | pending |
| T9 | SDK 57: native build + device smoke test | S8,S9 | inline | pending |
| T10 | SDK 57: commit + tag `checkpoint-sdk-57` | S7 | inline | pending |
| T11 | SDK 58: bump deps + expo-speech-recognition ^58, doctor, tsc | S2,S5,S6 | inline | pending |
| T12 | SDK 58: prebuild android, review diff | S3 | inline | pending |
| T13 | SDK 58: native build + device smoke test | S8,S9 | inline | pending |
| T14 | SDK 58: commit + tag `checkpoint-sdk-58` | S7 | inline | pending |
| T15 | Final report; PR stays a user decision | S7 | inline | pending |

## Log

**L1 — 2026-12-03 (user, verbatim).** "Podemos seguír replicando este flujo hasta llegar a la sdk 58? Como se indica en la rama"

**L2 — prior state.** SDK 54 complete and tagged `checkpoint-sdk-54` at `7dac1fe`. That included
the double-`loadModel` race fix and a device smoke test proving both engines transcribe real
Spanish. `android/` is tracked; `ios/` does not exist (Android-only on this machine).

**L3 — research (2026-12-03).** `npm view expo dist-tags` → `latest` = 58.1.1, so SDK 58 exists and
is current; the branch name is achievable. Route decided as 55 → 57 → 58 per S1: skipping 56 is
the documented path, not a shortcut. SDK 55 removes `newArchEnabled` and `edgeToEdgeEnabled` from
`app.json`, and drops Legacy Architecture entirely. No deprecated APIs were found in use
(`experimentalBlurMethod`, clipboard listeners, `removeSubscription`, `expo-av`, `expo-video`:
zero matches). `expo-speech-recognition` has no API changes in 57/58 per its release notes; the
SDK 55 build is `3.1.3`. `pnpm-workspace.yaml` still carries a stale
`postinstall-postinstall: set this to true or false` line from the SDK 54 cleanup — remove it.

**L4 — 2026-12-04, T1–T3 done.** SDK 55 deps installed (34 packages + `@types/react@~19.2.10`,
`eslint-config-expo@~55.0.1`); `app.json` schema cleanup; `expo-speech-recognition@^3.1.3`;
`pnpm-workspace.yaml` cleaned. `expo-doctor` 19/20 — only the pre-existing non-CNG warning
(`android/` tracked with native config in `app.json`). `tsc --noEmit` clean.

**L5 — 2026-12-04, first native build failed (root cause).** `assembleDebug` failed after 31m27s
at `:app:compileDebugKotlin`: `Unresolved reference 'ReactNativeHostWrapper'` in
`MainApplication.kt:17,21,41`. Cause: the incremental (non-clean) prebuild only rewrote
`styles.xml`; it cannot migrate Kotlin/Gradle templates. SDK 55 / RN 0.83 replaced
`ReactNativeHostWrapper` with `ExpoReactHostFactory` and added
`BuildConfig.REACT_NATIVE_RELEASE_LEVEL`.

**L6 — 2026-12-04, corrected approach.** S3 was wrong: the assumed manual edits are all
config-driven (verified against `app.json` + plugins). Backed up `android/` to
`%TEMP%\opencode\android-sdk54-bak`, ran `expo prebuild -p android --clean --no-install`, and
confirmed the fresh tree preserves `READ_MEDIA_*`, `CAMERA`, `RECORD_AUDIO`,
`requestLegacyExternalStorage`, `Vosk_models`, `versionName 1.0.3`, scheme filters, splashscreen
registration, transparent bars, `namespace`/`applicationId`. The regenerated diff is the real
SDK 55 migration: `MainApplication.kt` → `ExpoReactHostFactory`, Gradle wrapper 8.13 → 9.0.0,
root `build.gradle` drops the obsolete `reactNativeAndroidDir` maven block, `app/build.gradle`
uses `hermes-compiler` + `enableMinifyInReleaseBuilds`, and a new `debugOptimized` variant.

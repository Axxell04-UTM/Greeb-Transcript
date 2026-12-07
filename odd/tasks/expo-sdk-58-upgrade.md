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
- **S11** App version is `1.1.0` with Android `versionCode 2`, kept consistent across `app.json`
  (`version` and `android.versionCode`), `package.json` (`version`), and the generated
  `android/app/build.gradle` (`versionCode`/`versionName`). Requested 2026-12-07 after the branch
  was already pushed.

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
| T4 | SDK 55: native build arm64-v8a | S8 | inline | done (20m49s) |
| T5 | SDK 55: device smoke test (Vosk, expo engine, history) | S9 | inline | done |
| T6 | SDK 55: commit + tag `checkpoint-sdk-55` | S7 | inline | done (`ac2b172`) |
| T7 | SDK 57: bump deps + expo-speech-recognition ^57, doctor, tsc | S1,S5,S6 | inline | done |
| T8 | SDK 57: prebuild android, review diff | S3 | inline | done |
| T9 | SDK 57: native build + device smoke test | S8,S9 | inline | done (1h11m34s) |
| T10 | SDK 57: commit + tag `checkpoint-sdk-57` | S7 | inline | done |
| T11 | SDK 58: bump deps + expo-speech-recognition ^58, doctor, tsc | S2,S5,S6 | inline | done |
| T12 | SDK 58: prebuild android, review diff | S3 | inline | done |
| T13 | SDK 58: native build + device smoke test | S8,S9 | inline | done (18m18s) |
| T14 | SDK 58: commit + tag `checkpoint-sdk-58` | S7 | inline | done (tag `checkpoint-sdk-58`) |
| T15 | Final report; PR stays a user decision | S7 | inline | done |
| T16 | Bump app version to 1.1.0 + Android versionCode 2 | S11 | inline | done |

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

**L7 — 2026-12-05, SDK 55 checkpoint closed.** Build succeeded in 20m49s. Device smoke test
passed: Vosk transcribed "hola hola" and "uno dos tres cuatro cinco", `expo-speech-recognition`
transcribed, and history was written and re-read (`1796450612394.json`). Committed as `ac2b172`
and tagged `checkpoint-sdk-55`. Note: a stray `new)` file appeared in the repo root from a broken
`echo ... -> ...` redirect in a temp `.bat`; deleted before committing.

**L8 — 2026-12-05, pnpm rename bug on Windows.** `npx expo install expo@^57.0.0` failed twice with
`ERR_PNPM_ENOENT` on `node_modules/expo-constants_tmp_<pid>_3`, leaving `node_modules/expo` deleted
and the lockfile half-written. Root cause: pnpm 11.18.0 with `nodeLinker: hoisted` renames an
existing package directory and a Windows file lock makes the rename/scandir fail. Fix: set
`package.json` `expo` to `~57.0.0`, delete `node_modules`, and run a clean
`pnpm install --no-frozen-lockfile` (no old dir to rename). Server restarts cancelled the install
twice mid-run; pnpm is idempotent, so re-running resumed it.

**L9 — 2026-12-05, SDK 57 deps.** `expo install --fix` aligned 35 packages: `expo ~57.0.34`,
`react-native 0.86.3`, `react 19.2.3`, all `expo-*` at 57, `react-native-reanimated 4.5.1`,
`react-native-worklets 0.10.1`, `typescript ~6.0.3`. It also added the `expo-status-bar` config
plugin. `expo-speech-recognition` has no `sdk-57` npm dist-tag, but its v57.0.0 release notes say
"Official support for Expo SDK 57 (React Native 0.86). Install `expo-speech-recognition@^57.0.0`"
— installed `^57.0.0` (resolved 57.0.0). `expo-doctor` 20/21 (same non-CNG warning), `tsc` clean.

**L10 — 2026-12-05, SDK 57 native diff.** `prebuild --clean` changed only: Gradle wrapper
9.0.0 → 9.3.1, `.gitignore` adds `app/src/main/java/inline/`, manifest adds
`ENABLE_BSDIFF_PATCH_SUPPORT` and the `assetsPaths` configChange, `gradle.properties` adds
`expo.inlineModules.watchedDirectories=[]`, and icon/splash assets regenerated. `MainApplication`
and `MainActivity` unchanged from SDK 55. Nothing intentional lost.

**L11 — 2026-12-05, SDK 57 checkpoint closed.** Build succeeded in 1h11m34s. Device smoke test
passed: Vosk transcribed "hola hola pronto uno dos genera habla", `expo-speech-recognition`
transcribed "probando el modelo de Expo Hola hola", and the history file `1796521030507.json` was
written and re-read. Committed and tagged `checkpoint-sdk-57`.

**L12 — 2026-12-05, SDK 58 deps + RN 0.88 type fixes.** Aligned to `expo ~58.1.0`,
`react-native 0.88.1`, `react 19.3.0`, all `expo-*` at 58, `expo-speech-recognition ^58.0.0`.
`expo-doctor` 19/20 (same non-CNG warning). `tsc` initially failed with three errors caused by
RN 0.88 turning `TextInput`/`ScrollView` from classes into function components, so tamagui's
`Input`/`ScrollView` type aliases no longer expose instance methods (`.focus`, `.scrollToEnd`).
Tamagui 1.132.10 also types `ref` as the component itself, not the instance. Fixed minimally:
refs keep the tamagui component type, and the three call sites cast to `TextInputInstance` /
`ScrollViewInstance` from `react-native`. `tsc` clean (exit 0). No native changes yet.

**L13 — 2026-12-05, SDK 58 native diff.** `prebuild --clean` changed only: Gradle wrapper
9.3.1 → 9.4.1, `build.gradle` gains optional `android.kotlinVersion` classpath, release builds
now enable R8 minify with the `proguard-android-optimize.txt` preset, `gradle.properties` adds
AGP 9 opt-outs (`android.builtInKotlin=false`, `android.newDsl=false`) and refreshed comments,
and `android/.gitignore` adds `gradle/gradle-daemon-jvm.properties`. `MainApplication`,
`MainActivity`, the manifest, icons/splash, and `Vosk_models` are unchanged. Nothing intentional
lost.

**L14 — 2026-12-05, Windows MAX_PATH build failure + ninja fix.** The first SDK 58 native build
failed at `:app:buildCMakeDebug[arm64-v8a]`: `ninja: error: Stat(rngesturehandler_codegen_.../
RNGestureHandlerDetectorShadowNode.cpp.o): Filename longer than 260 characters`. Cause: the
object path is 278 chars (full path 350) because `react-native-gesture-handler` 3.3.0 adds a deep
`shared/shadowNodes/react/renderer/components/...` codegen path, and the project root
`D:\Proyectos\Greeb Transcript` adds more. Windows `LongPathsEnabled=1` was already set, but the
Android SDK's default CMake 3.22.1 ships ninja 1.10.2, which rejects paths over 260 on its own.
Fix: the SDK also had CMake 4.1.2 installed (bundles ninja 1.12.1, long-path capable). Backed up
`cmake\3.22.1\bin\ninja.exe` (`.1.10.2.bak`) and copied ninja 1.12.1 over it, keeping the proven
CMake 3.22.1 generator. Removed the stale `android/app/.cxx` and relaunched the build.

**L15 — 2026-12-06, SDK 58 build succeeded.** After the ninja 1.12.1 fix, `assembleDebug` completed in
18m18s (`BUILD SUCCESSFUL`). APK at `android\app\build\outputs\apk\debug\app-debug.apk`
(154,850,714 bytes, 2026-12-06 03:54). Pending: device smoke test (Vosk, expo engine, history
write + read). `adb devices` is empty right now, so the device must be connected.

**L16 — 2026-12-06, SDK 58 smoke test passed.** Device logs confirm: Vosk transcribed
"hoy probando un solar" and "hola hola probando un dos hola hola"; `expo-speech-recognition`
transcribed "1 2 3" and "probando Expo"; history was written to `1796582850599.json` and read
back as JSON (alias "Yo", roomName "Local", 4 messages). Both engines and persistence work on
SDK 58 / RN 0.88.1. Closing the checkpoint with a commit and tag.

**L17 — 2026-12-06, SDK 58 checkpoint closed.** Committed as the SDK 58 upgrade commit
("chore(deps): upgrade to Expo SDK 58") and tagged `checkpoint-sdk-58`; working tree clean. The
route 54 → 55 → 57 → 58 is complete. Push and the PR to `develop` remain a user decision; the
branch `chore/upgrade-expo-sdk-58` has no upstream.

**L18 — 2026-12-07 (user, verbatim).** "Subí la rama pero olvide primero pedirte actualizar los
números de la versión de mi app"

**L19 — 2026-12-07, version bump.** User chose 1.1.0. Updated `app.json` (`version: 1.1.0`,
added `android.versionCode: 2`), `package.json` (`version: 1.1.0`), and the generated
`android/app/build.gradle` (`versionCode 2`, `versionName "1.1.0"`). The `versionCode` was still 1,
so 2 is required for any new release. A rebuild is needed to bake the new version into an APK;
push remains a user decision.

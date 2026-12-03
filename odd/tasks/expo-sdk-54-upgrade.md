# Expo SDK 53 → 54 Upgrade (waypoint to Vosk 2.2.0)

**Objective:** Move Greeb Transcript from Expo SDK 53 / RN 0.79.6 (Legacy Architecture)
to Expo SDK 54 / RN 0.81 so `react-native-vosk@2.2.0` compiles and the `patch-package`
workaround can be deleted.

**Branch:** `spike/expo-sdk-54` (branched from `master`)
**Delivery strategy:** `single-pr` — spike branch, merged only after device verification
**Test runner:** no unit suite. Verification = `npx expo-doctor`, `npx tsc --noEmit`,
`npx expo lint`, `gradlew assembleDebug`, plus a manual device smoke test of both
speech engines.

---

## Specs

**S1.** The app builds and runs on Expo SDK 54 / RN 0.81 on Android.

**S2.** `react-native-vosk@2.2.0` compiles with New Architecture enabled, and the
`postinstall: patch-package` script plus `patches/react-native-vosk+2.1.7.patch` are
removed from the repository.

**S3.** Both speech engines keep working and stay switchable at runtime through
`changeSpeechRecognitionUsedModel`: the `expo-speech-recognition` path and the `vosk`
path.

**S4.** Local chat history persistence keeps reading and writing the same files after the
`expo-file-system` API change (`services/ChatLogHistoryService.ts`,
`UI/Index/HistorySlidingMenu.tsx`).

**S5.** No behavior change elsewhere: navigation, Tamagui theming, fonts, Firebase, QR
sharing, notifications.

**S6.** User's instruction (verbatim): "Quiero ir por la opción 2, haz un archivo de
planificación donde vayas registrando todos los avances, dificultades y observaciones"

---

## Baseline — verified 2026-11-30 on `master` (5ee685e)

| Item | Value |
|---|---|
| expo | `~53.0.22` (resolved 53.0.27) |
| react-native | `0.79.6` |
| react / react-dom | `19.0.0` |
| `newArchEnabled` | **`false`** (root + `android`) |
| react-native-reanimated | `~3.17.4` |
| react-native-vosk | `^2.1.7` + `postinstall: patch-package` |
| expo-file-system | `~18.1.11` |
| expo-router | `~5.1.5` |
| tamagui / @tamagui/config | `^1.132.10` |
| typescript | `~5.8.3` |
| node / pnpm | 24.22.1 / 11.18.0, `.npmrc` `node-linker=hoisted` |
| `android/`, `ios/` | **tracked in git** (native project committed, not CNG) |
| babel.config.js / metro.config.js | none (Expo defaults) |

---

## Findings that change the shape of the work

### F1. The 2,094-line patch is a Legacy-Architecture workaround, and only 3 files are real

`patches/react-native-vosk+2.1.7.patch` contains ~1,870 lines of `android/build/**`
artifacts (dex, .class, generated codegen, kotlin caches, model assets) captured by
mistake. The real diff is 3 files / ~226 lines:

| File | What it does |
|---|---|
| `src/NativeVosk.ts` | `CodegenTypes.EventEmitter<T>` → bare `EventEmitter<T>` imported from `react-native/Libraries/Types/CodegenTypes` |
| `src/index.ts` | TurboModule emitter methods → `new NativeEventEmitter(Vosk)` + `emitter.addListener(...)` |
| `android/src/main/java/com/vosk/VoskModule.kt` | codegen'd `emitOnResult(...)` → `sendEvent(...)` via `DeviceEventManagerModule.RCTDeviceEventEmitter` |

This is exactly the same failure we reproduced on the study branch: the RN 0.79 codegen
parser does not accept the qualified `CodegenTypes.EventEmitter<T>` form. The patch
dodges codegen and routes events through the legacy bridge.

**Consequence:** the patch exists *only* to run Vosk on Legacy Architecture. SDK 54 /
RN 0.81 codegen accepts the qualified form, so Vosk 2.2.0 compiles unpatched. The prize
of this upgrade is not "a newer SDK" — it is deleting the patch and the legacy event path.

### F2. Three declared dependencies are dead code

No import of any of these in `app/`, `services/`, `UI/`, `components/`, `interface/`:

- `react-native-audio-record` `^0.2.2` (last published years ago, unmaintained)
- `react-native-zip-archive` `^7.0.2`
- `expo-sqlite` `~15.2.14`

They can be removed before the upgrade, shrinking the native surface. Verify again at
removal time; they may be used by the Whisper spike parked in `stash@{0}`.

### F3. Reanimated is not used directly

No `from 'react-native-reanimated'` anywhere in app code. It is pulled transitively by
`expo-router@5` and by `@tamagui/animations-moti` (via `@tamagui/config`). The app's
`tamagui.config.ts` uses `defaultConfig` from `@tamagui/config/v4`, whose **native**
animations are `animationsReactNative` (RN `Animated`), not Reanimated.

**Consequence:** the feared Reanimated 3 → 4 migration is much smaller than it looked —
there is no app code to migrate. The risk is confined to whether Tamagui and expo-router
accept Reanimated 4 as a transitive dependency.

### F4. `expo-file-system` migration is 3 files, not a sweep

| File | Current import | Target |
|---|---|---|
| `UI/Index/HistorySlidingMenu.tsx` | `expo-file-system/next` + `expo-file-system` | root import for both (new API becomes default) |
| `services/ChatLogHistoryService.ts` | `expo-file-system/next` | root import |

The old API remains available at `expo-file-system/legacy` as an escape hatch.

### F5. No deprecated `<SafeAreaView>` from `react-native`

Nothing to fix there; `react-native-safe-area-context` is already a dependency.

### F6. `expo-file-system` on-disk format must not change

`ChatLogHistoryService` and `HistorySlidingMenu` write user chat history. A silent
migration to a different directory or filename shape would orphan existing user data.
This is the one genuinely destructive risk in the upgrade.

### F7. `expo-file-system@19` made `text()` asynchronous

In SDK 53's `/next` API, `file.text()` was synchronous. In `expo-file-system@19` the
signature is `text(): Promise<string>`; the synchronous variant is `textSync(): string`.

The app read files synchronously in 4 places, so `JSON.parse(file.text())` would have
received a Promise and thrown inside the existing `try/catch`, returning `undefined` /
an empty list — **silent history loss, not a visible crash**. Fixed by switching those 4
call sites to `textSync()`.

`Paths.document`, `Paths.join`, `File.write()`, `File.create()`, `File.delete()`,
`Directory.list()` and `exists` are unchanged.

### F8. The 2.1.7 patch also changed the event payload — and the app depends on it

The patch was not only an architecture workaround. It changed what the native module
*emits*:

| Version | Native `onResult` | JS receives |
|---|---|---|
| 2.1.7 **unpatched** | `emitOnResult(parseHypothesis(hypothesis))` | plain text, e.g. `hola` |
| 2.1.7 **+ patch** | `sendEvent("onResult", hypothesis)` | raw hypothesis JSON, e.g. `{"text":"hola"}` |
| 2.2.0 | `emitOnResult(parseHypothesis(hypothesis))` | plain text, e.g. `hola` |

`services/SpeechRecognitionService.ts` `processRes()` did `JSON.parse(res).text`, so it was
written **against the patched payload**. Under 2.2.0 it receives plain text, `JSON.parse`
throws inside the event callback, and the Vosk engine silently stops delivering results.
This is invisible to `tsc`, lint and the native compile; only the device test or code reading
catches it.

Fixed by making `processRes` accept both shapes: if the string looks like JSON and has a
string `text`, use it; otherwise return the input unchanged.

Verified against the generated Java: `NativeVoskSpec.java` emits
`mEventEmitterCallback.invoke("onResult", value)`, and RN 0.81's
`EventEmitter<T> = (handler: (arg: T) => void) => EventSubscription` passes `T` (the bare
string) to the callback — no object wrapper.

---

## Tasks

| ID | Task | Specs | Status |
|---|---|---|---|
| T1 | Branch `spike/expo-sdk-54` from `master` | — | **done** |
| T2 | Remove dead deps (`react-native-audio-record`, `react-native-zip-archive`, `expo-sqlite`) | S5 | **done** |
| T3 | Drop `postinstall: patch-package` so the 2.1.7 patch stops applying | S2 | **done** |
| T4 | `npx expo install expo@^54.0.0 --fix` | S1 | **done** |
| T5 | Migrate the 2 `expo-file-system/next` imports to the root import | S4 | **done** — 4 `text()` → `textSync()` too |
| T6 | Regenerate `android/` via `expo prebuild` and diff against the tracked project | S1 | **done** — 4 content changes, all expected |
| T7 | `newArchEnabled: true` + bump `react-native-vosk` to 2.2.0 | S2 | **done** |
| T8 | `gradlew assembleDebug` — codegen + native compile of Vosk 2.2.0 | S1, S2 | **done** — `BUILD SUCCESSFUL` in 14m35s (`arm64-v8a`, 720 tasks) |
| T9 | `npx tsc --noEmit` and `npx expo lint` | S1, S5 | **done** — 0 errors, 10 pre-existing warnings |
| T10 | `npx expo-doctor` | S1 | **done** — 17/18, 1 pre-existing CNG warning |
| T11 | Delete `patches/` and the patch-package devDeps once 2.2.0 is proven | S2 | **done** — patch removed, 34 packages pruned |
| T12 | Device smoke test: Vosk engine + expo-speech-recognition engine + history read/write | S3, S4 | **done** — both engines transcribed real Spanish; history persists across restart |
| T13 | Record results in this file and commit | — | **done** |

---

## Decision gates

**G1 — Architecture on SDK 54: Legacy vs New.**
SDK 54 still supports Legacy Architecture with Reanimated 3 (Expo documents the opt-out).
New Architecture is mandatory from SDK 55 / RN 0.82. Vosk 2.2.0 is a TurboModule and
works through the interop layer on Legacy, so Legacy is viable as a lower-risk landing
spot. New is the destination either way.

**G2 — Is SDK 54 the endpoint?**
As of 2026-11-30 the published `expo` is `58.1.0` (RN 0.88). SDK 54 (Sept 2025) is four
releases behind. Treat 54 as a **waypoint**, not the destination. Stopping there means
repeating this exercise later; continuing means chaining 54 → 55 → … → 58 with this
document as the record.

---

## Known risks

| Risk | Impact | Mitigation |
|---|---|---|
| `expo-file-system` default API swap breaks history I/O | Data loss / orphaned notes | Read the current write path before editing; verify files after upgrade; `expo-file-system/legacy` fallback |
| `android/` and `ios/` are tracked, so prebuild output must be committed | Large noisy diff | Diff prebuild output against the tracked project; commit only meaningful changes |
| `expo-speech-recognition` version must match SDK 54 | Speech engine unavailable | `expo install --fix` resolves it; verify on device |
| Tamagui 1.x + Reanimated 4 transitive compatibility | Animation/runtime crash | Test before flipping; keep Reanimated 3 on the Legacy path |
| `react-native-vosk` 2.2.0 iOS side unverified | iOS build broken | Android first; iOS verified on macOS later |
| Android edge-to-edge is now mandatory | Layout shift under status/nav bars | Visual pass on main screens |
| JSC removed | Runtime change if any lib relied on JSC | App already uses Hermes (Expo default); confirm no `jsEngine` override |

---

## Log

**L1 — 2026-11-30.** User: "Quiero ir por la opción 2, haz un archivo de planificación
donde vayas registrando todos los avances, dificultades y observaciones"

**L2 — 2026-11-30.** Baseline inspected on `master` (5ee685e). Findings F1–F6 recorded.
Key discovery: the 2,094-line patch is a Legacy-Architecture event-emitter workaround
padded with build artifacts; only 3 source files are real. This is why the patch exists
and why SDK 54 removes the need for it.

**L3 — 2026-11-30.** T1–T3 executed. Branch `spike/expo-sdk-54` created from `master`
(5ee685e). Removed `react-native-audio-record`, `react-native-zip-archive`,
`expo-sqlite` (all unused in source) and the `postinstall: patch-package` script.
`patch-package` and `postinstall-postinstall` remain in devDependencies and
`patches/react-native-vosk+2.1.7.patch` stays on disk until Vosk 2.2.0 is proven (T11).

**L4 — 2026-11-30.** T5 executed ahead of the install, since it is source-only.
`services/ChatLogHistoryService.ts`: `expo-file-system/next` → `expo-file-system`.
`UI/Index/HistorySlidingMenu.tsx`: `File`/`Paths` now come from `expo-file-system`,
while the legacy calls (`StorageAccessFramework`, `writeAsStringAsync`, `EncodingType`)
moved to `expo-file-system/legacy`. Unverified until `tsc` runs.

**L5 — 2026-11-30.** T4 started in background: `npx expo install expo@^54.0.0 --fix`.
Expected duration on this machine: 10–20 min (previous full install took 13m54s).

**L6 — 2026-11-30.** T4 finished after ~49 min total (three chained pnpm runs; the
registry was slow — several requests took 30–47 s). Resolved: `expo@54.0.38`,
`react-native@0.81.5`, `react@19.1.0`, `react-native-reanimated@4.1.7`,
`expo-router@6.0.24`, `expo-file-system@19.0.24`, `typescript@5.9.3`,
`eslint-config-expo@10.0.0`. `react-native-vosk` was downgraded back to 2.1.7 because
`master` pinned `^2.1.7` — expected, T7 re-bumps it.

**L7 — 2026-11-30.** Two problems surfaced from the install output:

1. `Skipping config plugin check: Failed to resolve plugin for module "expo-sqlite"` —
   `app.json` still listed `"expo-sqlite"` in `plugins` after the package was removed.
   Removed the plugin entry.
2. `react-native-reanimated@4.1.7` declares a peer dependency on
   `react-native-worklets@0.5 - 0.8`, which was not installed. Added via
   `npx expo install react-native-worklets`.

Also flipped `newArchEnabled` to `true` (root + `android`): Reanimated 4 only supports the
New Architecture, so G1 resolved to **New Architecture**. That is also the destination
SDK 55+ requires.

**L8 — 2026-11-30.** F7 found while checking the new `expo-file-system` types. Four
synchronous `file.text()` reads switched to `textSync()`
(`ChatLogHistoryService.ts` ×3, `HistorySlidingMenu.tsx` ×1). Without this the history
feature would have failed silently.

**L9 — 2026-11-30.** T7 closed: `react-native-vosk@2.2.0` and
`react-native-worklets@0.5.1` installed.

**L10 — 2026-11-30.** T9 passed on the first try: `npx tsc --noEmit` clean, `npx expo lint`
reports 0 errors and 10 `no-unused-vars` warnings that already existed before the upgrade.
Notable: no app code broke from `expo-router` 5 → 6, `@expo/vector-icons` 14 → 15,
`react-native-svg` 15.15.5 → 15.12.1, or React 19.0 → 19.1.

**L11 — 2026-11-30.** T6 started: `npx expo prebuild -p android --no-install`.
`assets/models/vosk-model-small-es-0.42` is tracked and present, so the Vosk config plugin
has its model. Prebuild was **not** run with `--clean`, because `android/` is committed and
may carry manual native changes; the diff will be inspected instead.

**L12 — 2026-11-30.** T6 closed. `prebuild` reused `android/` and touched 9 files, but only
**4 carry content changes**; the other 5 (`ic_launcher_background.xml`, `ic_launcher.xml`,
`ic_launcher_round.xml`, `colors.xml`, `strings.xml`) differ only in line endings
(LF vs CRLF) and have an empty `git diff`. No manual native change was lost.

The 4 real changes are all expected SDK 54 template output:

1. `AndroidManifest.xml`: added `READ_MEDIA_AUDIO/IMAGES/VIDEO/VISUAL_USER_SELECTED`
   (expo-media-library SDK 54 declares them) and
   `android:enableOnBackInvokedCallback="false"` (RN 0.81 template default).
2. `res/values/styles.xml`: `AppTheme` parent changed from `Theme.EdgeToEdge` to
   `Theme.AppCompat.DayNight.NoActionBar`, plus `enforceNavigationBarContrast` and
   `windowSplashScreenBehavior=icon_preferred`. This is the SDK 54 template; edge-to-edge
   is now handled natively by RN 0.81 (`edgeToEdgeEnabled=true` in gradle.properties)
   instead of by the old `react-native-edge-to-edge` theme parent.
3. `gradle.properties`: `newArchEnabled=true`, `edgeToEdgeEnabled=true` added, comment
   reflowed.
4. `app/build.gradle`: `versionName` `1.0.2` → `1.0.3`, catching up with `app.json`
   (`version: 1.0.3`). A fix, not a regression.

**L13 — 2026-11-30.** T8 started: `gradlew.bat assembleDebug` from `android/`. This is the
decisive check that RN 0.81 codegen accepts `CodegenTypes.EventEmitter<T>` in
`react-native-vosk@2.2.0` and that the native module compiles with New Architecture.
JAVA_HOME points at JDK 17 (`jdk-17.0.17.10-hotspot`), which RN 0.81 requires.

**L14 — 2026-11-30.** T10 closed while the build runs. `npx expo-doctor` → **17/18 checks
passed**. The single failure is the pre-existing "app config fields may not be synced in a
non-CNG project" warning: `android/` is committed *and* `app.json` holds native config, so
EAS will not sync `orientation`, `icon`, `scheme`, `userInterfaceStyle`, `ios`, `android`,
`plugins`, `androidStatusBar` unless `prebuild` runs first. This is the same on `master` and
is not caused by the upgrade. Workflow consequence: any future change to those `app.json`
fields must be followed by `npx expo prebuild -p android` and a committed `android/` diff.

**L15 — 2026-11-30.** Premise re-verified against the installed `react-native-vosk@2.2.0`
source, not memory:

- `src/NativeVosk.ts` declares `readonly onResult: CodegenTypes.EventEmitter<string>;` (and
  the other five events) — the qualified form RN 0.79's codegen rejected and RN 0.81 accepts.
- `src/index.ts` exposes `onResult(cb)` as `return Vosk.onResult(cb);` — no
  `NativeEventEmitter`, no manual `addListener`.
- `android/.../VoskModule.kt` emits through `emitOnResult(...)`, `emitOnFinalResult(...)`,
  `emitOnPartialResult(...)`, `emitOnError(...)`, `emitOnTimeout()` — the codegen'd methods
  inherited from `NativeVoskSpec`. The old `sendEvent(...)` / `RCTDeviceEventEmitter` helper
  is still present at lines 88–92 but has **no callers**: dead code left from 2.1.x.

Conclusion: 2.2.0 does by design exactly what the 2.1.7 patch faked. The patch cannot and
must not be re-applied. `codegenConfig` is `{name: "VoskSpec", type: "modules",
jsSrcsDir: "src", android: {javaPackageName: "com.vosk"}}`.

> **Correction (see L16):** the *emitter mechanism* matches, but the *payload* does not.
> L15's "exactly what the patch faked" was incomplete. F8 has the corrected analysis.

**L16 — 2026-11-30.** While the build ran, read `SpeechRecognitionService.ts` and the full
`patches/react-native-vosk+2.1.7.patch` again. Found that the patch's `VoskModule.kt` did not
only reroute events — it also emitted the **raw hypothesis JSON**
(`sendEvent("onResult", hypothesis)`) instead of the parsed text that upstream emits. The
app's `processRes()` does `JSON.parse(res).text`, so on 2.2.0 it would throw for every Vosk
event and the engine would appear dead. Confirmed the generated
`NativeVoskSpec.java` emits `mEventEmitterCallback.invoke("onResult", value)` and RN 0.81's
`EventEmitter<T>` typing passes `T` directly (no wrapper). Fixed `processRes()` to accept
both plain text (2.2.0) and raw JSON (old patched payload). This is a real behavior fix, not
a type-only change; it belongs to S3.

**L17 — 2026-12-01.** T8 did not finish: `gradlew assembleDebug` hangs/fails on Windows. The
recorded diagnosis (comment left in `pnpm-workspace.yaml` by the previous session) is that
the symlinked `.pnpm` layout produces paths >250 chars that break CMake/Ninja in the native
build. Mitigation applied at that time: `nodeLinker: hoisted` moved into
`pnpm-workspace.yaml` (pnpm 11 ignores it in `.npmrc`), and the current `node_modules/` and
`pnpm-lock.yaml` were backed up to `node_modules.bak/` and `pnpm-lock.yaml.bak` and removed
so the next install rebuilds a hoisted, symlink-free tree. Both backups were added to
`.gitignore` so they never enter the worktree snapshot.

State found on resume: working tree on `develop` (not on `spike/expo-sdk-54`, which is still
at `5ee685e`), the whole SDK 54 diff uncommitted, `node_modules/` absent, `pnpm-lock.yaml`
absent. Verified that `pnpm-lock.yaml.bak` is the **SDK 54** lock (expo 54.0.38, RN 0.81.5,
vosk 2.2.0, typescript 5.9.3), so it was restored over the deleted lock instead of
re-resolving from scratch — re-resolution could drift patch versions mid-upgrade.

Next: `pnpm install` (hoisted), then re-run T8.

**L18 — 2026-12-03.** The uncommitted SDK 54 tree was banked before attempting the long
native build. `spike/expo-sdk-54` (cut from `master`) was renamed to
`chore/upgrade-expo-sdk-58` and the diff split into 4 work-unit commits:

| Commit | Scope |
|---|---|
| `chore(deps)` | `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml` |
| `chore(config)` | `app.json`, `android/` |
| `refactor(sdk-54)` | `services/`, `UI/` |
| `chore` | this log |

Then rebased onto `develop` (`ff0c71c`) so the `fix(fonts)` commit (`dfae5fe`, `app/_layout.tsx`)
is not lost. One conflict, in `.gitignore`: `develop` had already added `.atl/` and `.env`, so the
local edit was redundant and the `develop` version was taken instead of duplicating it.
`tsc --noEmit` re-run after the rebase: 0 errors.

**L19 — 2026-12-03.** T8 closed. `gradlew.bat assembleDebug`:
`BUILD SUCCESSFUL in 14m 35s`, 720 tasks (283 executed, 437 up-to-date), arm64-v8a only.

- The first attempt (all 4 ABIs) was killed by a 60-minute tool timeout while
  `app:buildCMakeDebug[x86]` was running — a timeout, not a build failure.
- Relaunched as `-PreactNativeArchitectures=arm64-v8a` to reuse the completed work; it finished
  in 14m35s. `react-native-vosk` generated its codegen artifacts, compiled Kotlin/Java, and
  produced its AAR (`:react-native-vosk:assembleDebug`); `:app:assembleDebug` emitted
  `android/app/build/outputs/apk/debug/app-debug.apk` (131.5 MB).
- `newArchEnabled=true` is therefore proven with Reanimated 4 + worklets + Vosk 2.2.0.
  `build/` stays ignored by `android/.gitignore`.

**L20 — 2026-12-03.** T11 closed now that 2.2.0 is proven by a real native build.
Deleted `patches/react-native-vosk+2.1.7.patch` and dropped `patch-package` +
`postinstall-postinstall` from devDependencies and from `allowBuilds` in
`pnpm-workspace.yaml`. `pnpm install` pruned 34 packages; `expo-doctor` still 17/18 with only
the pre-existing non-CNG warning. Tag `checkpoint-sdk-54` created at this point.

**L21 — 2026-12-03.** T12 smoke test, first pass, on device `R9TMA0AXLDJ` with the
`arm64-v8a` debug build (`newArchEnabled=true`, Metro bundle 3681 modules).

Verified working:

- **Vosk engine (S3):** mic on → `Start Vosk recognition...` → `onResult` emitted
  `hola probando un dos hola hola` and `si síntomas suelen`. The payload is now plain text,
  which confirms the `processRes()` fix from F8 is right for 2.2.0 and no longer relies on the
  patch's raw-JSON shape.
- **History read/write (S4):** each result appended a `package` entry to the in-memory log and
  a new session file appeared (`1796316021972.json`), with the message array growing across
  results. `textSync()` and the root `expo-file-system` import both work on SDK 54.

One defect found and fixed:

- First launch threw
  `java.io.FileNotFoundException: .../files/models/vosk-model-small-es-0.42/graph/HCLr.fst`.
  Not a broken model: the repo asset is complete and every file on the device matches byte
  size exactly. Cause is a double load. `SpeechRecognitionService` is a singleton whose
  constructor calls `voskModelLoad()`, and the `useEffect` in `app/index.tsx` calls
  `service.init()`, which calls `voskModelLoad()` again because `voskModelReady` is still
  `false` while the first load is in flight. Two concurrent `StorageService.unpack()` calls
  copied the ~34 MB tree into the same directory and one of them lost a file mid-copy.
  The surviving copy is complete, which is why recognition worked anyway.
  Fix: `voskModelLoad()` now stores and shares the in-flight promise, and
  `voskModelUnload()` clears it so a failed copy can still be retried.
- Verified by deleting `files/models` on the device and relaunching: the model was re-copied
  (fresh mtime) and no `FileNotFoundException` appeared. Confirmed separately that the copy is
  skipped on later launches — the model directory mtime does not change on a normal restart —
  so the race only exists on a first install and could not have been caught by re-running the
  app without wiping the cache.

Still pending in T12: the `expo-speech-recognition` engine has not been exercised. The logs
contain no `Start Expo Recognition...` line, so `usedModel` was never switched to `"expo"`.

**L22 — 2026-12-03.** T12 closed. Switched `usedModel` to `"expo"` on the same device and read
the persisted chat log back with `run-as` (Expo's listeners do not log the transcript, so the
file is the only honest evidence):

```
1796316021972.json  (Vosk session, from L21)
  "hola probando un dos hola hola"
  "si síntomas suelen"
1796316851325.json  (mixed session)
  "hola hola probando un dos hola hola"       Vosk
  "cambio y fuera"                            Vosk
  "el modelo de reconocimiento de voz de Expo" expo-speech-recognition
  "Prueba completada con éxito"                expo-speech-recognition
```

So both engines transcribe real Spanish on SDK 54, both write through the same
`ChatLogHistoryService`, and the older log is still intact and readable after an app restart —
which covers the read path, not just the write path. The first file also predates the L21 fix
and still contains both of its messages, so the race never corrupted data.

Two asymmetries worth knowing, neither a regression: `expoRecord()` auto-restarts from its
`end` listener to emulate continuous listening (4 starts for 2 final results), and only Vosk
feeds `onPartialResult`. The UI does not consume partials today, so nothing breaks.

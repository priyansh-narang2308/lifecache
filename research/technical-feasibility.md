# LifeCache — Technical Feasibility (Android-first)

Research date: 12 Oct 2026. Target: the user's Android phone (model/Android version still to confirm), Expo + React Native, React Native Reusables UI.
Legend: 🟢 low risk · 🟡 works with caveats · 🔴 blocked or high risk. "Verify on device" = confirmed from docs only, must be tested in the first spike.

---

## 1. Verdict

All 8 signal types in the brief are reachable on Android without root, and every AI step can run on the phone. No blockers. The real risks are:

1. **Two special-access permissions (Usage access, Notification access) are "restricted settings" for sideloaded apps** on Android 13+ (Android 15 widened the list to include usage access). On a judge's phone they must tap *App info → ⋮ → Allow restricted settings* first. Installs over ADB are treated differently from browser/file-manager installs. → Design: the app works fully without these two; they're optional "power" sources with a guided setup screen.
2. **On-device model sizes** (speech-to-text, embeddings, optional LLM) add 100 MB–1 GB of downloads. → Design: download on first use with progress UI; the core reconstruction is pure TypeScript and needs no model.
3. **App-usage history is short-lived on the device** (raw events are kept only for a limited period; exact retention unverified, commonly cited as about a week). → Design: snapshot usage events into the app's own database regularly.

## 2. Platform choice

| Item | Choice | Notes |
|---|---|---|
| Expo SDK | **SDK 57** (stable, 30 Jun 2026) | SDK 58 is in beta (15 Sep 2026). Start on 57; upgrade only if 58 is stable and needed before December. |
| Architecture | New Architecture only | The legacy architecture has been removed, so all native libraries must support the New Architecture. |
| Build type | **Expo development build** (not Expo Go) | Required for usage access, notification listener, ML Kit, on-device models and share intents. |
| UI | **React Native Reusables** (founded-labs repo, actively maintained) | shadcn/ui-style components on RN Primitives; supports NativeWind and Uniwind; needs a root `PortalHost`. |
| Navigation | Expo Router (tabs) | |
| Animation | Reanimated | Opening animation, timeline build-up, shared transitions. |
| Local database | **expo-sqlite** with `useSQLCipher: true` (encryption at rest) and optionally `withSQLiteVecExtension: true` (vector search) | Both are build-time config plugin flags. Compatibility of SQLCipher + sqlite-vec together: **verify on device**. |
| Native glue | Small local **Expo Modules** in Kotlin | For usage stats and the notification listener, where community libraries are dated. |

## 3. Data sources

| # | Signal | How | Permission / setup | Risk | Notes |
|---|---|---|---|---|---|
| 1 | **Photos** | `expo-media-library`: list assets, `getAssetInfoAsync` → `exif`, `location`, `creationTime` | `READ_MEDIA_IMAGES` (Android 13+) **plus `ACCESS_MEDIA_LOCATION`** declared *and* granted at runtime | 🟢 | Without `ACCESS_MEDIA_LOCATION`, Android 10+ redacts GPS from EXIF (a common "location is null" bug). Android 14 partial photo access → handle "selected photos only". |
| 2 | **Screenshots** | Same as photos, filtered by album/path (`Screenshots`) and file-name pattern | Same as photos | 🟢 | Screenshots carry no GPS; time comes from file name/creation time. OCR gives their content. |
| 3 | **Voice notes** | (a) record in-app with `expo-audio`; (b) receive shared audio (WhatsApp `.opus`, Recorder `.m4a`) via share intent | Microphone (for recording only) | 🟢 | Transcribed on-device (see §4). |
| 4 | **Location** | (a) **app's own background log**: `expo-location` `startLocationUpdatesAsync` + `expo-task-manager`, `Accuracy.Balanced`; (b) **import Google Maps Timeline export** (`Timeline.json`, phone export: Settings → Location → Location services → Timeline → Export) | Foreground + background location; Android 14+ needs the location foreground-service type (the config plugin adds it); a persistent notification | 🟡 | Background logging only covers days *after* install; Timeline import covers the past. Timeline's phone export uses a `semanticSegments` format with a different coordinate encoding: write a tolerant parser. Battery impact: **measure on device**. |
| 5 | **Calendar** | `expo-calendar`: events in a date range | `READ_CALENDAR` | 🟢 | Treated as *plans*, not proof (see engine design). |
| 6 | **Messages** | (a) **WhatsApp "Export chat" .txt/.zip** received via share intent (no special permission); (b) **notification log** via a `NotificationListenerService` (Kotlin Expo module) recording app, sender, time and text from incoming notifications | (a) none; (b) Notification access (special, **restricted setting** when sideloaded) | 🟡 | Android 15 redacts OTP/2FA notifications for third-party listeners ("sensitive notification content hidden"), which is fine and good for privacy. The log only covers notifications *after* setup. SMS (`READ_SMS`) is avoided: it's also a restricted permission and adds no demo value. |
| 7 | **Documents** | Share intent ("Share → LifeCache") and `expo-document-picker`; read PDF metadata (created/modified) | None (user picks each file) | 🟢 | `expo-share-intent` (third-party, needs a dev build) or Expo's own receive-share support in `expo-sharing` (marked experimental). Pick one in the first spike. |
| 8 | **App activity** | `UsageStatsManager.queryEvents` (`ACTIVITY_RESUMED`/`PAUSED`) via a Kotlin Expo module | **Usage access** (special; user toggles it in Settings; **restricted setting** when sideloaded on Android 15) | 🟡 | Retention of raw events is limited (unverified; commonly cited ≈7 days) → copy events into SQLite daily with a background task. Gives "opened PowerPoint 09:40"-type evidence the brief's example needs. |

### Distribution to judges

- APK sideloading is free. Android developer verification for sideloaded apps started 30 Sep 2026 in Brazil, Indonesia, Singapore and Thailand only; Google says global rollout is in 2027. **India is not affected for SNH'26.**
- In the submission, include install steps: install APK → grant photo/location/calendar → optional "Allow restricted settings" for usage and notification access. Also ship a **"Load demo day"** button that imports a LifeSim pack, so judges can see the full experience in 30 seconds without granting anything.

## 4. On-device AI

| Job | Option A (recommended) | Option B (fallback) | Size | Risk |
|---|---|---|---|---|
| **Screenshot text (OCR)** | Google ML Kit Text Recognition v2 via an Expo module (e.g. `expo-mlkit-ocr`, or a ~50-line Kotlin module of our own) | `react-native-executorch` OCR | Latin model is small; ML Kit may download script models via Play Services on first use | 🟢 |
| **Speech-to-text** | `react-native-executorch` Whisper | `whisper.rn` (whisper.cpp): `tiny` ≈75 MB, `base` ≈145 MB; CPU-only on Android | 75–150 MB | 🟡 speed: **benchmark tiny vs base on the phone** |
| **Text embeddings (semantic search)** | `react-native-executorch` text embeddings (a small sentence-embedding model) | Keyword search with SQLite FTS5 only | tens of MB | 🟢 (FTS5 is a solid fallback) |
| **Question parsing** | Deterministic date/place parser first ("last Thursday", "yesterday morning", place names); LLM only when that fails | — | — | 🟢 |
| **Narration** | Small on-device LLM via `react-native-executorch` (e.g. Llama 3.2 1B class) | **Template narration** built from the verified claims (always available); optional opt-in Gemini API sending only derived text | ~0.7–1.2 GB | 🟡 RAM/speed depend on the phone |
| **Gemini Nano (ML Kit Prompt API)** | Use only if the phone is on Google's supported list (Pixel 9+, recent Samsung/Xiaomi/OnePlus etc.); still alpha | — | system-provided | 🟡 device-dependent |

**Design rule:** the reconstruction engine never depends on an LLM. The LLM only parses questions it can't parse deterministically, and writes prose over claims the engine already verified. If no model is available, the app still works fully with template narration. That keeps the demo robust and the "on-device" claim honest.

## 5. Storage and privacy

- All evidence, derived events and embeddings live in one **encrypted SQLite database** (SQLCipher) on the phone; the key is held in the Android Keystore (`expo-secure-store`).
- No network calls by default. Optional cloud narration is off by default, sends only derived text (never photos, audio or GPS), and is shown in a "Data leaving device: none / X items" indicator.
- Per-source toggles and "delete everything" in Settings.

## 6. What must be verified on the phone (first spike)

| Check | Pass criteria |
|---|---|
| Photo EXIF time + GPS readable with `ACCESS_MEDIA_LOCATION` | GPS present for camera photos with location tagging on |
| Screenshot discovery | Finds the phone's Screenshots album and parses times |
| Usage events | `queryEvents` returns RESUMED/PAUSED for the last 24 h; note how many days back it goes |
| Notification listener | Receives a WhatsApp notification (sender, text, time) |
| Background location | ≥1 fix every ~5 min while the phone is idle, for 2 hours; battery drop noted |
| Calendar | Reads events for a date range |
| Share intent | Receives a WhatsApp chat export (.txt/.zip) and a PDF |
| OCR | Extracts text from a screenshot in < 1 s |
| Whisper tiny/base | Transcribes a 30-s voice note; record the time taken |
| SQLCipher + sqlite-vec | Both load in the same build |

**Needed from you:** phone model, Android version and RAM (Settings → About phone). These decide the LLM option and the Whisper model size. Also install Android platform tools on the Mac (`adb` is not installed yet) so dev builds can be installed over USB.

## Sources

- Restricted settings: [Android Authority — Android 15 restricted settings](https://androidauthority.com/android-15-restricted-settings-sideloading-3481098), [Android Authority — Enhanced Confirmation Mode](https://androidauthority.com/android-15-enhanced-confirmation-mode-3436697), [Lawnchair docs](https://docs.lawnchair.app/troubleshooting/restricted-settings)
- Sensitive notifications: [Android Authority](https://www.androidauthority.com/android-15-sensitive-notifications-3416414), [Android Authority — 2FA codes](https://androidauthority.com/android-15-two-factor-authentication-codes-3492585)
- Usage stats: [UsageStatsManager reference](https://developer.android.com/reference/android/app/usage/UsageStatsManager)
- Media location: [Expo media-library (legacy) docs](https://docs.expo.dev/versions/v58.0.0/sdk/media-library-legacy/), [Expo forum — GPS null on Android](https://forums.expo.dev/t/medialibrary-gps-location-returns-null/35137)
- Expo SDK versions: [Expo changelog](https://expo.dev/changelog)
- expo-sqlite (SQLCipher, sqlite-vec): [Expo SQLite docs](https://docs.expo.dev/versions/latest/sdk/sqlite.md), [sqlite-vec](https://github.com/asg017/sqlite-vec)
- Background location: [Expo Location docs](https://docs.expo.dev/versions/v58.0.0/sdk/location.md), [Expo TaskManager docs](https://docs.expo.dev/versions/v58.0.0/sdk/task-manager.md)
- Google Timeline export: [Dawarich — what's inside your Timeline export](https://dawarich.app/blog/whats-inside-your-google-timeline-export/), [Dawarich format detector](https://dawarich.app/tools/timeline-format-detector/)
- Share intent: [expo-share-intent](https://npmjs.com/package/expo-share-intent), [Expo Sharing docs](https://docs.expo.dev/versions/latest/sdk/sharing.md)
- Notification listener library: [react-native-android-notification-listener](https://github.com/leandrosimoes/react-native-android-notification-listener)
- On-device AI: [React Native ExecuTorch](https://executorch.swmansion.com/), [Expo blog — running AI models with RN ExecuTorch](https://expo.dev/blog/how-to-run-ai-models-with-react-native-executorch), [whisper.rn tips](https://www.mintlify.com/mybigday/whisper.rn/resources/tips-and-tricks), [Whisper model sizes](https://openwhispr.com/blog/whisper-model-sizes-explained), [ML Kit GenAI overview](https://developers.google.com/ml-kit/genai?authuser=1), [ML Kit Prompt API blog](https://developer.android.com/blog/posts/ml-kit-s-prompt-api-unlock-custom-on-device-gemini-nano-experiences)
- OCR modules: [expo-mlkit-ocr](https://awesome.ecosyste.ms/projects/github.com%2Frbayuokt%2Fexpo-mlkit-ocr), [expo-text-extractor](https://cdn.jsdelivr.net/npm/@zhanziyang/expo-text-extractor@1.0.2/README.md)
- UI: [React Native Reusables](https://github.com/mrzachnugent/react-native-reusables)
- Sideloading verification: [Android Authority — first-wave rollout](https://androidauthority.com/android-sideloading-developer-verification-first-wave-rollout-3717921), [Android developer verification FAQ](https://developer.android.com/developer-verification/guides/faq?hl=en)

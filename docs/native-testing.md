# Testing LifeCache's native features

Most of LifeCache runs in Expo Go. A few features use LifeCache's own native modules, which
Expo Go can't load, so they need an installed build:

| Feature | Module | Platforms |
| --- | --- | --- |
| App activity (T21) | `apps/mobile/modules/lifecache-android` (Kotlin) | Android |
| Notifications (T22) | `apps/mobile/modules/lifecache-android` (Kotlin) | Android |
| Screenshot text (T24) | `apps/mobile/modules/lifecache-ocr` (Swift / Kotlin) | iPhone and Android |
| Voice note transcripts (T25) | `apps/mobile/modules/lifecache-ai` (Swift / Kotlin) | iPhone, Android 13+ |
| Ask in other words, with word embeddings (T26) | `apps/mobile/modules/lifecache-ai` (Swift) | iPhone (everywhere else: built-in word groups) |
| Answers written by Apple Intelligence (T27) | `apps/mobile/modules/lifecache-ai` (Swift) | iPhone with Apple Intelligence, iOS 26+ |

In Expo Go these simply stay off: the sources say why, and screenshots and voice notes are
kept without text.

## Build and install

Either way gives a real LifeCache app with the module linked automatically (Expo autolinking
finds `apps/mobile/modules/`).

**On this Mac** (needs Android Studio with an SDK, and an emulator or a phone with USB debugging):

```bash
cd apps/mobile && npx expo run:android
```

**iPhone, on this Mac** (needs Xcode; see T33 for the Xcode update):

```bash
cd apps/mobile && npx expo run:ios
```

**Android in the cloud** (needs a free Expo account; gives an APK to install on any phone):

```bash
cd apps/mobile && npx eas-cli build --platform android --profile preview
```

## What to check: App activity

1. **Sources → App activity** shows **Connect** (in Expo Go it says "Needs the app").
2. Tap it: the **Turn on app activity** sheet opens.
3. **Open Usage access** → find LifeCache → turn on **Permit usage access** → go back.
   The sheet notices, closes itself, and the row shows records.
4. If the switch is greyed out (Android 13+, app installed outside the Play Store):
   **Open App info** → **⋮** → **Allow restricted settings** → confirm → repeat step 3.
5. Use two or three apps for a minute each, come back to LifeCache: **Days** shows
   "<App> in use" moments at the right times. Glances under 30 seconds and the home
   screen are left out.

## What to check: Notifications

1. **Sources → Notifications** → **Connect**: the **Turn on notifications** sheet opens.
2. **Open Notification access** → LifeCache → **Allow notification access** → go back
   (same "Allow restricted settings" step if the switch is greyed out).
3. Get a few notifications (send yourself a WhatsApp message, an email), then reopen
   LifeCache: the row shows records, and **Days** counts them as evidence. Tap one in an
   event to see the app, who it was from and the preview.
4. Progress bars, music controls and LifeCache's own notifications are left out.
5. **Disconnect** deletes LifeCache's log; turn access off in Settings to stop logging.

## What to check: Screenshot text

1. Take two or three screenshots with readable text (a chat, a web page, notes).
2. Open LifeCache; **Photos & screenshots** reads them (pull the new ones with **Check for new**).
3. Open a screenshot from **Days**: the sheet shows **Text in the screenshot**, without the
   status-bar clock, with wrapped sentences joined.
4. **Ask** about a word that only appears inside one of them: the answer finds it.

The recogniser itself was tested on a Mac with the demo screenshots (Apple Vision, the same
framework iOS uses): every line read correctly, 65–365 ms per screenshot.

## What to check: Voice note transcripts

1. **Sources → Voice notes → Add → Record a voice note**, say a sentence with a name and a
   place in it, stop. The first time, allow speech recognition.
2. Open the note from **Days**: the sheet shows the **Transcript**.
3. **Ask** about the name or place: the answer finds the note.
4. Import an audio file (**Import audio**): it gets a transcript too.

Recognition runs on the phone only (iPhone: Apple Speech with on-device recognition required;
Android 13+: the on-device recogniser). The iPhone code was compiled and run on a Mac with a
generated 11-second note: every word right, 572 ms.

## What to check: Answers written by Apple Intelligence

On an iPhone with Apple Intelligence turned on:

1. Load the demo day and ask "What happened during my presentation last Thursday?".
2. The answer first shows the rule-written story; a few seconds later it is replaced by an
   account written on the phone, with the footer **Written on this phone by Apple Intelligence**.
3. Every sentence still has its numbered citations, and guesses say "probably".
4. Without Apple Intelligence (or if the model's account fails the check), the rule-written
   story simply stays.

This was run on a Mac (same model, same framework) with the demo prompts: all three accounts
passed the citation check after LifeCache's own hedging, in 2.4–5.6 s each.

If anything fails, the error appears under the source's row; send a screenshot of it.

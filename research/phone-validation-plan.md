# LifeCache — Real-Phone Validation Plan (Android)

**Goal:** confirm on your actual Android phone everything the app depends on, before we build around it, and collect real numbers (speed, battery, accuracy) for the submission. Everything in the feasibility research marked "verify on device" is checked here.

**Your time:** about 2 hours in total, spread over a few days: plugging in the phone, tapping "Allow", carrying it around. I build everything else.

---

## 1. Setup (one time, ~15 min)

| Step | Who | How |
|---|---|---|
| Install Android platform tools on the Mac | Me (with your OK) | `brew install --cask android-platform-tools` (provides `adb`) |
| Turn on Developer options | You | Settings → About phone → tap **Build number** 7 times |
| Turn on USB debugging | You | Settings → System → Developer options → **USB debugging** |
| Connect and trust the Mac | You | Plug in by USB, tap **Allow** on the phone |
| Record phone facts | Me | `adb shell getprop ro.product.model`, `ro.build.version.release`, total RAM; written into the results file |

## 2. The probe app

A small throwaway Expo development build (`apps/probe`). It is separate from the real app and gets deleted afterwards. It has one screen with a "Run" button per check, and writes a JSON report of **counts and timings only, never your content**.

## 3. Checks

| # | Check | How it's tested | Pass criteria | Why it matters |
|---|---|---|---|---|
| 1 | **Photo time + GPS** | Read the last 50 photos with `ACCESS_MEDIA_LOCATION` granted | GPS present on camera photos (if location tagging is on in the camera app); EXIF time readable | Photos are the backbone of the timeline |
| 2 | **Screenshots** | Find the Screenshots album; parse times from file names | All recent screenshots found with times | Screenshot text is key evidence |
| 3 | **App usage history** | `queryEvents` for the last 14 days | RESUMED/PAUSED events for the last 24 h; record **how many days back** they go | Decides how often the app must save usage history |
| 4 | **Restricted settings** | Install the APK **from the Files app** (like a judge would), then try to turn on Usage access | Record the exact dialog and steps; confirm *App info → ⋮ → Allow restricted settings* unlocks it | Judges' install guide must be exact |
| 5 | **Notification log** | Turn on Notification access; send yourself a WhatsApp message | Sender, text and time logged; an OTP shows "sensitive content hidden" | Message evidence without reading SMS |
| 6 | **Background location** | 2 hours idle at home + one real commute | ≥ 1 fix per ~5 min while idle; commute traced; **battery drop recorded** | Location is the place model's input |
| 7 | **Calendar** | Read events for the next 7 days | Titles, times and locations correct | Plans and contradictions |
| 8 | **Share intent** | Share a WhatsApp "Export chat" (with and without media) and a PDF into the probe | Both received; chat text parsed | Messages and documents import |
| 9 | **Text recognition (OCR)** | Run ML Kit on 20 recent screenshots | < 1 s each; text readable | Screenshot content |
| 10 | **Speech-to-text** | Transcribe a 30-second voice note with Whisper *tiny* and *base* | Record time taken and rough accuracy for each | Picks the model size |
| 11 | **Encrypted database** | Open SQLCipher with the sqlite-vec extension in one build | Both load; a vector query returns | Privacy and search |
| 12 | **On-device LLM** (only if RAM ≥ 8 GB) | Load a ~1B model; write a 5-sentence narration | Record load time and words per second | Decides on-device vs template narration |
| 13 | **Google Timeline import** | Export Timeline from Settings → Location → Timeline; import the file | Past visits parsed | Location history before install |

## 4. Real-day accuracy study (high value)

The benchmark so far is synthetic. A small real-world check makes the submission far more credible.

- On **3 ordinary days**, carry the phone normally with the probe's logging on.
- Each evening, spend **2 minutes** writing what really happened: 6–10 lines like `09:10–10:00 class, Room 204`. The probe has a simple form for it.
- The engine reconstructs each day from the real phone data. We score it with the same metrics as the benchmark: event F1, start/end error, correct place, contradictions found.
- Report the honest numbers next to the synthetic ones in `docs/benchmark.md`, even if they're lower.

Your diary and data never leave the phone; only the scores go into the report.

## 5. If a check fails

| Failure | Fallback |
|---|---|
| Photos have no GPS | Camera location tagging is off: the onboarding asks the user to turn it on; the engine already copes without it |
| Usage history only covers ~1 day | Save usage events every few hours with a background task |
| Restricted settings can't be unlocked | Ship without usage/notification sources on sideloaded installs; WhatsApp export covers messages |
| Background location too sparse or battery-hungry | Lower accuracy / longer interval; lean on Google Timeline import and photo GPS |
| Whisper too slow | Use the *tiny* model, or transcribe while charging |
| LLM too slow or too big | Template narration (already planned as the default) |
| SQLCipher + sqlite-vec conflict | Use SQLCipher with keyword search (FTS5); drop vector search |

## 6. Output

`research/phone-validation-results.md`: phone facts, a pass/fail row per check with measured numbers, fallbacks taken, and the real-day accuracy scores. These numbers go into the submission's "technical implementation" and "feasibility" sections.

<div align="center">

<img src="apps/mobile/assets/images/icon.png" width="96" alt="LifeCache app icon" />

# LifeCache

**Your phone remembers. LifeCache shows how.**

An on-device engine that rebuilds what happened in your day from the data already on your phone,
and answers questions about it with a timeline that cites its evidence.

SpectoV National Hackathon 2026 · App Development · **SNH-AD-05: Personal Experience Reconstruction Engine**

[Demo video](#demo-video) · [How it works](#how-it-works) · [Accuracy](#accuracy) · [Install the APK](https://github.com/priyansh-narang2308/lifecache/releases/latest) · [Run it](#run-it)

</div>

<br />

<p align="center">
  <img src="docs/images/hero.png" alt="LifeCache: the Ask screen, a cited answer, a conflict between the calendar and the phone, and the reconstructed day" width="100%" />
</p>

---

## Demo video

<p align="center">
  <a href="https://youtu.be/zA7vT45ZlLo" title="Watch the LifeCache demo on YouTube">
    <img src="docs/images/demo-thumbnail.png" alt="Watch the LifeCache demo (4:26)" width="80%" />
  </a>
</p>

<p align="center"><a href="https://youtu.be/zA7vT45ZlLo"><b>Watch the 4-minute demo on YouTube</b></a></p>

---

## The problem

Think back to an ordinary day last week. Where were you at ten in the morning? Who was there? What
was said?

The answers exist, but they are spread across a photo in one app, a voice note in another, a
calendar invite, a few location points and a message in a group chat. No single app can tell you
what happened. When an AI summary tries, you can't tell which parts are facts and which are guesses.

## What LifeCache does

LifeCache reads those pieces on the phone, rebuilds the day as a set of events, and answers
questions in plain words. Every sentence it writes is linked to the records behind it, and every
statement is marked as one of three kinds:

|               | Meaning                                                      | Example                                                                               |
| ------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| **Evidence**  | A record directly shows it                                   | "At 10:15 you recorded a voice note"                                                  |
| **Inference** | Worked out by a named rule, with a confidence score          | "You probably stayed: location data stopped for 34 minutes, but the phone was in use" |
| **Conflict**  | Two records disagree; both sides are shown and you settle it | "The calendar says Room 204; the GPS and your notes say Seminar Hall B, 340 m away"   |

Everything runs on the phone: there is no server and no account, and the database is encrypted.

## Who it's for

- **Students** who need to recall what happened in a class, a presentation or a group project.
- **Anyone with a dispute or claim** (insurance, a missed appointment, a disagreement about where
  or when something happened) who needs an account they can check, not a guess.
- **Families and caregivers** helping someone piece together a day they can't fully remember.
- **Privacy-conscious people** who want this without uploading their life to a server.

## Screens

<table>
  <tr>
    <td align="center" width="25%"><img src="docs/images/screen-ask.png" alt="Ask screen" /></td>
    <td align="center" width="25%"><img src="docs/images/screen-answer.png" alt="Cited answer" /></td>
    <td align="center" width="25%"><img src="docs/images/screen-evidence.png" alt="Evidence trail" /></td>
    <td align="center" width="25%"><img src="docs/images/screen-conflict.png" alt="Conflict" /></td>
  </tr>
  <tr>
    <td align="center"><b>Ask</b><br /><sub>Questions in plain words, with suggested ones</sub></td>
    <td align="center"><b>Answer</b><br /><sub>Every sentence carries numbered citations</sub></td>
    <td align="center"><b>Evidence trail</b><br /><sub>The records behind each citation, in order</sub></td>
    <td align="center"><b>Conflict</b><br /><sub>Both sides, their evidence, and your call</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/images/screen-days.png" alt="Days timeline" /></td>
    <td align="center"><img src="docs/images/screen-sources.png" alt="Sources" /></td>
    <td align="center"><img src="docs/images/screen-privacy.png" alt="Privacy" /></td>
    <td align="center"><img src="docs/images/screen-onboarding.png" alt="Onboarding" /></td>
  </tr>
  <tr>
    <td align="center"><b>Days</b><br /><sub>The reconstructed day, with a map drawn on the phone</sub></td>
    <td align="center"><b>Sources</b><br /><sub>Each source connected one permission at a time</sub></td>
    <td align="center"><b>Privacy</b><br /><sub>Network requests counted live: zero bytes sent</sub></td>
    <td align="center"><b>Onboarding</b><br /><sub>Three cards, then a synthetic demo day to try</sub></td>
  </tr>
</table>

<sub>Screenshots from the iOS simulator with the built-in demo day, a synthetic Thursday for a student called Raj. No real personal data is shown.</sub>

## Features

- **Ask in plain words.** "What happened at my presentation last Thursday?", "Where was I last
  Thursday afternoon?", "Did lunch with Rohan & Aditi happen?" The question is read as a time
  window, people, places and a topic.
- **Cited answers.** Tap a number to open the record behind a sentence. Violet numbers are
  inferences; tap one to see the rule and its confidence.
- **Conflicts you can settle.** Wrong room, late start, a plan that didn't happen, a forwarded
  photo with the wrong time. Your answer is saved and the timeline follows it; the records
  themselves are never changed.
- **A timeline for every day,** with stays, journeys and a route map drawn from coordinates on the
  phone, without a map service.
- **Nine sources:** photos and screenshots (text read on the phone), calendar, LifeCache's own
  location log, voice notes (transcribed on the phone), WhatsApp exports, Google Timeline exports,
  documents, and on Android app usage and notifications.
- **Privacy you can check.** A SQLCipher-encrypted database with its key in the Keychain or
  Keystore, a live count of every network request the app makes, and one-tap deletion of
  everything.

## How it works

### System architecture

<p align="center"><img src="docs/images/diagram-architecture.png" alt="LifeCache system architecture: sources, on-device models, encrypted database, reconstruction engine and app" width="100%" /></p>

Solid arrows carry data. Dotted arrows are optional on-device models: when one isn't available
(an older phone, or Expo Go), the engine's own rules take over, with built-in word groups for
related words and template sentences for answers.

### The reconstruction pipeline

<p align="center"><img src="docs/images/diagram-pipeline.png" alt="The reconstruction pipeline: clean, segment, events, match plans, claims, conflicts, confidence, your answers" width="100%" /></p>

1. **Clean.** Location readings that jump implausibly are dropped, and the drop is recorded.
2. **Segment.** A hidden Markov model over location readings and geotagged photos splits the day
   into stays and moves.
3. **Events.** Stays and journeys become events; photos, messages and voice notes attach to the
   event they happened in.
4. **Match plans.** Calendar entries are matched to stays. A plan nobody turned up to stays a plan.
5. **Claims.** Every statement about an event is a claim, labelled evidence or inference, with
   the records it rests on.
6. **Conflicts.** Explicit rules find where records disagree.
7. **Confidence.** Each rule's scores are calibrated on simulated days, so "80% sure" is right
   about 80% of the time.
8. **Your answers.** When you settle a conflict, the timeline follows your answer.

### Answering a question

<p align="center"><img src="docs/images/diagram-answer.png" alt="Answering a question: parse, find events, write from claims, check every sentence" width="100%" /></p>

The writer only ever sees the numbered claims, never the raw data. The checker compares every
sentence against the claims it cites: times, places, people and quotes must match, and guesses
must say they are guesses. If one sentence fails, the whole draft is replaced by the template
account, so an answer can never state something the evidence doesn't support.

### Privacy model

<p align="center"><img src="docs/images/diagram-privacy.png" alt="Privacy model: everything stays on the phone, encrypted, with zero network requests" width="100%" /></p>

- There is no account, no analytics and no server. The Privacy tab counts every fetch, XHR and
  WebSocket the app's code opens, and shows the total.
- The database key is 32 random bytes created on first launch and stored with
  `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`, so it never leaves the device or its backups.
- Original files are never copied or changed: LifeCache keeps only what it needs, such as a
  photo's time and place or a document's title and date.

## Accuracy

Measured on 60 simulated days with a known ground truth: presentation days, class days and trips,
with wrong rooms, late starts, GPS dead zones and a dead phone mixed in.

| Metric                      |         LifeCache         | Stay-point baseline | Trusting the calendar |
| --------------------------- | :-----------------------: | :-----------------: | :-------------------: |
| Events found (F1)           |          **97%**          |         75%         |          33%          |
| Right place                 |         **100%**          |         97%         |          46%          |
| Evidence on the right event |          **97%**          |         81%         |          30%          |
| Planted conflicts caught    | **100%**, no false alarms |         0%          |          0%           |

- **Calibrated confidence:** Brier score 0.010 on 30 held-out days, against 0.026 for a constant
  guess.
- **Grounded writing:** all 2,604 sentences in 566 written answers pass the citation check.
- **Speed:** the demo day (37 pieces of evidence, 76 location readings) is rebuilt on the phone in
  about 21 ms.

These are simulated days with perfect text reading and named places, so accuracy on a real phone
will be lower. Method and full results: [docs/benchmark.md](docs/benchmark.md).

## Tech stack

| Layer            | Technology                                                                                                               |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------ |
| App              | Expo SDK 57, React Native 0.86, Expo Router, NativeWind, Reanimated                                                      |
| Engine           | Pure TypeScript, no platform code, 102 unit tests                                                                        |
| Storage          | SQLite with SQLCipher via `expo-sqlite`, key in `expo-secure-store`                                                      |
| On-device models | Apple Vision, Speech, NaturalLanguage and Apple Intelligence on iOS; ML Kit and the Android speech recogniser on Android |
| Native modules   | Swift and Kotlin: `lifecache-ocr`, `lifecache-ai`, `lifecache-android`                                                   |
| Testing          | LifeSim (simulated days with a known truth) and an accuracy benchmark against two baselines                              |

## Run it

### Android: install the APK

Download `LifeCache.apk` from the [latest release](https://github.com/priyansh-narang2308/lifecache/releases/latest)
and open it on an Android phone. The step-by-step guide is in [docs/install-android.md](docs/install-android.md).

### From source

Requires Node 26, pnpm 11 and, for iOS, Xcode 26.2 or later.

```bash
pnpm install
cd apps/mobile
pnpm ios            # development build on the iOS simulator, with the native modules
pnpm start --go     # or Expo Go: everything except the on-device models and encryption
```

Then tap **Get started → Try the demo day**, or load it from the Sources tab.

### Tests and benchmark

```bash
pnpm test                                                  # engine, LifeSim and benchmark tests
pnpm gen --count 60 --seed 2000 --out demo-packs/bench     # generate the 60 simulated days
pnpm bench --packs demo-packs/bench                        # run the accuracy benchmark
cd apps/mobile && pnpm typecheck
```

## Repository

| Path                                 | Contents                                                                                                                                                                                     |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`apps/mobile`](apps/mobile)         | The Expo / React Native app: screens, components, sources and native modules                                                                                                                 |
| [`packages/engine`](packages/engine) | The reconstruction engine                                                                                                                                                                    |
| [`tools/lifesim`](tools/lifesim)     | Generator for simulated days with a known truth                                                                                                                                              |
| [`tools/bench`](tools/bench)         | Accuracy benchmark against the truth and two baselines                                                                                                                                       |
| [`docs`](docs)                       | [PRD](docs/PRD.md), [architecture](docs/architecture.md), [benchmark](docs/benchmark.md), [design brief](docs/design-brief.md), [roadmap](docs/roadmap.md), [disclosure](docs/disclosure.md) |
| [`research`](research)               | Problem research, engine design and feasibility notes                                                                                                                                        |

## Disclosure

Third-party libraries, on-device models, synthetic demo data and AI-assisted development are listed in [docs/disclosure.md](docs/disclosure.md).

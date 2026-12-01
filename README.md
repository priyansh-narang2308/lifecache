# LifeCache

**Your phone remembers. LifeCache shows how.**

LifeCache rebuilds what happened in your day from the scattered data already on your phone
(photos, screenshots, voice notes, messages, calendar, location, app usage) and answers
questions like *"What happened at my presentation last Thursday?"* with a timeline that shows
its work. Every step is backed by a record you can open; every guess is labelled as a guess;
every conflict between records is pointed out. Nothing leaves the phone.

Built for SpectoV National Hackathon 2026 · App Development · **SNH-AD-05: Personal
Experience Reconstruction Engine**.

## What it does

- **Ask in plain words.** "Where was I last Thursday afternoon?", "Did lunch with Rohan &
  Aditi happen?" LifeCache finds the events, and an account is written where every sentence
  links to the records behind it.
- **Evidence, inference, conflict.** Solid cards are what a record directly shows. Dashed
  violet cards are worked out by a named rule ("probably arrived around 09:55"). Amber cards
  are where records disagree ("Calendar says Room 204; the photos and GPS say Seminar Hall B").
  You can settle a conflict and the timeline follows your answer.
- **Days.** A timeline for each day, with a map of where you went and how.
- **Sources.** Photos and screenshots (text read on the phone), calendar, LifeCache's own
  location log, voice notes (transcribed on the phone), WhatsApp and Google Timeline
  exports, documents, and on Android app usage and notifications.
- **Privacy you can check.** The database is encrypted (SQLCipher, key in the Keychain or
  Keystore). The Privacy tab counts every network request the app makes (none), shows what
  is stored, and deletes everything in one tap.
- **A demo day** (synthetic, clearly labelled) to try it without your own data.

## How accurate is it?

Measured on 60 simulated days with a known truth (presentation days, class days and trips,
with wrong rooms, late starts, GPS dead zones and a dead phone mixed in):

| | LifeCache | Stay-point baseline | Trusting the calendar |
| --- | --- | --- | --- |
| Events found (F1) | **97%** | 75% | 33% |
| Right place | **100%** | 97% | 46% |
| Evidence on the right event | **97%** | 81% | 30% |
| Planted conflicts caught | **100%** (no false alarms) | 0% | 0% |

Confidence is calibrated: Brier score 0.010 on 30 held-out days against 0.026 for a constant
guess. All 2,604 sentences of 566 written answers pass the citation check. These are simulated
days with perfect text reading and named places; accuracy on a real phone will be lower.
Details: [docs/benchmark.md](docs/benchmark.md).

## How it works

A pure-TypeScript engine (`packages/engine`) turns records into an *experience graph*:
a hidden Markov model splits the day into stays and moves, events get claims labelled
evidence or inference, rules find conflicts, and each rule's confidence is calibrated.
Questions are parsed into a time window, people, places and a topic; answers are written by
templates or by Apple Intelligence, and every sentence is checked against the claims it
cites before it is shown. Diagrams: [docs/architecture.md](docs/architecture.md).

## Run it

Tested with Node 26, pnpm 11 and Xcode 27 (the iOS development build needs Xcode 26.2 or later).

```bash
pnpm install
cd apps/mobile
pnpm start --go     # Expo Go: everything except the on-device models and encryption
pnpm ios            # Development build on the iOS simulator, with the native modules
```

Then tap **Get started → Try the demo day**, or load it from Sources.

Android: an install guide and the APK are in [docs/install-android.md](docs/install-android.md).

## Checks

```bash
pnpm test                                          # engine (96), LifeSim (22) and benchmark (23) tests
pnpm gen --count 60 --seed 2000 --out demo-packs/bench   # the 60 simulated days (about 30 MB, not committed)
pnpm bench --packs demo-packs/bench                # the accuracy benchmark
cd apps/mobile && pnpm typecheck
```

## Repository

| Path | What |
| --- | --- |
| `apps/mobile` | The Expo / React Native app and its native modules |
| `packages/engine` | The reconstruction engine (pure TypeScript) |
| `tools/lifesim` | Generator for simulated days with a known truth |
| `tools/bench` | Accuracy benchmark against the truth and two baselines |
| `docs` | [PRD](docs/PRD.md), [design brief](docs/design-brief.md), [architecture](docs/architecture.md), [benchmark](docs/benchmark.md), [roadmap](docs/roadmap.md) |
| `research` | Problem research, engine design, feasibility, phone validation plan |

## Disclosure

Third-party software, on-device models, fonts and AI assistance (this project was built with
Claude Code) are listed in [docs/disclosure.md](docs/disclosure.md).

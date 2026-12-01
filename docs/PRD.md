# LifeCache — Product Requirements Document

**Challenge:** SNH-AD-05 · LifeCache: Personal Experience Reconstruction Engine
**Hackathon:** SpectoV National Hackathon 2026 · App Development track
**Owner:** Priyansh Narang · **Status:** Draft v1 · **Last updated:** 12 Oct 2026
**Submission deadline:** 6 Dec 2026

> **One line:** LifeCache turns the scattered data on your phone into a timeline you can trust: every step backed by evidence, every guess labelled as a guess, and nothing leaving your device.

---

## 1. Problem

People capture their lives constantly (photos, screenshots, voice notes, chats, calendar entries) but it all lands in separate apps, and most of it is never looked at again. When they need to know _what actually happened_ (a presentation, a meeting, an incident), they dig through four or five apps and piece it together by hand, often giving up. AI assistants can summarise, but they don't separate what the data shows from what the model guessed, so the answer can't be trusted when it matters.

**Evidence** (full details and sources: [research/lifecache-pain-points.md](../research/lifecache-pain-points.md)):

- ~70% of smartphone photos are never revisited (Popsa 2026, 8,000 consumers); 80% of US smartphone owners have photos they haven't looked at since taking them (Mixbook).
- Screenshotting without review leaves people remembering _less_ than just looking (_Memory & Cognition_, 2026, 892 students).
- Every existing tool covers one silo: Google Photos (photos), Maps Timeline (location, now on-device only), Apple Journal (iPhone-only prompts), Microsoft Recall (PC screens, privacy backlash). Rewind/Limitless was shut down after Meta acquired it in Dec 2025.
- ~8.8 million Indians aged 60+ live with dementia (LASI-DAD 2023 estimate); in a 2007 case study, reviewing captured images helped a patient with amnesia recall ~80% of events vs ~49% with a written diary.

## 2. Target users

| User                                                       | Job to be done                                                                 | Why now                                                      |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------ |
| **Students & young professionals** (primary, demo persona) | "Reconstruct what happened at my presentation / class / meeting, and when."    | Highest capture volume; the brief's own example              |
| **People documenting an incident**                         | "Build a dated, sourced record of what happened, with guesses clearly marked." | Complaints, disputes and claims need objective timelines     |
| **People with memory difficulties and their caregivers**   | "Review yesterday with real cues: where I went, who I saw."                    | Large, growing need; cue-based review has evidence behind it |

## 3. Goals and success metrics

Targets, not claims: they are measured and reported honestly at submission, including misses.

| Goal                               | Metric                                                                                              | Target                                       |
| ---------------------------------- | --------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| Reconstruct real events accurately | Event detection F1 (temporal IoU ≥ 0.5) on 50 synthetic LifeSim days                                | ≥ 0.80                                       |
|                                    | Median start/end error                                                                              | ≤ 5 min                                      |
|                                    | Correct place per event                                                                             | ≥ 85%                                        |
| Catch problems in the data         | Recall of injected contradictions (wrong room, delay, gap, drift, forwarded photo, unattended plan) | ≥ 85%, precision ≥ 80%                       |
| Be honest about certainty          | Confidence calibration (Brier score)                                                                | Lower than the naive baseline                |
| Never invent facts                 | Narration sentences that pass the citation validator                                                | 100% shown (failures fall back to templates) |
| Fast, private, delightful          | Question → timeline on the phone                                                                    | ≤ 3 s after indexing                         |
|                                    | Data leaving the device by default                                                                  | 0 bytes                                      |
|                                    | New user → first reconstructed timeline (demo day)                                                  | ≤ 60 s                                       |

Every metric is compared against a **naive baseline** (everything sorted by file time), which the demo day's traps are designed to break.

## 4. Non-goals (v1)

- Cloud sync, accounts or multi-device.
- Continuous screen recording (Recall-style) or always-on audio.
- Reading SMS (a restricted permission that adds little to the demo).
- Feature parity on iOS for Android-only sources (app usage, notification log).
- Legal-grade or court-certified evidence.
- Social sharing or feeds.

## 5. Solution overview

A **pure-TypeScript reconstruction engine** runs on the phone. It ingests eight kinds of signals, segments the day into stays and moves, builds events, and attaches **claims** to each event. Every claim is labelled **Evidence** (one trustworthy observation) or **Inference** (with the rule or model that produced it), scored for confidence and checked for contradictions. The user asks a question in plain language and gets a timeline that shows its work. Full design: [research/reconstruction-engine-design.md](../research/reconstruction-engine-design.md).

How the brief's expected outputs are met:

| Brief requirement               | LifeCache feature                                                           |
| ------------------------------- | --------------------------------------------------------------------------- |
| Multimodal data ingestion       | 8 source adapters + LifeSim demo-day import                                 |
| Temporal event alignment        | Clock-aware time normalisation (EXIF, system events, received media, plans) |
| Event clustering                | Stay/move segmentation and event building                                   |
| Evidence confidence             | Calibrated log-odds confidence on every claim (High / Medium / Low)         |
| Missing-event inference         | Labelled inference rules (gap bridging, transit, plan support)              |
| Contradiction handling          | Six contradiction types, shown side by side, never hidden                   |
| Timeline reconstruction         | Question → timeline with cited narration                                    |
| Direct evidence vs AI inference | Solid evidence cards vs dashed inference cards, everywhere                  |

## 6. Features and priorities

**P0: must ship**

| Feature                    | Acceptance criteria                                                                                                                           |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| **Ask**                    | Typing "What happened during my presentation last Thursday?" returns the right day's event with context in ≤ 3 s; works offline               |
| **Reconstructed timeline** | Events in order; each shows time range, place, people and confidence; evidence vs inference is visible at a glance                            |
| **Event detail**           | Lists every claim with its evidence chips; tapping a chip opens the original photo, screenshot, audio (with transcript), message, file or map |
| **Contradiction cards**    | Each conflict shows both sides, which one is favoured and why, in plain language                                                              |
| **Data sources**           | Connect photos, screenshots, calendar, location, voice notes, documents and WhatsApp exports; shows status and item counts                    |
| **Load demo day**          | One tap imports the synthetic presentation day (clearly labelled synthetic)                                                                   |
| **On-device processing**   | No network calls by default; a privacy indicator shows "Data leaving device: none"                                                            |
| **Opening experience**     | Branded launch animation, then a 3-screen onboarding that explains evidence vs inference and the privacy promise                              |

**P1: should ship**

| Feature                          | Acceptance criteria                                                              |
| -------------------------------- | -------------------------------------------------------------------------------- |
| On-device OCR and speech-to-text | Screenshots and voice notes become searchable text on the phone                  |
| Android power sources            | App usage and notification log, with a guided "Allow restricted settings" setup  |
| Semantic search                  | "presentation" finds the slides, the audio and the hall photo                    |
| AI narration                     | On-device LLM writes the summary; every sentence cites claims; template fallback |
| Benchmark screen                 | Shows accuracy on synthetic days vs the naive baseline                           |
| Google Timeline import           | Past location history from the phone's Timeline export                           |

**P2: nice to have**

- Daily recap for memory support (big type, photo cues).
- "Was this right?" corrections that relabel places.
- Export an event as a sourced PDF report.

## 7. User experience

**Navigation:** four tabs, built with Expo Router and React Native Reusables.

| Tab            | Purpose                                                                             |
| -------------- | ----------------------------------------------------------------------------------- |
| **Ask** (home) | Question bar, suggested questions, recent reconstructions                           |
| **Days**       | Date strip → full reconstructed day                                                 |
| **Sources**    | Connected data, permissions, indexing progress, "Load demo day"                     |
| **Privacy**    | What's stored, what left the device (nothing), models downloaded, delete everything |

**Key flow (breadboard):**
Launch animation → onboarding (3 screens) → Sources: "Load demo day" or connect real data → indexing progress → **Ask** "What happened during my presentation last Thursday?" → timeline builds card by card → tap the amber card "Calendar says Room 204" → side-by-side explanation → tap a photo chip → original photo with its EXIF time and map pin → back → read the cited narration.

**Visual language:**

- Evidence = solid cards with a source icon and thumbnail.
- Inference = dashed, translucent cards that name their rule ("gap bridged", "plan not supported").
- Contradictions = amber cards with both sides.
- Confidence = a three-step meter (High / Medium / Low), never a fake-precise percentage on screen.
- Motion has meaning: the launch animation gathers scattered fragments into one timeline line (the product's idea in two seconds); timeline cards appear in time order as the engine "reconstructs".
- Dark and light themes, large tap targets, screen-reader labels on every card.

## 8. Technical approach

| Layer        | Choice                                                                                                          |
| ------------ | --------------------------------------------------------------------------------------------------------------- |
| App          | Expo SDK 57 development build, React Native (New Architecture), Expo Router, React Native Reusables, Reanimated |
| Engine       | `packages/engine`: pure TypeScript, shared by the app and a Mac benchmark runner                                |
| Storage      | expo-sqlite with SQLCipher encryption; FTS5 text search; optional sqlite-vec                                    |
| Native       | Kotlin Expo modules for usage stats and notification listener (Android)                                         |
| On-device AI | ML Kit OCR; Whisper speech-to-text; small embedding model; optional small LLM via React Native ExecuTorch       |
| Test data    | `tools/lifesim`: synthetic days with ground truth and injected problems                                         |

Feasibility and risks per data source: [research/technical-feasibility.md](../research/technical-feasibility.md).

**Development environment:**

| Capability                                          | iOS Simulator (iPhone 17 Pro) | Android emulator   | Android phone        |
| --------------------------------------------------- | ----------------------------- | ------------------ | -------------------- |
| UI, engine, demo-day import                         | ✅ daily development          | ✅                 | ✅                   |
| Photos with EXIF/GPS (`simctl addmedia` / adb push) | ✅                            | ✅                 | ✅ real data         |
| Calendar, voice recording, simulated location       | ✅                            | ✅                 | ✅ real data         |
| App usage, notification log                         | ✗ (Android-only)              | ✅ API testing     | ✅ real data         |
| On-device AI speed                                  | Not representative            | Not representative | ✅ final numbers     |
| **Demo video**                                      |                               |                    | **✅ recorded here** |

## 9. Privacy and trust

- All processing on the device; encrypted database; no account.
- Each source is opt-in and can be disconnected; "Delete everything" wipes the database and models.
- Optional cloud narration is off by default and would send only derived text, never photos, audio or GPS.
- Synthetic data is always watermarked and labelled as synthetic.

## 10. Demo plan (≈3-minute video)

1. **Hook (15 s):** "What happened at my presentation last Thursday?" Five apps open, nothing connects.
2. **Ask (30 s):** one question → the timeline reconstructs itself card by card.
3. **Trust (45 s):** evidence vs inference; open the photo with its EXIF time; the amber "Room 204 vs Seminar Hall B" conflict; the forwarded photo whose file time was wrong; the lunch that never happened.
4. **Real data (30 s):** the same flow on the real phone with real photos, calendar and app usage.
5. **Proof (30 s):** benchmark screen, accuracy vs the naive baseline on 50 synthetic days; airplane mode on, everything still works.
6. **Impact (30 s):** students, incident documentation, memory support.

## 11. Submission checklist (from the official rules)

| Required by the rules                              | Where it comes from                                                                                         |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Problem statement, target users                    | §1–2 of this PRD                                                                                            |
| Solution overview, key features                    | §5–6                                                                                                        |
| Technology stack, architecture/workflow            | §8 + engine design doc + architecture diagram                                                               |
| GitHub repository                                  | This repo, with honest commit history from 12 Oct 2026                                                      |
| Working demonstration / demo video                 | §10                                                                                                         |
| Documentation                                      | README, PRD, research docs                                                                                  |
| AI / model / dataset details                       | Models used, where they run, and LifeSim described as synthetic data                                        |
| Disclosure of significant third-party technologies | Dependencies list + AI-assisted development note in the README                                              |
| Originality                                        | Started 12 Oct 2026 with the organisers' approval (to be confirmed in writing), disclosed in the submission |

## 12. Judging rubric coverage

| Criterion (weight)                 | How LifeCache scores                                                                                                                                           |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Technical implementation (25%)     | Reconstruction engine (segmentation, place posteriors, claims, contradictions, calibrated confidence), on-device AI, native Android modules, encrypted storage |
| Innovation & originality (20%)     | Evidence vs inference with sources you can tap; contradictions shown not hidden; a benchmark with ground truth                                                 |
| Problem solving & impact (20%)     | Cited pain points; three user groups including memory support                                                                                                  |
| User experience (15%)              | Polished four-tab app, meaningful motion, one-question flow, accessible                                                                                        |
| Scalability & feasibility (10%)    | Runs offline on a mid-range phone; engine is incremental; no servers to scale                                                                                  |
| Presentation & demonstration (10%) | Scripted 3-minute story with real and synthetic data, measured results                                                                                         |

## 13. Timeline

| Dates          | Milestone                                                                                                                                  |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| 12 Oct ✅      | Research, LifeSim generator                                                                                                                |
| 13–26 Oct      | Engine v1 + benchmark runner on the Mac (first accuracy numbers)                                                                           |
| 27 Oct – 9 Nov | App shell: tabs, design system, launch animation, onboarding, demo-day import, timeline and event detail                                   |
| 10–23 Nov      | Real data adapters (photos, screenshots, calendar, location, voice, share intent; Android usage and notifications), OCR and speech-to-text |
| 24–30 Nov      | Narration, privacy screen, performance, testing on the Android phone                                                                       |
| 1–6 Dec        | Polish, final benchmark, docs, demo video, **submit by 6 Dec**                                                                             |

## 14. Risks

| Risk                                                                  | Mitigation                                                                             |
| --------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Early building questioned by judges                                   | Written confirmation from organisers; honest git history; disclosure in the submission |
| Restricted settings block usage/notification access on judges' phones | Optional sources with guided setup; "Load demo day" needs no permissions               |
| On-device AI too slow on the phone                                    | Engine needs no models; template narration; smaller Whisper model                      |
| Synthetic data looks staged                                           | Watermarked and disclosed; the demo also runs on real phone data                       |
| Scope creep                                                           | P0 first; P1 only after P0 passes acceptance criteria                                  |

## 15. Open questions

1. Organisers: written confirmation of pre-December building; are Winner/Runners-Up chosen overall or per track?
2. Phone model, Android version and RAM (decides on-device LLM and Whisper size; needed by mid-November).
3. One more LifeSim scenario (e.g. a trip day) so the benchmark isn't a single story?

---

### Appendix: references

- [Pain-point research](../research/lifecache-pain-points.md)
- [Technical feasibility](../research/technical-feasibility.md)
- [Reconstruction engine design](../research/reconstruction-engine-design.md)
- [LifeSim generator](../tools/lifesim/README.md)
- Official: [Challenge brief](https://snh.hiringspectov.com/tracks/app-dev/) · [Rules](https://snh.hiringspectov.com/rules/)

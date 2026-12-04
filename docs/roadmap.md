# LifeCache — Build Roadmap (40 tasks)

**Rule:** one task at a time. Each task ends running without errors on the simulator (and Android where relevant), with screenshots, then **stops for review**. The UI follows `docs/design-brief.md` and `docs/design/mockups.html`.

Status: ✅ done · 🔜 next · ⬜ to do

## Coverage of the brief (SNH-AD-05)

| Brief requirement               | Tasks                              |
| ------------------------------- | ---------------------------------- |
| Multimodal data ingestion       | T03, T14–T22, T24–T25              |
| Temporal event alignment        | engine ✅ · shown in T04, T13      |
| Event clustering                | engine ✅ · shown in T04, T05, T09 |
| Evidence confidence             | engine ✅ · T05, T08               |
| Missing-event inference         | engine ✅ · T04, T05, T08          |
| Contradiction handling          | engine ✅ · T04, T07               |
| Timeline reconstruction         | T04, T10–T13                       |
| Direct evidence vs AI inference | T04–T08, T12–T13, T27              |
| On-device system                | T14, T24–T28                       |

## A · Foundation

| #   | Task                                                                                             | Status |
| --- | ------------------------------------------------------------------------------------------------ | ------ |
| T01 | App shell: Expo SDK 57, Inter, dark splash, four Luma-style floating tabs, light/dark            | ✅     |
| T02 | Launch animation: blooms, fragments → Evidence Spark, gather chime + haptic, Get started, replay; dark only | ✅     |

## B · Demo day and timeline (the core experience)

| #   | Task                                                                                                                                             | Status |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------ |
| T03 | **Load demo day:** bundle the synthetic day; the engine reconstructs it on the phone; Sources hero card with result summary                      | ✅     |
| T04 | **Days timeline:** day header, sticky Morning/Afternoon/Evening pills, dashed rail, evidence/inferred/conflict cards revealed card by card       | ✅     |
| T05 | **Event detail:** tinted header, time/place/people, confidence, action row (Evidence · Map · Report), claims split into Evidence and Inferred    | ✅     |
| T06 | **Evidence viewer sheet:** photo with EXIF time and place, voice note player + transcript, message in context, screenshot, document, app session | ✅     |
| T07 | **Conflict sheet:** "Calendar says / Phone says", mini map with both pins and distance, why, correction buttons (saved)                          | ✅     |
| T08 | **"Why?" sheet:** the rule behind a claim, its evidence, confidence band, calibration note                                                       | ✅     |
| T09 | **Day map ribbon:** offline SVG map of the day's places and path (no map tiles, nothing leaves the phone)                                        | ✅     |

## C · Ask

| #   | Task                                                                                                                   | Status |
| --- | ---------------------------------------------------------------------------------------------------------------------- | ------ |
| T10 | **Question parser (on-device):** "last Thursday", "yesterday afternoon", dates, places, topics; unit-tested            | ✅     |
| T11 | **Ask screen:** ask bar, suggestions, recent reconstructions; answer → result screen                                   | ✅     |
| T12 | **Cited narration:** a short story of the event where every sentence links to its claims; validator; template fallback | ✅     |
| T13 | **Brief-style answer view:** numbered moments ("09:12 — Arrived at campus") with Evidence / Inferred labels            | ✅     |

## D · Real data on the phone (multimodal ingestion)

| #   | Task                                                                                                           | Status |
| --- | -------------------------------------------------------------------------------------------------------------- | ------ |
| T14 | **Encrypted local store:** expo-sqlite (SQLCipher) schema for observations, places, corrections, cached graphs; saved conflict answers feed back into reconstruction | ✅     |
| T15 | **Places:** label Home / campus / rooms ("use current location"), suggestions from frequent stays              | ✅     |
| T16 | **Photos & screenshots:** media library, EXIF time + GPS (ACCESS_MEDIA_LOCATION), incremental indexing         | ✅     |
| T17 | **Calendar** adapter                                                                                           | ✅     |
| T18 | **Location:** background logging + Google Maps Timeline import                                                 | ✅     |
| T19 | **Voice notes:** in-app recorder + import of shared audio                                                      | ✅     |
| T20 | **Share into LifeCache:** WhatsApp chat exports, PDFs and documents, with parsers                              | ✅     |
| T21 | **Android app usage** (Kotlin Expo module) + "Allow restricted settings" guide                                 | ✅ (to test on Android) |
| T22 | **Android notification log** (Kotlin Expo module)                                                              | ✅ (to test on Android) |
| T23 | **Sources tab:** one card per source with permission, status, counts, indexing progress                        | ✅     |

## E · On-device AI

| #   | Task                                                                        | Status |
| --- | --------------------------------------------------------------------------- | ------ |
| T24 | **Text recognition** for screenshots (on-device)                            | ✅ (to test in a build) |
| T25 | **Speech-to-text** for voice notes (on-device: Apple Speech / Android recogniser) | ✅ (to test in a build) |
| T26 | **Semantic search** for Ask topics (on-device embeddings, keyword fallback) | ✅     |
| T27 | **On-device narration model** (optional) behind the citation validator      | ✅ (to test in a build) |

## F · Trust, privacy and settings

| #   | Task                                                                                                      | Status |
| --- | --------------------------------------------------------------------------------------------------------- | ------ |
| T28 | **Privacy tab:** "0 bytes left this device" (network check), storage breakdown, models, delete everything | ✅     |
| T29 | **"How accurate is LifeCache?"** benchmark screen with charts                                             | ✅     |
| T30 | **Settings:** sound & haptics, synthetic-data badge, replay intro                                  | ✅     |
| T31 | **Onboarding:** three cards after the launch animation + permission primer                                | ✅     |

## G · Platform and quality

| #   | Task                                                                                                                                        | Status |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| T32 | **Android pass:** emulator + phone build, blur/dashed-border fallbacks, edge-to-edge, back gesture                                          | ✅ (to test on Android) |
| T33 | **iOS development build** (after the Xcode update) + performance pass, incl. virtualised lists (SectionList/FlatList) for multi-day history | ✅     |
| T34 | **Accessibility pass:** screen-reader labels, dynamic type, Reduce Motion, contrast                                                         | ✅     |
| T35 | **Empty, loading and error states** everywhere                                                                                              | ✅     |
| T36 | **Real-phone validation** + 3-day real accuracy study (`research/phone-validation-plan.md`)                                                 | ⏸ (needs you, later) |

## H · Submission

| #   | Task                                                                   | Status |
| --- | ---------------------------------------------------------------------- | ------ |
| T37 | README, architecture diagram, third-party and AI-assistance disclosure | ✅     |
| T38 | Demo video (≈4 min), uploaded to YouTube | ✅     |
| T39 | Release APK + install guide for judges                                 | 🔜 `v1.0.0` APK published on Dec 1; rebuild pending for Dec 2–4 changes |
| T40 | Final check against the official rules and submission form             | 🔜 rules audited; ready to submit |

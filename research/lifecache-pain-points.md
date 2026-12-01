# LifeCache — Pain-Point Research

SNH'26 · Track: App Development · Challenge: SNH-AD-05 LifeCache: Personal Experience Reconstruction Engine
Research date: 12 Oct 2026 (desk research; primary user interviews still to do — see last section)

---

## The problem in one sentence

People capture their lives constantly but in disconnected silos, rarely look back, and have no trustworthy way to answer "what actually happened?" — every existing tool covers one silo, and AI summaries can't tell you which parts are fact and which are guesses.

---

## Pain point 1 — We capture everything and revisit almost nothing

- A 2026 Popsa survey of 8,000 consumers (UK, US, France, Germany) found that **~70% of smartphone photos are never revisited**, and only 16% had looked back at more than a quarter of their photos in the past year. Younger adults (18–24) take nearly 3× as many photos as over-55s (1,468 vs 491 a year). *Self-reported survey; one study.*
- A Mixbook survey of 1,967 US smartphone owners found **80% have photos or videos they haven't looked at since the day they took them**.
- A 2026 Binghamton University study (*Memory & Cognition*, 7 experiments, 892 students) found people **remembered less of what they screenshotted than of what they simply viewed**. The authors say capture helps only if the images are actively reviewed as memory cues.

**Implication for LifeCache:** passive capture is not memory. Value comes from turning captures into cues you actually review, organised around events rather than files.

## Pain point 2 — Personal data is fragmented across silos

Each tool owns one slice of the day; none joins them into an event:

| Tool | What it covers | Gap |
|---|---|---|
| Google Photos "Ask Photos" (Gemini) | Photos only | Early reviews found it weak on questions about events and time |
| Google Maps Timeline | Location only | Moved on-device in 2024, web access removed; users who missed the Dec 2024 deadline risked losing history, and a separate bug deleted some users' Timeline data |
| Apple Journal (iOS 17.2+) | Suggests moments from photos, places, workouts | iPhone only; prompts you to write, doesn't reconstruct or verify events |
| Microsoft Recall | PC screen snapshots | PC only; heavy privacy/security backlash in 2024, made opt-in |
| Rewind / Limitless | Desktop + pendant capture | Acquired by Meta (Dec 2025); Rewind capture shut down, pendant discontinued |
| Lifelog Search Challenge systems (academic) | Search over wearable-camera lifelogs (CLIP/LLM retrieval) | Research systems for finding moments in a fixed dataset, not evidence-graded reconstruction from everyday phone data |

**Gap:** none of the products reviewed combines photos, screenshots, voice notes, location, calendar, messages, documents and app activity into a single event timeline on the phone.

## Pain point 3 — AI answers can't be trusted when it matters

- AI assistants produce fluent summaries but don't separate **what the data shows** from **what the model guessed**.
- When a reconstruction matters — a complaint, an attendance dispute, an insurance claim, a harassment report — that difference is everything. Guidance on documenting workplace harassment stresses **dated, timed, objective records with location, people present and what happened**, made close to the event and backed up.
- Recall's backlash shows people want this kind of archive **stored locally and under their control**, not silently collected.

**Implication:** the brief's "direct evidence vs AI inference" requirement is the product's core value, not a side feature. Every step should be traceable to its source, and every guess labelled as a guess.

## Pain point 4 — Memory loss is a large and growing problem

- LASI-DAD (2023) estimates **~8.8 million Indians aged 60+ live with dementia** (7.4% prevalence; model-based estimate from 2018–20 data), higher among women and in rural areas.
- In a 2007 SenseCam case study (Berry et al., *Neuropsychological Rehabilitation*), a patient with amnesia recalled **~80% of recent events after reviewing automatically captured images, versus ~49% with a written diary**, and the gains lasted months. *Single-patient study; the 2006 preliminary report gives slightly different figures.*

**Implication:** reviewing reconstructed, cue-rich timelines has evidence behind it as a memory aid. That gives LifeCache a credible social-impact story, which also fits an organiser named "SpectoVX Assistive Technology".

---

## Target users

**Primary (demo persona): college students and young professionals**
- Highest capture volume (see Popsa age data); their days already produce photos, screenshots of slides, WhatsApp messages, voice notes, calendar entries and document shares.
- Matches the brief's own example ("my college presentation last Thursday").
- Everyday jobs: "What did I do for the project last week?", "When did I submit that?", "What was said in that meeting?"

**High-stakes extension 1: people who need to document what happened**
- Workplace or campus incidents, harassment complaints, accidents, insurance claims, disputes.
- Need: a timeline with sources, where every guess is clearly labelled.

**High-stakes extension 2: people with memory difficulties, and their caregivers**
- Daily recap of where they went and who they saw, built from photos and location, reviewed as memory cues.

---

## Positioning (draft)

> **LifeCache turns the scattered data on your phone into a timeline you can trust — every step backed by evidence, every guess labelled as a guess, and nothing leaving your device.**

How the brief's requirements map to these pain points:

| Brief requirement | Pain point it answers |
|---|---|
| Multimodal data ingestion | Fragmentation (2) |
| Temporal event alignment + event clustering | Capture-never-revisit (1): organise by event, not file |
| Evidence confidence + evidence vs inference | Trust (3) |
| Missing-event inference | Gaps in capture (1, 4) |
| Contradiction handling | Trust (3), documentation use case |
| Timeline reconstruction | Memory support (4), the student use case |
| On-device system | Privacy (Recall backlash, Timeline moving on-device) |

---

## Still to do: primary research (strongly recommended)

Desk research isn't user validation. Judges score "Problem Solving & Impact" at 20%, and real quotes and numbers from real users are stronger than any statistic above.

**Plan:** a short Google Form to ~20–30 students, plus 5 quick conversations. Suggested questions:
1. In the last month, did you need to remember exactly what happened at an event (time, place, what was said)? What did you do?
2. Where did you look? (Photos / WhatsApp / screenshots / calendar / notes / memory)
3. How long did it take, and did you find it?
4. Would you trust an AI summary of your day? What would make you trust it?
5. Would you let an app read your photos, location and calendar if nothing left your phone?

Record the results honestly (counts and quotes) and use them in the submission's problem section.

---

## Sources

- Popsa "Memory Economy" research: [Dead Pixels Society](https://thedeadpixelssociety.com/popsa-research-reveals-most-smartphone-photos-are-never-revisited/), [Digital Information World](https://www.digitalinformationworld.com/2026/07/study-finds-70-of-smartphone-photos-are.html)
- Mixbook survey: [Dead Pixels Society](https://thedeadpixelssociety.com/mixbook-survey-the-states-that-phlush-away-the-most-memories/)
- Binghamton screenshot study (*Memory & Cognition*): [ConsumerAffairs](https://www.consumeraffairs.com/news/screenshots-are-supposed-to-help-you-remember-a-study-found-the-opposite-082626.html), [ScienceAlert](https://www.sciencealert.com/?p=214505)
- Google Ask Photos: [9to5Google](https://9to5google.com/2024/10/05/google-ask-photos-ai-rolling-out/), [TechRadar](https://www.techradar.com/computing/cloud-computing/google-photos-gets-a-massive-search-upgrade-and-opens-its-waitlist-for-black-mirror-style-ask-photos-feature)
- Google Maps Timeline: [Android Central](https://www.androidcentral.com/apps-software/google-maps-gets-rid-of-another-feature-on-web), [BGR](https://bgr.com/tech/google-maps-bug-is-deleting-timelines-and-there-might-not-be-a-fix/), [The Hacker News](https://thehackernews.com/2024/06/google-maps-timeline-data-to-be-stored.html)
- Apple Journal: [Apple Newsroom](https://www.apple.com/newsroom/2023/12/apple-launches-journal-app-a-new-app-for-reflecting-on-everyday-moments/)
- Microsoft Recall: [The Record](https://therecord.media/microsoft-reverses-course-recall-opt-in), [Malwarebytes](https://www.malwarebytes.com/?p=112236)
- Rewind/Limitless: [9to5Mac](https://9to5mac.com/2025/12/05/rewind-limitless-meta-acquisition/)
- Lifelog Search Challenge review 2022–24: [arXiv 2506.06743](https://arxiv.org/abs/2506.06743v2)
- Harassment documentation guidance: [CLAS BC / SHARP Workplaces](https://clasbc.net/tips-for-documenting-workplace-sexual-harassment/), [Trainual](https://trainual.com/manual/how-to-document-workplace-harassment)
- LASI-DAD dementia prevalence: [PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC9852797), [NIH Fogarty](https://www.fic.nih.gov/News/GlobalHealthMatters/march-april-2023/Pages/new-estimate-dementia-prevalence-magnitude-india-challenge.aspx)
- SenseCam case study (Berry et al. 2007): [Southampton eprints](https://eprints.soton.ac.uk/55416), [Microsoft Research](https://www.microsoft.com/en-us/research/?p=315176)

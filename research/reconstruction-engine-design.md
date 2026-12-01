# LifeCache — Reconstruction Engine Design

The engine turns raw phone signals into an **experience graph**: events, the claims made about them, the evidence behind each claim, and the contradictions between sources. It is the part judges will probe, so every step is deterministic, explainable and measurable.

---

## 1. Principles

1. **Evidence is never edited or deleted.** Cleaning, merging and resolving produce new *derived* records that point back to their sources.
2. **Every claim is either Evidence or Inference, never both.** Evidence = one observation asserts it with its own trustworthy timestamp. Inference = anything combined, extrapolated or guessed, always labelled with the rule or model that produced it.
3. **Conflicts are shown, not hidden.** The engine picks the most likely version and keeps the losing version visible with its reasons.
4. **The LLM never creates facts.** The reconstruction is pure, deterministic TypeScript. The LLM only parses questions and narrates verified claims, and every sentence must cite claim ids.
5. **Same code on Mac and phone.** The engine is a pure TypeScript package (`packages/engine`) with no React Native dependencies. It runs in the app and in a Mac benchmark runner against LifeSim packs.

## 2. Pipeline

```
 Phone sources / LifeSim pack
          │  adapters (one per source)
          ▼
 ① Observations ── ② Normalise time ── ③ Clean & flag outliers
          │
          ▼
 ④ Segment location into Stays and Moves
          │
          ▼
 ⑤ Attach every observation to an episode (time + place compatibility)
          │
          ▼
 ⑥ Build events (episodes + labels from calendar, text, apps, people)
          │
          ▼
 ⑦ Generate claims ── ⑧ Detect contradictions ── ⑨ Infer missing events
          │
          ▼
 ⑩ Score confidence ── ⑪ Experience graph (SQLite)
          │
          ▼
 Query → retrieve subgraph → timeline UI + cited narration
```

## 3. Data model

```ts
// ① The common shape every adapter produces
Observation {
  id, source: 'photo'|'screenshot'|'voice'|'location'|'calendar'|'message'|'usage'|'document',
  time: { at: Millis, end?: Millis, clock: ClockKind, uncertaintyMs: number },
  geo?: { lat, lng, accuracyM },
  text?: string,              // OCR, transcript, message body, title
  entities?: { people: string[], places: string[], apps: string[], files: string[] },
  provenance: { file?: string, origin: 'camera'|'whatsapp'|'system'|'user'|..., raw: Json },
}

ClockKind = 'exif'            // camera clock at capture (trustworthy)
          | 'system-event'    // OS event log: usage, notifications, location fixes
          | 'message-sent'    // chat timestamp
          | 'file-mtime'      // file modification time (weak for capture time)
          | 'received'        // forwarded media: arrival time, capture time unknown
          | 'planned'         // calendar: intention, not observation
```

```ts
Episode  { id, kind: 'stay'|'move', start, end, placeId?, centroid?, fixIds[] }
Event    { id, start, end, placeId?, title, kind, people[], episodeIds[] }
Claim    { id, eventId, type, value, interval, label: 'evidence'|'inference',
           rule: string, evidenceIds[], counterEvidenceIds[], confidence }
Contradiction { id, type, claimIds[], favoured: claimId, reason }
Place    { id, name, lat, lng, radiusM, source: 'user'|'calendar'|'text'|'cluster' }
```

Claim types: `presence(place, interval)`, `arrival(place, t)`, `departure(place, t)`, `action(kind, t)` (took photo, recorded audio, opened app, shared document, sent message), `activity(label, interval)` (presentation, meal, commute), `with(person, interval)`.

## 4. Stage details

### ② Time normalisation
- EXIF `DateTimeOriginal` is local wall time without an offset → interpret in the device's time zone.
- File names carry stamps (`IMG_20261126_102107`, `Screenshot_20261126-102107`): a cross-check against EXIF and mtime.
- **Forwarded media** (WhatsApp naming `IMG-YYYYMMDD-WA####`, no EXIF): the capture time is *unknown, at or before the receive time*. The engine stores an interval `[received − 24 h, received]` and narrows it using related messages ("you nailed it 🔥" right after a talk).
- Every observation gets an `uncertaintyMs` from its clock kind (EXIF ±1 min, system events ±5 s, planned ±15 min, received = open interval).

### ③ Cleaning and outlier flags
- **GPS drift:** a fix is an outlier if reaching it from its neighbours needs an implied speed above 30 m/s indoors-to-indoors, or its accuracy exceeds 75 m while both neighbours agree within 50 m. Outliers are flagged, not deleted.
- **Duplicates:** the same photo seen through two paths (camera and WhatsApp) is matched by perceptual hash and linked.

### ④ Stay/move segmentation
Implemented as a **hidden Markov model over known places** (plus an AWAY state). Each location reading, and each geotagged camera photo, is a noisy observation of the true place:
- Emission: 2-D Gaussian on distance to the place centre, variance = reading accuracy² + place radius². AWAY has the density of a reading 3σ from the nearest place.
- Transition: P(stay) = exp(−Δt / 60 min), so long gaps make a change of place more plausible without forcing one.
- Viterbi gives the place sequence; forward–backward gives each reading's posterior, used as place confidence.
- Boundaries sit halfway between the last reading at one place and the first at the next. Wide windows are reported as a time range with lower confidence.
- Stays shorter than 4 minutes with fewer than 3 readings become waypoints of the surrounding move.

Classic stay-point detection (Li et al., 2008; 100 m / 5 min, as in trackintel) is kept as a **baseline**. On the benchmark the HMM reaches 99% event F1 against 75% for stay-point detection ([docs/benchmark.md](../docs/benchmark.md)).

### ⑤ Place assignment
For a stay with centroid *c* and spread σ, the posterior over candidate places *p* within 500 m:

  P(p | c) ∝ prior(p) · exp(−d(c, p)² / (2(σ² + r_p²)))

plus an "unknown place" option. Place candidates come from user-labelled places, previously seen clusters, calendar locations geocoded to known places, and names mentioned in text ("Seminar Hall B"). That last step resolves the brief's classic case: the calendar says Room 204, but the GPS posterior strongly favours Seminar Hall B.

### ⑥ Event building
- Each stay becomes a candidate event; each move becomes a commute event.
- A stay is split when strong evidence marks a boundary inside it (a calendar block that started late, a burst of camera and messaging activity).
- Labels come from (in order): calendar overlap (≥50% overlap and no spatial contradiction), text in attached observations (OCR, transcripts, messages; matched by embeddings, FTS5 fallback), app categories (Maps + movement = commute; Camera + food words = meal), and people mentioned.
- Instant events (arrived, left) come from stay boundaries.

### ⑥b Plan matching rules (implemented)
- A plan matches the stay it overlaps most (≥ 30% of the plan or 15 min); stays elsewhere on the same site (≤ 600 m) can match, which is how a wrong room becomes a visible conflict.
- A plan **never** matches if it is at a different site, names a location that isn't a known place, or a message/note says it was cancelled or skipped ("HS101 cancelled today"). Online plans (Zoom, Meet) match on time alone.
- **Timetable splitting:** when two back-to-back plans fall inside one stay at rooms too close for GPS to separate (≤ max(80 m, 2 × median accuracy)), the stay is split at the timetable boundary. Each part is an inference labelled "from your timetable".
- **Forwarded photos with a place in the caption** ("Pics from the fort!") are attached to that place's most recent visit earlier the same day, as an inference (`caption-place`).

### ⑦ Claims: Evidence vs Inference

| Claim | Label | Rule |
|---|---|---|
| "Took a photo at 10:21" | Evidence | EXIF capture time |
| "Opened PowerPoint at 09:40" | Evidence | usage RESUMED event |
| "Shared Final_Presentation_v3.pdf at 10:45" | Evidence | outgoing message with attachment |
| "Recorded audio at 10:03" | Evidence | recording start (file name / metadata) |
| "Arrived at campus at 09:12" | Inference · rule `stay-start` | first fix of the campus stay (±fix interval) |
| "Presentation in Seminar Hall B" | Inference · rule `place-posterior` + text match | GPS posterior + voice note + message |
| "Still in the hall 10:25–10:58" | Inference · rule `bridge-gap` | same place before and after, phone activity during the gap |
| "Rohan's photo was taken during the talk" | Inference · rule `forwarded-capture-window` | receive time + message context |
| "Probably skipped the planned lunch" | Inference · rule `plan-unsupported` | calendar plan, no support, presence elsewhere, message says so |
| Narrated summary | Inference · model `llm-narration` | cites the claims above |

### ⑧ Contradiction detection

| Type | Test | Example from the demo day |
|---|---|---|
| Spatial | Calendar place differs from where ≥ 3 readings put you, and the two places are far enough apart for those readings to tell (> max(80 m, 2 × median accuracy)) | Calendar "Room 204" vs GPS "Seminar Hall B", 340 m apart |
| Temporal | Needs positive evidence: even the earliest possible arrival was > 10 min after the planned start, or a message/note at the time says it was late | "Prof is running late, starting around 10:12" |
| Physical | Implied speed between consecutive positions is impossible | Drifted indoor fixes |
| Provenance | Media time comes from a weak clock and disagrees with context | WhatsApp photo file time 10:52 vs talk 10:36–10:44 |
| Existence | Plan didn't match (cancelled, unknown location or different site) and you were somewhere else, or a message cancels it | 13:00 lunch skipped; HS101 cancelled while in the library |
| Self-report vs sensor | Text statement disagrees with sensors ("I'm at the library" vs GPS) | — |

Resolution: compute both sides' confidence (§5), favour the higher, store the loser with the reason, and surface the conflict as an amber card in the UI. Nothing is overwritten.

### ⑨ Missing-event inference

| Rule | When | Output |
|---|---|---|
| `bridge-gap` | No location fixes for < 90 min, the stays before and after are at the same place, no contradicting evidence | Presence continues; confidence decays with gap length and rises with in-gap phone activity (usage, messages, photos) |
| `unseen-trip` | Consecutive stays more than 1 km apart with nothing recorded between them (phone off) | "Travelled from A to B sometime between …" with the full uncertain window |
| `plan-supported` | Calendar block with supporting evidence in time and place | Activity label for that interval |
| `plan-unsupported` | Calendar block with no support or contradicting presence | "Probably didn't happen", shown as inference |
| `forwarded-capture-window` | Forwarded media | Capture interval narrowed by message context |

### ⑩ Confidence scoring
Each claim starts from a prior and adds log-likelihood ratios from supporting and contradicting evidence, assuming conditional independence across *sources* (not across observations from the same source, which are grouped first):

  logit(P) = logit(prior) + Σ_support w_s · LLR_s − Σ_counter w_c · LLR_c

- Starting reliabilities: EXIF time 0.98 · system events 0.97 · message timestamps 0.95 · GPS place (from §5 posterior) · OCR/transcript mentions 0.8 · calendar plans 0.6 · forwarded-media times 0.3.
- **Calibration:** reliabilities are fitted on the synthetic benchmark so that claims marked "80%" are right about 80% of the time (measured with a reliability diagram and Brier score). The UI shows three bands: High (≥ 0.85), Medium (0.6–0.85), Low (< 0.6).

## 5. Answering a question

1. **Parse** "What happened during my college presentation last Thursday?" → `{ date: 2026-11-26, topic: "presentation", placeHint: "college" }`. A deterministic parser handles relative dates and known places; the LLM only fills gaps and must return JSON that matches the schema.
2. **Retrieve** events on that date, ranked by topic similarity (embeddings over each event's text, FTS5 fallback) + calendar title match + place hint.
3. **Expand** to the surrounding context (arrival before, departure after) to build the subgraph.
4. **Render** the timeline: solid cards for evidence, dashed cards for inference, amber cards for contradictions.
5. **Narrate:** the LLM receives the claims as JSON with ids and returns `{ sentences: [{ text, claimIds[] }] }`. A validator rejects any sentence with no claim ids, unknown ids, or times/places not present in the cited claims. On failure, or with no model available, template narration is used.

## 6. Mapping to the brief

| Brief requirement | Where it's met |
|---|---|
| Multimodal data ingestion | ① adapters for all 8 sources + LifeSim pack importer |
| Temporal event alignment | ② time normalisation with clock kinds and uncertainty |
| Event clustering | ④ stay/move segmentation + ⑥ event building |
| Evidence confidence | ⑩ log-odds scoring, calibrated on the benchmark |
| Missing-event inference | ⑨ inference rules, each labelled |
| Contradiction handling | ⑧ six contradiction types, shown not hidden |
| Timeline reconstruction | §5 query → subgraph → timeline + cited narration |
| Direct evidence vs AI inference | ⑦ every claim labelled, with its rule or model |

## 7. Evaluation (on LifeSim packs, reported as synthetic-data results)

| Metric | Definition |
|---|---|
| Event detection | Precision/recall of events matched to truth events at temporal IoU ≥ 0.5 |
| Boundary error | Median minutes between predicted and true start/end |
| Place accuracy | Share of events assigned the correct place |
| Evidence attribution | Share of observations attached to the correct truth event |
| Contradiction detection | Precision/recall against the pack's injected anomalies |
| Calibration | Brier score and reliability diagram of claim confidences |
| Narration faithfulness | Share of sentences that pass the citation validator |

Baseline for comparison: a naive "sort everything by file time" timeline, which the forwarded photo, the wrong room and the planned-but-skipped lunch all break.

## 8. Scope

- **v1 (must have):** all 8 adapters (usage and notifications optional), stages ①–⑩, query + timeline, template narration, the benchmark runner.
- **v1.5 (should have):** on-device embeddings, on-device LLM narration, Google Timeline import.
- **Stretch:** perceptual-hash duplicate linking, user corrections fed back into place labels, people resolution across sources.

## Sources

- Stay-point detection: Li et al., "Mining user similarity based on location history", ACM SIGSPATIAL 2008 (doi 10.1145/1463434.1463477); [trackintel staypoint docs](https://trackintel.readthedocs.io/en/stable/modules/preprocessing.html); [arXiv 1904.09357](https://arxiv.org/pdf/1904.09357)
- Lifelog retrieval context: [State of the art in lifelog retrieval, LSC 2022–24 (arXiv 2506.06743)](https://arxiv.org/abs/2506.06743v2)

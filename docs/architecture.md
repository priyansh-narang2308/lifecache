# LifeCache architecture

Everything runs on the phone. There is no server, no account and no network call in
LifeCache's code; the Privacy tab counts every request to prove it.

## The whole system

```mermaid
flowchart TB
  subgraph Phone["The phone"]
    direction TB
    subgraph Sources["Sources (apps/mobile/lib/ingest)"]
      direction LR
      P[Photos and screenshots]
      C[Calendar]
      L[Location log]
      V[Voice notes]
      W[WhatsApp export]
      G[Google Timeline export]
      D[Documents]
      U["App usage (Android)"]
      N["Notifications (Android)"]
    end

    subgraph Native["On-device models (apps/mobile/modules)"]
      direction LR
      OCR["Text in screenshots<br/>Apple Vision · ML Kit"]
      STT["Voice transcripts<br/>Apple Speech · Android recogniser"]
      EMB["Related words<br/>Apple NaturalLanguage"]
      LLM["Answer writing<br/>Apple Intelligence"]
    end

    DB[("Encrypted database<br/>SQLite + SQLCipher<br/>key in Keychain / Keystore")]

    subgraph Engine["Reconstruction engine (packages/engine, pure TypeScript)"]
      direction TB
      R[reconstruct] --> Graph[Experience graph:<br/>events, claims, conflicts]
      Q[parseQuestion] --> A[answerQuestion]
      Graph --> A
      A --> Nar[narrate + validateNarration]
    end

    UI["App (Expo Router)<br/>Ask · Days · Sources · Privacy"]
  end

  Sources -->|records| DB
  OCR -.-> P
  STT -.-> V
  DB --> R
  Graph -->|cached| DB
  UI -->|question| Q
  EMB -.->|"other words for the topic"| A
  LLM -.->|"draft, checked sentence by sentence"| Nar
  Nar -->|"cited answer"| UI
  Graph --> UI
```

Solid arrows are data; dotted arrows are optional on-device models. When a model isn't
there (Expo Go, an older phone), the engine's own rules do the job: built-in word groups
for related words, template sentences for answers.

## Inside `reconstruct`

```mermaid
flowchart LR
  O[Records] --> F[Clean<br/>GPS outliers]
  F --> S[Segment<br/>HMM stays and moves]
  S --> E[Events<br/>stays, journeys,<br/>moments]
  E --> M[Match plans<br/>calendar vs where<br/>you actually were]
  M --> CL[Claims<br/>evidence or inference,<br/>each with its sources]
  CL --> CO[Conflicts<br/>wrong room, late start,<br/>plan that didn't happen…]
  CO --> CA[Confidence<br/>Platt-calibrated<br/>per rule]
  CA --> U[Your answers<br/>to conflicts applied]
  U --> GR[Experience graph]
```

1. **Clean**: drops GPS readings that jump implausibly and says so.
2. **Segment**: a hidden Markov model over location readings and geotagged photos splits the
   day into stays and moves, with unnamed places kept as places.
3. **Events**: stays and journeys, plus moments (a photo, a message) attached to the event
   they happened in.
4. **Match plans**: calendar entries are matched to stays; a plan nobody turned up to stays
   a plan.
5. **Claims**: every statement about an event is a claim, labelled *evidence* (one record
   says so) or *inference* (worked out by a named rule), with the records it rests on.
6. **Conflicts**: rules find where records disagree: the calendar names a room the GPS
   rules out, a session started late, a forwarded photo's time isn't when it was taken.
7. **Confidence**: each rule's scores are calibrated (Platt scaling) on simulated days, so
   "80% sure" means right about 80% of the time.
8. **Your answers**: when you settle a conflict, the timeline follows your answer; the
   records stay as they were.

## Answering a question

`parseQuestion` turns "my presentation last Thursday" into a time window, people, places
and a topic. `answerQuestion` finds the events that fit, widening the topic with related
words. `narrate` writes the account: by template, or by Apple Intelligence from the
numbered claims only. `validateNarration` checks every sentence against the claims it
cites (times, places, people, quotes, and that guesses say they are guesses). If any
sentence fails, the template account is shown instead.

## Where things live

| Path | What it is |
| --- | --- |
| `packages/engine` | The reconstruction engine. Pure TypeScript, no platform code, 96 tests. |
| `apps/mobile` | The Expo app: screens (`app/`), components, sources (`lib/ingest`), database (`lib/db`). |
| `apps/mobile/modules` | Native modules: `lifecache-ocr` (Swift/Kotlin), `lifecache-ai` (Swift/Kotlin), `lifecache-android` (Kotlin: app usage, notifications). |
| `tools/lifesim` | Generates simulated days with a known truth, and their evidence files. |
| `tools/bench` | Scores the engine against the truth and two baselines ([benchmark](benchmark.md)). |

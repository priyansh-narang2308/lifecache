# LifeCache — Benchmark Results (engine v0.2)

**Date:** 13 Oct 2026 · **Engine:** `packages/engine` · **Data:** 60 synthetic days from LifeSim, 20 each of three day types (`pnpm gen --count 60 --seed 2000`)

> **Read this first.** These are results on **synthetic data**, under two stated assumptions: perception is perfect (screenshot text and voice transcripts are read exactly, "oracle perception"), and the user's places are labelled. Each day has a random mix of injected problems. Real-phone accuracy will be lower and will be measured separately.

## How to reproduce

```bash
pnpm gen --count 60 --seed 2000 --out demo-packs/bench
pnpm bench --packs demo-packs/bench --fit   # fit calibration on every other day (30 days)
pnpm bench --packs demo-packs/bench         # score all 60 days
```

## The three day types

| Day type | What makes it hard |
|---|---|
| **Presentation day** | Calendar names the wrong room (340 m away); the session starts late; a 30-minute location gap; indoor GPS jumps; a forwarded photo with a misleading time; a planned lunch that never happens |
| **Class day** | Room 204 and Computer Lab 3 are only 60 m apart; the lab is a GPS dead zone; a class is cancelled while the student stays on the same campus |
| **Trip day** | Places kilometres apart; brunch starts 30 minutes late; the phone dies for over an hour, so a whole journey is missing; a friend forwards trip photos in the evening; a movie that never happens |

## Results (60 days)

| Metric | LifeCache | Stay-point (Li et al. 2008) | Calendar-trusting |
|---|---|---|---|
| Event F1 (temporal IoU ≥ 0.5) | **97%** | 75% | 33% |
| Event precision / recall | 99% / 95% | 66% / 88% | 82% / 22% |
| Median start/end error | **1.6 min** | 1.8 min | 16.3 min |
| Correct place (matched events) | **100%** | 97% | 46% |
| Evidence attached to the right event | **97%** | 81% | 30% |
| Arrivals/departures within 10 min | **93%** | 78% | 0% |
| Injected contradictions found | **100%**, precision **100%** | 0% | 0% |
| Location gaps bridged at the right place | 16 / 21 | — | — |
| Honest while the phone was off | 12 / 12 | — | — |
| Place/arrival/departure claims correct | 96% (979 claims) | — | — |
| Brier score, 30 held-out days | **0.010** vs 0.026 for a constant guess | — | — |
| Narration sentences passing the citation validator | **100%** (2,604 sentences, 566 answers) | — | — |

### By day type

| Day type | Event F1 (stay-point) | Correct place | Evidence attributed | Contradictions: recall / precision | Gaps bridged |
|---|---|---|---|---|---|
| Presentation | 100% (76%) | 100% | 98% | 100% / 100% | 6 / 9 |
| Class | 99% (68%) | 99% | 97% | 100% / 100% | 10 / 12 |
| Trip | 91% (80%) | 99% | 96% | 100% / 100% | — |

**Baselines.** *Stay-point* is the classic two-threshold method (100 m / 5 min) with nearest-place labelling. *Calendar-trusting* puts files in time order and takes the calendar's word for what happened where.

## What the numbers mean

- **Contradictions.** Every injected problem across 60 days was found, with no false alarms: wrong room, late start, GPS jumps, forwarded-photo times, cancelled classes and plans that never happened.
- **The class day's hard case.** Two rooms 60 m apart can't be separated by indoor GPS. The engine splits the stay along the timetable and says so ("Moved to Computer Lab 3 around 09:57, from your timetable"). It only accuses a calendar of naming the wrong room when the readings can actually tell the places apart.
- **"Started late" needs positive evidence:** either even the earliest possible arrival was after the start, or someone wrote that it was late at the time. Not using your phone in class is not evidence of a delay.
- **The trip day's lower F1** is the journey home made while the phone was dead. The engine doesn't invent it. It says "Travelled from Old Fort Gardens to Home sometime between 14:20 and 16:47; nothing was recorded on the way", and no confident claim during the phone-off period was wrong (12/12).
- **The 5 unbridged gaps** are days where, after a 30-minute gap, the only readings left were bounced GPS just before the person moved on. The departure is then reported as a time range with low confidence instead of a confident wrong time.
- **Calibration.** Confidence is Platt-scaled per rule, fitted on 30 days (every other day, so all three types are represented) and tested on the other 30. It clearly beats a constant guess. Synthetic calibration won't transfer exactly to real data.

## Known limitations

- Perception is assumed perfect; on-device OCR and speech-to-text errors are not yet modelled.
- Places are assumed labelled; unlabelled places appear as "an unnamed place".
- Three scenario types; real days are messier.
- Real-phone evaluation is still to come (see `research/phone-validation-plan.md`).

# LifeSim — synthetic day generator

Generates realistic, **clearly labelled synthetic** phone data for LifeCache, with a separate answer key so reconstruction accuracy can be measured.

Each pack has two layers that never mix:

- `evidence/` — what a phone would hold: JPEGs with EXIF time/GPS, a WhatsApp-forwarded photo with no metadata, Android-style screenshots, spoken voice notes (`.m4a`), a calendar `.ics`, a WhatsApp chat export, a PDF deck, a background location log and Android-style app-usage events. File modification times match the evidence.
- `truth/truth.json` — what really happened, the hidden problems, voice transcripts and which evidence belongs to which event. For scoring only; the app must never read it.

## Usage

```bash
pnpm gen                          # demo pack: seed 42, every hidden problem enabled
pnpm gen --seed 7                 # a different day
pnpm gen --count 50 --seed 1000   # benchmark set: 50 days, random subset of problems each
pnpm gen --no-audio               # skip text-to-speech (needed off macOS)
pnpm test
```

Packs are written to `demo-packs/` at the repo root (git-ignored).

## Scenario: presentation day

Follows the example in the SNH-AD-05 brief ("What happened during my college presentation last Thursday?"): commute, arrival on campus, breakfast, prep, a CS301 presentation session, the deck shared on WhatsApp, leaving the venue, celebration, going home.

Hidden problems the reconstruction engine has to handle:

| Problem | What the evidence looks like |
|---|---|
| `calendar_wrong_room` | Calendar says Room 204; GPS, a voice note and a chat message say Seminar Hall B (~300 m away) |
| `schedule_delay` | Calendar says 10:00; the session really started 10–14 minutes later |
| `location_gap` | ~30 minutes with no location fixes (battery saver) |
| `indoor_gps_drift` | Two indoor fixes jump 120–170 m with poor accuracy |
| `forwarded_photo_time` | A photo taken during the talk arrives over WhatsApp later: file time = receive time, no EXIF, no GPS |
| `photo_missing_gps` | A camera photo with EXIF time but no GPS |
| `calendar_unattended` | A planned 13:00 lunch that never happened (location says home; a message says it was skipped) |

`--anomalies all` (default for one pack) enables every problem; `random` (default for batches) enables each with probability 0.6; `none` leaves only the forwarded photo, which is inherent to the story.

## Honesty

Every image, screenshot and PDF is watermarked `SYNTHETIC · LifeSim`, and `manifest.json` sets `"synthetic": true`. Any results measured on these packs must be reported as results on synthetic data.

# LifeCache — Design Brief

**Status:** Draft v1 for approval · 13 Oct 2026
**Goal:** a calm, premium, Luma-quality app where the reconstruction _shows its work_. Judges score User Experience at 15% and Presentation at 10%, and the timeline is the demo.

---

## 1. Design principles

1. **Show the work.** Every step on screen can be tapped back to the photo, message or reading behind it. Trust is earned visually, not claimed.
2. **Honest certainty.** Evidence, inference and conflict each have their own visual grammar (solid, dashed, amber). It must be readable at a glance and without colour, by shape and label too.
3. **Calm, then alive.** Quiet, translucent surfaces and a lot of space; motion only where meaning happens: fragments assembling, the timeline reconstructing, a conflict opening.
4. **Private by feel.** Nothing looks like a cloud dashboard. On-device status is always one glance away.

## 2. Reference: what we take from Luma, and what we don't

Sources: the Luma iOS screens you shared, and measurements from Luma's public website (luma.com), which uses the same design system.

| Luma pattern            | Measured on luma.com                                                                                                                                                           | How LifeCache uses it                                                                                                                                   |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Barely-there cards      | Dark: `rgba(255,255,255,0.04)` fill + 1 px `rgba(255,255,255,0.04)` border, **24 px radius**, no shadow. Light: `rgba(255,255,255,0.8)` on `#F8F8F8`, 1 px white border        | All cards (events, evidence, sources)                                                                                                                   |
| Timeline list           | 2 px **dashed rail** `rgba(255,255,255,0.08)`, dots per day, time on top (16/400 at 50% opacity), title 20/500, icon rows for host and location, square thumbnail on the right | **The reconstructed day** is this exact shape, with evidence thumbnails                                                                                 |
| Frosted sticky day pill | `rgba(21,21,21,0.64)` + `blur(16px)`, fully rounded                                                                                                                            | Sticky day/time headers while scrolling a reconstruction                                                                                                |
| Three text levels       | Primary `#FFFFFF`, secondary `#D4D4D4`, tertiary `#959595`; meta at 50% opacity                                                                                                | Same hierarchy (with a contrast fix for light mode, §7)                                                                                                 |
| System typography       | `-apple-system, system-ui, Inter, Roboto…`; page title 28/600                                                                                                                  | Inter on both platforms for consistency, tabular figures for times                                                                                      |
| Pill buttons            | Translucent `rgba(255,255,255,0.08)`, radius 15+; white solid primary CTA                                                                                                      | Same; primary CTA is a solid pill ("Reconstruct", "Load demo day")                                                                                      |
| Floating tab bar        | Rounded floating bar with a highlighted "chip" behind the active tab (from your screenshot)                                                                                    | Our 4 tabs                                                                                                                                              |
| Event detail            | Background tinted from the cover art, big title, a row of 3 square action buttons (Register / Contact / More)                                                                  | Event detail tinted from its best photo; actions: **Evidence / Map / Report**                                                                           |
| Onboarding collage      | Tilted, overlapping event-poster cards on a soft gradient                                                                                                                      | Tilted _memory fragments_ (photo, voice waveform, chat bubble, calendar tile, map pin) that **assemble into a timeline**: our own animation and content |
| Bottom sheets           | Rounded sheet, radio cards, solid "Next" pill                                                                                                                                  | Conflict resolution and evidence viewer sheets                                                                                                          |

**Not taken:** Luma's logo, wordmark, pink brand colour (`#F98DBE`), gradients, illustrations, poster artwork, copy and exact screen layouts. LifeCache has its own name, accent colours and content.

## 3. Visual language

### Colour tokens

| Token         | Dark                            | Light                        | Use                                                     |
| ------------- | ------------------------------- | ---------------------------- | ------------------------------------------------------- |
| `bg`          | `#0E0E10`                       | `#F8F8F8`                    | Page                                                    |
| `card`        | `rgba(255,255,255,0.04)`        | `rgba(255,255,255,0.80)`     | Cards                                                   |
| `card-border` | `rgba(255,255,255,0.06)`        | `#FFFFFF`                    | Card outline                                            |
| `ink`         | `#FFFFFF`                       | `#151515`                    | Titles                                                  |
| `ink-2`       | `#D4D4D4`                       | `rgba(21,21,21,0.72)`        | Body                                                    |
| `ink-3`       | `rgba(255,255,255,0.50)`        | `rgba(21,21,21,0.56)`        | Meta: times, places (AA-compliant in light mode)        |
| `rail`        | `rgba(255,255,255,0.08)` dashed | `rgba(21,21,21,0.08)` dashed | Timeline rail                                           |
| `accent`      | `#8B7CFF`                       | `#6A5AE0`                    | LifeCache "recall" violet: inference, links, active tab |
| `conflict`    | `#FFB224`                       | `#C77A00`                    | Contradictions                                          |
| `ok`          | `#3DD68C`                       | `#14A464`                    | On-device / verified states                             |

**Brand gradient** (launch screen and hero only): violet `#8B7CFF` → coral `#FF7A90` → amber `#FFC46B`, soft and blurred, never behind text.

### Source colours (icon tiles, 32 px, 10 px radius, 14% tint)

| Photo           | Screenshot     | Voice            | Location       | Calendar         | Message         | App usage       | Document         |
| --------------- | -------------- | ---------------- | -------------- | ---------------- | --------------- | --------------- | ---------------- |
| Coral `#FF7A70` | Blue `#5B8CFF` | Violet `#B48CFF` | Mint `#3DD6B0` | Orange `#FF9F45` | Green `#4CD964` | Slate `#8A94A6` | Yellow `#F2C94C` |

### The evidence / inference / conflict grammar

| State        | Card                                                          | Label                                     | Icon                       | Text                                    |
| ------------ | ------------------------------------------------------------- | ----------------------------------------- | -------------------------- | --------------------------------------- |
| **Evidence** | Solid card, source thumbnail on the right                     | `Evidence` chip, neutral                  | Source icon (camera, mic…) | Primary ink                             |
| **Inferred** | **Dashed** 1.5 px accent border, 2% accent fill, no thumbnail | `Inferred · <rule in words>` chip, violet | Sparkle/branch icon        | Secondary ink, "Probably…" phrasing     |
| **Conflict** | Amber 8% fill, 1 px amber border                              | `Conflict` chip, amber                    | Split-arrows icon          | Both sides in one sentence + "Why" link |

Confidence is a **3-bar meter** (High / Medium / Low), never a fake-precise percentage on the main screens. Percentages appear only in the "Why?" detail.

### Typography (Inter, tabular numerals for times)

| Style      | Size / weight / line height | Use                              |
| ---------- | --------------------------- | -------------------------------- |
| Display    | 34 / 700 / 40               | Launch, hero numbers ("0 bytes") |
| Title      | 28 / 600 / 34               | Screen titles (Luma: 28/600)     |
| Headline   | 20 / 600 / 24               | Card titles on detail screens    |
| Card title | 17 / 600 / 22               | Timeline cards                   |
| Body       | 16 / 400 / 24               | Text                             |
| Meta       | 14 / 500 / 20 at `ink-3`    | Times, places, sources           |
| Caption    | 12 / 600 / 16, +2% tracking | Chips, labels                    |

### Shape, space, depth

- 4 pt grid; screen padding 16; card padding 16 (12 on the thumbnail side, like Luma).
- Radii: cards **24**, sheets 28, thumbnails 16, source tiles 10, chips and buttons fully rounded.
- No drop shadows; depth comes from translucency and `blur(16–24)` on sticky headers, the tab bar and sheets.
- Icons: **lucide** (bundled with React Native Reusables), 1.75 stroke.

### Motion (Reanimated)

- Standard spring: damping 18, stiffness 180. Durations 180–240 ms for taps, 320 ms for sheets.
- **Timeline reconstruct:** cards rise 12 px and fade in, 60 ms stagger, in time order; the rail "draws" downward as they appear.
- **Conflict open:** the amber card expands into a sheet with the two sides sliding apart.
- Haptics: light on chip toggles; success on "Reconstruction ready".
- Every animation respects the system "Reduce motion" setting (instant cross-fades instead).

## 4. Information architecture

Floating tab bar (4 tabs, frosted, active tab sits on a chip):

| Tab            | Purpose                                                       |
| -------------- | ------------------------------------------------------------- |
| **Ask** (home) | Ask bar, suggested questions, recent reconstructions          |
| **Days**       | Date strip → the full reconstructed day                       |
| **Sources**    | Connected data, permissions, indexing, "Load demo day"        |
| **Privacy**    | What's stored, what left the device (nothing), models, delete |

Pushed screens and sheets: Reconstruction result → Event detail → Evidence viewer (sheet) / Conflict (sheet) / Why? (sheet) · Onboarding (first launch) · Benchmark (from Privacy → "How accurate is this?").

## 5. Key screens (breadboards)

**1. Launch + onboarding**

- Launch (≈1.6 s): 6–8 tilted _memory fragments_ float on the soft brand gradient, then glide into a vertical dashed line and become the LifeCache mark. Wordmark + "Your phone remembers. LifeCache shows how." → solid pill **Get started**.
- 3 onboarding cards (swipe): ① "Scattered moments" (fragments) ② "Evidence vs inference" (one solid card, one dashed card, one amber card, explained in one line each) ③ "Stays on your phone" (lock + "0 bytes leave this device") → **Load demo day** (primary) / **Connect my data** (secondary).

**2. Ask**

- Title "Ask" + date.
- Large rounded ask bar: "What happened…".
- Suggestion chips: "My presentation last Thursday", "Where was I yesterday afternoon?", "When did I send the deck?".
- "Recent" list: compact reconstruction cards (title, date, 3 source icons, conflict count).

**3. Reconstruction result** (the demo moment)

- Header: the question as the title; one-line answer summary with source chips ("Built from 14 photos, messages and location readings").
- Frosted sticky time pill; dashed rail; cards reconstruct in order:
  `09:12 Arrived at campus · Inferred` → `09:40 Opened PowerPoint · Evidence` → `10:00 CS301 Presentation · Conflict (Room 204 vs Hall B)` → `10:21 Photo · Evidence [thumbnail]` → …
- Bottom: "Narration": cited paragraph; each sentence has tappable superscript chips that scroll to the card.

**4. Event detail**

- Background tinted from the event's best photo (blurred), large title, time range, place, people avatars, 3-bar confidence.
- Action row (3 square buttons): **Evidence** (count) · **Map** · **Report**.
- Sections: "What happened" (claims), "Conflicts", "Raw evidence" (grid of source tiles).

**5. Conflict sheet**

- Title: "Where was the presentation?"
- Two side-by-side columns: **Calendar says** Room 204 (plan) vs **Phone says** Seminar Hall B (9 readings, voice note, message), with a mini map showing both pins 340 m apart.
- "Why we chose Hall B" in one sentence. Buttons: **Looks right** (primary) / **It was Room 204** (records a correction).

**6. Evidence viewer (sheet)**

- Photo: full image, EXIF time, map pin, "Taken on this phone" vs "Received on WhatsApp — real time unknown".
- Voice note: waveform player + on-device transcript with highlighted place names.
- Message: bubble in context (2 before / 2 after).

**7. Days**

- Horizontal date strip (dots on days with data) → that day's timeline (same cards as §3), plus a mini map ribbon at the top.

**8. Sources**

- Hero card **Load demo day** (synthetic, labelled).
- One card per source: icon tile, name, status (Connected · 1,284 items / Needs permission / Android only), switch.
- Android "Allow restricted settings" guide as a 3-step sheet.

**9. Privacy**

- Hero stat: **0 bytes** "left this device" (Display 34/700, `ok` colour) + "Last checked just now".
- Storage breakdown bar by source; on-device models (OCR, speech, narration) with sizes; "Delete everything" (destructive, confirm).
- Link: "How accurate is LifeCache?" → Benchmark screen.

## 6. Components (React Native Reusables + custom)

| From React Native Reusables                                                                                 | Custom (built on RN Primitives + Reanimated)                                                                                                                                                                                                                   |
| ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Button, Card, Badge, Avatar, Switch, Progress, Separator, Dialog / AlertDialog, Tabs, Text, Tooltip, Select | `TimelineRail`, `EvidenceCard`, `InferenceCard`, `ConflictCard`, `ConfidenceMeter`, `SourceTile`, `FrostedPill` (sticky day/time), `FloatingTabBar`, `AskBar`, `SuggestionChip`, `StatHero`, `FragmentCollage` (launch), `CitedNarration`, `ComparisonColumns` |

## 7. Accessibility

- Contrast: all body and meta text ≥ 4.5:1. Luma's light-mode meta (36% ink on `#F8F8F8`) fails this, so LifeCache uses 56%.
- Evidence / inference / conflict differ by **shape and label**, not colour alone (colour-blind safe).
- Every card has a screen-reader label: "Inferred: arrived at campus around 9:12, medium confidence. Double tap for why."
- Dynamic type up to XL without truncating times; 44 pt minimum touch targets; Reduce Motion respected.

## 8. Voice and copy

- Plain and specific: "Arrived at campus around 09:12", "Probably stayed in Seminar Hall B (no location data 10:29–11:03, phone in use 6 times)".
- Guesses always start with "Probably" or give a range. Never "AI thinks".
- Labels users see: **Evidence**, **Inferred**, **Conflict**, **Why?**
- Synthetic data is always marked "Demo day · synthetic".

## 9. Demo moments to design for

1. Fragments assembling into the timeline (launch).
2. One question → the day reconstructs card by card.
3. Tap the amber card → "Calendar says Room 204 / Phone says Hall B", map with both pins.
4. Tap a forwarded photo → "Received at 11:06 · real time unknown".
5. Privacy → "0 bytes left this device" with airplane mode on.

## 10. Open decisions for you

1. **Default theme:** dark (Luma-like, best for the demo video) or follow the system? _Recommendation: follow system, demo in dark._
2. **Accent:** "recall violet" `#8B7CFF` as proposed, or another colour?
3. **Font:** Inter on both platforms (consistent) or system fonts (SF Pro / Roboto)?

## 11. Decisions (final, 14 Oct 2026)

- **Font:** Inter on both platforms.
- **Logo:** concept A, "Evidence Spark" (four petals for photo, voice, place and plan meeting at one point). See `docs/design/logo-concepts.html`.
- **Motion and layout:** Luma-style feel throughout: soft drifting colour blooms, tilted cards floating in on springs, smooth sheets, frosted floating pill tab bar. Our own logo and content, not Luma's assets.
- **Launch animation:** fragments float in → gather into the spark → "lifecache" rises (≈2 s; Reduce Motion = fade).
- **Launch sound:** one short, soft "gather" chime (≈0.4 s) exactly when the four cards meet, paired with a light haptic. Our own synthesised sound (no licensed audio). Respects the phone's silent mode, plays only on the first launch animation, and can be turned off in Settings.

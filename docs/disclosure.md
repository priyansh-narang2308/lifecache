# Disclosure: third-party work and AI assistance

## How LifeCache was built

LifeCache was built by Priyansh Narang, solo, for SpectoV National Hackathon 2026
(App Development track, SNH-AD-05). Development started on 1 December 2026 during
the 1–6 December 2026 build phase, and the full history is in this repository's commits.
Nothing was copied in from an earlier project.

### AI assistance

- **Claude Code** (Anthropic's coding assistant) was used throughout: research write-ups,
  the PRD and design documents, the engine, the app, the native modules, tests and these
  docs. Priyansh set the direction and made the product and design decisions (the problem,
  the dark Luma-style look, the logo and launch animation, which features to build and
  in what order), and reviewed and tested each step on the simulator before it was
  committed.
- **The app itself uses only on-device AI**, listed below. No cloud model is called, and no
  personal data is sent anywhere.
- The accuracy numbers come from simulated days with a known truth ([benchmark](benchmark.md)),
  not from a model grading itself.

## On-device models the app uses

| What                        | iPhone                                                                              | Android                                                                                                                            |
| --------------------------- | ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Text in screenshots         | Apple Vision (built into iOS)                                                       | Google ML Kit Text Recognition, Latin model bundled in the app (`com.google.mlkit:text-recognition`, Google APIs Terms of Service) |
| Voice note transcripts      | Apple Speech, on-device recognition only                                            | Android `SpeechRecognizer`, on-device (Android 13+)                                                                                |
| Related words for questions | Apple NaturalLanguage word embeddings                                               | Built-in word groups (LifeCache's own)                                                                                             |
| Writing answers             | Apple Intelligence (Foundation Models), every sentence checked against the evidence | Template sentences (LifeCache's own)                                                                                               |

## Software

The app is built on open-source software. Main dependencies (all used unmodified):

| Package                                                                                                                                                                                           | Licence    | Used for                                                       |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | -------------------------------------------------------------- |
| Expo SDK 57 (`expo`, `expo-router`, `expo-sqlite`, `expo-location`, `expo-media-library`, `expo-calendar`, `expo-audio`, `expo-file-system`, `expo-secure-store`, `expo-local-authentication`, `expo-print`, `expo-sharing`, `expo-haptics`, `expo-blur`, …) | MIT        | App framework, navigation, device APIs                         |
| React 19, React Native 0.86                                                                                                                                                                       | MIT        | UI                                                             |
| SQLCipher (through `expo-sqlite`)                                                                                                                                                                 | BSD-style  | Encrypting the database                                        |
| React Native Reusables, `@rn-primitives/*`                                                                                                                                                        | MIT        | Starting template and UI primitives                            |
| NativeWind 4, Tailwind CSS 3, `tailwind-merge`, `clsx`                                                                                                                                            | MIT        | Styling                                                        |
| `class-variance-authority`                                                                                                                                                                        | Apache-2.0 | Component variants                                             |
| `react-native-reanimated`, `react-native-worklets`                                                                                                                                                | MIT        | Animation                                                      |
| `react-native-svg`                                                                                                                                                                                | MIT        | Drawing the day map, timeline rail and logo                    |
| `react-native-screens`, `react-native-safe-area-context`                                                                                                                                          | MIT        | Navigation and layout                                          |
| `lucide-react-native`                                                                                                                                                                             | ISC        | Icons                                                          |
| `pdf-lib`                                                                                                                                                                                         | MIT        | Reading a PDF's title and dates                                |
| `fflate`                                                                                                                                                                                          | MIT        | Opening WhatsApp exports and Office files (both are zip files) |

Development tools: TypeScript (Apache-2.0), Vitest (MIT), tsx (MIT), and for generating the
simulated days, `sharp` (Apache-2.0) and `piexifjs` (MIT).

## Fonts, images and sound

- **Inter** by Rasmus Andersson, through `@expo-google-fonts/inter` (SIL Open Font License 1.1).
- **Logo, app icons and launch art**: original, drawn in code (`apps/mobile/scripts/generate-brand-assets.mjs`).
- **Launch chime**: original, synthesised in code (`apps/mobile/scripts/generate-gather-sound.mjs`).
- **Demo day**: entirely made up by LifeSim (`tools/lifesim`): the person, places, messages,
  photos and recordings are synthetic, and the photos are watermarked "SYNTHETIC · LifeSim".
  The place names are invented; their coordinates are near Pune.
- **Design reference**: the look follows Luma's design language (translucent cards, dashed
  timeline rail, frosted pills). No Luma assets, code or branding are used.

## Research sources

Statistics quoted in the PRD and pitch come from published sources, cited in
[research/lifecache-pain-points.md](../research/lifecache-pain-points.md).

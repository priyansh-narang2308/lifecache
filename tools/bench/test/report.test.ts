import { describe, expect, it } from "vitest";
import { narrate, parseQuestion, type Answer, type Claim, type EngineConfig, type ExperienceGraph } from "@lifecache/engine";
import { formatAnswerReport, formatEventReport, type ReportBrief } from "../../../apps/mobile/lib/report";

const IST = 330;
const ist = (h: number, m = 0) => Date.UTC(2026, 10, 26, h, m) - IST * 60_000;

const config: EngineConfig = {
  utcOffsetMinutes: IST,
  places: [{ id: "hall", name: "Seminar Hall B", lat: 18.532, lng: 73.848, radiusM: 25, aliases: ["Hall B"] }],
};

const claims: Claim[] = [
  {
    id: "c-pres",
    eventId: "ev1",
    type: "presence",
    statement: "At Seminar Hall B (6 location readings)",
    at: ist(9, 58),
    end: ist(11, 17),
    label: "inference",
    rule: "place-model",
    evidenceIds: [],
    counterEvidenceIds: [],
    confidence: 0.9,
  },
  {
    id: "c-voice",
    eventId: "ev1",
    type: "action",
    statement: 'Recorded a voice note: "We are in Hall B"',
    at: ist(10, 15),
    label: "evidence",
    rule: "recording-start",
    evidenceIds: ["v1"],
    counterEvidenceIds: [],
    confidence: 0.95,
  },
  {
    id: "c-arr",
    eventId: "ev1",
    type: "arrival",
    statement: "Arrived around 09:58",
    at: ist(9, 58),
    label: "inference",
    rule: "bridge-gap",
    evidenceIds: [],
    counterEvidenceIds: [],
    confidence: 0.72,
  },
];

const graph: ExperienceGraph = {
  observations: [
    { id: "v1", source: "voice", time: { at: ist(10, 15), clock: "system-event" }, text: "We are in Hall B", label: "Voice note", meta: {} },
  ],
  episodes: [],
  outlierFixIds: [],
  events: [
    {
      id: "ev1",
      kind: "stay",
      title: "CS301 Project Presentation",
      start: ist(9, 58),
      end: ist(11, 17),
      placeId: "hall",
      observationIds: ["v1"],
      people: ["Aditi", "Rohan"],
      confidence: 0.88,
    },
  ],
  claims,
  contradictions: [
    {
      id: "cx1",
      type: "spatial",
      eventId: "ev1",
      summary: "Calendar says Room 204, but readings place you at Seminar Hall B.",
      favouredIds: ["v1"],
      disputedIds: [],
      reason: "GPS and voice note",
    },
  ],
};

describe("report formatting", () => {
  it("formats an answer report with citations, evidence/inferred labels, conflicts and zero-upload footer", () => {
    const question = "What happened during my presentation last Thursday?";
    const parsed = parseQuestion(question, {
      now: Date.UTC(2026, 11, 2, 12, 30),
      utcOffsetMinutes: IST,
      places: config.places,
    });
    const answer: Answer = { question: parsed, status: "answered", eventIds: ["ev1"] };
    const narration = narrate(answer, graph, config);
    const brief: ReportBrief = {
      groups: [
        {
          event: graph.events[0]!,
          placeName: "Seminar Hall B",
          moments: [
            {
              kind: "conflict",
              at: ist(10, 0),
              conflict: graph.contradictions[0]!,
              title: "Room 204 or Seminar Hall B?",
              detail: "Calendar says: Room 204 · Phone says: Seminar Hall B",
            },
            {
              kind: "claim",
              at: ist(10, 15),
              claim: claims[1]!,
              source: "voice",
              tone: "evidence",
            },
            {
              kind: "claim",
              at: ist(9, 58),
              claim: claims[2]!,
              tone: "inferred",
            },
          ],
        },
      ],
    };

    const report = formatAnswerReport({ question, answer, brief, narration, graph, config, synthetic: true });
    expect(report).toContain(`LifeCache: ${question}`);
    expect(report).toContain("Synthetic demo day");
    expect(report).toContain("[1]");
    expect(report).toContain("1. [Conflict] Room 204 or Seminar Hall B?: Calendar says: Room 204 · Phone says: Seminar Hall B");
    expect(report).toContain('2. [Evidence] 10:15 · Recorded a voice note: "We are in Hall B"');
    expect(report).toContain("3. [Inferred] 09:58 · Arrived around 09:58 (bridge-gap)");
    expect(report).toContain("Generated on-device by LifeCache · 0 bytes uploaded");
  });

  it("formats a single event report with confidence, people, conflicts, evidence and inferences", () => {
    const report = formatEventReport({ event: graph.events[0]!, graph, config });
    expect(report).toContain("CS301 Project Presentation");
    expect(report).toContain("Place: Seminar Hall B");
    expect(report).toContain("People: Aditi, Rohan");
    expect(report).toContain("Confidence: High confidence (88%)");
    expect(report).toContain("- [Conflict] Calendar says Room 204, but readings place you at Seminar Hall B.");
    expect(report).toContain('- [Evidence] 10:15 · Recorded a voice note: "We are in Hall B"');
    expect(report).toContain("- [Inferred] 09:58 · Arrived around 09:58 (bridge-gap)");
  });
});

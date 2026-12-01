import { describe, expect, it } from "vitest";
import type { Answer } from "../src/answer";
import { narrate, validateNarration } from "../src/narrate";
import type { Claim, EngineConfig, ExperienceGraph } from "../src/types";

const IST = 330;
/** 26 Nov 2026 at a local (IST) clock time. */
const at = (h: number, m = 0) => Date.UTC(2026, 10, 26, h, m) - IST * 60_000;

const config: EngineConfig = {
  utcOffsetMinutes: IST,
  places: [
    { id: "hall", name: "Seminar Hall B", lat: 18.532, lng: 73.848, radiusM: 25, aliases: ["Hall B"] },
    { id: "room", name: "Room 204", lat: 18.53, lng: 73.85, radiusM: 15 },
  ],
};

const claim = (id: string, rest: Partial<Claim>): Claim => ({
  id,
  eventId: "ev1",
  type: "action",
  statement: "",
  at: at(10),
  label: "evidence",
  rule: "recording-start",
  evidenceIds: [],
  counterEvidenceIds: [],
  confidence: 0.9,
  ...rest,
});

const graph: ExperienceGraph = {
  observations: [
    { id: "voice", source: "voice", time: { at: at(10, 15), clock: "system-event" }, text: "We are in Hall B, it starts at 10:40", label: "Voice note", meta: {} },
    { id: "msg", source: "message", time: { at: at(10, 5), clock: "message-sent" }, text: "On my way", label: "Message", meta: { sender: "Rohan", chat: "Team" } },
  ],
  episodes: [],
  events: [{ id: "ev1", kind: "stay", title: "At Seminar Hall B", start: at(10), end: at(11), placeId: "hall", observationIds: ["voice", "msg"], people: [], confidence: 0.9 }],
  claims: [
    claim("present", { type: "presence", label: "inference", rule: "place-model", statement: "At Seminar Hall B (5 location readings)", end: at(11) }),
    claim("note", { at: at(10, 15), statement: 'Recorded a voice note: "We are in Hall B"', evidenceIds: ["voice"] }),
    claim("rohan", { at: at(10, 5), rule: "message-timestamp", statement: 'Rohan messaged: "On my way"', evidenceIds: ["msg"] }),
    claim("left", { type: "departure", label: "inference", rule: "stay-boundary", statement: "Left Seminar Hall B", at: at(11) }),
  ],
  contradictions: [],
  outlierFixIds: [],
};

const check = (text: string, claimIds: string[]) => validateNarration([{ text, claimIds }], graph, config);

describe("validateNarration", () => {
  it("accepts sentences backed by the claims they cite", () => {
    expect(check("Location readings put you at Seminar Hall B from 10:00 to 11:00.", ["present"])).toEqual([]);
    expect(check('At 10:15 you recorded a voice note: "We are in Hall B, it starts at 10:40".', ["note"])).toEqual([]);
    expect(check("Rohan messaged you at 10:05.", ["rohan"])).toEqual([]);
  });

  it("rejects sentences with no citation or unknown citations", () => {
    expect(check("You were at Seminar Hall B.", [])).toEqual(["Sentence 1 cites no claims"]);
    expect(check("You were at Seminar Hall B.", ["nope"])).toEqual(["Sentence 1 cites unknown claims: nope"]);
  });

  it("rejects times the cited claims don't support, but not times inside quotes", () => {
    expect(check("At 10:40 you recorded a voice note.", ["note"])).toEqual(["Sentence 1 says 10:40, which none of its claims support"]);
    expect(check('You said "it starts at 10:40" at 10:15.', ["note"])).toEqual([]);
  });

  it("accepts a time written in a cited claim", () => {
    const window = { ...graph, claims: [...graph.claims, claim("vague", { type: "departure", label: "inference", rule: "stay-boundary", statement: "Left Seminar Hall B sometime between 10:50 and 11:30", at: at(11) })] };
    expect(validateNarration([{ text: "You left sometime between 10:50 and 11:30.", claimIds: ["vague"] }], window, config)).toEqual([]);
  });

  it("rejects places and people the cited claims don't mention", () => {
    expect(check("At 10:15 you recorded a voice note in Room 204.", ["note"])).toEqual(["Sentence 1 names Room 204, which its claims don't"]);
    expect(check("At 10:15 you recorded a voice note for Rohan.", ["note"])).toEqual(["Sentence 1 names Rohan, who its claims don't mention"]);
  });

  it("requires inferences to be worded as judgements", () => {
    expect(check("You left at 11:00.", ["left"])).toHaveLength(1);
    expect(check("You left around 11:00.", ["left"])).toEqual([]);
    // Citing a record as well makes it a mixed statement, which may be plain.
    expect(check("You were at Seminar Hall B and recorded a note at 10:15.", ["present", "note"])).toEqual([]);
  });
});

describe("narrate", () => {
  const answer: Answer = {
    question: { text: "", placeIds: [], excludedPlaceIds: [], people: [], topics: [], asks: "what" },
    status: "answered",
    eventIds: ["ev1"],
  };

  it("uses the template when there is no model", () => {
    const n = narrate(answer, graph, config);
    expect(n.source).toBe("template");
    expect(n.sentences.length).toBeGreaterThan(0);
    expect(validateNarration(n.sentences, graph, config)).toEqual([]);
  });

  it("keeps a model's narration when every sentence checks out", () => {
    const n = narrate(answer, graph, config, () => [{ text: "You were probably at Hall B until about 11:00.", claimIds: ["present"] }]);
    expect(n.source).toBe("model");
  });

  it("falls back to the template, with reasons, when a model invents something", () => {
    const n = narrate(answer, graph, config, () => [{ text: "You gave your talk in Room 204 at 10:30.", claimIds: ["present"] }]);
    expect(n.source).toBe("template");
    expect(n.rejected).toEqual([
      "Sentence 1 says 10:30, which none of its claims support",
      "Sentence 1 names Room 204, which its claims don't",
      'Sentence 1 states an inference as fact; it needs wording like "probably" or "around"',
    ]);
  });

  it("falls back when the model fails", () => {
    const n = narrate(answer, graph, config, () => {
      throw new Error("out of memory");
    });
    expect(n).toMatchObject({ source: "template", rejected: ["Generator failed: out of memory"] });
  });
});

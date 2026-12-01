import { describe, expect, it } from "vitest";
import { hedgeInferences, narrationPrompt, parseNarration } from "../src/model-narration";
import { narrate } from "../src/narrate";
import { reconstruct } from "../src/reconstruct";
import type { EngineConfig, KnownPlace, Observation } from "../src/types";

const MIN = 60_000;
const T0 = Date.UTC(2026, 10, 26, 4, 0); // 09:30 IST
const HALL: KnownPlace = { id: "hall", name: "Seminar Hall B", lat: 18.532, lng: 73.848, radiusM: 30 };
const config: EngineConfig = { utcOffsetMinutes: 330, places: [HALL] };
const fix = (m: number): Observation => ({
  id: `fix-${m}`,
  source: "location",
  time: { at: T0 + m * MIN, clock: "system-event" },
  geo: { lat: HALL.lat, lng: HALL.lng, accuracyM: 15 },
  label: "Location reading",
  meta: {},
});
const photo: Observation = { id: "p1", source: "photo", time: { at: T0 + 30 * MIN, clock: "exif" }, geo: { lat: HALL.lat, lng: HALL.lng }, label: "Photo", meta: {} };
const graph = reconstruct([...[0, 10, 20, 40, 50, 60].map(fix), photo], config);
const answer = {
  question: { text: "What did I do in the hall?", placeIds: [], excludedPlaceIds: [], people: [], topics: [], asks: "what" as const },
  status: "answered" as const,
  eventIds: graph.events.map((e) => e.id),
};

describe("model narration", () => {
  const { instructions, prompt, numbered } = narrationPrompt(answer, graph, config);
  const numberOf = (rule: string) => [...numbered].find(([, id]) => graph.claims.find((c) => c.id === id)?.rule === rule)![0];

  it("gives the model the question and the claims, numbered, with guesses marked", () => {
    expect(instructions).toContain("square brackets");
    expect(prompt).toContain("Question: What did I do in the hall?");
    expect(prompt).toMatch(/\[\d+\] 10:00 Took a photo/);
    expect(prompt).toMatch(/\[\d+\] 09:30–10:30 At Seminar Hall B .*\(guess\)/);
    expect(numbered.size).toBe(graph.claims.length);
  });

  it("parses sentences and their citations, dropping uncited or unknown ones", () => {
    const reply = `You were probably at Seminar Hall B from 09:30 to 10:30. [${numberOf("place-model")}]\nYou took a photo at 10:00 [${numberOf("exif-capture")}]. Then you went home. You met Rohan. [99]`;
    expect(parseNarration(reply, numbered)).toEqual([
      { text: "You were probably at Seminar Hall B from 09:30 to 10:30.", claimIds: [numbered.get(numberOf("place-model"))] },
      { text: "You took a photo at 10:00.", claimIds: [numbered.get(numberOf("exif-capture"))] },
    ]);
  });

  it("keeps a faithful model narration and rejects one that invents a time", () => {
    const good = parseNarration(`You were probably at Seminar Hall B from 09:30 to 10:30. [${numberOf("place-model")}] You took a photo at 10:00. [${numberOf("exif-capture")}]`, numbered);
    expect(narrate(answer, graph, config, () => good).source).toBe("model");

    const bad = parseNarration(`You took a photo at 14:00. [${numberOf("exif-capture")}]`, numbered);
    const result = narrate(answer, graph, config, () => bad);
    expect(result.source).toBe("template");
    expect(result.rejected?.[0]).toContain("14:00");
  });

  it("rejects words put in quotes that the cited records don't say", () => {
    // What Apple's model did on the demo day: a chat message's words, credited to a voice note.
    const voice: Observation = { id: "v1", source: "voice", time: { at: T0 + 15 * MIN, clock: "system-event" }, text: "Each team gets ten minutes plus five for questions.", label: "Voice note", meta: {} };
    const g = reconstruct([...[0, 10, 20, 40, 50, 60].map(fix), voice], config);
    const note = g.claims.find((c) => c.rule === "recording-start")!.id;
    const a = { ...answer, eventIds: g.events.map((e) => e.id) };
    const wrong = narrate(a, g, config, () => [{ text: 'You recorded a note about the "10 min + 5 Q&A each" plan.', claimIds: [note] }]);
    expect(wrong.rejected).toEqual(['Sentence 1 quotes "10 min + 5 Q&A each", which its cited records don\'t say']);
    const right = narrate(a, g, config, () => [{ text: 'You recorded a note: "each team gets ten minutes plus five".', claimIds: [note] }]);
    expect(right.source).toBe("model");
  });

  it("doesn't split a sentence at the dot in a file name or a time", () => {
    const n = numberOf("exif-capture");
    expect(parseNarration(`You shared Final_Presentation_v3.pdf at 10.30 [${n}]. Then you left.`, numbered)).toEqual([
      { text: "You shared Final_Presentation_v3.pdf at 10.30.", claimIds: [numbered.get(n)] },
    ]);
  });

  it("marks sentences resting only on guesses as guesses, and leaves the rest", () => {
    const place = numbered.get(numberOf("place-model"))!;
    const photoClaim = numbered.get(numberOf("exif-capture"))!;
    const hedged = hedgeInferences(
      [
        { text: "You arrived at Seminar Hall B at 09:30.", claimIds: [place] },
        { text: "You were at Seminar Hall B until 10:30.", claimIds: [place] },
        { text: "You were around Seminar Hall B.", claimIds: [place] },
        { text: "You took a photo at 10:00.", claimIds: [photoClaim] },
      ],
      graph,
    ).map((s) => s.text);
    expect(hedged).toEqual([
      "You probably arrived at Seminar Hall B at 09:30.",
      "You were probably at Seminar Hall B until 10:30.",
      "You were around Seminar Hall B.",
      "You took a photo at 10:00.",
    ]);
  });
});

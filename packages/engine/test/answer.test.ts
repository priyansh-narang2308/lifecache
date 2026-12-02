import { describe, expect, it } from "vitest";
import { answerQuestion, knownPeople } from "../src/answer";
import { parseQuestion, type QuestionContext } from "../src/question";
import type { EngineConfig, ExperienceGraph, Observation } from "../src/types";

const MIN = 60_000;
const IST = 330;
const ist = (y: number, m: number, d: number, h = 0, min = 0) => Date.UTC(y, m - 1, d, h, min) - IST * MIN;

const config: EngineConfig = {
  utcOffsetMinutes: IST,
  places: [
    { id: "home", name: "Home", lat: 18.565, lng: 73.81, radiusM: 40, aliases: ["home"] },
    { id: "hall", name: "Seminar Hall B", lat: 18.532, lng: 73.848, radiusM: 25, aliases: ["Hall B"] },
  ],
};

const obs: Observation[] = [
  { id: "v1", source: "voice", time: { at: ist(2026, 11, 26, 10, 15), clock: "system-event" }, text: "Slides look good", label: "Voice note", meta: {} },
  { id: "d1", source: "document", time: { at: ist(2026, 11, 26, 10, 30), clock: "file-mtime" }, text: "Final deck", label: "Final_Deck.pdf", meta: {} },
  { id: "m1", source: "message", time: { at: ist(2026, 11, 26, 10, 40), clock: "message-sent" }, text: "On my way", label: "Message", meta: { sender: "Rohan", outgoing: false } },
  { id: "m2", source: "message", time: { at: ist(2026, 11, 26, 15, 0), clock: "message-sent" }, text: "Home now", label: "Message", meta: { sender: "Me", outgoing: true } },
];

const graph: ExperienceGraph = {
  observations: obs,
  episodes: [],
  outlierFixIds: [],
  contradictions: [],
  events: [
    {
      id: "ev-pres",
      kind: "stay",
      title: "Project Presentation",
      start: ist(2026, 11, 26, 10, 0),
      end: ist(2026, 11, 26, 11, 15),
      placeId: "hall",
      observationIds: ["v1", "d1", "m1"],
      people: ["Aditi"],
      confidence: 0.92,
    },
    {
      id: "ev-home",
      kind: "stay",
      title: "At Home",
      start: ist(2026, 11, 26, 14, 0),
      end: ist(2026, 11, 26, 18, 0),
      placeId: "home",
      observationIds: ["m2"],
      people: [],
      confidence: 0.95,
    },
  ],
  claims: [
    {
      id: "c1",
      eventId: "ev-pres",
      type: "action",
      statement: "Recorded a voice note",
      at: ist(2026, 11, 26, 10, 15),
      label: "evidence",
      rule: "recording-start",
      evidenceIds: ["v1"],
      counterEvidenceIds: [],
      confidence: 0.95,
    },
    {
      id: "c2",
      eventId: "ev-pres",
      type: "action",
      statement: "Shared Final_Deck.pdf",
      at: ist(2026, 11, 26, 10, 30),
      label: "evidence",
      rule: "file-modified",
      evidenceIds: ["d1"],
      counterEvidenceIds: [],
      confidence: 0.9,
    },
  ],
};

const ctx: QuestionContext = {
  now: ist(2026, 12, 2, 18),
  utcOffsetMinutes: IST,
  places: config.places,
  people: knownPeople(graph),
};

const ask = (q: string) => answerQuestion(graph, parseQuestion(q, ctx));

describe("knownPeople", () => {
  it("collects unique event people and incoming message senders", () => {
    expect(knownPeople(graph)).toEqual(["Aditi", "Rohan"]);
  });
});

describe("answerQuestion", () => {
  it("matches audio and document queries through related word groups", () => {
    expect(ask("Where is my audio last Thursday?")).toMatchObject({ status: "answered", eventIds: ["ev-pres"] });
    expect(ask("When did I open the file last Thursday?")).toMatchObject({ status: "answered", eventIds: ["ev-pres"] });
  });

  it("filters out excluded places cleanly", () => {
    expect(ask("When was I not at home last Thursday?")).toMatchObject({ status: "answered", eventIds: ["ev-pres"] });
  });

  it("returns nothing-then for empty windows and not-found when no topic matches", () => {
    expect(ask("What happened yesterday?")).toMatchObject({ status: "nothing-then", eventIds: [] });
    expect(ask("Did I go to the gym last Thursday?")).toMatchObject({
      status: "not-found",
      eventIds: ["ev-pres", "ev-home"],
    });
  });

  it("matches both event plan attendees and incoming chat senders", () => {
    expect(ask("Who was with Aditi last Thursday?").eventIds).toEqual(["ev-pres"]);
    expect(ask("What did Rohan say last Thursday?").eventIds).toEqual(["ev-pres"]);
  });
});

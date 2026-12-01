import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { answerQuestion, knownPeople, narrate, parseQuestion, reconstruct, validateNarration, type AnswerOptions, type ExperienceGraph } from "@lifecache/engine";
import { classDay, presentationDay, tripDay, writePack } from "@lifecache/lifesim";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadPack, type LoadedPack } from "../src/loadPack";

const DAY = 86_400_000;

type Day = {
  pack: LoadedPack;
  graph: ExperienceGraph;
  ask: (text: string, options?: AnswerOptions) => ReturnType<typeof answerQuestion>;
};

/** Generate a day, rebuild it, and ask questions as if it were 18:00 six days later (so the day is "last <weekday>"). */
async function day(dir: string, scenario: Parameters<typeof writePack>[0]): Promise<Day> {
  await writePack(scenario, dir, { audio: false });
  const pack = await loadPack(dir);
  const graph = reconstruct(pack.observations, pack.config);
  const tz = pack.config.utcOffsetMinutes * 60_000;
  const midnight = Math.floor((graph.events[0]!.start + tz) / DAY) * DAY - tz;
  const now = midnight + 6 * DAY + 18 * 3_600_000;
  const people = knownPeople(graph);
  const ask = (text: string, options?: AnswerOptions) =>
    answerQuestion(graph, parseQuestion(text, { now, utcOffsetMinutes: pack.config.utcOffsetMinutes, places: pack.config.places, people }), options);
  return { pack, graph, ask };
}

const titles = (d: Day, ids: string[]) => ids.map((id) => d.graph.events.find((e) => e.id === id)!.title);

describe("answering questions about generated days", () => {
  let root: string;
  let presentation: Day;
  let classes: Day;
  let trip: Day;

  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), "lifecache-answer-"));
    presentation = await day(join(root, "presentation"), presentationDay({ seed: 42 }));
    classes = await day(join(root, "class"), classDay({ seed: 42 }));
    trip = await day(join(root, "trip"), tripDay({ seed: 42 }));
  }, 60_000);

  afterAll(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it("finds the presentation from the brief's question", () => {
    const a = presentation.ask("What happened during my presentation last Thursday?");
    expect(a.status).toBe("answered");
    expect(titles(presentation, a.eventIds)).toEqual(["CS301 Project Presentation"]);
  });

  it("finds a plan that never happened through its calendar entry and the people in it", () => {
    const a = presentation.ask("Did lunch with Rohan & Aditi happen?");
    expect(a.status).toBe("answered");
    const lunch = presentation.graph.contradictions.find((c) => c.type === "existence")!;
    expect(a.eventIds).toEqual([lunch.eventId]);
  });

  it("returns the whole day when no topic is asked", () => {
    const a = presentation.ask("What did I do last Thursday?");
    expect(a.status).toBe("answered");
    expect(a.eventIds).toHaveLength(presentation.graph.events.length);
  });

  it("limits a part of the day to the events in it", () => {
    const a = presentation.ask("Where was I last Thursday afternoon?");
    expect(titles(presentation, a.eventIds)).toContain("At Home");
    expect(titles(presentation, a.eventIds)).not.toContain("CS301 Project Presentation");
  });

  it("finds every visit to a named place", () => {
    const a = presentation.ask("When was I at the canteen?");
    expect(a.eventIds.map((id) => presentation.graph.events.find((e) => e.id === id)!.placeId)).toEqual(["canteen", "canteen"]);
  });

  it("says when nothing was recorded, and when the topic isn't in the data", () => {
    expect(presentation.ask("What happened yesterday?").status).toBe("nothing-then");
    const missing = presentation.ask("Did I go to the museum last Thursday?");
    expect(missing.status).toBe("not-found");
    expect(missing.eventIds).toHaveLength(presentation.graph.events.length);
  });

  it("narrates every answer faithfully: each sentence cites claims and passes the validator", () => {
    for (const d of [presentation, classes, trip]) {
      const questions = [
        "What did I do last week?",
        ...d.graph.events.map((e) => `What about ${e.title}?`),
        ...d.pack.config.places.map((p) => `When was I at ${p.name}?`),
      ];
      for (const text of questions) {
        const answer = d.ask(text);
        if (answer.status === "nothing-then") continue;
        const narration = narrate(answer, d.graph, d.pack.config);
        expect(narration.sentences.length, text).toBeGreaterThan(0);
        expect(validateNarration(narration.sentences, d.graph, d.pack.config), `${d.pack.dir}: ${text}`).toEqual([]);
      }
    }
  });

  it("tells the brief's story: place, the wrong room, the late start, and the moments", () => {
    const answer = presentation.ask("What happened during my presentation last Thursday?");
    const text = narrate(answer, presentation.graph, presentation.pack.config).sentences.map((s) => s.text).join(" ");
    expect(text).toMatch(/Location readings put you at Seminar Hall B, Admin Block from 09:58 to 11:17, during CS301 Project Presentation\./);
    expect(text).toMatch(/Your calendar said Room 204, Academic Block A, but the readings and your own notes point to Seminar Hall B/);
    expect(text).toMatch(/It probably started late/);
    expect(text).toMatch(/You left around 11:17\./);
  });

  it("tells a journey nothing recorded, without inventing how it happened", () => {
    const text = narrate(trip.ask("What did I do last week?"), trip.graph, trip.pack.config).sentences.map((s) => s.text).join(" ");
    expect(text).toMatch(/Travelled from Old Fort Gardens to Home sometime between \d\d:\d\d and \d\d:\d\d; nothing on the phone recorded the journey\./);
  });

  it("answers on the other day types", () => {
    expect(titles(classes, classes.ask("When was the CS310 lab?").eventIds)).toEqual(["CS310 Lab"]);
    expect(titles(trip, trip.ask("Tell me about brunch with Aditi").eventIds)).toEqual(["Brunch with Aditi"]);
  });

  it("finds events asked about in other words", () => {
    const noRelated: AnswerOptions = { related: () => [] };
    const cases: [Day, string, string][] = [
      [presentation, "How did my talk go last Thursday?", "CS301 Project Presentation"],
      [trip, "Where did I eat last Saturday?", "Brunch with Aditi"],
    ];
    for (const [d, question, title] of cases) {
      expect(d.ask(question, noRelated).status).toBe("not-found");
      const answer = d.ask(question);
      expect(answer.status).toBe("answered");
      expect(titles(d, answer.eventIds)).toContain(title);
    }
  });
});

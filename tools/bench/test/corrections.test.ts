import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  answerQuestion,
  conflictKey,
  narrate,
  parseQuestion,
  reconstruct,
  validateNarration,
  type Correction,
  type ExperienceGraph,
} from "@lifecache/engine";
import { presentationDay, tripDay, writePack } from "@lifecache/lifesim";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadPack, type LoadedPack } from "../src/loadPack";

const AT = Date.UTC(2026, 11, 2);

describe("feeding the user's answers back into reconstruction", () => {
  let root: string;
  let presentation: LoadedPack;
  let trip: LoadedPack;
  let base: ExperienceGraph;

  const answerAll = (pack: LoadedPack, verdict: Correction["verdict"]) => {
    const graph = reconstruct(pack.observations, pack.config);
    const corrections = graph.contradictions.map((c) => ({ key: conflictKey(c), verdict, at: AT }));
    return reconstruct(pack.observations, pack.config, { corrections });
  };

  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), "lifecache-corrections-"));
    await writePack(presentationDay({ seed: 42 }), join(root, "p"), { audio: false });
    await writePack(tripDay({ seed: 42 }), join(root, "t"), { audio: false });
    presentation = await loadPack(join(root, "p"));
    trip = await loadPack(join(root, "t"));
    base = reconstruct(presentation.observations, presentation.config);
  }, 60_000);

  afterAll(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it("moves the presentation to Room 204 when the user says the calendar was right", () => {
    const wrongRoom = base.contradictions.find((c) => c.type === "spatial")!;
    const graph = reconstruct(presentation.observations, presentation.config, {
      corrections: [{ key: conflictKey(wrongRoom), verdict: "corrected", at: AT }],
    });
    const event = graph.events.find((e) => e.id === wrongRoom.eventId)!;
    expect(event.placeId).toBe("room_204");
    expect(graph.contradictions.find((c) => c.type === "spatial")!.resolution).toEqual({ verdict: "corrected", at: AT, previousPlaceId: "seminar_b" });
    const presence = graph.claims.find((c) => c.eventId === event.id && c.type === "presence" && c.rule === "user-correction")!;
    expect(presence.label).toBe("evidence");
    expect(presence.statement).toMatch(/At Room 204, Academic Block A \(you corrected this; location readings pointed to Seminar Hall B, Admin Block\)/);
    // LifeCache's own inferences follow the correction; the user's records are quoted untouched.
    const inferences = graph.claims.filter((c) => c.eventId === event.id && c.label === "inference");
    expect(inferences.some((c) => c.statement.includes("Seminar Hall B, Admin Block"))).toBe(false);
    expect(inferences.some((c) => c.statement.includes("Arrived at Room 204"))).toBe(true);
    const quoted = (g: ExperienceGraph) => g.claims.filter((c) => c.label === "evidence" && c.rule !== "user-correction").map((c) => c.statement);
    expect(quoted(graph)).toEqual(quoted(base));
  });

  it("raises confidence once a conflict is answered, either way", () => {
    for (const verdict of ["confirmed", "corrected"] as const) {
      const graph = answerAll(presentation, verdict);
      const before = base.events.find((e) => e.title === "CS301 Project Presentation")!;
      const after = graph.events.find((e) => e.id === before.id)!;
      expect(after.confidence, verdict).toBeGreaterThan(before.confidence);
      expect(graph.contradictions.every((c) => c.resolution?.verdict === verdict)).toBe(true);
    }
  });

  it("drops the 'didn't happen' inference when the user says the plan happened", () => {
    const graph = answerAll(presentation, "corrected");
    expect(graph.claims.some((c) => c.rule === "plan-unsupported")).toBe(false);
    expect(graph.claims.some((c) => c.rule === "user-correction" && /did happen/.test(c.statement))).toBe(true);
  });

  it("ignores answers to contradictions that no longer exist", () => {
    const graph = reconstruct(presentation.observations, presentation.config, {
      corrections: [{ key: "spatial:no-such-record", verdict: "corrected", at: AT }],
    });
    expect(JSON.stringify(graph)).toBe(JSON.stringify(base));
  });

  it("is deterministic with corrections", () => {
    const a = answerAll(presentation, "corrected");
    const b = answerAll(presentation, "corrected");
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it("keeps every narration faithful after any answer", () => {
    for (const pack of [presentation, trip]) {
      for (const verdict of ["confirmed", "corrected"] as const) {
        const graph = answerAll(pack, verdict);
        const ctx = { now: graph.events[0]!.start + 6 * 86_400_000, utcOffsetMinutes: pack.config.utcOffsetMinutes, places: pack.config.places };
        for (const question of ["What did I do last week?", ...graph.events.map((e) => `What about ${e.title}?`)]) {
          const answer = answerQuestion(graph, parseQuestion(question, ctx));
          if (answer.status === "nothing-then") continue;
          const { sentences } = narrate(answer, graph, pack.config);
          expect(validateNarration(sentences, graph, pack.config), `${verdict}: ${question}`).toEqual([]);
        }
      }
    }
  });

  it("tells a corrected place in the user's words", () => {
    const graph = answerAll(presentation, "corrected");
    const ctx = { now: graph.events[0]!.start + 6 * 86_400_000, utcOffsetMinutes: 330, places: presentation.config.places };
    const text = narrate(answerQuestion(graph, parseQuestion("my presentation last Thursday", ctx)), graph, presentation.config)
      .sentences.map((s) => s.text)
      .join(" ");
    expect(text).toMatch(/You said you were at Room 204, Academic Block A from 09:58 to 11:17/);
    expect(text).toMatch(/Location readings had pointed to Seminar Hall B, Admin Block, but you corrected it to Room 204, Academic Block A\./);
    expect(text).toMatch(/You said it started at 10:00, as planned\./);
  });
});

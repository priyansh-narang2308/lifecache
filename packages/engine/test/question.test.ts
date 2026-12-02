import { describe, expect, it } from "vitest";
import { parseQuestion, type QuestionContext } from "../src/question";
import type { KnownPlace } from "../src/types";

const H = 3_600_000;
const IST = 330;
/** Local (IST) wall-clock time as UTC milliseconds. */
const ist = (y: number, m: number, d: number, h = 0, min = 0) => Date.UTC(y, m - 1, d, h, min) - IST * 60_000;

const places: KnownPlace[] = [
  { id: "home", name: "Home", lat: 18.565, lng: 73.81, radiusM: 40, aliases: ["home"] },
  { id: "canteen", name: "Northfield Canteen", lat: 18.531, lng: 73.847, radiusM: 35, aliases: ["canteen"] },
  { id: "seminar_b", name: "Seminar Hall B, Admin Block", lat: 18.532, lng: 73.848, radiusM: 25, aliases: ["Seminar Hall B", "Hall B"] },
];

// Wednesday 2 December 2026, 18:00 IST. The demo day, Thursday 26 November, is "last Thursday".
const ctx: QuestionContext = { now: ist(2026, 12, 2, 18), utcOffsetMinutes: IST, places, people: ["Rohan", "Aditi"] };
const parse = (text: string) => parseQuestion(text, ctx);
const day = (y: number, m: number, d: number) => ({ from: ist(y, m, d), to: ist(y, m, d + 1) });

describe("parseQuestion — days", () => {
  it("reads the brief's example question", () => {
    const q = parse("What happened during my presentation last Thursday?");
    expect(q.window).toMatchObject(day(2026, 11, 26));
    expect(q.window?.label).toBe("Thursday, 26 November");
    expect(q.topics).toEqual(["presentation"]);
    expect(q.asks).toBe("what");
  });

  it("handles today, yesterday and the day before", () => {
    expect(parse("what did I do today").window).toMatchObject(day(2026, 12, 2));
    expect(parse("yesterday").window).toMatchObject(day(2026, 12, 1));
    expect(parse("the day before yesterday").window).toMatchObject(day(2026, 11, 30));
  });

  it("counts days and weeks back", () => {
    expect(parse("3 days ago").window).toMatchObject(day(2026, 11, 29));
    expect(parse("two days ago").window).toMatchObject(day(2026, 11, 30));
    expect(parse("a week ago").window).toMatchObject(day(2026, 11, 25));
  });

  it("treats a bare weekday as the most recent one, and 'last' as strictly before today", () => {
    expect(parse("on Monday").window).toMatchObject(day(2026, 11, 30));
    expect(parse("Wednesday").window).toMatchObject(day(2026, 12, 2));
    expect(parse("last Wednesday").window).toMatchObject(day(2026, 11, 25));
    expect(parse("this thursday").window).toMatchObject(day(2026, 11, 26));
    expect(parse("thurs").window).toMatchObject(day(2026, 11, 26));
  });

  it("reads written dates in the common Indian and international formats", () => {
    for (const text of ["26 Nov", "26th November", "Nov 26", "November 26th, 2026", "26/11", "26/11/2026", "2026-11-26", "the 26th of November"]) {
      expect(parse(text).window, text).toMatchObject(day(2026, 11, 26));
    }
  });

  it("puts a date without a year in the past", () => {
    expect(parse("28 Dec").window).toMatchObject(day(2025, 12, 28));
    expect(parse("on the 26th").window).toMatchObject(day(2026, 11, 26));
    expect(parse("on the 1st").window).toMatchObject(day(2026, 12, 1));
  });

  it("doesn't mistake everyday words for weekdays", () => {
    const q = parse("I sat in the sun outside the canteen");
    expect(q.window).toBeUndefined();
    expect(q.topics).toEqual(["sat", "sun", "outside"]);
  });

  it("steps back across the new year for 'the 26th' asked in early January", () => {
    const january = { ...ctx, now: ist(2027, 1, 5, 9) };
    expect(parseQuestion("on the 26th", january).window).toMatchObject(day(2026, 12, 26));
  });

  it("ignores impossible dates instead of guessing", () => {
    const q = parse("what happened on 31/02");
    expect(q.window).toBeUndefined();
  });
});

describe("parseQuestion — parts of the day and times", () => {
  it("narrows a day to its morning, afternoon or evening", () => {
    expect(parse("yesterday afternoon").window).toMatchObject({ from: ist(2026, 12, 1, 12), to: ist(2026, 12, 1, 17) });
    expect(parse("Where was I on Monday morning?").window).toMatchObject({ from: ist(2026, 11, 30, 5), to: ist(2026, 11, 30, 12) });
    expect(parse("this evening").window).toMatchObject({ from: ist(2026, 12, 2, 17), to: ist(2026, 12, 2, 21) });
    expect(parse("yesterday afternoon").window?.label).toBe("Tuesday, 1 December · afternoon");
  });

  it("reads 'last night' and 'tonight'", () => {
    expect(parse("what did I do last night").window).toMatchObject({ from: ist(2026, 12, 1, 21), to: ist(2026, 12, 2, 5) });
    expect(parse("tonight").window).toMatchObject({ from: ist(2026, 12, 2, 21), to: ist(2026, 12, 3, 5) });
  });

  it("centres a 90-minute window on a clock time", () => {
    expect(parse("at 10:30 last Thursday").window).toMatchObject({ from: ist(2026, 11, 26, 9, 45), to: ist(2026, 11, 26, 11, 15) });
    expect(parse("around 3pm yesterday").window).toMatchObject({ from: ist(2026, 12, 1, 14, 15), to: ist(2026, 12, 1, 15, 45) });
    expect(parse("at 3 yesterday").window?.from).toBe(ist(2026, 12, 1, 14, 15));
    expect(parse("12 am yesterday").window?.from).toBe(ist(2026, 11, 30, 23, 15));
  });

  it("uses today when only a part of the day or a time is given", () => {
    expect(parse("this morning").window).toMatchObject({ from: ist(2026, 12, 2, 5), to: ist(2026, 12, 2, 12) });
    expect(parse("what was I doing at 10am").window?.from).toBe(ist(2026, 12, 2, 9, 15));
  });

  it("parses noon, midday and midnight without leaking them into topics", () => {
    const noon = parse("lunch at noon yesterday");
    expect(noon.window).toMatchObject({ from: ist(2026, 12, 1, 11, 15), to: ist(2026, 12, 1, 12, 45) });
    expect(noon.topics).toEqual(["lunch"]);
    expect(parse("around midday on Monday").window).toMatchObject({ from: ist(2026, 11, 30, 11, 15), to: ist(2026, 11, 30, 12, 45) });
    const mid = parse("where was I at midnight yesterday");
    expect(mid.window).toMatchObject({ from: ist(2026, 11, 30, 23, 15), to: ist(2026, 12, 1, 0, 45) });
    expect(mid.topics).toEqual([]);
  });
});

describe("parseQuestion — weeks", () => {
  it("reads last week and this week as Monday-to-Sunday ranges", () => {
    expect(parse("last week").window).toMatchObject({ from: ist(2026, 11, 23), to: ist(2026, 11, 30) });
    expect(parse("this week").window).toMatchObject({ from: ist(2026, 11, 30), to: ist(2026, 12, 3) });
    expect(parse("last weekend").window).toMatchObject({ from: ist(2026, 11, 28), to: ist(2026, 11, 30) });
    expect(parse("last week").window?.label).toBe("Last week · 23–29 November");
  });
});

describe("parseQuestion — places, people, topics and intent", () => {
  it("finds places by name or alias and keeps them out of the topics", () => {
    const q = parse("Lunch at the canteen yesterday");
    expect(q.placeIds).toEqual(["canteen"]);
    expect(q.topics).toEqual(["lunch"]);
  });

  it("separates places that were ruled out", () => {
    const q = parse("When was I not at home last week?");
    expect(q.placeIds).toEqual([]);
    expect(q.excludedPlaceIds).toEqual(["home"]);
    expect(q.asks).toBe("when");
  });

  it("recognises known people and the kind of answer wanted", () => {
    const q = parse("Who was with Rohan in Seminar Hall B?");
    expect(q.people).toEqual(["Rohan"]);
    expect(q.placeIds).toEqual(["seminar_b"]);
    expect(q.asks).toBe("who");
    expect(q.topics).toEqual([]);
    expect(parse("Where did I go after class?").asks).toBe("where");
    expect(parse("Which room was the presentation in?").asks).toBe("where");
    expect(parse("What time did the talk start?").asks).toBe("when");
    expect(parse("Around what time did we meet?").asks).toBe("when");
  });

  it("leaves the window empty when no time is mentioned", () => {
    const q = parse("Show me everything about the energy monitor project");
    expect(q.window).toBeUndefined();
    expect(q.topics).toEqual(["energy", "monitor", "project"]);
  });

  it("never turns dates, times or numbers into topics", () => {
    expect(parse("presentation at 10:30 on 26/11").topics).toEqual(["presentation"]);
    expect(parse("photos from 3 days ago").topics).toEqual(["photos"]);
  });
});

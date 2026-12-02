import { describe, expect, it } from "vitest";
import { builtinRelated, combineRelated, stem } from "../src/related";

describe("related words", () => {
  it("stems plurals and -ing / -ed forms", () => {
    expect(["slides", "meetings", "presenting", "studies", "boxes", "glass", "talk"].map(stem)).toEqual([
      "slide", "meeting", "present", "study", "box", "glass", "talk",
    ]);
  });

  it("finds words from the evidence that mean the same everyday thing", () => {
    const vocabulary = ["presentation", "slides", "canteen", "rohan", "talk"];
    expect(builtinRelated("talk", vocabulary).map((m) => m.word)).toEqual(["presentation", "slides"]);
    expect(builtinRelated("eat", vocabulary)).toEqual([{ word: "canteen", weight: 0.6 }]);
    expect(builtinRelated("weather", vocabulary)).toEqual([]);
    expect(builtinRelated("audio", ["voice", "recordings", "pdf"]).map((m) => m.word)).toEqual(["voice", "recordings"]);
    expect(builtinRelated("file", ["document", "pdf", "canteen"]).map((m) => m.word)).toEqual(["document", "pdf"]);
  });

  it("combines sources, keeping each word's best weight", () => {
    const embeddings = () => [{ word: "canteen", weight: 0.4 }, { word: "meal", weight: 0.7 }];
    const both = combineRelated(builtinRelated, embeddings);
    expect(both("eat", ["canteen", "meal"])).toEqual([
      { word: "meal", weight: 0.7 },
      { word: "canteen", weight: 0.6 },
    ]);
  });
});

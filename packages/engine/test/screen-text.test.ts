import { describe, expect, it } from "vitest";
import { cleanScreenText } from "../src/importers/screen-text";

// Exactly what Apple Vision returned for the demo screenshots.
describe("cleanScreenText", () => {
  it("drops the status-bar clock and rejoins wrapped sentences", () => {
    const lines = [
      "09:45",
      "Final_Presentation_v3 - Speaker notes",
      "Slide 1 - Smart Campus Energy",
      "Monitor",
      "Team 3: Arjun, Aditi, Rohan",
      "Open with: 18% of hostel power is",
      "wasted at night",
    ];
    expect(cleanScreenText(lines)).toBe(
      [
        "Final_Presentation_v3 - Speaker notes",
        "Slide 1 - Smart Campus Energy",
        "Monitor",
        "Team 3: Arjun, Aditi, Rohan",
        "Open with: 18% of hostel power is wasted at night",
      ].join("\n"),
    );
  });

  it("keeps list items and chat lines apart, and times inside the content", () => {
    const lines = ["11:38", "1. Explain the cost model more", "clearly.", "2. Bring a live demo of the", "dashboard next Thursday.", "Meet at 14:30"];
    expect(cleanScreenText(lines)).toBe(
      ["1. Explain the cost model more clearly.", "2. Bring a live demo of the dashboard next Thursday.", "Meet at 14:30"].join("\n"),
    );
  });

  it("returns nothing for an image without text", () => {
    expect(cleanScreenText([])).toBe("");
    expect(cleanScreenText(["12:01"])).toBe("");
  });
});

import { describe, expect, it } from "vitest";
import { chatNameFromFile, parseWhatsAppChat } from "../src/importers/whatsapp";

const IST = 330;
const at = (y: number, mo: number, d: number, h: number, mi: number, s = 0) => Date.UTC(y, mo - 1, d, h, mi, s) - IST * 60_000;
const base = { chat: "CSE Project Team", utcOffsetMinutes: IST, idPrefix: "messages/cse" };

describe("parseWhatsAppChat", () => {
  it("reads an Android export: 12-hour times, system lines, multi-line messages, attachments", () => {
    const text = [
      "26/11/26, 9:00 am - Messages and calls are end-to-end encrypted. No one outside of this chat can read them.",
      "26/11/26, 9:42 am - Arjun: Leaving home now 🚇",
      "26/11/26, 10:21 pm - Rohan: IMG-20261126-WA0007.jpg (file attached)",
      "26/11/26, 10:22 pm - Rohan: Pics from the fort!",
      "second line of the caption",
    ].join("\n");
    const { observations, senders, format } = parseWhatsAppChat(text, { ...base, you: "Arjun" });
    expect(format).toBe("android");
    expect(senders).toEqual(["Rohan", "Arjun"]);
    expect(observations.map((o) => [o.id, o.time.at, o.text, o.meta.attachment, o.meta.outgoing])).toEqual([
      ["messages/cse#0", at(2026, 11, 26, 9, 42), "Leaving home now 🚇", undefined, true],
      ["messages/cse#1", at(2026, 11, 26, 22, 21), undefined, "IMG-20261126-WA0007.jpg", false],
      ["messages/cse#2", at(2026, 11, 26, 22, 22), "Pics from the fort!\nsecond line of the caption", undefined, false],
    ]);
  });

  it("reads an iPhone export with seconds, invisible marks, narrow spaces and attachments", () => {
    const text = [
      "[26/11/26, 9:42:15 AM] Arjun: Leaving home now",
      "‎[26/11/26, 10:21:07 AM] Rohan: ‎<attached: 00000012-PHOTO-2026-11-26-10-21-07.jpg>",
      "[26/11/26, 10:30:00 PM] Rohan: ‎image omitted",
    ].join("\n");
    const { observations, format, senders } = parseWhatsAppChat(text, base);
    expect(format).toBe("ios");
    expect(senders).toEqual(["Rohan", "Arjun"]); // not the group's name from its system notice
    expect(observations.map((o) => [o.time.at, o.meta.attachment ?? o.text])).toEqual([
      [at(2026, 11, 26, 9, 42, 15), "Leaving home now"],
      [at(2026, 11, 26, 10, 21, 7), "00000012-PHOTO-2026-11-26-10-21-07.jpg"],
      [at(2026, 11, 26, 22, 30), "a file (not in the export)"],
    ]);
  });

  it("works out the date order from the file, with 24-hour clocks and 4-digit years", () => {
    const usa = "11/26/2026, 21:05 - Mum: Call me\n11/27/2026, 08:00 - Mum: Morning";
    expect(parseWhatsAppChat(usa, base).observations.map((o) => o.time.at)).toEqual([at(2026, 11, 26, 21, 5), at(2026, 11, 27, 8, 0)]);
    const ambiguous = "03/04/2026, 10:00 - Mum: Hi";
    expect(parseWhatsAppChat(ambiguous, base).observations[0]!.time.at).toBe(at(2026, 4, 3, 10, 0));
    expect(parseWhatsAppChat(ambiguous, { ...base, dayFirst: false }).observations[0]!.time.at).toBe(at(2026, 3, 4, 10, 0));
  });

  it("handles 12 am / 12 pm and leaves out old messages", () => {
    const text = "26/11/26, 12:05 am - A: midnight\n26/11/26, 12:05 pm - A: noon";
    const { observations, skipped } = parseWhatsAppChat(text, { ...base, since: at(2026, 11, 26, 1, 0) });
    expect(skipped).toBe(1);
    expect(observations.map((o) => [o.id, o.time.at])).toEqual([["messages/cse#1", at(2026, 11, 26, 12, 5)]]);
  });

  it("recognises files that aren't chat exports", () => {
    expect(parseWhatsAppChat("just some notes\nnothing here", base)).toEqual({ observations: [], senders: [], format: undefined, skipped: 0 });
  });

  it("names the chat from the export's file name", () => {
    expect(chatNameFromFile("WhatsApp Chat with CSE Project Team.txt")).toBe("CSE Project Team");
    expect(chatNameFromFile("WhatsApp Chat - Mum.zip")).toBe("Mum");
  });
});

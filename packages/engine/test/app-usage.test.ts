import { describe, expect, it } from "vitest";
import { USAGE_EVENT as E, usageSessions, type UsageEvent } from "../src/importers/app-usage";

const T = Date.UTC(2026, 10, 26, 4, 30);
const s = (seconds: number) => T + seconds * 1000;
const ev = (packageName: string, type: number, seconds: number): UsageEvent => ({ packageName, type, time: s(seconds) });
const PPT = "com.microsoft.office.powerpoint";
const WA = "com.whatsapp";
const HOME = "com.google.android.apps.nexuslauncher";
const labels = { [PPT]: "PowerPoint", [WA]: "WhatsApp" };
const base = { labels, ignore: [HOME], until: s(10_000) };
const spans = (o: ReturnType<typeof usageSessions>) => o.map((x) => [x.meta.app, (x.time.at - T) / 1000, (x.time.end! - T) / 1000]);

describe("usageSessions", () => {
  it("runs a session from an app coming to the front until it goes away", () => {
    const out = usageSessions([ev(PPT, E.RESUMED, 0), ev(PPT, E.PAUSED, 600), ev(HOME, E.RESUMED, 601)], base);
    expect(spans(out)).toEqual([["PowerPoint", 0, 600]]);
    expect(out[0]).toMatchObject({ id: `usage/${PPT}@${s(0)}`, source: "usage", label: "PowerPoint in use", meta: { packageName: PPT } });
  });

  it("ends a session when another app comes to the front or the screen turns off", () => {
    const out = usageSessions([ev(PPT, E.RESUMED, 0), ev(WA, E.RESUMED, 300), ev(WA, E.SCREEN_OFF, 900)], base);
    expect(spans(out)).toEqual([
      ["PowerPoint", 0, 300],
      ["WhatsApp", 300, 900],
    ]);
  });

  it("rejoins a session split by a quick interruption and drops glances and the launcher", () => {
    const out = usageSessions(
      [ev(PPT, E.RESUMED, 0), ev(PPT, E.PAUSED, 300), ev(PPT, E.RESUMED, 330), ev(PPT, E.PAUSED, 700), ev(HOME, E.RESUMED, 700), ev(WA, E.RESUMED, 1000), ev(WA, E.PAUSED, 1010)],
      base,
    );
    expect(spans(out)).toEqual([["PowerPoint", 0, 700]]);
  });

  it("closes a session still open now, and names apps without a label", () => {
    const out = usageSessions([ev("org.example.notes", E.RESUMED, 9_000)], base);
    expect(spans(out)).toEqual([["Notes", 9_000, 10_000]]);
  });
});

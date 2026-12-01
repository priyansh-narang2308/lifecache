import { describe, expect, it } from "vitest";
import { notificationRecords, type LoggedNotification } from "../src/importers/notifications";
import { reconstruct } from "../src/reconstruct";

const T = Date.UTC(2026, 10, 26, 4, 30);
const WA = "com.whatsapp";
const n = (seconds: number, extra: Partial<LoggedNotification> = {}): LoggedNotification => ({
  key: "0|com.whatsapp|1|rohan",
  packageName: WA,
  postTime: T + seconds * 1000,
  title: "Rohan",
  text: "Yes Hall B, come fast",
  category: "msg",
  ...extra,
});
const options = { labels: { [WA]: "WhatsApp" }, ignore: ["app.lifecache"] };

describe("notificationRecords", () => {
  it("keeps who notified you, when, and what it said", () => {
    const [o] = notificationRecords([n(0)], options);
    expect(o).toEqual({
      id: `notifications/${WA}@${T}`,
      source: "notification",
      time: { at: T, clock: "system-event" },
      text: "Yes Hall B, come fast",
      label: "WhatsApp notification",
      meta: { app: "WhatsApp", packageName: WA, title: "Rohan", category: "msg" },
    });
  });

  it("keeps one record per minute of updates to the same notification", () => {
    const out = notificationRecords([n(0), n(20), n(50), n(90), n(100, { key: "other" })], options);
    expect(out.map((o) => (o.time.at - T) / 1000)).toEqual([0, 90, 100]);
  });

  it("leaves out progress bars, background services, empty ones and ignored apps", () => {
    const out = notificationRecords(
      [
        n(0, { category: "progress" }),
        n(10, { category: "service", key: "s" }),
        n(20, { title: " ", text: "", key: "e" }),
        n(30, { packageName: "app.lifecache", key: "l" }),
      ],
      options,
    );
    expect(out).toEqual([]);
  });

  it("becomes evidence on the timeline", () => {
    const graph = reconstruct(notificationRecords([n(0)], options), { utcOffsetMinutes: 330, places: [] });
    expect(graph.claims.map((c) => [c.rule, c.statement])).toEqual([["notification-posted", 'WhatsApp notified you: "Rohan"']]);
  });
});

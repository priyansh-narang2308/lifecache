import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import piexif from "piexifjs";
import { describe, expect, it } from "vitest";
import { distanceM } from "../src/geo.js";
import type { DayPack, Evidence } from "../src/model.js";
import { placeById } from "../src/places.js";
import { presentationDay } from "../src/scenarios/presentationDay.js";
import { exifDateTime } from "../src/time.js";
import { writePack } from "../src/writePack.js";

const of = <S extends Evidence["source"]>(pack: DayPack, source: S) =>
  pack.evidence.filter((e): e is Extract<Evidence, { source: S }> => e.source === source);

describe("presentationDay — determinism", () => {
  it("produces an identical pack for the same seed", () => {
    expect(JSON.stringify(presentationDay({ seed: 7 }))).toBe(JSON.stringify(presentationDay({ seed: 7 })));
  });

  it("produces different packs for different seeds", () => {
    expect(JSON.stringify(presentationDay({ seed: 7 }))).not.toBe(JSON.stringify(presentationDay({ seed: 8 })));
  });
});

describe("presentationDay — ground truth", () => {
  const pack = presentationDay({ seed: 42 });

  it("has ordered, non-overlapping events", () => {
    for (let i = 1; i < pack.truth.length; i++) {
      expect(pack.truth[i]!.start).toBeGreaterThanOrEqual(pack.truth[i - 1]!.end);
    }
    for (const e of pack.truth) {
      if (e.instant) expect(e.end).toBe(e.start);
      else expect(e.end).toBeGreaterThan(e.start);
    }
  });

  it("links every evidence item to a real event", () => {
    const ids = new Set(pack.truth.map((e) => e.id));
    for (const e of pack.evidence) {
      if (e.truthEventId !== undefined) expect(ids.has(e.truthEventId)).toBe(true);
    }
  });

  it("places sensor evidence inside the event it belongs to", () => {
    const event = (id?: string) => pack.truth.find((e) => e.id === id)!;
    for (const fix of of(pack, "location")) {
      const e = event(fix.truthEventId);
      expect(fix.t).toBeGreaterThanOrEqual(e.start);
      expect(fix.t).toBeLessThan(e.end);
    }
    for (const photo of of(pack, "photo")) {
      const e = event(photo.truthEventId);
      expect(photo.capturedAt).toBeGreaterThanOrEqual(e.start);
      expect(photo.capturedAt).toBeLessThan(e.end);
    }
    for (const item of [...of(pack, "voice"), ...of(pack, "screenshot")]) {
      const e = event(item.truthEventId);
      expect(item.t).toBeGreaterThanOrEqual(e.start);
      expect(item.t).toBeLessThan(e.end);
    }
  });
});

describe("presentationDay — hidden problems", () => {
  const pack = presentationDay({ seed: 42, anomalies: "all" });
  const anomaly = (kind: string) => pack.anomalies.find((a) => a.kind === kind);

  it("leaves no location fixes inside the gap", () => {
    const gap = anomaly("location_gap")!.window!;
    expect(of(pack, "location").filter((f) => f.t >= gap.start && f.t < gap.end)).toHaveLength(0);
  });

  it("makes the wrong calendar room detectable from GPS", () => {
    const calendar = of(pack, "calendar").find((c) => c.id === "cal-01")!;
    const hall = placeById(pack.places, "seminar_b");
    const room204 = placeById(pack.places, "room_204");
    expect(calendar.location).toContain("Room 204");

    const drift = new Set(anomaly("indoor_gps_drift")!.evidenceIds);
    const sessionFixes = of(pack, "location").filter((f) => f.truthEventId === "ev-06" && !drift.has(f.id));
    expect(sessionFixes.length).toBeGreaterThan(3);
    for (const fix of sessionFixes) {
      expect(distanceM(fix, hall)).toBeLessThan(distanceM(fix, room204));
    }
  });

  it("gives the forwarded photo a misleading time and no metadata", () => {
    const photo = of(pack, "photo").find((p) => p.origin === "whatsapp")!;
    expect(photo.hasExif).toBe(false);
    expect(photo.gps).toBeUndefined();
    expect(photo.recordedAt).toBeGreaterThan(photo.capturedAt);
  });

  it("only keeps the inherent forwarded-photo problem when anomalies are off", () => {
    const clean = presentationDay({ seed: 42, anomalies: "none" });
    expect(clean.anomalies.map((a) => a.kind)).toEqual(["forwarded_photo_time"]);
  });

  it("varies the problems across seeds in random mode", () => {
    const sets = new Set(
      Array.from({ length: 30 }, (_, i) =>
        presentationDay({ seed: 100 + i, anomalies: "random" })
          .anomalies.map((a) => a.kind)
          .sort()
          .join(","),
      ),
    );
    expect(sets.size).toBeGreaterThan(5);
  });
});

describe("writePack", () => {
  it("writes real EXIF, strips it from WhatsApp copies, and keeps truth out of evidence/", async () => {
    const pack = presentationDay({ seed: 42 });
    const dir = await mkdtemp(join(tmpdir(), "lifesim-test-"));
    try {
      await writePack(pack, dir, { audio: false });

      for (const photo of of(pack, "photo")) {
        const bytes = (await readFile(join(dir, "evidence", "photos", photo.fileName))).toString("binary");
        if (!photo.hasExif) {
          let stripped: ReturnType<typeof piexif.load> | undefined;
          try {
            stripped = piexif.load(bytes);
          } catch {
            stripped = undefined; // no EXIF segment at all
          }
          expect(stripped?.Exif?.[piexif.ExifIFD.DateTimeOriginal!]).toBeUndefined();
          continue;
        }
        const exif = piexif.load(bytes);
        expect(exif.Exif?.[piexif.ExifIFD.DateTimeOriginal!]).toBe(exifDateTime(photo.recordedAt, pack.zone));
        expect(Boolean(exif.GPS?.[piexif.GPSIFD.GPSLatitude!])).toBe(photo.gps !== undefined);
      }

      const evidenceDirs = await readdir(join(dir, "evidence"));
      expect(evidenceDirs).not.toContain("truth");
      const manifest = JSON.parse(await readFile(join(dir, "manifest.json"), "utf8"));
      expect(manifest.synthetic).toBe(true);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

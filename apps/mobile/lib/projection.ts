/** A latitude/longitude pair; anything with these fields can be projected. */
export type LatLng = { lat: number; lng: number };

export type Box = {
  width: number;
  height: number;
  /** Space kept clear around the fitted points for pins and labels. */
  pad: { x: number; top: number; bottom: number };
  /** Never zoom in further than this many metres across, so nearby points don't look far apart. */
  minSpanM: number;
};

export type Projection = {
  /** Screen pixels per metre. */
  scale: number;
  toXY: (p: LatLng) => { x: number; y: number };
};

/**
 * Fit points into a box with a flat (equirectangular) projection around their
 * centre: accurate to well under a metre at city scale, and needs no map service.
 */
export function fitProjection(points: LatLng[], box: Box): Projection {
  const lat0 = points.reduce((s, p) => s + p.lat, 0) / Math.max(1, points.length);
  const lng0 = points.reduce((s, p) => s + p.lng, 0) / Math.max(1, points.length);
  const kx = 111_320 * Math.cos((lat0 * Math.PI) / 180);
  const ky = 110_540;
  const metres = (p: LatLng) => ({ mx: (p.lng - lng0) * kx, my: -(p.lat - lat0) * ky });

  const all = points.map(metres);
  const xs = all.map((m) => m.mx);
  const ys = all.map((m) => m.my);
  const [minX, maxX, minY, maxY] = [
    Math.min(...xs),
    Math.max(...xs),
    Math.min(...ys),
    Math.max(...ys),
  ];
  const availW = Math.max(1, box.width - box.pad.x * 2);
  const availH = Math.max(1, box.height - box.pad.top - box.pad.bottom);
  const scale = Math.min(
    availW / Math.max(maxX - minX, box.minSpanM),
    availH / Math.max(maxY - minY, 1)
  );
  const ox = box.pad.x + (availW - (maxX - minX) * scale) / 2 - minX * scale;
  const oy = box.pad.top + (availH - (maxY - minY) * scale) / 2 - minY * scale;

  return {
    scale,
    toXY: (p) => {
      const m = metres(p);
      return { x: ox + m.mx * scale, y: oy + m.my * scale };
    },
  };
}

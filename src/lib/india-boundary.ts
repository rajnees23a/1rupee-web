/**
 * India boundary + state lines, decoded from TopoJSON (official outline incl.
 * all of J&K and Ladakh). Self-hosted file is tried first; the CDN copy is a
 * fallback so the map still works before the file is added to /public.
 *
 * Self-host (recommended for production), from the project folder:
 *   curl -L -o public/geo/india.topo.json https://cdn.jsdelivr.net/gh/udit-001/india-maps-data@main/topojson/india.json
 */

const SOURCES = [
  "/geo/india.topo.json",
  "https://cdn.jsdelivr.net/gh/udit-001/india-maps-data@main/topojson/india.json",
];

type Pos = [number, number];
type TopoGeometry = {
  type: string;
  arcs?: number[][] | number[][][];
  properties?: Record<string, unknown>;
};
type Topology = {
  type: "Topology";
  transform?: { scale: [number, number]; translate: [number, number] };
  arcs: number[][][];
  objects: Record<string, { type: string; geometries: TopoGeometry[] }>;
};

export type IndiaBoundary = {
  states: GeoJSON.FeatureCollection<GeoJSON.Polygon | GeoJSON.MultiPolygon>;
  outline: GeoJSON.Feature<GeoJSON.MultiLineString>;
  stateLines: GeoJSON.Feature<GeoJSON.MultiLineString>;
  /** Whole world with India cut out — used to dim everything outside India. */
  mask: GeoJSON.Feature<GeoJSON.Polygon>;
  /** Every district (≈726) with a centre point — used by the city search. */
  districts: { name: string; state: string; lon: number; lat: number }[];
};

const key = (p: Pos) => `${p[0]},${p[1]}`;

/** Join the single-use (boundary) arcs end-to-end into closed rings. */
function stitchRings(lines: Pos[][]): Pos[][] {
  const used = new Uint8Array(lines.length);
  const byEnd = new Map<string, number[]>();
  lines.forEach((l, i) => {
    for (const k of [key(l[0]!), key(l[l.length - 1]!)]) {
      const list = byEnd.get(k);
      if (list) list.push(i);
      else byEnd.set(k, [i]);
    }
  });
  const rings: Pos[][] = [];
  for (let i = 0; i < lines.length; i++) {
    if (used[i]) continue;
    used[i] = 1;
    const ring = lines[i]!.slice();
    const startKey = key(ring[0]!);
    for (let guard = 0; guard < lines.length; guard++) {
      const endKey = key(ring[ring.length - 1]!);
      if (endKey === startKey && ring.length > 3) break;
      const next = (byEnd.get(endKey) ?? []).find((j) => !used[j]);
      if (next === undefined) break;
      used[next] = 1;
      const l = lines[next]!;
      const seg = key(l[0]!) === endKey ? l : l.slice().reverse();
      ring.push(...seg.slice(1));
    }
    if (ring.length >= 4 && key(ring[0]!) === key(ring[ring.length - 1]!)) rings.push(ring);
  }
  return rings;
}

function signedArea(r: Pos[]) {
  let a = 0;
  for (let i = 0; i < r.length - 1; i++) a += r[i]![0] * r[i + 1]![1] - r[i + 1]![0] * r[i]![1];
  return a / 2;
}

function decodeArcs(t: Topology): Pos[][] {
  const tr = t.transform;
  return t.arcs.map((arc) => {
    if (!tr) return arc.map((p) => [p[0]!, p[1]!] as Pos);
    let x = 0;
    let y = 0;
    return arc.map((p) => {
      x += p[0]!;
      y += p[1]!;
      return [x * tr.scale[0] + tr.translate[0], y * tr.scale[1] + tr.translate[1]] as Pos;
    });
  });
}

function toGeoJSON(t: Topology): IndiaBoundary {
  const arcs = decodeArcs(t);
  const arc = (i: number) => (i < 0 ? arcs[~i]!.slice().reverse() : arcs[i]!);
  const ring = (ids: number[]) => {
    const pts: Pos[] = [];
    for (const i of ids) {
      const a = arc(i);
      pts.push(...(pts.length ? a.slice(1) : a));
    }
    return pts;
  };

  const obj = t.objects["states"] ?? Object.values(t.objects)[0]!;
  const useCount = new Map<number, number>();
  const count = (ids: number[]) => {
    for (const i of ids) {
      const k = i < 0 ? ~i : i;
      useCount.set(k, (useCount.get(k) ?? 0) + 1);
    }
  };

  const states: IndiaBoundary["states"] = { type: "FeatureCollection", features: [] };
  for (const g of obj.geometries) {
    if (g.type === "Polygon") {
      const rings = g.arcs as number[][];
      rings.forEach(count);
      states.features.push({
        type: "Feature",
        properties: g.properties ?? {},
        geometry: { type: "Polygon", coordinates: rings.map(ring) },
      });
    } else if (g.type === "MultiPolygon") {
      const polys = g.arcs as number[][][];
      polys.forEach((p) => p.forEach(count));
      states.features.push({
        type: "Feature",
        properties: g.properties ?? {},
        geometry: { type: "MultiPolygon", coordinates: polys.map((p) => p.map(ring)) },
      });
    }
  }

  // Arcs used by one state = the national boundary / coastline; shared = state borders.
  const outer: Pos[][] = [];
  const inner: Pos[][] = [];
  for (const [k, n] of useCount) (n === 1 ? outer : inner).push(arcs[k]!);

  // District centres (average of the biggest outer ring) for the city search.
  const districts: IndiaBoundary["districts"] = [];
  for (const g of t.objects["districts"]?.geometries ?? []) {
    const name = String(g.properties?.["district"] ?? "").trim();
    const state = String(g.properties?.["st_nm"] ?? "").trim();
    if (!name || !state) continue;
    const polys = g.type === "Polygon" ? [g.arcs as number[][]] : g.type === "MultiPolygon" ? (g.arcs as number[][][]) : [];
    let best: Pos[] = [];
    for (const poly of polys) {
      const r = ring(poly[0] ?? []);
      if (r.length > best.length) best = r;
    }
    if (!best.length) continue;
    let lon = 0;
    let lat = 0;
    for (const [x, y] of best) {
      lon += x;
      lat += y;
    }
    districts.push({ name, state, lon: lon / best.length, lat: lat / best.length });
  }

  // World rectangle (counter-clockwise) with India's rings as clockwise holes.
  const world: Pos[] = [
    [-180, -85],
    [180, -85],
    [180, 85],
    [-180, 85],
    [-180, -85],
  ];
  const holes = stitchRings(outer).map((r) => (signedArea(r) > 0 ? r.slice().reverse() : r));

  return {
    mask: { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [world, ...holes] } },
    districts,
    states,
    outline: { type: "Feature", properties: {}, geometry: { type: "MultiLineString", coordinates: outer } },
    stateLines: { type: "Feature", properties: {}, geometry: { type: "MultiLineString", coordinates: inner } },
  };
}

let cache: Promise<IndiaBoundary> | null = null;

export function loadIndiaBoundary(): Promise<IndiaBoundary> {
  cache ??= (async () => {
    for (const url of SOURCES) {
      try {
        const res = await fetch(url);
        if (!res.ok) continue;
        const data = (await res.json()) as Topology;
        if (data?.type === "Topology") return toGeoJSON(data);
      } catch {
        // try next source
      }
    }
    cache = null;
    throw new Error("India boundary data unavailable");
  })();
  return cache;
}

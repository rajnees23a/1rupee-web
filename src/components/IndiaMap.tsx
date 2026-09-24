import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { MapLoader } from "@/components/MapLoader";
import "maplibre-gl/dist/maplibre-gl.css";
import type {
  FilterSpecification,
  Map as MLMap,
  Popup as MLPopup,
  GeoJSONSource,
  ExpressionSpecification,
} from "maplibre-gl";
import { loadIndiaBoundary, type IndiaBoundary } from "@/lib/india-boundary";
import { formatIN, type MapDot } from "@/lib/demo-feed";

export type MapHandle = {
  flyTo: (lon: number, lat: number, zoom: number) => void;
  reset: () => void;
  focusMine: () => void;
  /** Fly to a state and keep its boundary highlighted (name as in the Top States list). */
  focusState: (name: string) => void;
  /** Temporarily highlight a state (hover); null restores the selected one. */
  previewState: (name: string | null) => void;
  /** Fly to a contributor's dot and open its popup (name, city, note). */
  focusDot: (dotId: number) => boolean;
  /**
   * Guided tour: fly through the given states one by one (highlighting each), then back to
   * all of India. onStep(i) = now showing stop i; onStep(-1) = final India view;
   * onStep(null) = tour ended (finished or cancelled). Touching the map cancels it.
   * Returns a function that stops the tour.
   */
  tour: (states: string[], onStep: (i: number | null) => void) => () => void;
};

/** "Jammu & Kashmir" and "Jammu and Kashmir" → "jammuandkashmir" */
const stateKey = (name: string) => name.toLowerCase().replace(/&/g, "and").replace(/[^a-z]/g, "");

function bboxOf(geom: GeoJSON.Polygon | GeoJSON.MultiPolygon): [[number, number], [number, number]] {
  let minX = 180, minY = 90, maxX = -180, maxY = -90;
  const polys = geom.type === "Polygon" ? [geom.coordinates] : geom.coordinates;
  for (const poly of polys)
    for (const ring of poly)
      for (const [x, y] of ring) {
        if (x! < minX) minX = x!;
        if (x! > maxX) maxX = x!;
        if (y! < minY) minY = y!;
        if (y! > maxY) maxY = y!;
      }
  return [
    [minX, minY],
    [maxX, maxY],
  ];
}

// Start the heavy downloads immediately (in parallel) instead of waiting for React to mount
// and the map style to load first.
/**
 * MapLibre draws tiles in a Web Worker. In a production build its worker file isn't copied next to
 * the library automatically, so we bundle it ourselves (`?worker&url`) and tell MapLibre where it is.
 */
function loadMaplibre() {
  return Promise.all([
    import("maplibre-gl"),
    import("maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url"),
  ]).then(([lib, worker]) => {
    lib.setWorkerUrl(worker.default);
    return lib;
  });
}
const maplibrePromise = typeof window !== "undefined" ? loadMaplibre() : null;
const boundaryPromise = typeof window !== "undefined" ? loadIndiaBoundary() : null;

const HL_LAYERS = ["state-hl-fill", "state-hl-glow", "state-hl-line"];

type Props = {
  dots: MapDot[];
  className?: string;
  /** true while the visitor drags/zooms the map; false ~2.5s after they stop. */
  onInteract?: (active: boolean) => void;
  /** Called when the visitor clears the highlighted state by clicking empty map. */
  onStateCleared?: () => void;
  /** "Report" link in a dot's popup (not shown on your own dot). */
  onReport?: (dot: { pixelId: number; name: string }) => void;
};

const INDIA_BOUNDS: [[number, number], [number, number]] = [
  [68.2, 6.8],
  [97.4, 35.6],
];
// Camera can't wander far from India.
const MAX_BOUNDS: [[number, number], [number, number]] = [
  [25, -12],
  [140, 50],
];
const FRESH_MS = 2600;
/** Below this zoom India is shown state-by-state (matches the Top States ranking);
 *  at and above it, city clusters and individual dots take over. */
const STATE_VIEW_MAX_ZOOM = 5;
const BASEMAP_STYLE = "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json";
const LABEL_FONT = ["Montserrat Medium", "Open Sans Bold", "Noto Sans Regular"];

/** Leave room for the hero on the left and the stats/ticker at the bottom on desktop. */
function framePadding(el: HTMLElement | null) {
  const w = el?.clientWidth ?? 0;
  const h = el?.clientHeight ?? 0;
  if (w >= 768) {
    return {
      top: Math.round(h * 0.1),
      bottom: Math.round(h * 0.14),
      left: Math.min(Math.round(w * 0.4), 620),
      right: 330, // room for the live-activity panel on the right
    };
  }
  return { top: 16, bottom: 16, left: 12, right: 12 };
}

/** Re-tint CARTO Dark Matter to the 1Rupee navy palette and hide its own borders. */
function tintBasemap(map: MLMap) {
  const set = (id: string, prop: string, value: unknown) => {
    if (map.getLayer(id)) map.setPaintProperty(id, prop, value);
  };
  set("background", "background-color", "#0b1022");
  for (const id of ["landcover", "park_national_park", "park_nature_reserve", "landuse"]) {
    set(id, "fill-color", "#0d1328");
  }
  set("landuse_residential", "fill-color", "rgba(255,160,80,0.035)");
  set("water", "fill-color", "#060913");
  set("waterway", "line-color", "#141c33");
  // Neighbouring country / continent names stay readable but quiet, so they don't
  // fight with the hero text or pull focus from India.
  for (const id of ["place_country_1", "place_country_2", "place_continent"]) {
    set(id, "text-opacity", 0.35);
  }
  // Country/state borders come from our official India boundary layers instead.
  for (const id of ["boundary_country_outline", "boundary_country_inner", "boundary_state", "boundary_county"]) {
    if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", "none");
  }
}

function toFeature(d: MapDot) {
  return {
    type: "Feature" as const,
    geometry: { type: "Point" as const, coordinates: [d.lon, d.lat] },
    properties: {
      id: `pixel_${d.pixelId}`,
      name: d.name,
      city: d.city,
      state: d.state,
      pixelId: d.pixelId,
      at: d.at,
      mine: !!d.mine,
      note: d.note ?? "",
    },
  };
}
const fc = (features: ReturnType<typeof toFeature>[]) => ({
  type: "FeatureCollection" as const,
  features,
});

function timeAgo(at: number) {
  const s = Math.max(0, (Date.now() - at) / 1000);
  if (s < 60) return "Just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}

function popupNode(props: Record<string, unknown>, onReport?: (dot: { pixelId: number; name: string }) => void) {
  const p = props as {
    mine?: boolean;
    name?: string;
    city?: string;
    state?: string;
    pixelId?: number;
    at?: number;
    note?: string;
  };
  const root = document.createElement("div");
  root.className = "pixel-popup";
  const row = (cls: string, text: string) => {
    const el = document.createElement("p");
    el.className = cls;
    el.textContent = text;
    root.appendChild(el);
  };
  row("pp-name", `${p.mine ? "🩷" : "🟠"} ${String(p.name)}${p.mine ? " (you)" : ""}`);
  row("pp-place", `📍 ${String(p.city)}, ${String(p.state)}`);
  if (p.note) row("pp-note", `“${String(p.note)}”`);
  row("pp-pixel", `Dot #${formatIN(Number(p.pixelId))}`);
  row("pp-meta", `Lit up ₹1 · ${timeAgo(Number(p.at))}`);
  if (onReport && !p.mine) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "pp-report";
    btn.textContent = "⚑ Report";
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      onReport({ pixelId: Number(p.pixelId), name: String(p.name) });
    });
    root.appendChild(btn);
  }
  return root;
}

export const IndiaMap = forwardRef<MapHandle, Props>(function IndiaMap(
  { dots, className, onInteract, onStateCleared, onReport },
  ref,
) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const popupRef = useRef<MLPopup | null>(null);
  const libRef = useRef<typeof import("maplibre-gl") | null>(null);
  const readyRef = useRef(false);
  const [loaded, setLoaded] = useState(false);
  const dotsRef = useRef(dots);
  const boundaryRef = useRef<IndiaBoundary | null>(null);
  const selectedStateRef = useRef("");
  const interactRef = useRef(onInteract);
  interactRef.current = onInteract;
  const clearStateRef = useRef(onStateCleared);
  clearStateRef.current = onStateCleared;
  const reportRef = useRef(onReport);
  reportRef.current = onReport;
  dotsRef.current = dots;

  const openPopup = (lon: number, lat: number, props: Record<string, unknown>) => {
    const map = mapRef.current;
    const lib = libRef.current;
    if (!map || !lib) return;
    popupRef.current?.remove();
    popupRef.current = new lib.Popup({ closeButton: false, offset: 12, maxWidth: "240px" })
      .setLngLat([lon, lat])
      .setDOMContent(
        popupNode(
          props,
          reportRef.current
            ? (d) => {
                popupRef.current?.remove();
                reportRef.current?.(d);
              }
            : undefined,
        ),
      )
      .addTo(map);
  };

  useImperativeHandle(ref, () => ({
    flyTo: (lon, lat, zoom) => {
      popupRef.current?.remove();
      mapRef.current?.flyTo({ center: [lon, lat], zoom, duration: 2200, essential: true });
    },
    focusState: (name) => {
      const map = mapRef.current;
      if (!map) return;
      const key = stateKey(name);
      selectedStateRef.current = key;
      setHighlight(key);
      popupRef.current?.remove();
      const f = boundaryRef.current?.states.features.find((x) => x.properties?.["key"] === key);
      if (!f) return;
      const pad = framePadding(containerRef.current);
      map.fitBounds(bboxOf(f.geometry), {
        padding: { top: pad.top + 30, bottom: pad.bottom + 30, left: pad.left + 30, right: pad.right + 30 },
        maxZoom: 7,
        duration: 1400,
        essential: true,
      });
    },
    previewState: (name) => {
      setHighlight(name ? stateKey(name) : selectedStateRef.current);
    },
    reset: () => {
      selectedStateRef.current = "";
      setHighlight("");
      popupRef.current?.remove();
      mapRef.current?.fitBounds(INDIA_BOUNDS, {
        padding: framePadding(containerRef.current),
        duration: 1400,
      });
    },
    tour: (states, onStep) => {
      const map = mapRef.current;
      if (!map) {
        onStep(null);
        return () => undefined;
      }
      let stopped = false;
      const onUser = (e: unknown) => {
        if ((e as { originalEvent?: unknown }).originalEvent) stop();
      };
      const stop = () => {
        if (stopped) return;
        stopped = true;
        map.off("movestart", onUser);
        onStep(null);
      };
      map.on("movestart", onUser);
      popupRef.current?.remove();
      const pause = (ms: number) => new Promise((r) => window.setTimeout(r, ms));
      const fly = (bounds: [[number, number], [number, number]], maxZoom: number) =>
        new Promise<void>((resolve) => {
          map.once("moveend", () => resolve());
          const pad = framePadding(containerRef.current);
          map.fitBounds(bounds, {
            padding: { top: pad.top + 30, bottom: pad.bottom + 30, left: pad.left + 30, right: pad.right + 30 },
            maxZoom,
            duration: 1800,
            essential: true,
          });
        });
      (async () => {
        for (let i = 0; i < states.length; i++) {
          if (stopped) return;
          const key = stateKey(states[i]!);
          const f = boundaryRef.current?.states.features.find((x) => x.properties?.["key"] === key);
          if (!f) continue;
          onStep(i);
          selectedStateRef.current = key;
          setHighlight(key);
          await fly(bboxOf(f.geometry), 6.2);
          if (stopped) return;
          await pause(1700);
        }
        if (stopped) return;
        onStep(-1);
        selectedStateRef.current = "";
        setHighlight("");
        await fly(INDIA_BOUNDS, 6);
        if (stopped) return;
        await pause(1800);
        stop();
      })();
      return stop;
    },
    focusDot: (dotId) => {
      const map = mapRef.current;
      const d = dotsRef.current.find((x) => x.id === dotId);
      if (!map || !d) return false;
      popupRef.current?.remove();
      map.flyTo({ center: [d.lon, d.lat], zoom: 10, duration: 2200, essential: true });
      map.once("moveend", () => openPopup(d.lon, d.lat, toFeature(d).properties));
      return true;
    },
    focusMine: () => {
      const map = mapRef.current;
      const mine = dotsRef.current.find((d) => d.mine);
      if (!map || !mine) return;
      popupRef.current?.remove();
      map.flyTo({ center: [mine.lon, mine.lat], zoom: 10, duration: 2800, essential: true });
      map.once("moveend", () => openPopup(mine.lon, mine.lat, toFeature(mine).properties));
    },
  }));

  // create map (browser only)
  useEffect(() => {
    let cancelled = false;
    let raf = 0;
    let ro: ResizeObserver | null = null;

    (async () => {
      const lib = await (maplibrePromise ?? loadMaplibre());
      if (cancelled || !containerRef.current) return;
      libRef.current = lib;
      const map = new lib.Map({
        container: containerRef.current,
        style: BASEMAP_STYLE,
        bounds: INDIA_BOUNDS,
        fitBoundsOptions: { padding: framePadding(containerRef.current) },
        maxBounds: MAX_BOUNDS,
        minZoom: 3,
        maxZoom: 13,
        maxPitch: 0,
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
        cooperativeGestures: false,
      });
      // Hide the "Lighting up India…" placeholder once the first real frame is ready
      // (with a safety timeout so a slow tile never leaves it stuck).
      map.once("load", () => !cancelled && setLoaded(true));
      // Last-resort safety net (e.g. WebGL problems) so the placeholder never sticks forever.
      window.setTimeout(() => !cancelled && setLoaded(true), 12000);
      map.touchZoomRotate.disableRotation();
      map.keyboard.disableRotation();
      mapRef.current = map;
      if (import.meta.env.DEV) (window as unknown as { __map?: MLMap }).__map = map;
      // Bottom-right stack: zoom +/− sits just above the small (i) credits button.
      // (MapLibre stacks bottom controls upward, so the one added last ends up on top.)
      map.addControl(new lib.AttributionControl({ compact: true }), "bottom-right");
      map.addControl(new lib.NavigationControl({ showCompass: false }), "bottom-right");
      // Start with the credits folded into the small (i) button. MapLibre only auto-expands
      // compact credits the first time it adds the "compact" class, so we add it up front.
      containerRef.current.querySelector(".maplibregl-ctrl-attrib")?.classList.add("maplibregl-compact");

      // Only react to real size changes (not every re-render) so the camera never drifts.
      let lastW = containerRef.current.clientWidth;
      let lastH = containerRef.current.clientHeight;
      ro = new ResizeObserver((entries) => {
        const r = entries[0]?.contentRect;
        if (!r) return;
        const w = Math.round(r.width);
        const h = Math.round(r.height);
        if (w === lastW && h === lastH) return;
        lastW = w;
        lastH = h;
        map.resize();
      });
      ro.observe(containerRef.current);

      // Tell the page when the visitor is exploring the map (user gestures only,
      // not programmatic fly-tos), so it can fade the hero text out of the way.
      let idleTimer = 0;
      map.on("movestart", (e) => {
        if (!(e as { originalEvent?: unknown }).originalEvent) return;
        window.clearTimeout(idleTimer);
        interactRef.current?.(true);
      });
      map.on("moveend", () => {
        window.clearTimeout(idleTimer);
        idleTimer = window.setTimeout(() => interactRef.current?.(false), 2500);
      });

      const setupLayers = () => {
        tintBasemap(map);
        // First label layer: India fills/lines go under city labels, dots go on top of everything.
        const firstSymbol = map.getStyle().layers.find((l) => l.type === "symbol")?.id;

        const empty = { type: "FeatureCollection" as const, features: [] };
        map.addSource("india-states", { type: "geojson", data: empty });
        map.addSource("india-outline", { type: "geojson", data: empty });
        map.addSource("india-state-lines", { type: "geojson", data: empty });
        map.addLayer(
          {
            id: "india-fill",
            type: "fill",
            source: "india-states",
            paint: { "fill-color": "rgba(255,170,90,0.045)" },
          },
          firstSymbol,
        );
        map.addLayer(
          {
            id: "india-state-lines",
            type: "line",
            source: "india-state-lines",
            paint: {
              "line-color": "rgba(255,255,255,0.14)",
              "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.4, 7, 1],
              "line-dasharray": [2, 2],
            },
          },
          firstSymbol,
        );
        // Spotlight: everything outside India (land, sea, foreign labels) is dimmed.
        // Sits above the basemap + its labels, below India's outline and the dots.
        map.addSource("india-mask", { type: "geojson", data: empty });
        map.addLayer({
          id: "india-mask",
          type: "fill",
          source: "india-mask",
          paint: { "fill-color": "#050811", "fill-opacity": 0.55, "fill-antialias": false },
        });
        map.addLayer({
          id: "india-glow",
          type: "line",
          source: "india-outline",
          paint: { "line-color": "rgba(255,138,48,0.3)", "line-width": 6, "line-blur": 6 },
        });
        map.addLayer({
          id: "india-line",
          type: "line",
          source: "india-outline",
          paint: { "line-color": "rgba(255,190,130,0.55)", "line-width": 1.1 },
        });
        // Selected / hovered state: warm fill + glowing border (filter set by setHighlight).
        const none: FilterSpecification = ["==", ["get", "key"], "__none__"];
        map.addLayer({
          id: "state-hl-fill",
          type: "fill",
          source: "india-states",
          filter: none,
          paint: { "fill-color": "rgba(255,160,70,0.14)" },
        });
        map.addLayer({
          id: "state-hl-glow",
          type: "line",
          source: "india-states",
          filter: none,
          paint: { "line-color": "rgba(255,150,60,0.6)", "line-width": 8, "line-blur": 6 },
        });
        map.addLayer({
          id: "state-hl-line",
          type: "line",
          source: "india-states",
          filter: none,
          paint: { "line-color": "rgb(255,205,150)", "line-width": 1.8 },
        });
        // Reveal the map as soon as India + the dots are on screen (tiles keep streaming in),
        // or 1.5s after the style is ready if the boundary is slow.
        // …but only once a frame has actually been drawn, so there's never an empty gap
        // between the placeholder fading out and the map appearing.
        window.setTimeout(() => {
          if (cancelled) return;
          map.once("render", () => !cancelled && setLoaded(true));
          map.triggerRepaint();
        }, 1500);
        (boundaryPromise ?? loadIndiaBoundary())
          .then((b) => {
            if (cancelled) return;
            (map.getSource("india-mask") as GeoJSONSource | undefined)?.setData(b.mask);
            // tag each state with a normalised key so Top States names match the map data
            for (const f of b.states.features) {
              f.properties = { ...f.properties, key: stateKey(String(f.properties?.["st_nm"] ?? "")) };
            }
            boundaryRef.current = b;
            (map.getSource("india-states") as GeoJSONSource | undefined)?.setData(b.states);
            setHighlight(selectedStateRef.current);
            map.once("render", () => !cancelled && setLoaded(true));
            (map.getSource("india-outline") as GeoJSONSource | undefined)?.setData(b.outline);
            (map.getSource("india-state-lines") as GeoJSONSource | undefined)?.setData(b.stateLines);
          })
          .catch(() => undefined);

        map.addSource("contributors", {
          type: "geojson",
          data: fc([]),
          cluster: true,
          clusterRadius: 38,
          clusterMaxZoom: 8,
        });
        map.addSource("fresh", { type: "geojson", data: fc([]) });
        map.addSource("mine", { type: "geojson", data: fc([]) });

        // States view (zoomed out): one glowing bubble per state. Its size/brightness is
        // relative to the leading state, so it always agrees with the Top States panel.
        map.addSource("states-agg", { type: "geojson", data: fc([]) });
        const t: ExpressionSpecification = ["get", "t"]; // 0..1 = count / top state's count
        map.addLayer({
          id: "state-halo",
          type: "circle",
          source: "states-agg",
          maxzoom: STATE_VIEW_MAX_ZOOM,
          paint: {
            "circle-color": "rgb(255,140,50)",
            "circle-radius": ["interpolate", ["linear"], t, 0, 12, 1, 70],
            "circle-opacity": ["interpolate", ["linear"], t, 0, 0.06, 1, 0.3],
            "circle-blur": 1,
          },
        });
        map.addLayer({
          id: "state-glow",
          type: "circle",
          source: "states-agg",
          maxzoom: STATE_VIEW_MAX_ZOOM,
          paint: {
            "circle-color": "rgb(255,150,60)",
            "circle-radius": ["interpolate", ["linear"], t, 0, 7, 1, 32],
            "circle-opacity": ["interpolate", ["linear"], t, 0, 0.3, 1, 0.85],
            "circle-blur": 0.8,
          },
        });
        map.addLayer({
          id: "state-core",
          type: "circle",
          source: "states-agg",
          maxzoom: STATE_VIEW_MAX_ZOOM,
          paint: {
            "circle-color": [
              "interpolate",
              ["linear"],
              t,
              0,
              "rgb(255,150,60)",
              0.5,
              "rgb(255,196,110)",
              1,
              "rgb(255,240,200)",
            ],
            "circle-radius": ["interpolate", ["linear"], t, 0, 2.5, 1, 9],
          },
        });
        map.addLayer({
          id: "state-count",
          type: "symbol",
          source: "states-agg",
          maxzoom: STATE_VIEW_MAX_ZOOM,
          layout: {
            "text-field": ["to-string", ["get", "count"]],
            "text-font": LABEL_FONT,
            "text-size": ["interpolate", ["linear"], t, 0, 10, 1, 14],
            // Numbers of neighbouring states (e.g. Delhi / Haryana) move around each other
            // instead of stacking; the bigger state gets first pick of the spot.
            "text-variable-anchor": ["top", "bottom", "right", "left"],
            "text-radial-offset": 1.1,
            "symbol-sort-key": ["-", 0, ["get", "count"]],
            "text-allow-overlap": false,
          },
          paint: {
            "text-color": "rgba(255,255,255,0.85)",
            "text-halo-color": "rgba(5,8,17,0.85)",
            "text-halo-width": 1.2,
          },
        });

        // clusters — size, glow and colour grow with the number of people, on a log
        // scale so 10 vs 100 vs 1 lakh all look clearly different.
        const lnCount: ExpressionSpecification = ["ln", ["get", "point_count"]];
        map.addLayer({
          id: "cluster-halo",
          minzoom: STATE_VIEW_MAX_ZOOM,
          type: "circle",
          source: "contributors",
          filter: ["has", "point_count"],
          paint: {
            "circle-color": "rgb(255,140,50)",
            "circle-radius": ["interpolate", ["linear"], lnCount, 0.7, 16, 2.3, 24, 4.6, 44, 6.9, 64, 11.5, 90],
            "circle-opacity": ["interpolate", ["linear"], lnCount, 0.7, 0.05, 4.6, 0.14, 11.5, 0.28],
            "circle-blur": 1,
          },
        });
        map.addLayer({
          id: "cluster-glow",
          minzoom: STATE_VIEW_MAX_ZOOM,
          type: "circle",
          source: "contributors",
          filter: ["has", "point_count"],
          paint: {
            "circle-color": "rgb(255,150,60)",
            "circle-radius": ["interpolate", ["linear"], lnCount, 0.7, 9, 2.3, 13, 4.6, 22, 6.9, 32, 11.5, 46],
            "circle-opacity": ["interpolate", ["linear"], lnCount, 0.7, 0.25, 4.6, 0.5, 11.5, 0.8],
            "circle-blur": 0.8,
          },
        });
        map.addLayer({
          id: "cluster-core",
          minzoom: STATE_VIEW_MAX_ZOOM,
          type: "circle",
          source: "contributors",
          filter: ["has", "point_count"],
          paint: {
            "circle-color": [
              "interpolate",
              ["linear"],
              lnCount,
              0.7,
              "rgb(255,150,60)",
              4.6,
              "rgb(255,196,110)",
              9,
              "rgb(255,236,190)",
            ],
            "circle-radius": ["interpolate", ["linear"], lnCount, 0.7, 2.5, 2.3, 3.5, 4.6, 5.5, 6.9, 7, 11.5, 9],
          },
        });
        map.addLayer({
          id: "cluster-count",
          minzoom: STATE_VIEW_MAX_ZOOM,
          type: "symbol",
          source: "contributors",
          filter: ["all", ["has", "point_count"], [">=", ["get", "point_count"], 6]],
          layout: {
            "text-field": ["get", "point_count_abbreviated"],
            "text-font": LABEL_FONT,
            "text-size": ["interpolate", ["linear"], lnCount, 1.8, 10, 4.6, 11, 9, 13],
            "text-offset": [0, 1.4],
          },
          paint: {
            "text-color": "rgba(255,255,255,0.8)",
            "text-halo-color": "rgba(5,8,17,0.8)",
            "text-halo-width": 1,
          },
        });

        // individual dots
        map.addLayer({
          id: "dot-glow",
          minzoom: STATE_VIEW_MAX_ZOOM,
          type: "circle",
          source: "contributors",
          filter: ["!", ["has", "point_count"]],
          paint: {
            "circle-color": "rgba(255,158,70,0.35)",
            "circle-radius": ["interpolate", ["linear"], ["zoom"], 4, 5, 12, 12],
            "circle-blur": 1,
          },
        });
        map.addLayer({
          id: "dot-core",
          minzoom: STATE_VIEW_MAX_ZOOM,
          type: "circle",
          source: "contributors",
          filter: ["!", ["has", "point_count"]],
          paint: {
            "circle-color": "rgb(255,168,90)",
            "circle-radius": ["interpolate", ["linear"], ["zoom"], 4, 2, 12, 4.5],
            "circle-stroke-color": "rgba(255,255,255,0.5)",
            "circle-stroke-width": 0.6,
          },
        });

        // fresh contributions: expanding ring + strong glow
        map.addLayer({
          id: "fresh-ring",
          type: "circle",
          source: "fresh",
          paint: {
            "circle-color": "rgba(0,0,0,0)",
            "circle-stroke-color": "rgb(80,255,170)",
            "circle-stroke-width": 1.5,
            "circle-radius": ["+", 4, ["*", 26, ["get", "e"]]],
            "circle-stroke-opacity": ["-", 1, ["get", "e"]],
          },
        });
        map.addLayer({
          id: "fresh-core",
          type: "circle",
          source: "fresh",
          paint: {
            "circle-color": "rgb(80,255,170)",
            "circle-radius": ["+", 3, ["*", 5, ["-", 1, ["get", "e"]]]],
            "circle-opacity": ["-", 1, ["*", 0.6, ["get", "e"]]],
            "circle-blur": 0.4,
          },
        });

        // current user: sonar ring that keeps expanding outward, soft pulse, bright core, "YOU" tag
        map.addLayer({
          id: "mine-ring",
          type: "circle",
          source: "mine",
          paint: {
            "circle-color": "rgba(0,0,0,0)",
            "circle-radius": 8,
            "circle-stroke-color": "rgb(255,120,190)",
            "circle-stroke-width": 2,
            "circle-stroke-opacity": 1,
          },
        });
        map.addLayer({
          id: "mine-pulse",
          type: "circle",
          source: "mine",
          paint: { "circle-color": "rgba(255,120,190,0.25)", "circle-radius": 14, "circle-blur": 0.6 },
        });
        map.addLayer({
          id: "mine-core",
          type: "circle",
          source: "mine",
          paint: {
            "circle-color": "rgb(255,120,190)",
            "circle-radius": 6,
            "circle-stroke-color": "rgba(255,255,255,0.95)",
            "circle-stroke-width": 2,
          },
        });
        map.addLayer({
          id: "mine-label",
          type: "symbol",
          source: "mine",
          layout: {
            "text-field": "YOU",
            "text-font": LABEL_FONT,
            "text-size": 11,
            "text-letter-spacing": 0.15,
            "text-anchor": "bottom",
            "text-offset": [0, -1.3],
            "text-allow-overlap": true,
            "text-ignore-placement": true,
          },
          paint: {
            "text-color": "#ffffff",
            "text-halo-color": "rgb(214,60,140)",
            "text-halo-width": 2,
            "text-halo-blur": 0.5,
          },
        });

        // interactions
        const clickable = ["dot-core", "dot-glow", "mine-core", "fresh-core"];
        map.on("click", (e) => {
          const hit = map.queryRenderedFeatures(e.point, { layers: clickable })[0];
          if (hit && hit.geometry.type === "Point") {
            const [lon, lat] = hit.geometry.coordinates as [number, number];
            openPopup(lon, lat, hit.properties);
            return;
          }
          const st = map.queryRenderedFeatures(e.point, { layers: ["state-glow"] })[0];
          if (st && st.geometry.type === "Point") {
            const center = st.geometry.coordinates as [number, number];
            map.easeTo({ center, zoom: STATE_VIEW_MAX_ZOOM + 0.8, duration: 1000 });
            return;
          }
          const cl = map.queryRenderedFeatures(e.point, { layers: ["cluster-glow"] })[0];
          if (cl && cl.geometry.type === "Point") {
            const src = map.getSource("contributors") as GeoJSONSource;
            const center = cl.geometry.coordinates as [number, number];
            src
              .getClusterExpansionZoom(cl.properties["cluster_id"] as number)
              .then((z) => map.easeTo({ center, zoom: z + 0.3, duration: 900 }))
              .catch(() => undefined);
            return;
          }
          // Clicked empty map: close any popup and clear the Top States highlight.
          popupRef.current?.remove();
          if (selectedStateRef.current) {
            selectedStateRef.current = "";
            setHighlight("");
            clearStateRef.current?.();
          }
        });
        for (const l of [...clickable, "cluster-glow", "state-glow"]) {
          map.on("mouseenter", l, () => (map.getCanvas().style.cursor = "pointer"));
          map.on("mouseleave", l, () => (map.getCanvas().style.cursor = ""));
        }

        // Hover previews (mouse/trackpad only — phones keep tap-to-open):
        // a dot shows its name, city, note and Pixel ID; a state bubble shows its total.
        const canHover = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
        const hoverPopup = new lib.Popup({
          closeButton: false,
          closeOnClick: false,
          offset: 12,
          maxWidth: "240px",
          className: "hover-popup",
        });
        let hoverKey = "";
        const hideHover = () => {
          if (!hoverKey) return;
          hoverPopup.remove();
          hoverKey = "";
        };
        const statePreview = (props: Record<string, unknown>) => {
          const root = document.createElement("div");
          root.className = "pixel-popup";
          const a = document.createElement("p");
          a.className = "pp-name";
          a.textContent = String(props["state"]);
          const b = document.createElement("p");
          b.className = "pp-pixel";
          b.textContent = `${formatIN(Number(props["count"]))} ${Number(props["count"]) === 1 ? "dot" : "dots"} lit`;
          const c = document.createElement("p");
          c.className = "pp-meta";
          c.textContent = "Click to zoom in";
          root.append(a, b, c);
          return root;
        };
        if (canHover) {
          map.on("mousemove", (e) => {
            const dot = map.queryRenderedFeatures(e.point, {
              layers: ["mine-core", "mine-pulse", "dot-core", "dot-glow"],
            })[0];
            const st = dot ? undefined : map.queryRenderedFeatures(e.point, { layers: ["state-glow"] })[0];
            const f = dot ?? st;
            if (!f || f.geometry.type !== "Point") return hideHover();
            const key = dot ? `dot:${String(f.properties["id"])}` : `state:${String(f.properties["state"])}`;
            if (key === hoverKey) return;
            // the same dot is already open from a click — don't show it twice
            const open = popupRef.current?.isOpen() ? popupRef.current.getLngLat() : null;
            const [lon, lat] = f.geometry.coordinates as [number, number];
            if (open && Math.abs(open.lng - lon) < 1e-6 && Math.abs(open.lat - lat) < 1e-6) return hideHover();
            hoverKey = key;
            hoverPopup
              .setLngLat([lon, lat])
              .setDOMContent(dot ? popupNode(f.properties) : statePreview(f.properties))
              .addTo(map);
          });
          map.getCanvas().addEventListener("mouseleave", hideHover);
          map.on("movestart", hideHover);
          map.on("click", hideHover);
        }

        readyRef.current = true;
        sync();

        const tick = (t: number) => {
          const pulse = 0.5 + 0.5 * Math.sin(t / 450);
          map.setPaintProperty("mine-pulse", "circle-radius", 12 + pulse * 8);
          map.setPaintProperty("mine-pulse", "circle-opacity", 0.6 + pulse * 0.4);
          // sonar: every 2s a ring grows from the dot and fades out
          const ph = (t % 2000) / 2000;
          map.setPaintProperty("mine-ring", "circle-radius", 8 + ph * 30);
          map.setPaintProperty("mine-ring", "circle-stroke-opacity", 1 - ph);
          const fresh = dotsRef.current.filter((d) => d.born > 0 && t - d.born < FRESH_MS && !d.mine);
          const freshSrc = map.getSource("fresh") as GeoJSONSource | undefined;
          freshSrc?.setData({
            type: "FeatureCollection",
            features: fresh.map((d) => {
              const f = toFeature(d);
              return { ...f, properties: { ...f.properties, e: (t - d.born) / FRESH_MS } };
            }),
          });
          raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      };
      // Draw India + dots as soon as the style is parsed; don't wait for every tile.
      if (map.isStyleLoaded()) setupLayers();
      else map.once("style.load", setupLayers);
    })();

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      ro?.disconnect();
      popupRef.current?.remove();
      mapRef.current?.remove();
      mapRef.current = null;
      readyRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setHighlight = (key: string) => {
    const map = mapRef.current;
    if (!map) return;
    const filter: FilterSpecification = ["==", ["get", "key"], key || "__none__"];
    for (const id of HL_LAYERS) if (map.getLayer(id)) map.setFilter(id, filter);
  };

  const sync = () => {
    const map = mapRef.current;
    if (!map || !readyRef.current) return;
    const list = dotsRef.current;
    (map.getSource("contributors") as GeoJSONSource).setData(
      fc(list.filter((d) => !d.mine).map(toFeature)),
    );
    (map.getSource("mine") as GeoJSONSource).setData(fc(list.filter((d) => d.mine).map(toFeature)));

    // Per-state totals (every dot, including yours) placed at the average of that state's dots.
    const agg = new Map<string, { n: number; lon: number; lat: number }>();
    for (const d of list) {
      const a = agg.get(d.state) ?? { n: 0, lon: 0, lat: 0 };
      a.n += 1;
      a.lon += d.lon;
      a.lat += d.lat;
      agg.set(d.state, a);
    }
    const top = Math.max(1, ...[...agg.values()].map((a) => a.n));
    (map.getSource("states-agg") as GeoJSONSource).setData({
      type: "FeatureCollection",
      features: [...agg].map(([state, a]) => ({
        type: "Feature" as const,
        geometry: { type: "Point" as const, coordinates: [a.lon / a.n, a.lat / a.n] },
        properties: { state, count: a.n, t: a.n / top },
      })),
    });
  };

  useEffect(() => {
    sync();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dots]);

  return (
    <div className={`relative bg-[#0b1022] ${className ?? ""}`}>
      {/* size-full, not absolute: MapLibre forces position:relative on its container */}
      <div ref={containerRef} className="india-map size-full" />
      <MapLoader visible={!loaded} />
    </div>
  );
});

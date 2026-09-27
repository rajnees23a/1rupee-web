/**
 * DEMO MODE ONLY.
 *
 * Everything in this module is simulated so the experience can be designed and
 * reviewed before the payment gateway and database are connected. No value here
 * represents a real person or a real payment. The UI always shows a DEMO badge
 * while this is the active data source.
 *
 * Every demo contributor is pinned to a real geographic coordinate (a
 * privacy-safe offset around a real Indian city). Seeded contributors use a
 * fixed-seed RNG so they stay in the same places across reloads.
 */

import { PLACES, randomPlace, privacyJitter, type Place } from "./india-geo";

/**
 * false = LIVE: map, counter, leaderboard and ticker come from real verified dots (/api/feed).
 * true  = DEMO: simulated contributors (only for design reviews — shows a DEMO DATA badge).
 */
export const DEMO_MODE = false;

const FIRST_NAMES = [
  "Rajat", "Priya", "Aman", "Neha", "Rajneesh", "Ishita", "Karan", "Meera",
  "Vikram", "Ananya", "Farhan", "Sneha", "Arjun", "Divya", "Rohit", "Tanvi",
  "Kabir", "Nisha", "Dev", "Ritika",
];

// DEMO: sample notes so "Notes from strangers" isn't empty before real users arrive.
const DEMO_NOTES = [
  "To whoever finds this — you're doing great. Keep going ✨",
  "Lit this one for my Nani. She would have loved it ❤️",
  "First job, first salary, first dot!",
  "Ek rupaya, ek sapna 🌟",
  "Say hi if you're from my city 👋",
  "Studying for exams. Wish me luck 📚",
  "For everyone working the night shift tonight.",
  "My town is small, but now it glows.",
  "Hi future me. Hope you're smiling.",
  "Keep shining, India ✨",
  "Just moved here. Hello, neighbours!",
  "For my mom, who taught me small things matter.",
  "Chai, rain and a tiny light. Perfect evening ☕",
  "Proud of where I come from.",
];

export type MapDot = {
  id: number;
  lon: number;
  lat: number;
  /** performance.now() when it appeared live; -1 for existing contributors */
  born: number;
  mine?: boolean;
  name: string;
  city: string;
  state: string;
  pixelId: number;
  /** epoch ms when lit */
  at: number;
  /** optional public note shown when someone taps the dot */
  note?: string;
  /** the owner's profile photo, if they chose to show it on their dot card */
  photo?: string;
};

export type ActivityEvent = {
  id: number;
  name: string;
  place: Place;
  kind: "lit" | "joined";
  at: number;
  /** the dot this event created (only for "lit") */
  dotId?: number;
};

let seq = 0;
export const nextId = () => ++seq;

export const DEMO_START_PIXELS = 84_721_394;
export const DEMO_START_ONLINE = 1_284;

let pixelCounter = DEMO_START_PIXELS;
export const claimPixel = () => ++pixelCounter;

function mulberry32(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic: same contributors, same coordinates, every reload. */
export function seedDots(count: number): MapDot[] {
  const rng = mulberry32(1_000_001);
  const noteRng = mulberry32(42); // separate stream so dot positions stay the same
  const total = PLACES.reduce((s, p) => s + p.weight, 0);
  const now = Date.now();
  const dots: MapDot[] = [];
  for (let i = 0; i < count; i++) {
    let r = rng() * total;
    let place = PLACES[0]!;
    for (const p of PLACES) {
      r -= p.weight;
      if (r <= 0) {
        place = p;
        break;
      }
    }
    // privacy-safe offset around the city centre (~ up to 25 km)
    const ang = rng() * Math.PI * 2;
    const dist = Math.sqrt(rng()) * 0.22;
    dots.push({
      id: nextId(),
      lon: place.lon + Math.cos(ang) * dist,
      lat: place.lat + Math.sin(ang) * dist,
      born: -1,
      name: FIRST_NAMES[Math.floor(rng() * FIRST_NAMES.length)]!,
      city: place.city,
      state: place.state,
      pixelId: DEMO_START_PIXELS - i,
      at: now - Math.floor(rng() * 1000 * 60 * 60 * 72),
      note: noteRng() < 0.14 ? DEMO_NOTES[Math.floor(noteRng() * DEMO_NOTES.length)] : undefined,
    });
  }
  return dots;
}

export function makeEvent(): { event: ActivityEvent; dot: MapDot | null } {
  const place = randomPlace();
  const name = FIRST_NAMES[Math.floor(Math.random() * FIRST_NAMES.length)]!;
  const kind: ActivityEvent["kind"] = Math.random() > 0.35 ? "lit" : "joined";
  const at = Date.now();
  let dot: MapDot | null = null;
  if (kind === "lit") {
    const j = privacyJitter(place.lon, place.lat, 0.35);
    dot = {
      id: nextId(),
      lon: j.lon,
      lat: j.lat,
      born: performance.now(),
      name,
      city: place.city,
      state: place.state,
      pixelId: claimPixel(),
      at,
      note: Math.random() < 0.3 ? DEMO_NOTES[Math.floor(Math.random() * DEMO_NOTES.length)] : undefined,
    };
  }
  return { event: { id: nextId(), name, place, kind, at, dotId: dot?.id }, dot };
}

export function formatIN(n: number) {
  return n.toLocaleString("en-IN");
}

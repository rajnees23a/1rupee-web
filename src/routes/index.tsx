import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { IndiaMap, type MapHandle } from "@/components/IndiaMap";
import { ActivityTicker } from "@/components/ActivityTicker";
import { OdometerNumber } from "@/components/OdometerNumber";
import { PixelCard, type Pixel } from "@/components/PixelCard";
import { Sheet } from "@/components/Sheet";
import { StateLeaderboard, type StateRow as StateRowT } from "@/components/StateLeaderboard";
import { GoogleSignInButton, type GoogleUser } from "@/components/GoogleSignInButton";
import { UserMenu } from "@/components/UserMenu";
import { HowItWorks } from "@/components/HowItWorks";
import { WelcomePopup } from "@/components/WelcomePopup";
import { TourCard, loadNews } from "@/components/TourCard";
import { editMyNote, type MySettings } from "@/lib/profile.functions";
import { getMe, signOut } from "@/lib/auth.functions";
import { claimFreeDot, getMyDot, type PublicDot } from "@/lib/pay.functions";
import { startConversation, unreadTotal } from "@/lib/chat.functions";
import { FEED_POLL_MS, FEED_URL, type Feed } from "@/lib/feed";
import { REPORT_REASONS, reportDot } from "@/lib/admin.functions";
import { renderPixelCard } from "@/lib/pixel-card";
import { LegalLinks } from "@/components/LegalPage";
import { SITE } from "@/lib/site-info";
import { addDistricts, nearestCity, searchCities } from "@/lib/india-cities";
import { loadIndiaBoundary } from "@/lib/india-boundary";
import { ALL_STATES, offsetMeters, type Place } from "@/lib/india-geo";
import {
  DEMO_MODE,
  DEMO_START_ONLINE,
  DEMO_START_PIXELS,
  claimPixel,
  formatIN,
  makeEvent,
  nextId,
  seedDots,
  type ActivityEvent,
  type MapDot,
} from "@/lib/demo-feed";

// Your exact dot spot lives ONLY in this browser (localStorage) — never sent to our server.
type LonLat = { lon: number; lat: number };
const EXACT_KEY = (n: number) => `1r_exact_${n}`;
function saveExactSpot(n: number, s: LonLat) {
  try {
    localStorage.setItem(EXACT_KEY(n), JSON.stringify({ lon: +s.lon.toFixed(5), lat: +s.lat.toFixed(5) }));
  } catch {
    /* storage unavailable — the public spot is used */
  }
}
function readExactSpot(n: number): LonLat | null {
  try {
    const v = JSON.parse(localStorage.getItem(EXACT_KEY(n)) ?? "null") as Partial<LonLat> | null;
    return v && typeof v.lon === "number" && typeof v.lat === "number" ? { lon: v.lon, lat: v.lat } : null;
  } catch {
    return null;
  }
}

export const Route = createFileRoute("/")({
  head: () => {
    const title = "Ek Diya — light up your dot on India's live map";
    const description =
      "Put yourself on a live map of India — free. Sign in, pick your city, leave a short note, and your own glowing dot appears, with a Dot Card you can share.";
    const image = `${SITE_URL}/og-image.png`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        // Link previews (WhatsApp, Instagram, Facebook, LinkedIn, X/Twitter, iMessage…)
        { property: "og:site_name", content: "Ek Diya" },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { property: "og:url", content: SITE_URL },
        { property: "og:image", content: image },
        { property: "og:image:secure_url", content: image },
        { property: "og:image:type", content: "image/png" },
        { property: "og:image:width", content: "1200" },
        { property: "og:image:height", content: "630" },
        { property: "og:image:alt", content: "A glowing map of India lit up with dots — One tap. One dot. One India." },
        { property: "og:locale", content: "en_IN" },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: title },
        { name: "twitter:description", content: description },
        { name: "twitter:image", content: image },
      ],
    };
  },
  component: Home,
});

/** Public site address used in link previews (crawlers need absolute URLs). Change if the domain differs. */
const SITE_URL = "https://ekdiya.in";

type Step = "intro" | "locating" | "pick" | "note" | "found" | "paying" | "success";

const NOTE_MAX = 140;
type SheetKey = null | "stories" | "about" | "faq" | "share" | "states";

const FAQ: [string, string][] = [
  ["What is Ek Diya?", "A live map of India that anyone can put themselves on. Sign in, pick your city, leave a short note, and a glowing dot appears near you. The more people join, the brighter the country gets."],
  ["What does it cost?", "Nothing. It's completely free. There is no payment anywhere on this site — no card, no UPI, nothing to buy."],
  [
    "What do I get?",
    "Four things, instantly: (1) a permanent numbered dot on the live map, (2) your first name, city and a short note shown when someone taps it, (3) a downloadable Dot Card image you can share, and (4) a personal link that flies straight to your dot.",
  ],
  ["Can I light more than one dot?", "One dot per Google account — that's what keeps the map honest instead of filling up with duplicates."],
  ["Why do I have to sign in?", "Only to keep it to one dot per person, and so you can find your dot again from any device. We never see your password and never post anything anywhere."],
  ["When does my dot appear?", "Straight away, the moment you finish. No waiting, no approval queue."],
  ["Can anyone see where I live?", "No. Everyone else sees your dot about 50–100 metres away from where you are, in a random direction. Only you, on your own phone or laptop, see it at your exact spot — and that exact spot never leaves your device."],
  ["What do other people see?", "Your first name, city and state, your dot number, your note and your profile photo — you can hide the photo or the note any time in Settings. Never your email, surname or phone number."],
  ["Can I change or remove my note?", "Yes — email us from the Contact page and we'll edit or remove it. We also remove notes that are abusive or share private details."],
  ["Can I remove my dot completely?", "Yes. Email us from the Contact page and we'll take it off the map."],
];

function timeAgo(at: number) {
  const s = Math.max(0, (Date.now() - at) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}


function Home() {
  const navigate = useNavigate();
  const mapRef = useRef<MapHandle>(null);
  const [dots, setDots] = useState<MapDot[]>([]);
  const [events, setEvents] = useState<ActivityEvent[]>([]);
  const [pixels, setPixels] = useState(DEMO_MODE ? DEMO_START_PIXELS : 0);
  const [online, setOnline] = useState(DEMO_START_ONLINE);

  const [flowOpen, setFlowOpen] = useState(false);
  const [step, setStep] = useState<Step>("intro");
  const [place, setPlace] = useState<Place | null>(null);
  const [pixel, setPixel] = useState<Pixel | null>(null);
  const [sheet, setSheet] = useState<SheetKey>(null);
  // "Report" from a dot's popup
  const [reportTarget, setReportTarget] = useState<{ pixelId: number; name: string } | null>(null);
  // "Message" on someone's dot: either a gate popup, or off to /messages.
  const [msgGate, setMsgGate] = useState<null | { state: "login" | "no_dot" | "busy" | "error"; name: string; text?: string }>(null);
  const [unread, setUnread] = useState(0);
  // Editing the note on my own dot (from its card on the map)
  const [noteEdit, setNoteEdit] = useState<null | "open" | "saving" | "error">(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [reportReason, setReportReason] = useState<string | null>(null);
  const [reportDetails, setReportDetails] = useState("");
  const [reportState, setReportState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [copied, setCopied] = useState(false);
  // Desktop: hero text fades while the visitor drags/zooms the map.
  const [exploring, setExploring] = useState(false);
  // State picked in the Top States panel (highlighted on the map).
  const [selectedState, setSelectedState] = useState<string | null>(null);
  // Live Activity row tapped: fly to that person's dot (or to their city if they only joined).
  const showActivity = useCallback((e: ActivityEvent) => {
    const ok = e.dotId !== undefined && mapRef.current?.focusDot(e.dotId);
    if (!ok) mapRef.current?.flyTo(e.place.lon, e.place.lat, 8);
  }, []);
  const pickState = useCallback((st: string, opts?: { scrollToMap?: boolean }) => {
    setSelectedState(st);
    mapRef.current?.focusState(st);
    if (opts?.scrollToMap) {
      document.querySelector(".india-map")?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, []);
  // "Explore India": guided tour through the top states
  const [tourStep, setTourStep] = useState<number | null>(null);
  const tourStopsRef = useRef<StateRowT[]>([]);
  const stopTourRef = useRef<(() => void) | null>(null);

  const resetMap = useCallback(() => {
    stopTourRef.current?.();
    setSelectedState(null);
    mapRef.current?.reset();
  }, []);

  // Desktop-only right-rail panels; each can be hidden (remembered per browser).
  const feed = usePersistentToggle("1r_feed_hidden");
  const board = usePersistentToggle("1r_board_hidden");
  const feedOpen = feed.open;

  // iPhone Safari ignores "maximum-scale" for pinch — block its page-zoom gestures.
  // The map keeps pinch-zoom: MapLibre uses touch events, not these gesture events.
  useEffect(() => {
    const stop = (e: Event) => e.preventDefault();
    document.addEventListener("gesturestart", stop, { passive: false });
    document.addEventListener("gesturechange", stop, { passive: false });
    return () => {
      document.removeEventListener("gesturestart", stop);
      document.removeEventListener("gesturechange", stop);
    };
  }, []);

  // Signed-in user + the public note for their dot.
  const [user, setUser] = useState<GoogleUser | null>(null);
  // Already logged in on this browser? (session cookie) — skip the Google step.
  useEffect(() => {
    getMe()
      .then((me) => {
        if (!me) return;
        setUser(
          (prev) =>
            prev ?? {
              credential: "",
              verified: true,
              userId: me.userId,
              sub: "",
              name: me.firstName,
              firstName: me.firstName,
              email: me.email,
              ...(me.picture ? { picture: me.picture } : {}),
            },
        );
      })
      .catch(() => {});
  }, []);
  const [note, setNote] = useState("");

  // Sign out: clear the session cookie on the server, then reload so every trace of "me" resets.
  const doSignOut = useCallback(async () => {
    await signOut().catch(() => undefined);
    window.location.reload();
  }, []);

  // ---- LIVE feed: real verified dots, refreshed every 15 s -------------------------------
  const [stateCounts, setStateCounts] = useState<Record<string, number> | null>(null);
  const myNumberRef = useRef<number | null>(null);
  // undefined = trust the public feed; otherwise what I just changed it to
  const myPhotoRef = useRef<string | null | undefined>(undefined);
  const myNoteRef = useRef<string | null | undefined>(undefined);
  const myExactRef = useRef<{ lon: number; lat: number } | null>(null); // my exact spot (this browser only)
  const newestSeenRef = useRef(0);
  const feedLoadedRef = useRef(false);

  const applyFeed = useCallback((f: Feed) => {
    const now = performance.now();
    const first = !feedLoadedRef.current;
    const seen = newestSeenRef.current;
    const mine = myNumberRef.current;
    const exact = myExactRef.current;
    const live: MapDot[] = f.dots.map(([n, lon, lat, name, city, state, at, fnote, fphoto]) => {
      // my own changes (photo hidden, note edited) show at once, before the snapshot catches up
      const photo = n === mine && myPhotoRef.current !== undefined ? myPhotoRef.current : fphoto;
      const noteNow = n === mine && myNoteRef.current !== undefined ? myNoteRef.current : fnote;
      return {
      id: n,
      lon: n === mine && exact ? exact.lon : lon,
      lat: n === mine && exact ? exact.lat : lat,
      born: !first && n > seen ? now : -1, // brand-new dots get the "just lit" glow
      ...(n === mine ? { mine: true } : {}),
      name,
      city,
      state,
      pixelId: n,
      at: at * 1000,
      ...(noteNow ? { note: noteNow } : {}),
      ...(photo ? { photo } : {}),
      };
    });
    setDots((prev) => {
      // my own dot may be newer than the snapshot — keep it until the feed catches up
      const myPrev = prev.find((d) => d.mine);
      if (myPrev && !live.some((d) => d.pixelId === myPrev.pixelId)) live.push(myPrev);
      return live;
    });
    feedLoadedRef.current = true;
    newestSeenRef.current = Math.max(seen, f.dots[0]?.[0] ?? 0);
    // Dot numbers can have gaps now (an admin can delete a dot), so "Dot #8" no longer
    // means 8 dots exist. Count what the snapshot says, plus my own brand-new dot if the
    // snapshot hasn't caught up with it yet.
    setPixels(f.total + (mine && !f.dots.some((d) => d[0] === mine) ? 1 : 0));
    setStateCounts(f.states);
    setEvents(
      f.dots.slice(0, 20).map(([n, lon, lat, name, city, state, at]) => ({
        id: n,
        name,
        place: { city, state, lon, lat, weight: 1 },
        kind: "lit" as const,
        at: at * 1000,
        dotId: n,
      })),
    );
  }, []);

  useEffect(() => {
    if (DEMO_MODE) return;
    let stopped = false;
    const load = async () => {
      try {
        const res = await fetch(FEED_URL);
        if (!res.ok) return;
        const f = (await res.json()) as Feed;
        if (!stopped && f.v === 1) applyFeed(f);
      } catch {
        /* offline / server hiccup — try again next tick */
      }
    };
    void load();
    const iv = window.setInterval(() => !document.hidden && void load(), FEED_POLL_MS);
    const onVisible = () => !document.hidden && void load();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      clearInterval(iv);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [applyFeed]);

  // Notes from strangers (newest first) for the Stories sheet.
  const notes = useMemo(
    () => dots.filter((d) => d.note).sort((a, b) => b.at - a.at).slice(0, 40),
    [dots],
  );

  // Dots lit in the last hour (recomputed as new dots arrive).
  const lastHour = useMemo(() => {
    const cutoff = Date.now() - 60 * 60 * 1000;
    return dots.reduce((n, d) => (d.at >= cutoff ? n + 1 : n), 0);
  }, [dots]);

  // States ranked by how many dots they've lit (every state listed, even at 0).
  const stateRows = useMemo(() => {
    const counts = new Map<string, number>(ALL_STATES.map((s) => [s, 0]));
    if (stateCounts) {
      for (const [st, n] of Object.entries(stateCounts)) counts.set(st, n);
    } else {
      for (const d of dots) counts.set(d.state, (counts.get(d.state) ?? 0) + 1);
    }
    return [...counts]
      .map(([state, count]) => ({ state, count }))
      .sort((a, b) => b.count - a.count || a.state.localeCompare(b.state));
  }, [dots, stateCounts]);
  // "Explore India": every state and UT in turn (most dots first). The map flies to each
  // one with its border glowing; a card shows a fact, its dots and the latest headline.
  // Prev / Next jump around; either way it carries on by itself after TOUR_MS (5s).
  // Dragging or zooming the map yourself ends the tour (same as before).
  const TOUR_MS = 5_000;
  const [tourPaused, setTourPaused] = useState(false);
  const toggleTour = useCallback(() => {
    if (stopTourRef.current) {
      resetMap();
      return;
    }
    tourStopsRef.current = stateRows;
    // phones: map at the top of the screen so the card under it is in view too
    document
      .querySelector(".india-map")
      ?.scrollIntoView({ behavior: "smooth", block: window.innerWidth < 768 ? "start" : "center" });
    const unlisten = mapRef.current?.onUserMove(() => stopTourRef.current?.()) ?? (() => undefined);
    stopTourRef.current = () => {
      unlisten();
      stopTourRef.current = null;
      setTourStep(null);
      setTourPaused(false);
    };
    setTourStep(0);
  }, [stateRows, resetMap]);

  // fly to the current state (and warm up the next card's headline)
  useEffect(() => {
    if (tourStep === null) return;
    const stop = tourStopsRef.current[tourStep];
    if (!stop) return;
    setSelectedState(stop.state);
    mapRef.current?.focusState(stop.state);
    const next = tourStopsRef.current[tourStep + 1];
    if (next) void loadNews(next.state);
  }, [tourStep]);

  // move on by itself — restarts whenever the step changes (so Prev/Next reset the clock)
  useEffect(() => {
    if (tourStep === null || tourPaused) return;
    const t = window.setTimeout(() => {
      if (tourStep + 1 < tourStopsRef.current.length) setTourStep(tourStep + 1);
      else resetMap(); // the end: back to all of India
    }, TOUR_MS);
    return () => window.clearTimeout(t);
  }, [tourStep, tourPaused, resetMap]);

  const tourStop = tourStep !== null ? tourStopsRef.current[tourStep] : undefined;
  const tourCard =
    tourStep !== null && tourStop ? (
      <TourCard
        key={tourStep}
        state={tourStop.state}
        count={tourStop.count}
        index={tourStep}
        total={tourStopsRef.current.length}
        durationMs={TOUR_MS}
        paused={tourPaused}
        onPrev={() => setTourStep((i) => (i === null ? i : Math.max(0, i - 1)))}
        onNext={() => (tourStep + 1 < tourStopsRef.current.length ? setTourStep(tourStep + 1) : resetMap())}
        onStop={resetMap}
      />
    ) : null;

  // Once we know the visitor's state, show where it ranks.
  const myRank = place ? stateRows.findIndex((r) => r.state === place.state) + 1 : 0;

  // seed the map + a first batch of activity
  useEffect(() => {
    if (!DEMO_MODE) return;
    setDots(seedDots(520));
    setEvents(Array.from({ length: 8 }, () => makeEvent().event));
  }, []);

  // DEMO: simulated live stream (only when DEMO_MODE is on).
  useEffect(() => {
    if (!DEMO_MODE) return;
    const tick = () => {
      const { event, dot } = makeEvent();
      setEvents((e) => [event, ...e].slice(0, 20));
      if (dot) {
        setDots((d) => [...d, dot].slice(-6000));
        setPixels((p) => p + 1);
      }
      timer = window.setTimeout(tick, 1400 + Math.random() * 2200);
    };
    let timer = window.setTimeout(tick, 1200);
    const onlineTimer = window.setInterval(
      () => setOnline((o) => Math.max(200, o + Math.round((Math.random() - 0.45) * 6))),
      3000,
    );
    return () => {
      clearTimeout(timer);
      clearInterval(onlineTimer);
    };
  }, []);

  const startFlow = useCallback(() => {
    setStep("intro");
    setFlowOpen(true);
  }, []);

  // ---- First visit: a friendly hello + the 30-sec "How it works" story -------------------
  const [howOpen, setHowOpen] = useState(false);
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  const markWelcomed = useCallback(() => {
    try {
      localStorage.setItem("1r_welcomed", "1");
    } catch {
      /* storage unavailable */
    }
  }, []);
  useEffect(() => {
    let seen = false;
    try {
      seen = localStorage.getItem("1r_welcomed") === "1";
    } catch {
      /* storage unavailable — just show it */
    }
    // someone opening a shared dot link sees that dot first, not the hello
    if (seen || new URLSearchParams(window.location.search).has("p")) return;
    const t = window.setTimeout(() => setWelcomeOpen(true), 1200);
    return () => window.clearTimeout(t);
  }, []);
  const closeWelcome = useCallback(() => {
    setWelcomeOpen(false);
    markWelcomed();
  }, [markWelcomed]);

  // ---- Where is the visitor? ------------------------------------------------------------
  // Location is optional: we try the browser's location, and if it's denied, slow or far
  // outside India, the visitor simply picks their city. We never guess a random city.
  const [, setDistrictsReady] = useState(false);
  useEffect(() => {
    loadIndiaBoundary()
      .then((b) => {
        addDistricts(b.districts);
        setDistrictsReady(true); // re-render so open searches include districts
      })
      .catch(() => undefined);
  }, []);
  const [located, setLocated] = useState(false);
  const [pickReason, setPickReason] = useState<null | "denied" | "unavailable" | "outside" | "rough">(null);
  const [cityQuery, setCityQuery] = useState("");
  const locateToken = useRef(0);
  // Real GPS fix (kept only in this browser tab). The PUBLIC dot goes ~50–100 m from here;
  // only this browser remembers the exact spot, so only you see your dot exactly where you are.
  const gpsRef = useRef<{ lon: number; lat: number } | null>(null);
  const dotSpot = useCallback((p: Place) => {
    const g = gpsRef.current;
    return g ? offsetMeters(g.lon, g.lat, 50, 100) : offsetMeters(p.lon, p.lat, 300, 2500);
  }, []);

  const choosePlace = useCallback((p: Place, viaLocation = false) => {
    if (!viaLocation) gpsRef.current = null; // picked a city by hand → place the dot around that city
    setLocated(viaLocation);
    setPlace(p);
    setStep("note");
    const g = viaLocation ? gpsRef.current : null;
    mapRef.current?.flyTo(g?.lon ?? p.lon, g?.lat ?? p.lat, g ? 11 : 6);
  }, []);

  const openPicker = useCallback((reason: null | "denied" | "unavailable" | "outside" | "rough" = null) => {
    locateToken.current++; // ignore a location answer that arrives later
    setPickReason(reason);
    setCityQuery("");
    setStep("pick");
  }, []);

  const locate = useCallback(async () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return openPicker("unavailable");
    const token = ++locateToken.current;
    setStep("locating");
    const ask = (timeout: number) =>
      new Promise<GeolocationPosition>((resolve, reject) =>
        // only reuse a fix from the last minute — older cached positions are often wrong
        navigator.geolocation.getCurrentPosition(resolve, reject, { timeout, maximumAge: 60000 }),
      );
    let pos: GeolocationPosition;
    try {
      // Laptops (Wi-Fi based location) can take 10+ seconds for the first fix — be patient.
      pos = await ask(15000);
    } catch (e) {
      if (token !== locateToken.current) return;
      if ((e as GeolocationPositionError).code === 1) return openPicker("denied");
      try {
        pos = await ask(20000); // one more try before giving up
      } catch (e2) {
        if (token !== locateToken.current) return;
        return openPicker((e2 as GeolocationPositionError).code === 1 ? "denied" : "unavailable");
      }
    }
    if (token !== locateToken.current) return;
    // Don't trust a fix we can't rely on: accuracy 0 means a faked/overridden location
    // (browser tools, extensions), and > 25 km is just a rough IP guess. Let them pick instead.
    const acc = pos.coords.accuracy;
    if (!(acc > 0) || acc > 25000) return openPicker("rough");
    const { place: p, km } = nearestCity(pos.coords.longitude, pos.coords.latitude);
    if (km > 150) return openPicker("outside");
    gpsRef.current = { lon: pos.coords.longitude, lat: pos.coords.latitude };
    choosePlace(p, true);
  }, [choosePlace, openPicker]);

  // Show a verified dot as "mine" on the map + as the Dot Card.
  const showMyDot = useCallback((d: PublicDot, live: boolean) => {
    myNumberRef.current = d.number;
    const exact = readExactSpot(d.number); // only on the browser you lit it from
    myExactRef.current = exact;
    const mine: MapDot = {
      id: DEMO_MODE ? nextId() : d.number,
      lon: exact?.lon ?? d.lon,
      lat: exact?.lat ?? d.lat,
      born: live ? performance.now() : -1,
      mine: true,
      name: d.name,
      note: d.note ?? undefined,
      city: d.city,
      state: d.state,
      pixelId: d.number,
      at: d.at,
    };
    setDots((all) => {
      const fromFeed = all.find((x) => x.pixelId === d.number);
      const photo = myPhotoRef.current !== undefined ? myPhotoRef.current : fromFeed?.photo;
      return [...all.filter((x) => !x.mine && x.pixelId !== d.number), photo ? { ...mine, photo } : mine];
    });
    setPixel({
      number: d.number,
      city: d.city,
      state: d.state,
      name: d.name,
      note: d.note ?? undefined,
      lon: exact?.lon ?? d.lon, // "View My Pixel" flies here; the shared card only shows a small India map
      lat: exact?.lat ?? d.lat,
    });
  }, []);

  // Signed in from the top-right button → if they already have a dot, fly to it and say hi.
  const welcomeRef = useRef(false);
  const [welcome, setWelcome] = useState<string | null>(null);
  useEffect(() => {
    if (!welcome) return;
    const t = window.setTimeout(() => setWelcome(null), 4000);
    return () => window.clearTimeout(t);
  }, [welcome]);
  const signedInFromHeader = useCallback((u: GoogleUser) => {
    welcomeRef.current = true;
    setUser(u);
  }, []);

  // Logged in on this browser and already has a dot? Show it.
  useEffect(() => {
    if (!user?.verified) return;
    getMyDot()
      .then((d) => {
        if (!d) return;
        showMyDot(d, false);
        if (welcomeRef.current) {
          welcomeRef.current = false;
          setWelcome(`Welcome back! You're Dot #${formatIN(d.number)} 🎉`);
          window.setTimeout(() => mapRef.current?.focusMine(), 300);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        welcomeRef.current = false;
      });
  }, [user?.verified, showMyDot]);

  /**
   * "Message" on someone's dot. The server decides whether this is allowed; we only
   * turn its answer into the right popup. Three states matter to a visitor:
   * signed out, signed in but no dot yet, and ready.
   */
  const messageDot = useCallback(
    async (d: { pixelId: number; name: string }) => {
      setMsgGate({ state: "busy", name: d.name });
      const r = await startConversation({ data: { dotId: d.pixelId } }).catch(() => null);
      if (r?.ok) {
        setMsgGate(null);
        // No conversation row exists until the first message is sent, so a brand-new
        // chat is addressed by the dot instead.
        void navigate({
          to: "/messages",
          search: r.conversationId ? { c: r.conversationId } : { to: r.dotId },
        });
        return;
      }
      const reason = r?.reason ?? "server";
      if (reason === "login") return setMsgGate({ state: "login", name: d.name });
      if (reason === "no_dot") return setMsgGate({ state: "no_dot", name: d.name });
      setMsgGate({ state: "error", name: d.name, text: MESSAGE_GATE_ERRORS[reason] ?? MESSAGE_GATE_ERRORS.server });
    },
    [navigate],
  );

  // Unread badge. Only while signed in, and only when the tab is visible.
  useEffect(() => {
    if (!user?.verified) {
      setUnread(0);
      return;
    }
    let stop = false;
    const tick = async () => {
      const n = await unreadTotal().catch(() => 0);
      if (!stop) setUnread(n);
    };
    void tick();
    const iv = window.setInterval(() => !document.hidden && void tick(), 20000);
    return () => {
      stop = true;
      window.clearInterval(iv);
    };
  }, [user?.verified]);

  const viewMyDot = useCallback(() => {
    stopTourRef.current?.();
    mapRef.current?.focusMine();
    document.querySelector(".india-map")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, []);

  const [payError, setPayError] = useState<string | null>(null);
  /** Their account already has a dot — offer to show it instead of a dead end. */
  const [alreadyLit, setAlreadyLit] = useState(false);

  const payDemo = useCallback(() => {
    if (!place) return;
    setStep("paying");
    // DEMO (no verified login): stands in for order → gateway → verified payment.
    window.setTimeout(() => {
      const j = dotSpot(place);
      showMyDot(
        {
          number: claimPixel(),
          name: user?.firstName ?? "You",
          city: place.city,
          state: place.state,
          lon: j.lon,
          lat: j.lat,
          note: note.trim().slice(0, NOTE_MAX) || null,
          at: Date.now(),
        },
        true,
      );
      setPixels((p) => p + 1);
      setStep("success");
    }, 1600);
  }, [place, user, note, showMyDot, dotSpot]);

  /** Light the dot. Free: one short server call, no gateway in between. */
  const lightDot = useCallback(async () => {
    if (!place) return;
    if (!user?.verified) return payDemo();
    setPayError(null);
    setStep("paying");
    const back = (msg: string) => {
      setPayError(msg);
      setStep("found");
    };
    setAlreadyLit(false);
    try {
      // Privacy: the PUBLIC dot sits ~50–100 m from you (or around the picked city) — never the exact spot.
      const j = dotSpot(place);
      const exactSpot = gpsRef.current; // stays in this browser only
      let ref: number | undefined;
      try {
        ref = Number(sessionStorage.getItem("1r_ref")) || undefined;
      } catch {
        /* storage unavailable */
      }
      const done = await claimFreeDot({
        data: {
          city: place.city,
          state: place.state,
          lon: j.lon,
          lat: j.lat,
          note: note.trim().slice(0, NOTE_MAX),
          ...(ref ? { ref } : {}),
        },
      }).catch(() => null);

      if (!done || !done.ok) {
        if (done && !done.ok && done.reason === "already") setAlreadyLit(true);
        return back(CLAIM_ERRORS[done?.reason ?? "server"]);
      }

      if (exactSpot) saveExactSpot(done.dot.number, exactSpot);
      showMyDot(done.dot, true);
      setPixels((p) => p + 1);
      try {
        sessionStorage.removeItem("1r_ref");
      } catch {
        /* ignore */
      }
      setStep("success");
    } catch {
      back("Couldn't light your dot just now. Check your connection and try again.");
    }
  }, [place, user, note, payDemo, showMyDot, dotSpot]);

  // ---- Pixel Card + personal link ------------------------------------------------------
  // The link opens the site, flies to this pixel and shows "X invited you". `p` doubles as the
  // referral code (kept in sessionStorage so a later verified payment can be credited to them).
  const shareLink = pixel ? `${window.location.origin}/?p=${pixel.number}` : "";
  const shareText = pixel
    ? `I just lit up my dot on India's map ✨ I'm Dot #${formatIN(pixel.number)} from ${pixel.city}. Light up yours:`
    : "";
  const [card, setCard] = useState<{ blob: Blob; url: string } | null>(null);
  const [cardBusy, setCardBusy] = useState(false);

  useEffect(() => {
    // Draw the card as soon as the pixel exists — it's shown on the success screen and reused for sharing.
    if (!pixel || pixel.lon === undefined || pixel.lat === undefined) return;
    let cancelled = false;
    let url = "";
    setCardBusy(true);
    renderPixelCard({
      number: pixel.number,
      name: pixel.name ?? "Me",
      city: pixel.city,
      state: pixel.state,
      note: pixel.note,
      lon: pixel.lon,
      lat: pixel.lat,
      totalLit: Math.max(pixels, pixel.number), // total can never be below your own number
    })
      .then((blob) => {
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setCard({ blob, url });
      })
      .catch(() => undefined)
      .finally(() => !cancelled && setCardBusy(false));
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
    // re-render only when the pixel or sheet changes, not on every live counter tick
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pixel]);

  const fileName = pixel ? `ekdiya-dot-${pixel.number}.png` : "ekdiya-dot.png";

  const downloadCard = useCallback(() => {
    if (!card) return;
    const a = document.createElement("a");
    a.href = card.url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }, [card, fileName]);

  const shareCard = useCallback(async () => {
    if (!card) return;
    const file = new File([card.blob], fileName, { type: "image/png" });
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text: `${shareText} ${shareLink}` });
        return;
      }
      if (navigator.share) {
        await navigator.share({ text: shareText, url: shareLink });
        return;
      }
    } catch (e) {
      if ((e as Error)?.name === "AbortError") return; // user closed the share sheet
    }
    downloadCard();
  }, [card, fileName, shareText, shareLink, downloadCard]);

  const share = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(shareLink || window.location.origin);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }, [shareLink]);

  // ---- Arriving from someone's link: /?p=<pixel number> -----------------------------------
  const [invite, setInvite] = useState<{ pixel: number; name?: string; city?: string } | null>(null);
  const inviteHandled = useRef(false);
  useEffect(() => {
    const p = Number(new URLSearchParams(window.location.search).get("p"));
    if (!Number.isFinite(p) || p <= 0) return;
    setInvite({ pixel: p });
    try {
      sessionStorage.setItem("1r_ref", String(p));
    } catch {
      /* storage unavailable */
    }
  }, []);
  useEffect(() => {
    if (!invite || inviteHandled.current || !dots.length) return;
    const d = dots.find((x) => x.pixelId === invite.pixel);
    if (!d) return; // not found yet (demo data / not verified) — banner stays generic
    inviteHandled.current = true;
    setInvite({ pixel: invite.pixel, name: d.name, city: d.city });
    let tries = 0;
    const attempt = () => {
      if (mapRef.current?.focusDot(d.id) || ++tries > 20) return;
      window.setTimeout(attempt, 400);
    };
    window.setTimeout(attempt, 600);
  }, [invite, dots]);

  return (
    <main className="surface-night relative min-h-dvh overflow-hidden">
      <div className="pointer-events-none relative z-10 mx-auto flex min-h-dvh max-w-6xl flex-col px-4 pt-5">
        {/* top bar */}
        <header className="pointer-events-none flex items-start justify-between">
          <div className="pointer-events-auto flex items-center gap-2">
            <span className="gradient-hot grid size-9 place-items-center rounded-2xl">
              <span className="size-2.5 rounded-full bg-primary-foreground shadow-[0_0_10px_2px_rgba(255,255,255,0.65)]" />
            </span>
            <span className="font-display text-sm font-semibold tracking-tight">Ek Diya</span>
            {DEMO_MODE && (
              <span className="rounded-full border border-border px-2 py-0.5 text-[0.6rem] font-bold tracking-widest text-muted-foreground">
                DEMO DATA
              </span>
            )}
          </div>
          <div className="pointer-events-auto flex items-center gap-2">
          <div className="glass-card flex items-center gap-2 rounded-full px-3 py-1.5 text-xs">
            <span className="relative flex size-2">
              <span className="animate-soft-pulse absolute inline-flex size-full rounded-full bg-accent-lime" />
              <span className="relative inline-flex size-2 rounded-full bg-accent-lime" />
            </span>
            {DEMO_MODE ? (
              <>
                <OdometerNumber value={online} className="font-semibold" />
                <span className="text-muted-foreground">online</span>
              </>
            ) : (
              <span className="font-semibold tracking-widest">LIVE</span>
            )}
          </div>
          <UserMenu
            user={user}
            dotNumber={pixel?.number ?? null}
            unread={unread}
            onSignedIn={signedInFromHeader}
            onViewDot={viewMyDot}
            onSignOut={() => void doSignOut()}
            onProfileChanged={(st: MySettings) => {
              setUser((u) => {
                if (!u) return u;
                const next = { ...u };
                if (st.photo) next.picture = st.photo;
                else delete next.picture;
                return next;
              });
              // what my dot card should show now
              myPhotoRef.current = st.hidePhoto ? null : st.photo;
              if (st.hideNote) myNoteRef.current = null;
              else if (myNoteRef.current === null) myNoteRef.current = undefined; // back to the feed's note
              setDots((all) =>
                all.map((d) => {
                  if (!d.mine) return d;
                  const next = { ...d };
                  if (myPhotoRef.current) next.photo = myPhotoRef.current;
                  else delete next.photo;
                  if (st.hideNote) delete next.note;
                  else if (!next.note && pixel?.note) next.note = pixel.note;
                  return next;
                }),
              );
            }}
          />
          </div>
        </header>
        {welcome && (
          <div className="pointer-events-none fixed inset-x-0 top-16 z-50 flex justify-center px-4">
            <p className="glass-card animate-rise-in rounded-full px-4 py-2 text-sm font-semibold">{welcome}</p>
          </div>
        )}

        {/* hero */}
        <section className="pointer-events-none mt-8 max-w-xl sm:mt-14 md:mt-32">
          {/* Only the WORDS step aside while someone explores the map — the buttons below
              keep full opacity, so "LIGHT UP MY DOT" is never dimmed when they're ready
              to tap it. */}
          <div className={`transition-opacity duration-300 ${exploring ? "md:opacity-25" : ""}`}>
          <h1 className="font-display text-[2.6rem] leading-[0.92] font-bold sm:text-6xl md:text-[3.1rem]">
            ONE TAP.
            <br />
            ONE DOT.
            <br />
            <span className="text-gradient-hot">ONE INDIA.</span>
          </h1>
          <p className="mt-3 text-sm text-muted-foreground sm:text-base">
            Light up your own glowing dot on India's live map — <span className="text-foreground">free</span>.
          </p>
          {/* The deal in one glance — or, once you've lit your dot, who you are on the map */}
          {pixel ? (
            <p className="mt-2 text-[0.8rem] sm:text-sm">
              You're <span className="font-semibold text-primary">Dot #{formatIN(pixel.number)}</span> from{" "}
              <span className="font-semibold">{pixel.city}</span> 🎉
            </p>
          ) : (
            <p className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[0.8rem] sm:text-sm">
              <span className="font-semibold text-primary">Sign in</span>
              <span aria-hidden className="text-muted-foreground">→</span>
              <span>your dot appears instantly</span>
              <span aria-hidden className="text-muted-foreground">→</span>
              <span>share your Dot Card ✨</span>
            </p>
          )}
          </div>

          <div className="pointer-events-none mt-5 flex flex-wrap items-center gap-2 [&>*]:pointer-events-auto">
            {pixel ? (
              <>
                <button
                  onClick={() => {
                    stopTourRef.current?.();
                    mapRef.current?.focusMine();
                    document.querySelector(".india-map")?.scrollIntoView({ behavior: "smooth", block: "center" });
                  }}
                  className="gradient-hot glow-ring font-display rounded-full px-[1.1rem] py-3.5 text-sm font-bold tracking-wide whitespace-nowrap text-primary-foreground transition-transform active:scale-95 sm:px-6"
                >
                  📍 VIEW MY DOT
                </button>
                <button
                  onClick={() => setSheet("share")}
                  className="glass-card font-display rounded-full px-[1.1rem] py-3.5 text-sm font-semibold tracking-wide whitespace-nowrap transition-colors hover:bg-secondary sm:px-5"
                >
                  SHARE ✨
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={startFlow}
                  className="gradient-hot glow-ring font-display rounded-full px-[1.1rem] py-3.5 text-sm font-bold tracking-wide whitespace-nowrap text-primary-foreground transition-transform active:scale-95 sm:px-6"
                >
                  LIGHT UP MY DOT
                </button>
                <button
                  onClick={toggleTour}
                  className="glass-card font-display rounded-full px-[1.1rem] py-3.5 text-sm font-semibold tracking-wide whitespace-nowrap transition-colors hover:bg-secondary sm:px-5"
                >
                  {tourStep !== null ? "■ STOP TOUR" : "EXPLORE INDIA"}
                </button>
              </>
            )}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-muted-foreground">
            <button
              onClick={() => setHowOpen(true)}
              className="pointer-events-auto transition-colors hover:text-foreground"
            >
              <span className="text-primary">▶</span> How it works · 30 sec
            </button>
            {pixel && (
              <button onClick={toggleTour} className="pointer-events-auto transition-colors hover:text-foreground">
                {tourStep !== null ? "■ Stop tour" : "or explore India →"}
              </button>
            )}
          </div>
        </section>

        {/* MAP — the star. One map instance: its own box on mobile, a fixed
            viewport-sized backdrop on desktop (so page content never resizes it). */}
        <div className="pointer-events-auto relative -mx-4 mt-5 h-[52svh] min-h-[320px] max-h-[520px] overflow-hidden md:fixed md:inset-0 md:-z-10 md:m-0 md:h-auto md:max-h-none md:min-h-0">
          <IndiaMap
            ref={mapRef}
            dots={dots}
            className="size-full"
            onInteract={setExploring}
            onStateCleared={() => setSelectedState(null)}
            onReport={(d) => {
              setReportTarget(d);
              setReportReason(null);
              setReportDetails("");
              setReportState("idle");
            }}
            onMessage={(d) => void messageDot(d)}
            onEditNote={() => {
              setNoteDraft(myNoteRef.current !== undefined ? (myNoteRef.current ?? "") : (pixel?.note ?? ""));
              setNoteEdit("open");
            }}
          />
        </div>

        {/* Phones: the Explore India card sits under the map instead of covering it. */}
        {tourCard && <div className="relative z-10 flex justify-center px-3 pt-3 md:hidden">{tourCard}</div>}

        {/* Desktop: soft dark fade behind the hero text so map labels never clash with it. */}
        <div
          aria-hidden
          className="pointer-events-none fixed inset-y-0 left-0 -z-[5] hidden w-[52%] bg-gradient-to-r from-[#0b1022]/90 via-[#0b1022]/55 to-transparent md:block"
        />

        {/* Phones/tablets: pushes the counter down so it sits under the map.
            Desktop: no push — the counter follows the hero, so the left column reads
            as one block (headline → buttons → counter) instead of leaving a gap. */}
        <div className="flex-1 md:hidden" />

        {/* live stats + activity */}
        <section
          className={`pointer-events-none mt-8 mb-24 flex flex-col-reverse gap-3 transition-opacity duration-300 sm:mb-8 sm:grid sm:grid-cols-[1fr_1.1fr] sm:items-end md:mt-7 md:mb-4 md:block ${
            exploring ? "md:opacity-25" : ""
          }`}
        >
          <div className="pointer-events-auto glass-card rounded-3xl px-4 py-4 md:max-w-sm">
            <p className="text-[0.62rem] font-bold tracking-[0.25em] text-muted-foreground">
              INDIA IS LIGHTING UP
            </p>
            <p className="font-display mt-1.5 text-2xl font-bold sm:text-3xl">
              <OdometerNumber value={pixels} /> <span className="text-primary">{pixels === 1 ? "dot lit" : "dots lit"}</span>
            </p>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm text-muted-foreground">
              <span>
                <span className="font-semibold text-accent-lime">▲ +{formatIN(lastHour)}</span> in the
                last hour
              </span>
              <span aria-hidden>·</span>
              {place && myRank > 0 ? (
                <span>
                  {place.state} is{" "}
                  <span className="font-semibold text-foreground">#{myRank}</span>
                </span>
              ) : (
                <span>1 person = 1 dot</span>
              )}
            </p>

            {/* Phones: mini podium of the top 3 states (desktop has the full panel on the right). */}
            <div className={`mt-3 border-t border-border pt-3 md:hidden ${dots.length ? "" : "invisible"}`}>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[0.62rem] font-bold tracking-[0.25em] text-muted-foreground">
                  WHO'S LIGHTING UP?
                </span>
                <button
                  onClick={() => setSheet("states")}
                  className="text-[0.7rem] font-semibold text-primary"
                >
                  All {stateRows.length} states ›
                </button>
              </div>
              <ol className="grid grid-cols-3 gap-2">
                {stateRows.filter((r) => r.count > 0).slice(0, 3).map((r, i) => (
                  <li key={r.state}>
                    <button
                      onClick={() => pickState(r.state, { scrollToMap: true })}
                      className={`flex w-full flex-col items-center rounded-2xl px-1.5 py-2 text-center transition-colors ${
                        selectedState === r.state ? "bg-primary/15 ring-1 ring-primary/70" : "bg-secondary/50"
                      }`}
                    >
                      <span className="text-xl leading-none">{["🥇", "🥈", "🥉"][i]}</span>
                      <span className="mt-1 w-full truncate text-[0.7rem] font-semibold">{r.state}</span>
                      <span className="text-sm font-bold text-primary tabular-nums">{formatIN(r.count)}</span>
                    </button>
                  </li>
                ))}
              </ol>
            </div>
          </div>

          {/* Mobile/tablet: horizontal ticker in the page flow (unchanged). */}
          <div className="pointer-events-auto min-w-0 md:hidden">
            <ActivityTicker events={events} onSelect={showActivity} />
          </div>
        </section>

        {/* Desktop/laptop right rail: top states + live activity, each can be hidden.
            During Explore India the tour card takes this spot — the map camera already keeps
            the right 330px clear for this rail, so the card never covers the state. */}
        <div
          className={`pointer-events-none fixed top-20 right-4 bottom-32 z-20 hidden flex-col justify-center md:flex lg:right-6 ${
            tourCard ? "w-[300px]" : "w-[280px]"
          }`}
        >
          <div className="pointer-events-auto max-h-full space-y-3 overflow-y-auto overscroll-contain [scrollbar-width:none]">
            {tourCard ? (
              // hovering the card holds the auto-advance while you read
              <div onMouseEnter={() => setTourPaused(true)} onMouseLeave={() => setTourPaused(false)}>
                {tourCard}
              </div>
            ) : (
              <>
            {board.open && dots.length > 0 && (
              <StateLeaderboard
                rows={stateRows}
                onHide={() => board.set(false)}
                selected={selectedState}
                onSelect={(st) => pickState(st)}
                onHover={(st) => mapRef.current?.previewState(st)}
              />
            )}

            {feedOpen && (
              <aside>
                <div className="mb-2 flex items-center justify-between px-1">
                  <span className="flex items-center gap-2 text-[0.62rem] font-bold tracking-[0.25em] text-muted-foreground">
                    <span className="relative flex size-1.5">
                      <span className="animate-soft-pulse absolute inline-flex size-full rounded-full bg-accent-lime" />
                      <span className="relative inline-flex size-1.5 rounded-full bg-accent-lime" />
                    </span>
                    LIVE ACTIVITY
                  </span>
                  <button
                    onClick={() => feed.set(false)}
                    aria-label="Hide live activity"
                    className="glass-card rounded-full px-2.5 py-1 text-[0.65rem] font-semibold text-muted-foreground transition-colors hover:text-foreground"
                  >
                    Hide ✕
                  </button>
                </div>
                <ActivityTicker events={events} max={board.open ? 5 : 6} onSelect={showActivity} />
              </aside>
            )}

            {(!board.open || !feedOpen) && (
              <div className="flex flex-wrap justify-end gap-2">
                {!board.open && (
                  <button
                    onClick={() => board.set(true)}
                    aria-label="Show who's lighting up"
                    className="glass-card rounded-full px-3 py-2 text-xs font-semibold"
                  >
                    🏆 Who's lighting up?
                  </button>
                )}
                {!feedOpen && (
                  <button
                    onClick={() => feed.set(true)}
                    aria-label="Show live activity"
                    className="glass-card flex items-center gap-2 rounded-full px-3 py-2 text-xs font-semibold"
                  >
                    <span className="size-1.5 rounded-full bg-accent-lime" />
                    Live activity
                  </button>
                )}
              </div>
            )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Nothing is sold here, so there is no Product/Offer markup — describing the
          site as a priced product would simply be false. */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "WebSite",
            name: SITE.name,
            url: SITE_URL,
            description:
              "A live map of India that anyone can put themselves on. Sign in, pick your city, leave a short note, and your own glowing dot appears — free.",
            image: `${SITE_URL}/og-image.png`,
          }),
        }}
      />

      {/* Footer — plain, always-visible links to what this is and every policy page,
          in the page itself rather than only inside the About/FAQ sheets. */}
      <footer className="surface-night relative z-10 mt-10 border-t border-border px-4 pt-8 pb-28">
        <div className="mx-auto max-w-2xl text-center">
          <p className="font-display text-sm font-semibold">{SITE.name}</p>
          <p className="mx-auto mt-2 max-w-md text-xs text-muted-foreground">
            A live map of India that anyone can put themselves on. Sign in, pick your city, leave a note, and your
            own glowing dot appears — <span className="text-foreground">free, one dot per account</span>.
          </p>
          <p className="mx-auto mt-2 max-w-md text-xs text-muted-foreground">
            Nothing is for sale here and we never ask you for money.
          </p>
          <LegalLinks className="mt-5 text-xs" />
          <p className="mt-5 text-[0.7rem] text-muted-foreground">
            {SITE.legalName} · {SITE.address}
            <br />
            <a className="text-primary" href={`mailto:${SITE.email}`}>
              {SITE.email}
            </a>
          </p>
          <p className="mt-4 text-[0.7rem] text-muted-foreground">
            © {new Date().getFullYear()} {SITE.legalName}. All rights reserved.
          </p>
        </div>
      </footer>

      {/* bottom nav */}
      {/* The full-width strip is click-through; only the pill itself takes clicks, so the
          map controls in the bottom corners stay usable. */}
      <nav className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center px-4 pb-4">
        <div className="pointer-events-auto glass-card flex items-center gap-1 rounded-full p-1.5 text-xs font-semibold">
          <button
            onClick={resetMap}
            className="rounded-full bg-secondary px-4 py-2"
          >
            Map
          </button>
          <button onClick={() => setSheet("stories")} className="rounded-full px-4 py-2">
            Stories
          </button>
          <button onClick={() => setSheet("about")} className="rounded-full px-4 py-2">
            About
          </button>
          <button onClick={() => setSheet("faq")} className="rounded-full px-4 py-2">
            FAQ
          </button>
        </div>
      </nav>

      {/* "Message" gate — shown when someone taps Message on a dot but isn't ready yet */}
      {noteEdit && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center" role="dialog" aria-label="Edit your note">
          <button aria-label="Close" onClick={() => setNoteEdit(null)} className="absolute inset-0 bg-background/70 backdrop-blur-sm" />
          <div className="animate-sheet-up glass-card relative w-full max-w-sm rounded-t-4xl px-6 pt-5 pb-7 sm:rounded-4xl">
            <h2 className="font-display text-xl font-bold">Your note</h2>
            <p className="mt-1 text-sm text-muted-foreground">Shown when someone taps your dot. Keep it kind.</p>
            <textarea
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value.slice(0, NOTE_MAX))}
              rows={3}
              autoFocus
              placeholder="Say something to India…"
              className="glass-card mt-4 w-full resize-none rounded-2xl px-4 py-3 text-sm outline-none focus:ring-1 focus:ring-primary"
            />
            <p className="mt-1 text-right text-[0.7rem] text-muted-foreground">
              {noteDraft.length}/{NOTE_MAX}
            </p>
            {noteEdit === "error" && (
              <p className="mt-2 rounded-2xl bg-destructive/10 px-3 py-2 text-xs text-destructive">Couldn&apos;t save — please try again.</p>
            )}
            <div className="mt-3 flex gap-2">
              <button onClick={() => setNoteEdit(null)} className="glass-card flex-1 rounded-full py-3 text-sm font-semibold">
                Cancel
              </button>
              <button
                disabled={noteEdit === "saving"}
                onClick={async () => {
                  setNoteEdit("saving");
                  const r = await editMyNote({ data: { note: noteDraft } }).catch(() => null);
                  if (!r?.ok) return setNoteEdit("error");
                  myNoteRef.current = r.note;
                  const withNote = <T extends { note?: string }>(x: T): T => {
                    const y = { ...x };
                    if (r.note) y.note = r.note;
                    else delete y.note;
                    return y;
                  };
                  setDots((all) => all.map((d) => (d.mine ? withNote(d) : d)));
                  setPixel((p) => (p ? withNote(p) : p));
                  setNoteEdit(null);
                }}
                className="gradient-hot font-display flex-1 rounded-full py-3 text-sm font-bold text-primary-foreground disabled:opacity-60"
              >
                {noteEdit === "saving" ? "SAVING…" : "SAVE"}
              </button>
            </div>
          </div>
        </div>
      )}

      {msgGate && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center" role="dialog" aria-label="Message">
          <button aria-label="Close" onClick={() => setMsgGate(null)} className="absolute inset-0 bg-background/70 backdrop-blur-sm" />
          <div className="animate-sheet-up glass-card relative w-full max-w-sm rounded-t-4xl px-6 pt-5 pb-7 text-center sm:rounded-4xl">
            {msgGate.state === "busy" ? (
              <>
                <div className="animate-soft-pulse mx-auto size-8 rounded-full bg-primary" />
                <p className="font-display mt-4 text-lg">Opening chat…</p>
              </>
            ) : msgGate.state === "login" ? (
              <>
                <p className="text-4xl">👋</p>
                <h2 className="font-display mt-2 text-xl font-bold">Sign in first</h2>
                <p className="mt-2 text-sm text-muted-foreground">
                  You need an account before you can message {msgGate.name}. It takes one tap — we never see your
                  password and never post anything.
                </p>
                <button
                  onClick={() => {
                    setMsgGate(null);
                    startFlow();
                  }}
                  className="gradient-hot font-display mt-5 w-full rounded-full py-3.5 text-sm font-bold text-primary-foreground"
                >
                  SIGN IN &amp; LIGHT MY DOT
                </button>
              </>
            ) : msgGate.state === "no_dot" ? (
              <>
                <p className="text-4xl">🪔</p>
                <h2 className="font-display mt-2 text-xl font-bold">Whoa there, mystery person in the dark! 🔦</h2>
                <p className="mt-2 text-sm text-muted-foreground">
                  You&apos;re standing in the dark trying to talk to someone holding a lamp. Slightly awkward.
                </p>
                <p className="mt-2 text-sm text-muted-foreground">
                  Light up your own dot — free, takes 30 seconds — and then chat away with {msgGate.name}.
                </p>
                <button
                  onClick={() => {
                    setMsgGate(null);
                    startFlow();
                  }}
                  className="gradient-hot font-display mt-5 w-full rounded-full py-3.5 text-sm font-bold text-primary-foreground"
                >
                  LIGHT UP MY DOT
                </button>
                <button
                  onClick={() => setMsgGate(null)}
                  className="mt-2 text-xs font-semibold text-muted-foreground hover:text-foreground"
                >
                  Maybe later
                </button>
              </>
            ) : (
              <>
                <p className="text-4xl">😕</p>
                <h2 className="font-display mt-2 text-xl font-bold">Couldn&apos;t open that chat</h2>
                <p className="mt-2 text-sm text-muted-foreground">{msgGate.text}</p>
                <button
                  onClick={() => setMsgGate(null)}
                  className="glass-card font-display mt-5 w-full rounded-full py-3 text-sm font-semibold"
                >
                  OK
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* light-up flow */}
      <WelcomePopup
        open={welcomeOpen && !flowOpen && !howOpen && !pixel}
        onClose={closeWelcome}
        onLightUp={() => {
          closeWelcome();
          startFlow();
        }}
        onHowItWorks={() => {
          closeWelcome();
          setHowOpen(true);
        }}
      />
      <HowItWorks
        open={howOpen}
        onClose={() => {
          setHowOpen(false);
          markWelcomed();
        }}
        onLightUp={() => {
          setHowOpen(false);
          markWelcomed();
          if (pixel) {
            mapRef.current?.focusMine();
          } else {
            startFlow();
          }
        }}
      />

      <Sheet open={flowOpen} onClose={() => setFlowOpen(false)} label="Light up your dot">
        {step !== "success" && (
          <FlowSteps
            current={step === "note" ? 2 : step === "found" || step === "paying" ? 3 : 1}
            onBack={
              step === "pick" || step === "locating"
                ? () => setStep("intro")
                : step === "note"
                  ? () => openPicker()
                  : step === "found"
                    ? () => setStep("note")
                    : undefined
            }
          />
        )}
        {step === "intro" && (
          <div className="text-center">
            <p className="font-display text-2xl font-bold">Find your place on India's map</p>
            <p className="mt-2 text-sm text-muted-foreground">
              Your exact location is never shown to anyone. Others see your dot about 50–100 m away
              from where you are — only you see it at your exact spot.
            </p>
            <button
              onClick={locate}
              className="gradient-hot font-display mt-6 w-full rounded-full py-3.5 text-sm font-bold text-primary-foreground"
            >
              📍 USE MY LOCATION
            </button>
            <button
              onClick={() => openPicker()}
              className="glass-card font-display mt-2 w-full rounded-full py-3 text-sm font-semibold"
            >
              Choose my city instead
            </button>
          </div>
        )}

        {step === "locating" && (
          <div className="py-6 text-center">
            <div className="animate-soft-pulse mx-auto size-10 rounded-full bg-primary" />
            <p className="font-display mt-4 text-lg">Finding your place…</p>
            <p className="mt-1 text-xs text-muted-foreground">
              If your browser asks, tap <span className="font-semibold text-foreground">Allow</span> to share your
              approximate location.
            </p>
            <button onClick={() => openPicker()} className="mt-5 text-sm font-semibold text-primary">
              Choose my city instead →
            </button>
          </div>
        )}

        {step === "pick" && (
          <div>
            <p className="font-display text-center text-2xl font-bold">Where should your dot glow?</p>
            <p className="mt-1 text-center text-sm text-muted-foreground">
              {pickReason === "denied"
                ? "Location is turned off for this site — no problem, just pick your city."
                : pickReason === "unavailable"
                  ? "Your device couldn't find its location right now — just pick your city."
                : pickReason === "outside"
                  ? "Looks like you're outside India right now — pick the city your dot should light up."
                : pickReason === "rough"
                  ? "Your device could only give a rough location — pick your city so your dot lands in the right place."
                  : "Pick the city closest to you."}
            </p>
            <input
              autoFocus
              value={cityQuery}
              onChange={(e) => setCityQuery(e.target.value)}
              placeholder="Search your city…"
              aria-label="Search your city"
              className="mt-4 w-full rounded-full border border-border bg-background/60 px-4 py-3 text-base outline-none placeholder:text-muted-foreground/80 focus:border-primary sm:text-sm"
            />
            <p className="mt-3 mb-1.5 px-1 text-[0.62rem] font-bold tracking-[0.2em] text-muted-foreground">
              {cityQuery.trim() ? "RESULTS" : "POPULAR CITIES"}
            </p>
            <ul className="max-h-[38dvh] space-y-1 overflow-y-auto overscroll-contain pr-1 [scrollbar-width:thin]">
              {searchCities(cityQuery).map((c) => (
                <li key={`${c.city}-${c.state}`}>
                  <button
                    onClick={() => choosePlace(c)}
                    className="flex w-full items-center justify-between gap-2 rounded-2xl px-3 py-2.5 text-left text-sm transition-colors hover:bg-secondary"
                  >
                    <span className="font-semibold">{c.city}</span>
                    <span className="truncate text-xs text-muted-foreground">{c.state}</span>
                  </button>
                </li>
              ))}
              {cityQuery.trim() && searchCities(cityQuery).length === 0 && (
                <li className="px-3 py-3 text-sm text-muted-foreground">
                  No match — try the nearest bigger city or your district's main town.
                </li>
              )}
            </ul>
            <button onClick={locate} className="mt-3 w-full text-center text-sm font-semibold text-primary">
              📍 Use my location instead
            </button>
          </div>
        )}

        {step === "note" && place && (
          <div className="text-center">
            <p className="font-display text-2xl font-bold">{located ? "We found you! 📍" : "Your city 📍"}</p>
            <p className="mt-1 text-lg">
              {place.city}, <span className="text-muted-foreground">{place.state}</span>
            </p>
            <button onClick={() => openPicker()} className="mt-0.5 text-xs font-semibold text-primary">
              Not you? Change city
            </button>

            <label className="mt-5 block text-left">
              <span className="text-sm font-semibold">
                Leave a note for strangers <span className="font-normal text-muted-foreground">(optional)</span>
              </span>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                Anyone who taps your light on the map will see it.
              </span>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value.slice(0, NOTE_MAX))}
                maxLength={NOTE_MAX}
                rows={3}
                placeholder="e.g. To whoever finds my light — I'm happy you're here! ✨"
                className="mt-2 w-full resize-none rounded-2xl border border-border bg-background/60 px-4 py-3 text-base outline-none placeholder:text-muted-foreground/80 focus:border-primary sm:text-sm"
              />
              <span className="block text-right text-[0.65rem] text-muted-foreground">
                {note.length}/{NOTE_MAX}
              </span>
            </label>

            <div className="mt-3">
              {user ? (
                <button
                  onClick={() => setStep("found")}
                  className="gradient-hot font-display w-full rounded-full py-3.5 text-sm font-bold text-primary-foreground"
                >
                  CONTINUE AS {user.firstName.toUpperCase()}
                </button>
              ) : (
                <GoogleSignInButton
                  onSignedIn={(u) => {
                    setUser(u);
                    setStep("found");
                  }}
                />
              )}
            </div>
            <p className="mt-3 text-[0.68rem] text-muted-foreground">
              Only your first name, photo and note appear on the map — never your email.
            </p>
          </div>
        )}

        {step === "found" && place && (
          <div className="text-center">
            <p className="font-display text-2xl font-bold">Ready to light up {place.city}?</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Your dot will glow near {place.city}, {place.state}.
            </p>
            {user && (
              <p className="mt-1 text-xs text-muted-foreground">
                Lighting it as <span className="font-semibold text-foreground">{user.firstName}</span>
                {user.verified && (
                  <>
                    {" "}·{" "}
                    <button onClick={() => void doSignOut()} className="underline underline-offset-2 hover:text-foreground">
                      Not you?
                    </button>
                  </>
                )}
              </p>
            )}
            <div className="glass-card mt-5 rounded-3xl px-4 py-4">
              <p className="font-display text-3xl font-bold text-primary">Free</p>
              <p className="mt-1 text-[0.68rem] font-semibold tracking-[0.2em] text-muted-foreground">
                ONE DOT PER ACCOUNT · YOURS FOREVER
              </p>
            </div>
            {payError && (
              <p className="mt-4 rounded-2xl bg-destructive/10 px-3 py-2 text-xs text-destructive">{payError}</p>
            )}
            {alreadyLit ? (
              <button
                onClick={() => {
                  setFlowOpen(false);
                  viewMyDot();
                }}
                className="gradient-hot font-display mt-5 w-full rounded-full py-3.5 text-sm font-bold text-primary-foreground"
              >
                📍 VIEW MY DOT
              </button>
            ) : (
              <button
                onClick={() => void lightDot()}
                className="gradient-hot font-display mt-5 w-full rounded-full py-3.5 text-sm font-bold text-primary-foreground"
              >
                LIGHT UP MY DOT
              </button>
            )}
            <p className="mt-3 text-[0.7rem] text-muted-foreground">
              By continuing you agree to our{" "}
              <a href="/terms" target="_blank" className="underline underline-offset-2">Terms</a> and{" "}
              <a href="/privacy" target="_blank" className="underline underline-offset-2">Privacy Policy</a>.
            </p>
          </div>
        )}

        {step === "paying" && (
          <div className="py-8 text-center">
            <div className="animate-soft-pulse mx-auto size-10 rounded-full bg-accent-lime" />
            <p className="font-display mt-4 text-lg">Lighting your dot…</p>
            <p className="mt-1 text-sm text-muted-foreground">Putting you on the map. One second.</p>
          </div>
        )}

        {step === "success" && pixel && (
          <div className="text-center">
            <p className="font-display text-2xl font-bold">You lit your Diya. 🪔</p>
            <p className="mt-1 text-sm text-muted-foreground">
              You're Dot #{formatIN(pixel.number)} from {pixel.city}.
            </p>
            <div className="mt-4">
              {card ? (
                <img
                  src={card.url}
                  alt={`Your Dot Card #${pixel.number}`}
                  className="animate-rise-in mx-auto max-h-[42dvh] rounded-2xl border border-border shadow-2xl"
                />
              ) : (
                <div className={cardBusy ? "animate-pulse" : ""}>
                  <PixelCard pixel={pixel} />
                </div>
              )}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                onClick={() => {
                  setFlowOpen(false);
                  mapRef.current?.focusMine();
                }}
                className="glass-card font-display rounded-full py-3 text-xs font-bold"
              >
                VIEW MY DOT
              </button>
              <button
                onClick={() => {
                  setFlowOpen(false);
                  setSheet("share");
                }}
                className="gradient-hot font-display rounded-full py-3 text-xs font-bold text-primary-foreground"
              >
                SHARE MY DOT
              </button>
            </div>
          </div>
        )}
      </Sheet>

      {/* share */}
      <Sheet open={sheet === "share"} onClose={() => setSheet(null)} label="Share your dot">
        {card ? (
          <img
            src={card.url}
            alt={pixel ? `Dot card #${pixel.number}` : "Dot card"}
            className="mx-auto max-h-[46dvh] rounded-2xl border border-border shadow-2xl"
          />
        ) : (
          pixel && (
            <div className={cardBusy ? "animate-pulse" : ""}>
              <PixelCard pixel={pixel} />
            </div>
          )
        )}
        <button
          onClick={shareCard}
          disabled={!card}
          className="gradient-hot font-display mt-4 w-full rounded-full py-3.5 text-sm font-bold text-primary-foreground disabled:opacity-60"
        >
          {card ? "SHARE MY DOT CARD" : "CREATING YOUR CARD…"}
        </button>
        <div className="mt-2 grid grid-cols-3 gap-2 text-xs font-semibold">
          <a
            href={`https://wa.me/?text=${encodeURIComponent(`${shareText} ${shareLink}`)}`}
            target="_blank"
            rel="noreferrer"
            className="glass-card rounded-2xl py-3 text-center"
          >
            WhatsApp
          </a>
          <button onClick={share} className="glass-card rounded-2xl py-3">
            {copied ? "Copied!" : "Copy link"}
          </button>
          <button onClick={downloadCard} disabled={!card} className="glass-card rounded-2xl py-3 disabled:opacity-60">
            Download
          </button>
        </div>
        {shareLink && (
          <p className="mt-3 truncate text-center text-[0.7rem] text-muted-foreground">
            Your link: <span className="text-foreground">{shareLink.replace(/^https?:\/\//, "")}</span>
          </p>
        )}
      </Sheet>

      {/* Phones: full state ranking */}
      <Sheet open={sheet === "states"} onClose={() => setSheet(null)} label="Who's lighting up?">
        <StateLeaderboard
          rows={stateRows}
          onHide={() => setSheet(null)}
          hideLabel=" "
          defaultExpanded
          selected={selectedState}
          onSelect={(st) => {
            setSheet(null);
            pickState(st, { scrollToMap: true });
          }}
        />
      </Sheet>

      {/* Arrived from someone's link — the "your turn" nudge is only for people without a dot */}
      {invite && !pixel && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[5.25rem] z-40 flex justify-center px-4 md:top-20 md:bottom-auto">
          <div className="pointer-events-auto glass-card animate-rise-in flex max-w-md items-center gap-3 rounded-full py-2 pr-2 pl-4 text-xs">
            <span className="min-w-0">
              {invite.name ? (
                <>
                  <span className="font-semibold">{invite.name}</span>
                  <span className="text-muted-foreground"> from {invite.city} lit up India. </span>
                </>
              ) : (
                <span className="text-muted-foreground">A friend invited you to light up India. </span>
              )}
              <span className="font-semibold text-primary">Your turn!</span>
            </span>
            <button
              onClick={() => {
                setInvite(null);
                startFlow();
              }}
              className="gradient-hot shrink-0 rounded-full px-3 py-1.5 font-bold text-primary-foreground"
            >
              Light mine
            </button>
            <button
              onClick={() => setInvite(null)}
              aria-label="Dismiss"
              className="shrink-0 rounded-full px-2 py-1 text-muted-foreground hover:text-foreground"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* stories: notes from strangers */}
      <Sheet open={sheet === "stories"} onClose={() => setSheet(null)} label="Notes from strangers">
        <h2 className="font-display text-xl font-bold">Notes from strangers</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Little messages people left with their dot. Tap one to see it on the map.
        </p>
        <ul className="mt-4 max-h-[55dvh] space-y-2 overflow-y-auto overscroll-contain pr-1 [scrollbar-width:thin]">
          {notes.length === 0 && (
            <li className="rounded-2xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
              No notes yet — light up your dot and leave the first one ✨
            </li>
          )}
          {notes.map((d) => (
            <li key={d.id}>
              <button
                onClick={() => {
                  setSheet(null);
                  mapRef.current?.focusDot(d.id);
                  document.querySelector(".india-map")?.scrollIntoView({ behavior: "smooth", block: "center" });
                }}
                className="glass-card w-full rounded-2xl px-4 py-3 text-left transition-colors hover:bg-secondary"
              >
                <p className="text-sm leading-snug">“{d.note}”</p>
                <p className="mt-1.5 text-[0.7rem] text-muted-foreground">
                  <span className="font-semibold text-foreground">{d.mine ? "You" : d.name}</span> · {d.city},{" "}
                  {d.state} · {timeAgo(d.at)}
                </p>
              </button>
            </li>
          ))}
        </ul>
        {DEMO_MODE && (
          <p className="mt-3 text-[0.7rem] text-muted-foreground">Demo notes — real ones appear once the site is live.</p>
        )}
      </Sheet>

      <Sheet open={!!reportTarget} onClose={() => setReportTarget(null)} label="Report a dot">
        {reportTarget &&
          (reportState === "sent" ? (
            <div className="py-6 text-center">
              <p className="font-display text-xl font-bold">Thanks for telling us 🙏</p>
              <p className="mt-1 text-sm text-muted-foreground">We'll review Dot #{formatIN(reportTarget.pixelId)} soon.</p>
              <button
                onClick={() => setReportTarget(null)}
                className="mt-5 rounded-full bg-secondary px-5 py-2 text-sm font-semibold"
              >
                Close
              </button>
            </div>
          ) : (
            <div>
              <h2 className="font-display text-xl font-bold">Report Dot #{formatIN(reportTarget.pixelId)}</h2>
              <p className="mt-1 text-sm text-muted-foreground">What's wrong with {reportTarget.name}'s dot?</p>
              <div className="mt-4 space-y-2">
                {REPORT_REASONS.map((r) => (
                  <button
                    key={r}
                    onClick={() => setReportReason(r)}
                    className={`w-full rounded-2xl px-4 py-3 text-left text-sm transition-colors ${
                      reportReason === r ? "bg-primary/15 ring-1 ring-primary/70" : "bg-secondary/50 hover:bg-secondary"
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
              <textarea
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value.slice(0, 300))}
                placeholder="Anything else we should know? (optional)"
                rows={2}
                className="mt-3 w-full resize-none rounded-2xl border border-border bg-secondary/40 px-4 py-3 text-sm outline-none focus:border-primary"
              />
              {reportState === "error" && (
                <p className="mt-2 text-xs text-destructive">Couldn't send the report. Please try again.</p>
              )}
              <button
                disabled={!reportReason || reportState === "sending"}
                onClick={async () => {
                  if (!reportReason) return;
                  setReportState("sending");
                  const r = await reportDot({
                    data: { dotId: reportTarget.pixelId, reason: reportReason, details: reportDetails },
                  }).catch(() => null);
                  setReportState(r?.ok ? "sent" : "error");
                }}
                className="gradient-hot font-display mt-4 w-full rounded-full py-3.5 text-sm font-bold text-primary-foreground disabled:opacity-40"
              >
                {reportState === "sending" ? "SENDING…" : "SEND REPORT"}
              </button>
            </div>
          ))}
      </Sheet>

      <Sheet open={sheet === "about"} onClose={() => setSheet(null)} label="About">
        <h2 className="font-display text-xl font-bold">One tap. One dot. One India.</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          A live map of India that anyone can put themselves on. Pick your city, leave a short note, and your own
          glowing dot appears — plus a Dot Card you can download and share. The more people join, the brighter India
          gets, state by state.
        </p>
        <ol className="mt-4 space-y-2 text-sm">
          {[
            ["1", "Sign in with Google", "Just so it stays one dot per person. No password, nothing posted anywhere."],
            ["2", "We find your area", "Only a rough area near your city — never your exact location."],
            ["3", "Your dot lights up", "Instantly: your dot on the map, your note, and your Dot Card to share."],
          ].map(([n, t, d]) => (
            <li key={n} className="glass-card flex gap-3 rounded-2xl px-4 py-3">
              <span className="gradient-hot font-display grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold text-primary-foreground">
                {n}
              </span>
              <span>
                <span className="font-semibold">{t}</span>
                <span className="block text-xs text-muted-foreground">{d}</span>
              </span>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-xs text-muted-foreground">
          A fun internet project — <span className="text-foreground">free, with nothing for sale</span>. Not a
          charity, NGO, fundraiser, government scheme, crypto/NFT or investment. We never ask you for money.
        </p>
        <Link
          to="/about"
          className="glass-card mt-4 flex items-center justify-between gap-3 rounded-2xl px-4 py-3 text-sm font-semibold transition-colors hover:bg-secondary"
        >
          Read the full About page
          <span aria-hidden className="text-primary">→</span>
        </Link>
        <LegalLinks className="mt-4" />
      </Sheet>

      <Sheet open={sheet === "faq"} onClose={() => setSheet(null)} label="FAQ">
        <h2 className="font-display text-xl font-bold">FAQ</h2>
        <div className="mt-3 max-h-[58dvh] space-y-2 overflow-y-auto overscroll-contain pr-1 text-sm [scrollbar-width:thin]">
          {FAQ.map(([q, a]) => (
            <details key={q} className="glass-card group rounded-2xl px-4 py-3 [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-semibold">
                {q}
                <span className="shrink-0 text-muted-foreground transition-transform group-open:rotate-45">+</span>
              </summary>
              <p className="mt-2 text-muted-foreground">{a}</p>
            </details>
          ))}
        </div>
        <LegalLinks className="mt-4" />
      </Sheet>

    </main>
  );
}

/** A show/hide flag remembered in localStorage (falls back to in-memory if storage is blocked). */
function usePersistentToggle(hiddenKey: string) {
  const [open, setOpen] = useState(true);
  useEffect(() => {
    try {
      if (localStorage.getItem(hiddenKey) === "1") setOpen(false);
    } catch {
      /* storage unavailable */
    }
  }, [hiddenKey]);
  const set = useCallback(
    (next: boolean) => {
      setOpen(next);
      try {
        localStorage.setItem(hiddenKey, next ? "0" : "1");
      } catch {
        /* storage unavailable */
      }
    },
    [hiddenKey],
  );
  return { open, set };
}

const CLAIM_ERRORS: Record<string, string> = {
  login: "Please sign in with Google again.",
  banned: "This account can't light dots.",
  already: "You've already lit a dot — one per account.",
  too_many: "Too many tries in a few minutes — take a breath and try again shortly.",
  not_configured: "Our server isn't set up yet. Please try again later.",
  server: "Something went wrong on our side. Please try again.",
};

const MESSAGE_GATE_ERRORS: Record<string, string> = {
  banned: "This account can't send messages.",
  blocked: "You can't message this person.",
  not_accepting: "This person has turned messages off.",
  self: "That's your own dot 🙂",
  gone: "That dot isn't on the map any more.",
  too_many: "You've started a lot of new chats today — try again tomorrow.",
  not_configured: "Messages aren't switched on yet. Try again later.",
  server: "Couldn't open that chat. Please try again.",
};

/** "Step 2 of 3" with three little bars, plus an optional back link. */
function FlowSteps({ current, onBack }: { current: 1 | 2 | 3; onBack?: () => void }) {
  const labels = ["Your place", "Your note", "Light it"];
  return (
    <div className="mb-4 flex items-center gap-3">
      <button
        onClick={onBack}
        disabled={!onBack}
        aria-label="Back"
        className="grid size-8 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:invisible"
      >
        ←
      </button>
      <div className="flex-1">
        <div className="flex gap-1.5">
          {[1, 2, 3].map((n) => (
            <span
              key={n}
              className={`h-1 flex-1 rounded-full transition-colors ${n <= current ? "gradient-hot" : "bg-secondary"}`}
            />
          ))}
        </div>
        <p className="mt-1.5 text-center text-[0.65rem] font-semibold tracking-[0.18em] text-muted-foreground">
          STEP {current} OF 3 · {labels[current - 1]!.toUpperCase()}
        </p>
      </div>
      <span className="size-8 shrink-0" aria-hidden />
    </div>
  );
}


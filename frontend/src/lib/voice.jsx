import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, dist, getPosition } from "./api";
import { useAuth, useJourney } from "./context";
import { parseRouteQuery } from "./routeQuery";

const VoiceCtx = createContext(null);
export const useVoice = () => useContext(VoiceCtx);
const SR = typeof window !== "undefined" ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
const synth = typeof window !== "undefined" ? window.speechSynthesis : null;
const GENERIC = { "railway station": "rail", "train station": "rail", "rail station": "rail", "bus stop": "bus", "bus station": "bus", "bus stand": "bus", "metro station": "metro", "metro": "metro" };
const STOP = new Set(["the", "a", "an", "station", "stop", "to", "my", "nearest", "and", "bus", "metro", "railway", "junction"]);
const PAGES = { dashboard: "/app", home: "/app", planner: "/app/planner", "journey planner": "/app/planner", live: "/app/live", "live journey": "/app/live", scanner: "/app/scanner", map: "/app/map", alerts: "/app/alerts", disruptions: "/app/alerts", emergency: "/app/emergency", reports: "/app/reports", settings: "/app/settings", profile: "/app/profile", voice: "/app/voice", admin: "/app/admin" };

export function VoiceProvider({ children }) {
  const { user } = useAuth();
  const J = useJourney();
  const nav = useNavigate();
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [rate, setRate] = useState(1);
  const [lang, setLang] = useState("en-IN");
  const [planning, setPlanning] = useState(false);
  const [log, setLog] = useState([]);
  const [caption, setCaption] = useState("");
  const [open, setOpen] = useState(false);
  const last = useRef(""), rec = useRef(null), pending = useRef(null), places = useRef(null);
  const ctx = useRef({});
  ctx.current = { J, user, rate, lang, muted };

  useEffect(() => { if (user) { setRate(user.prefs.speech_rate || 1); setLang(user.prefs.language || "en-IN"); } }, [user]);

  const speak = useCallback((text, { quiet = false } = {}) => {
    last.current = text; setCaption(text);
    if (!quiet) setLog((l) => [...l.slice(-30), { who: "assistant", text }]);
    if (!synth || ctx.current.muted) return;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = ctx.current.rate; u.lang = ctx.current.lang;
    u.onstart = () => setSpeaking(true);
    u.onend = u.onerror = () => { setSpeaking(false); setPaused(false); };
    synth.speak(u);
  }, []);
  const pause = () => { synth?.pause(); setPaused(true); };
  const resume = () => { synth?.resume(); setPaused(false); };
  const stopSpeech = () => { synth?.cancel(); setSpeaking(false); setPaused(false); };
  const repeat = () => last.current ? speak(last.current, { quiet: true }) : speak("Nothing to repeat yet.");
  const changeRate = (r) => { const v = Math.min(2, Math.max(0.5, +r)); setRate(v); ctx.current.rate = v; };

  const loadPlaces = async () => (places.current ||= await api("/places"));
  const findPlace = async (text, near) => {
    const ps = await loadPlaces();
    const t = text.toLowerCase().trim();
    for (const [g, type] of Object.entries(GENERIC)) if (t.includes(g) && near) {
      return ps.filter((p) => p.type === type).sort((a, b) => dist(near, a) - dist(near, b))[0] || null;
    }
    const q = t.split(/\W+/).filter((w) => w.length > 2 && !STOP.has(w));
    let best = null, score = 0;
    for (const p of ps) {
      const n = p.name.toLowerCase();
      const s = q.filter((w) => n.includes(w)).length + (n.includes(t) ? 2 : 0);
      if (s > score) { best = p; score = s; }
    }
    return best;
  };
  const rank = (rs) => [...rs].sort((a, b) => ((b.alerts.length ? -1 : 0) - (a.alerts.length ? -1 : 0)) || ((b.accessibility_score ?? -1) - (a.accessibility_score ?? -1)) || a.minutes - b.minutes);
  const summarize = (r) => `${r.name}: about ${r.minutes} minutes, ${r.transfers} transfer${r.transfers === 1 ? "" : "s"}. ${r.accessibility_score == null ? "I have no known accessibility data for it." : `Accessibility score ${r.accessibility_score} out of 100, based on ${r.data_coverage_pct} percent known data.`}${r.alerts.length ? ` Warning: ${r.alerts[0].title}.` : ""}`;

  const planJourney = async (fromText, toText) => {
    setPlanning(true);
    try {
      const provider = await api("/transit/status");
      let r;
      if (provider.configured) {
        const body = { destination: toText };
        if (!fromText || /my (current )?location|\bhere\b/i.test(fromText)) {
          speak("I'll use your location once to search the free transit feeds. Your browser may ask for permission.");
          const pos = await getPosition();
          if (!pos) return speak("I couldn't get your location. Please say, plan a journey from a place name to a place name.");
          body.origin_lat = pos.lat; body.origin_lon = pos.lon;
        } else body.origin = fromText;
        r = await api("/transit/routes", { method: "POST", body });
        if (!r.routes.length) return speak(r.message || "No transit routes were returned for those locations.");
      } else {
        let origin = null;
        if (!fromText || /my (current )?location|\bhere\b/i.test(fromText)) {
          speak("I'll use your location once, only to find nearby sample stops. Your browser may ask for permission.");
          const pos = await getPosition();
          if (!pos) return speak("I couldn't get your location. Please say, plan a journey from a place name to a place name.");
          origin = { lat: pos.lat, lon: pos.lon, id: null, name: "Your location" };
        } else origin = await findPlace(fromText);
        if (!origin) return speak(`I couldn't match ${fromText} in the local sample stops. Try a nearby station or stop name.`);
        const dest = await findPlace(toText, origin);
        if (!dest) return speak(`I couldn't match ${toText} in the local sample stops. Try a nearby station or stop name.`);
        const q = origin.id ? `from_id=${origin.id}` : `from_lat=${origin.lat}&from_lon=${origin.lon}`;
        r = await api(`/routes?${q}&to_id=${dest.id}`);
        if (!r.routes.length) return speak(`No route is available between ${origin.name} and ${dest.name} in the local sample network. BMTC routes and live arrival data are not included.`);
      }
      const ranked = rank(r.routes);
      J.setPlan({ ...r, routes: ranked }); J.setSelected(0);
      nav("/app/planner");
      speak(`I found ${ranked.length} route${ranked.length > 1 ? "s" : ""} to ${r.destination.name}. The best match is ${summarize(ranked[0])} Say start journey to begin, or say find an alternative route.`);
    } catch (e) {
      speak(`I couldn't retrieve route information. ${e.message}`);
    } finally {
      setPlanning(false);
    }
  };

  const nearestStop = async () => {
    speak("I'll use your location once to find the nearest stop. Your browser may ask for permission.");
    const pos = await getPosition();
    if (!pos) return speak("I couldn't get your location, so I can't find the nearest stop.");
    const ps = (await loadPlaces()).filter((p) => p.type === "bus");
    const bad = (p) => p.facilities.some((f) => ["step_free_entrance", "ramp"].includes(f.key) && f.value === "no" && f.evidence !== "unknown");
    const good = (p) => p.facilities.some((f) => ["step_free_entrance", "ramp"].includes(f.key) && f.value === "yes" && f.evidence !== "unknown");
    const sorted = ps.filter((p) => !bad(p)).sort((a, b) => dist(pos, a) - dist(pos, b));
    const p = sorted.find(good) || sorted[0];
    if (!p) return speak("I don't have any bus stops without a reported access problem.");
    const m = Math.round(dist(pos, p) / 10) * 10;
    pending.current = () => planJourney("my location", p.name);
    speak(`The nearest bus stop with no reported access problem is ${p.name}, about ${m} meters away in a straight line. ${good(p) ? "Step-free access is reported, but not verified." : "I have no step-free information for it."} Would you like me to plan a journey there? Say yes or no.`);
  };

  const route = () => ctx.current.J.journey?.route;
  const handle = async (raw) => {
    const t = raw.toLowerCase().replace(/[.,!?]/g, "").trim();
    if (!t) return;
    setLog((l) => [...l.slice(-30), { who: "you", text: raw }]);
    const { J, user } = ctx.current;
    try {
      if (pending.current) {
        if (/\b(yes|yeah|confirm|ok|okay|sure|do it|please)\b/.test(t)) { const f = pending.current; pending.current = null; return await f(); }
        if (/\b(no|cancel|stop|don't|nope)\b/.test(t)) { pending.current = null; return speak("Okay, cancelled."); }
      }
      if (/(stop|end) listening/.test(t)) return stopListening();
      if (/\b(repeat|say that again|say again)\b/.test(t)) return repeat();
      if (/\bpause journey\b/.test(t)) { J.patch({ status: "paused" }); return speak("Journey paused."); }
      if (/\bresume journey\b|\bcontinue journey\b/.test(t)) { J.patch({ status: "active" }); return speak("Journey resumed."); }
      if (/\b(pause|hold on)\b/.test(t)) return pause();
      if (/\b(resume|continue)\b/.test(t)) return resume();
      if (/\b(faster|speed up)\b/.test(t)) { changeRate(ctx.current.rate + 0.25); return speak("Speaking faster."); }
      if (/\b(slower|slow down)\b/.test(t)) { changeRate(ctx.current.rate - 0.25); return speak("Speaking slower."); }
      if (/\bunmute\b/.test(t)) { setMuted(false); ctx.current.muted = false; return speak("Voice is back on."); }
      if (/\bmute\b/.test(t)) { speak("Muting voice. Text captions stay on.", {}); setMuted(true); return; }
      if (/\bhelp\b|what can you do/.test(t) && !/emergency|assistance/.test(t))
        return speak("You can say: plan a journey from a place to a place. Find the nearest accessible bus stop. How much time is left. Where should I get down. Is there an elevator at this station. Find an alternative route. Read my notifications. Report an obstacle. Call for assistance. Or say open, followed by a page name.");
      if (/emergency|call for (assistance|help)|need help|human assistance|get assistance/.test(t)) {
        nav("/app/emergency");
        pending.current = async () => {
          const r = await api("/emergency", { method: "POST", body: { note: "Voice request", share_location: false } });
          speak(`Request recorded. ${r.message}`);
        };
        return speak("Do you want to send an assistance request? Your location will not be shared. Say yes to confirm, or no to cancel.");
      }
      if (/notification/.test(t)) {
        const [n, a] = await Promise.all([api("/notifications"), api("/alerts")]);
        const act = a.filter((x) => x.status === "active");
        const unread = n.filter((x) => !x.read).slice(0, 4).map((x) => x.title);
        return speak(`You have ${act.length} active alert${act.length === 1 ? "" : "s"}. ${act.slice(0, 3).map((x) => `${x.title} at ${x.place_name}`).join(". ")}. ${unread.length ? `Recent notifications: ${unread.join(". ")}.` : "No new notifications."}`);
      }
      if (/report.*(obstacle|barrier|problem|issue)|(obstacle|barrier)/.test(t)) { nav("/app/reports?new=1"); return speak("Opening the report form. Choose a category, describe the problem and press submit."); }
      if (/start (the )?journey|begin (the )?journey|start navigation/.test(t)) {
        if (!J.plan) return speak("Please plan a journey first. Say: plan a journey from a place to a place.");
        const r = J.plan.routes[J.selected];
        J.start(r, J.plan.origin, J.plan.destination); nav("/app/live");
        return speak(`Starting your journey. ${r.legs[0].instruction}`);
      }
      if (/end journey|stop journey|cancel journey/.test(t)) { J.end(); return speak("Journey ended."); }
      const pg = t.match(/\b(?:open|go to|show|take me to)\s+(?:the\s+)?(.+)$/)?.[1]?.replace(/ page$/, "");
      const key = pg && Object.keys(PAGES).find((k) => pg === k);
      if (key) { nav(PAGES[key]); return speak(`Opening ${key}.`); }
      const plan = parseRouteQuery(t);
      if (plan && !/get down|time left/.test(t)) return await planJourney(plan.from, plan.to);
      if (/nearest.*(bus stop|stop)|accessible bus stop/.test(t)) return await nearestStop();
      if (/which bus|what bus|board/.test(t)) {
        const r = route(); if (!r) return speak("You have no active journey. Plan one first.");
        const next = r.legs.slice(J.journey.leg).find((l) => l.type !== "walk");
        if (next?.transit) return speak(`Board ${next.transit.vehicle} ${next.transit.route_number} at ${next.transit.board_stop}${next.transit.departure_time ? ` at the ${next.transit.real_time ? "live" : "scheduled"} departure time ${next.transit.departure_time}` : ""}. Get off at ${next.transit.alight_stop}.`);
        return speak(next ? `Your next boarding point is ${next.from || next.transit?.board_stop}, for the ${next.type}.` : "There are no more vehicles to board on this journey.");
      }
      if (/time (is )?left|how long|how much time/.test(t)) {
        const r = route(); if (!r) return speak("You have no active journey.");
        const left = r.legs.slice(J.journey.leg).reduce((s, l, i) => s + l.minutes * (i === 0 ? 1 - J.journey.progress : 1), 0);
        return speak(`About ${Math.max(1, Math.round(left))} minutes remain. This is an estimate, not a live timetable.`);
      }
      if (/get (down|off)|where.*(exit|alight)|my stop/.test(t)) {
        const r = route(); if (!r) return speak("You have no active journey.");
        const l = r.legs.slice(J.journey.leg).find((x) => x.type !== "walk");
        return speak(l ? `Get off at ${l.to}.` : "Your remaining legs are on foot.");
      }
      if (/elevator|lift/.test(t)) {
        const ps = await loadPlaces();
        const nm = t.match(/(?:at|in|near) (?:the )?(.+)$/)?.[1];
        let p = nm && !/this station/.test(nm) ? await findPlace(nm) : null;
        if (!p && route()) { const l = route().legs.slice(J.journey.leg).find((x) => x.type !== "walk"); p = ps.find((x) => x.id === (l?.from_id)); }
        if (!p) return speak("Which station do you mean? Say, is there an elevator at, and then the station name.");
        const f = p.facilities.find((x) => x.key === "elevator");
        if (!f || f.value === "unknown") return speak(`I have no information about an elevator at ${p.name}.`);
        return speak(`At ${p.name}, an elevator is ${f.value === "yes" ? "reported as available" : "reported as not available"}. This is ${f.evidence === "verified" ? "verified" : "reported but not verified"}.`);
      }
      if (/alternative|another route|other route|different route/.test(t)) {
        if (!J.plan) return speak("There is no planned journey yet.");
        const n = (J.selected + 1) % J.plan.routes.length;
        if (J.plan.routes.length < 2) return speak("There is only one route available in the demo data.");
        J.setSelected(n); nav("/app/planner");
        return speak(`Alternative: ${summarize(J.plan.routes[n])}`);
      }
      speak("Sorry, I didn't understand that. Say help to hear what I can do.");
    } catch (e) { speak(`Sorry, something went wrong. ${e.message}`); }
  };

  const startListening = () => {
    if (!SR) { setOpen(true); return speak("Speech recognition isn't supported in this browser. Type your command in the box instead; I'll still reply out loud."); }
    if (rec.current) return;
    stopSpeech();
    const r = new SR(); r.lang = ctx.current.lang; r.interimResults = false; r.maxAlternatives = 1;
    r.onresult = (e) => handle(e.results[0][0].transcript);
    r.onerror = (e) => speak(e.error === "not-allowed" ? "Microphone permission was blocked. Allow it in your browser, or type your command." : e.error === "no-speech" ? "I didn't hear anything." : `Speech recognition error: ${e.error}.`);
    r.onend = () => { rec.current = null; setListening(false); };
    rec.current = r; setListening(true); setOpen(true);
    try { r.start(); } catch { rec.current = null; setListening(false); }
  };
  const stopListening = () => { rec.current?.stop(); };
  const toggle = () => (rec.current ? stopListening() : startListening());

  useEffect(() => {
    const key = (e) => {
      if (!e.altKey) { if (e.key === "Escape") stopSpeech(); return; }
      const k = e.key.toLowerCase();
      if (k === "v") { e.preventDefault(); toggle(); }
      else if (k === "r") { e.preventDefault(); repeat(); }
      else if (k === "e") { e.preventDefault(); nav("/app/emergency"); }
      else if (k === "h") { e.preventDefault(); handle("help"); }
      else if (k === "m") { e.preventDefault(); setMuted((m) => !m); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  return <VoiceCtx.Provider value={{ speak, handle, listening, speaking, paused, planning, muted, setMuted, rate, changeRate, lang, setLang, log, caption, open, setOpen, toggle, pause, resume, stopSpeech, repeat, supportsSR: !!SR, supportsTTS: !!synth }}>{children}</VoiceCtx.Provider>;
}

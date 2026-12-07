import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Pause, Play, Square, Volume2 } from "lucide-react";
import { api, dist } from "../lib/api";
import { useJourney } from "../lib/context";
import { useVoice } from "../lib/voice";
import { Banner, Empty, Page } from "../components/ui";

export default function Live() {
  const { journey: j, patch, end, plan } = useJourney(), v = useVoice();
  const [gps, setGps] = useState(null), [track, setTrack] = useState(false), [fast, setFast] = useState(1);
  const watch = useRef(null), announced = useRef({});
  const route = j?.route, leg = route?.legs[j?.leg];

  // Simulated progress: one leg-minute takes ~1.5 s at 1x. Real GPS (if enabled) is only used to show distance.
  useEffect(() => {
    if (!j || j.status !== "active") return;
    const id = setInterval(() => {
      const l = route.legs[j.leg];
      const p = j.progress + (1 / (l.minutes * 1.5)) * fast * 0.5;
      if (p >= 1) {
        if (j.leg + 1 >= route.legs.length) { patch({ progress: 1, status: "done" }); return; }
        patch({ leg: j.leg + 1, progress: 0 });
      } else patch({ progress: p });
    }, 500);
    return () => clearInterval(id);
  }, [j?.status, j?.leg, j?.progress, fast]);

  useEffect(() => {
    if (!j) return;
    const key = `${j.leg}`;
    if (j.status === "done") { if (!announced.current.done) { announced.current.done = 1; v.speak(`You have arrived at ${j.destination.name}. Journey complete.`); finish(); } return; }
    if (!announced.current[key]) { announced.current[key] = 1; v.speak(leg.instruction + ` This should take about ${leg.minutes} minutes.`); }
    else if (j.progress > 0.8 && !announced.current[key + "a"]) { announced.current[key + "a"] = 1; v.speak(`Approaching ${leg.to}.`); }
  }, [j?.leg, j?.progress, j?.status]);

  const finish = () => {
    const slow = plan ? Math.max(...plan.routes.map((r) => r.minutes)) : route.minutes;
    api("/journeys", { method: "POST", body: { origin: j.origin.name, destination: j.destination.name, mode: route.mode, minutes: route.minutes, minutes_saved: slow - route.minutes, status: "completed" } }).catch(() => {});
  };
  const toggleTrack = () => {
    if (track) { navigator.geolocation.clearWatch(watch.current); setTrack(false); setGps(null); return; }
    if (!navigator.geolocation) return v.speak("Location is not supported in this browser.");
    watch.current = navigator.geolocation.watchPosition((p) => { setGps({ lat: p.coords.latitude, lon: p.coords.longitude }); setTrack(true); }, () => { setTrack(false); v.speak("Location permission was denied or unavailable."); });
  };
  useEffect(() => () => watch.current != null && navigator.geolocation?.clearWatch(watch.current), []);

  if (!j) return <Page title="Live journey"><Empty title="No journey in progress">Plan a route and press Start journey, or say “start journey”. <br /><Link to="/app/planner">Open journey planner</Link></Empty></Page>;
  const total = route.legs.reduce((s, l) => s + l.minutes, 0);
  const done = route.legs.slice(0, j.leg).reduce((s, l) => s + l.minutes, 0) + leg.minutes * j.progress;
  const pct = Math.min(100, Math.round((done / total) * 100));
  const remaining = Math.max(0, Math.round(total - done));
  const eta = new Date(Date.now() + remaining * 60000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const d = gps && leg ? Math.round(dist(gps, leg) / 10) * 10 : null;
  return (
    <Page title="Live journey" intro={`${j.origin.name} to ${j.destination.name}`}>
      <Banner>Simulation mode: progress advances automatically to demonstrate guidance. It does not track a real vehicle. If you turn on location tracking, only the straight-line distance to the next point is shown.</Banner>
      <section className="card" style={{ margin: "1rem 0" }} aria-label="Journey progress">
        <div className="row between"><strong>{j.status === "done" ? "Arrived" : j.status === "paused" ? "Paused" : "In progress"}</strong><span>{pct}% · about {remaining} min left · ETA {eta} (estimate)</span></div>
        <div className="bar" role="progressbar" aria-valuenow={pct} aria-valuemin="0" aria-valuemax="100" aria-label="Journey progress"><i style={{ width: `${pct}%` }} /></div>
        <h2 style={{ marginTop: "1rem" }}>Next instruction</h2>
        <p style={{ fontSize: "1.2rem" }} aria-live="polite">{j.status === "done" ? "You have arrived." : leg.instruction}</p>
        {d != null && <p>Distance to {leg.to}: about {d} meters (straight line, from your device location).</p>}
        <div className="row">
          {j.status === "paused" ? <button className="btn" onClick={() => patch({ status: "active" })}><Play size={16} aria-hidden /> Resume journey</button> : <button className="btn" disabled={j.status === "done"} onClick={() => patch({ status: "paused" })}><Pause size={16} aria-hidden /> Pause journey</button>}
          <button className="btn ghost" onClick={() => v.speak(leg.instruction)}><Volume2 size={16} aria-hidden /> Repeat instruction</button>
          <button className="btn danger" onClick={() => { end(); v.speak("Journey ended."); }}><Square size={16} aria-hidden /> End journey</button>
        </div>
        <div className="row" style={{ marginTop: ".8rem" }}>
          <button className="btn ghost sm" aria-pressed={track} onClick={toggleTrack}>{track ? "Stop using my location" : "Use my location for distance"}</button>
          <span className="muted small">Location is requested only when you press this button.</span>
          <label className="small" htmlFor="sp">Demo speed</label>
          <select id="sp" style={{ width: "auto" }} value={fast} onChange={(e) => setFast(+e.target.value)}><option value="1">1×</option><option value="3">3×</option><option value="6">6×</option></select>
        </div>
      </section>
      <section className="card" aria-label="All steps"><h2>Steps</h2>
        <ol className="steps">{route.legs.map((l, i) => <li key={i} aria-current={i === j.leg && j.status !== "done" ? "step" : undefined}><span className={`badge ${i < j.leg ? "b-ok" : i === j.leg ? "b-info" : "b-mute"}`}>{i < j.leg ? "Done" : i === j.leg ? "Now" : "Upcoming"}</span> <span>{l.instruction} ({l.minutes} min){l.type !== "walk" && i >= j.leg ? <> Board at {l.from}, get off at {l.to}.{l.transit?.departure_time ? ` ${l.transit.real_time ? "Live" : "Scheduled"} departure: ${l.transit.departure_time}.` : ""}{l.transit?.arrival_time ? ` ${l.transit.real_time ? "Live" : "Scheduled"} arrival: ${l.transit.arrival_time}.` : ""}</> : null}</span></li>)}</ol>
        {route.obstacles.length > 0 && <><h3>Accessibility warnings</h3><ul>{route.obstacles.map((o) => <li key={o}>{o}</li>)}</ul></>}
      </section>
    </Page>
  );
}

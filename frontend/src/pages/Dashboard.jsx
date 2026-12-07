import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Camera, ClipboardList, Mic, Route, Siren } from "lucide-react";
import { api, ago } from "../lib/api";
import { useAuth, useJourney } from "../lib/context";
import { useVoice } from "../lib/voice";
import { Banner, Err, Page, Sev, Simulated } from "../components/ui";
import { realtimeEnabled, subscribeToAlerts } from "../lib/realtime";

export default function Dashboard() {
  const { user } = useAuth(), v = useVoice(), { journey } = useJourney();
  const [d, setD] = useState(null), [alerts, setAlerts] = useState([]), [places, setPlaces] = useState([]), [err, setErr] = useState("");
  const [from, setFrom] = useState(""), [to, setTo] = useState("");
  useEffect(() => {
    const load = () => Promise.all([api("/dashboard"), api("/alerts"), api("/places")]).then(([a, b, c]) => { setD(a); setAlerts(b.filter((x) => x.status === "active")); setPlaces(c); }).catch((e) => setErr(e.message));
    load();
    return subscribeToAlerts(load);
  }, []);
  const stops = places.filter((p) => p.type !== "poi");
  const accessible = places.filter((p) => p.facilities.some((f) => f.value === "yes" && f.evidence !== "unknown")).slice(0, 4);
  const plan = (e) => { e.preventDefault(); if (from && to) v.handle(`plan a journey from ${places.find((p) => p.id === from).name} to ${places.find((p) => p.id === to).name}`); };
  return (
    <Page title={`Welcome, ${user.name.split(" ")[0]}`} intro="Your travel overview.">
      <Err msg={err} />
      <Banner info>{realtimeEnabled ? <>Alert changes sync in real time through Supabase. Transport and accessibility data is still <strong>simulated</strong>; nothing is verified unless an administrator marks it so.</> : <>Transport, accessibility and alert data in this build is <strong>simulated</strong> for demonstration. Nothing here is live or verified unless an administrator marks it so.</>}</Banner>
      <div className="grid g4" style={{ margin: "1rem 0" }}>
        {[["Journeys completed", d?.journeys_completed], ["Issues reported", d?.reports], ["Active alerts", d?.alerts], ["Est. minutes saved", d?.minutes_saved]].map(([l, n]) => (
          <div className="card" key={l}><div className="stat">{n ?? "…"}</div><div>{l}</div>{l.startsWith("Est") && <p className="muted small">vs. slowest alternative</p>}</div>
        ))}
      </div>
      <div className="grid g2">
        <section className="card" aria-labelledby="qp"><h2 id="qp">Quick journey planner</h2>
          <form onSubmit={plan}>
            <div className="field"><label htmlFor="f">From</label><select id="f" value={from} onChange={(e) => setFrom(e.target.value)}><option value="">Choose a place</option>{places.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
            <div className="field"><label htmlFor="t">To</label><select id="t" value={to} onChange={(e) => setTo(e.target.value)}><option value="">Choose a place</option>{places.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
            <button className="btn" disabled={!from || !to}><Route size={18} aria-hidden /> Find routes</button>
          </form>
        </section>
        <section className="card" aria-labelledby="ps"><h2 id="ps">Your profile</h2>
          <p>{user.needs.length ? user.needs.map((n) => <span className="badge b-info" key={n} style={{ marginRight: 4 }}>{n}</span>) : "No requirements selected yet."}</p>
          <Link to="/app/profile">Edit profile</Link>
          <h3 style={{ marginTop: "1rem" }}>Current journey</h3>
          {journey ? <p>{journey.origin.name} to {journey.destination.name}: {journey.status}. <Link to="/app/live">Open live journey</Link></p> : <p className="muted">No journey in progress.</p>}
        </section>
      </div>
      <div className="grid g4" style={{ margin: "1rem 0" }}>
        <button className="card btn ghost" style={{ flexDirection: "column" }} onClick={v.toggle}><Mic aria-hidden /> Talk to ACCESS VOICE</button>
        <Link className="card btn ghost" style={{ flexDirection: "column" }} to="/app/reports?new=1"><ClipboardList aria-hidden /> Report an obstacle</Link>
        <Link className="card btn ghost" style={{ flexDirection: "column" }} to="/app/scanner"><Camera aria-hidden /> Scan a barrier</Link>
        <Link className="card btn ghost" style={{ flexDirection: "column", color: "var(--bad)" }} to="/app/emergency"><Siren aria-hidden /> Emergency help</Link>
      </div>
      <div className="grid g2">
        <section className="card" aria-labelledby="al"><h2 id="al">Accessibility alerts</h2>
          {alerts.length === 0 && <p className="muted">No active alerts.</p>}
          {alerts.slice(0, 4).map((a) => <p key={a.id}><Sev v={a.severity} /> <strong>{a.title}</strong> at {a.place_name} <span className="muted small">({ago(a.created_at)})</span></p>)}
          <Link to="/app/alerts">All alerts</Link>
        </section>
        <section className="card" aria-labelledby="rj"><h2 id="rj">Recent journeys</h2>
          {d?.recent_journeys.length === 0 && <p className="muted">No journeys yet. Plan your first one.</p>}
          <ul style={{ paddingLeft: "1.1rem" }}>{d?.recent_journeys.map((j) => <li key={j.id}>{j.origin} to {j.destination} ({j.mode}, {j.minutes} min) {j.simulated ? <Simulated children="Simulated" /> : null}</li>)}</ul>
        </section>
      </div>
      <section className="card" style={{ marginTop: "1rem" }} aria-labelledby="sg"><h2 id="sg">Suggested destinations with reported access features</h2>
        <p className="muted small">Based on reported (unverified) data only.</p>
        <div className="row">{accessible.map((p) => <span className="badge b-info" key={p.id}>{p.name}</span>)}</div>
      </section>
    </Page>
  );
}

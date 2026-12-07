import { useEffect, useState } from "react";
import { api, ago } from "../lib/api";
import { useAuth, useJourney } from "../lib/context";
import { useVoice } from "../lib/voice";
import { Banner, Empty, Err, Page, Sev } from "../components/ui";
import { Link } from "react-router-dom";
import { realtimeEnabled, subscribeToAlerts } from "../lib/realtime";

const TYPES = [["elevator", "Elevator unavailable"], ["escalator", "Escalator unavailable"], ["missed_bus", "Bus missed"], ["platform", "Platform changed"], ["stop", "Bus stop temporarily inaccessible"], ["obstruction", "Route obstruction"], ["interruption", "Unexpected route interruption"]];

export default function Alerts() {
  const { user } = useAuth(), v = useVoice(), { journey, plan } = useJourney();
  const [alerts, setAlerts] = useState([]), [places, setPlaces] = useState([]), [notes, setNotes] = useState([]), [err, setErr] = useState("");
  const [f, setF] = useState({ type: "elevator", place_id: "", severity: "high" });
  const load = () => Promise.all([api("/alerts"), api("/notifications")]).then(([a, n]) => { setAlerts(a); setNotes(n); }).catch((e) => setErr(e.message));
  useEffect(() => {
    load(); api("/places").then(setPlaces);
    return subscribeToAlerts(load);
  }, []);
  const active = alerts.filter((a) => a.status === "active");
  const route = journey?.route;
  const affects = (a) => route && route.place_ids.includes(a.place_id);
  const trigger = async (e) => {
    e.preventDefault(); setErr("");
    try {
      const a = await api("/alerts", { method: "POST", body: f });
      await load();
      const hit = route && route.place_ids.includes(a.place_id);
      if (hit && plan) {
        const alt = plan.routes.filter((r) => r.id !== route.id && !r.place_ids.includes(a.place_id)).sort((x, y) => (y.accessibility_score ?? -1) - (x.accessibility_score ?? -1))[0];
        v.speak(`Alert: ${a.title} at ${a.place_name}. This affects your current journey. ${alt ? `An alternative that avoids it is ${alt.name}, about ${alt.minutes} minutes. Open the planner to switch.` : "No alternative that avoids it is available in the demo data. You can request assistance."}`);
      } else v.speak(`Alert: ${a.title} at ${a.place_name}. ${route ? "It does not affect your current journey." : "You have no active journey."}`);
    } catch (x) { setErr(x.message); }
  };
  const resolve = async (id) => { await api(`/alerts/${id}/resolve`, { method: "PATCH" }); load(); };
  return (
    <Page title="Disruption alerts" intro="Track issues that could affect your route.">
      <Banner>{realtimeEnabled ? "Alert changes sync in real time. No live transport feed is connected; alerts are simulated demo records or ones triggered here or by an administrator." : "No live transport feed or database realtime connection is configured. Alerts are simulated, either seeded demo alerts or ones triggered here or by an administrator."}</Banner>
      <Err msg={err} />
      <div className="grid g2" style={{ marginTop: "1rem" }}>
        <section className="card"><h2>Trigger a demo disruption</h2>
          <form onSubmit={trigger}>
            <div className="field"><label htmlFor="at">Type</label><select id="at" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>{TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
            <div className="field"><label htmlFor="ap">Location</label><select id="ap" required value={f.place_id} onChange={(e) => setF({ ...f, place_id: e.target.value })}><option value="">Choose a place</option>{places.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
            <div className="field"><label htmlFor="as">Severity</label><select id="as" value={f.severity} onChange={(e) => setF({ ...f, severity: e.target.value })}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></div>
            <button className="btn">Trigger demo alert</button>
          </form>
        </section>
        <section className="card"><h2>Active alerts ({active.length})</h2>
          {active.length === 0 && <p className="muted">No active alerts.</p>}
          {active.map((a) => (
            <article key={a.id} style={{ borderBottom: "1px solid var(--line)", padding: ".5rem 0" }}>
              <strong>{a.title}</strong> <Sev v={a.severity} /><br />
              <span className="muted small">{a.place_name} · {ago(a.created_at)} · Source: {a.source}</span><br />
              {route ? (affects(a) ? <span className="badge b-bad">Affects your current journey</span> : <span className="badge b-ok">Does not affect your current journey</span>) : <span className="muted small">Start a journey to check impact.</span>}
              {user.role === "admin" && <button className="btn ghost sm" style={{ marginLeft: 8 }} onClick={() => resolve(a.id)}>Mark resolved</button>}
              <button className="btn ghost sm" style={{ marginLeft: 8 }} onClick={() => v.speak(`${a.title} at ${a.place_name}. Severity ${a.severity}.`)}>Read aloud</button>
            </article>
          ))}
          <p><Link to="/app/planner">Find alternative routes</Link> · <Link to="/app/emergency">Request assistance</Link></p>
        </section>
      </div>
      <section className="card" style={{ marginTop: "1rem" }}><h2>Resolved alerts</h2>
        {alerts.filter((a) => a.status === "resolved").length === 0 ? <p className="muted">None yet.</p> : alerts.filter((a) => a.status === "resolved").map((a) => <p key={a.id}>{a.title} at {a.place_name} (resolved {ago(a.resolved_at)})</p>)}</section>
      <section className="card" style={{ marginTop: "1rem" }}><h2>Notification centre</h2>
        {notes.length === 0 && <Empty title="No notifications">You're up to date.</Empty>}
        <ul>{notes.slice(0, 12).map((n) => <li key={n.id}><strong>{n.title}</strong> <span className="muted small">{ago(n.created_at)}</span>{n.body ? <> – {n.body}</> : null}</li>)}</ul>
        <div className="row"><button className="btn ghost sm" onClick={async () => { await api("/notifications/read", { method: "POST" }); load(); }}>Mark all read</button>
          <button className="btn ghost sm" onClick={() => v.speak(notes.slice(0, 4).map((n) => n.title).join(". ") || "No notifications.")}>Read aloud</button></div>
      </section>
    </Page>
  );
}

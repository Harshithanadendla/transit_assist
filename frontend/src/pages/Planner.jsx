import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bus, Footprints, Train, TrainFront, Volume2 } from "lucide-react";
import { api, getPosition } from "../lib/api";
import { useAuth, useJourney } from "../lib/context";
import { useVoice } from "../lib/voice";
import { Banner, Empty, Err, Evidence, Page } from "../components/ui";

const ICON = { walk: Footprints, bus: Bus, metro: TrainFront, train: Train };
const FILTERS = [["access", "Most accessible"], ["fast", "Fastest"], ["transfers", "Fewest transfers"], ["wheel", "Wheelchair-friendly"], ["stairs", "Avoid stairs"]];
const yn = (v) => ({ yes: ["b-ok", "Yes (reported)"], no: ["b-bad", "No concern-free access reported"], unknown: ["b-mute", "Unknown"] }[v]);

export default function Planner() {
  const { user } = useAuth(), v = useVoice(), J = useJourney(), nav = useNavigate();
  const [places, setPlaces] = useState([]), [from, setFrom] = useState(""), [to, setTo] = useState(""), [mode, setMode] = useState("any");
  const [transitConfigured, setTransitConfigured] = useState(null);
  const [useLoc, setUseLoc] = useState(false), [filter, setFilter] = useState(user.prefs.avoid_stairs ? "stairs" : "access");
  const [err, setErr] = useState(""), [busy, setBusy] = useState(false), [cmp, setCmp] = useState([]);
  useEffect(() => {
    api("/places").then(setPlaces).catch((e) => setErr(e.message));
    api("/transit/status").then((s) => setTransitConfigured(s.configured)).catch(() => setTransitConfigured(false));
  }, []);
  const search = async (e) => {
    e.preventDefault(); setErr(""); setBusy(true); setCmp([]);
    try {
      let position = null;
      if (useLoc) {
        v.speak("Using your location once to find the start of your route.", { quiet: true });
        position = await getPosition();
        if (!position) throw new Error("Couldn't get your location. Allow location access or choose a starting place.");
      }
      let r;
      if (transitConfigured && mode !== "walk") {
        const body = { destination: places.find((p) => p.id === to).name, mode };
        if (position) { body.origin_lat = position.lat; body.origin_lon = position.lon; }
        else body.origin = places.find((p) => p.id === from).name;
        r = await api("/transit/routes", { method: "POST", body });
      } else {
        const q = position ? `from_lat=${position.lat}&from_lon=${position.lon}` : `from_id=${from}`;
        r = await api(`/routes?${q}&to_id=${to}&mode=${mode}`);
      }
      if (!r.routes.length) { J.setPlan(null); throw new Error(r.message || "No routes were returned for those locations."); }
      J.setPlan(r); J.setSelected(0);
    } catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  const list = useMemo(() => {
    if (!J.plan) return [];
    let r = [...J.plan.routes];
    if (filter === "wheel") r = r.filter((x) => x.wheelchair === "yes");
    if (filter === "stairs") r = r.filter((x) => !x.step_free_concern);
    const by = { access: (a, b) => (b.accessibility_score ?? -1) - (a.accessibility_score ?? -1), fast: (a, b) => a.minutes - b.minutes, transfers: (a, b) => a.transfers - b.transfers }[filter] || ((a, b) => a.minutes - b.minutes);
    return r.sort(by);
  }, [J.plan, filter]);
  const speakRoute = (r) => v.speak(`${r.name}. About ${r.minutes} minutes${r.distance_km == null ? "" : `, ${r.distance_km} kilometers`}, ${r.transfers} transfers. ${r.accessibility_score == null ? "No known accessibility data." : `Accessibility score ${r.accessibility_score} out of 100, from ${r.data_coverage_pct} percent known data.`} ${r.obstacles.length ? "Known obstacles: " + r.obstacles.join(". ") : "No known obstacles."}`);
  const start = (r) => { J.start(r, J.plan.origin, J.plan.destination); v.speak(`Starting journey. ${r.legs[0].instruction}`); nav("/app/live"); };
  const chosen = J.plan && list[J.selected] ? J.selected : 0;
  return (
    <Page title="Smart journey planner" intro={J.plan?.source === "free_bengaluru_transit" ? "Bengaluru options from free community transit feeds. Times and accessibility details are labelled according to the source data." : "Routes are generated from the local sample place database. Scores use only known accessibility data; unknown items are shown as unknown."}>
      <form className="card" onSubmit={search}>
        <div className="grid g3">
          <div className="field"><label htmlFor="from">Starting location</label>
            <select id="from" value={from} onChange={(e) => setFrom(e.target.value)} disabled={useLoc} required={!useLoc}><option value="">Choose a place</option>{places.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
            <label className="check"><input type="checkbox" checked={useLoc} onChange={(e) => setUseLoc(e.target.checked)} /> Use my current location (asked once, only to find your start)</label></div>
          <div className="field"><label htmlFor="to">Destination</label><select id="to" value={to} onChange={(e) => setTo(e.target.value)} required><option value="">Choose a place</option>{places.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
          <div className="field"><label htmlFor="mode">Transport mode</label><select id="mode" value={mode} onChange={(e) => setMode(e.target.value)}><option value="any">Any</option><option value="bus">Bus</option><option value="metro">Metro</option><option value="train">Train</option><option value="walk">Walking only</option></select></div>
        </div>
        <button className="btn" disabled={busy}>{busy ? "Finding routes…" : "Find routes"}</button>
      </form>
      {transitConfigured === false && <Banner info>The free transit service is unavailable. Local sample routes do not include BMTC route numbers or Namma Metro line schedules.</Banner>}
      <Err msg={err} />
      {J.plan && (
        <section aria-live="polite" style={{ marginTop: "1rem" }}>
          <h2>Routes to {J.plan.destination.name}</h2>
          {J.plan.source === "free_bengaluru_transit" ? <Banner info>{J.plan.method} Sources: <a href="https://transitous.org/sources/" target="_blank" rel="noreferrer">Transitous data sources</a> · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap attribution</a>.</Banner> : <Banner info>{J.plan.method}</Banner>}
          {J.plan.warnings?.length > 0 && <Err msg={`Some transit data sources did not respond; results may be incomplete. ${J.plan.warnings.join(" ")}`} />}
          <div className="row" role="group" aria-label="Filter routes" style={{ margin: ".8rem 0" }}>
            {FILTERS.map(([k, l]) => <button key={k} className={`btn sm ${filter === k ? "" : "ghost"}`} aria-pressed={filter === k} onClick={() => { setFilter(k); J.setSelected(0); }}>{l}</button>)}
          </div>
          {list.length === 0 && <Empty title="No routes match">Try a different filter or destination. With limited demo data some filters can exclude every route.</Empty>}
          <div className="grid g2">
            {list.map((r, i) => (
              <article key={r.id} className="card" style={i === chosen ? { outline: "3px solid var(--primary)" } : null} aria-label={r.name}>
                <h3>{r.name}</h3>
                <div className="row"><span className="badge b-info">{r.minutes} min</span>{r.distance_km != null && <span className="badge b-info">{r.distance_km} km</span>}<span className="badge b-info">{r.transfers} transfer{r.transfers === 1 ? "" : "s"}</span></div>
                {r.walking_distance_meters != null && <p className="muted small">Walking distance: {r.walking_distance_meters >= 1000 ? `${(r.walking_distance_meters / 1000).toFixed(1)} km` : `${r.walking_distance_meters} m`}</p>}
                <p><strong>Accessibility score:</strong> {r.accessibility_score == null ? "Not available: no known data" : `${r.accessibility_score} / 100`}<br />
                  <span className="muted small">Based on {r.data_coverage_pct}% known data. Data age: {r.freshness}{r.oldest_data_days != null ? ` (oldest ${r.oldest_data_days} days)` : ""}.</span></p>
                <p><span className={`badge ${yn(r.wheelchair)[0]}`}>Wheelchair access: {r.wheelchair === "no" ? "concern reported" : r.wheelchair === "yes" ? "reported" : "unknown"}</span>{" "}
                  <span className={`badge ${yn(r.audio_navigation)[0]}`}>Audio announcements: {r.audio_navigation === "no" ? "not reported" : r.audio_navigation === "yes" ? "reported" : "unknown"}</span></p>
                {r.obstacles.length > 0 ? <ul>{r.obstacles.map((o) => <li key={o}>{o}</li>)}</ul> : <p className="muted small">No known obstacles (unknown items may still exist).</p>}
                <ol className="steps">{r.legs.map((l, k) => { const I = ICON[l.type] || Train; const transitLabel = l.type === "metro" ? "Metro line" : l.type === "bus" ? "Bus route" : "Train"; return <li key={k}><I size={20} aria-hidden /> <div>{l.instruction} <span className="muted small">({l.minutes} min)</span>{l.transit && <><span className="muted small" style={{ display: "block" }}>{l.transit.route_number ? `${transitLabel} ${l.transit.route_number} · ` : ""}{l.transit.board_stop} to {l.transit.alight_stop}{l.transit.departure_time ? ` · ${l.transit.real_time ? "Live" : "Scheduled"} departure ${l.transit.departure_time}` : ""}{l.transit.arrival_time ? ` · ${l.transit.real_time ? "Live" : "Scheduled"} arrival ${l.transit.arrival_time}` : ""}{l.transit.platform ? ` · Platform ${l.transit.platform} (feed)` : ""}{l.transit.stop_count != null ? ` · ${l.transit.stop_count} stops` : ""}{l.transit.agency ? ` · ${l.transit.agency}` : ""}</span>{l.transit.intermediate_stops?.length > 0 && <details><summary className="small">Intermediate stops ({l.transit.intermediate_stops.length})</summary><ol>{l.transit.intermediate_stops.map((stop, stopIndex) => <li key={`${stop}-${stopIndex}`}>{stop}</li>)}</ol></details>}</>}</div></li>; })}</ol>
                <details><summary>Facility data used</summary>
                  <div className="tablewrap"><table><thead><tr><th>Place</th><th>Facility</th><th>Status</th><th>Evidence</th></tr></thead><tbody>
                    {r.facility_items.map((f, k) => <tr key={k}><td>{f.place}</td><td>{f.label}</td><td>{f.value}</td><td><Evidence v={f.evidence} /></td></tr>)}</tbody></table></div></details>
                <div className="row" style={{ marginTop: ".6rem" }}>
                  <button className="btn" onClick={() => start(r)}>Start journey</button>
                  <button className="btn ghost" onClick={() => speakRoute(r)}><Volume2 size={16} aria-hidden /> Read aloud</button>
                  <label className="check" style={{ margin: 0 }}><input type="checkbox" checked={cmp.includes(r.id)} onChange={(e) => setCmp(e.target.checked ? [...cmp, r.id].slice(-3) : cmp.filter((x) => x !== r.id))} /> Compare</label>
                </div>
              </article>
            ))}
          </div>
          {cmp.length >= 2 && (
            <section className="card" style={{ marginTop: "1rem" }} aria-label="Route comparison"><h3>Comparison</h3>
              <div className="tablewrap"><table><thead><tr><th>Route</th><th>Time</th><th>Transfers</th><th>Score</th><th>Obstacles</th><th>Wheelchair</th></tr></thead><tbody>
                {J.plan.routes.filter((r) => cmp.includes(r.id)).map((r) => <tr key={r.id}><td>{r.name}</td><td>{r.minutes} min</td><td>{r.transfers}</td><td>{r.accessibility_score ?? "n/a"}</td><td>{r.obstacles.length}</td><td>{r.wheelchair}</td></tr>)}</tbody></table></div></section>
          )}
        </section>
      )}
    </Page>
  );
}

import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend } from "recharts";
import { api, ago } from "../lib/api";
import { Banner, Err, Page, Sev } from "../components/ui";

const COLORS = ["#1d4ed8", "#0f766e", "#b45309", "#7c3aed", "#991b1b", "#0b1f4b"];
const STATUSES = ["Submitted", "Under Review", "Verified", "Resolved"];
const KEYS = [["elevator", "Elevator"], ["step_free_entrance", "Step-free entrance"], ["ramp", "Ramp"], ["tactile_paving", "Tactile paving"], ["audio_announcements", "Audio announcements"], ["accessible_toilet", "Accessible toilet"]];

export default function Admin() {
  const [s, setS] = useState(null), [reports, setReports] = useState([]), [users, setUsers] = useState([]), [places, setPlaces] = useState([]), [err, setErr] = useState(""), [msg, setMsg] = useState("");
  const [sel, setSel] = useState(""), [fac, setFac] = useState([]), [np, setNp] = useState({ id: "", name: "", type: "bus", lat: "", lon: "" });
  const load = () => Promise.all([api("/admin/stats"), api("/admin/reports"), api("/admin/users"), api("/places")]).then(([a, b, c, d]) => { setS(a); setReports(b); setUsers(c); setPlaces(d); }).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);
  const setStatus = async (r, status, note) => { await api(`/admin/reports/${r.id}`, { method: "PATCH", body: { status, admin_note: note ?? r.admin_note } }); load(); };
  const pick = (id) => { setSel(id); setFac(KEYS.map(([k, l]) => places.find((p) => p.id === id)?.facilities.find((f) => f.key === k) || { key: k, label: l, value: "unknown", evidence: "unknown" })); };
  const savePlace = async (body) => { setErr(""); setMsg(""); try { await api("/admin/places", { method: "POST", body }); setMsg("Location saved."); load(); } catch (e) { setErr(e.message); } };
  const saveFac = () => { const p = places.find((x) => x.id === sel); savePlace({ id: p.id, name: p.name, type: p.type, lat: p.lat, lon: p.lon, lines: p.lines, facilities: fac }); };
  if (!s) return <Page title="Admin dashboard"><Err msg={err} /></Page>;
  return (
    <Page title="Admin dashboard" intro="Review reports, manage locations and monitor barriers.">
      <Err msg={err} />{msg && <p role="status" style={{ fontWeight: 700 }}>{msg}</p>}
      <div className="grid g4">{[["Registered users", s.users], ["Journeys", s.journeys], ["Unresolved reports", s.unresolved], ["Resolved reports", s.resolved]].map(([l, n]) => <div className="card" key={l}><div className="stat">{n}</div>{l}</div>)}</div>
      <div className="grid g2" style={{ margin: "1rem 0" }}>
        <section className="card" aria-label="Reports by category"><h2>Reports by category</h2>
          <div role="img" aria-label={s.by_category.map((c) => `${c.name}: ${c.value}`).join(", ")} style={{ height: 240 }}><ResponsiveContainer><BarChart data={s.by_category} layout="vertical" margin={{ left: 60 }}><CartesianGrid strokeDasharray="3 3" /><XAxis type="number" allowDecimals={false} /><YAxis type="category" dataKey="name" width={130} tick={{ fontSize: 12 }} /><Tooltip /><Bar dataKey="value" fill="#1d4ed8" /></BarChart></ResponsiveContainer></div></section>
        <section className="card" aria-label="Resolved versus unresolved"><h2>Report status</h2>
          <div role="img" aria-label={s.by_status.map((c) => `${c.name}: ${c.value}`).join(", ")} style={{ height: 240 }}><ResponsiveContainer><PieChart><Pie data={s.by_status} dataKey="value" nameKey="name" label>{s.by_status.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}</Pie><Legend /><Tooltip /></PieChart></ResponsiveContainer></div></section>
        <section className="card"><h2>Reports by location</h2><ul>{s.by_location.map((l) => <li key={l.name}>{l.name}: <strong>{l.value}</strong></li>)}</ul></section>
        <section className="card"><h2>Most reported barriers</h2><ol>{s.by_category.slice(0, 5).map((l) => <li key={l.name}>{l.name} ({l.value})</li>)}</ol></section>
      </div>
      <section className="card" aria-label="Review reports"><h2>Review reports</h2>
        <div className="tablewrap"><table><thead><tr><th>#</th><th>Report</th><th>Reporter</th><th>Status</th><th>Admin note</th></tr></thead><tbody>
          {reports.map((r) => <tr key={r.id}><td>{r.id}</td><td><strong>{r.category}</strong> <Sev v={r.severity} /><br />{r.location}: {r.description}{r.image && <><br /><a href={`/uploads/${r.image}`} target="_blank" rel="noreferrer">View photo</a></>}<br /><span className="muted small">{ago(r.created_at)}</span></td><td>{r.reporter}</td>
            <td><label className="sr-only" htmlFor={`s${r.id}`}>Status for report {r.id}</label><select id={`s${r.id}`} value={r.status} onChange={(e) => setStatus(r, e.target.value)}>{STATUSES.map((x) => <option key={x}>{x}</option>)}</select></td>
            <td><label className="sr-only" htmlFor={`n${r.id}`}>Note for report {r.id}</label><input id={`n${r.id}`} defaultValue={r.admin_note || ""} onBlur={(e) => e.target.value !== (r.admin_note || "") && setStatus(r, r.status, e.target.value)} placeholder="Add note" /></td></tr>)}</tbody></table></div></section>
      <div className="grid g2" style={{ marginTop: "1rem" }}>
        <section className="card"><h2>Manage accessibility data</h2>
          <Banner info>Set evidence to “verified” only after a human has checked the facility.</Banner>
          <div className="field"><label htmlFor="ls">Location</label><select id="ls" value={sel} onChange={(e) => pick(e.target.value)}><option value="">Choose a location</option>{places.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
          {sel && <>{fac.map((f, i) => <div className="row" key={f.key} style={{ marginBottom: 6 }}><span style={{ width: 170 }}>{f.label}</span>
            <label className="sr-only" htmlFor={`v${i}`}>{f.label} value</label><select id={`v${i}`} style={{ width: "auto" }} value={f.value} onChange={(e) => setFac(fac.map((x, j) => j === i ? { ...x, value: e.target.value, evidence: e.target.value === "unknown" ? "unknown" : x.evidence === "unknown" ? "reported" : x.evidence } : x))}><option>yes</option><option>no</option><option>unknown</option></select>
            <label className="sr-only" htmlFor={`e${i}`}>{f.label} evidence</label><select id={`e${i}`} style={{ width: "auto" }} value={f.evidence} onChange={(e) => setFac(fac.map((x, j) => j === i ? { ...x, evidence: e.target.value } : x))}><option>verified</option><option>reported</option><option>unknown</option></select></div>)}
            <button className="btn" onClick={saveFac}>Save facility data</button></>}
          <h3 style={{ marginTop: "1rem" }}>Add a location</h3>
          <form onSubmit={(e) => { e.preventDefault(); savePlace({ ...np, lat: +np.lat, lon: +np.lon, lines: [], facilities: [] }); }} className="grid g2">
            <div className="field"><label htmlFor="ni">ID (lowercase-with-hyphens)</label><input id="ni" value={np.id} onChange={(e) => setNp({ ...np, id: e.target.value })} required /></div>
            <div className="field"><label htmlFor="nn">Name</label><input id="nn" value={np.name} onChange={(e) => setNp({ ...np, name: e.target.value })} required /></div>
            <div className="field"><label htmlFor="nt">Type</label><select id="nt" value={np.type} onChange={(e) => setNp({ ...np, type: e.target.value })}><option value="bus">Bus stop</option><option value="metro">Metro</option><option value="rail">Rail</option><option value="poi">Place</option></select></div>
            <div className="field"><label htmlFor="la">Latitude</label><input id="la" type="number" step="any" value={np.lat} onChange={(e) => setNp({ ...np, lat: e.target.value })} required /></div>
            <div className="field"><label htmlFor="lo">Longitude</label><input id="lo" type="number" step="any" value={np.lon} onChange={(e) => setNp({ ...np, lon: e.target.value })} required /></div>
            <div style={{ alignSelf: "end" }}><button className="btn">Add location</button></div>
          </form></section>
        <section className="card"><h2>Registered users</h2><div className="tablewrap"><table><thead><tr><th>Name</th><th>Email</th><th>Role</th></tr></thead><tbody>{users.map((u) => <tr key={u.id}><td>{u.name}</td><td>{u.email}</td><td>{u.role}</td></tr>)}</tbody></table></div>
          <p className="muted small">Add simulated disruptions from the Disruption alerts page (administrators can also mark them resolved).</p></section>
      </div>
    </Page>
  );
}

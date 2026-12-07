import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api, ago } from "../lib/api";
import { Banner, Empty, Err, Page, Sev, Simulated } from "../components/ui";

const CATS = ["Broken ramp", "Blocked footpath", "Non-functional elevator", "Inaccessible bus stop", "Unsafe boarding conditions", "Missing audio announcements", "Incorrect location data", "Other barrier"];
const ST = { Submitted: "b-info", "Under Review": "b-warn", Verified: "b-ok", Resolved: "b-ok" };
const local = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);

export default function Reports() {
  const [sp] = useSearchParams();
  const [list, setList] = useState([]), [places, setPlaces] = useState([]), [err, setErr] = useState(""), [msg, setMsg] = useState(""), [busy, setBusy] = useState(false);
  const [f, setF] = useState({ category: CATS[0], location: "", place_id: sp.get("place") || "", description: "", severity: "medium", occurred_at: local() });
  const [img, setImg] = useState(null), [e, setE] = useState({});
  const load = () => api("/reports").then(setList).catch((x) => setErr(x.message));
  useEffect(() => { load(); api("/places").then((p) => { setPlaces(p); const sel = p.find((x) => x.id === sp.get("place")); if (sel) setF((o) => ({ ...o, location: sel.name, category: "Incorrect location data" })); }); if (sp.get("new")) setTimeout(() => document.getElementById("cat")?.focus(), 200); }, []);
  const submit = async (ev) => {
    ev.preventDefault(); setErr(""); setMsg("");
    const er = {};
    if (!f.location.trim()) er.location = "Enter where the problem is.";
    if (f.description.trim().length < 5) er.description = "Describe the problem in at least 5 characters.";
    if (img && img.size > 5 * 1024 * 1024) er.img = "Image is larger than 5 MB.";
    setE(er); if (Object.keys(er).length) return;
    setBusy(true);
    try {
      const fd = new FormData(); Object.entries(f).forEach(([k, v]) => fd.append(k, v)); if (img) fd.append("image", img);
      const r = await api("/reports", { method: "POST", form: fd });
      setMsg(`Report #${r.id} submitted. Status: Submitted. It will be reviewed by an administrator.`);
      setF({ ...f, description: "", location: "", place_id: "" }); setImg(null); document.getElementById("imgf").value = ""; load();
    } catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  return (
    <Page title="Accessibility reports" intro="Report barriers so they can be reviewed. Reports are never marked verified or resolved automatically.">
      <form className="card" onSubmit={submit} noValidate>
        <div className="grid g2">
          <div className="field"><label htmlFor="cat">Issue category</label><select id="cat" value={f.category} onChange={(x) => setF({ ...f, category: x.target.value })}>{CATS.map((c) => <option key={c}>{c}</option>)}</select></div>
          <div className="field"><label htmlFor="loc">Location</label><input id="loc" list="pl" value={f.location} onChange={(x) => setF({ ...f, location: x.target.value, place_id: places.find((p) => p.name === x.target.value)?.id || "" })} aria-invalid={!!e.location} />
            <datalist id="pl">{places.map((p) => <option key={p.id} value={p.name} />)}</datalist>{e.location && <p className="err">{e.location}</p>}</div>
        </div>
        <div className="field"><label htmlFor="desc">Description</label><textarea id="desc" rows="3" maxLength="2000" value={f.description} onChange={(x) => setF({ ...f, description: x.target.value })} aria-invalid={!!e.description} />{e.description && <p className="err">{e.description}</p>}</div>
        <div className="grid g3">
          <div className="field"><label htmlFor="sev">Severity</label><select id="sev" value={f.severity} onChange={(x) => setF({ ...f, severity: x.target.value })}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></div>
          <div className="field"><label htmlFor="when">Date and time</label><input id="when" type="datetime-local" value={f.occurred_at} onChange={(x) => setF({ ...f, occurred_at: x.target.value })} /></div>
          <div className="field"><label htmlFor="imgf">Photo (optional)</label><input id="imgf" type="file" accept="image/*" onChange={(x) => setImg(x.target.files[0] || null)} />{e.img && <p className="err">{e.img}</p>}</div>
        </div>
        <Err msg={err} />{msg && <p role="status" style={{ fontWeight: 700, color: "var(--ok)" }}>{msg}</p>}
        <button className="btn" disabled={busy}>{busy ? "Submitting…" : "Submit report"}</button>
      </form>
      <h2 style={{ marginTop: "1.5rem" }}>Your report history</h2>
      {list.length === 0 ? <Empty title="No reports yet">Reports you submit will appear here with their status.</Empty> : (
        <div className="card tablewrap"><table><thead><tr><th>#</th><th>Category</th><th>Location</th><th>Severity</th><th>Status</th><th>Submitted</th></tr></thead><tbody>
          {list.map((r) => <tr key={r.id}><td>{r.id}</td><td>{r.category}{r.simulated ? <> <Simulated children="Sample" /></> : null}<br /><span className="muted small">{r.description}</span>{r.image && <><br /><a href={`/uploads/${r.image}`} target="_blank" rel="noreferrer">View photo</a></>}</td><td>{r.location}</td><td><Sev v={r.severity} /></td><td><span className={`badge ${ST[r.status]}`}>{r.status}</span>{r.admin_note && <p className="small">{r.admin_note}</p>}</td><td>{ago(r.created_at)}</td></tr>)}</tbody></table></div>
      )}
    </Page>
  );
}

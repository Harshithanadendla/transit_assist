import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import { useVoice } from "../lib/voice";
import { Banner, Err, Page, Sev, Simulated } from "../components/ui";

export default function Scanner() {
  const [file, setFile] = useState(null), [url, setUrl] = useState(""), [res, setRes] = useState(null), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const v = useVoice();
  useEffect(() => () => url && URL.revokeObjectURL(url), [url]);
  const pick = (e) => { const f = e.target.files[0]; setRes(null); setErr(""); if (!f) return; if (!f.type.startsWith("image/")) return setErr("Choose an image file."); if (f.size > 5 * 1024 * 1024) return setErr("Image is larger than 5 MB."); setFile(f); setUrl(URL.createObjectURL(f)); };
  const scan = async () => {
    setBusy(true); setErr("");
    try { const fd = new FormData(); fd.append("image", file); const r = await api("/scan", { method: "POST", form: fd }); setRes(r);
      v.speak(`Scan finished. ${r.simulated ? "This is a simulated demo analysis. " : ""}${r.findings.length} possible finding${r.findings.length === 1 ? "" : "s"}. ${r.findings.map((f) => f.label + ", " + f.severity + " severity").join(". ")}. This cannot certify that a place is safe.`, { quiet: true });
    } catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  return (
    <Page title="Accessibility scanner" intro="Upload or capture a photo of a footpath, ramp, stairs, stop or entrance to get possible barrier observations.">
      <Banner>A photo cannot certify that a place is safe or accessible. Use results as a prompt for a human check, and report problems so they can be reviewed.</Banner>
      <section className="card" style={{ margin: "1rem 0" }}>
        <div className="field"><label htmlFor="img">Photo (JPG, PNG or WebP, up to 5 MB)</label><input id="img" type="file" accept="image/*" capture="environment" onChange={pick} /></div>
        <Err msg={err} />
        <button className="btn" disabled={!file || busy} onClick={scan}>{busy ? "Analysing…" : "Analyse photo"}</button>
      </section>
      {url && (
        <div className="grid g2">
          <section className="card"><h2>Your photo</h2><img src={url} alt="Uploaded photo to analyse" style={{ maxWidth: "100%", borderRadius: 10 }} /></section>
          {res && (
            <section className="card" aria-live="polite"><h2>Report</h2>
              <p>{res.simulated ? <Simulated children="Demo analysis (simulated)" /> : <span className="badge b-info">Model: {res.mode}</span>}</p>
              <p>{res.note}</p>
              {res.quality.notes.map((n) => <p key={n} className="err">{n}</p>)}
              <p className="muted small">Image: {res.quality.width}×{res.quality.height}px, brightness {res.quality.brightness}/255 (measured).</p>
              {res.findings.map((f, i) => (
                <article key={i} className="card" style={{ marginBottom: ".6rem" }}><h3>{f.label}</h3>
                  <Sev v={f.severity} /> {f.confidence != null && <span className="badge b-mute">Confidence {Math.round(f.confidence * 100)}%</span>}
                  <p>{f.observation}</p><p><strong>Recommended action:</strong> {f.action}</p></article>
              ))}
              <p className="muted small">{res.disclaimer}</p>
              <Link className="btn" to="/app/reports?new=1">Report a barrier</Link>
            </section>
          )}
        </div>
      )}
    </Page>
  );
}

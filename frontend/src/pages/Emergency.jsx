import { useState } from "react";
import { Link } from "react-router-dom";
import { Phone, Siren } from "lucide-react";
import { api, getPosition } from "../lib/api";
import { useAuth } from "../lib/context";
import { useVoice } from "../lib/voice";
import Modal from "../components/Modal";
import { Banner, Err, Page } from "../components/ui";

export default function Emergency() {
  const { user } = useAuth(), v = useVoice();
  const [confirm, setConfirm] = useState(false), [share, setShare] = useState(false), [note, setNote] = useState("");
  const [sent, setSent] = useState(null), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true); setErr("");
    try {
      let pos = null;
      if (share) { pos = await getPosition(); if (!pos) setErr("Location could not be read, so the request was sent without it."); }
      const r = await api("/emergency", { method: "POST", body: { note, share_location: !!pos, lat: pos?.lat, lon: pos?.lon } });
      setSent({ ...r, shared: !!pos }); setConfirm(false);
      v.speak(`Your assistance request was recorded${pos ? " with your location" : ""}. No emergency service has been contacted automatically. If you are in danger, call your local emergency number now. You can cancel this request on screen or say cancel.`);
    } catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  const cancel = async () => { await api(`/emergency/${sent.id}/cancel`, { method: "POST" }); setSent(null); v.speak("Request cancelled."); };
  return (
    <Page title="Emergency assistance" intro="Request human assistance. You will be asked to confirm first.">
      <Banner>This system does not contact emergency services automatically because no verified integration is connected. If you are in immediate danger, call your local emergency number (for example 112 in India) from your phone.</Banner>
      <div className="grid g2" style={{ marginTop: "1rem" }}>
        <section className="card"><h2>Request assistance</h2>
          <div className="field"><label htmlFor="en">What help do you need? (optional)</label><textarea id="en" rows="3" maxLength="300" value={note} onChange={(e) => setNote(e.target.value)} /></div>
          <button className="btn danger" style={{ fontSize: "1.2rem", minHeight: 64, width: "100%" }} onClick={() => { setConfirm(true); v.speak("Please confirm your assistance request. Choose Send request, or Cancel.", { quiet: true }); }}><Siren aria-hidden /> Request human assistance</button>
          <Err msg={err} />
          {sent && (
            <div role="status" style={{ marginTop: "1rem" }}>
              <p><strong>Request #{sent.id} recorded.</strong> {sent.message}</p>
              <p>{sent.shared ? "Your location was shared." : "Your location was not shared."}</p>
              <button className="btn" onClick={cancel}>Cancel this request</button>
            </div>
          )}
        </section>
        <section className="card"><h2>Emergency contacts</h2>
          {user.contacts.length === 0 && <p className="muted">No contacts yet. <Link to="/app/profile">Add contacts</Link></p>}
          <ul>{user.contacts.map((c, i) => <li key={i}><Phone size={14} aria-hidden /> {c.name}: <a href={`tel:${c.phone.replace(/\s/g, "")}`}>{c.phone}</a></li>)}</ul>
          <button className="btn ghost" onClick={() => v.speak("Emergency help. Press the red Request human assistance button, then confirm. If you are in danger, call your local emergency number. By voice, say call for assistance, then say yes to confirm.")}>Hear instructions</button>
        </section>
      </div>
      {confirm && (
        <Modal title="Send assistance request?" onClose={() => setConfirm(false)}>
          <p>This records a request for human assistance in this system.</p>
          <label className="check"><input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} /> Share my current location with this request (your browser will ask permission)</label>
          <div className="row" style={{ marginTop: "1rem" }}>
            <button className="btn danger" disabled={busy} onClick={send}>{busy ? "Sending…" : "Send request"}</button>
            <button className="btn ghost" onClick={() => setConfirm(false)}>Cancel</button>
          </div>
        </Modal>
      )}
    </Page>
  );
}

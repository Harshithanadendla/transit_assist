import { useState } from "react";
import { api } from "../lib/api";
import { useA11y, useAuth } from "../lib/context";
import { Err, Page } from "../components/ui";
import { NeedsPicker, PrefsPicker } from "../components/PrefsForm";

export function Profile() {
  const { user, setUser } = useAuth();
  const [name, setName] = useState(user.name), [needs, setNeeds] = useState(user.needs), [prefs, setPrefs] = useState(user.prefs);
  const [contacts, setContacts] = useState(user.contacts.length ? user.contacts : [{ name: "", phone: "" }]);
  const [msg, setMsg] = useState(""), [err, setErr] = useState("");
  const a11y = useA11y();
  const save = async (e) => {
    e.preventDefault(); setErr(""); setMsg("");
    try {
      const u = await api("/profile", { method: "PUT", body: { name, needs, prefs, contacts: contacts.filter((c) => c.name) } });
      setUser(u); a11y.set({ contrast: !!u.prefs.high_contrast, scale: u.prefs.large_text ? Math.max(a11y.scale, 1.25) : a11y.scale });
      setMsg("Profile saved.");
    } catch (x) { setErr(x.message); }
  };
  return (
    <Page title="Accessibility profile" intro="Choose what applies to you. You can change this at any time. Nothing is assumed from a category alone.">
      <form className="card" onSubmit={save}>
        <div className="field"><label htmlFor="n">Full name</label><input id="n" value={name} onChange={(e) => setName(e.target.value)} /></div>
        <NeedsPicker needs={needs} onChange={setNeeds} />
        <PrefsPicker prefs={prefs} onChange={setPrefs} />
        <fieldset><legend>Emergency contacts (up to 5)</legend>
          {contacts.map((c, i) => (
            <div className="grid g2" key={i}>
              <div className="field"><label htmlFor={`cn${i}`}>Contact name</label><input id={`cn${i}`} value={c.name} onChange={(e) => setContacts(contacts.map((x, j) => j === i ? { ...x, name: e.target.value } : x))} /></div>
              <div className="field"><label htmlFor={`cp${i}`}>Phone</label><input id={`cp${i}`} value={c.phone} onChange={(e) => setContacts(contacts.map((x, j) => j === i ? { ...x, phone: e.target.value } : x))} /></div>
            </div>
          ))}
          {contacts.length < 5 && <button type="button" className="btn ghost sm" onClick={() => setContacts([...contacts, { name: "", phone: "" }])}>Add contact</button>}
        </fieldset>
        <Err msg={err} />{msg && <p role="status" style={{ fontWeight: 700, color: "var(--ok)" }}>{msg}</p>}
        <button className="btn">Save profile</button>
      </form>
    </Page>
  );
}

export function Settings() {
  const { user } = useAuth(), a = useA11y();
  const [perm, setPerm] = useState(typeof Notification !== "undefined" ? Notification.permission : "unsupported");
  const ask = async () => { if (typeof Notification !== "undefined") setPerm(await Notification.requestPermission()); };
  return (
    <Page title="Settings" intro="Display and device settings are stored in this browser. Travel preferences live in your accessibility profile.">
      <div className="grid g2">
        <section className="card"><h2>Display</h2>
          <label className="check"><input type="checkbox" checked={a.contrast} onChange={(e) => a.set({ contrast: e.target.checked })} /> High contrast</label>
          <label className="check"><input type="checkbox" checked={a.reduce} onChange={(e) => a.set({ reduce: e.target.checked })} /> Reduce animations</label>
          <label className="check"><input type="checkbox" checked={a.sr} onChange={(e) => a.set({ sr: e.target.checked })} /> Screen-reader mode (announces page changes)</label>
          <div className="field"><label htmlFor="sc">Text size: {Math.round(a.scale * 100)}%</label><input id="sc" type="range" min="0.8" max="1.6" step="0.1" value={a.scale} onChange={(e) => a.set({ scale: +e.target.value })} /></div>
        </section>
        <section className="card"><h2>Notifications</h2>
          <p>Browser notifications: <strong>{perm}</strong></p>
          {perm === "default" && <button className="btn" onClick={ask}>Allow browser notifications</button>}
          {perm === "denied" && <p className="muted">Blocked. Change this in your browser's site settings.</p>}
          <p className="muted small">Audio and visual notification choices are in your accessibility profile.</p>
        </section>
        <section className="card"><h2>Account</h2><p>{user.name}<br />{user.email}<br />Role: {user.role}</p>
          <p className="muted small">Demo build: sessions are kept in this browser; passwords are stored only as bcrypt hashes.</p></section>
      </div>
    </Page>
  );
}

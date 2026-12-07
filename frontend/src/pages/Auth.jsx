import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import { useA11y, useAuth } from "../lib/context";
import { Banner, Err } from "../components/ui";
import { NeedsPicker, PrefsPicker, suggest } from "../components/PrefsForm";

const Shell = ({ title, children }) => (
  <main style={{ maxWidth: 560, margin: "2rem auto", padding: "0 1rem" }}>
    <p><Link to="/">← Back to home</Link></p>
    <div className="card"><h1 tabIndex={-1} id="page-title">{title}</h1>{children}</div>
  </main>
);
const Field = ({ id, label, error, ...p }) => (
  <div className="field"><label htmlFor={id}>{label}</label><input id={id} aria-invalid={!!error} aria-describedby={error ? id + "-e" : undefined} {...p} />{error && <p className="err" id={id + "-e"}>{error}</p>}</div>
);

function applyPrefs(a11y, p) { a11y.set({ contrast: !!p.high_contrast || a11y.contrast, scale: p.large_text ? Math.max(a11y.scale, 1.25) : a11y.scale }); }

export function Login() {
  const { login } = useAuth(), nav = useNavigate(), a11y = useA11y();
  const [f, setF] = useState({ email: "", password: "", remember: false });
  const [e, setE] = useState({}), [busy, setBusy] = useState(false);
  const submit = async (ev) => {
    ev.preventDefault();
    const er = {};
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email)) er.email = "Enter a valid email address.";
    if (!f.password) er.password = "Enter your password.";
    setE(er); if (Object.keys(er).length) return;
    setBusy(true);
    try { const u = await login(f.email, f.password, f.remember); applyPrefs(a11y, u.prefs); nav("/app"); } catch (x) { setE({ form: x.message }); } finally { setBusy(false); }
  };
  return (
    <Shell title="Log in">
      <form onSubmit={submit} noValidate>
        <Err msg={e.form} />
        <Field id="email" label="Email" type="email" autoComplete="email" value={f.email} onChange={(x) => setF({ ...f, email: x.target.value })} error={e.email} />
        <Field id="pw" label="Password" type="password" autoComplete="current-password" value={f.password} onChange={(x) => setF({ ...f, password: x.target.value })} error={e.password} />
        <label className="check"><input type="checkbox" checked={f.remember} onChange={(x) => setF({ ...f, remember: x.target.checked })} /> Remember me</label>
        <div className="row"><button className="btn" disabled={busy}>{busy ? "Logging in…" : "Log in"}</button><Link to="/forgot">Forgot password?</Link><Link to="/register">Create account</Link></div>
      </form>
      <hr style={{ margin: "1.2rem 0" }} />
      <Banner info><strong>Demo accounts:</strong> demo@accessaid.test / Demo@1234 (traveller) and admin@accessaid.test / Admin@1234 (administrator).</Banner>
    </Shell>
  );
}

export function Register() {
  const { register } = useAuth(), nav = useNavigate(), a11y = useA11y();
  const [f, setF] = useState({ name: "", email: "", password: "", confirm: "" });
  const [needs, setNeeds] = useState([]), [prefs, setPrefs] = useState({ speech_rate: 1, language: "en-IN", vibration: true, audio_notifications: true, visual_notifications: true });
  const [e, setE] = useState({}), [busy, setBusy] = useState(false);
  const submit = async (ev) => {
    ev.preventDefault();
    const er = {};
    if (f.name.trim().length < 2) er.name = "Enter your full name.";
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email)) er.email = "Enter a valid email address.";
    if (f.password.length < 8 || !/[A-Za-z]/.test(f.password) || !/\d/.test(f.password)) er.password = "Use at least 8 characters with a letter and a number.";
    if (f.confirm !== f.password) er.confirm = "Passwords do not match.";
    setE(er); if (Object.keys(er).length) return;
    setBusy(true);
    try { const u = await register({ name: f.name, email: f.email, password: f.password, needs, prefs }); applyPrefs(a11y, u.prefs); nav("/app"); } catch (x) { setE({ form: x.message }); } finally { setBusy(false); }
  };
  return (
    <Shell title="Create your account">
      <form onSubmit={submit} noValidate>
        <Err msg={e.form} />
        <Field id="name" label="Full name" autoComplete="name" value={f.name} onChange={(x) => setF({ ...f, name: x.target.value })} error={e.name} />
        <Field id="email" label="Email" type="email" autoComplete="email" value={f.email} onChange={(x) => setF({ ...f, email: x.target.value })} error={e.email} />
        <Field id="pw" label="Password" type="password" autoComplete="new-password" value={f.password} onChange={(x) => setF({ ...f, password: x.target.value })} error={e.password} />
        <Field id="pw2" label="Confirm password" type="password" autoComplete="new-password" value={f.confirm} onChange={(x) => setF({ ...f, confirm: x.target.value })} error={e.confirm} />
        <h2>Accessibility requirements</h2>
        <NeedsPicker needs={needs} onChange={(n) => { setNeeds(n); setPrefs((p) => suggest(n, p)); }} />
        <PrefsPicker prefs={prefs} onChange={setPrefs} />
        <button className="btn" disabled={busy}>{busy ? "Creating…" : "Create account"}</button> <Link to="/login">I already have an account</Link>
      </form>
    </Shell>
  );
}

export function Forgot() {
  const [email, setEmail] = useState(""), [code, setCode] = useState(""), [pw, setPw] = useState("");
  const [msg, setMsg] = useState(""), [err, setErr] = useState(""), [step, setStep] = useState(1);
  const go = async (fn) => { setErr(""); setMsg(""); try { await fn(); } catch (x) { setErr(x.message); } };
  return (
    <Shell title="Reset password">
      <Banner info>Demo mode: no email service is connected. The reset code is printed in the backend terminal.</Banner>
      <Err msg={err} />{msg && <p role="status" style={{ fontWeight: 700 }}>{msg}</p>}
      {step === 1 ? (
        <form onSubmit={(e) => { e.preventDefault(); go(async () => { const r = await api("/auth/forgot", { method: "POST", body: { email } }); setMsg(r.message); setStep(2); }); }}>
          <Field id="fe" label="Email" type="email" value={email} onChange={(x) => setEmail(x.target.value)} required />
          <button className="btn">Get reset code</button>
        </form>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); go(async () => { const r = await api("/auth/reset", { method: "POST", body: { token: code, password: pw } }); setMsg(r.message); }); }}>
          <Field id="fc" label="Reset code" value={code} onChange={(x) => setCode(x.target.value)} required />
          <Field id="fp" label="New password" type="password" value={pw} onChange={(x) => setPw(x.target.value)} required />
          <button className="btn">Set new password</button>
        </form>
      )}
      <p><Link to="/login">Back to log in</Link></p>
    </Shell>
  );
}

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bell, Camera, Map, Mic, Route, ShieldCheck, Siren } from "lucide-react";
import { useA11y } from "../lib/context";

const F = [
  [Mic, "ACCESS VOICE", "Hands-free control with speech recognition and spoken replies, with a typed fallback."],
  [Route, "Accessibility-aware routes", "Compare routes by known step-free access. Unknown data is labelled, never guessed."],
  [Bell, "Disruption recovery", "When an elevator or stop is out, see which journeys are affected and the alternatives."],
  [Camera, "Barrier scanner", "Photograph a ramp or footpath for a prompt to report it. It never certifies safety."],
  [Map, "Accessibility map", "Stations, stops and reports on OpenStreetMap, with verified, reported and unknown status."],
  [Siren, "Emergency help", "Two-step confirmation, optional location sharing and a cancel option."],
];
const Count = ({ to, suffix = "" }) => {
  const [n, setN] = useState(0), { reduce } = useA11y();
  useEffect(() => {
    if (reduce || matchMedia("(prefers-reduced-motion: reduce)").matches) return setN(to);
    let i = 0; const id = setInterval(() => { i += Math.ceil(to / 30); if (i >= to) { i = to; clearInterval(id); } setN(i); }, 40);
    return () => clearInterval(id);
  }, [to, reduce]);
  return <>{n}{suffix}</>;
};

export default function Landing() {
  return (
    <div>
      <a className="skip" href="#content">Skip to main content</a>
      <header className="nav-top">
        <strong style={{ fontFamily: "Fraunces,serif" }}>Smart Accessible Public Transport Assistance System</strong>
        <nav aria-label="Primary" className="row">
          <a href="#features">Features</a><a href="#how">How it works</a>
          <Link className="btn sm teal" to="/login">Log in</Link>
        </nav>
      </header>
      <main id="content">
        <section className="hero" aria-labelledby="h">
          <div className="wrap">
            <h1 id="h">Travel without barriers. Move with confidence.</h1>
            <p>AI-assisted inclusive transport help that supports people to travel independently, safely and confidently. Built for blind and low-vision travellers first, and for everyone's different needs.</p>
            <div className="row" style={{ marginTop: "1.5rem" }}>
              <Link className="btn teal" to="/register">Plan your journey</Link>
              <a className="btn ghost" style={{ color: "#fff", borderColor: "#fff" }} href="#features">Explore features</a>
            </div>
            <div className="row" style={{ marginTop: "2rem", gap: "1rem" }} aria-hidden="true">
              <svg width="360" height="110" viewBox="0 0 360 110"><rect x="0" y="92" width="360" height="6" rx="3" fill="#fff4"/><rect x="200" y="30" width="150" height="58" rx="10" fill="#fff"/><rect x="212" y="40" width="30" height="22" rx="4" fill="#1d4ed8"/><rect x="250" y="40" width="30" height="22" rx="4" fill="#1d4ed8"/><rect x="288" y="40" width="50" height="38" rx="4" fill="#0f766e"/><circle cx="225" cy="90" r="9" fill="#0b1f4b"/><circle cx="320" cy="90" r="9" fill="#0b1f4b"/><circle cx="60" cy="48" r="10" fill="#fff"/><path d="M60 58v20m0 0l-12 14m12-14l10 14M60 64l-14 6M52 40l-16 52" stroke="#fff" strokeWidth="4" fill="none" strokeLinecap="round"/><circle cx="130" cy="44" r="9" fill="#fff"/><circle cx="130" cy="86" r="12" fill="none" stroke="#fff" strokeWidth="4"/><path d="M130 54v18h18M122 64h14" stroke="#fff" strokeWidth="4" fill="none" strokeLinecap="round"/></svg>
            </div>
          </div>
        </section>
        <section className="sec" aria-labelledby="a"><div className="wrap">
          <div className="banner info"><ShieldCheck aria-hidden /><div><strong id="a">Accessibility first.</strong> Everything works with keyboard, screen reader and voice. Use the toolbar for contrast, text size and reduced motion. Press Alt+V after login to talk to ACCESS VOICE.</div></div>
          <h2 style={{ marginTop: "2rem" }}>Why it matters (global figures, WHO estimates)</h2>
          <div className="grid g3">
            <div className="card"><div className="stat"><Count to={1300} suffix=" million" /></div><p>people live with a significant disability, about 1 in 6 worldwide.</p></div>
            <div className="card"><div className="stat"><Count to={43} suffix=" million" /></div><p>people are estimated to be blind (2020), with far more living with vision impairment.</p></div>
            <div className="card"><div className="stat"><Count to={430} suffix=" million" /></div><p>people need rehabilitation for disabling hearing loss.</p></div>
          </div>
        </div></section>
        <section className="sec" id="features" aria-labelledby="f" style={{ paddingTop: 0 }}><div className="wrap">
          <h2 id="f">Features</h2>
          <div className="grid g3">{F.map(([I, t, d]) => <div className="card" key={t}><I aria-hidden color="#1d4ed8" /><h3>{t}</h3><p className="muted">{d}</p></div>)}</div>
        </div></section>
        <section className="sec" id="how" aria-labelledby="hw" style={{ paddingTop: 0 }}><div className="wrap">
          <h2 id="hw">How it works</h2>
          <ol className="grid g4" style={{ listStyle: "none", padding: 0 }}>
            {["Create a profile and choose only what applies to you.", "Say or type where you're going.", "Compare routes with clearly labelled data quality.", "Follow spoken guidance and get alerts if something changes."].map((s, i) => <li key={s} className="card"><strong>Step {i + 1}.</strong> {s}</li>)}
          </ol>
          <h2>Inclusive by design</h2>
          <p className="muted">Needs differ within every disability group. You choose preferences such as avoiding stairs, wheelchair-accessible vehicles or boarding assistance, and can change them at any time.</p>
          <h2>Feedback (sample content)</h2>
          <div className="grid g2">
            <blockquote className="card" style={{ margin: 0 }}>“The spoken route summary told me when data was unknown instead of guessing.” <p className="muted small">Sample/demo testimonial, not a real user.</p></blockquote>
            <blockquote className="card" style={{ margin: 0 }}>“I could compare routes without climbing extra stairs.” <p className="muted small">Sample/demo testimonial, not a real user.</p></blockquote>
          </div>
        </div></section>
      </main>
      <footer className="nav-top" style={{ flexDirection: "column", alignItems: "flex-start" }}>
        <span>Smart Accessible Public Transport Assistance System: a demonstration project.</span>
        <nav aria-label="Footer" className="row"><Link to="/login">Log in</Link><Link to="/register">Register</Link><a href="mailto:contact@example.com">contact@example.com (placeholder)</a></nav>
      </footer>
    </div>
  );
}

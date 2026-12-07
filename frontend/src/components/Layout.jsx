import { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Bell, Camera, ClipboardList, Contrast, Eye, FileWarning, Home, LogOut, Map, Menu, Mic, MicOff, Minus, Navigation, Pause, Play, Plus, Radio, Route, Settings, ShieldAlert, Siren, Square, User, Volume2, VolumeX, Zap } from "lucide-react";
import { useA11y, useAuth } from "../lib/context";
import { useVoice } from "../lib/voice";
import Modal from "./Modal";

const NAV = [
  ["/app", "Dashboard", Home, true], ["/app/planner", "Journey planner", Route], ["/app/live", "Live journey", Navigation],
  ["/app/scanner", "Accessibility scanner", Camera], ["/app/map", "Accessibility map", Map], ["/app/alerts", "Disruption alerts", Bell],
  ["/app/emergency", "Emergency help", Siren], ["/app/voice", "Voice assistant", Mic], ["/app/reports", "Reports", ClipboardList],
  ["/app/profile", "Accessibility profile", User], ["/app/settings", "Settings", Settings],
];

function B({ onClick, pressed, icon: I, label }) {
  return <button className="btn ghost sm" onClick={onClick} aria-pressed={pressed} title={label}><I size={16} aria-hidden /> <span>{label}</span></button>;
}

function Toolbar() {
  const a = useA11y(), v = useVoice();
  return (
    <div className="toolbar" role="toolbar" aria-label="Accessibility toolbar">
      <B onClick={v.toggle} pressed={v.listening} icon={Mic} label="Voice assistant" />
      <B onClick={() => a.set({ contrast: !a.contrast })} pressed={a.contrast} icon={Contrast} label="High contrast" />
      <B onClick={() => a.set({ scale: Math.min(1.6, +(a.scale + 0.1).toFixed(1)) })} icon={Plus} label="Larger text" />
      <B onClick={() => a.set({ scale: Math.max(0.8, +(a.scale - 0.1).toFixed(1)) })} icon={Minus} label="Smaller text" />
      <B onClick={() => a.set({ sr: !a.sr })} pressed={a.sr} icon={Eye} label="Screen-reader mode" />
      <B onClick={() => a.set({ reduce: !a.reduce })} pressed={a.reduce} icon={Zap} label="Reduce animations" />
    </div>
  );
}

function VoiceFab() {
  const v = useVoice();
  const [text, setText] = useState("");
  const send = (e) => { e.preventDefault(); if (text.trim()) { v.handle(text); setText(""); } };
  return (
    <div className="fab">
      {v.open && (
        <section className="panel" aria-label="ACCESS VOICE panel">
          <div className="row between"><h2 style={{ fontSize: "1.05rem", margin: 0 }}>ACCESS VOICE</h2><button className="btn ghost sm" onClick={() => v.setOpen(false)}>Close</button></div>
          <div role="log" aria-live="polite" style={{ maxHeight: 170, overflow: "auto", margin: ".5rem 0" }}>
            {v.log.length === 0 && <p className="muted small">Press the microphone, or type a command below. Try “help”.</p>}
            {v.log.slice(-6).map((m, i) => <p key={i} className="small"><strong>{m.who === "you" ? "You" : "Assistant"}:</strong> {m.text}</p>)}
          </div>
          <form onSubmit={send} className="row" style={{ flexWrap: "nowrap" }}>
            <label className="sr-only" htmlFor="vcmd">Type a command</label>
            <input id="vcmd" value={text} onChange={(e) => setText(e.target.value)} placeholder="Type a command" />
            <button className="btn sm" type="submit">Send</button>
          </form>
          <div className="row" style={{ marginTop: ".5rem" }}>
            <button className="btn ghost sm" onClick={v.repeat}>Repeat</button>
            {v.paused ? <button className="btn ghost sm" onClick={v.resume}><Play size={14} aria-hidden /> Resume</button> : <button className="btn ghost sm" onClick={v.pause}><Pause size={14} aria-hidden /> Pause</button>}
            <button className="btn ghost sm" onClick={v.stopSpeech}><Square size={14} aria-hidden /> Stop</button>
            <button className="btn ghost sm" aria-pressed={v.muted} onClick={() => v.setMuted(!v.muted)}>{v.muted ? <VolumeX size={14} aria-hidden /> : <Volume2 size={14} aria-hidden />} {v.muted ? "Unmute" : "Mute"}</button>
          </div>
        </section>
      )}
      {v.caption && <div className="caption" aria-hidden="true">{v.caption}</div>}
      <button className="mic" onClick={v.toggle} aria-pressed={v.listening} aria-label={v.listening ? "Stop listening" : "Start ACCESS VOICE. Shortcut Alt plus V"} title="ACCESS VOICE (Alt+V)">
        {v.listening ? <MicOff size={34} aria-hidden /> : <Mic size={34} aria-hidden />}
      </button>
    </div>
  );
}

function Onboarding({ onDone }) {
  const [i, setI] = useState(0);
  const S = [
    ["Welcome", "This system helps you plan and follow public transport journeys, with spoken guidance. All transport and accessibility data in this build is simulated for demonstration."],
    ["ACCESS VOICE", "Press the round microphone button, or press Alt+V, and speak. Try “plan a journey from Indiranagar Metro to Lalbagh” or “help”. If your browser can't listen, type commands in the panel."],
    ["Keyboard shortcuts", "Alt+V: talk. Alt+R: repeat last message. Alt+E: emergency help. Alt+H: hear help. Alt+M: mute. Escape: stop speaking."],
    ["Your data, your needs", "Open Accessibility profile to choose what matters to you. Needs differ from person to person, so nothing is assumed."],
  ];
  return (
    <Modal title={S[i][0]} onClose={onDone} label="Welcome tutorial">
      <p>{S[i][1]}</p>
      <div className="row between">
        <span className="muted small">Step {i + 1} of {S.length}</span>
        <div className="row">
          <button className="btn ghost" onClick={onDone}>Skip tutorial</button>
          {i < S.length - 1 ? <button className="btn" onClick={() => setI(i + 1)}>Next</button> : <button className="btn" onClick={onDone}>Get started</button>}
        </div>
      </div>
    </Modal>
  );
}

export default function Layout() {
  const { user, logout } = useAuth(), v = useVoice(), a = useA11y();
  const [open, setOpen] = useState(false);
  const [tour, setTour] = useState(() => !localStorage.getItem("ata_toured"));
  const loc = useLocation(), nav = useNavigate(), first = useRef(true);
  useEffect(() => {
    setOpen(false);
    if (first.current) { first.current = false; return; }
    document.getElementById("page-title")?.focus();
    if (a.sr) { const t = document.getElementById("page-title")?.textContent; if (t) v.speak(`${t} page`, { quiet: true }); }
  }, [loc.pathname]);
  useEffect(() => {
    if (user?.prefs.voice_guidance && !sessionStorage.getItem("ata_greeted")) {
      sessionStorage.setItem("ata_greeted", "1");
      setTimeout(() => v.speak(`Welcome, ${user.name}. Press Alt and V, or the microphone button, to talk to ACCESS VOICE. Say help for options.`), 600);
    }
  }, [user]);
  const items = user?.role === "admin" ? [...NAV, ["/app/admin", "Admin dashboard", ShieldAlert]] : NAV;
  return (
    <div className="shell">
      <a className="skip" href="#main">Skip to main content</a>
      <nav className={`side ${open ? "open" : ""}`} aria-label="Main navigation">
        <div className="brand"><Radio size={22} aria-hidden /> Accessible Transit</div>
        {items.map(([to, label, I, end]) => <NavLink key={to} to={to} end={end} className="nav"><I size={20} aria-hidden /> {label}</NavLink>)}
        <button className="nav btn ghost" style={{ color: "#dbe6ff", border: 0, width: "100%", justifyContent: "flex-start", marginTop: ".5rem" }} onClick={() => { logout(); nav("/"); }}><LogOut size={20} aria-hidden /> Log out</button>
      </nav>
      <div className="main">
        <div className="row" style={{ background: "var(--card)" }}>
          <button className="btn ghost sm menu-btn" onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Menu"><Menu size={18} aria-hidden /> Menu</button>
          <Toolbar />
        </div>
        <main id="main" className="content" tabIndex={-1}><Outlet /></main>
        <div className="sr-only" role="status" aria-live="polite">{a.sr ? v.caption : ""}</div>
      </div>
      <button className="btn danger sos" onClick={() => nav("/app/emergency")} aria-label="Emergency help. Shortcut Alt plus E"><Siren size={20} aria-hidden /> Emergency</button>
      <VoiceFab />
      {tour && <Onboarding onDone={() => { localStorage.setItem("ata_toured", "1"); setTour(false); }} />}
    </div>
  );
}

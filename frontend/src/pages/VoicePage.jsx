import { Mic, MicOff, Pause, Play, Square, Volume2, VolumeX } from "lucide-react";
import { LANGS } from "../lib/api";
import { useVoice } from "../lib/voice";
import { Banner, Page } from "../components/ui";

const CMDS = ["Plan a journey from Indiranagar Metro to Lalbagh", "Find the nearest accessible bus stop", "Start journey", "Which bus should I board?", "How much time is left?", "Where should I get down?", "Is there an elevator at MG Road Metro?", "Find an alternative route", "Read my notifications", "Report an obstacle", "Call for assistance", "Open alerts", "Repeat", "Speak slower"];

export default function VoicePage() {
  const v = useVoice();
  return (
    <Page title="ACCESS VOICE: your personal travel companion" intro="Hands-free control for the whole app. It works on every page from the round button or Alt+V.">
      {!v.supportsSR && <Banner>This browser doesn't support speech recognition (Chrome, Edge and Safari usually do). You can still type commands below and hear replies.</Banner>}
      {!v.supportsTTS && <Banner>This browser doesn't support spoken replies. Replies appear as text.</Banner>}
      <div className="grid g2" style={{ marginTop: "1rem" }}>
        <section className="card" aria-label="Voice controls"><h2>Controls</h2>
          <button className="btn" style={{ minHeight: 72, width: "100%", fontSize: "1.2rem" }} onClick={v.toggle} aria-pressed={v.listening}>{v.listening ? <><MicOff aria-hidden /> Stop listening</> : <><Mic aria-hidden /> Start listening</>}</button>
          <p role="status" aria-live="polite" aria-busy={v.planning}>{v.planning ? "Searching transit routes…" : v.listening ? "Listening…" : v.speaking ? (v.paused ? "Speech paused" : "Speaking…") : "Idle"}</p>
          <div className="row">
            <button className="btn ghost sm" onClick={v.repeat}>Repeat last</button>
            <button className="btn ghost sm" onClick={v.pause}><Pause size={14} aria-hidden /> Pause speech</button>
            <button className="btn ghost sm" onClick={v.resume}><Play size={14} aria-hidden /> Resume speech</button>
            <button className="btn ghost sm" onClick={v.stopSpeech}><Square size={14} aria-hidden /> Stop</button>
            <button className="btn ghost sm" aria-pressed={v.muted} onClick={() => v.setMuted(!v.muted)}>{v.muted ? <VolumeX size={14} aria-hidden /> : <Volume2 size={14} aria-hidden />} {v.muted ? "Unmute" : "Mute"}</button>
          </div>
          <div className="field" style={{ marginTop: "1rem" }}><label htmlFor="vr">Speaking speed: {v.rate.toFixed(2)}×</label><input id="vr" type="range" min="0.5" max="2" step="0.25" value={v.rate} onChange={(e) => v.changeRate(e.target.value)} /></div>
          <div className="field"><label htmlFor="vl">Language</label><select id="vl" value={v.lang} onChange={(e) => v.setLang(e.target.value)}>{LANGS.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select>
            <p className="muted small">Recognition and speech use voices available in your browser. Commands are understood in English only.</p></div>
          <button className="btn ghost" onClick={() => v.speak("Hello. I'm ACCESS VOICE. I can plan journeys, read alerts and call for assistance. Say help to hear what I can do.")}>Test voice</button>
        </section>
        <section className="card"><h2>Try saying</h2>
          <ul>{CMDS.map((c) => <li key={c}><button className="btn ghost sm" style={{ margin: "2px 0", textAlign: "left" }} onClick={() => v.handle(c)}>“{c}”</button></li>)}</ul>
          <p className="muted small">Tap a phrase to run it as if you had said it. Keyboard: Alt+V talk, Alt+R repeat, Alt+E emergency, Alt+H help, Alt+M mute, Esc stop speaking.</p>
        </section>
      </div>
      <section className="card" style={{ marginTop: "1rem" }}><h2>Conversation (text captions)</h2>
        <div role="log" aria-live="polite">{v.log.length === 0 ? <p className="muted">Nothing yet.</p> : v.log.map((m, i) => <p key={i}><strong>{m.who === "you" ? "You" : "Assistant"}:</strong> {m.text}</p>)}</div></section>
    </Page>
  );
}

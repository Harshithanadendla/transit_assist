import { LANGS, NEEDS, PREF_LABELS } from "../lib/api";

export function NeedsPicker({ needs, onChange }) {
  const toggle = (n) => onChange(needs.includes(n) ? needs.filter((x) => x !== n) : [...needs, n]);
  return (
    <div>
      {Object.entries(NEEDS).map(([g, list]) => (
        <fieldset key={g}><legend>{g}</legend>
          {list.map((n) => <label className="check" key={n}><input type="checkbox" checked={needs.includes(n)} onChange={() => toggle(n)} /> {n}</label>)}
        </fieldset>
      ))}
      <p className="muted small">Select all that apply. Requirements vary between people, so these are only used to suggest defaults. You decide the settings.</p>
    </div>
  );
}
export function PrefsPicker({ prefs, onChange }) {
  const set = (k, v) => onChange({ ...prefs, [k]: v });
  return (
    <div>
      <fieldset><legend>Preferences</legend>
        {PREF_LABELS.map(([k, l]) => <label className="check" key={k}><input type="checkbox" checked={!!prefs[k]} onChange={(e) => set(k, e.target.checked)} /> {l}</label>)}
      </fieldset>
      <div className="grid g2">
        <div className="field"><label htmlFor="rate">Speech speed: {Number(prefs.speech_rate || 1).toFixed(2)}×</label><input id="rate" type="range" min="0.5" max="2" step="0.25" value={prefs.speech_rate || 1} onChange={(e) => set("speech_rate", +e.target.value)} /></div>
        <div className="field"><label htmlFor="lang">Language</label><select id="lang" value={prefs.language || "en-IN"} onChange={(e) => set("language", e.target.value)}>{LANGS.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select>
          <p className="muted small">Voice language depends on voices installed in your browser. The interface text is English.</p></div>
      </div>
    </div>
  );
}
export const suggest = (needs, prefs) => {
  const p = { ...prefs };
  if (needs.includes("Blind") || needs.includes("Low vision")) { p.voice_guidance = true; p.audio_notifications = true; }
  if (needs.includes("Low vision")) { p.high_contrast = true; p.large_text = true; }
  if (needs.includes("Wheelchair user")) { p.avoid_stairs = true; p.wheelchair_vehicles = true; }
  if (needs.includes("Deaf") || needs.includes("Hard of hearing")) { p.visual_notifications = true; p.vibration = true; }
  return p;
};

const KEY = "ata_token";
export const getToken = () => localStorage.getItem(KEY) || sessionStorage.getItem(KEY);
export const setToken = (t, remember) => {
  localStorage.removeItem(KEY); sessionStorage.removeItem(KEY);
  if (t) (remember ? localStorage : sessionStorage).setItem(KEY, t);
};
export async function api(path, { method = "GET", body, form } = {}) {
  const headers = {};
  const t = getToken();
  if (t) headers.Authorization = `Bearer ${t}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) { headers["Content-Type"] = "application/json"; payload = JSON.stringify(body); }
  let res;
  try { res = await fetch(`/api${path}`, { method, headers, body: payload }); }
  catch { throw new Error("Cannot reach the server. Is the backend running on port 8000?"); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const d = data.detail;
    throw new Error(typeof d === "string" ? d : Array.isArray(d) ? d.map((x) => x.msg).join(" ") : "Something went wrong.");
  }
  return data;
}
export const dist = (a, b) => {
  const R = 6371000, r = Math.PI / 180;
  const dp = (b.lat - a.lat) * r, dl = (b.lon - a.lon) * r;
  const h = Math.sin(dp / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dl / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};
export const getPosition = () => new Promise((res) => {
  if (!navigator.geolocation) return res(null);
  navigator.geolocation.getCurrentPosition((p) => res({ lat: p.coords.latitude, lon: p.coords.longitude }), () => res(null), { timeout: 10000 });
});
export const ago = (iso) => {
  if (!iso) return "unknown";
  const m = Math.round((Date.now() - new Date(iso)) / 60000);
  if (m < 60) return `${m} min ago`;
  if (m < 1440) return `${Math.round(m / 60)} h ago`;
  return `${Math.round(m / 1440)} days ago`;
};
export const NEEDS = {
  "Visual impairment": ["Blind", "Low vision"],
  "Mobility impairment": ["Wheelchair user", "Walking difficulty", "Uses walking stick", "Uses crutches"],
  "Hearing impairment": ["Deaf", "Hard of hearing"],
  "Cognitive and other": ["Cognitive accessibility", "Speech-related assistance", "Other requirements"],
};
export const PREF_LABELS = [
  ["voice_guidance", "Voice guidance"], ["high_contrast", "High contrast mode"], ["large_text", "Large text"],
  ["vibration", "Vibration alerts"], ["audio_notifications", "Audio notifications"], ["visual_notifications", "Visual notifications"],
  ["avoid_stairs", "Avoid stairs"], ["avoid_inaccessible", "Avoid inaccessible pathways"],
  ["wheelchair_vehicles", "Require wheelchair-accessible vehicles"], ["boarding_assistance", "Prefer assistance at boarding points"],
];
export const LANGS = [["en-IN", "English (India)"], ["en-US", "English (US)"], ["en-GB", "English (UK)"], ["hi-IN", "Hindi"], ["kn-IN", "Kannada"], ["ta-IN", "Tamil"], ["te-IN", "Telugu"]];

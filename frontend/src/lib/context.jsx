import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, getToken, setToken } from "./api";

const AuthCtx = createContext(null), A11yCtx = createContext(null), JourneyCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);
export const useA11y = () => useContext(A11yCtx);
export const useJourney = () => useContext(JourneyCtx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!!getToken());
  useEffect(() => {
    if (!getToken()) return;
    api("/auth/me").then(setUser).catch(() => setToken(null)).finally(() => setLoading(false));
  }, []);
  const login = async (email, password, remember) => {
    const r = await api("/auth/login", { method: "POST", body: { email, password, remember } });
    setToken(r.token, remember); setUser(r.user); return r.user;
  };
  const register = async (body) => {
    const r = await api("/auth/register", { method: "POST", body });
    setToken(r.token, false); setUser(r.user); return r.user;
  };
  const logout = () => { setToken(null); setUser(null); };
  return <AuthCtx.Provider value={{ user, setUser, loading, login, register, logout }}>{children}</AuthCtx.Provider>;
}

const DEF = { contrast: false, scale: 1, reduce: false, sr: false };
export function A11yProvider({ children }) {
  const [s, setS] = useState(() => { try { return { ...DEF, ...JSON.parse(localStorage.getItem("ata_a11y")) }; } catch { return DEF; } });
  useEffect(() => {
    localStorage.setItem("ata_a11y", JSON.stringify(s));
    const d = document.documentElement;
    d.dataset.contrast = s.contrast ? "high" : "normal";
    d.style.setProperty("--fs", s.scale);
    d.classList.toggle("reduce", s.reduce);
    d.dataset.sr = s.sr ? "1" : "0";
  }, [s]);
  const set = useCallback((patch) => setS((p) => ({ ...p, ...patch })), []);
  return <A11yCtx.Provider value={{ ...s, set }}>{children}</A11yCtx.Provider>;
}

// plan = routes returned by the planner; journey = the route currently being followed
export function JourneyProvider({ children }) {
  const [plan, setPlan] = useState(null);
  const [selected, setSelected] = useState(0);
  const [journey, setJourney] = useState(null); // {route, origin, destination, leg, progress, status}
  const start = (route, origin, destination) => setJourney({ route, origin, destination, leg: 0, progress: 0, status: "active", startedAt: Date.now() });
  const patch = (p) => setJourney((j) => (j ? { ...j, ...p } : j));
  const end = () => setJourney(null);
  return <JourneyCtx.Provider value={{ plan, setPlan, selected, setSelected, journey, start, patch, end }}>{children}</JourneyCtx.Provider>;
}

import { AlertTriangle, CheckCircle2, HelpCircle, Info, XCircle } from "lucide-react";

export const Evidence = ({ v }) => {
  const m = { verified: ["b-ok", CheckCircle2, "Verified"], reported: ["b-info", Info, "Reported (unverified)"], unknown: ["b-mute", HelpCircle, "Unknown"] }[v || "unknown"];
  const I = m[1];
  return <span className={`badge ${m[0]}`}><I size={14} aria-hidden /> {m[2]}</span>;
};
export const Sev = ({ v }) => {
  const m = { high: ["b-bad", XCircle], medium: ["b-warn", AlertTriangle], low: ["b-info", Info], info: ["b-info", Info] }[v] || ["b-mute", Info];
  const I = m[1];
  return <span className={`badge ${m[0]}`}><I size={14} aria-hidden /> {v[0].toUpperCase() + v.slice(1)} severity</span>;
};
export const Simulated = ({ children = "Simulated demo data" }) => <span className="badge b-warn"><AlertTriangle size={14} aria-hidden /> {children}</span>;
export const Banner = ({ children, info }) => <div className={`banner ${info ? "info" : ""}`} role="note"><Info size={20} aria-hidden style={{ flex: "none" }} /><div>{children}</div></div>;
export const Empty = ({ title, children }) => <div className="card" style={{ textAlign: "center" }}><h3>{title}</h3><p className="muted">{children}</p></div>;
export const Err = ({ msg }) => msg ? <p className="err" role="alert">{msg}</p> : null;
export const Page = ({ title, intro, children }) => <div><h1 tabIndex={-1} id="page-title">{title}</h1>{intro && <p className="muted">{intro}</p>}{children}</div>;

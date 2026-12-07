import { useEffect, useMemo, useState } from "react";
import { MapContainer, Marker, Popup, TileLayer } from "react-leaflet";
import L from "leaflet";
import { api, ago } from "../lib/api";
import { Banner, Err, Evidence, Page } from "../components/ui";
import { Link } from "react-router-dom";

const T = { metro: ["M", "#7c3aed", "Metro station"], rail: ["R", "#b45309", "Railway station"], bus: ["B", "#1d4ed8", "Bus stop"], poi: ["P", "#0f766e", "Place"] };
const icon = (t, concern) => L.divIcon({ className: "", iconSize: [30, 30], iconAnchor: [15, 15], html: `<div class="pin" style="background:${T[t][1]};border-radius:${t === "bus" ? "50%" : t === "rail" ? "4px" : "8px"}">${T[t][0]}${concern ? "!" : ""}</div>` });
const FILT = [["all", "All"], ["step", "Step-free reported"], ["lift", "Elevator reported"], ["ramp", "Ramp reported"], ["audio", "Audio announcements reported"], ["toilet", "Accessible toilet reported"], ["reports", "Has open reports"]];
const KEY = { step: "step_free_entrance", lift: "elevator", ramp: "ramp", audio: "audio_announcements", toilet: "accessible_toilet" };

export default function MapPage() {
  const [places, setPlaces] = useState([]), [type, setType] = useState("all"), [f, setF] = useState("all"), [view, setView] = useState("map"), [err, setErr] = useState("");
  useEffect(() => { api("/places").then(setPlaces).catch((e) => setErr(e.message)); }, []);
  const shown = useMemo(() => places.filter((p) => (type === "all" || p.type === type) && (f === "all" || (f === "reports" ? p.open_reports > 0 : p.facilities.some((x) => x.key === KEY[f] && x.value === "yes" && x.evidence !== "unknown")))), [places, type, f]);
  const info = (p) => (
    <div style={{ minWidth: 220 }}>
      <strong>{p.name}</strong><br />{T[p.type][2]}
      <ul style={{ paddingLeft: "1.1rem" }}>{p.facilities.map((x) => <li key={x.key}>{x.label}: {x.value}{x.evidence === "unknown" ? "" : ` (${x.evidence})`}</li>)}</ul>
      <div>Open reports: {p.open_reports}</div>
      <div>Last checked: {p.last_checked ? ago(p.last_checked) : "never"}</div>
      <div>Source: {p.source}</div>
      <Link to={`/app/reports?new=1&place=${p.id}`}>Report incorrect or outdated info</Link>
    </div>
  );
  return (
    <Page title="Accessibility map" intro="OpenStreetMap view of stations and stops. Markers use a letter and shape as well as colour.">
      <Banner info>Facility statuses are simulated demo data. “Reported” is unverified; only items an administrator marks verified are shown as verified.</Banner>
      <Err msg={err} />
      <div className="row" style={{ margin: "1rem 0" }}>
        <div><label htmlFor="ty">Place type</label><select id="ty" value={type} onChange={(e) => setType(e.target.value)}><option value="all">All types</option>{Object.entries(T).map(([k, v]) => <option key={k} value={k}>{v[2]}</option>)}</select></div>
        <div><label htmlFor="fl">Filter by need</label><select id="fl" value={f} onChange={(e) => setF(e.target.value)}>{FILT.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
        <div role="group" aria-label="View" className="row" style={{ alignSelf: "flex-end" }}>
          <button className={`btn sm ${view === "map" ? "" : "ghost"}`} aria-pressed={view === "map"} onClick={() => setView("map")}>Map view</button>
          <button className={`btn sm ${view === "list" ? "" : "ghost"}`} aria-pressed={view === "list"} onClick={() => setView("list")}>List view</button>
        </div>
      </div>
      <p role="status">{shown.length} place{shown.length === 1 ? "" : "s"} shown.</p>
      {view === "map" ? (
        <MapContainer center={[12.9716, 77.5946]} zoom={12} className="map" scrollWheelZoom aria-label="Map of stations and stops">
          <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
          {shown.map((p) => <Marker key={p.id} position={[p.lat, p.lon]} icon={icon(p.type, p.open_reports > 0)} title={p.name} alt={p.name}><Popup>{info(p)}</Popup></Marker>)}
        </MapContainer>
      ) : (
        <div className="grid g2">{shown.map((p) => <article className="card" key={p.id}><h3>{p.name}</h3><p className="muted">{T[p.type][2]} · open reports: {p.open_reports} · last checked {p.last_checked ? ago(p.last_checked) : "never"}</p>
          <ul>{p.facilities.map((x) => <li key={x.key}>{x.label}: <strong>{x.value}</strong> <Evidence v={x.evidence} /></li>)}</ul>
          <Link to={`/app/reports?new=1&place=${p.id}`}>Report incorrect or outdated info</Link></article>)}</div>
      )}
    </Page>
  );
}

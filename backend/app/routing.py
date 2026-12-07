"""Accessibility-aware route generation.

Straight-line geometry is real (haversine between stored coordinates). Durations are ESTIMATES
(distance x detour factor / assumed average speed) - NOT live timetables. Accessibility scoring uses
only facility records that have a known value; unknown data lowers the reported coverage, not the score.
"""
import math
from datetime import datetime, timezone

SPEED = {"walk": 4.5, "bus": 16.0, "metro": 32.0, "train": 40.0}  # km/h assumptions
DETOUR = {"walk": 1.3, "bus": 1.35, "metro": 1.15, "train": 1.2}
WEIGHT = {"verified": 1.0, "reported": 0.6}
GOOD = {"elevator", "step_free_entrance", "ramp", "tactile_paving", "audio_announcements", "accessible_toilet"}
STEP_KEYS = {"elevator", "step_free_entrance", "ramp"}


def hav(a, b):
    r = 6371.0
    p1, p2 = math.radians(a["lat"]), math.radians(b["lat"])
    dp, dl = p2 - p1, math.radians(b["lon"] - a["lon"])
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(h))


def minutes(km, mode):
    return max(1, round(km * DETOUR[mode] / SPEED[mode] * 60))


def nearest(point, places, ptype):
    c = [p for p in places if p["type"] == ptype]
    return min(c, key=lambda p: hav(point, p)) if c else None


def leg(kind, a, b, extra=""):
    km = hav(a, b) * DETOUR[kind]
    verb = {"walk": "Walk", "bus": "Take the bus", "metro": "Ride the metro", "train": "Take the train"}[kind]
    return {"type": kind, "from": a["name"], "to": b["name"], "from_id": a.get("id"), "to_id": b.get("id"),
            "lat": b["lat"], "lon": b["lon"], "distance_km": round(km, 2), "minutes": minutes(hav(a, b), kind),
            "instruction": f"{verb} from {a['name']} to {b['name']}.{extra}"}


def days_old(iso):
    if not iso:
        return None
    try:
        d = datetime.fromisoformat(iso)
        if d.tzinfo is None:
            d = d.replace(tzinfo=timezone.utc)
        return (datetime.now(timezone.utc) - d).days
    except ValueError:
        return None


def assess(route_places, alerts):
    items, known_w, good_w, obstacles, unknown = [], 0.0, 0.0, [], 0
    total = 0
    ages = []
    ids = {p["id"] for p in route_places}
    for p in route_places:
        a = days_old(p.get("last_checked"))
        if a is not None:
            ages.append(a)
        for f in p["facilities"]:
            total += 1
            ev = f.get("evidence", "unknown")
            items.append({"place": p["name"], "key": f["key"], "label": f["label"], "value": f["value"], "evidence": ev})
            if ev == "unknown" or f["value"] == "unknown":
                unknown += 1
                continue
            w = WEIGHT.get(ev, 0.6)
            known_w += w
            if f["value"] == "yes":
                good_w += w
            elif f["key"] in GOOD:
                obstacles.append(f"{f['label']}: not available at {p['name']} ({ev})")
    hit = [al for al in alerts if al["status"] == "active" and al.get("place_id") in ids]
    score = None if known_w == 0 else max(0, round(good_w / known_w * 100) - 15 * len(hit))
    coverage = round((total - unknown) / total * 100) if total else 0
    flags = {(i["place"], i["key"]): i["value"] for i in items if i["evidence"] != "unknown"}
    bad = [k for k in flags if k[1] in STEP_KEYS and flags[k] == "no"]
    yes = [k for k in flags if k[1] in STEP_KEYS and flags[k] == "yes"]
    wheelchair = "no" if bad else ("yes" if yes else "unknown")
    audio = [v for (pl, k), v in flags.items() if k == "audio_announcements"]
    audio_nav = "yes" if audio and all(v == "yes" for v in audio) else ("no" if "no" in audio else "unknown")
    for al in hit:
        obstacles.append(f"Active alert: {al['title']}")
    age = max(ages) if ages else None
    fresh = "unknown" if age is None else ("recent" if age <= 30 else ("aging" if age <= 180 else "outdated"))
    return {"accessibility_score": score, "data_coverage_pct": coverage, "obstacles": obstacles,
            "wheelchair": wheelchair, "audio_navigation": audio_nav, "freshness": fresh, "oldest_data_days": age,
            "facility_items": items, "alerts": [{"id": a["id"], "title": a["title"], "severity": a["severity"]} for a in hit],
            "step_free_concern": bool(bad)}


def build(origin, dest, places, alerts, mode="any"):
    straight = hav(origin, dest)
    out = []

    def add(name, mode_kind, legs, stops, transfers):
        tm = sum(l["minutes"] for l in legs)
        if mode_kind != "walk" and sum(l["minutes"] for l in legs if l["type"] == "walk") > 45:
            return  # too much walking to be a sensible suggestion
        dist = round(sum(l["distance_km"] for l in legs), 1)
        rp = [p for p in stops if p]
        for e in (origin, dest):
            pl = next((p for p in places if p["id"] == e.get("id")), None)
            if pl and pl not in rp:
                rp.append(pl)
        a = assess(rp, alerts)
        out.append({"id": f"{mode_kind}-{len(out)+1}", "name": name, "mode": mode_kind, "minutes": tm, "distance_km": dist,
                    "transfers": transfers, "legs": legs, "place_ids": [p["id"] for p in rp], **a})

    if straight <= 2.5 and mode in ("any", "walk"):
        add("Walking only", "walk", [leg("walk", origin, dest)], [], 0)
    for kind, label in (("metro", "Metro"), ("bus", "Bus"), ("train", "Train")):
        if mode not in ("any", kind):
            continue
        ptype = "rail" if kind == "train" else kind
        b, a = nearest(origin, places, ptype), nearest(dest, places, ptype)
        if not b or not a or b["id"] == a["id"]:
            continue
        legs = [leg("walk", origin, b, " Check the entrance before you go.")]
        stops, transfers = [b, a], 0
        if kind == "metro" and not set(b["lines"]) & set(a["lines"]):
            hub = next((p for p in places if p["type"] == "metro" and len(p["lines"]) > 1), None)
            if hub:
                legs += [leg("metro", b, hub), leg("metro", hub, a, " This is a line change.")]
                stops, transfers = [b, hub, a], 1
            else:
                continue
        else:
            legs.append(leg(kind, b, a))
        legs.append(leg("walk", a, dest))
        add(f"{label} route via {b['name']}", kind, legs, stops, transfers)
    return out

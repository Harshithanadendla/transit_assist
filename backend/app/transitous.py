"""Transitous open-data route and geocoding adapter."""
from datetime import datetime
from functools import lru_cache
import re
from zoneinfo import ZoneInfo

import httpx

API = "https://api.transitous.org/api"
CITY_BOUNDS = (12.65, 13.30, 77.20, 78.00)
TZ = ZoneInfo("Asia/Kolkata")


class TransitProviderError(Exception):
    pass


def _headers(contact):
    return {"User-Agent": f"AccessAidTransit/1.0 (+{contact})"}


def _get_json(url, params, contact):
    try:
        response = httpx.get(url, params=params, headers=_headers(contact), timeout=20)
    except httpx.TimeoutException as exc:
        raise TransitProviderError("The free transit service timed out. Please try again.") from exc
    except httpx.HTTPError as exc:
        raise TransitProviderError("The free transit service could not be reached.") from exc
    if response.status_code == 403:
        raise TransitProviderError("The free transit service rejected this app request. Check the app contact URL and Transitous usage requirements.")
    if response.status_code == 429:
        raise TransitProviderError("The free transit service request limit was reached. Please try again later.")
    if response.status_code >= 500:
        raise TransitProviderError("The free transit service is temporarily unavailable.")
    if response.is_error:
        try:
            detail = response.json().get("error", "")
        except ValueError:
            detail = ""
        raise TransitProviderError(detail or "The free transit service returned an error.")
    try:
        return response.json()
    except ValueError as exc:
        raise TransitProviderError("The free transit service returned an unreadable response.") from exc


def resolve_place(place, contact):
    if isinstance(place, dict):
        return {"name": place.get("name", "Your location"), "lat": float(place["lat"]), "lon": float(place["lon"])}
    query = place.strip()
    if "bengaluru" not in query.lower() and "bangalore" not in query.lower():
        query = f"{query}, Bengaluru, Karnataka, India"
    return _geocode(query, contact)


@lru_cache(maxsize=256)
def _geocode(query, contact):
    south, north, west, east = CITY_BOUNDS
    requested = query.split(",")[0].strip()
    tokens = {word for word in re.findall(r"[a-z0-9]+", requested.lower())
              if word not in {"the", "bus", "stop", "station", "metro", "bengaluru", "bangalore", "karnataka", "india"}}
    variants = [query]
    if not re.search(r"\bmetro\b", requested, re.I):
        variants.append(f"{requested} Metro Station, Bengaluru, Karnataka, India")
    candidates = []
    for variant in variants:
        results = _get_json(f"{API}/v1/geocode", {
            "text": variant, "numResults": 10,
            "place": "12.9716,77.5946", "placeBias": 5,
        }, contact)
        for item in results:
            if not (south <= item.get("lat", 0) <= north and west <= item.get("lon", 0) <= east):
                continue
            name_tokens = set(re.findall(r"[a-z0-9]+", item.get("name", "").lower()))
            overlap = len(tokens & name_tokens)
            if overlap:
                candidates.append((overlap, item.get("score", -100), item.get("type") == "STOP", item))
        if candidates:
            break
    if not candidates:
        raise TransitProviderError(f"I couldn't match {requested} to a Bengaluru stop or place. Try a nearby landmark or station name.")
    best = max(candidates, key=lambda candidate: candidate[:3])[3]
    return {"name": best["name"].split(",  -")[0].strip(), "lat": best["lat"], "lon": best["lon"],
            "stop_id": best.get("id"), "type": best.get("type")}


def _time_text(value):
    if not value:
        return None
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00")).astimezone(TZ).strftime("%I:%M %p").lstrip("0")
    except (TypeError, ValueError):
        return value


def _normalize_leg(leg):
    mode = leg.get("mode", "WALK").upper()
    kind = {"WALK": "walk", "BUS": "bus", "COACH": "bus", "SUBWAY": "metro", "METRO": "metro",
            "RAIL": "train", "REGIONAL_RAIL": "train", "SUBURBAN": "train"}.get(mode, "walk")
    start, end = leg.get("from", {}), leg.get("to", {})
    duration = max(0, round(leg.get("duration", 0) / 60))
    distance = leg.get("distance", 0) or 0
    if kind == "walk":
        return {"type": "walk", "from": start.get("name", ""), "to": end.get("name", ""),
                "instruction": f"Walk from {start.get('name', 'your location')} to {end.get('name', 'the next stop')}.",
                "minutes": duration, "distance_km": round(distance / 1000, 2),
                "distance_meters": round(distance), "lat": end.get("lat"), "lon": end.get("lon")}

    route_number = leg.get("routeShortName") or leg.get("displayName") or leg.get("routeLongName") or ""
    vehicle = "BMTC bus" if kind == "bus" and leg.get("agencyName") == "BMTC" else ("Bus" if kind == "bus" else "Metro" if kind == "metro" else "Train")
    route_label = f"{vehicle} {route_number}".strip()
    stops = leg.get("intermediateStops") or []
    accessible = leg.get("wheelchairAccessible")
    return {"type": kind, "from": start.get("name", ""), "to": end.get("name", ""),
            "instruction": f"Board {route_label} at {start.get('name', 'the departure stop')} and get off at {end.get('name', 'the arrival stop')}.",
            "minutes": duration, "distance_km": round(distance / 1000, 2), "distance_meters": round(distance),
            "lat": end.get("lat"), "lon": end.get("lon"),
            "transit": {"vehicle": vehicle, "route_number": route_number,
                        "line": leg.get("routeLongName"), "board_stop": start.get("name", ""),
                        "alight_stop": end.get("name", ""), "departure_time": _time_text(leg.get("startTime")),
                        "arrival_time": _time_text(leg.get("endTime")),
                        "scheduled_departure_time": _time_text(leg.get("scheduledStartTime")),
                        "scheduled_arrival_time": _time_text(leg.get("scheduledEndTime")),
                        "real_time": bool(leg.get("realTime")), "scheduled": bool(leg.get("scheduled", True)),
                        "stop_count": len(stops) + 2,
                        "intermediate_stops": [s.get("name", "") for s in stops],
                        "agency": leg.get("agencyName"),
                        "platform": start.get("track") or start.get("scheduledTrack"),
                        "wheelchair_accessible": accessible}}


def plan(origin, destination, contact, mode="any"):
    origin = resolve_place(origin, contact)
    destination = resolve_place(destination, contact)
    transit_modes = {"bus": "BUS", "metro": "SUBWAY", "train": "RAIL"}
    params = {"fromPlace": f"{origin['lat']},{origin['lon']}",
              "toPlace": f"{destination['lat']},{destination['lon']}",
              "numItineraries": 5, "maxItineraries": 5, "timetableView": "true",
              "realtimeMode": "REALTIME", "withDistance": "true"}
    if mode in transit_modes:
        params["transitModes"] = transit_modes[mode]
    data = _get_json(f"{API}/v6/plan", params, contact)
    routes = []
    for index, itinerary in enumerate(data.get("itineraries", []), start=1):
        legs = [_normalize_leg(leg) for leg in itinerary.get("legs", [])]
        transit_legs = [leg for leg in legs if leg.get("transit")]
        if not transit_legs:
            continue
        route_name = " → ".join(dict.fromkeys(
            leg["transit"]["route_number"] or leg["transit"]["vehicle"] for leg in transit_legs
        ))
        walking_m = sum(leg.get("distance_meters", 0) for leg in legs if leg["type"] == "walk")
        routes.append({"id": f"transitous-{index}", "name": route_name or f"Transit option {index}",
                       "mode": "transit", "minutes": round(itinerary.get("duration", 0) / 60),
                       "distance_km": None,
                       "walking_distance_meters": walking_m, "transfers": itinerary.get("transfers", 0),
                       "legs": legs, "place_ids": [], "alerts": [], "accessibility_score": None,
                       "data_coverage_pct": 0, "obstacles": [], "wheelchair": "unknown",
                       "audio_navigation": "unknown", "freshness": "unknown", "oldest_data_days": None,
                       "facility_items": [], "step_free_concern": False})
    return {"origin": {"name": origin["name"], "lat": origin["lat"], "lon": origin["lon"]},
            "destination": {"name": destination["name"], "lat": destination["lat"], "lon": destination["lon"]},
            "routes": routes, "source": "transitous",
            "method": "Transitous community open-data planner. Each transit leg shows whether the provider reports live data or only a scheduled time. BMTC times in the current feed are schedule-derived; verify local service before travel."}

"""Schedule-based Namma Metro routing from the community BMRCL GTFS feed."""
import csv
import heapq
import io
import math
import statistics
import zipfile
from collections import defaultdict
from datetime import date, datetime, time, timedelta
from functools import lru_cache
from zoneinfo import ZoneInfo

import httpx

FEED_URL = "https://raw.githubusercontent.com/Vonter/bmrcl-gtfs/main/gtfs/bmrcl.zip"
TZ = ZoneInfo("Asia/Kolkata")


class MetroFeedError(Exception):
    pass


def _rows(archive, name):
    return list(csv.DictReader(io.TextIOWrapper(archive.open(name), encoding="utf-8-sig")))


def _seconds(value):
    parts = [int(part) for part in value.split(":")]
    return parts[0] * 3600 + parts[1] * 60 + parts[2]


def _distance_m(a, b):
    lat1, lat2 = math.radians(a["lat"]), math.radians(b["lat"])
    dlat = lat2 - lat1
    dlon = math.radians(b["lon"] - a["lon"])
    h = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlon / 2) ** 2
    return 2 * 6371000 * math.asin(math.sqrt(h))


def _active_services(archive, day):
    date_code = day.strftime("%Y%m%d")
    active = set()
    weekdays = ("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday")
    for row in _rows(archive, "calendar.txt"):
        if row["start_date"] <= date_code <= row["end_date"] and row[weekdays[day.weekday()]] == "1":
            active.add(row["service_id"])
    if "calendar_dates.txt" in archive.namelist():
        for row in _rows(archive, "calendar_dates.txt"):
            if row["date"] == date_code:
                if row["exception_type"] == "1":
                    active.add(row["service_id"])
                else:
                    active.discard(row["service_id"])
    return active


@lru_cache(maxsize=2)
def _load_feed(contact):
    try:
        response = httpx.get(FEED_URL, headers={"User-Agent": f"AccessAidTransit/1.0 (+{contact})"}, timeout=45)
        response.raise_for_status()
        archive = zipfile.ZipFile(io.BytesIO(response.content))
        today = datetime.now(TZ).date()
        services = _active_services(archive, today)
        routes = {row["route_id"]: row for row in _rows(archive, "routes.txt")}
        stops = {row["stop_id"]: row for row in _rows(archive, "stops.txt")}
        stations = {}
        for stop in stops.values():
            parent = stop.get("parent_station") or stop["stop_id"]
            root = stops.get(parent, stop)
            if root.get("stop_lat") and root.get("stop_lon"):
                stations[parent] = {"id": parent, "name": root["stop_name"],
                                    "lat": float(root["stop_lat"]), "lon": float(root["stop_lon"])}

        trip_rows = {row["trip_id"]: row for row in _rows(archive, "trips.txt")
                     if row["service_id"] in services and row["route_id"] in routes}
        times_by_trip = defaultdict(list)
        for row in _rows(archive, "stop_times.txt"):
            if row["trip_id"] in trip_rows and row["stop_id"] in stops:
                stop = stops[row["stop_id"]]
                station_id = stop.get("parent_station") or stop["stop_id"]
                times_by_trip[row["trip_id"]].append({
                    "station_id": station_id, "stop_id": row["stop_id"],
                    "name": stations.get(station_id, {}).get("name", stop["stop_name"]),
                    "arrival": _seconds(row["arrival_time"]),
                    "departure": _seconds(row["departure_time"]),
                    "platform": stop.get("platform_code") or None,
                })

        trips, edge_times = [], defaultdict(list)
        for trip_id, trip in trip_rows.items():
            trip_stops = sorted(times_by_trip.get(trip_id, []), key=lambda item: item["arrival"])
            compact = []
            for item in trip_stops:
                if not compact or compact[-1]["station_id"] != item["station_id"]:
                    compact.append(item)
            if len(compact) < 2:
                continue
            line = trip["route_id"]
            trips.append({"line": line, "headsign": trip.get("trip_headsign", ""),
                          "wheelchair": trip.get("wheelchair_accessible", "0"), "stops": compact})
            for first, second in zip(compact, compact[1:]):
                if first["station_id"] != second["station_id"]:
                    edge_times[(first["station_id"], second["station_id"], line)].append(
                        max(30, second["arrival"] - first["departure"]))
        graph = defaultdict(list)
        for (start, end, line), values in edge_times.items():
            graph[start].append({"from": start, "to": end, "line": line, "seconds": statistics.median(values)})
        return {"routes": routes, "stations": stations, "graph": graph, "trips": trips, "today": today}
    except (httpx.HTTPError, zipfile.BadZipFile, KeyError, ValueError) as exc:
        raise MetroFeedError("The free Namma Metro schedule feed could not be loaded.") from exc


def _next_trip(data, line, path, after_seconds):
    candidates = []
    for trip in data["trips"]:
        if trip["line"] != line:
            continue
        trip_stops = trip["stops"]
        for start_index, stop in enumerate(trip_stops):
            if stop["station_id"] != path[0] or stop["departure"] < after_seconds:
                continue
            path_index = 1
            for end_index in range(start_index + 1, len(trip_stops)):
                current = trip_stops[end_index]
                if path_index < len(path) and current["station_id"] == path[path_index]:
                    path_index += 1
                if path_index == len(path):
                    candidates.append((stop["departure"], trip, start_index, end_index))
                    break
    return min(candidates, key=lambda item: item[0]) if candidates else None


def _schedule_datetime(day, seconds):
    return datetime.combine(day, time.min, tzinfo=TZ) + timedelta(seconds=seconds)


def _time_text(value):
    return value.strftime("%I:%M %p").lstrip("0") if value else None


def plan(origin, destination, contact):
    data = _load_feed(contact)
    stations = data["stations"]
    if not stations:
        return []
    start = min(stations.values(), key=lambda station: _distance_m(origin, station))
    end = min(stations.values(), key=lambda station: _distance_m(destination, station))
    if start["id"] == end["id"]:
        return []

    start_state = (start["id"], None)
    distances, previous = {start_state: 0}, {}
    queue = [(0, start["id"], None)]
    target = None
    while queue:
        cost, station_id, current_line = heapq.heappop(queue)
        state = (station_id, current_line)
        if cost != distances.get(state):
            continue
        if station_id == end["id"] and current_line is not None:
            target = state
            break
        for edge in data["graph"].get(station_id, []):
            transfer = 300 if current_line is not None and current_line != edge["line"] else 0
            next_state = (edge["to"], edge["line"])
            next_cost = cost + edge["seconds"] + transfer
            if next_cost < distances.get(next_state, float("inf")):
                distances[next_state] = next_cost
                previous[next_state] = (state, edge)
                heapq.heappush(queue, (next_cost, edge["to"], edge["line"]))
    if target is None:
        return []

    edges = []
    state = target
    while state != start_state:
        prior, edge = previous[state]
        edges.insert(0, edge)
        state = prior
    segments = []
    for edge in edges:
        if not segments or segments[-1]["line"] != edge["line"]:
            segments.append({"line": edge["line"], "path": [edge["from"] if "from" in edge else None, edge["to"]]})
            segments[-1]["path"][0] = edge.get("from", "")
        else:
            segments[-1]["path"].append(edge["to"])

    route_legs = []
    transfer_time = 0
    current_after = int(datetime.now(TZ).strftime("%H")) * 3600 + int(datetime.now(TZ).strftime("%M")) * 60
    for segment in segments:
        path = segment["path"]
        match = _next_trip(data, segment["line"], path, current_after)
        if not match:
            return []
        departure_seconds, trip, first_index, last_index = match
        trip_stops = trip["stops"]
        first, last = trip_stops[first_index], trip_stops[last_index]
        departure = _schedule_datetime(data["today"], departure_seconds)
        arrival = _schedule_datetime(data["today"], last["arrival"])
        route = data["routes"][segment["line"]]
        short_name = route.get("route_short_name") or route.get("route_long_name") or "Metro"
        station_names = [stations.get(station_id, {}).get("name", station_id) for station_id in path]
        intermediate = station_names[1:-1]
        label = f"Namma Metro {short_name} line"
        duration = max(1, round((arrival - departure).total_seconds() / 60))
        route_legs.append({"type": "metro", "from": first["name"], "to": last["name"],
                           "instruction": f"Board the {short_name} Line at {first['name']} and get off at {last['name']}.",
                           "minutes": duration, "distance_km": round(sum(
                               _distance_m(stations[a], stations[b]) for a, b in zip(path, path[1:])) / 1000, 1),
                           "distance_meters": 0, "lat": last.get("lat"), "lon": last.get("lon"),
                           "transit": {"vehicle": "Namma Metro", "route_number": short_name,
                                       "line": route.get("route_long_name"), "board_stop": first["name"],
                                       "alight_stop": last["name"], "departure_time": _time_text(departure),
                                       "arrival_time": _time_text(arrival), "scheduled_departure_time": _time_text(departure),
                                       "scheduled_arrival_time": _time_text(arrival), "real_time": False,
                                       "scheduled": True, "stop_count": len(path),
                                       "intermediate_stops": intermediate, "agency": "BMRCL",
                                       "platform": first.get("platform"),
                                       "wheelchair_accessible": "unknown"}})
        current_after = last["arrival"] + 300

    access_m = round(_distance_m(origin, start))
    egress_m = round(_distance_m(end, destination))
    legs = []
    if access_m > 80:
        legs.append({"type": "walk", "from": origin.get("name", "Your location"), "to": start["name"],
                     "instruction": f"Walk to {start['name']}, the nearest Namma Metro station.",
                     "minutes": max(1, round(access_m / 75)), "distance_km": round(access_m / 1000, 2),
                     "distance_meters": access_m, "lat": start["lat"], "lon": start["lon"]})
    legs.extend(route_legs)
    if egress_m > 80:
        legs.append({"type": "walk", "from": end["name"], "to": destination.get("name", "Destination"),
                     "instruction": f"Walk from {end['name']} to {destination.get('name', 'your destination')}.",
                     "minutes": max(1, round(egress_m / 75)), "distance_km": round(egress_m / 1000, 2),
                     "distance_meters": egress_m, "lat": destination["lat"], "lon": destination["lon"]})
    total_minutes = sum(leg["minutes"] for leg in legs) + 5 * max(0, len(route_legs) - 1)
    route_name = " → ".join(dict.fromkeys(leg["transit"]["route_number"] for leg in route_legs))
    return [{"id": "namma-metro-1", "name": route_name, "mode": "transit", "minutes": total_minutes,
             "distance_km": None,
             "walking_distance_meters": access_m + egress_m, "transfers": max(0, len(route_legs) - 1),
             "legs": legs, "place_ids": [], "alerts": [], "accessibility_score": None,
             "data_coverage_pct": 0, "obstacles": [], "wheelchair": "unknown",
             "audio_navigation": "unknown", "freshness": "unknown", "oldest_data_days": None,
             "facility_items": [], "step_free_concern": False, "source": "bmrcl-gtfs"}]

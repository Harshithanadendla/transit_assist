"""Demo data. EVERYTHING here is SIMULATED. No accessibility status below is verified:
facility evidence is 'reported' (simulated) or 'unknown'. Admins can mark items verified in the app."""
LABELS = {"elevator": "Elevator", "step_free_entrance": "Step-free entrance", "ramp": "Ramp",
          "tactile_paving": "Tactile paving", "audio_announcements": "Audio announcements",
          "accessible_toilet": "Accessible toilet"}
Y, N, U = "yes", "no", "unknown"


def fac(**kw):
    out = []
    for k, label in LABELS.items():
        v = kw.get(k, U)
        out.append({"key": k, "label": label, "value": v, "evidence": "unknown" if v == U else "reported"})
    return out


# id, name, type, lat, lon, lines, facilities, days since last (simulated) check
PLACES = [
    ("majestic-metro", "Majestic Metro Interchange", "metro", 12.9757, 77.5726, ["Purple", "Green"],
     fac(elevator=Y, step_free_entrance=Y, tactile_paving=Y, audio_announcements=Y, accessible_toilet=Y), 20),
    ("mg-road-metro", "MG Road Metro", "metro", 12.9755, 77.6068, ["Purple"],
     fac(elevator=N, step_free_entrance=Y, tactile_paving=Y, audio_announcements=Y), 45),
    ("indiranagar-metro", "Indiranagar Metro", "metro", 12.9784, 77.6408, ["Purple"],
     fac(elevator=Y, step_free_entrance=Y, audio_announcements=Y), 60),
    ("cubbon-park-metro", "Cubbon Park Metro", "metro", 12.9812, 77.5972, ["Purple"],
     fac(elevator=Y, ramp=Y), 90),
    ("vidhana-soudha-metro", "Vidhana Soudha Metro", "metro", 12.9795, 77.5907, ["Purple"], fac(), None),
    ("lalbagh-metro", "Lalbagh Metro", "metro", 12.9507, 77.5842, ["Green"],
     fac(elevator=Y, step_free_entrance=Y, audio_announcements=N), 200),
    ("ksr-rail", "KSR Bengaluru City Junction", "rail", 12.9780, 77.5700, [],
     fac(elevator=N, ramp=Y, audio_announcements=Y, accessible_toilet=Y), 30),
    ("cantonment-rail", "Bengaluru Cantonment Railway Station", "rail", 12.9936, 77.5993, [],
     fac(ramp=Y, elevator=U, audio_announcements=Y), 120),
    ("yeshwantpur-rail", "Yeshwantpur Junction", "rail", 13.0285, 77.5513, [], fac(), None),
    ("kbs-bus", "Kempegowda Bus Station", "bus", 12.9767, 77.5713, [],
     fac(step_free_entrance=Y, tactile_paving=N, audio_announcements=Y), 25),
    ("shivajinagar-bus", "Shivajinagar Bus Station", "bus", 12.9858, 77.6021, [],
     fac(step_free_entrance=Y, ramp=Y, audio_announcements=N), 70),
    ("koramangala-bus", "Koramangala BDA Complex Bus Stop", "bus", 12.9352, 77.6245, [], fac(ramp=N), 150),
    ("indiranagar-bus", "Indiranagar 100 Feet Road Bus Stop", "bus", 12.9719, 77.6412, [], fac(), None),
    ("krm-bus", "KR Market Bus Stop", "bus", 12.9616, 77.5760, [], fac(step_free_entrance=N, ramp=N), 40),
    ("cubbon-park", "Cubbon Park", "poi", 12.9763, 77.5929, [], fac(ramp=Y, accessible_toilet=Y), 100),
    ("victoria-hospital", "Victoria Hospital", "poi", 12.9634, 77.5732, [], fac(ramp=Y, elevator=Y, accessible_toilet=Y), 55),
    ("lalbagh", "Lalbagh Botanical Garden", "poi", 12.9507, 77.5848, [], fac(ramp=Y, accessible_toilet=U), 130),
    ("phoenix-marketcity", "Whitefield Phoenix Marketcity", "poi", 12.9958, 77.6962, [], fac(elevator=Y, step_free_entrance=Y, accessible_toilet=Y), 35),
]

ALERTS = [
    ("elevator", "Elevator out of service (simulated)", "mg-road-metro", "high", 3),
    ("platform", "Platform change announced (simulated)", "ksr-rail", "medium", 2),
    ("stop", "Bus stop temporarily inaccessible (simulated)", "krm-bus", "medium", 5),
]

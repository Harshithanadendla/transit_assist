import json, os, re, secrets, sqlite3, uuid
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
import bcrypt, jwt
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from PIL import Image
from pydantic import BaseModel, Field

from . import metro_gtfs, routing, scanner, seed_data, transitous

BASE = Path(__file__).resolve().parent.parent
load_dotenv(BASE / ".env")
SECRET = os.getenv("SECRET_KEY") or secrets.token_urlsafe(48)
if not os.getenv("SECRET_KEY"):
    print("WARNING: SECRET_KEY not set - using a random key; logins reset on restart. See .env.example")
DB_PATH = os.getenv("DATABASE_PATH", str(BASE / "accessaid.db"))
DATABASE_URL = os.getenv("POSTGRES_URL", "").strip()
TRANSIT_API_CONTACT = os.getenv("TRANSIT_API_CONTACT", "http://localhost:5173/").strip()
IS_VERCEL = os.getenv("VERCEL") == "1"
UPLOADS = Path(os.getenv("UPLOADS_PATH", "/tmp/accessaid-uploads" if IS_VERCEL else str(BASE / "uploads")))
UPLOADS.mkdir(parents=True, exist_ok=True)
MAX_UPLOAD = (4 if IS_VERCEL else 5) * 1024 * 1024
FRONTEND_DIST = BASE.parent / "frontend" / "dist"
RESET_TOKENS = {}  # demo only: token -> (email, expiry)

app = FastAPI(title="Smart Accessible Public Transport Assistance System API", version="1.0.0")
app.add_middleware(CORSMiddleware, allow_origins=os.getenv("CORS_ORIGINS", "http://localhost:5173").split(","),
                   allow_methods=["*"], allow_headers=["*"])
app.mount("/uploads", StaticFiles(directory=UPLOADS), name="uploads")


def now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


@contextmanager
def conn():
    if DATABASE_URL:
        import psycopg
        from psycopg.rows import dict_row
        c = psycopg.connect(DATABASE_URL, row_factory=dict_row)
    else:
        c = sqlite3.connect(DB_PATH)
        c.row_factory = sqlite3.Row
    try:
        with c:
            yield c
    finally:
        c.close()


def query(sql, args=()):
    with conn() as c:
        statement = sql.replace("?", "%s") if DATABASE_URL else sql
        return [dict(r) for r in c.execute(statement, args).fetchall()]


def one(sql, args=()):
    r = query(sql, args)
    return r[0] if r else None


def run(sql, args=()):
    with conn() as c:
        if DATABASE_URL:
            statement = sql.replace("?", "%s")
            if statement.lstrip().upper().startswith("INSERT"):
                statement += " RETURNING id"
                return c.execute(statement, args).fetchone()["id"]
            c.execute(statement, args)
            return None
        return c.execute(sql, args).lastrowid


def hash_pw(p):
    return bcrypt.hashpw(p.encode(), bcrypt.gensalt()).decode()


def check_pw(p, h):
    try:
        return bcrypt.checkpw(p.encode(), h.encode())
    except ValueError:
        return False


DEFAULT_PREFS = {"voice_guidance": False, "speech_rate": 1.0, "language": "en-IN", "high_contrast": False,
                 "large_text": False, "vibration": True, "audio_notifications": True, "visual_notifications": True,
                 "avoid_stairs": False, "avoid_inaccessible": False, "wheelchair_vehicles": False,
                 "boarding_assistance": False}


def public_user(u):
    return {"id": u["id"], "name": u["name"], "email": u["email"], "role": u["role"],
            "needs": json.loads(u["needs"]), "prefs": {**DEFAULT_PREFS, **json.loads(u["prefs"])},
            "contacts": json.loads(u["contacts"])}


def init_db():
    schema = Path(__file__).parent / ("schema_postgres.sql" if DATABASE_URL else "schema.sql")
    with conn() as c:
        if DATABASE_URL:
            for statement in schema.read_text().split(";"):
                if statement.strip():
                    c.execute(statement)
        else:
            c.executescript(schema.read_text())
    seed_demo = os.getenv("SEED_DEMO", "0" if IS_VERCEL else "1")
    if seed_demo == "1" and not one("SELECT id FROM users LIMIT 1"):
        seed()


def seed():
    t = datetime.now(timezone.utc)
    for pid, name, typ, lat, lon, lines, facs, age in seed_data.PLACES:
        lc = (t - timedelta(days=age)).isoformat(timespec="seconds") if age is not None else None
        run("INSERT INTO places VALUES(?,?,?,?,?,?,?,?,?)",
            (pid, name, typ, lat, lon, json.dumps(lines), json.dumps(facs), lc, "Simulated demo data"))
    run("INSERT INTO users(name,email,password_hash,role,needs,prefs,contacts,created_at) VALUES(?,?,?,?,?,?,?,?)",
        ("Demo User", "demo@accessaid.test", hash_pw("Demo@1234"), "user", json.dumps(["Blind"]),
         json.dumps({"voice_guidance": True, "audio_notifications": True, "speech_rate": 1.0}),
         json.dumps([{"name": "Demo Contact (sample)", "phone": "+91 00000 00000"}]), now()))
    run("INSERT INTO users(name,email,password_hash,role,needs,prefs,contacts,created_at) VALUES(?,?,?,?,?,?,?,?)",
        ("Demo Admin", "admin@accessaid.test", hash_pw("Admin@1234"), "admin", "[]", "{}", "[]", now()))
    for typ, title, pid, sev, hrs in seed_data.ALERTS:
        pl = one("SELECT name FROM places WHERE id=?", (pid,))
        run("INSERT INTO alerts(type,title,place_id,place_name,severity,source,created_at) VALUES(?,?,?,?,?,?,?)",
            (typ, title, pid, pl["name"], sev, "Simulated demo", (t - timedelta(hours=hrs)).isoformat(timespec="seconds")))
    for cat, loc, desc, sev, st in [("Broken ramp", "KR Market Bus Stop", "Ramp surface cracked (sample report).", "high", "Under Review"),
                                    ("Blocked footpath", "Koramangala BDA Complex", "Vehicles parked on footpath (sample report).", "medium", "Submitted"),
                                    ("Non-functional elevator", "MG Road Metro", "Elevator not working (sample report).", "high", "Verified")]:
        run("INSERT INTO reports(user_id,category,location,description,severity,status,created_at,simulated) VALUES(1,?,?,?,?,?,?,1)",
            (cat, loc, desc, sev, st, now()))
    for o, d, m, mins, saved in [("Majestic Metro Interchange", "Cubbon Park", "metro", 12, 4),
                                 ("KSR Bengaluru City Junction", "Victoria Hospital", "bus", 18, 6),
                                 ("Indiranagar Metro", "MG Road Metro", "metro", 9, 3)]:
        run("INSERT INTO journeys(user_id,origin,destination,mode,minutes,minutes_saved,status,simulated,created_at) VALUES(1,?,?,?,?,?,'completed',1,?)",
            (o, d, m, mins, saved, now()))
    notify_all("alert", "Welcome to the demo", "All transport, accessibility and alert data in this build is simulated.")


def notify_all(typ, title, body=""):
    for u in query("SELECT id FROM users WHERE role='user'"):
        run("INSERT INTO notifications(user_id,type,title,body,created_at) VALUES(?,?,?,?,?)", (u["id"], typ, title, body, now()))


@app.on_event("startup")
def startup():
    if IS_VERCEL and not DATABASE_URL:
        raise RuntimeError("DATABASE_URL is required on Vercel; SQLite is not persistent across serverless invocations.")
    if IS_VERCEL and not os.getenv("SECRET_KEY"):
        raise RuntimeError("SECRET_KEY is required on Vercel so login tokens remain valid across instances.")
    init_db()


# ---------- auth ----------
def make_token(uid, role, remember):
    exp = datetime.now(timezone.utc) + (timedelta(days=30) if remember else timedelta(hours=12))
    return jwt.encode({"sub": str(uid), "role": role, "exp": exp}, SECRET, algorithm="HS256")


def current_user(authorization: str = Header(default="")):
    if not authorization.startswith("Bearer "):
        raise HTTPException(401, "Please log in.")
    try:
        data = jwt.decode(authorization[7:], SECRET, algorithms=["HS256"])
    except jwt.PyJWTError:
        raise HTTPException(401, "Your session has expired. Please log in again.")
    u = one("SELECT * FROM users WHERE id=?", (int(data["sub"]),))
    if not u:
        raise HTTPException(401, "Account not found.")
    return u


def admin_user(u=Depends(current_user)):
    if u["role"] != "admin":
        raise HTTPException(403, "Administrator access required.")
    return u


EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def validate_password(p):
    if len(p) < 8 or not re.search(r"[A-Za-z]", p) or not re.search(r"\d", p):
        raise HTTPException(422, "Password must be at least 8 characters and include a letter and a number.")


class RegisterIn(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    email: str
    password: str
    needs: list[str] = []
    prefs: dict = {}


class LoginIn(BaseModel):
    email: str
    password: str
    remember: bool = False


@app.post("/api/auth/register")
def register(b: RegisterIn):
    email = b.email.strip().lower()
    if not EMAIL.match(email):
        raise HTTPException(422, "Enter a valid email address.")
    validate_password(b.password)
    if one("SELECT id FROM users WHERE email=?", (email,)):
        raise HTTPException(409, "An account with this email already exists.")
    uid = run("INSERT INTO users(name,email,password_hash,needs,prefs,created_at) VALUES(?,?,?,?,?,?)",
              (b.name.strip(), email, hash_pw(b.password), json.dumps(b.needs[:12]), json.dumps(b.prefs), now()))
    u = one("SELECT * FROM users WHERE id=?", (uid,))
    return {"token": make_token(uid, u["role"], False), "user": public_user(u)}


@app.post("/api/auth/login")
def login(b: LoginIn):
    u = one("SELECT * FROM users WHERE email=?", (b.email.strip().lower(),))
    if not u or not check_pw(b.password, u["password_hash"]):
        raise HTTPException(401, "Email or password is incorrect.")
    return {"token": make_token(u["id"], u["role"], b.remember), "user": public_user(u)}


@app.get("/api/auth/me")
def me(u=Depends(current_user)):
    return public_user(u)


class ForgotIn(BaseModel):
    email: str


class ResetIn(BaseModel):
    token: str
    password: str


@app.post("/api/auth/forgot")
def forgot(b: ForgotIn):
    email = b.email.strip().lower()
    if one("SELECT id FROM users WHERE email=?", (email,)):
        tok = secrets.token_urlsafe(16)
        RESET_TOKENS[tok] = (email, datetime.now(timezone.utc) + timedelta(minutes=15))
        print(f"[DEMO MODE] Password reset token for {email}: {tok}  (no email service is connected)")
    return {"message": "If that email is registered, a reset code has been issued. In demo mode the code is printed in the backend terminal."}


@app.post("/api/auth/reset")
def reset(b: ResetIn):
    validate_password(b.password)
    item = RESET_TOKENS.pop(b.token, None)
    if not item or item[1] < datetime.now(timezone.utc):
        raise HTTPException(400, "That reset code is invalid or has expired.")
    run("UPDATE users SET password_hash=? WHERE email=?", (hash_pw(b.password), item[0]))
    return {"message": "Password updated. You can now log in."}


class ProfileIn(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=80)
    needs: list[str] | None = None
    prefs: dict | None = None
    contacts: list[dict] | None = None


@app.put("/api/profile")
def update_profile(b: ProfileIn, u=Depends(current_user)):
    if b.name is not None:
        run("UPDATE users SET name=? WHERE id=?", (b.name.strip(), u["id"]))
    if b.needs is not None:
        run("UPDATE users SET needs=? WHERE id=?", (json.dumps(b.needs[:12]), u["id"]))
    if b.prefs is not None:
        clean = {k: v for k, v in b.prefs.items() if k in DEFAULT_PREFS}
        run("UPDATE users SET prefs=? WHERE id=?", (json.dumps(clean), u["id"]))
    if b.contacts is not None:
        c = [{"name": str(x.get("name", ""))[:60], "phone": str(x.get("phone", ""))[:30]} for x in b.contacts[:5] if x.get("name")]
        run("UPDATE users SET contacts=? WHERE id=?", (json.dumps(c), u["id"]))
    return public_user(one("SELECT * FROM users WHERE id=?", (u["id"],)))


# ---------- places / routes ----------
def load_places():
    out = query("SELECT * FROM places")
    for p in out:
        p["lines"] = json.loads(p["lines"])
        p["facilities"] = json.loads(p["facilities"])
    return out


@app.get("/api/places")
def places(u=Depends(current_user)):
    reports = query("SELECT place_id, COUNT(*) n FROM reports WHERE place_id IS NOT NULL AND status!='Resolved' GROUP BY place_id")
    cnt = {r["place_id"]: r["n"] for r in reports}
    out = load_places()
    for p in out:
        p["open_reports"] = cnt.get(p["id"], 0)
    return out


class PlaceIn(BaseModel):
    id: str = Field(pattern=r"^[a-z0-9-]{3,40}$")
    name: str = Field(min_length=2, max_length=100)
    type: str = Field(pattern="^(metro|rail|bus|poi)$")
    lat: float = Field(ge=-90, le=90)
    lon: float = Field(ge=-180, le=180)
    lines: list[str] = []
    facilities: list[dict] = []


class TransitRouteIn(BaseModel):
    origin: str | None = Field(default=None, min_length=2, max_length=160)
    origin_lat: float | None = Field(default=None, ge=-90, le=90)
    origin_lon: float | None = Field(default=None, ge=-180, le=180)
    destination: str = Field(min_length=2, max_length=160)
    mode: str = Field(default="any", pattern="^(any|bus|metro|train|walk)$")


@app.get("/api/transit/status")
def transit_status(u=Depends(current_user)):
    return {"provider": "Transitous BMTC + BMRCL GTFS", "configured": bool(TRANSIT_API_CONTACT)}


@app.post("/api/transit/routes")
def transit_routes(b: TransitRouteIn, u=Depends(current_user)):
    if not TRANSIT_API_CONTACT:
        raise HTTPException(503, "Set TRANSIT_API_CONTACT in backend/.env so the free Transitous service can identify this app.")
    if (b.origin_lat is None) != (b.origin_lon is None) or (not b.origin and b.origin_lat is None):
        raise HTTPException(422, "Provide a place name or both coordinates for the starting location.")
    if b.mode == "walk":
        raise HTTPException(422, "Walking-only routes use the local planner. Choose bus, metro, train, or any for transit.")
    origin = b.origin.strip() if b.origin else {"lat": b.origin_lat, "lon": b.origin_lon}
    try:
        resolved_origin = transitous.resolve_place(origin, TRANSIT_API_CONTACT)
        resolved_destination = transitous.resolve_place(b.destination.strip(), TRANSIT_API_CONTACT)
    except transitous.TransitProviderError as exc:
        status = 422 if str(exc).startswith("I couldn't match") else 502
        raise HTTPException(status, str(exc)) from exc
    routes, errors = [], []
    try:
        if b.mode != "metro":
            routes.extend(transitous.plan(resolved_origin, resolved_destination, TRANSIT_API_CONTACT, b.mode)["routes"])
    except transitous.TransitProviderError as exc:
        errors.append(str(exc))
    if b.mode in ("any", "metro"):
        try:
            routes.extend(metro_gtfs.plan(resolved_origin, resolved_destination, TRANSIT_API_CONTACT))
        except metro_gtfs.MetroFeedError as exc:
            errors.append(str(exc))
    routes.sort(key=lambda route: (route["minutes"], route["transfers"]))
    result = {"origin": {"name": resolved_origin["name"], "lat": resolved_origin["lat"], "lon": resolved_origin["lon"]},
              "destination": {"name": resolved_destination["name"], "lat": resolved_destination["lat"], "lon": resolved_destination["lon"]},
              "routes": routes[:8], "source": "free_bengaluru_transit",
              "warnings": errors,
              "method": "BMTC routes use Transitous community GTFS data; Namma Metro uses a community GTFS feed based on BMRCL timetables. Live status is shown only when the feed reports it. Metro times are scheduled, not live."}
    if not routes:
        result["message"] = errors[0] if errors else "No scheduled transit routes were found for these locations and current service day. Try a nearby stop or a different mode."
    return result


@app.post("/api/admin/places")
def save_place(b: PlaceIn, a=Depends(admin_user)):
    facs = []
    for f in b.facilities:
        key = f.get("key")
        if key in seed_data.LABELS and f.get("value") in ("yes", "no", "unknown") and f.get("evidence") in ("verified", "reported", "unknown"):
            facs.append({"key": key, "label": seed_data.LABELS[key], "value": f["value"], "evidence": f["evidence"]})
    run("INSERT INTO places VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name, type=excluded.type, lat=excluded.lat, lon=excluded.lon, lines=excluded.lines, facilities=excluded.facilities, last_checked=excluded.last_checked, source=excluded.source",
        (b.id, b.name, b.type, b.lat, b.lon, json.dumps(b.lines), json.dumps(facs), now(), f"Admin: {a['email']}"))
    return {"ok": True}


@app.get("/api/routes")
def routes(from_id: str | None = None, from_lat: float | None = None, from_lon: float | None = None, to_id: str = "",
           mode: str = "any", u=Depends(current_user)):
    pl = load_places()
    byid = {p["id"]: p for p in pl}
    if from_id:
        if from_id not in byid:
            raise HTTPException(404, "Unknown starting place.")
        o = byid[from_id]
    elif from_lat is not None and from_lon is not None:
        o = {"id": None, "name": "Your location", "lat": from_lat, "lon": from_lon}
    else:
        raise HTTPException(422, "Provide a starting place or your location.")
    if to_id not in byid:
        raise HTTPException(404, "Unknown destination.")
    if mode not in ("any", "bus", "metro", "train", "walk"):
        raise HTTPException(422, "Unknown mode.")
    alerts = query("SELECT * FROM alerts")
    rs = routing.build(o, byid[to_id], pl, alerts, mode)
    return {"origin": {"name": o["name"], "lat": o["lat"], "lon": o["lon"]},
            "destination": {"name": byid[to_id]["name"], "lat": byid[to_id]["lat"], "lon": byid[to_id]["lon"]},
            "routes": rs,
            "method": "Distances use straight-line geometry between stored coordinates. Durations are estimates from assumed average speeds, not live timetables. Scores use only known facility data."}


# ---------- alerts ----------
@app.get("/api/alerts")
def alerts(u=Depends(current_user)):
    return query("SELECT * FROM alerts ORDER BY id DESC")


class AlertIn(BaseModel):
    type: str = Field(pattern="^(elevator|escalator|missed_bus|platform|stop|obstruction|interruption)$")
    place_id: str
    severity: str = Field(default="medium", pattern="^(low|medium|high)$")


TITLES = {"elevator": "Elevator unavailable", "escalator": "Escalator unavailable", "missed_bus": "Bus missed",
          "platform": "Platform changed", "stop": "Bus stop temporarily inaccessible",
          "obstruction": "Route obstruction", "interruption": "Unexpected route interruption"}


@app.post("/api/alerts")
def create_alert(b: AlertIn, u=Depends(current_user)):
    pl = one("SELECT name FROM places WHERE id=?", (b.place_id,))
    if not pl:
        raise HTTPException(404, "Unknown place.")
    src = "Admin-entered (simulated)" if u["role"] == "admin" else "Demo trigger by user (simulated)"
    title = f"{TITLES[b.type]} (simulated)"
    aid = run("INSERT INTO alerts(type,title,place_id,place_name,severity,source,created_at) VALUES(?,?,?,?,?,?,?)",
              (b.type, title, b.place_id, pl["name"], b.severity, src, now()))
    notify_all("alert", title, f"Affects {pl['name']}. Open Alerts to see alternative routes.")
    return one("SELECT * FROM alerts WHERE id=?", (aid,))


@app.patch("/api/alerts/{aid}/resolve")
def resolve_alert(aid: int, a=Depends(admin_user)):
    run("UPDATE alerts SET status='resolved', resolved_at=? WHERE id=?", (now(), aid))
    return {"ok": True}


# ---------- notifications ----------
@app.get("/api/notifications")
def notifications(u=Depends(current_user)):
    return query("SELECT * FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 50", (u["id"],))


@app.post("/api/notifications/read")
def read_notifications(u=Depends(current_user)):
    run("UPDATE notifications SET read=1 WHERE user_id=?", (u["id"],))
    return {"ok": True}


# ---------- reports ----------
CATEGORIES = ["Broken ramp", "Blocked footpath", "Non-functional elevator", "Inaccessible bus stop",
              "Unsafe boarding conditions", "Missing audio announcements", "Incorrect location data", "Other barrier"]
STATUSES = ["Submitted", "Under Review", "Verified", "Resolved"]


def save_image(f: UploadFile):
    data = f.file.read(MAX_UPLOAD + 1)
    if len(data) > MAX_UPLOAD:
        raise HTTPException(413, "Image is larger than 5 MB.")
    name = f"{uuid.uuid4().hex}.png"
    path = UPLOADS / name
    try:
        import io
        with Image.open(io.BytesIO(data)) as im:
            im.verify()
        with Image.open(io.BytesIO(data)) as im:
            im.convert("RGB").save(path, "PNG")  # re-encode: strips metadata and any embedded payload
    except Exception:
        raise HTTPException(422, "That file is not a valid image (use JPG, PNG or WebP).")
    return name, path


@app.post("/api/reports")
def create_report(category: str = Form(...), location: str = Form(..., max_length=160), description: str = Form(..., min_length=5, max_length=2000),
                  severity: str = Form("medium"), occurred_at: str = Form(""), place_id: str = Form(""),
                  image: UploadFile | None = File(None), u=Depends(current_user)):
    if category not in CATEGORIES:
        raise HTTPException(422, "Choose a valid category.")
    if severity not in ("low", "medium", "high"):
        raise HTTPException(422, "Choose a valid severity.")
    if IS_VERCEL and image and image.filename:
        raise HTTPException(503, "Report photo uploads need persistent object storage, which is not configured for this deployment.")
    img = save_image(image)[0] if image and image.filename else None
    rid = run("INSERT INTO reports(user_id,category,location,place_id,description,severity,image,occurred_at,created_at) VALUES(?,?,?,?,?,?,?,?,?)",
              (u["id"], category, location, place_id or None, description, severity, img, occurred_at or now(), now()))
    return one("SELECT * FROM reports WHERE id=?", (rid,))


@app.get("/api/reports")
def my_reports(u=Depends(current_user)):
    return query("SELECT * FROM reports WHERE user_id=? ORDER BY id DESC", (u["id"],))


class ReportPatch(BaseModel):
    status: str
    admin_note: str | None = None


@app.get("/api/admin/reports")
def all_reports(a=Depends(admin_user)):
    return query("SELECT r.*, u.name AS reporter FROM reports r LEFT JOIN users u ON u.id=r.user_id ORDER BY r.id DESC")


@app.patch("/api/admin/reports/{rid}")
def patch_report(rid: int, b: ReportPatch, a=Depends(admin_user)):
    if b.status not in STATUSES:
        raise HTTPException(422, "Unknown status.")
    run("UPDATE reports SET status=?, admin_note=? WHERE id=?", (b.status, b.admin_note, rid))
    r = one("SELECT * FROM reports WHERE id=?", (rid,))
    if r:
        run("INSERT INTO notifications(user_id,type,title,body,created_at) VALUES(?,?,?,?,?)",
            (r["user_id"], "report", f"Report #{rid} is now {b.status}", r["category"], now()))
    return r


# ---------- scanner ----------
@app.post("/api/scan")
def scan(image: UploadFile = File(...), u=Depends(current_user)):
    name, path = save_image(image)
    try:
        res = scanner.analyze(str(path))
    finally:
        path.unlink(missing_ok=True)  # scanner images are not retained
    return res


# ---------- journeys / dashboard ----------
class JourneyIn(BaseModel):
    origin: str
    destination: str
    mode: str
    minutes: int = 0
    minutes_saved: int = 0
    status: str = "completed"


@app.post("/api/journeys")
def save_journey(b: JourneyIn, u=Depends(current_user)):
    run("INSERT INTO journeys(user_id,origin,destination,mode,minutes,minutes_saved,status,created_at) VALUES(?,?,?,?,?,?,?,?)",
        (u["id"], b.origin[:100], b.destination[:100], b.mode, max(0, b.minutes), max(0, b.minutes_saved), b.status, now()))
    return {"ok": True}


@app.get("/api/dashboard")
def dashboard(u=Depends(current_user)):
    j = query("SELECT * FROM journeys WHERE user_id=? ORDER BY id DESC", (u["id"],))
    done = [x for x in j if x["status"] == "completed"]
    return {"journeys_completed": len(done), "minutes_saved": sum(x["minutes_saved"] for x in done),
            "reports": one("SELECT COUNT(*) n FROM reports WHERE user_id=?", (u["id"],))["n"],
            "alerts": one("SELECT COUNT(*) n FROM alerts WHERE status='active'")["n"],
            "recent_journeys": j[:5], "includes_simulated": any(x["simulated"] for x in j[:5])}


# ---------- emergency ----------
class EmergencyIn(BaseModel):
    note: str = ""
    share_location: bool = False
    lat: float | None = None
    lon: float | None = None


@app.post("/api/emergency")
def emergency(b: EmergencyIn, u=Depends(current_user)):
    lat, lon = (b.lat, b.lon) if b.share_location else (None, None)
    eid = run("INSERT INTO emergencies(user_id,status,note,lat,lon,created_at) VALUES(?,?,?,?,?,?)",
              (u["id"], "requested", b.note[:300], lat, lon, now()))
    return {"id": eid, "status": "requested",
            "message": "Your request was recorded in this system. No emergency service has been contacted automatically; no verified integration is connected. If you are in danger, call your local emergency number now."}


@app.post("/api/emergency/{eid}/cancel")
def cancel_emergency(eid: int, u=Depends(current_user)):
    run("UPDATE emergencies SET status='cancelled', cancelled_at=? WHERE id=? AND user_id=?", (now(), eid, u["id"]))
    return {"status": "cancelled"}


# ---------- admin ----------
@app.get("/api/admin/users")
def admin_users(a=Depends(admin_user)):
    us = query("SELECT id,name,email,role,needs,created_at FROM users ORDER BY id")
    for x in us:
        x["needs"] = json.loads(x["needs"])
    return us


@app.get("/api/admin/stats")
def admin_stats(a=Depends(admin_user)):
    return {"users": one("SELECT COUNT(*) n FROM users")["n"], "journeys": one("SELECT COUNT(*) n FROM journeys")["n"],
            "emergencies": one("SELECT COUNT(*) n FROM emergencies")["n"],
            "by_category": query("SELECT category name, COUNT(*) value FROM reports GROUP BY category ORDER BY value DESC"),
            "by_location": query("SELECT location name, COUNT(*) value FROM reports GROUP BY location ORDER BY value DESC LIMIT 8"),
            "by_status": query("SELECT status name, COUNT(*) value FROM reports GROUP BY status"),
            "resolved": one("SELECT COUNT(*) n FROM reports WHERE status='Resolved'")["n"],
            "unresolved": one("SELECT COUNT(*) n FROM reports WHERE status!='Resolved'")["n"]}


@app.get("/api/health")
def health():
    return {"status": "ok", "scanner_mode": os.getenv("SCANNER_MODE", "demo")}


def frontend_file(path=""):
    root = FRONTEND_DIST.resolve()
    index = root / "index.html"
    if path == "api" or path.startswith("api/"):
        raise HTTPException(404, "API endpoint not found.")
    if not index.is_file():
        raise HTTPException(404, "Frontend build is missing.")
    requested = (root / path).resolve()
    try:
        requested.relative_to(root)
    except ValueError:
        raise HTTPException(404, "File not found.")
    return FileResponse(requested if path and requested.is_file() else index)


@app.get("/", include_in_schema=False)
def frontend_root():
    return frontend_file()


@app.get("/{frontend_path:path}", include_in_schema=False)
def frontend_page(frontend_path: str):
    return frontend_file(frontend_path)

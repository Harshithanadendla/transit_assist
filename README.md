# Smart Accessible Public Transport Assistance System

Voice-first, accessibility-aware public transport assistant (final-year project). React + Vite frontend, FastAPI backend, SQLite database, Leaflet/OpenStreetMap, Web Speech API.

## Quick start (Windows, VS Code)
Prerequisites: **Python 3.10+** and **Node.js 18+**.

Terminal 1 (backend):
```
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
python -c "import secrets;print(secrets.token_urlsafe(48))"   (paste the output after SECRET_KEY= in .env)
uvicorn app.main:app --reload --port 8000
```
Terminal 2 (frontend):
```
cd frontend
npm install
npm run dev
```
Open http://localhost:5173. (macOS/Linux: use `source .venv/bin/activate` and `cp`.) `run-backend.bat` / `run-frontend.bat` do the same on Windows.

**Demo logins:** traveller `demo@accessaid.test` / `Demo@1234` · admin `admin@accessaid.test` / `Admin@1234`.
Use **Chrome or Edge** for speech recognition. Microphone and location need `localhost` or HTTPS and your permission.

## Structure
```
backend/app/main.py      API, auth (bcrypt + JWT), validation, uploads
backend/app/routing.py   route generation + accessibility scoring
backend/app/scanner.py   image scanner (demo or YOLO)
backend/app/schema.sql   database schema      seed_data.py  demo data
frontend/src/lib/voice.jsx   ACCESS VOICE (speech recognition, TTS, commands)
frontend/src/pages/*     Landing, Auth, Dashboard, Planner, Live, Scanner, Map, Alerts, Emergency, Voice, Reports, Profile/Settings, Admin
docs/API.md              API reference (Swagger at /docs)
```

## What is real and what is simulated
| Feature | Status |
|---|---|
| Registration, login, bcrypt hashing, JWT sessions, roles (user/admin) | **Real** |
| Voice recognition + spoken replies + voice commands | **Real** (browser Web Speech API; recognition needs Chrome/Edge/Safari; typed fallback provided) |
| Text-to-speech, mute/pause/resume/repeat/speed/language | **Real** (voices depend on your device) |
| Reports, uploads (validated, re-encoded), statuses, admin review, analytics | **Real** (stored in SQLite) |
| Map tiles, markers, filters | **Real** OpenStreetMap tiles; **place data is simulated** |
| Routes | Free BMTC/Metro GTFS-based routes and schedules are connected; **live vehicle arrival data is not currently present in the Bangalore feeds**. Metro intermediate stop timings may be approximated by the source. |
| Accessibility facility data, alerts, sample reports/journeys | **Simulated demo data**, labelled. Nothing starts as "verified"; only an admin can mark evidence verified. |
| Live journey progress | **Simulated** timer. Optional real GPS shows straight-line distance only. |
| AI scanner | **Demo mode** gives simulated findings (clearly labelled). Real detection with YOLO when `SCANNER_MODE=yolo` (see below). Image brightness/size checks are real. |
| Emergency | Records a request in this system only. **No emergency service is contacted.** |
| Disruptions | Simulated; no live transit feed. |
| Password reset | Demo: code printed to backend console (no email service). |

Accessibility scores use only known facility data (verified weight 1.0, reported 0.6); unknown data is excluded and shown as lower "data coverage". Active alerts reduce a route's score by 15 each.

## Enabling the real AI scanner
```
pip install ultralytics opencv-python
```
In `.env`: `SCANNER_MODE=yolo`. A stock YOLO model only finds generic objects (people, bicycles, cars...) which are reported as *possible obstacles*. To detect ramps, potholes or stairs, train your own model on a labelled dataset and set `YOLO_MODEL_PATH=path\to\best.pt`.

## Configuration notes
- **Database:** SQLite is used when `DATABASE_URL` is empty. Set it in `backend/.env` to a Supabase PostgreSQL connection string to store backend data in Supabase. On first start, the backend creates the PostgreSQL schema. Keep this connection string private; it contains the database password.
- **Realtime alerts:** Supabase Realtime broadcasts alert inserts and updates to the dashboard and alerts page. The browser uses only the Supabase project URL and anon/publishable key; private user data continues to use the authenticated FastAPI API.
- **Transit routes:** no paid API key is required. BMTC routes use the free Transitous planner; Namma Metro options use a free community GTFS feed based on BMRCL timetables. Live status is shown only when the feed provides it.
- **Local sample planner:** `/api/routes` remains available for the small demo place list. Voice and the visual planner use `/api/transit/routes` for free Bangalore open-data routes.
- **Security for production:** serve over HTTPS, move the token to an httpOnly cookie, add rate limiting, and set `CORS_ORIGINS`. Never commit `.env`.
- No API keys are required to run the demo.

## Connect Supabase
1. Create a Supabase project and copy `backend/.env.example` to `backend/.env`. Set `DATABASE_URL` to the project's PostgreSQL connection string (the session pooler string works well from local development), and keep `SECRET_KEY` set. `DATABASE_PATH` is ignored when `DATABASE_URL` is set.
2. Start the backend once. It creates the tables and enables row-level security. Set `SEED_DEMO=0` before first startup if you do not want sample accounts and data.
3. Copy `frontend/.env.example` to `frontend/.env.local`. Set `VITE_SUPABASE_URL` to the project URL and `VITE_SUPABASE_ANON_KEY` to the anon/publishable key. Never put the service-role key in the frontend.
4. In the Supabase SQL editor, run this once to allow public read-only alert events and publish the alerts table. If the table is already in the publication, skip the `ALTER PUBLICATION` statement.

```sql
CREATE POLICY "Public can read alerts" ON public.alerts
	FOR SELECT TO anon, authenticated USING (true);
ALTER PUBLICATION supabase_realtime ADD TABLE public.alerts;
```

Restart the frontend after adding its environment values. Alert inserts and status changes then appear without refreshing. Alerts are still demo records; this does not connect a real transport feed. User profiles, reports, emergency requests, and notifications are not exposed through the browser's Supabase key.

## Deploy to Vercel
The repo includes a Vercel FastAPI entrypoint and builds the Vite frontend into the same deployment. Import the repository at [vercel.com/new](https://vercel.com/new) with the project root set to this repository; Vercel will use `vercel.json`.

Add these environment variables in Vercel Project Settings before deploying:
- `DATABASE_URL`: Supabase PostgreSQL connection string. Required; Vercel's function filesystem is not persistent.
- `SECRET_KEY`: generate a long random value locally. Required so JWT sessions remain valid across function instances.
- `SEED_DEMO=0`: prevents demo accounts from being seeded in production.
- `TRANSIT_API_CONTACT`: your deployed app URL, used in requests to Transitous.
- `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`: optional, for Supabase Realtime alert updates. These are embedded during the frontend build.

Redeploy after setting environment variables. Report-photo uploads are disabled on Vercel until durable object storage is configured; the serverless filesystem is temporary. Scanner uploads are temporary by design. Do not deploy with SQLite as the production database.

## Free Bengaluru transit sources
No Google billing or API key is required. Set `TRANSIT_API_CONTACT` in `backend/.env` to a public app URL or contact URL; the value is sent in the Transitous User-Agent. For local development, `http://localhost:5173/` is the default.

- BMTC: Transitous' free hosted planner uses community GTFS sources. Its public API is best-effort, intended for open-source non-commercial apps, requires attribution, and asks users making more than 720 requests per day to coordinate with the project. See the [Transitous API usage policy](https://transitous.org/api/) and [source list](https://transitous.org/sources/). The current BMTC results tested here were schedule-derived (`realTime: false`). The underlying community dataset says Namma BMTC 2.0 data can contain incorrect stop timings and interpolated arrivals.
- Namma Metro: the app downloads the [community BMRCL GTFS feed](https://github.com/Vonter/bmrcl-gtfs), derived from BMRCL-published timetables and OpenStreetMap station locations. Its maintainers note that some intermediate times are approximated. Metro results are scheduled, not live.
- Both data projects use ODbL terms; preserve attribution and share-alike obligations for redistributed/adapted database data. The Planner links Transitous and OpenStreetMap attribution.

Transitous' hosted service requires this project to be open-source and non-commercial under its usage policy. If the project will not be published under an open-source license, use the linked GTFS feeds with a self-hosted router instead. This integration does not claim live arrivals unless the provider's per-leg realtime flag is true; the live-journey progress display remains a simulation. Accessibility and platform data are not independently verified.

## Voice commands
"Plan a journey from Indiranagar Metro to Lalbagh" · "Find the nearest accessible bus stop" · "Start journey" · "Which bus should I board" · "How much time is left" · "Where should I get down" · "Is there an elevator at MG Road Metro" · "Find an alternative route" · "Read my notifications" · "Report an obstacle" · "Call for assistance" · "Open alerts" · repeat / pause / resume / slower / faster / mute / help.
Shortcuts: Alt+V talk, Alt+R repeat, Alt+E emergency, Alt+H help, Alt+M mute, Esc stop speaking.

## Known limitations
Voice commands are English keyword matching, not a language model. The live feed integrations are best-effort community datasets, not official real-time tracking. Screen-reader support (NVDA/VoiceOver) follows semantic HTML and ARIA practice but has not been tested with those tools here; please test before relying on it.

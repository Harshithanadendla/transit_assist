# API reference
Base URL `http://localhost:8000`. Interactive docs (Swagger): `http://localhost:8000/docs`.
Authenticated routes need header `Authorization: Bearer <token>`. Admin routes need role `admin` (HTTP 403 otherwise).

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | /api/auth/register | – | Create account `{name,email,password,needs[],prefs{}}` |
| POST | /api/auth/login | – | `{email,password,remember}` → `{token,user}` |
| GET | /api/auth/me | user | Current user |
| POST | /api/auth/forgot, /api/auth/reset | – | Demo password reset (code printed in backend console) |
| PUT | /api/profile | user | Update name, needs, prefs, contacts |
| GET | /api/places | user | Stations/stops/places with facilities, evidence, open report count |
| GET | /api/routes?from_id=\|from_lat&from_lon&to_id&mode | user | Route alternatives with accessibility assessment |
| GET/POST | /api/alerts | user | List / trigger simulated disruption |
| PATCH | /api/alerts/{id}/resolve | admin | Resolve alert |
| GET, POST | /api/notifications, /api/notifications/read | user | Notification centre |
| GET/POST | /api/reports | user | Own reports / create (multipart, optional `image`) |
| GET | /api/admin/reports | admin | All reports |
| PATCH | /api/admin/reports/{id} | admin | `{status: Submitted\|Under Review\|Verified\|Resolved, admin_note}` |
| POST | /api/scan | user | Multipart `image` → scan result (demo or YOLO) |
| POST/GET | /api/journeys, /api/dashboard | user | Save completed journey / dashboard stats |
| POST | /api/emergency, /api/emergency/{id}/cancel | user | Record / cancel assistance request (no external service is contacted) |
| GET | /api/admin/users, /api/admin/stats | admin | Users and analytics |
| POST | /api/admin/places | admin | Add/update a location and facility evidence |
| GET | /api/health | – | Status |

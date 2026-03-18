# Cask Crusaders — Blind Bourbon Tasting App

A full-stack web app for hosting blind bourbon tasting events with 3–6 friends. Tasters score anonymous bourbons, then the organizer reveals the real names and rankings.

---

## Quick Start

```bash
# 1. Install all dependencies (root + server + client)
npm run install:all

# 2. Start both servers
npm run dev
```

- **Frontend**: http://localhost:5173
- **Backend API**: http://localhost:3001

---

## Login Credentials

| Role       | Username   | Password     |
|------------|------------|--------------|
| Organizer  | organizer  | bourbon2024  |
| Taster 1   | taster1    | taster1pass  |
| Taster 2   | taster2    | taster2pass  |
| Taster 3   | taster3    | taster3pass  |
| Taster 4   | taster4    | taster4pass  |
| Taster 5   | taster5    | taster5pass  |
| Taster 6   | taster6    | taster6pass  |

---

## How to Run a Tasting Round

### Organizer Steps

1. **Login** at http://localhost:5173 with `organizer / bourbon2024`
2. Click **"+ New Round"** and give it a name (e.g. "Summer Showdown")
3. You'll be taken to **Setup** — add 2–8 bourbons by their real names
   - Each gets auto-assigned an anonymous label: Bourbon A, Bourbon B, etc.
4. Click **"🥃 Activate Round"** — tasters can now score
5. Watch the **Taster Progress** panel — see who's submitted
6. Click **"🏆 Reveal Results"** when everyone has scored (or whenever you're ready)
7. Results show the full ranking, real bourbon names, and individual taster scores

### Taster Steps

1. **Login** with your taster credentials (e.g. `taster1 / taster1pass`)
2. Wait for the organizer to activate a round
3. Score each bourbon (Bourbon A, B, C…) using the **1–10 tap buttons**
4. Optionally add tasting notes
5. Submit each score — you can edit until the organizer reveals
6. After reveal: see the full ranked results with real bourbon names

---

## Project Structure

```
/
├── package.json          # Root: runs both servers with concurrently
├── README.md
├── client/               # React frontend (Vite)
│   ├── src/
│   │   ├── App.jsx       # Root component, auth state
│   │   ├── api.js        # All API calls
│   │   ├── index.css     # Whiskey-bar aesthetic styles
│   │   └── components/
│   │       ├── Login.jsx
│   │       ├── OrganizerDashboard.jsx
│   │       ├── TasterDashboard.jsx
│   │       ├── ScoreInput.jsx
│   │       └── Results.jsx
│   └── vite.config.js    # Proxies /api to :3001
└── server/               # Express backend
    ├── index.js          # App entry point
    ├── db.js             # SQLite setup & schema
    ├── seed.js           # Seeds user accounts
    ├── middleware/
    │   └── auth.js       # Token auth middleware
    └── routes/
        ├── auth.js       # POST /login, /logout, GET /me
        ├── rounds.js     # CRUD for tasting rounds
        ├── bourbons.js   # Add/remove bourbons
        └── scores.js     # Submit/update scores
```

---

## Tech Stack

- **Frontend**: React 18 + Vite
- **Backend**: Node.js + Express
- **Database**: SQLite via `better-sqlite3`
- **Auth**: Bearer token sessions with bcrypt password hashing
- **Fonts**: Playfair Display (headers), Inter (body), JetBrains Mono (scores)

---

## Deploying to Railway

1. Push this repo to GitHub
2. Go to [railway.app](https://railway.app), create a new project, and choose **Deploy from GitHub repo**
3. In the Railway dashboard → **Variables**, add:
   ```
   SESSION_SECRET=<any long random string>
   NODE_ENV=production
   ```
4. Railway will automatically run `npm run build` then `npm start` using `railway.json`
5. Find your live URL under the **Deployments** tab

> **Note on the database:** SQLite writes to the local filesystem. Railway's filesystem is ephemeral — the `bourbon.db` file will reset on each redeploy. For a persistent production database, migrate to a Railway Postgres addon and swap `better-sqlite3` for `pg`.

---

## Notes

- The SQLite database (`server/bourbon.db`) is created automatically on first run
- Sessions last 30 days
- Tasters only see anonymous labels until the organizer reveals results
- After reveal, tasters see aggregate scores only (not other tasters' individual scores)
- The organizer can see all individual scores by clicking on a bourbon in the results view

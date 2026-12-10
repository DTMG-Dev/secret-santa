# 🎁 Secret Santa

A small, private Secret Santa app for a company team (about 35–60 people), built on the MEAN stack (MongoDB, Express, Angular, Node.js).

* **Organizer (admin):** adds people, sets rules, runs a randomized draw, and sends each person a private personal link.
* **Participant:** opens their link and sees only the one person they buy a gift for. No accounts and no login.
* Only the organizer can see the full "who got whom" list.

```
secret-santa/
├── server/                  Express API + serves the Angular build
│   ├── src/
│   │   ├── lib/draw.js      ← pure draw algorithm (single cycle, rules, backtracking)
│   │   ├── lib/tokens.js    ← personal-link tokens (HMAC lookup + AES-GCM)
│   │   ├── models/          events, participants, rules, assignments (+ admins)
│   │   ├── routes/          auth, admin, participant (/api/s/:token)
│   │   ├── services/        draw, participants, admin seeding
│   │   └── middleware/      auth (JWT cookie), CSRF origin check, errors, validation
│   ├── scripts/             seed-participants.js, gen-keys.js
│   └── tests/               Jest tests (draw, tokens, CSV, API, draw service)
├── client/                  Angular 22 (standalone components, zoneless, plain SCSS)
│   └── src/app/
│       ├── pages/participant   /s/:token: wrapped gift → "Unwrap my match"
│       ├── pages/login         /admin/login
│       ├── pages/admin         /admin: Event · Participants · Rules · Draw · Links · Results
│       └── core/               API client, guard, mock backend (dev only)
├── render.yaml              one-click Render deployment
└── package.json             root build/start scripts
```

---

## Features

**Admin**
- Event: name, gift budget, exchange date, and an optional message shown to participants.
- Participants: add, edit and remove people (name, email, team). Bulk add by pasting names (one per line) or CSV (`name,email,team`), or by uploading a `.csv` or `.txt` file.
- Rules:
  - **Exclusions:** "A must NOT give to B", optionally two-way.
  - **Fixed pairs:** "A MUST give to B".
  - **No mutual pairs** (default ON) and **Avoid same team** (optional).
- **Draw:** uses `crypto.randomInt` and always produces **one single circle** (A → B → … → A). Respects every rule, and when the rules make a draw impossible it explains which rules conflict.
- **Re-draw** re-randomizes everyone except fixed pairs. **Lock** blocks re-draws and changes to people and rules. **Unlock** requires typing `UNLOCK`.
- **Links table:** shows each person's link with Copy, Regenerate (for a leaked link) and a "Viewed?" column with the first-viewed time. **Export CSV** downloads all links.
- **Results:** a searchable Giver → Receiver table, hidden until you press **Reveal**.
- **Audit:** the date and time of every draw is stored (timestamps only).

**Participant (`/s/:token`)**
- Shows "Hi Alice!", a wrapped gift and an **Unwrap my match** button. Unwrapping shows the match, budget, date and organizer message.
- Opening the link again always shows the same person.
- Unknown links get a friendly "This link doesn't match anyone" page. The response has the same shape and the same minimum response time as a valid link.
- Before the draw: "Names haven't been drawn yet, check back later."

---

## Security design

| Concern | What we do |
|---|---|
| Participant tokens | 24 random bytes (192 bits), base64url, in the URL **path**. Generated once when a person is added and **never changed by a re-draw**. |
| Token storage | MongoDB stores **`HMAC-SHA256(TOKEN_HMAC_KEY, token)`** (unique index, used for lookup) plus **`AES-256-GCM(TOKEN_ENC_KEY, token)`** so the organizer can see and export links at any time. A database dump alone can't produce a working link. See the note below. |
| Participant API | Returns only `status`, the person's own **first name**, their **receiver's name** (after "unwrap", via POST), and public event info. Never IDs, other tokens or the list. Same body shape for valid, unknown and malformed tokens, with a **350 ms minimum response time**. |
| Viewing | The GET only greets the person. The match is returned and the view recorded by `POST /api/s/:token/reveal`, so chat link previews don't mark a link as "viewed". |
| Admin auth | One admin, seeded from env (bcrypt, cost 12). JWT in an **httpOnly, SameSite=Strict, Secure (prod)** cookie scoped to `/api`. Changing the admin password invalidates existing sessions. No sign-up. Timing-safe login (a dummy bcrypt compare runs for unknown users). |
| CSRF | SameSite=Strict cookie **plus** an Origin/Referer check on every state-changing request. |
| Rate limits | Login: 10 failed attempts per 15 min per IP. Participant endpoint: 30 requests per minute per IP. |
| Headers | `helmet` with a strict CSP (`script-src 'self'`), HSTS in production, **`Referrer-Policy: no-referrer`**, and **`Cache-Control: no-store`** on the API and every HTML page. |
| CORS | Locked to `APP_ORIGIN`. |
| Input | Every body and parameter is validated with **zod**. CSV export escapes formula injection (`=`, `+`, `-`, `@`). |
| Errors | Generic JSON errors, never stack traces. |
| Secrets | Everything comes from environment variables (`server/.env.example`). |

**Why HMAC + AES-GCM instead of a plain SHA-256 hash?** With only a hash, the server can never show a link again after it is created. That would break the always-visible links table and "Export all links as CSV": you could only export at the moment a link is generated. Keeping an AES-GCM copy means links stay retrievable, but only with `TOKEN_ENC_KEY`, which lives in the environment, never in MongoDB. Lookups use an HMAC rather than bare SHA-256, so even a stolen database plus a guessed token can't be matched without `TOKEN_HMAC_KEY`. (With 192-bit tokens a plain SHA-256 would also be safe from guessing; the HMAC is defense in depth.) **Keep both keys stable:** changing them makes every link that has already been sent stop working.

---

## Local setup

Requirements: **Node 20+** and a MongoDB database, either **MongoDB Atlas free tier** or a local `mongod`.

### 1. MongoDB

**Atlas (free):**
1. Create an account at <https://www.mongodb.com/cloud/atlas> and a free **M0** cluster.
2. *Database Access* → add a database user with a password.
3. *Network Access* → add your IP (for Render or Railway, allow `0.0.0.0/0`, since free hosts have no static IPs).
4. *Connect* → *Drivers* → copy the `mongodb+srv://…` string and add the database name, e.g. `…mongodb.net/secret-santa?retryWrites=true&w=majority`.

**Local:** `docker run -d -p 27017:27017 --name mongo mongo:7` → `mongodb://127.0.0.1:27017/secret-santa`

### 2. Configure

```bash
npm run install:all
```

```bash
cp server/.env.example server/.env
```

```bash
npm run gen-keys --prefix server
```

Paste the three generated lines into `server/.env`, then set `MONGODB_URI`, `ADMIN_USERNAME` and `ADMIN_PASSWORD` (at least 12 characters). For local development keep `APP_ORIGIN=http://localhost:4200`.

| Variable | Required | Description |
|---|---|---|
| `MONGODB_URI` | ✅ | MongoDB connection string |
| `APP_ORIGIN` | ✅ | Public URL of the app, no trailing slash (CORS, CSRF, personal links) |
| `JWT_SECRET` | ✅ | ≥ 32 chars, signs the admin session |
| `ADMIN_USERNAME` | ✅ | Admin login name |
| `ADMIN_PASSWORD` / `ADMIN_PASSWORD_HASH` | ✅ (one) | Plain password (≥ 12 chars) or a bcrypt hash |
| `TOKEN_HMAC_KEY` | ✅ | 32 bytes (base64 / hex): token lookup hash |
| `TOKEN_ENC_KEY` | ✅ | 32 bytes (base64 / hex): token encryption |
| `PORT` | | Default `3000` |
| `NODE_ENV` | | `production` enables Secure cookies + HSTS |
| `TRUST_PROXY` | | Number of proxies in front (Render/Railway: `1`) |
| `SESSION_HOURS` | | Admin session length, default `8` |

### 3. Run (two terminals)

```bash
npm run dev:server
```

```bash
npm run dev:client
```

Open <http://localhost:4200/admin>. The Angular dev server proxies `/api` to `localhost:3000`.

### UI-only mode (no database)

```bash
npm run dev:mock
```

This runs the full UI against an in-browser mock API with sample data, stored in localStorage. Sign in with `admin` / `santa-demo-pass`. Run `ssMockReset()` in the browser console to reset the data. The mock is swapped in at build time only for this configuration and is **not included** in production builds.

### Production-like local run

```bash
npm run build
```

```bash
npm start
```

Express serves the API and the Angular build from the same origin at <http://localhost:3000>. Set `APP_ORIGIN=http://localhost:3000` for this.

### Seed participants from a file

`participants.txt`: one name per line. Blank lines and lines starting with `#` are ignored. Optionally use `Name, email, team`. See `server/participants.example.txt`.

```bash
npm run seed -- ./participants.txt
```

Re-running is safe: people already present (same name and email) are skipped.

### Tests

```bash
npm test
```

The Jest tests cover the draw algorithm (single cycle, no self-match, no mutual pairs, exclusions, fixed pairs, avoid same team, impossible-rule errors, no `Math.random`), token stability across re-draws, token crypto, CSV parsing and escaping, and API behavior (security headers, CORS, CSRF, auth cookie, participant response shape and timing). They mock the Mongoose models, so no database is needed.

---

## Deploy for free: Render + MongoDB Atlas

One web service serves the API and the Angular build from the same origin.

1. Push this repo to GitHub.
2. Create the Atlas M0 cluster (see above) and allow `0.0.0.0/0` in Network Access.
3. On <https://render.com>: **New → Blueprint**, pick the repo. Render reads `render.yaml`. *(Or **New → Web Service** with build command `npm run build`, start command `npm start` and health check `/api/health`.)*
4. Set the environment variables. Generate the keys locally with `npm run gen-keys --prefix server`:
   - `MONGODB_URI`: your Atlas string
   - `APP_ORIGIN`: `https://<your-service>.onrender.com` (or your custom domain)
   - `ADMIN_USERNAME`, `ADMIN_PASSWORD`
   - `TOKEN_HMAC_KEY`, `TOKEN_ENC_KEY`
   - `JWT_SECRET` is generated automatically by the blueprint
   - `NODE_ENV=production` and `TRUST_PROXY=1` are already set
5. Deploy, open `https://<your-service>.onrender.com/admin` and sign in.

> Render's free instances sleep when idle, so the first request can take about 30 s. That's fine for a Secret Santa.

### Railway alternative

New Project → Deploy from GitHub repo. Set **Build command** to `npm run build` and **Start command** to `npm start`, add the same variables, and set `APP_ORIGIN` to the generated `*.up.railway.app` URL. Railway's MongoDB plugin also works instead of Atlas.

---

## How the draw works

`server/src/lib/draw.js` is a pure function. It takes people, exclusions, fixed pairs and options, and returns a list of `{ giver, receiver }` pairs in circle order.

1. **Validation with clear messages:** too few people, a self-pair, two fixed pairs for one giver or receiver, a fixed pair contradicting an exclusion, a mutual fixed pair while "No mutual pairs" is ON, fixed pairs closing a loop smaller than everyone, someone who can't give to anyone, someone nobody can give to, or (with "Avoid same team") a team larger than half the group.
2. **Search:** a randomized depth-first search for a Hamiltonian cycle. Candidates are shuffled with `crypto.randomInt`, a forward check prunes dead ends, and the search uses a step cap with up to 25 random restarts. Fixed pairs are hard edges, and "Avoid same team" is ignored for a fixed pair the organizer chose deliberately.
3. With **one circle of 3 or more people**, mutual pairs can't happen, so "No mutual pairs" is satisfied automatically.
4. If the search can't find a circle, the error lists the most constrained people and the rules involving them.

A re-draw only rewrites the `assignments` collection. Participants and their tokens are never touched, so links you've already sent keep working.

## Changing people after a draw

- **Editing** a name, email or team is always allowed. A team change marks the draw as "stale" when "Avoid same team" is ON.
- **Adding or removing** people clears an unlocked draw (links stay the same) and is blocked while the draw is locked.
- **Changing rules or options** marks the draw as stale (re-draw recommended) and is blocked while locked.
- **Regenerating a link** replaces only that person's link. Their match is unchanged.

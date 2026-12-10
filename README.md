# 🎁 Secret Santa

A minimal Secret Santa web app (MongoDB, Express, Angular, Node.js).

* **Admins** (up to two) sign in, register people (name + email) and privately share each person's
  **secret code** or **personal link**. They can edit and delete people, and, with a separate
  `SANTAKEY_PASSWORD`, change one person's giftee or reset everyone's.
* **Everyone else** opens their personal link (or enters their code on the main page) and sees who they buy a gift for.
  Giftees are assigned at random on the first reveal and are never changed automatically after that.

```
secret-santa/
├── server/                    Express 5 + Mongoose 9 API, also serves the Angular build
│   ├── src/models/SantaUser.js   santa_users collection + indexes
│   ├── src/services/assign.js    random, race-safe giftee assignment
│   ├── src/routes/api.js         /api/auth/*, /api/admin/users, /api/reveal
│   └── tests/                    Jest: API tests (mocked) + real-MongoDB assignment tests
├── client/                    Angular 22 (standalone, zoneless, signals, plain SCSS)
│   └── src/app/pages/            reveal (/), login (/login), admin (/admin)
├── api/index.js               Vercel Function entry (the Express API)
├── vercel.json                Vercel build, rewrites and security headers
├── render.yaml                alternative: single Render service
└── package.json               root scripts
```

## Run locally

Requirements: **Node.js 22.22.3+ or 24.15+** (Angular 22 requires it) and a MongoDB (Atlas free tier or local).

```bash
npm run install:all
cp server/.env.example server/.env     # then fill it in (see below)
npm run gen-secret --prefix server     # prints a JWT_SECRET for .env

# two terminals:
npm run dev:server                     # API on http://localhost:3000
npm run dev:client                     # UI on http://localhost:4200 (proxies /api)
```

Open http://localhost:4200, click **Admin**, sign in with `ADMIN1_USERNAME` / `ADMIN1_PASSWORD` (or admin 2's).

Production-style (one process, one origin):

```bash
npm run build && npm start             # set APP_ORIGIN=http://localhost:3000 for this
```

### Tests

```bash
npm test                                            # API tests, no database needed
TEST_MONGODB_URI="mongodb+srv://..." npm test       # + assignment/concurrency tests on a real MongoDB
```

The real-database tests create a throwaway `secret-santa-test-xxxx` database and drop it afterwards.

## Environment variables (`server/.env`)

| Variable | Required | Purpose |
| --- | --- | --- |
| `MONGODB_URI` | yes | MongoDB connection string. Put the database name in the path, e.g. `...mongodb.net/secret-santa?...` (otherwise MongoDB uses `test`). |
| `ADMIN1_USERNAME` | yes | First admin's username. |
| `ADMIN1_PASSWORD` | yes | First admin's password. Changing it signs that admin out everywhere. |
| `ADMIN2_USERNAME` | no | Second admin's username (must differ from admin 1). Set both admin 2 values or leave both empty. |
| `ADMIN2_PASSWORD` | no | Second admin's password. |
| `SANTAKEY_PASSWORD` | no | Extra password needed to change someone's giftee or reset all santaKeys. Leave empty to turn those off. |
| `JWT_SECRET` | yes | 32+ random characters that sign the admin session cookie (`npm run gen-secret --prefix server`). |
| `APP_ORIGIN` | yes | URL the UI is served from, no trailing slash. `http://localhost:4200` for local dev, `https://<service>.onrender.com` on Render. Used for the CSRF origin check. |
| `PORT` | no | Default `3000`. |
| `NODE_ENV` | no | `production` enables secure cookies and HSTS. |
| `TRUST_PROXY` | no | Number of reverse proxies in front (Vercel: `1`, Render: `1`, local: `0`). |
| `SESSION_HOURS` | no | Admin session length, default `8`. |

`server/.env` is gitignored. Never commit it.

## How it works

**Data**: collection `santa_users`, documents `{ _id: ObjectId, name, email, santaKey?: ObjectId }`.
`_id` is the person's secret code; `santaKey` is the `_id` of their giftee.

**Secret codes**: `_id` is a valid ObjectId made from 12 random bytes. (Default ObjectIds are
timestamp + per-process value + counter, so codes created one after another would be easy to
guess from your own.)

**Personal links**: the admin page has a *Copy link* button per person, giving
`https://<site>/reveal/<secret code>`. Opening it plays the gift-opening animation and reveals the
name without typing anything; the code can still be typed on the home page instead. The link page
sends `Referrer-Policy: no-referrer` and `Cache-Control: no-store`, and the reveal only happens via a
JavaScript POST, so chat-app link previews do not trigger an assignment.

**Reveal (`POST /api/reveal { code }`)**
1. The code must be 24 hex characters and belong to a user, otherwise a friendly "couldn't find that code".
2. If the user already has a `santaKey`, the same giftee's name is returned.
3. Otherwise a random giftee is picked (`crypto.randomInt`) who is not the user and not already someone's `santaKey`,
   then saved with an atomic `findOneAndUpdate({ _id: user, santaKey: { $exists: false } })`.
4. Only the giftee's **name** is returned. Codes are never sent to anyone but the admin.

**Concurrency**
* A unique partial index on `santaKey` (only where it exists) means two users can never hold the same giftee.
  If a save hits a duplicate-key error, another random giftee is tried (up to 10 attempts).
* The `$exists: false` filter means a user can never get two assignments, even when revealing twice at once.
* Look-ahead: when only one other person still has to reveal and they have not been picked yet,
  they are chosen, so the last person is never left with only themselves.
* **A santaKey is never changed automatically.** If someone is left with only themselves (for example a
  person registered after everyone else revealed), they get a "nobody free for you yet, contact the
  organizer" message, and nobody else's match is touched. Register everyone before sharing codes.

**Admin changes (Angular Material dialogs)**
* *✉️ Email*: opens the admin's own mail app (a `mailto:` link) with a ready-made message to that
  person containing their personal link and secret code. The admin reviews and sends it; the server sends
  nothing and needs no mail configuration.
* *Gmail*: the same message in Gmail's compose screen (new tab), whatever the computer's default mail app is.
* *Edit*: name and email (email stays unique).
* *Delete*: shows a warning first. Refused while someone is buying for that person, so nobody's
  santaKey is cleared as a side effect: change that person's giftee first.
* *🔁 Change* (needs `SANTAKEY_PASSWORD`): sets or clears **only that person's** santaKey. Giftees who
  already have a Secret Santa are disabled in the list and refused by the server (unique index), never swapped.
* *🗑 Delete all users* (needs `SANTAKEY_PASSWORD` and typing `DELETE ALL`): removes everyone, with
  their codes, links and santaKeys, after a warning. Cannot be undone.
* *♻️ Reset all santaKeys* (needs `SANTAKEY_PASSWORD`, next to Refresh): removes every santaKey after a
  warning, so everyone gets a fresh random giftee on their next reveal.
* Personal links are built from the address the admin page is opened on, so after hosting they show the
  hosted URL (for example `https://<service>.onrender.com/reveal/<code>`) automatically.
* With fewer than two people, the page says there is nobody to buy for yet.

**Security**
* Admin pages and `/api/admin/*` are protected server-side by a signed, httpOnly, SameSite=Strict cookie,
  plus an Origin check on every POST (CSRF). Credentials are compared in constant time.
* Rate limits: 10 failed logins and 30 failed reveals per 15 minutes per IP.
* helmet (strict CSP, `no-referrer`), `no-store` on API responses, and no stack traces are ever sent to the client.

## Deploy: Vercel (UI + API) + MongoDB Atlas M0

```
browser ──► https://<app>.vercel.app
              ├─ /*      static Angular build (Vercel CDN)
              └─ /api/*  Vercel Function api/index.js (the Express app) ──► Atlas
```
One Vercel project serves both, so the API is same-origin: no CORS, the admin cookie is first-party
(`SameSite=Strict`, `Secure`, `HttpOnly`, `Path=/api`) and the CSRF Origin check compares against
`APP_ORIGIN`. The function reuses its MongoDB connection while warm, and rate limits are stored in
MongoDB (`rate_limits` collection, TTL-indexed) so they hold across function instances.

**1. MongoDB Atlas**
1. Use your cluster (free M0 is fine). Create a separate database user for production with
   *readWrite* on the `secret-santa` database only.
2. *Network Access*: allow `0.0.0.0/0` (Vercel Functions have no fixed outbound IP).
3. Connection string **with the database name**:
   `mongodb+srv://<user>:<password>@<cluster>.mongodb.net/secret-santa?retryWrites=true&w=majority`
   (without `/secret-santa` everything lands in a database called `test`).

**2. Vercel**
1. Push this branch (or merge it into `main`).
2. vercel.com → *Add New → Project* → import the GitHub repo. Keep **Root Directory = `./`** (the repo root);
   install/build commands and the output directory come from [vercel.json](vercel.json).
   Project settings → *Node.js Version*: **24.x**.
3. *Environment Variables* (Production):

   | Name | Value |
   |---|---|
   | `NODE_ENV` | `production` |
   | `MONGODB_URI` | the Atlas string from step 1 |
   | `ADMIN1_USERNAME` / `ADMIN1_PASSWORD` | first admin |
   | `ADMIN2_USERNAME` / `ADMIN2_PASSWORD` | second admin (or leave both out) |
   | `SANTAKEY_PASSWORD` | the extra password for Change / Reset all / Delete all |
   | `JWT_SECRET` | output of `npm run gen-secret --prefix server` (new value, not your local one) |
   | `APP_ORIGIN` | `https://<your-project>.vercel.app` (no trailing slash) |
   | `TRUST_PROXY` | `1` |

4. Deploy. If the address differs from what you put in `APP_ORIGIN`, fix the variable and *Redeploy*.
5. Check `https://<app>.vercel.app/api/health` → `{"ok":true}`, then sign in at `/login`.
   Copied links and the Email/Gmail buttons use the Vercel address automatically.

**Production notes**
* Vercel sets `X-Forwarded-For` itself, so `TRUST_PROXY=1` gives the real client IP. Failed sign-ins are
  also capped globally (30 per 15 minutes) as a backstop.
* Preview deployments have other addresses, so their state-changing API calls are refused by the Origin
  check (by design). Use the production address.
* Page security headers (CSP, HSTS, `no-referrer`, `noindex`, no framing, no-store for pages) are in
  `vercel.json`; the API adds its own via helmet. `robots.txt` disallows indexing.
* A cold function start takes about a second (connecting to Atlas); there is no long sleep like Render's free tier.
* Use long, unique values for `ADMIN*_PASSWORD` and `SANTAKEY_PASSWORD` in production.
* Vercel's Hobby (free) plan is for personal, non-commercial use; check whether that fits your event.

**Alternative:** `render.yaml` deploys everything as one Render web service instead
(`npm run build && npm start`, `TRUST_PROXY=1`, `APP_ORIGIN=https://<service>.onrender.com`).

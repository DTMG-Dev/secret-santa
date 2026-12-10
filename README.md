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
├── render.yaml                one-service Render deployment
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
| `TRUST_PROXY` | no | Number of reverse proxies in front (Render: `1`, local: `0`). |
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

## Deploy to Render (free) + MongoDB Atlas M0

1. **Atlas**: create a free M0 cluster, a database user, and under *Network Access* allow `0.0.0.0/0`
   (Render's free tier has no fixed outbound IP). Copy the connection string and add `/secret-santa` as the database name.
2. **Render**: *New → Blueprint*, pick this repo. `render.yaml` creates one web service that builds the
   Angular app and serves it with the API from the same origin. `JWT_SECRET` is generated for you.
3. Set the secret env vars when prompted: `MONGODB_URI`, `ADMIN1_USERNAME`, `ADMIN1_PASSWORD`,
   `ADMIN2_USERNAME`, `ADMIN2_PASSWORD` (leave both empty for a single admin), `SANTAKEY_PASSWORD`,
   and `APP_ORIGIN=https://<service>.onrender.com` (the service's URL, no trailing slash).
4. After the deploy, `https://<service>.onrender.com/api/health` should return `{"ok":true}`.

Free Render services sleep after inactivity; the first request after a nap takes a few seconds.

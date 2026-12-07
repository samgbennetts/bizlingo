# Bizlingo

Duolingo-style business vocabulary revision for Galileo School: IGCSE Business and A level Business, with Galileo as the mascot.

It runs on Cloudflare as one Worker:

- `public/index.html` is the app (one self-contained page).
- `src/worker.js` handles school sign-in, saves results, and serves the league tables, teacher panel and admin tools under `/api` and `/auth`.
- The D1 database `bizlingo` (EU jurisdiction) stores accounts and results. The schema is in `migrations/`.
- `src/live.js` is the `LiveRoom` Durable Object: one room per live class quiz. Rooms delete themselves 4 hours after creation.

Until school sign-in is switched on, the app works in offline mode: progress is saved only in each browser, and league tables are hidden.

## Deploy from GitHub (Workers Builds)

1. Cloudflare dashboard → **Workers & Pages** → **Create application** → **Import a repository** → choose `bizlingo`.
2. Settings: **Project name** `bizlingo` (it must match `name` in `wrangler.jsonc`). Build command: leave empty. Deploy command: `npx wrangler deploy`.
3. **Save and Deploy**. After that, every push to `main` redeploys automatically.
4. Optional: add a custom domain such as `bizlingo.gsedu.sk` under the Worker's **Settings → Domains & Routes**.

The database tables already exist. If a new file is added to `migrations/`, apply it with `npx wrangler d1 migrations apply DB --remote`.

## Switch on Microsoft (Entra ID) sign-in

1. In the Microsoft Entra admin centre: **App registrations → New registration**.
   - Name: Bizlingo. Supported account types: **this organisational directory only** (single tenant).
   - Redirect URI (Web): `https://<your Bizlingo address>/auth/callback`, for example `https://bizlingo.gsedu.sk/auth/callback`.
2. Under **Certificates & secrets**, create a client secret. Copy its value straight into Cloudflare (next step), not into email or chat.
3. Cloudflare → the `bizlingo` Worker → **Settings → Variables and Secrets**. Add these as type **Secret**:
   - `ENTRA_TENANT_ID`: Directory (tenant) ID from the app's Overview page
   - `ENTRA_CLIENT_ID`: Application (client) ID
   - `ENTRA_CLIENT_SECRET`: the secret value
4. In `wrangler.jsonc`, change `"AUTH_MODE": "off"` to `"AUTH_MODE": "entra"`, then commit and push.

Only `@gsedu.sk` accounts can sign in. `bennetts@gsedu.sk` becomes administrator on first sign-in. The administrator can make other accounts moderators from the Teacher panel.

## Roles

| Role | Can do |
| --- | --- |
| Student | Practise, see own progress, appear on league tables (or hide from them) |
| Moderator | Everything above, plus see every student's email and results, and rename offensive usernames |
| Administrator | Everything above, plus make or remove moderators |

League tables are public to signed-in users and show usernames only, never emails.

## Fair play

XP is decided by the Worker, not the browser: 3 XP for a correct answer, 2 in Slovak match, 1 with a hint or in quick fire, plus up to 5 bonus XP for stars kept. Each student can earn at most 600 XP per day (Bratislava time), so league tables stay fair.

## Games

- **Practise:** Slovak match, Definitions, In a sentence, Quick fire, Galileo's notebook (missed words return after 1, 3 and 7 days, saved on each device)
- **Exam skills:** Sort it, Put it in order, Odd one out, Calculate it. Content is in `source/games-data.js`.
- **Word games:** Daily word, Crossword, Word search, Anagrams
- **In class:** Team game and Millionaire (projector), and the Live quiz. For the Live quiz, the teacher hosts it on the projector and students join at the Bizlingo address with a 6-digit code and a nickname. No sign-in is needed.

## Editing vocabulary or the app

The page is built from `source/`: `app.html` (template), `terms.json` (all terms), `games-data.js`, `games.js` and `live-client.js` (games), and the images. After editing, run `python3 source/build.py` to rebuild `public/index.html`, then commit both.

Term IDs are their positions in `terms.json`, and saved progress refers to them. Add new terms at the end of the list, and do not reorder or delete existing ones.

## Tests

`npm test` runs the Worker against a local SQLite database with a simulated Microsoft sign-in, and runs the live quiz room against a simulated Durable Object (Node 22.5 or later). `node test/server.mjs` starts a local copy at http://localhost:8787, including live quiz WebSockets.

# mKraft Gamification

A Next.js app for mKraft's leadership games. The first game here is **Tree of Life: The Trust Grove** (`/grove`), moved from the Aarohan app (TanStack Start + Vite, built in Lovable).

## Run it

```bash
npm install
cp .env.example .env.local   # optional: fill in Upstash to share the leaderboard
npm run db:up                # local Postgres in Docker (port 5433)
npm run db:migrate           # create the tables
npm run db:seed              # publish the game content (version 1, from the code)
npm run dev                  # http://localhost:3000/grove
npm run build && npm start   # production
npm run lint
```

You need Node 20 or later, and Docker for the local database. With `DATABASE_URL` set, runs are kept on the server; without it the game plays in the browser alone, as before.

Tests: `npm test` (Vitest; the engine's replay tests). On Windows run it from PowerShell or cmd: from Git Bash the lower-case drive letter (`c:/`) makes Vitest load itself twice and fail.

Database scripts: `db:up` (start Postgres), `db:generate` (new migration after editing `server/db/schema.ts`), `db:migrate`, `db:studio` (browse the data).

## Layout

| Path | What it is |
| --- | --- |
| `app/page.tsx` | Home page, with a list of the games |
| `app/grove/page.tsx` | Grove route: its metadata, then `GroveLoader` |
| `app/grove/GroveLoader.tsx` | Client component. Loads the 3D scene with `next/dynamic` and `ssr: false`, since three.js needs a browser |
| `app/api/leaderboard/route.ts` | `GET` and `POST /api/leaderboard`, the only server feature so far |
| `app/kingdoms`, `app/sprint` | Placeholder pages. The Grove links to these games, which haven't moved yet |
| `components/mycelia/` | The Grove game, copied unchanged except for the edits listed below |
| `engine/grove/` | The Grove's pure rules (levels 1–5, run, Gloom rules, hidden-find data), moved out of `components/mycelia` so the server can run them. ESLint blocks React, three.js, Next.js and browser storage here. The old files in `components/mycelia` re-export from it, so imports didn't change. |
| `components/sprint/storage.ts` | Spore Sprint storage. The Grove reads it once, for the +5 bonus |
| `lib/game/player.ts` | The player's name and device ID |
| `lib/game/profile.ts` | Only the Grove's part of the old profile module: `levelOf`, `MyceliaRun`, `recordMyceliaRun` |
| `lib/game/types.ts` | `Capability` and `SkillLevel` only |
| `server/leaderboard.ts` | Leaderboard handler backed by Upstash Redis, copied unchanged |
| `server/grove/` | The Grove's server logic: identity (`grove_player` cookie), runs, level attempts and replay, leaderboard, report data, content |
| `app/api/grove/`, `app/api/me/` | The Grove's API (list below) |
| `components/mycelia/sync.ts` | The browser side: loads and creates server runs, records each level's actions, completes levels on the server |
| `server/db/` | Postgres with Drizzle: `schema.ts` (15 tables), `index.ts` (the connection, server only), `migrations/` |
| `docker-compose.yml` | Local Postgres 17 |
| `docs/grove-functional-spec.md` | Every interaction in the Grove, and the backend plan for each one |
| `docs/animation-and-workflow-options.md` | Libraries that could improve the animation and the game flow |

The import paths match the source app (`@/components/mycelia/*`, `@/lib/game/*`, and so on). This lets you compare the two copies, or bring in Lovable changes, by copying files across.

## What changed from the source app

The source is `Arohan2/src/components/mycelia` as of commit `6db1002`.

1. **Development checks.** `import.meta.env.DEV` is now `process.env.NODE_ENV !== "production"` in `audio.ts`, `GroveWorld.tsx` and `level.tsx`.
2. **Links.** Links inside the app use `next/link` in `Nav.tsx` and `Hub.tsx`, and Back on the home screen uses `router.push("/")`.
3. **Fonts.** Barlow and Fraunces load through `next/font` in `app/layout.tsx`. `serif` in `ui.tsx` now reads `var(--font-fraunces)`.
4. **CSS.** `app/globals.css` keeps only what the Grove uses from the old `styles.css`:
   - the `animate-rise-in` and `animate-fade-in` animations
   - the reduced-motion rule
   - the base font and colours
5. **Profile and types.** The old `profile.ts` pulled in the mission engine, medallions and worlds, so only its Grove part came across.
6. **Lint.** ESLint downgrades the React Compiler rules (`react-hooks/refs`, `immutability`, `purity`, `set-state-in-effect`) to warnings, but only in `components/mycelia/**`. The code changes refs and three.js objects from inside `useFrame`, which is normal in react-three-fiber. Clear the warnings as each file is refactored.

Browser save keys haven't changed: `mycelia.run.v1`, `aarohan.player.v1`, `aarohan.mycelia.v1` and the others. A save from the old app on the same domain still loads.

## How a level is saved

1. Starting a level creates an attempt on the server.
2. While playing, the browser records every action (replies, phrases, tests, choices…) and a few world events (finding a hidden mushroom) with its own time, and sends them in batches.
3. At the end the server replays them through the same rules (`engine/grove/replay.ts`), rebuilds the level clocks from the timestamps, and decides the outcome. It saves the result, the reflection, one row per question answered (`grove_decisions`) and the skill scores, and moves the leaderboard, in one transaction.
4. The browser shows the run the server sends back.

There's no login yet: the browser's random player id, sent as the `grove_player` cookie, identifies the player.

## API

| Endpoint | What it does |
| --- | --- |
| `GET/PATCH /api/me` | Who this browser is; set the display name |
| `GET/PUT /api/me/preferences` | Sound and graphics settings |
| `GET /api/grove/runs/current` · `POST /api/grove/runs` | The player's run (204 if none) · start a new one |
| `PATCH /api/grove/runs/:id` · `POST …/abandon` | Relaxed mode · start over |
| `POST /api/grove/runs/:id/levels/:n/attempts` | Start a level (only the next one) |
| `POST /api/grove/attempts/:id/events` · `…/complete` · `…/abandon` | Send actions · finish the level · leave it |
| `POST /api/grove/runs/:id/perks/:perkId` · `…/sprint-bonus` | Hidden finds · Spore Sprint +5 |
| `GET /api/grove/runs/:id/report-data` | Every question and answer, as JSON for the AI report |
| `GET/POST /api/grove/runs/:id/ai-report` | Read the AI summary, or write it once the run is finished |
| `GET /api/grove/leaderboard` (and `/api/leaderboard`) | The shared board, from Postgres |
| `GET /api/grove/content[?version=N]` | Every word the game shows, for the published (or a given) content version |
| `GET/POST /api/admin/content` | Read and publish content (needs `ADMIN_TOKEN`) |

Without a database every endpoint answers `503 { configured: false }`, and the game falls back to the browser.

## AI report summary

When a server run is finished, the final screen asks for a summary: Claude (`claude-opus-5-5`) reads the run's report data (every question, the options shown, the answers, ratings, effects and Spore Log entries) and writes a short personal debrief, stored in `ai_reports`. The same data is summarised only once; the admin screen can write a fresh one (Runs → open a run → AI summary). The instructions are in `server/grove/summary.ts` (`PROMPT_VERSION` changes make new summaries instead of reusing old ones).

Needs `ANTHROPIC_API_KEY` on the server. Without it the final screen shows no summary and the admin screen says it isn't set up. Spore Log entries are sent to Anthropic's API as part of the report data.

## Admin screen

`/admin`, signed in with `ADMIN_TOKEN` (kept in the browser tab only). Tabs:

- **Overview**: players, runs, answers, endings, a table per level (finished, won, average skill and points, attempts left part-way) and the latest finished levels.
- **Players**: search, rename (e.g. an unsuitable name), take off the leaderboard, see their runs.
- **Runs**: filter by status, search by player or run id. A run opens in full: every question with the options shown and the answer chosen, ratings, effects, coaching, Spore Log entries, the AI summary if stored, and the server's notes per attempt. Download or copy its report JSON; close a stuck run.
- **Leaderboard**: rename or remove lines.
- **Answers**: for each question, how often each answer was chosen, and how long players took.
- **Content**: every word the game shows, grouped and searchable; edit, compare with the code's words, load a JSON file, publish a new version. Tuning numbers are shown read only.
- **Versions**: content history, how many runs use each, restore an older one.
- **Export**: every answer as CSV; the game's words as JSON.

The admin API is under `/api/admin/*`, with the same token as a Bearer header.

## Editing the game's words

Every word the game shows (questions, answers, character lines, coaching, briefs, profiles, endings, badges…) has a key, such as `REPLIES.risky.label` or `BRIEFS.1.goal`. There are 421; `engine/grove/text.ts` finds them. The browser loads the words for the run's content version before it shows anything, and the server's replay and report use the same version, so the decision log records what the player actually saw.

To change words, set `ADMIN_TOKEN` on the server, then:

```bash
# Every key and its current words
curl -H "Authorization: Bearer $ADMIN_TOKEN" https://<site>/api/admin/content > content.json
# Publish a new version with some words changed (keys left out keep their words)
curl -H "Authorization: Bearer $ADMIN_TOKEN" -H "Content-Type: application/json"   -d '{"label":"Softer coaching","texts":{"REPLIES.risky.label":"Sounds risky to me"}}'   https://<site>/api/admin/content
```

New runs use the new version; runs already under way keep theirs. Only words change this way: ids, qualities, styles, scores and timings are rules and stay in code. The Story slides and a few screen labels (buttons, headings) are still in the components.

`npm run db:seed` (and every Vercel build) publishes the code's words only when there are none yet, or fills in keys added since; it keeps edited versions. `npm run db:seed -- --force` replaces edits with the code's words.

## Environment

| Variable | Purpose |
| --- | --- |
| `ANTHROPIC_API_KEY` | Turns on AI report summaries (Claude API). |
| `ADMIN_TOKEN` | Turns on `/api/admin/content` (16+ characters). Unset: the admin API answers 404. |
| `DATABASE_URL` | Postgres. Locally `postgres://grove:grove@localhost:5433/grove`. On Vercel, the **pooled** connection string. |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` (or `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`) | Shared leaderboard. If these aren't set, `/api/leaderboard` answers `{ "configured": false }` and each device keeps its own board. |

## Next steps

- Move the game rules out of `run.ts` and the `level*.ts` files into a package with no React and no storage, so the server can replay games and check results. Section 13 of the functional spec has the details.
- Add accounts. That replaces the player ID kept in the browser and makes the leaderboard trustworthy.
- Move `/kingdoms` and `/sprint` across, or remove their links.

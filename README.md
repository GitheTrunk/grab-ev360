# EV360

EV360 helps drivers in Cambodia switch to an electric vehicle. A driver sees what they could save, asks for offers, compares real offers from dealers, and books the handover.

**We are building the MVP on the `mvp` branch.** `main` is what runs on the live site, https://grab-ev360.vercel.app. The old pitch showcase is saved as the tag `showcase-v1`.

| Read this | For |
|---|---|
| [docs/TASKS.md](docs/TASKS.md) | **Start here:** who does what, in which order, and the deadline |
| [AGENTS.md](AGENTS.md) | Rules for coding agents (Claude Code, Codex, Cursor and others) and people |
| [docs/API.md](docs/API.md) | The API that the web and backend work agree on |
| [MVP design](docs/superpowers/specs/2026-12-25-ev360-mvp-design.md) | What we are building, what we are not, and why |

## Run it

Needs Node 20.12+ and [pnpm](https://pnpm.io/installation).

```bash
git switch mvp
pnpm install
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
pnpm dev
```

The API runs on http://localhost:3000. Open the web app:

| Page | Address |
|---|---|
| Driver app (stand-in), opens EV360 | http://localhost:5173/app |
| Dealer | http://localhost:5173/dealer |
| EV360 admin (called `staff` in the code, the API and `STAFF_PASSWORD`) | http://localhost:5173/admin |

EV360 is a mini app: the driver opens it from the driver app and never signs in ([docs/DRIVER_APP.md](docs/DRIVER_APP.md)). To be another driver, choose one in Account or open `/app?as=drv_test_4`. Dealers and the EV360 admin sign in. On your own computer the password is `demo`, and the dealer codes are `dlr_test_a`, `dlr_test_b` and `dlr_test_c`. The people, prices and daily driving records are invented test data (`apps/api/src/dev-data.ts`): `drv_test_3` to `drv_test_32` each have 26 generated working days, and their estimates are worked out from those. Without database settings it lives in memory, so restarting the API resets it.

**Try the journey:** choose an EV and ask for offers as the driver, send an offer as the dealer, accept it as the driver and book the vehicle check, confirm it and record the result as the dealer, agree to it as the driver and propose a handover time, then confirm and complete it as the dealer. The driver then sees the payment dates in My EV, and the dealer records each payment. On the admin page, change a repayment product and watch the plan of a driver who has not asked yet change by itself.

API changes need a restart of `pnpm dev`. Web changes show right away.

## Try it on your phone

1. Connect the phone and the computer to the same Wi-Fi, one you trust: while this runs, anyone on that Wi-Fi can open the app, also with the `demo` password.
2. Run `pnpm dev:phone` instead of `pnpm dev`.
3. On the phone, open the `Network` address it prints and add `/app`, for example `http://192.168.1.20:5173/app`.
4. iPhone: in Safari tap Share, then **Add to Home Screen**. It then opens full screen with our icon.

It works only while the computer runs it. The icon keeps the address, so add it again if the address changes.

## Use a real database

Only needed for a deployed link, or to test against Supabase. To change the tables later, add a file with `pnpm exec supabase migration new <name>` and run `pnpm db:push` again. Do not edit tables by hand in the Supabase website.

1. Sign in and choose the Supabase project (once per computer):
   ```bash
   pnpm exec supabase login
   pnpm db:link
   ```
2. See what would run, then run it. It asks before it changes anything:
   ```bash
   pnpm db:push --dry-run
   pnpm db:push
   ```
   **The first migration permanently deletes the old showcase tables and their data** if the project has them. In an empty project it does nothing.
3. For a **test** link only, run `pnpm db:test-data`. It adds the invented test people. Run it again to start them from the beginning. Never run it on the database real people use.
   **After pulling a new migration, run steps 2 and 3 before you deploy:** the API refuses to start on a database without it.
4. Set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (the `sb_secret_...` key) for the API, in `apps/api/.env` or in its Vercel project. On a server also set `SESSION_SECRET` (a long random text), `STAFF_PASSWORD` (at least 12 characters) and, for a test link, `DEMO_HOST=true`. Never in `apps/web`, a commit or a chat.

On Vercel the API runs in Tokyo (`hnd1` in `apps/api/vercel.json`), next to the database: one tap makes several trips between them. If the database moves, change this too.

## Check your work

```bash
pnpm build
pnpm test
```

`pnpm test` runs the API journey tests, in memory and on the real SQL in a small local Postgres, and checks that every text in the web app has a Khmer translation. GitHub runs the same checks on every pull request.

## What is in the repository

```
apps/api    NestJS API: rules, data, permissions
apps/web    React + Vite + Tailwind: driver, dealer and admin pages
supabase    Database tables (migrations) and test people
docs        Tasks, API agreement, design
```

pnpm installs everything together, and Turborepo runs both apps and skips work that has not changed.

## State of the MVP

| Works today | Not built yet |
|---|---|
| Choosing an EV, savings from the driver's records | Real driver app connection |
| Sign-in for dealers and the EV360 admin | One account per admin |
| Asking for offers | Drivers entering their own details |
| Dealers sending and changing offers | Cancelling, withdrawing an offer |
| Repayment products, 30% safe limit, accepting one offer | Dealer suggesting another handover time |
| Handover: propose, confirm, complete, stock goes down | Admin inviting dealers and editing costs |
| Admin overview, products, EV prices and stock | Trial booking, EV Assistant |
| Real database | |

**Do not put real people's data in it yet:** the driver app is still a stand-in where anyone can be any test driver, and all admins share one password. The API refuses to start in production without its database settings.

## Working together

1. Pick a task in [docs/TASKS.md](docs/TASKS.md) and put your name on it.
2. Branch from `mvp`: `git switch mvp && git pull && git switch -c a1-database`.
3. Open a pull request **into `mvp`**, not `main`. Keep it to one task.
4. Merge when the checks pass and one teammate has looked at it.

Do not push to `main`: Vercel puts it on the live site automatically.

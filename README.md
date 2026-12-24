# Grab EV360 · Showcase

A working prototype of **Grab EV360**, the full EV lifecycle as a service for Grab Cambodia (Techpreneur 2.0 × Grab).
There is no login: a role switcher shows the same live data as the **Driver**, an **EV dealer** and **Grab**.

| Part | Tech | Folder |
|---|---|---|
| Web app | React 19 + Vite + TypeScript + Tailwind 4 | `apps/web` |
| API | NestJS 12 (TypeScript) | `apps/api` |
| Database | Supabase (Postgres) | `supabase/` |
| Hosting | Vercel (two projects: web and API) | |

## The 2-minute demo story

1. **Driver**: Sokha checks savings ($91/month) and joins the free 7-day trial. Dealers are asked to value the old TVS King.
2. **Dealer**: ONiON Cambodia values the trade-in at $1,600 and sends an offer ($5.45/day, under Sokha’s 30% limit).
3. **Dealer**: ONiON posts a used ONiON T1 with its battery health.
4. **Grab**: Grab checks the battery against trip data and certifies the listing. It goes live in the driver marketplace.
5. **Driver**: Sokha accepts the best offer and books the handover. Grab earns a $125 referral fee.
6. **Driver**: “Skip 2 years”: Sokha pays off the EV, gets a 94% battery certificate and resells through the dealer. The loop closes.

The **Demo story** bar at the top ticks each step off from live data. **Reset demo** restores the starting data.

## Run locally

Needs Node 20+ and [pnpm](https://pnpm.io/installation). From the main folder:

```bash
pnpm install   # once, installs both apps
pnpm dev       # starts the API (http://localhost:3001) and the web app (http://localhost:5173)
```

The API uses an in-memory store when Supabase keys are not set. `pnpm build` and `pnpm test` cover both apps; Turborepo skips work that has not changed.
To run one app only: `pnpm --filter ev360-api dev` or `pnpm --filter ev360-web dev`.

## Deploy

### 1. Supabase
1. Create a project at [supabase.com](https://supabase.com) (free plan, region Singapore).
2. Open **SQL Editor → New query**, paste `supabase/schema.sql`, press **Run**.
3. Do the same with `supabase/seed.sql` (or press **Reset demo** in the app later).
   Upgrading an existing database? Run the files in `supabase/migrations/` in order (each is safe to re-run), then press **Reset demo**.
4. In **Project Settings → API**, note the **Project URL** and the **service_role** key. Keep the service key secret: it only goes into Vercel.

Row Level Security is on with no policies, so the public anon key can’t read or change anything. Only the API can.

### 2. API on Vercel
1. [vercel.com/new](https://vercel.com/new) → import this repo.
2. **Root Directory**: `apps/api`. Framework preset: **NestJS** (detected automatically).
3. Environment variables:
   - `SUPABASE_URL` = Project URL
   - `SUPABASE_SERVICE_ROLE_KEY` = service_role key
   - `WEB_ORIGIN` = the web app URL from step 3 (add it after the web deploy, then redeploy). Optional: if empty, any origin is allowed.
4. Deploy, then open `https://<api>.vercel.app/health`. It should say `"store":"supabase"`.

### 3. Web on Vercel
1. Import the same repo again as a second project.
2. **Root Directory**: `apps/web`. Framework preset: **Vite**.
3. Environment variable: `VITE_API_URL` = `https://<api>.vercel.app` (no trailing slash).
4. Deploy.

## CI/CD

- **Deploy:** Vercel deploys both projects automatically on every push to `main` (only the app whose folder changed is rebuilt). Changing an environment variable still needs one manual Redeploy.
- **Checks:** GitHub Actions (`.github/workflows/ci.yml`) type-checks and builds both apps and runs the demo-story tests (`pnpm test`) on every push and pull request.
- **Database:** schema changes are not automatic. Run the new SQL in the Supabase SQL Editor.

## API routes

| Method | Route | What it does |
|---|---|---|
| GET | `/health`, `/catalog` | Store type; vehicle types, dealers, plans, stations |
| POST | `/demo/reset` | Restore the starting data |
| GET | `/drivers/:id` | Driver screen data (savings, offers, plan, marketplace) |
| POST | `/drivers/:id/type` · `/trial` · `/offers/:offerId/accept` · `/handover` · `/plan` · `/payoff` · `/resell` · `/listings/:listingId/reserve` · `/service` · `/service/:bookingId/cancel` · `/support` · `/support/:ticketId/message` · `/charge` · `/rating` | Driver actions (incl. service bookings, support questions, KHQR charging payments with the Grab partner discount, and a demo 5-star trip rating). Coin missions: `POST /grab/missions` (Grab publishes, drivers get a bonus when done). GrabCoins: +20 per partner charge, +50 per finished dealer check-up, +10 per 5-star rating |
| GET | `/dealers/:id` | Dealer portal data |
| POST | `/dealers/:id/offers` · `/listings` · `/listings/:listingId/sold` · `/service/:bookingId/status` | Dealer actions (incl. service bookings) |
| GET | `/grab` | Funnel, KPIs, revenue, certification queue, driver support inbox, activity |
| POST | `/grab/listings/:listingId/certify` | Approve (`{"approve":true}`) or reject a listing |
| POST | `/grab/support/:ticketId/reply` | Answer a driver (`{"message":"…"}`) and/or close it (`{"resolve":true}`) |

After changing `apps/api/src/seed.ts`, run `pnpm seed:sql` to regenerate `supabase/seed.sql`.

All prices and figures are illustrative sample data for the pitch.

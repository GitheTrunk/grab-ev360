# Guide for coding agents

EV360 is an MVP for drivers in Cambodia: choose an EV and see the savings and repayment plan → request → dealer offers → accept → handover → completed. Read `docs/TASKS.md` for your task and `docs/API.md` for the API agreement before you write code.

## Commands

Run from the main folder. Use pnpm, never npm or yarn.

- `pnpm install`, then `pnpm dev` (API on 3000, web on 5173)
- `pnpm build` and `pnpm test`: both must pass before you say a task is done
- One app only: `pnpm --filter ev360-api test`, `pnpm --filter ev360-web build`
- The API does not reload by itself: restart it after a change

## Where things go

| What | Where |
|---|---|
| Business rules (30% limit, repayment plan, daily payment) | `apps/api/src/rules.ts` |
| What users can do, and checks on it | `apps/api/src/ev360.service.ts` |
| Routes only, no logic | `apps/api/src/controllers.ts` |
| Data access, behind the `Store` interface | `apps/api/src/store.ts` |
| Data shapes | `apps/api/src/types.ts` |
| Database tables | `supabase/migrations/`: add a new file, never change one that has been run |
| Test people and prices, never for real users | `apps/api/src/dev-data.ts`, then `pnpm seed:sql` to update `supabase/test-data.sql` |
| API tests | `apps/api/test/` |
| API client and response shapes | `apps/web/src/api.ts` |
| Pages | `apps/web/src/driver/`, `dealer/`, `staff/` (shown to people as "EV360 admin", at `/admin`) |
| Stand-in driver app, and how it opens EV360 | `apps/web/src/host/`, `apps/api/src/session.ts`, `docs/DRIVER_APP.md` |
| Shared buttons, cards, tags | `apps/web/src/ui.tsx` |
| Facts about EVs for the Help Center and the EV Assistant, with sources | `knowledge/`, then `pnpm knowledge` |
| Khmer texts | `apps/web/src/i18n.km.ts` |

## Rules

1. **The API decides.** It enforces the 30% limit, who may do what and which step comes next. The web app may show these but is never the only check.
2. **Privacy.** A dealer must not receive a driver's name, phone number, earnings or driver id before that driver accepts their offer. A test guards this: extend it, never weaken it.
3. **One accepted offer per driver.** This must stay true when two requests arrive at the same moment.
4. **No invented data outside `dev-data.ts`, the `test-data.sql` made from it, and tests.** No made-up totals, ratings or offers. Mark estimates as estimates.
5. **Every visible text goes through `t('English text')`** with a Khmer line in `i18n.km.ts`. Say in the pull request which Khmer lines are new, so a native speaker can check them.
6. **Phone first** for driver pages: check them at 375 px wide.
7. **Secrets** go only in `.env` or the host's settings. Never in code, `.env.example`, a commit or a chat. The Supabase secret key must never reach `apps/web`.
8. **The name "Grab EV360" is allowed, as our concept for Grab × DICHI Techpreneur 2.0.** Never copy Grab's logo or lettering: use our own mark. Every page keeps the line saying it is not an official Grab product, and nothing may claim Grab built, approved or runs it.
9. **Stay in the MVP.** Not now: GrabCoins, charging sessions and payment, used EV market, service bookings, care plans, loan tracking, support chat with people. Allowed when the core journey is stable: trial booking and the EV Assistant (Trello, Sprint 2), and the charging map (asked by the tech lead, 31 Dec). They exist in the tag `showcase-v1`; do not bring them back unless a task says so.

## Working with other people's agents

- Work on one task, in the files that task lists. If you must change something outside them, say so in the pull request.
- To change a route or a response: update `docs/API.md`, `apps/api` and `apps/web/src/api.ts` in the same pull request.
- Branch from `mvp` and open the pull request into `mvp`. Never push to `main`: it goes to the live site.
- API code uses ES modules: local imports end in `.js`, also for `.ts` files.
- A new rule or a fixed bug comes with a test.

## A task is done when

- its "Done when" line in `docs/TASKS.md` is true
- `pnpm build` and `pnpm test` pass
- you ran the change in the browser if it is visible, in English and Khmer
- `docs/API.md` and the README still describe what the app does

# Guide for coding agents

EV360 is an MVP for drivers in Cambodia, with one flow: old vehicle → EV → repayment plan → visit at a dealer → final offer → held first payment → pickup → loan. It follows page 3 of the Figma file. Read `docs/TASKS.md` for your task and `docs/API.md` for the API agreement before you write code.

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
| What users can do, and checks on it | `apps/api/src/ev360.service.ts`, and `apps/api/src/modules/flow/` for visits, held payment, loan, repairs, dealer EVs and plans |
| Repayment products: amounts, dates, dealers, versions, and the price of paying everything | `rules.ts`, `loan.ts` (`settlement`), `supabase/migrations/20270109000000_repayment_products.sql` |
| Staff reports: real counts by month | `apps/api/src/modules/admin/report.service.ts` |
| The demonstration: Sok Dara, his EV and his plan | `supabase/test-dealers.sql`, opened with `/demo` |
| Loan table, and what the driver sees next | `apps/api/src/loan.ts`, `apps/api/src/flow.ts` |
| Routes only, no logic | the `*.controller.ts` files in `apps/api/src/modules/` |
| Data access, behind the `Store` interface | `apps/api/src/store.ts` |
| Data shapes | `apps/api/src/types.ts` |
| Database tables | `supabase/migrations/`: add a new file, never change one that has been run. Raise `SCHEMA_VERSION` (API) and `DATA_VERSION` (web) together |
| Messages to the user | `apps/web/src/components/ui/alert.tsx`: one alert for everyone, see `docs/components.md` |
| EV Assistant | Prepared answers `apps/web/src/features/assistant/useTopics.tsx`, the words that find them `match.ts` (with `apps/web/scripts/assistant.test.mjs`). Guides, fixed answers and the plan finder: `packages/shared/src/assistant.ts`. The AI is asked only when these are not sure: `apps/api/src/modules/assistant`, on only with the `ASSISTANT_` settings. It never gets a name, phone number, id, the earnings or the safe limit, and an answer with an unknown number is not shown. A test guards both |
| Facts about EVs in Cambodia, with sources | `knowledge/`, then `pnpm knowledge`. Every number needs a source |
| Charging map | `apps/web/src/features/map/ChargeMap.tsx`, `apps/web/public/stations.json`. The location of the driver stays on the phone |
| Test drivers, start again, one more working day: for the team only | `/tools`, `apps/web/src/pages/driver/HostApp.tsx`. The driver pages have no test tools and no "demo" or "sample" words. A payment still says that no real money moves |
| Test people and prices, never for real users | `apps/api/src/dev-data.ts`, then `pnpm seed:sql` to update `supabase/test-data.sql`. Times and plans of the test dealers are in `supabase/test-dealers.sql` |
| API tests | `apps/api/test/` |
| API client and response shapes | `apps/web/src/api.ts` |
| Pages | `apps/web/src/pages/driver/`, `dealer/`, `admin/`. Every portal page has its own address, such as `/dealer/appointments/list`. `DriverApp.tsx` lists which pages are open at each step |
| Stand-in driver app, and how it opens EV360 | `apps/web/src/pages/driver/HostApp.tsx`, `apps/web/src/host/`, `apps/api/src/session.ts`, `docs/DRIVER_APP.md` |
| Buttons, fields, cards and every other Figma component | `apps/web/src/components/ui`, one file for each, with the Figma name. See them at `/components` and in `docs/components.md`. Never draw your own |
| Icons | `apps/web/src/assets/icons.ts`, not `lucide-react` |
| Colors | `packages/design-tokens/src/index.ts` |
| Docker | `compose.yaml`, `docker/`, `docs/docker.md` |
| Khmer texts | `apps/web/src/locales/i18n.km.ts` |

## Rules

1. **The API decides.** It enforces the 30% limit, who may do what and which step comes next. The web app may show these but is never the only check.
2. **Privacy.** A dealer must not receive a driver's name, phone number, earnings or driver id before that driver accepts their offer. A test guards this: extend it, never weaken it.
3. **One accepted offer per driver.** This must stay true when two requests arrive at the same moment.
4. **No invented data outside `dev-data.ts`, the `test-data.sql` made from it, `test-dealers.sql`, and tests.** No made-up totals, ratings or offers. Mark estimates as estimates.
5. **Every visible text goes through `t('English text')`** with a Khmer line in `i18n.km.ts`. Say in the pull request which Khmer lines are new, so a native speaker can check them.
6. **Phone first** for driver pages: check them at 375 px wide. The driver app changes the language with a flag switch (`LanguageToggle`), the dealer and staff websites with a flag list (`LanguageMenu`). Khmer and English only. Dark mode is only for the dealer and staff websites: its colors are in `index.css`. Use `text-on-primary` for text on a green button, never `text-surface`, and check both modes.
7. **Secrets** go only in `.env` or the host's settings. Never in code, a commit or a chat. The Supabase secret key must never reach `apps/web`.
8. **The name "Grab EV360" is allowed, as our concept.** On 2 January 2027 the owner said that we may use Grab's logo and sent both files: `logo.png` (Grab EV360) and the short logo for the tab and the phone icon. Use only these files, never a drawing of your own or Grab's font. The written permission is not in this repository: ask the owner for a copy before a public launch. No contest or "prototype" words on the pages (the owner's decision of 1 January 2027). The sign-in pages and the driver pages keep one short line, "Not an official Grab product.", and nothing may claim Grab built, approved or runs it.
9. **Stay in the MVP.** The owner added on 1 January 2027, after the mentor's feedback: loan tracking, paying early, daily payment, repairs at a dealer, a 7-day free trial, and coins only for inviting a driver. The tech lead asked for the charging map on 31 December 2026. Not now: spending coins, charging sessions and paying for them, used EV market, care plans, support chat with people. On 1 January 2027 the owner also asked for an Overview and Settings page for dealers and staff, like page 2 of the Figma file. They show what waits and real counts only, no made-up numbers. On 2 January 2027 the owner also asked for charts for staff: they count real records (`ColumnChart`, `RowChart`), and staff make repayment products of their own. Some of these exist in the tag `showcase-v1`; do not bring them back unless a task says so.
10. **An accepted agreement never changes.** The database copies the product and its version into the request and the offer, and refuses a later change. Read the terms of a running loan from the offer, never from the product.
11. **Interest, the 30% share and every example amount are assumptions** until a finance partner agrees. Staff change them under Repayment products, never in code. The API still refuses a share above 30% and interest above 18% a year.
12. **Money is a demonstration.** No bank is connected. EV360 holds no real money, the KHQR picture cannot be paid, and the page says so. Outside the demo the payment routes answer 404 and the dealer records payments.

## Working with other people's agents

- Work on one task, in the files that task lists. If you must change something outside them, say so in the pull request.
- To change a route or a response: update `docs/API.md`, `apps/api` and `apps/web/src/api.ts` in the same pull request.
- Branch from `mvp` and open the pull request into `mvp`. Never push to `main`: it goes to the live site.
- Two files in one folder must not differ only in capital letters or in the ending (`Rows.tsx` and `rows.ts`): Windows opens the wrong one. `pnpm test:release` checks this.
- API code uses ES modules: local imports end in `.js`, also for `.ts` files.
- A new rule or a fixed bug comes with a test.

## A task is done when

- its "Done when" line in `docs/TASKS.md` is true
- `pnpm build` and `pnpm test` pass
- you ran the change in the browser if it is visible, in English and Khmer
- `docs/API.md` and the README still describe what the app does

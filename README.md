# Grab EV360

A team concept for Grab × DICHI Techpreneur 2.0. Not an official Grab product.

One flow: a driver sees the best EV for the old vehicle and only the repayment plans within the safe limit, books a visit at a dealer, accepts the final offer, pays a first payment that EV360 holds, collects the EV, and then follows the loan. Dealers open times, check vehicles, prepare EVs, add their own EVs and write repayment plans. Staff approve the plans and add dealers. The web and mobile apps support English and Khmer.

## Try the MVP

Use Node.js 22.13 or newer and the workspace's pinned pnpm. From the repository root run

```sh
pnpm install --frozen-lockfile
pnpm dev:local
```

On Windows, double-click `start-ev360.cmd` instead. It stops an old EV360 server by itself, installs the packages, starts EV360 and opens the page. `pnpm start` does the same on any system.

Or run all of it in Docker, with a PostgreSQL database, with `pnpm docker:up` ([guide](docs/docker.md)).

Play it in three tabs. The example is Sok Dara: he earns $22 a day, his tuk-tuk is worth $1,200 and the EV costs $2,200.

1. [Driver](http://localhost:5173/demo): **Start trade-in**, **Yes, find my EV**, then the plan. 6 months is left out because it costs more than 30% of his earnings. Choose 9 months, a time, and send.
2. [Dealer](http://localhost:5173/dealer): open the request, tick the four checks, write the value `1200` and send the offer.
3. Driver: accept, tick the agreement, pay with the PIN and book the pickup.
4. Dealer: tick the list and press **EV is ready**. Driver: **I am at the dealer to get my EV**. The loan of $1,000 starts.
5. Driver: see the loan schedule, pay a month, or pay everything and save the receipt.
6. [Staff](http://localhost:5173/admin): see the same loan under **Loans**, and change the plan under **Repayment products**. His agreement keeps its terms.

To play it again, open the [team page](http://localhost:5173/tools) and press **Start again**.

| Local role | Demo access |
|---|---|
| Driver | [Sign in](http://localhost:5173/app) with the code `dara` (or `1` to `32`) and the generated `DRIVER_PASSWORD` in `.local/.env`. The [team page](http://localhost:5173/tools) opens any test driver without a password |
| Dealer | Code `dlr_test_a` and the generated `DEALER_PASSWORD` in `.local/.env`. Other codes are `dlr_test_b` and `dlr_test_c` |
| [Admin](http://localhost:5173/admin) | The generated `ADMIN_PASSWORD` in `.local/.env` |
| EV Assistant | The **Assistant** tab. It answers from its own list. It also finds plans, such as "at most $90 a month", and shows sourced guides. To let it answer free questions too, add the free Gemini settings of [development](docs/development.md) to `.local/.env` and start EV360 again. Try it with `pnpm assistant:try`. The key is never in the web app or in GitHub |
| Every test payment | The PIN `246810`, or KHQR. Three wrong PINs stop that driver for 15 minutes |

The first local start generates separate random passwords on this computer. Keep the ignored `.local/.env` file private. The sample drivers and the simulated payment PIN are for development only. No real payment is collected. Local records persist in `.local/ev360`. Stop the API before starting another process on that directory. See [development](docs/development.md) for Windows, mobile and test instructions.

## How it fits together

| Directory | Responsibility |
|---|---|
| [apps/web](apps/web) | React, Vite, Tailwind and shadcn/ui driver, dealer and admin pages |
| [apps/mobile](apps/mobile) | React Native and Expo Router driver app |
| [apps/api](apps/api) | NestJS REST API, authorization and business rules |
| [packages](packages) | TypeScript contracts, API client, calculations, design tokens and compiler config |
| [docker](docker) | Images for the web app and the API, used by `compose.yaml` |
| [supabase](supabase) | PostgreSQL migrations, access tests and synthetic seed data |

Both clients use one API. The hosted configuration uses Supabase PostgreSQL, Auth and private Storage. The local demo runs the SQL migrations on embedded PostgreSQL. The driver app integration and payments are simulations.

## Project guides

- [Architecture and changes from both branches](docs/architecture.md)
- [Setup, mobile testing and commands](docs/development.md)
- [Admin dashboard and account access](docs/admin.md)
- [Expo setup and device checks](docs/mobile.md)
- [What works and what is missing](docs/requirements.md)
- [Components and pages](docs/components.md)
- [Docker](docs/docker.md)
- [REST API](docs/API.md) and [driver entry](docs/DRIVER_APP.md)
- [Database diagram, migrations and accounts](docs/database.md)
- [Security controls and open risks](docs/security.md)
- [Put EV360 online](docs/online.md)
- [Deployment and release checks](docs/deployment.md)

Run `pnpm check`, `pnpm lint`, `pnpm format:check`, `pnpm build`, `pnpm test` and `pnpm test:e2e` before review. CI also scans for exposed secrets and checks dependency advisories. Work from `mvp` and target review there. Treat the [task board](docs/TASKS.md) as planning history where it conflicts with the current API.

**Existing deployments** should review [migration precautions](docs/database.md) first. The earliest historical migration removes legacy showcase tables. Never seed a live project with the demo people.

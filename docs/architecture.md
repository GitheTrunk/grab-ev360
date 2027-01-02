# EV360 architecture

The driver can move between the browser and the Expo app. Both read the same driver record and send changes through NestJS. The dealer and admin portals live on the web. A completed handover starts the repayment schedule. The [admin dashboard](admin.md) manages access, sale stock and finance products. Only authorized dealer users can value a vehicle or make an offer.

```mermaid
flowchart LR
  Web[React + Vite] --> Client[Shared REST client]
  Expo[React Native + Expo Router] --> Client
  Client -->|HTTPS /v1| Nest[NestJS]
  Nest --> Auth[Supabase Auth]
  Nest --> Store[Store and SQL operations]
  Store --> PG[(Supabase PostgreSQL)]
  Nest --> Evidence[Private Supabase Storage]
  Store -. local demo .-> Local[(PGlite)]
```

## What changed

| Area | Starting point | Current branch |
|---|---|---|
| Clients | The `mvp` checkout at `354bcf3` supplied the web journeys. The separate `whole-system` checkout at `da3cd0d` had an Expo client tied to Python. | Web and native share TypeScript contracts and route construction. Each platform owns its presentation and navigation. |
| API | Unversioned MVP routes, and a separate prototype with numeric driver IDs and `/trade-ins` routes | A single versioned NestJS API. Opaque string IDs and authenticated identity determine ownership. |
| Affordability | The prototype counted savings toward available income. The MVP used earnings and existing debt. | Keep the MVP's earnings-only cap of at most 30%, subtract daily obligations, and show estimated savings separately. Eligibility and acceptance stay on the server. |
| Storage | The MVP had Supabase migrations and a temporary demo store. The Python prototype maintained a different model. | One ordered PostgreSQL history with account profiles, physical trial inventory, inspection values, appointments and referral records. The local database survives restarts. |
| Access | Stand-in driver consent, dealer codes and a shared operator password | Explicit local demo mode and provisioned Supabase Auth profiles for hosted environments. NestJS resolves active profiles, dealership and manager, inspector or viewer permissions on each request. Only the project owner can provision administrators. |
| Quality | Existing rule and journey tests | Migration and privilege checks, concurrent mutations, restart persistence, API contract checks, two browser suites and native bundle exports in CI. |

The separate prototype remains available for reference. There is no automatic migration of its data. The held initial payment and refund flow, deadline extensions, a bank connector, coins and live partner identity remain outside the MVP. The PIN and KHQR options simulate scheduled instalments. Vehicle recommendations use range, usage, costs and financing rules without external AI calls.

## Code map

- `apps/web/src/app` wires providers and lazy routes. Pages in `pages/{driver,dealer,admin}` compose features. Common controls, dialogs and feedback live in `components`. The host bridge and API client have separate session responsibilities. The Khmer dictionary is `locales/i18n.km.ts`.
- `apps/mobile/src/app` uses protected auth, onboarding and tab routes. Driver services restore the session, reload the server view and handle sign-out. Native components use safe areas and keyboard-aware forms.
- `apps/api/src/modules` groups HTTP controllers, DTOs and domain services. Shared guards resolve the actor. `ev360.service.ts` coordinates the core journey and `rules.ts` checks the finance rules. The store and database repository encapsulate data access. Database functions handle multi-row changes under locks.
- `packages/contracts` contains response and input types. `packages/api-client` implements HTTP, token callbacks, cancellation and error handling. `packages/shared` contains pure payment and display functions. `packages/design-tokens` owns colors, sizes and the vehicle artwork. `packages/config` holds common compiler settings.

## Performance and limits

The web app loads the active role's route on demand, lazy-loads images and keeps the last successful view during refresh. Hidden and offline pages skip polling. Stale requests are cancelled before they can overwrite a mutation. Driver reads filter daily records, offers and payments by owner. Indexed lookups replace repeated scans when joining dashboard data in memory.

The store reads large result sets in chunks, but the admin dashboard and some dealer views still assemble full sets of records. UI pagination limits rendering. Measure query time, network size and row counts with pilot-scale data before adding server-side cursors. Multi-dealer membership per user, background notifications and offline writes are outside the current data model.

See the [API](API.md), [database](database.md) and the official [pnpm workspace](https://pnpm.io/workspaces), [Expo monorepo](https://docs.expo.dev/guides/monorepos/) and [NestJS OpenAPI](https://docs.nestjs.com/openapi/introduction) guides.

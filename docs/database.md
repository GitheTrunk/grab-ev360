# Database and migration guide

The only schema history is [supabase/migrations](../supabase/migrations). The API checks `ev360_schema_version()` at startup. This revision expects **13**. Use a new, timestamped SQL file for changes. Preserve previously applied migrations.

## Logical relationships

```mermaid
erDiagram
  drivers o|--o| profiles : identifies
  dealers o|--o{ profiles : employs
  dealers ||--o| dealer_access : controls
  vehicle_types ||--o{ drivers : classifies
  drivers ||--o{ driver_days : records
  vehicle_types ||--o{ evs : classifies
  dealers ||--o{ vehicle_listings : lists
  evs ||--o{ vehicle_listings : represents
  vehicle_listings ||--o{ vehicle_units : groups
  vehicle_units ||--o{ trial_bookings : reserves
  drivers ||--o{ trial_bookings : books
  drivers ||--o{ requests : submits
  evs ||--o{ requests : selected
  requests ||--o{ inspections : receives
  dealers ||--o{ inspections : performs
  inspections ||--o| valuations : estimates
  requests ||--o{ offers : receives
  dealers ||--o{ offers : sends
  requests ||--o{ declines : receives
  offers ||--o| appointments : schedules
  offers ||--o{ payments : records
  dealers ||--o{ open_times : opens
  dealers ||--o{ visits : receives
  drivers ||--o{ visits : books
  requests ||--o{ visits : needs
  offers ||--o| holds : secures
  offers ||--o{ early_payments : shortens
  offers ||--o{ moved_payments : delays
  offers ||--o{ daily_takes : collects
  dealers |o--o{ products : writes
  products ||--o{ product_versions : keeps
  products |o--o{ requests : "copied into"
  requests ||--o| comparisons : shows
  drivers ||--o{ comparisons : sees
  dealers |o--o{ evs : owns
  drivers ||--o{ application_history : changes
  drivers ||--|| referral_codes : owns
  drivers ||--o{ referrals : refers
  drivers ||--o| referrals : joins
```

- `profiles.auth_user_id` matches a Supabase Auth user UUID. The hosted migration enforces an Auth foreign key for new rows. An owner must review pre-existing mappings before validating the constraint. A profile has one role and at most one dealer. `dealer_memberships` is a restricted view of dealer profiles. Multiple users can belong to one dealer. Dealer profiles must carry one of the roles in the [access guide](admin.md).
- `products`, `energy_prices` and daily driving records feed estimates. A request snapshots the selected terms. Currency columns use PostgreSQL numeric values. The API returns dollar amounts and calculates the schedule. `events` records application activity and `application_history` records stage changes.
- A dealer can register a physical unit for a listed EV. Sale stock is pooled on `evs` and decremented at handover. Demonstrators have unique serials, independent of the sale stock. A [range exclusion constraint](https://www.postgresql.org/docs/current/rangetypes.html) rejects overlapping confirmed bookings on the same unit. The end instant is exclusive so back-to-back bookings work.
- Stored functions and uniqueness constraints protect request creation, offer replacement, acceptance, completion and numbered payments. Blocking a dealer removes pending offers from consideration and preserves earlier agreements. Inspection and valuation rows are keyed by request and dealer. Referral credit is a single completion timestamp per referred driver, with no currency transfer.
- `visits` covers vehicle checks, pickups and repairs. `moved_at` is set when the dealer chose another time, and the driver sees that. A unique index on dealer and time lets one driver win, and a cancelled visit gives the time back. `holds`, `early_payments`, `moved_payments` and `daily_takes` belong to an accepted offer and are demonstration records. `evs`, `products` and `requests` have an optional `dealer_id`: empty means shared by every dealer, as before migration `20270107000000`. A plan can be active only when it is approved.
- `product_versions` holds the terms of every version of a product. Triggers write it, raise `products.version`, copy the product into `requests.rules` and `offers.rules`, and refuse a change of an accepted offer. Switching a product on, off or to the archive is not a version. `early_payments.kind` is `settle` when everything was paid, with the interest, the fee and the credit of that day.
- `ev360_restart_test_driver` removes the records of one invented driver (`drv_test_`) and refuses every other id.
- When Supabase Storage is present, the inspection migration creates a restricted `ev360-inspections` bucket. Embedded PostgreSQL skips Storage. Tests cover a simulated Storage schema and an actual local Supabase bucket.

## Local verification

`pnpm dev:local` runs PostgreSQL through PGlite. The adapter applies pending SQL files in order within a transaction and records their filenames locally. An empty database receives [synthetic records](../supabase/test-data.sql) once. Every later start runs [test-dealers.sql](../supabase/test-dealers.sql), which adds open times for new days. Update the source in `apps/api/src/dev-data.ts` and run `pnpm seed:sql` after building shared code. The Supabase CLI uses this same seed path in `config.toml`.

Run `pnpm test` for the schema 5 and 8 upgrade tests, an existing driver's preservation, RLS and RPC checks from [permissions.sql](../supabase/tests/permissions.sql), transaction and lifecycle tests, and a disk restart test. The latter closes Nest, launches a new process, signs in again and checks the completed handover, payment count, referral and serial.

For the full local stack, use Docker and `pnpm db:start` in an isolated environment. Confirm the CLI is targeting the local instance before applying pending migrations. Configure the API with the local Supabase URL and privileged server credential, disable demo mode and start `pnpm dev`. Supabase Auth users require separate provisioning. With an existing local stack, preview `pnpm exec supabase db push --dry-run`. Check that the target is the local development database before running `pnpm exec supabase db push` without any remote flag. Run `pnpm test:supabase` after the API build to exercise Auth, PostgREST, profile permissions, overlapping reservations, private uploads and process restarts.

## Admin transition

Schema 9 preserves existing profile IDs, converts the former `staff` role to `admin` and disables all converted accounts pending owner review. An already inactive account stays inactive. Existing dealer profiles keep their previous capabilities as managers. The migration updates the actor category on historical events without changing their text. Schema 10 checks for an active manager at offer acceptance under row locks. In the embedded demo a dealer has one local account. In Supabase one organization can have multiple authorized profiles.

Two hosted projects exist. Never mix them up.

| Project | State |
|---|---|
| `yibkxqrokasdyrypxjkk` (grab-ev360, Singapore) | Made on 2 January 2027. Schema 13, with the invented dealers, EVs and Sok Dara. Compared with a local PostgreSQL 16 that ran every migration file: columns, rules, indexes, triggers, functions, permissions and row level security are the same. Its tables came from one combined setup, so the history lists the 17 file names as applied. New migration files apply as usual. |
| `puzruhnrqxbdqnsthcof` (old) | Schema 7, in another account. Do not run migrations on it. `pnpm db:backup online` can copy its tables while its key is in `.env`. |

Do not infer compatibility from the version number alone. `pnpm db:verify` is read-only and returns a nonzero exit for incompatible settings.

## Hosted setup

1. Start with an empty staging project or a backed-up clone with the correct migration history. **The historical `20261225000000_remove_showcase.sql` permanently removes old showcase tables.** Stop on any unrelated tables or missing history. Do not replay that migration on a populated legacy database.
2. Follow the [Supabase migration workflow](https://supabase.com/docs/guides/deployment/database-migrations). Link the intended staging project using `pnpm db:link`. Compare `pnpm exec supabase migration list --remote` with version control and inspect `pnpm exec supabase db push --remote --dry-run`. Review the actual SQL and restore plan before applying changes.
3. With staging approval apply only the reviewed migrations. Keep `--include-seed` and the remote `db:test-data` helper away from production. Verify schema version 13, restricted privileges, the private bucket and its allowed content types. Check real Auth, PostgREST and Storage behavior using separate test organizations.
4. Load approved catalogue, driver, finance and operating-cost records. Driver profiles require an existing driver record. No Python database import or partner data sync runs automatically.
5. Provision driver and admin accounts using the [access guide](admin.md). Create confirmed Supabase Auth users before linking dealer profiles. Verify the user and organization status after assignment. Remove stale mappings before deleting accounts. Release to production only after validating a staging upgrade and backup recovery.

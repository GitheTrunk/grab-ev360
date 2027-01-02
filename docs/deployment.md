# Environments and release checks

Use separate Supabase projects, API origins and mobile application identifiers for each environment. The build commands compile locally. No workflow publishes a site, submits an app, changes a hosted database or sends a payment.

## Database release gate

This API expects schema **13**. The new project `yibkxqrokasdyrypxjkk` has it. The old project reports schema 7: leave it alone. To put this project online, follow [online.md](online.md). The rest of this page is for staging, releases and a later upgrade.

1. Confirm the intended project and compare its migration history, grants and actual tables with the [database guide](database.md). Take and test a backup. Rehearse the upgrade in an isolated staging copy. The historical showcase cleanup migration can remove tables. Never replay the entire chain on an existing project.
2. From a trusted server environment, run `pnpm db:verify staging` or `pnpm db:verify production`. These read-only checks use injected server settings or the corresponding ignored `apps/api/.env.staging` or `apps/api/.env.production`. Existing process settings take precedence, so use a clean shell for each target. Without a target the command can use the ignored root environment file. The checks read settings, schema metadata, empty projections and bucket configuration. They cannot prove that sign-in, permissions or uploads work.
3. Require an approved migration plan and a successful preflight on the selected project. Review each migrated admin mapping with its owner before reactivation. Test sign-in, permission changes, booking conflicts, handover, balances and private inspection photos with isolated staging accounts. Preserve driver privacy and verify a second dealer cannot access another organization's evidence.

For local integration checks, start Docker and run `pnpm db:start`. Keep CLI output private. If reusing a local stack, review `pnpm exec supabase migration list` and `pnpm exec supabase db push --dry-run` against the local database. Apply reviewed local changes with `pnpm exec supabase db push` using the pinned CLI and no remote target. Run `pnpm build`, `pnpm test:supabase` and `pnpm exec supabase stop`. This suite uses synthetic seed data and temporary identities on loopback. Its audit trail remains in the local volume.

## Build the clients

| Environment | Command | Purpose |
|---|---|---|
| Development | `pnpm dev:local` | Isolated demo on loopback. Use [development](development.md) for phone access. |
| Staging | `pnpm build:staging` | Build and verify bundles with the staging API origin and app identifiers. |
| Production | `pnpm build:production` | Build for the approved production origin and app identifiers. |

Set these four public environment variables in the build process. Release builds require explicit values and ignore local client environment files.

| Variable | Required value |
|---|---|
| `VITE_API_URL` | HTTPS API origin with no credentials, path, query or fragment |
| `EXPO_PUBLIC_API_URL` | Same origin as the web client. The REST client adds `/v1`. |
| `EV360_ANDROID_PACKAGE` | Approved Android application ID for the selected target |
| `EV360_IOS_BUNDLE_ID` | Approved iOS bundle identifier for the selected target |

The wrapper selects `VITE_DEPLOY_ENV` and `EV360_MOBILE_VARIANT`, enforces `EXPO_PUBLIC_AUTH_MODE=supabase` and passes only public settings and operating system paths to the build. The build verifies the configured API origin in the generated web assets and both native bundles. A release client refuses to start a demo session. Keep API credentials in the server environment. When building the web app independently, set both `VITE_DEPLOY_ENV` and `VITE_API_URL` and build the shared package first.

## Runtime setup

- **API.** Configure `NODE_ENV=production` and `EV360_ENV=staging` or `EV360_ENV=production`. Inject `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, the exact browser origins in `WEB_ORIGIN` and the host's `PORT`. Keep demo settings unset. Include workspace runtime dependencies, `packages/shared/dist`, Sharp binaries for the host platform and `apps/api/dist/contract-schemas.json`. Run `pnpm --filter ev360-api start` behind HTTPS. Check `GET /v1/health` for `ok: true` and `demo: false`, then perform an authenticated read.
- **Web.** Serve `apps/web/dist` over HTTPS with a fallback to `index.html` for application routes, including `/admin`. Preserve static assets. Verify security headers, the API allowlist and private photo previews. Vercel requires access to the complete workspace.
- **Mobile.** The build exports Android and iOS JavaScript bundles. Signed installation requires the approved account, signing credentials and [native build steps](mobile.md). Configure the same public settings in the corresponding EAS profile's environment. Test secure session restoration, navigation, keyboard, safe areas, English and Khmer on physical phones.

## CI and recovery

CI runs the workspace checks and an independent Docker-backed Supabase test job with no hosted credentials. A manual workflow run can also validate staging or production bundles after both jobs pass. Configure the four public repository variables above with a `STAGING_` or `PRODUCTION_` prefix for each target. The runner discards build outputs when the job ends.

Keep the last compatible client and API artifacts. On a failed release, stop writes and inspect schema compatibility before reverting application builds. Use a reviewed forward migration or the approved backup recovery plan for database changes. Real payments and Grab integrations remain simulated.

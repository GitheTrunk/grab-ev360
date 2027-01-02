# Development and testing

Use Node.js 22.13+ and pnpm 11.10.0. CI runs Node 24. Work from the root of the MVP checkout. The separate Python prototype can stay closed.

## Local demo

```sh
pnpm install --frozen-lockfile
pnpm dev:local
```

On Windows, double-click `start-ev360.cmd` in the project folder. It does every step below and opens the page.

To type the steps yourself on Windows with Corepack and no global pnpm shim, use the following commands from PowerShell. The second line installs the local shim used by nested scripts.

```powershell
corepack pnpm install --frozen-lockfile
corepack enable --install-directory node_modules/.bin pnpm
corepack pnpm dev:local
```

Vite serves [the driver sign-in](http://localhost:5173/app), [the team page](http://localhost:5173/tools) and proxies requests from `/api` to NestJS on port 3000. Check [health](http://localhost:5173/api/v1/health) for `ok` and `demo`. The API compiles once. Stop and restart the command after API or migration changes. A restart can require signing in again.

This command sets the demo flag and stores the migrated database under `.local/ev360`. Avoid running two servers with the same directory. To try a fresh database while preserving local work, stop the server and rename that directory as a backup. Keep Supabase credentials out of the demo environment, including `apps/api/.env`.

## Walk through one trade-in

The [README](../README.md#try-the-mvp) has the steps for the driver, dealer and staff tabs. The same driver stays completed after a restart. To repeat, press **Start again** on the team page. It removes the records of that one test driver.

## Use a phone

Stop `dev:local` first. On a trusted private Wi-Fi network start `pnpm dev:phone` on the computer. This exposes the local test servers to the LAN. In a second terminal run `pnpm mobile`. This targets an installed development build by default. For Expo Go, run `pnpm --filter ev360-mobile exec expo start --go` instead. See the [mobile guide](mobile.md) for device requirements. Use an Android emulator or the iOS Simulator on macOS as alternatives.

- Native development infers the computer from Metro and calls port 3000. To override, set `EXPO_PUBLIC_API_URL` in `apps/mobile/.env` to the computer's reachable origin, e.g. `http://192.168.1.20:3000`. Omit `/v1`. On the Android Studio emulator, `http://10.0.2.2:3000` normally reaches the host. A phone's loopback address points to the phone.
- Check the API health URL from the phone if the connection fails. Verify network isolation, private firewall rules and the Metro port. Stop any other Expo checkout using 8081. Avoid sharing the demo on a public network.
- To run Expo in a browser set the API's `WEB_ORIGIN` to include the actual Expo origin, often `http://localhost:8081`, as well as `http://localhost:5173`. Set the Expo public API origin to `http://127.0.0.1:3000`, restart the servers and press **w** in Metro. Browser preview sessions live in memory.
- Native releases need an explicit HTTPS API origin. See [deployment](deployment.md) before making a build.

## Configuration

Write the settings of one app into an ignored `.env` in its folder, such as `apps/api/.env`. `start-ev360.cmd` needs none. Run `pnpm dev` for an explicitly configured API and web app. The normal development command requires either Supabase settings or an explicit demo opt-in. Staging and production use `EV360_ENV` and separate API files. See [deployment](deployment.md).

| Scope | Settings |
|---|---|
| API network | `PORT` defaults to 3000. `HOST` defaults to loopback for development. `WEB_ORIGIN` takes comma-separated browser origins. |
| API hosted | Set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` together on the server. Set `NODE_ENV=production` in production. |
| API demo | `EV360_DEMO=true` enables local test sessions. `EV360_LOCAL_DB` selects a data directory. Without a directory this explicit mode is temporary. Set `NODE_ENV=development`. Use separate random `ADMIN_PASSWORD`, `DEALER_PASSWORD` and `DRIVER_PASSWORD` values of at least 12 characters. `dev:local` and `dev:phone` generate them at first start. `SESSION_SECRET` is optional. |
| API assistant | The AI of the EV Assistant, with a free Gemini key from https://aistudio.google.com/apikey: `ASSISTANT_URL=https://generativelanguage.googleapis.com/v1beta/openai`, `ASSISTANT_MODEL=gemini-3.5-flash-lite`, `ASSISTANT_EFFORT=low`, `ASSISTANT_PER_MINUTE=15`, `ASSISTANT_KEY` (secret), and `ASSISTANT_DRIVER_DATA=true` to let it read the plan of the driver who asks. Only with test drivers on a free key: the service may learn from what it gets. Without these the assistant answers from its own texts. |
| Web | `VITE_API_URL` defaults to `/api` for Vite. Use the deployed API origin for separate hosting. |
| Mobile | `EXPO_PUBLIC_API_URL` sets the API origin. `EXPO_PUBLIC_AUTH_MODE=supabase` forces email sign-in. A release also needs `EV360_MOBILE_VARIANT`, `EV360_ANDROID_PACKAGE` and `EV360_IOS_BUNDLE_ID`. |

## Verification

| Root command | What it covers |
|---|---|
| `pnpm check` and `pnpm lint` | TypeScript and Oxlint |
| `pnpm format:check` and `pnpm format` | Check and format shared packages, root scripts, API modules and database adapters |
| `pnpm build` | Shared calculations, API and schemas, Vite, Android and iOS JavaScript bundles |
| `pnpm test` | API rules, migrations, permissions, authentication, mobile logic, web translation keys and restart persistence |
| `pnpm test:system` | After building, exercise the shared client against two consecutive API processes on the same temporary database |
| `pnpm exec playwright install chromium` then `pnpm test:e2e` | After building, run isolated web and Expo browser journeys including 375 px layouts. Set `PLAYWRIGHT_CHANNEL=chrome` for an installed Chrome. |
| `pnpm test:supabase` | After starting and migrating the isolated local Supabase stack, check real Auth, RLS, API persistence and private Storage |
| `pnpm secrets`, `pnpm audit` and `pnpm peers check` | Current working files, registry advisories and peer dependency compatibility |

Playwright uses ports 3033, 5174, 5175, 3043 and 8093. Run `pnpm build` first. The production web preview on 5175 checks that a demo API cannot enable sample sign-in in a release bundle. The other tests use isolated test stores and synthetic records. The hosted evidence UI test mocks its endpoints. Native bundle exports and browser previews still require follow-up checks on real Android and iOS devices.

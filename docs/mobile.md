# Driver mobile app

The same NestJS service powers the Expo Router app and the website. Drivers can sign in, review vehicle and loan details, browse 2W, 3W and 4W models, request or cancel a trade-in, compare and decline offers, accept one offer, book a trial and arrange handover. A dealer confirms the appointment and records completion in the web portal. The Request tab shows the server's current status. Monthly payment simulations are restricted to demo sessions.

## Run on a phone

1. Install dependencies from the repository root with `pnpm install --frozen-lockfile`. Stop any local API process using the same development database and port.
2. On a trusted private network run `pnpm dev:phone`. This exposes the demo on the LAN. Use synthetic accounts only.
3. Use `pnpm mobile` in another terminal to open Metro for an installed development build. For a compatible Expo Go client, run `pnpm --filter ev360-mobile exec expo start --go` after the shared package has built. Scan the QR code from the phone.
4. If the device cannot reach the API, check `/v1/health` from the phone using the computer's LAN IP and port 3000. Set `EXPO_PUBLIC_API_URL` in `apps/mobile/.env` to the reachable API base without `/v1` and restart Metro. A physical phone's `localhost` points to itself. Metro host discovery is restricted to development.
5. Choose a sample driver and review the vehicle and loan amounts. Register a physical trial unit from the dealer portal before booking. The app keeps bookings on the selected model unless the driver explicitly switches to all vehicles.

Hosted sign-in requires a provisioned driver account in Supabase Auth and an active profile. Set `EXPO_PUBLIC_AUTH_MODE=supabase` to require this during development. The mobile client depends only on the public API origin and auth mode. Never supply server credentials through client environment variables.

## Development and release builds

The project includes `expo-dev-client`, native fonts, Expo SecureStore and [EAS build profiles](https://docs.expo.dev/build/eas-json/). Use separate [Expo environments](https://docs.expo.dev/eas/environment-variables/) for each target.

| Profile | Intended use | Required settings |
|---|---|---|
| `development` | Internal Android or iOS development client | Defaults to the local application ID `dev.ev360.concept`. Set a public API origin when automatic LAN discovery is unsuitable. |
| `development-simulator` | Internal iOS Simulator build | Inherits development settings and targets the simulator. |
| `staging` or `preview` | Internal release testing | Provide a separate HTTPS staging origin and approved application identifiers in the preview environment. |
| `production` | Store release | Provide the production HTTPS API origin and approved store identifiers in the production environment. |

Each profile selects `EV360_MOBILE_VARIANT`. For staging and production, configure `EV360_ANDROID_PACKAGE`, `EV360_IOS_BUNDLE_ID` and `EXPO_PUBLIC_API_URL` separately. These profiles require `EXPO_PUBLIC_AUTH_MODE=supabase`. A release rejects cleartext URLs and demo servers. Build variables beginning with `EXPO_PUBLIC_` are visible to app users.

To prepare a local [development build](https://docs.expo.dev/develop/development-builds/create-a-build/), use `pnpm --filter ev360-mobile exec expo run:android` with the compatible Android Studio SDK, or `pnpm --filter ev360-mobile exec expo run:ios` on a Mac with Xcode. Configure signing and device registration before installation on physical iOS devices. Cloud builds require the team's authorized Expo account and build credentials. Keep a separate ID for each installed variant.

## Verification

- `pnpm --filter ev360-mobile test` checks protected navigation, session mode, Khmer numerals, validation, status labels, offers and trial model selection.
- `pnpm --filter ev360-mobile build` type-checks and exports both native JavaScript bundles. Installable apps require the native build steps above.
- `pnpm --filter ev360-mobile exec expo config --type introspect` inspects resolved native configuration and plugins for the selected environment.
- After `pnpm build`, use `pnpm --filter ev360-mobile exec playwright test` for browser-based mobile journeys against a temporary API on port 3043 and Metro on port 8093. The tests use isolated synthetic records, including real dealer actions through the TypeScript client. The browser preview holds session tokens only in memory.
- On Android and iOS devices, check first launch, cold start with SecureStore, sign-out and revoked access, network reconnection, keyboard dismissal, camera cutouts, system bars, text scaling and Khmer readability. Review the cancellation and offer confirmation steps carefully. Verify that the device and web portal show the same booking, winning offer, handover state and payment balance.

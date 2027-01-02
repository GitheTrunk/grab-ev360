# How a driver enters EV360

The two clients call the same NestJS session routes. [API.md](API.md) describes the payloads.

## Isolated demo

1. The client checks `GET /v1/health`. The web route `/app` is the driver sign-in everywhere. With demo mode enabled, the web route `/tools` and the native demo screen offer synthetic driver profiles for the team. No driver page links to `/tools`, and a hosted build does not have it.
2. The driver chooses a profile and reviews permission to use profile, vehicle, trips and earnings information. The client sends these four scopes to `POST /v1/host/drivers/:id/authorize`.
3. The server issues a single-use code valid for one minute. The client posts it to `/v1/session` to get an eight-hour bearer token. By default, restarting the API invalidates demo sessions while retaining disk data.
4. The driver reviews the current vehicle, trade-in choice, outstanding balance and other loan payments. The API supplies estimates and available finance products. It checks the selected offer against the driver's eligibility before accepting.

The demo lets anyone on the demo network select a synthetic driver. Keep personal information out of demo records. Code redemption state is local to one API process.

## Hosted accounts

A driver enters an email and password. NestJS authenticates through Supabase Auth and checks an active driver profile before returning an access token. [Provision the profile](database.md) against the correct driver record first. Hosted users must sign in again after token expiry. Signing out clears the client session.

Driver history, daily records and costs must come from an authorized data source. No live Grab identity or trip feed is connected. The demo permission sheet does not provide legal consent records or a data deletion service. A partner integration needs an approved identity exchange, data-sharing scope, retention policy and revocation workflow before collecting real driver data.

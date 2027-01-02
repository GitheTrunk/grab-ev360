# Security and release risks

## Trust boundaries

- Only the NestJS runtime may receive `SUPABASE_SERVICE_ROLE_KEY`. This credential can bypass [Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security). Keep it in server secrets or an ignored API environment file. Keep database URLs, keys and passwords out of browser and Expo builds.
- Hosted sign-in uses an isolated Supabase Auth client. The server verifies the access token, rechecks the active profile, matches the required role and checks dealer blocks. Profiles are managed outside the client. Unmarked routes are denied by the access guard. A driver's or dealer's ID comes from that guard.
- The API limits dealer views to relevant requests and that organization's activity. Before acceptance, a dealer must never receive a driver's name, contact details, earnings or identifier. The winning dealer gets access only after acceptance. A blocked organization or one without an active manager cannot receive a new acceptance. Resolve any already accepted handovers operationally before blocking a dealer.
- Database grants deny direct browser reads and writes to privileged tables and functions. The API rechecks ownership and permitted state. Supabase query builders and typed RPC parameters carry user data. The local SQL adapter validates identifiers and binds values.
- Demo drivers can be selected by anyone with network access. Demo sessions, passwords and simulated payments are for synthetic data only. Production rejects demo flags and incomplete Supabase configuration. An unreachable or incompatible database prevents API startup.

## Account administration

See [admin permissions](admin.md). All converted administrator profiles are inactive until manually reviewed. The API accepts neither a client-supplied account role change nor a change to another organization. Hosted user creation validates an existing confirmed Auth identity via the [server-side lookup](https://supabase.com/docs/reference/javascript/auth-admin-getuserbyid) and checks profile uniqueness in the database. Profile role and activity changes are logged in the same transaction. In demo mode initial passwords are randomly generated in the ignored `.local/.env` file. Keep the file private. Password rotation does not unblock a dealer.

## Client and HTTP controls

The web app holds bearer tokens in tab session storage with an in-memory fallback. Expo uses [SecureStore](https://docs.expo.dev/versions/latest/sdk/securestore/) on native platforms and keeps browser preview tokens in memory. Restored native sessions must match the API origin. Access token expiry requires sign-in. Log out clears the browser and ends that session on the server: the demo keeps a list in memory, a hosted server asks Supabase Auth. Other sessions of the same person go on. The dealer and staff websites log out by themselves after 10 minutes without use. Each person can choose 5, 10, 15 or 30 minutes, never "off". The browser measures this, so it protects a computer that somebody left open. It is not a limit on the server.

DTOs reject unknown properties, enforce numeric limits and validate times. HTTP responses have security headers and disable caching. Errors hide internal failures. Browser origins are explicitly listed, with HTTPS required in production. React renders user text without raw HTML insertion. Configure the web host's own content security policy and verify permitted font, API and inspection image origins. A script injection in the web origin could still read a tab's token.

The API uses per-process throttling. Default limits are 120 calls per minute per route and client address, with tighter limits for session routes, uploads and demo payment attempts. Demo payment simulations allow three calls in 15 minutes, including successful attempts. Confirm real client address handling at the trusted ingress. Multi-instance deployments need shared rate controls or an upstream limit.

## Inspection evidence

A dealer needs their own inspection and an open trade-in request to upload a photo. The API checks authorization before buffering multipart data. It accepts one JPEG or PNG of at most 2 MiB and 16 million pixels. It verifies the file signature, decodes it, strips metadata and re-encodes a JPEG up to 1,600 pixels per side. It ignores the client's filename, denies replacement, checks the private bucket and gives authorized reads a 60-second signed link. Anyone holding that link can use it until expiry. Avoid logging URLs, tokens, request bodies or photographs.

## Before real accounts

- Run `pnpm secrets` on tracked and unignored files. It matches selected credential patterns and checks client variable names. It does not scan Git history, ignored files, all binary formats or every possible secret. If credentials are exposed, revoke them, replace them and check logs and history.
- Run `pnpm audit` and `pnpm peers check`. CI fails on high or critical dependency findings via `pnpm audit:deps`. Revisit overrides when upstream packages update. A clean advisory report is time-specific and cannot certify the application.
- Validate Auth expiry and revocation, account removal, restricted Storage access and malicious upload rejection in staging. Provision the lowest necessary privileges and test backup restoration. Review retention of inspection photos and event records, consent, redaction, deletion and incident procedures before collecting personal data.
- Simulation is isolated to demo mode. A dealer can record receipt manually. There is no bank transfer, payment verification, escrow or refund provider in this release.

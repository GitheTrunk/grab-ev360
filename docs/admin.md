# Admin dashboard

Run `pnpm dev:local` and open [Admin](http://localhost:5173/admin). The local password is the value of `ADMIN_PASSWORD` in the ignored `.local/.env` file on this computer. Hosted accounts sign in with their own confirmed email and password. The old web address `/staff` redirects to `/admin`. Every page has its own address, such as `/admin/approvals`, `/admin/dealers/new` or `/admin/accounts`. Old API clients must use [the current routes](API.md) and sign in again.

The header has the page title, the language, a bell with the plans that wait for an answer, and the account with Log out. On a phone the menu is behind the button on the left. The data refreshes every 15 seconds.

| Page | What to do |
|---|---|
| Overview | See what waits for you, the newest trade-ins and the latest activity. Staff only look at trade-ins: the dealer does the work. |
| Approvals | Read a dealer's repayment plan with the system checks. Approve it, or send it back with a note. |
| EV dealers | Add a dealer or a repair shop after you check three papers. Open one to make a password, or to block or restore access. |
| Accounts | Find a driver or dealer account, change a dealer role, or switch an account off. Verify the ID first. |
| Settings | Choose when the page logs you out (5, 10, 15 or 30 minutes), dark mode, how often new data comes and what the overview shows. Set the energy prices, see your account and read the rules. |
| Activity | Read up to 200 recent events. Use the database for an authorized review of older records. |

Dealers have the same settings for their own website. Each person's choices stay in that browser. One minute before the log out there is a question.

The mentor asked for a small staff side, so the overview has no charts and staff cannot change a trade-in. The shared EV list and the staff plans change through `PATCH /v1/admin/evs/:id` and `PATCH /v1/admin/products/:id`.

## Dealer access

| Role | Allowed within the assigned dealership |
|---|---|
| Viewer | Read permitted requests, inventory and activity. |
| Inspector | Viewer access plus inspection notes, valuation and evidence uploads when Storage is available. |
| Manager | Inspector access plus offers, decisions, inventory changes, handovers and payment records. |

An administrator cannot quote or value a trade-in for a dealer, accept an offer for a driver, promote a user to admin or change an account's ownership. The API checks the signed-in role and active status on each protected request. A driver’s name, phone, earnings and ID remain private from a dealer until that driver accepts its offer.

**Try a new dealership locally.** Under EV dealers, press Add a dealer, fill in the details and tick the three papers. The new account is a manager. Save the displayed code and password privately before closing the dialog. Use them in the [dealer portal](http://localhost:5173/dealer). Each demo dealership has a single login. Generating a replacement password invalidates the old one. Passwords for hosted users are managed in Supabase Auth.

**Link a hosted account.** First confirm the individual's identity and authority to represent the dealership. Create or locate their confirmed email account in Supabase Auth. In EV dealers, add the dealership or open the existing one, and link the account by its email address. Select the minimum role needed. The server rejects unknown, unconfirmed or already assigned users. Check the ID, role and status under Accounts and read Activity.

**Suspend access.** Deactivate one hosted user under Accounts or block every account at the organization under EV dealers. Re-enabling an organization keeps individually disabled profiles inactive. A hosted token that is still valid may work after access is restored. Use the Auth provider's session controls for a compromised account. In the demo, changing the single dealer account affects the whole dealership.

Keep a manager available for outstanding handovers. Blocking a dealership or removing its last active manager prevents new offer acceptances. Existing agreements remain on record. Assign a replacement manager before removing the current one when operations must continue.

## Hosted account setup for the project owner

Back up and reconcile the [database schema](database.md) before provisioning. Work in a protected database session. Never give an end user a database credential.

1. Verify the confirmed Auth email, UUID and approved business role using a separate trusted record. Check for an existing `public.profiles` row with that exact `auth_user_id`.
2. For a new driver, create the authorized driver record first. Associate the Auth UUID with `role = 'driver'` and its unique `driver_id`. Leave both dealer fields empty.
3. For the initial approved administrator, create one profile for an unassigned UUID with `role = 'admin'`, `active = true` and null `driver_id`, `dealer_id` and `dealer_role`. Never reuse a driver or dealer profile.
4. Schema 9 converted legacy staff profiles to inactive admins. Check each against the pre-migration access record. Keep previously disabled, unknown and unapproved accounts inactive. For a verified, approved administrator, update only the active flag of the matching inactive admin UUID with all three relationship fields null. Confirm exactly one row changed and record the approval separately.
5. Verify a fresh sign-in and a denied cross-role request. Provision dealers through the dashboard once the first admin has access.

No admin API can grant another administrator access. The hosted project owner remains responsible for initial provisioning, review and revocation.

# EV360 REST API

The web and Expo apps use the same [client](../packages/api-client/src) and [contracts](../packages/contracts/src). Update the contracts, the API, `apps/web/src/api.ts`, both clients' callers and this agreement together.

## Connecting

- Prefix every route below with **`/v1`**. For local development the first request is [GET /v1/health](http://127.0.0.1:3000/v1/health). Vite proxies `/api/v1` to the same API.
- [OpenAPI 3.1 JSON](http://127.0.0.1:3000/v1/openapi.json) and [local Swagger UI](http://127.0.0.1:3000/docs) describe the request DTOs and response models generated at build time. The UI is disabled in production.
- Send JSON except for photo uploads. Use ISO 8601 timestamps with an offset and US dollars for amounts. The server calculates balances and returns the updated view after a change.
- Health, sign-in and the demo host and exchange routes are public. For other requests send `Authorization: Bearer <token>`. Each namespace requires its own role. Hosted sign-in uses `driver`, `dealer` or `admin` and requires a provisioned profile. See [driver entry](DRIVER_APP.md).
- Errors use `{ "statusCode": 400, "message": "..." }`. Correct invalid inputs on 400, sign in again on expired sessions, and refresh the resource on a 409 conflict. A 403 can indicate denied access or a wrong PIN. Wait before retrying a 429. Avoid replaying mutations after a network failure until the current view is known.

## Core journey

| Method and route | Body | Returns |
|---|---|---|
| `GET /health` | | `{ ok, demo, version }`. The version is the database version. In the demo the web app asks for a restart when it is another one |
| `GET /host/drivers`, `GET /host/drivers/:id` | | Demo driver list or HostHome |
| `POST /host/drivers/:id/authorize` | `{ scopes }`, all of `profile`, `vehicle`, `trips`, `earnings` | `{ code }`, valid for one minute |
| `POST /host/drivers/:id/restart` | | Demo only, HostHome. The invented driver starts from the beginning: removes the requests, offers, visits, payments and trials of `drv_test_` drivers only |
| `POST /session` | `{ code }` | `{ token }`, valid for 8 hours |
| `GET /driver` | | DriverView |
| `POST /driver/details` | Optional `{ tradeIn, vehicleLoan, perDay }` fields for trade-in choice, total owed on the old vehicle and daily loan payments outside the driver app. Only before requesting offers | DriverView |
| `POST /driver/request` | `{ evId, productId? }`, `productId` from that EV's `options` | DriverView |
| `POST /driver/request/cancel` | | DriverView. Takes back the open request and its offers, so the driver can choose again. Only before accepting |
| `POST /driver/offers/:offerId/accept` | `{ price, tradein_value, months }` from the displayed offer | DriverView. If any reviewed field is supplied all three must match. Legacy empty requests remain supported |
| `POST /driver/handover` | `{ at }` | DriverView |
| `POST /session/sign-in` | `{ role, code?, password }` | `{ token }`. Hosted accounts use their email as `code`. The isolated demo uses a dealer code, a driver code or the admin password |
| `POST /session/sign-out` | | `{ ok }`. Ends the session of the `Authorization` header on the server. Always answers the same |
| `GET /dealer` | | DealerView |
| `POST /dealer/offers` | `{ requestId, price, tradeinValue, months }` | DealerView. A second offer replaces the first. `months` must be one of the request's `terms` |
| `POST /dealer/requests/:requestId/decline` | `{ reason, note? }`, reason `stock`, `condition`, `papers`, `loan` or `other` (then the note is needed) | DealerView. Final for this request, and takes back an offer already sent |
| `POST /dealer/requests/:requestId/payments` | `{ n }`, the next payment's number | DealerView. Records that the dealer received it. No money moves |
| `POST /dealer/requests/:requestId/confirm` | `{ at }`, the time the dealer saw | DealerView |
| `POST /dealer/requests/:requestId/complete` | | DealerView. Takes one EV out of stock |
| `GET /admin` | | AdminView with users, trials, applications, products, sale stock, dealers and up to 200 recent events |
| `GET /admin/me` | | `{ name, email }` of the signed-in admin, for the header. Both are null in the demo |
| `POST /admin/dealers` | `{ name, area, types, dealerRole, email? or authUserId?, phone?, address?, kind?, papersChecked? }`, kind `dealer`, `repair` or `both`, for a new dealer or `{ dealerId, dealerRole, email or authUserId }` for existing hosted dealerships | `{ admin, code, password? }`. Only demo accounts receive a one-time password display |
| `PATCH /admin/users/:id` | `{ active?, dealerRole? }` with at least one field | AdminView. The target must be a driver or dealer. Only dealers have a dealer role |
| `POST /admin/dealers/:id/enable` | | AdminView. Removes an organization block without reactivating individual hosted profiles |
| `POST /admin/products` | The plan (`name, types, terms, min_down_pct, fee_pct, min_earn_month, min_months_driving, share_pct, needs_approval, active`) and optionally `code`, `min_balance`, `max_balance`, `dealers`, `grace_days`, `early_allowed`, `early_fee_pct`, `starts_on`, `ends_on`, `smallest`, `nothing_under` | AdminView. 409 when another product has the code |
| `PATCH /admin/products/:id` | Any of these fields, such as `{ active }` | AdminView. Other terms make a new `version`. Switching on or off does not |
| `GET /admin/products/:id/versions` | | ProductVersion list, newest first |
| `POST /admin/products/:id/archive`, `POST /admin/products/:id/restore` | | AdminView. Nothing is deleted. A restored product is off |
| `POST /admin/products/test` | `{ product, sample }`, the whole product and `{ type, price, tradein_value, earn_day, loans_day, months_driving }` | ProductTest. Only calculates, saves nothing |
| `GET /admin/report` | Query `from`, `to` as dates and `type`, all optional | AdminReport, counted from the records. Without dates: the last six months. Loans show where they stand today |
| `PATCH /admin/energy` | `{ fuel_litre, kwh, source }` | AdminView. The prices behind every fuel comparison, with where they come from |
| `PATCH /admin/evs/:id` | `{ stock?, price? }` | AdminView |
| `POST /admin/dealers/:id/password` | | `{ code, password, admin }`. Demo only. Displays the password once and ends that dealer's sessions |
| `POST /admin/dealers/:id/block` | | AdminView. Blocks the organization on every request. Invalidates demo sessions. Hosted tokens may work again after re-enabling |

The old web path `/staff` redirects to `/admin`. There is no legacy API or login role. The server resolves the actor from their token. Admin users cannot change account types, grant admin privileges, submit inspections, make offers or accept them on a driver's behalf. Hosted creation requires an existing confirmed, unassigned Auth UUID. The user ID in `PATCH` is the profile UUID in hosted mode and a synthetic record ID in demo mode.

`DealerView.dealerRole` is `viewer`, `inspector` or `manager`. All three can read their dealership's permitted records. Inspectors may also submit inspection notes, valuations and photos. Only managers may make other dealer changes. See [admin permissions](admin.md).

## Inventory, inspections and driver services

| Method and route | Body | Returns |
|---|---|---|
| `GET /dealer/inventory` | | InventoryView for the signed-in dealer |
| `POST /dealer/inventory` | `{ evId, serial }` | InventoryView with the added trial unit |
| `POST /dealer/requests/:requestId/inspection` | `{ notes, value }` | InventoryView with inspection and valuation for that request and dealer |
| `POST /dealer/requests/:requestId/inspection/evidence` | Multipart `photo`, one JPEG or PNG, at most 2 MiB and 16 megapixels | Hosted only, 201 with `{ stored }` |
| `GET /dealer/requests/:requestId/inspection/evidence` | | Hosted only, `{ url, expiresIn }` with a 60-second signed URL |
| `GET /driver/assistant` | | `{ ai }`. True when the server has the `ASSISTANT_` settings |
| `POST /driver/assistant` | `{ question, lang, history? }`, up to 500 characters, `en` or `km`, and the last 6 turns as `{ from, text }` | `{ text, guides, wish }`. `guides`: the ids of the guides it used. `wish`: what the driver wants to see, such as `max_month`; the website looks for it in `evs[].plans`. All empty without an AI, when it fails or is unsure, or when its answer has a number that is not in our texts or the records. The app then shows its prepared answer. 8 questions a minute and 60 a day for each driver |
| `GET /driver/trials` | | TrialView including units, bookings and referrals |
| `POST /driver/trials` | `{ unitId, start, end }`, unit ID as a decimal string, future slot up to 7 days | TrialView |
| `POST /driver/referrals` | `{ code }`, 16 hex characters | TrialView |
| `POST /driver/offers/:offerId/decline` | | DriverView |
| `POST /driver/payments/simulate` | `{ n, method, pin? }`, next instalment number, method `pin` or `khqr`, six digits for PIN | Demo only, DriverView. No money moves |

## The trade-in flow

The website uses these routes. `POST /driver/request` and `POST /driver/handover` stay for the phone app and for requests that go to every dealer.

| Method and route | Body | Returns |
|---|---|---|
| `GET /driver/places` | Query `kind` = `check`, `pickup` or `repair`, and for a check `evId` and `productId` | List of DealerTimes: dealers with up to 8 free times. A pickup starts at least one day from now |
| `POST /driver/trade-in` | `{ evId, productId, months, timeId }`, a plan from that EV's `plans` | DriverView. Makes the request for one dealer and books the vehicle check, both or neither. 409 when the time is gone |
| `POST /driver/first-payment` | `{ method, pin? }` | Demo only, DriverView. Holds the money at the start, or payment 1 when there is none |
| `POST /driver/pickup` | `{ timeId }` | DriverView. Needs the held payment in a demo |
| `POST /driver/received` | | DriverView. Only after the dealer says ready. Stock goes down, the held money goes to the dealer, the loan starts |
| `POST /driver/problem` | `{ text }` | DriverView. The money stays held |
| `POST /driver/refund` | | DriverView. From 3 days after the first report. The driver can start again |
| `POST /driver/loan/early` | `{ amount, method, pin? }` | Demo only, DriverView. Lowers what is owed at once. The monthly amount stays, so the loan ends sooner. Less than everything: use `settle` to finish |
| `POST /driver/loan/settle` | `{ amount, method, pin? }`, the `total` of `flow.loan.settlement` | Demo only, DriverView. Pays everything. 409 when the price is another one now, for example after midnight |
| `POST /driver/loan/more-time` | `{ n }` | DriverView. Moves the next payment by 7 days, before its day, at most twice a year |
| `POST /driver/loan/daily` | `{ on, pin? }` | DriverView. The PIN is needed to turn it on |
| `POST /driver/loan/daily/sample-day` | | Demo only, DriverView. Adds one working day from the driver's own records |
| `POST /driver/repairs` | `{ timeId, problem }`, problem `brakes`, `tyres`, `battery` or `other` | DriverView |
| `GET /dealer/desk` | | DealerDesk: place, open times, visits, EVs, plans and payments |
| `POST /dealer/times`, `DELETE /dealer/times/:timeId` | `{ at }` on the hour or half hour, in the next 60 days | DealerDesk. A booked time cannot be closed |
| `POST /dealer/requests/:requestId/check` | `{ value }` | DealerView. Saves the inspection and sends the offer with the driver's term. If the value no longer fits that term, the next longer one that fits is offered |
| `POST /dealer/requests/:requestId/ready` | | DealerView. The driver can now confirm |
| `POST /dealer/visits/:id/move` | `{ timeId }`, an own open time that nobody booked | DealerDesk. Only a booked visit moves. The driver sees `moved: true`. 409 when the time is taken or the visit cannot move |
| `POST /dealer/trials/:id/cancel` | | DealerDesk. Only before the trial starts. The driver finds it under `cancelled` in TrialView |
| `PATCH /dealer/place` | `{ phone, address }` | DealerDesk. Staff checked the name, so a dealer cannot change it |
| `POST /dealer/visits/:visitId/done` | | DealerDesk. For a repair |
| `POST /dealer/evs`, `PATCH /dealer/evs/:evId` | `{ type, model, price, range_km, kwh_100km, stock, shown }` | DealerDesk. A dealer changes only its own EVs, never the shared list |
| `POST /dealer/plans`, `PATCH /dealer/plans/:planId` | PlanInput | DealerDesk. Always goes to staff first, also after a change. The status cannot be sent |
| `POST /admin/plans/:planId/approve`, `POST /admin/plans/:planId/send-back` | send-back needs `{ note }` | AdminView. Only a waiting plan can be answered |

Every payment in this table is a demonstration. Three wrong PINs stop all payments of that driver for 15 minutes. Outside the demo the payment routes answer 404, the pickup can be booked without a held payment, and the dealer records repayments.

## DriverView

- `evs` lists EVs in stock, prioritizing the driver's own vehicle type, then range for a usual day (`covers_day`), then the lowest price. Each has `savings` and a `plan`.
- `savings` uses the driver's daily records (`driver_days`) and the current `energy_prices` when there are records, and the typical costs for the vehicle type when there are none. `usage` summarises the records, or is `null`.
- `plan` is an estimate. It is `null` when no product is open to the driver. `reason` is then `no_product`, `earnings`, `months_driving` or `amount` (no product for this loan amount), and `need` is the amount or number of months required. When a plan exists but nothing fits, `fits` is false and `short_by` says how much lower the price must be.
- `plans` holds every plan within the safe limit, one for each term and amount at the start. Plans above the limit are never sent.
- `flow` holds the steps after the plan: `request` with its number and place, `check` and `pickup` visits, `pay_now`, `hold`, `loan` with its rules and early payments, and `repairs`. `pay_now` is empty when nothing has to be paid before the pickup.
- `hidden` lists the terms that are left out, each with the lowest payment it would cost and the limit, so the page can say why.
- `energy` is petrol and electricity only. `savings` also counts service.
- `flow.loan.agreement` is the product as it was when the driver asked. `settlement` is the price of paying everything today: what is owed, interest since the last payment day and the fee of the agreement, minus the daily payments of this month. Interest of later months is never added. `history` lists every payment with its principal, interest and what was left.
- `options` holds one plan per down payment the driver may choose, largest first. `locked` lists the down payments they do not qualify for yet, with what each asks. `needs_approval` means a finance partner has to agree.
- `declines` lists the dealers who said no, with the reason. `all_declined` is true when nobody is left to answer.
- After handover, `my_ev` shows amounts paid and outstanding, the next payment and nearby instalments.
- `ev` is the EV the driver asked for, with the comparison they saw at that moment, or `null` before asking.
- Each offer has `months_needed`, the shortest term of the request that keeps it within the limit, or `null`.

## Request lifecycle

On the website: the driver sends the trade-in with a visit, the dealer checks and sends the offer, the driver accepts, pays, books a pickup, and confirms the EV after the dealer says it is ready. In the phone app the driver requests offers from every dealer, accepts one, proposes a handover time and waits for confirmation, and the dealer records completion. Only completion counts as a switch to an EV.

Drivers can cancel open requests before acceptance, decline individual offers and change the proposed appointment until confirmation. A dealer may decline a request, withdrawing any pending offer. Dealer counterproposals and cancellation after acceptance are outside this workflow.

## Rules the API enforces

- A trade-in is optional. Its value first pays off the loan on the old vehicle. The rest is the credit. When the loan is larger, the driver pays the difference in cash.
- Trade-in credit counts toward the product's minimum down payment. The driver pays any remainder in cash (`cash_down`).
- Monthly instalments use the chosen product term and the outstanding balance. The monthly rate is one twelfth of the annual `fee_pct`. The first payment is due one month after handover. On the website without money at the start, payment 1 is paid before the pickup, so the next one is due after two months. The daily estimate uses 26 working days per month.
- `debt_day` may include the loan on the old vehicle. It still counts, although the trade-in pays that loan off, so the limit is on the careful side.
- Safe limit = the product's share of daily earnings (at most 30%) − existing daily loan payments, both those taken from earnings and those paid elsewhere, never below 0. An offer above it cannot be accepted. The fuel saving is not counted as income.
- The plan shown is the shortest term that fits across all products open to the driver, then the cheapest.
- The product and its version are copied into the request when it is sent, and from there into the offer. The database writes the copy and refuses a change after the driver accepts.
- A product is offered only while it is on, between its first and last day, for its dealers, and when the loan is between its smallest and largest amount. A dealer cannot send a value that makes the loan larger than that.
- A payment is late only after the extra days (`grace_days`) of the agreement.
- An EV that is out of stock cannot be asked for, accepted or handed over.
- A driver has at most one open request and one accepted offer. Accepting one declines the others and closes the request.
- The driver cannot accept an outstanding offer from a blocked dealer or one without an active manager. Existing agreements remain in the driver's history.
- A time at a dealer belongs to one driver. A request for one dealer is invisible to the others.
- A held payment reaches the dealer only when the driver confirms the EV. The dealer cannot complete that handover.
- A daily payment is the plan's share of that day, at most 30%. It is nothing under the plan's threshold or smallest amount, and stops when the month is paid.
- A dealer sees only requests for vehicle types they sell, and learns who the driver is only after the driver accepts their offer.

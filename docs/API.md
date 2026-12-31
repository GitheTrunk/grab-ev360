# EV360 API

This is the agreement between `apps/api` and `apps/web`. Change it in the same pull request as the code.

JSON in and out. Errors look like `{ "statusCode": 400, "message": "This offer is above the 30% safe limit" }`. Times are ISO 8601 in UTC. Money is in US dollars. After a change, the API returns the full, updated view.

## Works today

Driver routes need `Authorization: Bearer <token>` from `POST /session`; without it they answer 401. How a driver gets there: [DRIVER_APP.md](DRIVER_APP.md). Dealer and staff routes need the token from `POST /session/sign-in` in the same header. A session of one role never works for another.

| Method and route | Body | Returns |
|---|---|---|
| `GET /health` | | `{ ok }` |
| `GET /host/drivers`, `GET /host/drivers/:id` | | Stand-in driver app: test drivers, HostHome |
| `POST /host/drivers/:id/authorize` | `{ scopes }`, all of `profile`, `vehicle`, `trips`, `earnings` | `{ code }`, valid for one minute |
| `POST /session` | `{ code }` | `{ token }`, valid for 8 hours |
| `GET /driver` | | DriverView |
| `POST /driver/details` | Any of `{ tradeIn, vehicleLoan, perDay }`: trade in or not, what is still owed on the old vehicle in total, and loans paid outside the driver app. Only before asking dealers | DriverView |
| `POST /driver/request` | `{ evId, productId? }`, `productId` from that EV's `options` | DriverView |
| `POST /driver/request/cancel` | | DriverView. Takes back the open request and its offers, so the driver can choose again. Only before accepting |
| `POST /driver/trial` | `{ evId, day }`, `day` as YYYY-MM-DD from tomorrow, within 30 days | DriverView. Asks to try the EV for 7 days. One running trial at a time, and once per EV |
| `POST /driver/trial/cancel` | | DriverView |
| `GET /driver/help` | | `{ guides, faqs }` in both languages. Guides come from `knowledge/` with their `sources` and the day we `checked` them. The common questions hold live numbers |
| `POST /driver/ask` | `{ question, lang }`, lang `en` or `km` | `{ answer, topic, known, ai, app, mine, sources, guide, plans, suggestions }`. The EV Assistant. `plans`: up to 3 EVs with a plan that fits the wish in the question, the same numbers as on the plan page, never above the safe limit, and only while the driver can still choose. `sources`, `mine` (the driver's own working days) and `app` (EV360's own rules and numbers) say where the answer comes from, `guide` is the guide to read more. The question is not stored |
| `POST /driver/offers/:offerId/accept` | | DriverView |
| `POST /driver/check` | `{ at }` | DriverView. With a trade-in: the day the driver brings the old vehicle. May be changed until the dealer confirms. Refused when another driver has a time less than 1 hour away with this dealer |
| `POST /driver/check/agree` | `{ decidedAt }`, the `check.decided_at` the driver saw | DriverView. The offer gets the final numbers. Refused above the safe limit |
| `POST /driver/check/leave` | | DriverView. Stops with this dealer before agreeing, or while no EV is held. The request opens again with the other dealers' offers |
| `POST /driver/handover` | `{ at }` | DriverView. With a trade-in only after `check/agree` |
| `POST /session/sign-in` | `{ role: "dealer" \| "staff", code?, password }` | `{ token }`, valid for 8 hours. 401 when wrong, 429 after 5 wrong tries in a minute |
| `GET /dealer` | | DealerView |
| `POST /dealer/offers` | `{ requestId, price, tradeinValue, months }` | DealerView. A second offer replaces the first. `months` must be one of the request's `terms` |
| `POST /dealer/trials/:trialId/:step` | step `confirm`, `finish` or `cancel` | DealerView. The first dealer to confirm lends the EV |
| `POST /dealer/requests/:requestId/decline` | `{ reason, note? }`, reason `stock`, `condition`, `papers`, `loan` or `other` (then the note is needed) | DealerView. Final for this request, and takes back an offer already sent |
| `POST /dealer/requests/:requestId/payments` | `{ n }`, the next payment's number | DealerView. Records that the dealer received it; no money moves |
| `POST /dealer/requests/:requestId/check/confirm` | `{ at }`, the time the dealer saw | DealerView |
| `POST /dealer/requests/:requestId/visit/cancel` | `{ at }`, the time the dealer saw | DealerView. Calls off the check or handover, also when the driver did not come. The driver may pick another time |
| `POST /dealer/requests/:requestId/check` | `{ result: "trade_in" \| "keep", price, tradeinValue, months, reason?, note? }`. `keep` needs a reason: `condition`, `papers` or `other` (then the note is needed) | DealerView. The price can only go down. May be changed until the driver agrees |
| `POST /dealer/requests/:requestId/confirm` | `{ at }`, the time the dealer saw | DealerView |
| `POST /dealer/requests/:requestId/complete` | | DealerView. Takes one EV out of stock |
| `GET /staff` | | StaffView |
| `POST /staff/products` | all fields of a product | StaffView |
| `PATCH /staff/products/:id` | any fields of a product, such as `{ active }` | StaffView |
| `PATCH /staff/evs/:id` | `{ stock?, price? }` | StaffView |
| `POST /staff/dealers/:id/password` | | `{ code, password, staff }`. The only time the password can be read. Ends that dealer's sessions |
| `POST /staff/dealers/:id/block` | | StaffView. Ends that dealer's sessions |

The exact fields of each view are in `apps/web/src/api.ts`.

In DriverView:

- `evs` lists the EVs in stock: the driver's own vehicle type first, then those that cover the usual day (`covers_day`), then the lowest price. Each has `savings` and a `plan`.
- `savings` uses the driver's daily records (`driver_days`) and the current `energy_prices` when there are records, and the typical costs for the vehicle type when there are none. `usage` summarises the records, or is `null`.
- `plan` is an estimate. It is `null` when no product is open to the driver; `reason` is then `no_product`, `earnings` or `months_driving`, and `need` is the amount or number of months required. When a plan exists but nothing fits, `fits` is false and `short_by` says how much lower the price must be.
- `options` holds one plan per down payment the driver may choose, largest first. `locked` lists the down payments they do not qualify for yet, with what each asks. `needs_approval` means a finance partner has to agree.
- `declines` lists the dealers who said no, with the reason. `all_declined` is true when nobody is left to answer.
- `needs_check` is true while the old vehicle still has to be checked. `check` holds the time, the result and `final`: what the offer becomes when the driver agrees.
- `taken` lists the times other drivers booked with this dealer, without who they are. `held` is true while one EV is kept for this driver, `ev_free` when one is held or still free, and `can_leave` when the driver may stop with this dealer. `evs[].stock` counts only the EVs that are still free.
- `my_ev` holds the repayments once the EV is handed over: what is paid and left, the next payment, and the payments around it.
- `ev` is the EV the driver asked for, with the comparison they saw at that moment, or `null` before asking.
- Each offer has `months_needed`, the shortest term of the request that keeps it within the limit, or `null`.

## Target

The proposal for tasks A2 to A5, so web work can start before the API is ready. The signed-in user comes from `Authorization: Bearer <token>`.

| Method and route | Body | Who | Task |
|---|---|---|---|
| `GET /v1/me` | | everyone: `{ role, name }` | A2 |
| `GET /v1/driver` | | driver | A2 |
| `PUT /v1/driver/details` | `{ name, type, oldVehicle, oldYear, kmDay, fuelMonth, earnDay, debtDay }` | driver | A3 |
| `POST /v1/driver/request` | | driver | A2 |
| `POST /v1/driver/request/cancel` | `{ reason }` | driver | A4 |
| `POST /v1/driver/offers/:offerId/accept` | | driver | A2 |
| `POST /v1/driver/handover` | `{ at }` proposes, or agrees by sending the dealer's time | driver | A4 |
| `GET /v1/dealer` | | dealer | A2 |
| `PUT /v1/dealer/requests/:requestId/offer` | `{ evModel, price, tradeinValue, months }` | dealer | A2 |
| `DELETE /v1/dealer/requests/:requestId/offer` | | dealer | A4 |
| `POST /v1/dealer/requests/:requestId/handover` | `{ action: "confirm" \| "suggest" \| "complete" \| "cancel", at?, reason? }` | dealer | A4 |
| `GET /v1/staff` | | staff | A2 |
| `POST /v1/staff/dealers` | `{ name, area, types, email }` | staff | A5 |
| `PATCH /v1/staff/dealers/:id` | `{ active }` | staff | A5 |
| `PUT /v1/staff/costs/:type` | `{ elecKm, maintFuel, maintEv }` | staff | A5 |

## Steps of a request

```
new ──> requested ──> accepted ──> vehicle check ──> handover proposed ──> handover confirmed ──> completed
```

- **Vehicle check**, only with a trade-in; the stage stays `accepted` and `needs_check` is true. The driver books a day, the dealer confirms it and records the result: trade in at a final value, or the driver keeps the vehicle and buys without a trade-in. The driver then agrees, or stops with this dealer and chooses again. Until they agree, the offer keeps its estimated numbers.
- **Several drivers, one EV.** Many drivers may want the same EV from the same dealer. One dealer sees one driver an hour for the vehicle check. When the dealer confirms a check (or, without a trade-in, a handover), one EV is held for that driver. With none left, the dealer cannot confirm. The EV is free again when the driver stops or the dealer cancels a confirmed visit. Stock is one number for each EV, shared by all dealers.
- The driver may propose another time until the dealer confirms (`handover_ok`). The dealer can complete only a confirmed handover (`stage: "completed"`).
- Not built yet (A4): the dealer suggesting another time, and the driver cancelling while an EV is held after they agreed to the check (or, without a trade-in, after the handover is confirmed). Before that the driver can take the request back, and a dealer can decline, which withdraws their offer.
- Cancelling will be possible at every step before `completed` and will need a reason. The driver then starts again at `new`.
- Only `completed` counts as a switch to an EV.

## Rules the API enforces

- A trade-in is optional. Its value first pays off the loan on the old vehicle; the rest is the credit. When the loan is larger, the driver pays the difference in cash.
- Down payment: the credit counts towards the product's smallest down payment (0%, 10% or 20%). If it is less, the driver pays the rest in cash (`cash_down`).
- Monthly payment: equal amounts over 12, 24 or 36 months, with interest on what is still owed. `fee_pct` is yearly: 18 is 1.5% a month, the most a microfinance lender may charge in Cambodia. The first payment is due one month after the handover. Daily payment = monthly payment ÷ 26 working days.
- `debt_day` may include the loan on the old vehicle. It still counts, although the trade-in pays that loan off, so the limit is on the careful side.
- Safe limit = the product's share of daily earnings (at most 30%) − existing daily loan payments, both those taken from earnings and those paid elsewhere, never below 0. An offer above it cannot be accepted. The fuel saving is not counted as income.
- The plan shown is the shortest term that fits across all products open to the driver, then the cheapest.
- The terms are copied into the request when it is sent, so a later change by staff does not alter a running trade-in.
- A trial never shows the dealer who the driver is. Once confirmed, both see the same 4-digit code. No more trials of an EV can be confirmed than there are free. A trial takes nothing out of stock and does not hold an EV: the dealer decides.
- The EV Assistant and the Help Center use the topics in `apps/api/src/assistant.ts`, filled with live numbers, and the guides in `knowledge/`, each with a source and a date. A question with a danger sign (smoke, flood, swollen battery) always gets the danger guide. Without a match it says it does not know. An AI model is optional (settings in `assistant-model.ts`): it may only word our own texts and must name the ones it used, an answer with a number that is not in those is dropped, and it never receives the driver's name, id or dealer. It may also read what the driver wishes for (at most $150 a month, no down payment); `finder.ts` then finds the plans, so the model never sees or works out a price.
- The assistant looks up the working days of the driver who asks, by id (`records.ts`), for answers such as "one charge covers 26 of your last 26 days". Our own texts do this without a model. A model reads those numbers only with `ASSISTANT_DRIVER_DATA=true`: with real drivers, only on a paid key and after they agree.
- An EV that is out of stock cannot be asked for, accepted or handed over.
- A driver has at most one open request and one accepted offer. Accepting one declines the others and closes the request.
- A dealer sees only requests for vehicle types they sell, and learns who the driver is only after the driver accepts their offer.

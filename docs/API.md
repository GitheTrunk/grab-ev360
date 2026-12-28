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
| `POST /driver/loans` | `{ perDay }`, loans paid outside the driver app. Only before asking dealers | DriverView |
| `POST /driver/request` | `{ evId }` | DriverView |
| `POST /driver/offers/:offerId/accept` | | DriverView |
| `POST /driver/handover` | `{ at }` | DriverView |
| `POST /session/sign-in` | `{ role: "dealer" \| "staff", code?, password }` | `{ token }`, valid for 8 hours. 401 when wrong, 429 after 5 wrong tries in a minute |
| `GET /dealer` | | DealerView |
| `POST /dealer/offers` | `{ requestId, price, tradeinValue, months }` | DealerView. A second offer replaces the first. `months` must be one of the request's `terms` |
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
new ──> requested ──> accepted ──> handover proposed ──> handover confirmed ──> completed
```

- The driver may propose another time until the dealer confirms (`handover_ok`). The dealer can complete only a confirmed handover (`stage: "completed"`).
- Not built yet (A4): the dealer suggesting another time, cancelling, and withdrawing an offer.
- Cancelling will be possible at every step before `completed` and will need a reason. The driver then starts again at `new`.
- Only `completed` counts as a switch to an EV.

## Rules the API enforces

- Down payment: the trade-in value counts towards the product's smallest down payment. If it is less, the driver pays the rest in cash (`cash_down`).
- Monthly payment: equal amounts over the term, with the product's yearly fee on what is still owed. Daily payment = monthly payment ÷ 26 working days.
- Safe limit = the product's share of daily earnings (at most 30%) − existing daily loan payments, both those taken from earnings and those paid elsewhere, never below 0. An offer above it cannot be accepted. The fuel saving is not counted as income.
- The plan shown is the shortest term that fits across all products open to the driver, then the cheapest.
- The terms are copied into the request when it is sent, so a later change by staff does not alter a running trade-in.
- An EV that is out of stock cannot be asked for, accepted or handed over.
- A driver has at most one open request and one accepted offer. Accepting one declines the others and closes the request.
- A dealer sees only requests for vehicle types they sell, and learns who the driver is only after the driver accepts their offer.

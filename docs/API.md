# EV360 API

This is the agreement between `apps/api` and `apps/web`. Change it in the same pull request as the code.

JSON in and out. Errors look like `{ "statusCode": 400, "message": "This offer is above the 30% safe limit" }`. Times are ISO 8601 in UTC. Money is in US dollars. After a change, the API returns the full, updated view.

## Works today

Ids in the address are temporary, until sign-in exists (task A2).

| Method and route | Body | Returns |
|---|---|---|
| `GET /health` | | `{ ok }` |
| `GET /drivers/:id` | | DriverView |
| `POST /drivers/:id/request` | | DriverView |
| `POST /drivers/:id/offers/:offerId/accept` | | DriverView |
| `POST /drivers/:id/handover` | `{ at }` | DriverView |
| `GET /dealers/:id` | | DealerView |
| `POST /dealers/:id/offers` | `{ requestId, price, tradeinValue, months }` | DealerView. A second offer replaces the first |
| `GET /staff` | | StaffView |

The exact fields of each view are in `apps/web/src/api.ts`.

In DriverView, `savings` comes from the driver's daily records (`driver_days`) when there are any, and from the typical costs for the vehicle type when there are none; `usage` summarises those records, or is `null`. `plan` is an estimated repayment plan, or `null` when the vehicle type has no typical trade-in value. Each offer has `months_needed`, the shortest number of months that keeps it within the limit, or `null`.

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

- Today the code stops at "handover proposed" (`stage: "handover"`). A4 adds the rest.
- Cancelling is possible at every step before `completed` and needs a reason. The driver then starts again at `new`.
- Only `completed` counts as a switch to an EV.

## Rules the API enforces

- Daily payment = (price − trade-in value) ÷ (months × 26 working days), before interest.
- Safe limit = 30% of daily earnings − existing daily loan payments, never below 0. An offer above it cannot be accepted.
- A driver has at most one open request and one accepted offer. Accepting one declines the others and closes the request.
- A dealer sees only requests for vehicle types they sell, and learns who the driver is only after the driver accepts their offer.

# EV360 inside the driver app

EV360 is a mini app. The driver never signs in: the driver app opens it and says who the driver is, after the driver agrees.

## How it opens

```
driver app ── driver taps EV360 ──> permission sheet ── Allow ──> one-minute code ──> EV360 API ──> session (8 hours)
```

| Step | Here, in the stand-in app | With Grab |
|---|---|---|
| Ask and identify | `POST /host/drivers/:id/authorize` | `IdentityModule.authorize()` with GrabID |
| Swap the code | `POST /session` checks our own signature | The API exchanges the code with GrabID |
| Close | `leave()` goes back to `/app` | `ContainerModule.close()` |

Only `apps/web/src/host/bridge.ts` and `redeem` in `apps/api/src/session.ts` change for a real driver app. The modules are in Grab's public package [`@grabjs/superapp-sdk`](https://github.com/grab/superapp-sdk). Its documents describe the Grab passenger app; **ask Grab if the driver app opens mini apps in the same way.** A client id must also come from Grab.

`/app` is a stand-in, not a copy of Grab's app: own look, no Grab logo, test drivers only. On a server it opens only with `DEMO_HOST=true`.

## What data comes from where

| EV360 needs | Source | Driver types it? |
|---|---|---|
| Name, months driving | Driver app | No |
| Vehicle, year | Driver app | No, only confirms |
| Trips and distance per day | Driver app | No |
| Earnings per day | Driver app | No |
| Loans taken from earnings | Driver app | No |
| Fuel cost | Worked out from distance, typical use and the fuel price. A ride platform does not see what fuel was bought | No |
| Loans paid elsewhere | **Only the driver knows** | Yes, one question |
| Condition of the old vehicle | The dealer, at the visit | No |

Not asked for: phone number, passengers, location, documents.

## Still open

- Which of these fields may Grab share with a mini app in Cambodia, and under which scope names?
- Stopping sharing ends the session on this phone. Deleting data EV360 already stored is not built.
- The agreement itself is not stored yet (who agreed, to what, when).
- A code can be used more than once during its one minute. GrabID codes work once.

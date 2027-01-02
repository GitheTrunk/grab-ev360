# EV360 MVP: tasks

**Deadline: not set yet.** The owner fills this in: `____-__-__`

Put your name in **Owner** when you start and change **Status** as you go: `open` → `doing` → `review` → `done`.

## What must work on the deadline

A real driver signs in, sees a savings estimate, asks for offers, gets a real offer from a real dealer, accepts it, and the dealer completes the handover. Staff can follow every step. Everything else is extra.

## Order

```
A1 database ──> A2 sign-in and roles ──> A3 to A5 ──> D1 test together ──> D2 pilot
B and C pages can start now, using docs/API.md and the test data
```

A1 and A2 hold up the most other work, so give them an owner first. If time runs short, drop the tasks marked *can wait*.

## Done

| Task | What |
|---|---|
| 0 | Demo removed. Journey from savings to proposed handover works with test data. Tests, translation check, pnpm and Turborepo |
| Repayment requirements, 28 Dec | Buy with or without a trade-in, 0%, 10% or 20% down, 12, 24 or 36 months at 1.5% a month, loan on the old vehicle, dealers decline with a reason, choose again, payment dates in My EV |
| Vehicle check, 30 Dec | With a trade-in, the driver books a day for the dealer to check the old vehicle. The dealer takes it at a final value or lets the driver keep it, and the driver agrees or chooses another dealer. One driver an hour for each dealer, and one EV is held from the confirmed visit |
| Trello, Sprint 2, 30 Dec | Free 7-day trial (book, confirm, code, finish), EV Assistant in Khmer and English from our own data |
| Trello, Sprint 2, 30 Dec | Help Center with 9 EV guides, common questions and the EV Assistant inside. Sources in `knowledge/`, 20 test questions |
| Trello, Sprint 2, 31 Dec | EV Assistant finds real plans for a wish and answers from the driver's own working days. Optional AI model |
| Tech lead, 31 Dec | Charging map in the Help Center: public stations near the driver, from the official list. The location stays on the phone |
| Trello, Sprint 1 | Repayment products set by staff, EV choice with stock, saved comparisons, dealer confirms and completes the handover |

## A. Backend: `apps/api`

| Task | What | Needs | Done when | Owner | Status |
|---|---|---|---|---|---|
| **A1** | Real database. New Supabase project, tables as SQL migrations in `supabase/migrations/`, a Supabase `Store` | Owner creates the project | The journey tests pass on both stores. Two accepts at the same moment leave one accepted offer. The API refuses to start in production without its database settings. Tables are closed to the browser | | review |
| **A2** | Sign-in and roles with Supabase Auth: drivers by phone code, dealers and staff by invitation. Routes move to `/v1` and use the signed-in user, not an id in the address | A1 | Tests show each role is refused what is not theirs. `?as=` is gone | | part done: own passwords instead of Supabase Auth |
| **A3** | Driver details: create and edit name, vehicle, km a day, fuel spend, earnings, loans. Savings use what the driver entered | API.md | Savings and safe limit follow the entered numbers. Details lock while a request is open | | open |
| **A4** | Finish the handover: dealer confirms, suggests another time, or completes. Either side cancels with a reason. Dealer withdraws an offer | API.md | Each step has a test, including the steps that must be refused. After cancelling, the driver can ask again | | part done: confirm, complete, dealer declines, driver takes the request back before accepting or stops at the vehicle check |
| **A5** | Staff actions: invite a dealer, switch a dealer off, edit reference costs | A2 | A switched-off dealer sees no requests and cannot send offers | | open |

## B. Driver pages: `apps/web/src/driver`

| Task | What | Needs | Done when | Owner | Status |
|---|---|---|---|---|---|
| **B1** | Details form before the savings page | A3 or API.md | A driver can enter and correct their details at 375 px wide, with clear messages for wrong input | | open |
| **B2** | Sign-in with phone number and code | A2 | Works with Supabase test numbers. Signing out works | | open |
| **B3** | Handover states: proposed, confirmed, another time suggested, completed, cancelled | A4 or API.md | The driver always sees what happens next and who must act | | part done: proposed, confirmed, completed |
| **B4** | A contact number for help on every driver page | Owner gives the number | Tapping it starts a call | | open |
| **B5** | Khmer review by a native speaker, including dates (`dates.ts`). Error messages from the API still appear in English | | A native speaker has read every page in Khmer | | open |

## C. Dealer and staff pages: `apps/web/src/dealer`, `apps/web/src/staff`

| Task | What | Needs | Done when | Owner | Status |
|---|---|---|---|---|---|
| **C1** | Offer form: dealer enters the EV model. Withdraw an offer | A4 or API.md | A dealer can send, change and withdraw an offer | | open |
| **C2** | Dealer handover: driver's contact, confirm, suggest another time, complete, cancel | A4 or API.md | Contact details show only after the offer is accepted | | part done: confirm and complete |
| **C3** | Sign-in for dealers and staff | A2 | An invited person can set a password and sign in. Nobody else can | | part done: own passwords instead of Supabase Auth |
| **C4** | Staff page: filter requests, open one, see what is stuck | A2 | Staff can find any request that has waited more than 2 days | | open |
| **C5** | Reference costs page, with real fuel, electricity and service costs | A5, owner gives the figures | No placeholder costs are left | | open |
| **C6** | *Can wait:* split driver pages from dealer and staff pages into two web apps | B and C done | Both build and deploy on their own | | open |

## D. Together

| Task | What | Needs | Done when | Owner | Status |
|---|---|---|---|---|---|
| **D1** | Deploy `mvp` to its own Vercel projects with the new database, then test the whole journey on real phones | A1 to A4, B1 to B3, C1 to C3 | Three people finish the journey without help | | open |
| **D2** | Pilot with real drivers and dealers | D1, SMS provider | First completed handover | | open |

## Waiting for the owner

- [ ] Deadline, and who takes A, B and C
- [ ] Supabase project set up as in the README, with the showcase tables removed (for A1)
- [ ] Real fuel, electricity and service costs per vehicle type (for C5)
- [ ] Help contact number (for B4)
- [ ] SMS provider, which costs money (for D2)
- [ ] First dealers and drivers (for D2)

# Where the big requirements document stands

Checked on 2 January 2027 against the document "Complete System Refactoring, UI/UX Redesign and MVP Implementation". The numbers are its sections. Everything under **Works** has an automated test.

Start the demonstration at `http://localhost:5173/demo`. It signs Sok Dara in at once and opens the home page. Start it again from `http://localhost:5173/tools`.

## Works

| Section | What |
|---|---|
| 3, 4 | Driver app, one dealer portal, one admin portal on one API and one database. The driver enters from a stand-in driver app, without a second login |
| 7, 8 | One shared component for each part (`/components`), one alert for everyone, questions open on the same page inside the screen |
| 9 | The main pages fit 320, 360, 390, 430, 768, 1024, 1280, 1440 and 1920 px in English and Khmer |
| 10, 34 | The whole story of Sok Dara: $22 a day, EV $2,200, old tuk-tuk $1,200, loan $1,000, 30% limit $171.60. 6 months is left out with the reason, 9 and 12 months are offered |
| 11 | Own vehicle type first, then range, then price, with the reasons. Only EVs in stock |
| 13 | Open times, vehicle check, pickup, repair and moving a visit. One driver for each time, also when two tap together |
| 14 | Repayment products: create, change, test, switch on and off, archive, restore, versions. Accepted agreements never change |
| 15, 16 | Limit, interest, terms and daily payments in the API. No payment on a slow day, never above 30% of a day |
| 17, 18 | Loan table with principal and interest, payment history, receipt as a picture, today's price for paying everything |
| 20 | 7-day free trial with numbered vehicles, such as EV-001, and no double booking |
| 21 | Petrol and electricity next to each other, service and loan apart. Staff set the prices and write the source |
| 23, 24 | Dealer and admin portals. Staff see charts and loans from real records |
| 27, 29 | Schema 13 with triggers that protect agreements, row level security, secret check, separate dealers |

## Works in a smaller way

| Section | Today | Missing |
|---|---|---|
| 12 | Trade-in, and buying without a trade-in | Selling a vehicle without buying an EV. Photos only on a hosted server |
| 14 | Interest on what is still owed, paid every month | A second way to calculate interest, or another payment rhythm |
| 19 | A KHQR sample with a clock, and a simulated payment | A real KHQR code. It needs a Bakong merchant account and an API token |
| 22 | "Questions about you" in Help: answers from the driver's own records, without AI | AI with search in documents. It needs an AI key, a budget and checked texts |
| 24 | Fixed roles: driver, admin, and dealer manager, inspector or viewer | Roles that staff can build themselves, editing help texts and logos on the page |
| 25 | Column and row charts for the real questions, tables with search, filters and pages | Sorting by column and choosing columns |
| 30 | One combined trade-in flow, referrals optional | Coins are counted, not paid |

## Not done, and why

| Section | Why |
|---|---|
| 5 | Grab's own logo is in the app since 2 January 2027, with the owner's yes. Grab's fonts and the real KHQR art are not copied. All logo files are named in `apps/web/src/assets/index.ts` |
| 26 | The Figma connection is at the limit of its free plan, so the new pages are not in Figma yet. Component names and pages are in [components.md](components.md) |
| 32 | The online database is ready (schema 13). The API and the website are not online yet: the owner has to say yes to a push and open the accounts, see [online.md](online.md) |
| 33 | Real phones and the iOS and Android builds are not tested. The phone app (`apps/mobile`) has the older flow, without repayment products, settlement and receipts |

## Decisions that only people can make

1. A finance partner: interest, 30% share, smallest and largest loan, extra days, fee for paying early. Today these are assumptions.
2. Grab: a written yes for the logo that we can show, and taking money from earnings.
3. A Khmer speaker: reading the new Khmer lines.
4. Real prices for petrol and electricity, with a source and a date.

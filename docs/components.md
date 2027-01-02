# Components and pages

The website has one flow, in the order of the Figma page "3 Build this: driver, EV dealer, staff". A page connects flow parts to the API. A flow part only shows data and reports what the user did.

Open [the components page](http://localhost:5173/components) in the demo. It shows every component with every state, in the groups of the Figma page "1 Start here and Design System". The language button shows them in Khmer.

## Layers

| Layer | Where | What belongs there |
|---|---|---|
| Colors | `packages/design-tokens/src/index.ts` | The "EV360" variables of Figma, shared with mobile. Change a color here only |
| Theme | `apps/web/src/styles/index.css` | The Figma names as Tailwind classes: `bg-primary-soft`, `text-text-2`, `rounded-card`, and the text styles `type-h1` to `type-caption` with their Khmer versions |
| Fonts | `apps/web/src/styles/fonts.css` | Inter for English and Hanuman for Khmer. They are inside the app, so it works without internet |
| Icons | `apps/web/src/assets/icons.ts` | The Figma icons. Never import from `lucide-react` directly: its newest drawings differ from Figma |
| Pictures | `apps/web/src/assets/index.ts` | `art.logo`, `art.ev['3W']`, `art.old['3W']`, and `drawnIcon('trade')` for a service tile |
| Figma components | `apps/web/src/components/ui` | One file for each Figma component, listed below |
| Shared parts | `apps/web/src/components/common` | Made from the components: ActionBar, CheckList, LinkList, DoneScreen, WaitScreen, VehicleLine, PortalShell, DataTable, TableTools (search and filters above a table), ActivityList |
| Flow parts | `apps/web/src/features` | One folder for each subject |

## Figma name and file

| Group | Figma component: file in `components/ui` |
|---|---|
| Buttons and fields | Button: `button`. Field: `field` (Input, PhoneInput, Textarea, Select). Search field: `search-field`. Checkbox: `checkbox`. Toggle: `toggle`. Chip and Filter chip: `chip`. Language switch: `language-switch` |
| Cards and choices | EV product card: `ev-product-card`. Service tile: `service-tile`. Info tile: `info-tile`. GrabCoins card: `grabcoins-card`. KHQR card: `khqr-card`. Referral card: `referral-card`. Coin entry: `coin-entry`. Category card and Option card: `option-card`. Payment preference: `payment-preference`. Photo slot: `photo-slot`. Calendar day: `calendar-day`. Skeleton: `skeleton` |
| Savings chart and assistant | Savings chart: `savings-chart`. Chat bubble: `chat-bubble`. Suggestion: `suggestion`. Section header: `section-header`. Summary row: `summary-row` |
| Navigation | Status bar: `status-bar`. Mobile header: `mobile-header`. Bottom navigation: `bottom-navigation`. Sidebar: `sidebar`. Top bar: `top-bar` (bell and account list: `menu`). Pagination: `table-pagination` |
| Status and messages | Status badge: `status-badge`. Step indicator: `step-indicator`. Timeline item: `timeline-item`. Toast: `toast` (only on the components page). **Every message and question: `alert`**, see below. Notice: `notice`. Empty state: `empty-state`. KPI card: `kpi-card` |
| Without a component of their own in Figma | `card`, `dialog`, `table`, `progress`, `separator`, `LoadState` |

Use these components. Do not write a new button, card or color inside a page. If a part is missing, add it to Figma and to the components page first.

Different from Figma on purpose: a button does not grow in focus and a chosen card does not grow when the driver taps it, so the page does not jump. Status bar is only for pictures, because a real phone draws its own.

## Pages

| Who | File | Pages, in order |
|---|---|---|
| Driver app home (stand-in) | `pages/driver/HostApp` | home |
| Driver | `pages/driver/ChoosePages` | vehicle, ev, types, plan, table, chosen, visit |
| | `features/onboarding/MyDetails` | details: loans and keeping the vehicle. Most drivers skip it |
| | `pages/driver/OfferPages` | sent, declined, offer, agreement, pay, paid, pickup, booked, problem |
| | `pages/driver/LoanPages` | received, loan, schedule, info, month, early, time, daily, repair |
| | `pages/driver/MorePages` | help, invite, trial |
| Dealer | `pages/dealer/DealerPortal` | trade-ins, visits and open times, EVs, plans, payments |
| Staff | `pages/admin/AdminDashboard` | approvals, EV dealers, accounts, activity |

`pagesFor` in `pages/driver/DriverApp.tsx` says which pages are open at each step. The address `/driver?page=plan` only picks one of them, so nobody can jump over a step, and the back button of the phone works.

## Good to know

- The loan table, paying early and the daily payment are worked out in `packages/shared`, with tests. The API and the pages use the same functions.
- Every text goes through `t()`. Only the headings of the components page are in English, because that page is for the team.
- `features/payments/PayFlow` is the only way to pay. Use it for every new payment.
- The Khmer lines from 1 January 2027 in `i18n.km.ts` are new. A native speaker has to read them.
- White text on the brand green has a contrast of 2.8 to 1. The guideline is 4.5 to 1 (3 to 1 for large text). It follows the Figma design. `primary-text` would pass.
- `apps/web/tests/journey.spec.ts` plays the flow with a driver, a dealer and staff, and opens every page at 375 px in Khmer.

## Charts

`ColumnChart` shows one measure over time, `RowChart` a few kinds side by side, both in `components/ui/bar-chart.tsx`. Give them real counts from the API. One measure has one color and no legend, the title names it. Every column has a tooltip for mouse, touch and keyboard, and "Show the numbers" opens the same data as a table. Never put two different units in one chart.

## Alerts

There is one alert for drivers, dealers and staff: `apps/web/src/components/ui/alert.tsx`. It has no extra package.

| To say | Use | It closes |
|---|---|---|
| Something worked | `alert.success('Saved')` | by itself after 3 seconds |
| Something failed | nothing: `useAction()` calls `alert.error()` with the message of the API | with OK |
| Be careful, or good to know | `alert.warning('…')`, `alert.info('…')` | with OK |
| Are you sure? | `<ConfirmDialog danger … />` | with one of the two buttons |

Write the English text. The alert shows the Khmer line from `i18n.km.ts`. A message that must stay on the page, such as a loan that is late, is a `Notice`. A wrong field shows its message under the field.

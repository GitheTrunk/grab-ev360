import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';

const phone = { width: 375, height: 812 };

test('a built web app refuses a demo backend before offering sign-in or driver selection', async ({ page }) => {
  await page.setViewportSize(phone);
  let demo = true;
  const unexpected: string[] = [];
  await page.route('**/v1/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (!path.endsWith('/v1/health')) unexpected.push(path);
    return route.fulfill({ json: { ok: true, demo } });
  });
  await page.goto('http://127.0.0.1:5175/admin');
  await expect(page.getByText('This app cannot connect to a demo server.')).toBeVisible();
  await expect(page.locator('input')).toHaveCount(0);
  await flip(page);
  await page.goto('http://127.0.0.1:5175/app');
  await expect(page.getByText('កម្មវិធីនេះមិនអាចភ្ជាប់ទៅម៉ាស៊ីនមេសាកល្បងបានទេ។')).toBeVisible();
  await fitsScreen(page);
  expect(unexpected).toEqual([]);
  demo = false;
  await flip(page);
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByLabel('Password', { exact: true })).toBeVisible();
});

async function fitsScreen(page: Page) {
  const widths = await page.evaluate(() => {
    const root = document.documentElement;
    const modal = document.querySelector('dialog[open], [role=dialog]');
    return [root.scrollWidth - root.clientWidth, modal ? modal.scrollWidth - modal.clientWidth : 0];
  });
  expect(widths).toEqual([0, 0]);
}

async function signIn(page: Page, role: 'dealer' | 'admin') {
  await page.goto('/' + role);
  if (role === 'dealer') await page.getByLabel('Dealer code').fill('dlr_test_a');
  await page.getByLabel('Password', { exact: true }).fill(role === 'admin' ? process.env.EV360_E2E_ADMIN! : process.env.EV360_E2E_DEALER!);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Overview');
}

const at = (page: Page, name: string) => expect(page.locator(`[data-page=${name}]`)).toBeVisible();
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
/** The websites for dealers and staff have a list. The driver app has a switch. */
async function pick(page: Page, name: 'English' | 'ខ្មែរ') {
  await page.locator('[data-slot=language-menu]').first().click();
  await page.getByRole('menuitemradio', { name }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', name === 'English' ? 'en' : 'km');
}
const flip = (page: Page) => page.getByRole('switch', { name: 'English / ខ្មែរ' }).click();
/** The same switch for an inner page, which has none of its own: the saved choice, then the page again. */
async function otherLanguage(page: Page) {
  await page.evaluate(() => localStorage.setItem('ev360-lang', localStorage.getItem('ev360-lang') === 'km' ? 'en' : 'km'));
  await page.reload();
}
/** On a phone the portal menu is behind a button. */
async function menu(page: Page, name: string) {
  const open = page.getByRole('button', { name: 'Menu' });
  if (await open.isVisible()) await open.click();
  await page.getByRole('navigation', { name: 'Menu' }).locator('a, button').filter({ hasText: name }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
}
/** An error stays until the person taps OK. */
async function failed(page: Page, text: string) {
  const box = page.getByRole('alertdialog');
  await expect(box).toContainText(text);
  await box.getByRole('button', { name: 'OK' }).click();
  await expect(box).toHaveCount(0);
}
async function tickAll(page: Page) {
  for (const box of await page.getByRole('checkbox').all()) await box.click();
}
async function pin(page: Page, code = '246810') {
  for (const digit of code) await press(page, digit);
}

async function driverSignIn(page: Page, driver: string) {
  await page.goto('/app');
  await page.getByLabel('Driver code').fill(driver);
  await page.getByLabel('Password', { exact: true }).fill(process.env.EV360_E2E_DRIVER!);
  await press(page, 'Sign in');
  await at(page, 'home');
}
async function openApp(page: Page, driver: string) {
  await page.setViewportSize(phone);
  await driverSignIn(page, driver);
  await page.getByRole('button', { name: /Start trade-in/ }).click();
  await at(page, 'vehicle');
}

test('the whole flow: trade-in, check, offer, held payment, problem, pickup and loan', async ({ page, context }) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await openApp(page, 'drv_test_3');
  await fitsScreen(page);
  await press(page, 'Yes, find my EV');
  await at(page, 'finding');
  await expect(page.getByText('Your vehicle type first')).toBeVisible();
  await at(page, 'ev');
  // An EV that two dealers sell. The first one on the page is the EV of the demonstration.
  await page.goto('/driver?page=ev&ev=ev_test_3w_c');
  await expect(page.getByRole('heading', { name: 'E-tuk-tuk Mini' })).toBeVisible();
  const promised = await page.getByText(/a month for \d+ months/).first().textContent();
  await press(page, 'See my repayment plan');
  await at(page, 'plan');
  await expect(page.getByText(promised!.split(' ')[0], { exact: true })).toBeVisible();
  await page.getByText('How we chose this plan').click();
  await at(page, 'chosen');
  await page.goBack();
  await at(page, 'plan');
  await press(page, 'Choose this plan');
  await page.getByRole('radio', { name: 'EV Dealer A' }).click();
  await press(page, 'Send my trade-in');
  await fitsScreen(page);
  await press(page, 'Agree and send');
  await at(page, 'sent');
  const number = (await page.getByText(/^Your number: /).textContent())!.replace('Your number: ', '');
  await page.goto('/driver?page=loan');
  await at(page, 'sent'); // an address cannot jump over a step

  const dealer = await context.newPage();
  await signIn(dealer, 'dealer');
  await expect(dealer.getByText('Vuthy')).toHaveCount(0);
  await menu(dealer, 'Trade-in offers');
  await press(dealer, number);
  await expect(dealer.getByText('You see the driver’s name after')).toBeVisible();
  await expect(dealer.getByLabel('Final value ($)')).toBeDisabled();
  await tickAll(dealer);
  await dealer.getByLabel('Final value ($)').fill('950');
  await press(dealer, 'Approve and send offer');
  await press(dealer, 'Approve and send');
  await expect(dealer.getByText('The driver reads your offer now.')).toBeVisible();

  await page.bringToFront();
  await at(page, 'offer');
  await expect(page.getByText('Your plan did not change.')).toBeVisible();
  await press(page, 'Accept offer');
  await at(page, 'agreement');
  await expect(page.getByRole('button', { name: 'Agree and continue' })).toBeDisabled();
  await page.getByRole('checkbox').click();
  await press(page, 'Agree and continue');
  await at(page, 'pay');
  await press(page, 'Continue');
  await pin(page, '111111');
  await page.getByRole('button', { name: /^Pay \$/ }).click();
  await failed(page, 'Wrong PIN');
  await pin(page);
  await page.getByRole('button', { name: /^Pay \$/ }).click();
  await at(page, 'paid');
  await expect(page.getByText('Held', { exact: true })).toBeVisible();
  await press(page, 'Choose when to collect my EV');
  await press(page, 'Book this time');
  await at(page, 'booked');
  await fitsScreen(page);

  await dealer.bringToFront();
  await expect(dealer.getByRole('heading', { name: 'Vuthy' })).toBeVisible();
  await expect(dealer.getByText('Prepare the EV')).toBeVisible();
  await expect(dealer.getByRole('button', { name: 'EV is ready' })).toBeDisabled();
  await tickAll(dealer);
  await press(dealer, 'EV is ready');

  await page.bringToFront();
  await press(page, 'Report a problem');
  await page.getByLabel('What is wrong?').fill('Wrong color');
  await press(page, 'Send');
  await expect(page.getByText('Your money is still held')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Get my money back' })).toHaveCount(0);
  await dealer.bringToFront();
  await expect(dealer.getByText('Wrong color')).toBeVisible();
  await page.bringToFront();
  await press(page, 'The problem is fixed');
  await press(page, 'Yes, I have it');
  await at(page, 'received');
  await press(page, 'See my repayment plan');
  await at(page, 'loan');
  await expect(page.getByText('1 of 36 payments done')).toBeVisible();

  // The next month, then $500 early.
  await page.getByRole('button', { name: /^Pay \$/ }).click();
  await page.getByRole('radio', { name: 'KHQR' }).click();
  await press(page, 'Show my KHQR code');
  await expect(page.getByText('This code cannot be paid yet')).toBeVisible();
  await press(page, 'I paid in my bank app');
  await expect(page.getByText('Payment 2 is paid')).toBeVisible();
  await expect(page.getByText(/^Receipt EV-PAY-/)).toBeVisible();
  await press(page, 'Back to my plan');
  await expect(page.getByText('2 of 36 payments done')).toBeVisible();
  await page.getByRole('button', { name: /^Pay early/ }).click();
  await press(page, 'Pay $500.00');
  await press(page, 'Continue');
  await pin(page);
  await press(page, 'Pay $500.00');
  await expect(page.getByText('You paid $500.00 early')).toBeVisible();
  await press(page, 'Back to my plan');
  await expect(page.getByText(/2 of 3[01] payments done/)).toBeVisible();

  // More time, a little each day, and a repair.
  await press(page, 'I need more time');
  await page.getByRole('button', { name: /^Move to / }).click();
  await expect(page.getByText(/This payment moved to/)).toBeVisible();
  await page.getByRole('button', { name: /^Pay a little each day/ }).click();
  await press(page, 'Turn on with my PIN');
  await pin(page);
  await press(page, 'Turn on');
  await expect(page.getByRole('button', { name: 'Stop daily payment' })).toBeVisible();
  // A working day comes from the driver app. On this computer the team adds one.
  await page.goto('/tools');
  await press(page, 'Add one working day');
  await expect(page.getByText('One working day is added')).toBeVisible();
  await page.goto('/driver?page=daily');
  await expect(page.getByRole('cell', { name: 'Day 1' })).toBeVisible();
  await press(page, 'Stop daily payment');
  await press(page, 'Stop');
  await expect(page.getByText(/You already paid .* of this payment/)).toBeVisible();
  await page.getByRole('button', { name: /^Repair/ }).click();
  await page.getByRole('radio', { name: 'Battery' }).click();
  await press(page, 'Book a time');
  await expect(page.getByText(/^Booked: /)).toBeVisible();

  await dealer.bringToFront();
  await menu(dealer, 'Appointments');
  await press(dealer, 'List');
  await dealer.getByRole('row').filter({ hasText: 'Repair' }).getByRole('button').first().click();
  await expect(dealer.getByRole('dialog')).toContainText('Battery');
  await press(dealer, 'The repair is done');
  await expect(dealer.getByRole('row').filter({ hasText: 'Repair' })).toContainText('Done');
  await menu(dealer, 'Payments');
  await expect(dealer.getByRole('row').filter({ hasText: 'Sent' })).toHaveCount(3);
  await expect(dealer.getByText('Invalid Date')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('Khmer: every page of the driver fits a phone and has no English sentence', async ({ page }) => {
  await page.setViewportSize(phone);
  await page.goto('/driver');
  await expect(page).toHaveURL(/\/app$/);
  await driverSignIn(page, 'drv_test_27');
  await flip(page);
  await page.reload();
  await at(page, 'home');
  await expect(page.locator('html')).toHaveAttribute('lang', 'km');
  for (const name of ['home', 'assistant', 'vehicle', 'details', 'ev', 'types', 'nofit', 'plan', 'table', 'chosen', 'visit', 'trial', 'help', 'map', 'invite', 'me']) {
    await page.goto('/driver?page=' + name);
    await at(page, name);
    await page.waitForLoadState('networkidle');
    await fitsScreen(page);
    const text = (await page.locator('main').evaluate((main) => {
      // A station keeps its own name, and a source its title.
      const copy = main.cloneNode(true) as HTMLElement;
      copy.querySelectorAll('[data-slot=station], a[target=_blank]').forEach((x) => x.remove());
      return copy.textContent ?? '';
    })).replace(/(E-(moto|tuk-tuk|car)|EV Dealer|Test)[\w -]*/g, '');
    expect(text.match(/\b[A-Za-z]+ [a-z]+ [a-z]+/g), name).toBeNull();
  }
  await page.goto('/dealer');
  await expect(page.getByRole('heading', { name: 'ការចូលរបស់អ្នកលក់' })).toBeVisible();
  await page.goto('/staff');
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole('heading', { name: 'ចូលគណនីអ្នកគ្រប់គ្រង' })).toBeVisible();
});

test('loans only the driver knows are checked, saved and lower the plan', async ({ page }) => {
  await openApp(page, 'drv_test_2');
  await page.getByRole('button', { name: /My loans and vehicle/ }).click();
  const yes = page.getByRole('radio', { name: 'Yes', exact: true });
  await yes.nth(1).click();
  await yes.nth(2).click();
  await page.getByLabel('How much is left to pay in total? ($)').fill('-1');
  await page.getByLabel('How much each month? ($)').fill('26');
  await press(page, 'Save');
  await expect(page.getByText('Write the amount, more than $0.')).toBeVisible();
  await page.getByLabel('How much is left to pay in total? ($)').fill('123.45');
  const saved = page.waitForResponse((r) => r.url().endsWith('/v1/driver/details') && r.request().method() === 'POST');
  await press(page, 'Save');
  expect((await saved).request().postDataJSON()).toEqual({ vehicleLoan: 123.45, perDay: 1 });
  await expect(page.getByText('You told us about a loan')).toBeVisible();

  // The whole protected view closes when the session ends, also from a side page.
  await page.route('**/v1/driver/trials', (route) => route.fulfill({ status: 401, json: { message: 'Unauthorized' } }));
  await page.getByRole('button', { name: /Invite a driver/ }).click();
  await expect(page).toHaveURL(/\/app$/);
});

test('the driver menu: home with its services, trade-in, help, and the account page with the way out', async ({ page }) => {
  await openApp(page, 'drv_test_9');
  const tabs = page.getByRole('navigation', { name: 'Menu' });
  await expect(tabs.getByRole('button')).toHaveText(['Home', 'Trade-in', 'Assistant', 'Help', 'Me']);
  for (const [tab, name] of [['Assistant', 'assistant'], ['Help', 'help'], ['Me', 'me'], ['Home', 'home'], ['Trade-in', 'vehicle']]) {
    await tabs.getByRole('button', { name: tab, exact: true }).click();
    await at(page, name!);
    await expect(tabs.getByRole('button', { name: tab, exact: true })).toHaveAttribute('aria-current', 'page');
    await fitsScreen(page);
  }
  // Every service on the home page opens its page.
  await tabs.getByRole('button', { name: 'Home', exact: true }).click();
  for (const [tile, name] of [['Free trial', 'trial'], ['Invite a driver', 'invite'], ['Charging map', 'map'], ['Trade-in', 'vehicle']]) {
    await page.locator('main').getByRole('button', { name: tile, exact: true }).click();
    await at(page, name!);
    if (name !== 'vehicle') await page.goBack();
  }
  // The steps of the trade-in have no menu, so nothing takes the driver away by accident.
  await press(page, 'Yes, find my EV');
  await at(page, 'ev');
  await expect(tabs).toHaveCount(0);
  // The dealers are closed on Sunday, so no trial starts then.
  await page.goto('/driver?page=trial');
  await expect(page.getByRole('radio', { name: /09:00/ })).toHaveCount(4);
  await expect(page.getByRole('radio', { name: /^Sun/ })).toHaveCount(0);

  await page.goto('/driver?page=me');
  await expect(page.getByRole('heading', { name: 'Chenda' })).toBeVisible();
  await flip(page);
  await expect(page.getByRole('heading', { name: 'ខ្ញុំ', exact: true })).toBeVisible();
  await flip(page);
  await press(page, 'Log out');
  await page.getByRole('dialog').getByRole('button', { name: 'Log out' }).click();
  await expect(page).toHaveURL(/\/app$/);
  await page.goto('/driver');
  await expect(page).toHaveURL(/\/app/);
});

test('the EV Assistant answers from the records, keeps the chat, protects a PIN, and uses the AI only when the server has one', async ({ page }) => {
  await page.setViewportSize(phone);
  // No plan fits this driver, and the assistant says so.
  await driverSignIn(page, 'drv_test_11');
  await page.goto('/driver?page=assistant');
  await press(page, 'Can I pay every month?');
  await expect(page.getByText(/^Not now. No electric car plan is under your safe limit/)).toBeVisible();
  await press(page, 'Me');
  await press(page, 'Log out');
  await page.getByRole('dialog').getByRole('button', { name: 'Log out' }).click();

  await driverSignIn(page, 'drv_test_13');
  let asked: { question: string; lang: string }[] = [];
  page.on('request', (r) => { if (r.url().endsWith('/driver/assistant') && r.method() === 'POST') asked.push(r.postDataJSON()); });
  const tabs = page.getByRole('navigation', { name: 'Menu' });
  await tabs.getByRole('button', { name: 'Assistant', exact: true }).click();
  await at(page, 'assistant');
  const chat = page.getByRole('log');
  const ask = async (text: string) => { await page.getByLabel('Your question').fill(text); await press(page, 'Send'); };

  // A tapped question and a typed one, each with the numbers of this driver.
  await page.getByRole('button', { name: 'How much can I save with an EV?' }).click();
  await expect(chat.getByText(/^About \$[\d.,]+ a month, or \$[\d,]+ in a year/)).toBeVisible();
  await expect(chat.locator('[data-slot=savings-chart]')).toBeVisible();
  await ask('can i pay every month?');
  await expect(chat.getByText('You borrow', { exact: true })).toBeVisible();
  await fitsScreen(page);
  await ask('who won the football');
  await expect(chat.getByText(/^I do not have an answer for that yet/)).toBeVisible();
  await ask('my pin is 246810');
  await expect(chat.getByText(/^Do not write your PIN here/)).toBeVisible();
  await expect(chat).not.toContainText('246810');
  expect(asked).toEqual([]); // no AI on this server, so nothing was sent

  // The chat is still there after another page, and the prepared answers change with the language.
  await tabs.getByRole('button', { name: 'Home', exact: true }).click();
  await tabs.getByRole('button', { name: 'Assistant', exact: true }).click();
  await expect(chat.locator('[data-slot=savings-chart]')).toBeVisible();
  await flip(page);
  await expect(page.getByText('បើប្រើ EV ខ្ញុំសន្សំបានប៉ុន្មាន?').first()).toBeVisible();
  await flip(page);
  await press(page, 'New conversation');
  await expect(chat.locator('[data-slot=chat-bubble]')).toHaveCount(0);

  // With an AI on the server: its words, and the prepared answer when it is silent. Danger never waits for it.
  let words: string | null = 'Yes. Charge it at night.';
  await page.route('**/driver/assistant', (route) => route.fulfill({ json: route.request().method() === 'GET' ? { ai: true } : { text: words, guides: words ? ['chargesafe'] : [], wish: null } }));
  await page.reload();
  await expect(page.getByText(/^An AI writes some answers/)).toBeVisible();
  await ask('I work until 9 in the evening, is that ok?');
  await expect(chat.getByText('Yes. Charge it at night.')).toBeVisible();
  await expect(chat.getByText('Where this comes from')).toBeVisible();
  await expect(chat.getByText('AI helped with this answer. It can make mistakes.')).toBeVisible();
  words = null;
  await ask('tell me about charging please');
  await expect(chat.getByText(/a working day\. Petrol costs you/)).toBeVisible();
  expect(asked.map((x) => x.question)).toEqual(['I work until 9 in the evening, is that ok?', 'tell me about charging please']);
  asked = [];
  await ask('there is smoke from the battery');
  await expect(chat.getByText(/call 118/)).toBeVisible();
  expect(asked).toEqual([]);
  await ask('how much does charging cost'); // a clear question: our own text, at once
  await expect(chat.getByText(/a working day\. Petrol costs you/)).toHaveCount(2);
  // A wish finds real plans, and a tap opens the plan page with that plan.
  await ask('which ev is best for me?');
  const plan = chat.locator('[data-slot=found-plan]').first();
  await expect(plan).toBeVisible();
  await fitsScreen(page);
  expect(asked).toEqual([]);
  await plan.getByRole('button', { name: 'See this plan' }).click();
  await at(page, 'plan');
});

test('the charging map lists the nearest stations, and the guides show their sources', async ({ page, context }) => {
  await page.setViewportSize(phone);
  let streets = false;
  await page.route('https://tile.openstreetmap.org/**', (route) => streets ? route.fulfill({ path: 'public/guides/chargeplace.webp' }) : route.abort());
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 13.3618, longitude: 103.8606 }); // Siem Reap
  await openApp(page, 'drv_test_9');
  const sent: string[] = [];
  page.on('request', (r) => sent.push(r.url() + (r.postData() ?? '')));
  await page.goto('/driver?page=map');
  await expect(page.locator('[data-slot=station]')).toHaveCount(8);
  await expect(page.getByText(/^The street map did not load/)).toBeVisible(); // never only a grey map
  streets = true;
  await press(page, 'Use my location');
  await expect(page.getByText('Nearest to you')).toBeVisible();
  await expect(page.getByText(/^The street map did not load/)).toHaveCount(0);
  await expect(page.locator('[data-slot=station]').first()).toContainText(/about \d/);
  await fitsScreen(page);
  // The location never leaves the phone, except to get the map pictures.
  expect(sent.filter((x) => /13\.36|103\.86/.test(x))).toEqual([]);
  await page.goto('/driver?page=help');
  await page.getByRole('button', { name: 'Where can I charge?' }).click();
  await expect(page.getByRole('link', { name: /Khmer Times/ })).toBeVisible();
  await fitsScreen(page);
  await press(page, 'Open the charging map');
  await at(page, 'map');
});

test('a free trial, an invite code, and taking the request back', async ({ page }) => {
  await openApp(page, 'drv_test_6');
  await page.getByRole('button', { name: /Invite a driver/ }).click();
  const own = await page.locator('[data-slot=referral-card] .text-forest').innerText();
  await page.getByLabel('Code from another driver').fill(own);
  await press(page, 'Add this code');
  await failed(page, 'No matching record'); // not your own code
  await page.goBack();
  await press(page, 'Yes, find my EV');
  await page.getByRole('button', { name: /Try it free for 7 days/ }).click();
  await press(page, 'Book my free trial');
  await expect(page.getByText('Your free trial is booked.')).toBeVisible();
  await fitsScreen(page);
  await page.goBack();
  await press(page, 'See my repayment plan');
  await press(page, 'Choose this plan');
  await press(page, 'Send my trade-in');
  await press(page, 'Agree and send');
  await at(page, 'sent');
  await press(page, 'Change my EV or plan');
  await press(page, 'Take back my request');
  await at(page, 'vehicle');
});

test('a dealer opens times, adds an EV and a plan, and staff approve the plan', async ({ page, context }) => {
  await signIn(page, 'dealer');
  await menu(page, 'Appointments');
  await press(page, 'Open times');
  await press(page, 'The next week');
  const slot = page.getByRole('button', { name: '16:00 Open' }).first();
  const day = slot.locator('xpath=ancestor::*[@role="group"][1]');
  const name = await day.getAttribute('aria-label');
  await slot.click();
  await expect(page.getByRole('group', { name: name! }).getByRole('button', { name: '16:00 Closed' })).toBeVisible();
  await page.getByRole('group', { name: name! }).getByRole('button', { name: '16:00 Closed' }).click();
  await expect(page.getByRole('group', { name: name! }).getByRole('button', { name: '16:00 Open' })).toBeVisible();

  await menu(page, 'EV inventory');
  await press(page, 'Add an EV');
  await page.getByRole('radio', { name: 'Tuk-tuk' }).click();
  await press(page, 'Save');
  await expect(page.getByText('Write the name.')).toBeVisible();
  for (const [label, value] of [['Name', 'E2E Tuk'], ['Price ($)', '4100'], ['Range on one battery (km)', '150'], ['Energy for 100 km (kWh)', '8'], ['In stock', '2']]) await page.getByLabel(label, { exact: true }).fill(value);
  await press(page, 'Save');
  await expect(page.getByRole('row').filter({ hasText: 'E2E Tuk' })).toContainText('$4,100');

  await menu(page, 'Repayment plans');
  await press(page, 'Make a new plan');
  await page.getByLabel('Name', { exact: true }).fill('E2E plan');
  await press(page, 'Tuk-tuk');
  await press(page, '24');
  await press(page, '36');
  for (const [label, value] of [['Interest a month (%)', '1'], ['Money at the start (%)', '15'], ['Lowest earnings a month ($)', '300'], ['Months of driving', '4'], ['Most the driver pays, from earnings (%)', '30'], ['Smallest payment a day ($)', '3'], ['Take nothing under ($)', '10']]) await page.getByLabel(label, { exact: true }).fill(value);
  await press(page, 'Send to staff');
  const row = page.getByRole('row').filter({ hasText: 'E2E plan' });
  await expect(row).toContainText('Waiting for staff');

  const admin = await context.newPage();
  await signIn(admin, 'admin');
  await menu(admin, 'Approvals');
  await press(admin, 'E2E plan');
  await press(admin, 'Send back');
  await admin.getByLabel('What should the dealer change?').fill('Please use 10% at the start.');
  await admin.getByRole('dialog').getByRole('button', { name: 'Send back' }).click();
  await expect(admin.getByRole('row').filter({ hasText: 'E2E plan' })).toContainText('Sent back');

  await page.bringToFront();
  await expect(row).toContainText('Change needed');
  await press(page, 'E2E plan');
  await expect(page.getByText('Please use 10% at the start.')).toBeVisible();
  await page.getByLabel('Money at the start (%)').fill('10');
  await press(page, 'Send to staff');
  await admin.bringToFront();
  await admin.reload();
  await press(admin, 'E2E plan');
  await press(admin, 'Approve');
  await admin.getByRole('dialog').getByRole('button', { name: 'Approve' }).click();
  await expect(admin.getByRole('row').filter({ hasText: 'E2E plan' })).toContainText('Approved');

  const driver = await context.newPage();
  await openApp(driver, 'drv_test_9');
  await press(driver, 'Yes, find my EV');
  await driver.getByText('E2E Tuk').first().click();
  await press(driver, 'See my repayment plan');
  await expect(driver.getByText(/Interest is 1% a month/)).toBeVisible();
  await press(driver, 'Choose this plan');
  await expect(driver.getByText('EV Dealer A')).toBeVisible();
  await expect(driver.getByText('EV Dealer B')).toHaveCount(0);
});

test('the dealer dashboard: moves a visit, cancels a trial, hides an EV and changes the contact details, and the driver sees it', async ({ page, context }) => {
  const driver = await context.newPage();
  await openApp(driver, 'drv_test_12');
  await press(driver, 'Yes, find my EV');
  await press(driver, 'See my repayment plan');
  await press(driver, 'Choose this plan');
  await press(driver, 'Send my trade-in');
  await press(driver, 'Agree and send');
  await at(driver, 'sent');
  const number = (await driver.getByText(/^Your number: /).textContent())!.replace('Your number: ', '');
  await expect(driver.getByText('The dealer changed the time of your visit.')).toHaveCount(0);

  // Another driver books a free trial.
  const other = await (await context.browser()!.newContext()).newPage();
  await openApp(other, 'drv_test_10');
  await press(other, 'Yes, find my EV');
  await other.getByRole('button', { name: /Try it free for 7 days/ }).click();
  await press(other, 'Book my free trial');
  await expect(other.getByText('Your free trial is booked.')).toBeVisible();

  await signIn(page, 'dealer');
  await expect(page.getByRole('row').filter({ hasText: number })).toContainText('Hidden until accepted');
  await page.getByRole('button', { name: /^Waiting for you: \d/ }).click();
  await expect(page.getByRole('menuitem').filter({ hasText: 'Check the vehicle' }).first()).toBeVisible();
  await page.keyboard.press('Escape');

  // The calendar opens on a day with a visit, and the day shows who comes.
  await menu(page, 'Appointments');
  await expect(page.getByRole('region', { name: 'Calendar' }).getByRole('button', { name: /appointments$/ }).first()).toBeVisible();
  await press(page, 'List');
  const row = page.getByRole('row').filter({ hasText: number });
  const before = await row.innerText();
  await row.getByRole('button', { name: 'Change the time' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('New date').click();
  await page.getByRole('option').nth(4).click();
  await dialog.getByRole('button', { name: 'Save the new time' }).click();
  await expect(page.getByText('The new time is saved.')).toBeVisible();
  expect(await row.innerText()).not.toBe(before);
  await driver.bringToFront();
  await driver.reload();
  await expect(driver.getByText('The dealer changed the time of your visit.')).toBeVisible();

  await page.bringToFront();
  await menu(page, 'Free trials');
  await page.getByRole('row').filter({ hasText: 'EV-001' }).first().click();
  await press(page, 'Cancel this trial');
  for (const name of ['Keep the booking', 'Cancel this trial']) await expect(page.getByRole('dialog').getByRole('button', { name })).toBeInViewport({ ratio: 1 });
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel this trial' }).click();
  await expect(page.getByText('The trial is cancelled.')).toBeVisible();
  await other.reload();
  await expect(other.getByText(/^The dealer cancelled your trial on/)).toBeVisible();
  await other.context().close();

  await menu(page, 'EV inventory');
  await press(page, 'Add an EV');
  for (const [label, value] of [['Name', 'Dash Moto'], ['Price ($)', '1900'], ['Range on one battery (km)', '90'], ['Energy for 100 km (kWh)', '3'], ['In stock', '1']]) await page.getByLabel(label, { exact: true }).fill(value);
  await press(page, 'Save');
  const ev = page.getByRole('row').filter({ hasText: 'Dash Moto' });
  await expect(ev).toContainText('For sale');
  await press(page, 'Hide Dash Moto');
  await press(page, 'Hide it');
  await expect(ev).toContainText('Hidden');

  await menu(page, 'Settings');
  await page.getByLabel('Phone', { exact: true }).fill('12');
  await press(page, 'Save the changes');
  await expect(page.getByText('Write a phone number.')).toBeVisible();
  await page.getByLabel('Phone', { exact: true }).fill('012 555 666');
  await press(page, 'Save the changes');
  await expect(page.getByText('Your changes are saved.')).toBeVisible();
  await expect(page.getByLabel('Business name')).toBeDisabled();

  const admin = await context.newPage();
  await signIn(admin, 'admin');
  await expect(admin.getByText('Dealer details changed')).toBeVisible();
  await menu(admin, 'EV dealers');
  await expect(admin.getByRole('row').filter({ hasText: 'EV Dealer A' })).toContainText('012 555 666');
});

test('staff add a dealer after checking the papers, and can close the account', async ({ page, context }) => {
  await signIn(page, 'admin');
  await menu(page, 'EV dealers');
  await press(page, 'Add a dealer');
  const company = 'E2E vehicle showroom';
  await page.getByLabel('Business name', { exact: true }).fill(company);
  await page.getByLabel('Phone', { exact: true }).fill('012 000 902');
  await page.getByLabel('Address', { exact: true }).fill('Test street');
  await press(page, 'Tuk-tuk');
  await press(page, 'Add this dealer');
  await expect(page.getByText('Check all three papers first.')).toBeVisible();
  await tickAll(page);
  await press(page, 'Add this dealer');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Shown only now.');
  const [code, password] = await dialog.locator('dd').allTextContents();
  await press(page, 'Close');
  await expect(page.getByText(password, { exact: true })).toHaveCount(0);

  const dealer = await context.newPage();
  async function enter() {
    await dealer.goto('/dealer');
    await dealer.getByLabel('Dealer code').fill(code);
    await dealer.getByLabel('Password', { exact: true }).fill(password);
    await press(dealer, 'Sign in');
  }
  await enter();
  await expect(dealer.getByText('Dealer manager')).toBeVisible();
  await menu(dealer, 'EV inventory');
  await expect(dealer.getByRole('button', { name: 'Add an EV' })).toBeVisible();

  // A viewer can look, and nothing more.
  await menu(page, 'Accounts');
  await page.getByRole('searchbox').fill(code);
  await press(page, 'Change role');
  await dialog.getByRole('combobox').click();
  await page.getByRole('option', { name: 'Viewer' }).click();
  await press(page, 'Confirm');
  await expect(page.getByText(`Access updated for ${company}.`)).toBeVisible();
  await enter();
  await expect(dealer.getByText('Viewer', { exact: true })).toBeVisible();
  for (const [name, action] of [['EV inventory', 'Add an EV'], ['Repayment plans', 'Make a new plan']]) {
    await menu(dealer, name);
    await expect(dealer.getByRole('heading', { name, level: 1 })).toBeVisible();
    await expect(dealer.getByRole('button', { name: action })).toHaveCount(0);
  }

  await menu(page, 'EV dealers');
  await press(page, company);
  await press(page, 'Block sign-in');
  await expect(dialog).toContainText('You can undo this.');
  await press(page, 'Block sign-in');
  await expect(dialog.getByText('Blocked')).toBeVisible();
  await enter();
  await failed(dealer, 'Wrong code or password');
  await press(page, 'Enable sign-in');
  await expect(dialog.getByText('Active')).toBeVisible();
  await page.keyboard.press('Escape');
  await menu(page, 'Activity');
  await page.getByRole('searchbox').fill(code);
  await press(page, 'Dealer account added');
  await expect(dialog).toContainText(code);
  await page.keyboard.press('Escape');
  await menu(page, 'EV dealers');
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page.getByRole('heading', { name: 'Admin sign-in' })).toBeVisible();
});

test('the portals fit a phone in Khmer and close when access ends', async ({ page }) => {
  await page.setViewportSize(phone);
  await signIn(page, 'dealer');
  await pick(page, 'ខ្មែរ');
  for (const name of ['overview', 'inventory', 'inventory/new', 'offers', 'trials', 'appointments', 'appointments/list', 'appointments/times', 'plans', 'plans/new', 'payments', 'settings']) {
    await page.goto('/dealer/' + name);
    await expect(page).toHaveURL(new RegExp('/dealer/' + name));
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await fitsScreen(page);
  }
  await page.route('**/v1/dealer', (route) => route.fulfill({ status: 403, json: { message: 'Forbidden resource' } }));
  await page.reload();
  await expect(page.getByRole('heading', { name: 'ការចូលរបស់អ្នកលក់' })).toBeVisible();
  await page.goto('/admin');
  await page.locator('input[type=password]').fill(process.env.EV360_E2E_ADMIN!);
  await page.locator('form button').click();
  for (const name of ['overview', 'approvals', 'dealers', 'dealers/new', 'accounts', 'activity', 'settings']) {
    await page.goto('/admin/' + name);
    await expect(page).toHaveURL(new RegExp('/admin/' + name));
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await fitsScreen(page);
  }
});

test('hosted inspection photos and revoked dealer access with mocked endpoints', async ({ page }) => {
  await page.setViewportSize(phone);
  const file = fileURLToPath(new URL('../../../packages/design-tokens/assets/ev-3w.jpg', import.meta.url));
  const photo = 'https://storage.example.test/inspection.jpg';
  await page.route(photo, route => route.fulfill({ path: file }));
  await page.route('**/v1/health', route => route.fulfill({ json: { ok: true, demo: false } }));
  await page.route('**/v1/session/sign-in', route => route.fulfill({ json: { token: 'test-dealer-session' } }));
  await page.route('**/v1/dealer', route => route.fulfill({ json: {
    dealerRole: 'inspector',
    dealer: { name: 'Test dealer', area: 'Test area', types: ['3W'] },
    requests: [{
      id: 'test', status: 'open', type: '3W', trade_in: true, vehicle: 'Test vehicle', year: 2019,
      min_down_pct: 20, cap: 5, vehicle_loan: 0, created_at: new Date().toISOString(), number: 'TEST01', months: 24, terms: [24],
      ev: { model: 'Test EV', price: 5000, stock: 1 }, my_offer: null, declined: null, visit: null, pickup: null, hold: null, repayments: null,
    }],
  } }));
  await page.route('**/v1/dealer/inventory', route => route.fulfill({ json: {
    models: [], units: [], bookings: [], valuations: [{ requestId: 'test', value: 500, notes: 'Inspected' }],
  } }));
  await page.route('**/v1/dealer/desk', route => route.fulfill({ json: { place: { id: 'd', name: 'Test dealer', address: '', phone: null, kind: 'both' }, times: [], visits: [], evs: [], plans: [], payments: [] } }));
  const endpoint = '**/v1/dealer/requests/test/inspection/evidence';
  let reads = 0;
  await page.route(endpoint, route => {
    const request = route.request();
    expect(request.headers().authorization).toBe('Bearer test-dealer-session');
    if (request.method() === 'POST') {
      expect(request.headers()['content-type']).toContain('multipart/form-data; boundary=');
      expect(request.postDataBuffer()?.toString('latin1')).toContain('name="photo"; filename="inspection.jpg"');
      return route.fulfill({ status: 201, json: { stored: true } });
    }
    reads++;
    return route.fulfill({ json: { url: photo, expiresIn: 2 } });
  });
  await page.goto('/dealer');
  await page.getByLabel('Email address').fill('dealer@example.test');
  await page.getByLabel('Password', { exact: true }).fill('test-only');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Overview');
  await menu(page, 'Trade-in offers');
  await press(page, 'TEST01');
  await page.locator('summary', { hasText: 'Inspection photo' }).click();
  await expect(page.getByRole('button', { name: 'Approve and send offer' })).toHaveCount(0);
  const input = page.locator('input[type=file]');
  const upload = page.getByRole('button', { name: 'Upload photo' });
  await input.setInputFiles({ name: 'test.txt', mimeType: 'text/plain', buffer: Buffer.from('test') });
  await expect(upload).toBeDisabled();
  await input.setInputFiles({ name: 'large.png', mimeType: 'image/png', buffer: Buffer.alloc(2 * 1024 * 1024 + 1) });
  await expect(upload).toBeDisabled();
  await input.setInputFiles(file);
  await upload.click();
  await expect(page.getByText('Photo attached')).toBeVisible();
  await expect(input).toHaveCount(0);
  expect(reads).toEqual(0);
  await pick(page, 'ខ្មែរ');
  const view = page.getByRole('button', { name: 'មើលរូបថត' });
  await view.click();
  const preview = page.getByRole('img', { name: 'រូបថតត្រួតពិនិត្យ' });
  await expect(preview).toBeVisible();
  await fitsScreen(page);
  await expect(preview).toHaveCount(0);
  await page.route(endpoint, route => route.fulfill({ status: 403, json: { message: 'Forbidden resource' } }));
  await view.click();
  await page.getByRole('alertdialog').getByRole('button').click(); // It says why, in Khmer.
  await expect(page.getByRole('heading', { name: 'ការចូលរបស់អ្នកលក់' })).toBeVisible();
  await expect(page.getByText('Test dealer')).toHaveCount(0);
});

test('the production admin: email sign-in, the real account in the header, and no demo words', async ({ page }) => {
  // The built web app against the real API. Only Supabase Auth is replaced.
  const linked: unknown[] = [];
  await page.route('**/v1/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^.*\/v1/, '/v1');
    if (path === '/v1/health') return route.fulfill({ json: { ok: true, demo: false } });
    if (path === '/v1/admin/me') return route.fulfill({ json: { name: 'Sok Dara', email: 'dara@ev360.test' } });
    let data = request.postDataJSON();
    if (path === '/v1/session/sign-in') {
      expect(data).toEqual({ role: 'admin', code: 'dara@ev360.test', password: 'my-password' });
      data = { role: 'admin', password: process.env.EV360_E2E_ADMIN };
    }
    if (path === '/v1/admin/dealers') {
      linked.push(data);
      return route.fulfill({ status: 409, json: { message: 'Choose an available confirmed account' } });
    }
    const reply = await page.request.fetch('http://127.0.0.1:3033' + path, { method: request.method(), headers: { authorization: request.headers().authorization ?? '' }, ...(data && { data }) });
    return route.fulfill({ status: reply.status(), json: await reply.json() });
  });
  await page.goto('http://127.0.0.1:5175/admin');
  await page.getByLabel('Email address').fill('dara@ev360.test');
  await page.getByLabel('Password', { exact: true }).fill('my-password');
  await press(page, 'Sign in');
  await expect(page).toHaveURL(/\/admin\/overview$/);
  await expect(page).toHaveTitle('Overview | Grab EV360');
  await expect(page.locator('[data-slot=top-bar]')).toContainText('Sok Daradara@ev360.test');

  for (const name of ['overview', 'approvals', 'dealers', 'dealers/new', 'accounts', 'activity', 'settings']) {
    await page.goto('http://127.0.0.1:5175/admin/' + name);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await page.locator('body').innerText(), name).not.toMatch(/\bdemo\b|prototype|techpreneur|supabase|uuid/i);
  }

  await page.goto('http://127.0.0.1:5175/admin/dealers/new');
  await page.getByLabel('Business name', { exact: true }).fill('Hosted shop');
  await page.getByLabel('Phone', { exact: true }).fill('012 000 903');
  await page.getByLabel('Address', { exact: true }).fill('Test street');
  await press(page, 'Tuk-tuk');
  await tickAll(page);
  await page.getByLabel('Email address of the manager').fill('manager');
  await press(page, 'Add this dealer');
  await expect(page.getByText('Write an email address.')).toBeVisible();
  await page.getByLabel('Email address of the manager').fill('manager@shop.test');
  await press(page, 'Add this dealer');
  await failed(page, 'Choose an available confirmed account');
  expect(linked).toEqual([expect.objectContaining({ name: 'Hosted shop', email: 'manager@shop.test', dealerRole: 'manager', papersChecked: true })]);

  // The bell opens what waits, and the account menu signs out.
  await page.getByRole('button', { name: /^Waiting for you: \d/ }).click();
  await page.getByRole('menuitem').first().click();
  await expect(page).toHaveURL(/\/admin\/approvals\/.+/);
  await press(page, 'Back to the list');
  await press(page, 'Your account: Sok Dara');
  await page.getByRole('menuitem', { name: 'Log out' }).click();
  await expect(page.getByRole('heading', { name: 'Admin sign-in' })).toBeVisible();
});

test('every address opens a page, signed out and signed in', async ({ page, context }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const lands = async (path: string, expected: RegExp, heading: string) => {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: heading }).first()).toBeVisible();
    await expect(page).toHaveURL(expected);
  };
  for (const path of ['/', '/app', '/driver', '/driver?page=loan', '/no-such-page']) await lands(path, /\/app$/, 'Driver sign-in');
  for (const path of ['/dealer', '/dealer/', '/dealer?page=plans']) await lands(path, /\/dealer/, 'Dealer sign-in');
  for (const path of ['/admin', '/admin/activity', '/admin?page=activity', '/staff']) await lands(path, /\/admin/, 'Admin sign-in');

  // The driver sign-in has no test tools. The team page has them, with the way to the two portals.
  await page.goto('/app');
  await expect(page.getByText(/demo|sample|test/i)).toHaveCount(0);
  await page.goto('/tools');
  for (const [name, heading] of [['EV dealer', 'Dealer sign-in'], ['Admin', 'Admin sign-in']]) {
    const [opened] = await Promise.all([context.waitForEvent('page'), page.getByRole('link', { name }).click()]);
    await expect(opened.getByRole('heading', { name: heading })).toBeVisible();
    await opened.close();
  }

  await signIn(page, 'dealer');
  for (const [key, heading] of [['trade', 'Trade-in offers'], ['visits', 'Appointments'], ['times', 'Appointments'], ['evs', 'EV inventory'], ['plans', 'Repayment plans'], ['money', 'Payments'], ['trials', 'Free trials'], ['settings', 'Settings'], ['nothing', 'Overview']]) {
    await lands(`/dealer?page=${key}`, /\/dealer/, heading!);
  }
  await signIn(page, 'admin');
  for (const [key, heading] of [['approvals', 'Approvals'], ['dealers', 'EV dealers'], ['accounts', 'Accounts'], ['activity', 'Activity'], ['settings', 'Settings'], ['nothing', 'Overview']]) {
    await lands(`/admin?page=${key}`, /\/admin/, heading!);
    await lands(`/admin/${key}`, /\/admin/, heading!);
  }

  // The tab and phone icons are the logo and really load.
  for (const href of ['/favicon.ico', '/favicon.png', '/logo.png', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/apple-touch-icon.png']) {
    const reply = await page.request.get(href);
    expect(reply.headers()['content-type'], href).toContain('image/');
  }
  expect(errors).toEqual([]);
});

test('one alert for everyone: success leaves by itself, the rest waits, and a broken page or an old server says what to do', async ({ page }) => {
  await page.setViewportSize(phone);
  await page.goto('/components');
  const box = page.getByRole('alertdialog');
  await press(page, 'Success');
  await expect(box).toContainText('Offer sent');
  await expect(box).toHaveCount(0, { timeout: 6000 });
  for (const [name, text] of [['Error', 'That did not work'], ['Warning', 'Check the vehicle first'], ['Info', 'Waiting for the dealer']]) {
    await press(page, name);
    await page.waitForTimeout(3500);
    await fitsScreen(page);
    await failed(page, text);
  }
  await press(page, 'Question');
  await page.getByRole('dialog').getByRole('button', { name: 'Send', exact: true }).click();
  await expect(box).toContainText('Offer sent');

  // A page that breaks shows the same look and a way out.
  const home = /\/v1\/host\/drivers\/[^/]+$/;
  await page.route(home, (route) => route.fulfill({ json: {} }));
  await page.goto('/tools');
  await expect(page.getByRole('alert')).toContainText('What you already sent is safe.');
  await expect(page.getByRole('button', { name: 'Reload' })).toBeVisible();
  await page.unroute(home);
  await press(page, 'Go to the start');
  await expect(page.getByRole('button', { name: 'Open the driver app' })).toBeVisible();

  await page.route('**/v1/health', (route) => route.fulfill({ json: { ok: true, demo: true } }));
  await page.goto('/tools');
  await expect(page.getByText('The server is still the old version. Run start-ev360.cmd again, then try again.')).toBeVisible();
  await page.unroute('**/v1/health');
  await press(page, 'Try again');
  await expect(page.getByRole('button', { name: 'Open the driver app' })).toBeVisible();
});

test('the components page shows every Figma component, in English and in Khmer', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/components');
  await expect(page.getByRole('heading', { level: 1, name: 'Components' })).toBeVisible();
  const names = [
    'Button', 'Field', 'Search field', 'Checkbox', 'Toggle', 'Chip', 'Filter chip', 'Language switch',
    'EV product card', 'Service tile', 'Info tile', 'GrabCoins card', 'KHQR card', 'Referral card', 'Coin entry', 'Category card', 'Option card', 'Payment preference', 'Photo slot', 'Calendar day', 'Skeleton',
    'Savings chart', 'Chat bubble', 'Suggestion', 'Section header', 'Summary row',
    'Status bar', 'Mobile header', 'Bottom navigation', 'Sidebar', 'Top bar', 'Pagination',
    'Status badge', 'Step indicator', 'Timeline item', 'Alert', 'Toast', 'Notice', 'Empty state', 'KPI card',
  ];
  for (const name of names) await expect(page.locator('#' + name.toLowerCase().replaceAll(' ', '-')), name).toBeVisible();
  // Sizes measured in the Figma file.
  const size = (selector: string) => page.locator(selector).first().evaluate((el) => { const box = el.getBoundingClientRect(); return [Math.round(box.width), Math.round(box.height)]; });
  expect(await size('[data-figma="Field"] input')).toEqual([342, 48]);
  expect(await size('[data-figma="Option card"] [role=radio]')).toEqual([342, 82]);
  expect(await size('[data-figma="Checkbox"] button')).toEqual([24, 24]);
  expect(await size('[data-figma="Toggle"] button')).toEqual([48, 28]);
  expect(await size('[data-figma="Pagination"] nav')).toEqual([600, 56]);
  expect(await size('[data-figma="KPI card"] div')).toEqual([216, 118]);
  await pick(page, 'ខ្មែរ');
  await page.setViewportSize(phone);
  await fitsScreen(page);
  expect(errors).toEqual([]);
});

test('the demonstration: Sok Dara trades in, borrows $1,000, pays, and every portal shows the same numbers', async ({ page, context }) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize(phone);
  await page.goto('/demo');
  await at(page, 'home');
  await expect(page.getByText('TVS King').first()).toBeVisible();
  await page.getByRole('button', { name: /Start trade-in/ }).click();
  await at(page, 'vehicle');
  await press(page, 'Yes, find my EV');
  await expect(page.getByRole('heading', { name: 'Best for you: E-tuk-tuk Go' })).toBeVisible();
  await expect(page.getByText('You save about $96.20 a month on energy. That is $1,154 a year.')).toBeVisible();
  await fitsScreen(page);
  await press(page, 'See my repayment plan');
  await expect(page.getByRole('radio', { name: /^9 months/ })).toBeVisible();
  await expect(page.getByRole('radio', { name: /^12 months/ })).toBeVisible();
  await expect(page.getByRole('radio', { name: /^6 months/ })).toHaveCount(0);
  await expect(page.getByText('6 months costs $172.55 a month. Your safe limit is $171.60.')).toBeVisible();
  await expect(page.getByText('$1,000', { exact: true })).toBeVisible();
  await fitsScreen(page);

  // The same facts as an answer in the help, from his own records.
  await page.goto('/driver?page=help');
  await page.getByRole('button', { name: 'Why can I not choose some months?' }).click();
  await expect(page.getByText('6 months costs $172.55 a month.')).toBeVisible();
  await page.goto('/driver?page=plan');
  await press(page, 'Choose this plan');
  await press(page, 'Send my trade-in');
  await press(page, 'Agree and send');
  await at(page, 'sent');
  const number = (await page.getByText(/^Your number: /).textContent())!.replace('Your number: ', '');

  const dealer = await context.newPage();
  await signIn(dealer, 'dealer');
  await menu(dealer, 'Trade-in offers');
  await press(dealer, number);
  await expect(dealer.getByLabel('Final value ($)')).toBeDisabled();
  await expect(dealer.getByText('Sok Dara')).toHaveCount(0);
  await tickAll(dealer);
  await dealer.getByLabel('Final value ($)').fill('600');
  await press(dealer, 'Approve and send offer');
  await press(dealer, 'Approve and send');
  await failed(dealer, 'With this value the driver borrows more than this plan allows');
  await dealer.getByLabel('Final value ($)').fill('1200');
  await press(dealer, 'Approve and send offer');
  await press(dealer, 'Approve and send');
  await expect(dealer.getByText('The driver reads your offer now.')).toBeVisible();

  // Decline opens its question on the same page, inside the screen. Keeping the offer changes nothing.
  await page.bringToFront();
  await at(page, 'offer');
  await press(page, 'Decline');
  await expect(page.getByRole('dialog')).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await at(page, 'offer');
  await press(page, 'Accept offer');
  await page.getByRole('checkbox').click();
  await press(page, 'Agree and continue');
  await press(page, 'Continue');
  await pin(page);
  await press(page, 'Pay $116.74');
  await press(page, 'Choose when to collect my EV');
  await press(page, 'Book this time');
  await at(page, 'booked');
  await dealer.bringToFront();
  await expect(dealer.getByRole('heading', { name: 'Sok Dara' })).toBeVisible();
  await tickAll(dealer);
  await press(dealer, 'EV is ready');
  await page.bringToFront();
  await press(page, 'I am at the dealer to get my EV');
  await press(page, 'Yes, I have it');
  await press(page, 'See my repayment plan');
  await expect(page.getByText('$893.26')).toBeVisible();
  await expect(page.getByText('1 of 9 payments done')).toBeVisible();

  await page.getByRole('button', { name: /^Loan schedule/ }).click();
  await expect(page.locator('details')).toHaveCount(9);
  await page.locator('details').nth(1).locator('summary').click();
  await expect(page.locator('details').nth(1)).toContainText('Owed before$893.26');
  await fitsScreen(page);
  await page.goBack();
  await page.getByRole('button', { name: /^Loan details/ }).click();
  await expect(page.getByText('Tuk-tuk 12% (TUKTUK-12), version 1')).toBeVisible();
  await expect(page.locator('main')).not.toContainText('Invalid');
  await otherLanguage(page);
  await expect(page.getByText('Tuk-tuk 12% (TUKTUK-12)')).toBeVisible();
  await otherLanguage(page);
  await page.goBack();
  await press(page, 'Pay $116.74');
  await press(page, 'Continue');
  await pin(page);
  await press(page, 'Pay $116.74');
  await expect(page.getByText('Payment 2 is paid')).toBeVisible();
  await expect(page.getByText('$785.45')).toBeVisible();
  await press(page, 'Back to my plan');

  const admin = await context.newPage();
  await signIn(admin, 'admin');
  await menu(admin, 'Loans');
  await expect(admin.getByRole('row').filter({ hasText: 'Sok Dara' })).toContainText('$785.45');

  // Everything early, and the receipt.
  await page.bringToFront();
  await page.getByRole('button', { name: /^Pay early/ }).click();
  await page.getByRole('radio', { name: 'Pay everything' }).click();
  await press(page, 'See today’s price');
  await expect(page.getByText('No fee')).toBeVisible();
  await page.getByRole('button', { name: /^Pay \$/ }).click();
  await press(page, 'Continue');
  await pin(page);
  await page.getByRole('button', { name: /^Pay \$/ }).click();
  await expect(page.getByText('Your loan is finished')).toBeVisible();
  await press(page, 'See my receipt');
  await page.getByRole('button', { name: /^Paid everything/ }).click();
  const saved = page.waitForEvent('download');
  await press(page, 'Save as a picture');
  expect((await saved).suggestedFilename()).toMatch(/^EV-PAY-\w{6}\.png$/);
  await admin.bringToFront();
  await admin.reload();
  await expect(admin.getByRole('row').filter({ hasText: 'Sok Dara' })).toContainText('Finished');

  // And again from the beginning.
  await page.goto('/tools');
  await press(page, 'Start again');
  await page.getByRole('dialog').getByRole('button', { name: 'Start again' }).click();
  await expect(page.getByText('The driver starts from the beginning')).toBeVisible();
  await page.goto('/demo');
  await at(page, 'home');
  expect(errors).toEqual([]);
});

test('staff make a repayment product, try it, switch it on, change it and archive it', async ({ page }) => {
  await signIn(page, 'admin');
  await expect(page.getByRole('figure').filter({ hasText: 'Trade-ins each month' })).toBeVisible();
  await menu(page, 'Repayment products');
  await press(page, 'New product');
  await press(page, 'Save the product');
  await expect(page.getByText('Write the name.')).toBeVisible();
  await page.getByLabel('Name', { exact: true }).fill('E2E product');
  await page.getByLabel('Code', { exact: true }).fill('tuktuk-12');
  const form = page.locator('form').first();
  await form.getByRole('button', { name: 'Tuk-tuk' }).click();
  for (const n of ['6', '9', '12']) await form.getByRole('button', { name: n, exact: true }).click();
  await press(page, 'Try it');
  const result = page.locator('[data-slot=test-result]');
  await expect(result).toContainText('$1,000.00');
  await expect(result.getByRole('row').filter({ hasText: '$172.55' })).toContainText('No');
  await expect(result.getByRole('row').filter({ hasText: '$116.74' })).toContainText('Yes');
  await press(page, 'Save the product');
  await failed(page, 'Another product has this code');
  await page.getByLabel('Code', { exact: true }).fill('e2e-1');
  await press(page, 'Save the product');
  await expect(page.getByText('E2E product is saved. It is still off.')).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'E2E product' })).toContainText('Off');
  await page.getByRole('row').filter({ hasText: 'E2E product' }).getByRole('button').click();
  await press(page, 'Switch on');
  await page.getByRole('dialog').getByRole('button', { name: 'Switch on' }).click();
  await expect(page.getByText('E2E product is on')).toBeVisible();
  await expect(page.getByRole('alertdialog')).toHaveCount(0); // it closes by itself
  await page.getByLabel('Interest a year (%)').fill('10');
  await press(page, 'Save the changes');
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'version 2' })).toContainText('10% a year');
  await expect(page.getByRole('listitem').filter({ hasText: 'version 1' })).toContainText('12% a year');
  await page.getByRole('button', { name: 'Archive', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Archive' }).click();
  await expect(page.getByRole('row').filter({ hasText: 'E2E product' })).toHaveCount(0);
  await press(page, 'Archived');
  await expect(page.getByRole('row').filter({ hasText: 'E2E product' })).toBeVisible();

  await menu(page, 'Settings');
  await page.getByLabel('Where the prices come from').fill('E2E source, 2 January 2027');
  await press(page, 'Save the changes');
  await expect(page.getByText('Your changes are saved.')).toBeVisible();
});

test('every main page fits nine screen widths, in both languages', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/demo');
  await at(page, 'home');
  await signIn(page, 'dealer');
  await signIn(page, 'admin');
  const driver = ['home', 'assistant', 'vehicle', 'ev', 'types', 'nofit', 'plan', 'table', 'chosen', 'visit', 'trial', 'help', 'me'].map((x) => '/driver?page=' + x);
  const dealer = ['overview', 'inventory', 'offers', 'trials', 'appointments', 'plans', 'payments', 'settings'].map((x) => '/dealer/' + x);
  const admin = ['overview', 'products', 'products/new', 'products/prd_test_demo12', 'approvals', 'loans', 'dealers', 'accounts', 'activity', 'settings'].map((x) => '/admin/' + x);
  const wide: string[] = [];
  for (const lang of ['en', 'km']) {
    await page.evaluate((l) => localStorage.setItem('ev360-lang', l), lang);
    for (const path of ['/app', '/tools', ...driver, ...dealer, ...admin]) {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      for (const width of [320, 360, 390, 430, 768, 1024, 1280, 1440, 1920]) {
        await page.setViewportSize({ width, height: 900 });
        const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        if (over > 0) wide.push(`${lang} ${path} at ${width}: ${over} px too wide`);
      }
    }
  }
  expect(wide).toEqual([]);
});

test('dark mode, the dashboard settings, and the log out after ten minutes without use', async ({ page, context }) => {
  await page.clock.install({ time: new Date() });
  await page.goto('/admin');
  const root = page.locator('html');
  await expect(root).toHaveAttribute('data-theme', 'light');
  await page.getByRole('switch', { name: 'Dark mode' }).click();
  await expect(root).toHaveAttribute('data-theme', 'dark');
  await signIn(page, 'admin');
  await expect(root).toHaveAttribute('data-theme', 'dark');

  // The overview shows only what this person wants, also after a reload.
  await menu(page, 'Settings');
  await page.getByRole('switch', { name: 'Reports' }).click();
  await menu(page, 'Overview');
  await expect(page.getByText('New data every 5 seconds.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Reports' })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Latest trade-ins' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Reports' })).toHaveCount(0);
  await menu(page, 'Settings');
  await press(page, 'Back to standard');
  await menu(page, 'Overview');
  await expect(page.getByRole('heading', { name: 'Reports' })).toBeVisible();

  // One minute before the end there is a question. Staying starts a new count.
  await page.clock.fastForward('09:05');
  const box = page.getByRole('dialog');
  await expect(box).toContainText('Are you still here?');
  await press(page, 'Stay signed in');
  await expect(box).toHaveCount(0);
  const token = await page.evaluate(() => sessionStorage.getItem('ev360-admin'));
  await page.clock.fastForward('10:01');
  await expect(page.getByText('You were logged out because nobody used the page for 10 minutes.')).toBeVisible();
  // The old session is over on the server too.
  const reply = await page.request.get('http://127.0.0.1:3033/v1/admin', { headers: { authorization: 'Bearer ' + token } });
  expect(reply.status()).toBe(401);

  // The driver pages stay light.
  const driver = await context.newPage();
  await driver.goto('/demo');
  await at(driver, 'home');
  await expect(driver.locator('html')).toHaveAttribute('data-theme', 'light');
});

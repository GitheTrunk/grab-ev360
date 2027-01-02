import { expect, test, type Page } from '@playwright/test';
import { createClient } from '@ev360/api-client';

async function signInDealer(code: string) {
  let token: string | null = null;
  const dealer = createClient({ baseUrl: 'http://127.0.0.1:3043', token: () => token });
  const password = process.env.EV360_E2E_DEALER;
  if (!password) throw new Error('The test dealer password was not configured');
  token = (await dealer.signIn({ role: 'dealer', code, password })).token;
  return dealer;
}

/** The language switch of the page in front. Expo keeps the tab behind in the page, marked as inert. */
const flip = (page: Page) => page.getByRole('switch', { name: 'English / ខ្មែរ' }).and(page.locator(':not([inert] *)')).first().click();

test('Expo Router protects the driver journey, renders Khmer and submits a real request', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const press = (name: string) => page.getByRole('button', { name, exact: true }).first().click();
  await page.goto('/offers');
  await expect(page.getByText('Choose a sample driver')).toBeVisible();
  await flip(page);
  await expect(page.getByText('ជ្រើសរើសអ្នកបើកបរគំរូ')).toBeVisible();
  await press('អនុញ្ញាត និងបើក');
  await expect(page.getByText('ព័ត៌មានចំណូល និងកម្ចីរបស់អ្នក')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await flip(page);
  const debt = page.getByLabel('Other loan payments per day ($)');
  await debt.fill('1000.01');
  await expect(page.getByRole('button', { name: 'Save and continue' })).toBeDisabled();
  await debt.fill('០.០០');
  await expect(debt).toHaveValue('0.00');
  await press('Save and continue');
  await press('Choose your EV');
  await expect(page.getByText('E-tuk-tuk Plus', { exact: true })).toBeVisible();
  await press('See repayment plan');
  await expect(page.getByText('Estimated repayment plan')).toBeVisible();
  await press('Send to dealers');
  await press('See offers');
  await expect(page.getByText('Waiting for dealers. Their offers will appear here.')).toBeVisible();
  await press('Back');
  await press('Cancel request');
  await press('Confirm cancellation');
  await expect(page.getByText('You have no open request.')).toBeVisible();
  await page.getByRole('tab', { name: 'Profile' }).click();
  await press('Sign out');
  await expect(page.getByText('Choose a sample driver')).toBeVisible();
  expect(errors).toEqual([]);
});

test('a revoked driver session returns to sign-in and clears the private view', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Allow and open' }).click();
  await page.getByRole('button', { name: 'Save and continue' }).click();
  await page.getByRole('tab', { name: 'Request' }).click();
  await page.route('**/v1/driver', route => route.fulfill({
    status: 403, json: { statusCode: 403, message: 'Forbidden resource' },
  }));
  await page.getByRole('button', { name: 'Refresh' }).click();
  await expect(page.getByText('Session expired. Sign in again.')).toBeVisible();
  await expect(page.getByText('Choose a sample driver')).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Request' })).toHaveCount(0);
});

test('2W and 4W drivers browse the marketplace in Khmer and English on compact screens', async ({ page }) => {
  // Expo Router retains inactive tabs in the DOM while the next tab is focused.
  const active = page.locator(':not([inert] *)');
  const button = (name: string) => page.getByRole('button', { name, exact: true }).and(active).first();
  for (const [category, model, width] of [['2W', 'E-moto', 320], ['4W', 'E-car City', 414]] as const) {
    await page.setViewportSize({ width, height: 680 });
    await page.goto('/');
    await page.getByRole('radio', { name: category, exact: true }).click();
    await button('Allow and open').click();
    await button('Save and continue').click();
    await button('Choose your EV').click();
    await expect(page.getByText(model, { exact: true }).and(active)).toBeVisible();
    // The tab before is still live for a moment. Wait, or the click goes to its language button.
    await expect(page.getByRole('button', { name: 'Choose your EV', exact: true }).and(active)).toHaveCount(0);
    await flip(page);
    await expect(button('មើលគម្រោងបង់ប្រាក់')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await flip(page);
    await button('See repayment plan').click();
    await expect(button('Free trials')).toBeVisible();
  }
});

test('trial selection stays with the chosen EV unless the driver requests all models', async ({ page }) => {
  const dealer = await signInDealer('dlr_test_a');
  await dealer.addUnit('ev_test_2w_a', 'ONLY-MOTORBIKE');
  await page.goto('/');
  await page.getByRole('radio', { name: '4W', exact: true }).click();
  await page.getByRole('button', { name: 'Allow and open' }).click();
  await page.getByRole('button', { name: 'Save and continue' }).click();
  await page.getByRole('button', { name: 'Choose your EV' }).click();
  await page.getByRole('button', { name: 'See repayment plan' }).first().click();
  // The tab behind has the same button. Expo keeps it in the page, marked as inert.
  await page.getByRole('button', { name: 'Free trials' }).and(page.locator(':not([inert] *)')).first().click();
  // Dealer B has one test car, EV-003. The motorbike of dealer A is not for this driver's choice.
  await expect(page.getByRole('radio', { name: /EV-003/ })).toBeVisible();
  await expect(page.getByRole('radio', { name: /ONLY-MOTORBIKE/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Show all test vehicles' }).click();
  await expect(page.getByRole('radio', { name: /ONLY-MOTORBIKE/ })).toBeVisible();
});

test('mobile declines one offer, accepts another and shares handover and payment status', async ({ page }) => {
  const dealer = await signInDealer('dlr_test_a');
  const other = await signInDealer('dlr_test_b');
  // Only dealer A sells the EV of the demonstration. This test needs one that both dealers sell.
  await dealer.saveEv({ type: '3W', model: 'E-tuk-tuk Go', price: 2200, range_km: 120, kwh_100km: 9, stock: 5, shown: false }, 'ev_test_3w_go');
  const inventory = await dealer.addUnit('ev_test_3w_a', 'TRIAL-NEW');
  const unitId = inventory.units.find(unit => unit.serial === 'TRIAL-NEW')?.id;
  expect(unitId).toBeTruthy();
  const press = (name: string) => page.getByRole('button', { name, exact: true }).filter({ visible: true }).first().click();
  await page.goto('/');
  await press('Allow and open');
  await press('Save and continue');
  await press('Free trials');
  await page.getByRole('radio', { name: /TRIAL-NEW/ }).click();
  await press('Book test drive');
  await expect(page.getByText('Your test drive is confirmed.')).toBeVisible();
  expect((await dealer.inventory()).bookings.map(booking => booking.unitId)).toContain(unitId);
  await press('Back');
  await press('Choose your EV');
  await press('See repayment plan');
  await press('Send to dealers');
  await press('See offers');
  const request = (await dealer.dealer()).requests.find(item => item.status === 'open');
  expect(request?.driver).toBeNull();
  if (!request?.ev) throw new Error('Expected a trade-in with a vehicle');
  const requestId = request.id;
  await dealer.inspect(requestId, 1600, 'Checked vehicle and papers');
  await other.sendOffer({ requestId, months: 36, price: request.ev.price, tradeinValue: 1550 });
  await press('Refresh');
  await press('Decline offer');
  await press('Go back');
  await press('Decline offer');
  await press('Confirm decline');
  await expect(page.getByText('Offer declined.')).toBeVisible();
  const declined = (await other.dealer()).requests.find(item => item.id === requestId);
  expect(declined?.my_offer?.status).toBe('declined');
  expect(declined?.driver).toBeNull();
  await dealer.sendOffer({ requestId, months: 36, price: request.ev.price, tradeinValue: 1600 });
  await press('Refresh');
  await press('Accept offer');
  await press('Confirm acceptance');
  await press('Propose time');
  await expect(page.getByText('Waiting for the dealer to confirm.').filter({ visible: true }).last()).toBeVisible();
  const accepted = (await dealer.dealer()).requests.find(item => item.id === requestId);
  if (!accepted?.handover_at) throw new Error('Expected a proposed handover');
  await dealer.confirmHandover(requestId, accepted.handover_at);
  await press('Refresh');
  await expect(page.getByText('Handover confirmed', { exact: true }).filter({ visible: true }).last()).toBeVisible();
  await dealer.completeHandover(requestId);
  await press('Refresh');
  await expect(page.getByText('Payment schedule')).toBeVisible();
  await page.getByLabel('Demo PIN').fill('000000');
  await press('Simulate payment');
  await expect(page.getByRole('alert')).toHaveText('Wrong PIN. Try again.');
  await page.getByRole('radio', { name: 'KHQR' }).click();
  const paid = page.waitForResponse(response => response.url().endsWith('/v1/driver/payments/simulate'));
  await press('Simulate payment');
  expect((await paid).ok()).toBeTruthy();
  const completed = (await dealer.dealer()).requests.find(item => item.id === requestId);
  expect(completed?.repayments?.paid_count).toBe(1);
  expect(completed?.repayments?.next?.n).toBe(2);
});

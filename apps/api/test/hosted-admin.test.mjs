import 'reflect-metadata';
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { AdminService } from '../dist/modules/admin/admin.service.js';
import { AuthService } from '../dist/modules/auth/auth.service.js';
import { SupabaseStore } from '../dist/store.js';

// Hosted accounts without a hosted project: only Supabase Auth is replaced.
const person = { id: randomUUID(), email: 'Dara@dealer.test', email_confirmed_at: '2027-01-01T00:00:00Z', user_metadata: { full_name: ' Sok Dara ' } };
const pending = { id: randomUUID(), email: 'new@dealer.test', user_metadata: {} };
const filler = Array.from({ length: 1000 }, (_, i) => ({ id: randomUUID(), email: `other${i}@test.test`, email_confirmed_at: 'x' }));
let calls;
let admin;
let auth;
beforeEach(() => {
  Object.assign(process.env, { EV360_DEMO: '', EV360_LOCAL_DB: '' });
  calls = [];
  const all = [...filler, person, pending];
  const store = Object.create(SupabaseStore.prototype);
  store.sb = { auth: { admin: {
    getUserById: async (id) => { const user = all.find((x) => x.id === id); return user ? { data: { user }, error: null } : { data: { user: null }, error: { status: 404 } }; },
    listUsers: async ({ page, perPage }) => ({ data: { users: all.slice((page - 1) * perPage, page * perPage) }, error: null }),
  } } };
  admin = new AdminService({ call: async (name, input) => { calls.push([name, input]); return 'dlr_new'; } }, store, { adminView: async () => ({}) });
  auth = new AuthService(store, {});
});
const shop = { name: 'Shop', area: 'Sen Sok', types: ['3W'], dealerRole: 'manager' };
const fails = (input, status) => assert.rejects(admin.createDealer(randomUUID(), input), (e) => e.getStatus() === status);

test('an admin links a confirmed account by email, from any page of the list', async () => {
  const made = await admin.createDealer(randomUUID(), { ...shop, email: 'dara@DEALER.test' });
  assert.equal(made.password, undefined);
  assert.deepEqual(calls.map(([name, x]) => [name, x.p_auth_user_id, x.p_hash]), [['admin_create_dealer', person.id, null]]);
});

test('unknown, unconfirmed, missing or double accounts and the own account are refused', async () => {
  await fails({ ...shop, email: 'nobody@dealer.test' }, 409);
  await fails({ ...shop, email: pending.email }, 409);
  await fails({ ...shop, authUserId: randomUUID() }, 409);
  await fails(shop, 400);
  await fails({ ...shop, email: person.email, authUserId: person.id }, 400);
  await assert.rejects(admin.createDealer(person.id, { ...shop, email: person.email }), (e) => e.getStatus() === 403);
  assert.deepEqual(calls, []);
});

test('the header shows the name and email of the signed-in admin', async () => {
  assert.deepEqual(await auth.adminAccount(person.id), { name: 'Sok Dara', email: person.email });
  assert.deepEqual(await auth.adminAccount(pending.id), { name: null, email: pending.email });
});

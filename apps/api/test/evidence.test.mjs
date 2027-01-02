import 'reflect-metadata';
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Global, Module } from '@nestjs/common';
import { APP_GUARD, NestFactory } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import sharp from 'sharp';
import { AccessGuard } from '../dist/common/guards/access.guard.js';
import { configureHttp } from '../dist/config/http.js';
import { OperationsRepository } from '../dist/database/operations.repository.js';
import { AuthService } from '../dist/modules/auth/auth.service.js';
import { InspectionsModule } from '../dist/modules/inspections/inspections.module.js';
import { STORE, SupabaseStore } from '../dist/store.js';
import { closeDatabases, localDatabase } from './supabase-local.mjs';

const rows = {
  profiles: [
    { auth_user_id: 'alice', role: 'dealer', dealer_role: 'inspector', dealer_id: 'A', active: true },
    { auth_user_id: 'bob', role: 'dealer', dealer_role: 'inspector', dealer_id: 'B', active: true },
    { auth_user_id: 'cara', role: 'driver', driver_id: 'C', active: true },
  ],
  dealer_access: [],
  inspections: [
    { request_id: 'open', dealer_id: 'A', 'requests.status': 'open', 'requests.trade_in': true },
    { request_id: 'closed', dealer_id: 'A', 'requests.status': 'closed', 'requests.trade_in': true },
  ],
};
const photos = new Map();
let privateBucket = true;

// Exercise the real Nest pipeline with a local substitute for the hosted auth, tables and private bucket.
const backend = new SupabaseStore({
  auth: { getUser: async token => ({ data: { user: { id: token } } }) },
  from(table) {
    let candidates = rows[table];
    return {
      select() { return this; },
      eq(key, value) { candidates = candidates.filter(row => row[key] === value); return this; },
      async maybeSingle() { return { data: candidates[0] }; },
    };
  },
  storage: {
    async getBucket() { return { data: { public: !privateBucket } }; },
    from(name) {
      assert.equal(name, 'ev360-inspections');
      return {
        async upload(key, bytes, options) {
          assert.deepEqual(options, { upsert: false, contentType: 'image/jpeg', cacheControl: '0' });
          if (photos.has(key)) return { error: { status: 409 } };
          photos.set(key, bytes);
          return { error: null };
        },
        async createSignedUrl(key, ttl) {
          assert.equal(ttl, 60);
          return { data: photos.has(key) && { signedUrl: 'https://storage.example/signed' } };
        },
      };
    },
  },
});

class TestServices {}
Global()(TestServices);
Module({
  providers: [
    { provide: STORE, useValue: backend },
    OperationsRepository,
    { provide: AuthService, useValue: new AuthService(backend, null) },
    { provide: APP_GUARD, useClass: AccessGuard },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
  imports: [ThrottlerModule.forRoot({ throttlers: [{ ttl: 60000, limit: 120 }] })],
  exports: [STORE, OperationsRepository],
})(TestServices);
class TestApp {}
Module({ imports: [TestServices, InspectionsModule] })(TestApp);

let app;
let url;
let png;
before(async () => {
  process.env.EV360_DEMO = 'false';
  process.env.WEB_ORIGIN = 'https://web.example';
  app = await NestFactory.create(TestApp, { logger: false, abortOnError: false });
  configureHttp(app);
  await app.listen(0, '127.0.0.1');
  url = await app.getUrl() + '/v1/dealer/requests/';
  png = await sharp({ create: { width: 8, height: 8, channels: 3, background: 'green' } }).withMetadata().png().toBuffer();
});
after(async () => {
  await app?.close();
  await closeDatabases();
});

async function evidence(actor, request, bytes, mime = 'image/png') {
  const headers = { authorization: 'Bearer ' + actor };
  const path = url + request + '/inspection/evidence';
  if (!bytes) return fetch(path, { headers });
  const body = new FormData();
  body.append('photo', new Blob([bytes], { type: mime }), 'customer-photo.png');
  return fetch(path, { method: 'POST', headers, body });
}

test('evidence requires an inspection by the authenticated dealer and an open request for uploads', async () => {
  assert.equal((await evidence('cara', 'open', png)).status, 403);
  assert.equal((await evidence('bob', 'open', png)).status, 404);
  assert.equal((await evidence('alice', 'closed', png)).status, 404);
  assert.equal((await evidence('alice', 'missing', png)).status, 404);
  assert.equal(photos.size, 0);
});

test('evidence rejects forged types, invalid pixels and oversized files', async () => {
  assert.equal((await evidence('alice', 'open', Buffer.from('<svg/>'))).status, 400);
  assert.equal((await evidence('alice', 'open', png.subarray(0, 50))).status, 400);
  assert.equal((await evidence('alice', 'open', png, 'image/jpeg')).status, 400);
  const oversized = Buffer.concat([png, Buffer.alloc(2097153 - png.length)]);
  assert.equal((await evidence('alice', 'open', oversized)).status, 413);
  assert.equal(photos.size, 0);
});

test('private storage strips metadata, prevents replacement and scopes short-lived access to this inspection', async () => {
  privateBucket = false;
  assert.equal((await evidence('alice', 'open', png)).status, 503);
  privateBucket = true;
  assert.equal((await evidence('alice', 'open', png)).status, 201);
  assert.equal((await evidence('alice', 'open', png)).status, 409);
  assert.equal(photos.size, 1);
  const [[key, data]] = photos;
  assert.match(key, /^[a-f0-9]{64}\.jpg$/);
  const metadata = await sharp(data).metadata();
  assert.equal(metadata.format, 'jpeg');
  assert.equal(metadata.exif, undefined);
  const result = await evidence('alice', 'open');
  assert.deepEqual(await result.json(), { url: 'https://storage.example/signed', expiresIn: 60 });
  assert.equal((await evidence('bob', 'open')).status, 404);
  assert.equal((await evidence('alice', 'closed')).status, 404);
});

test('storage migration keeps other buckets available and restricts the evidence bucket even under permissive policies', async () => {
  const { pg } = await localDatabase();
  await pg.exec(`
    reset role;
    create schema storage;
    create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects(bucket_id text references storage.buckets);
    grant usage on schema storage to authenticated, anon, service_role;
    grant all on storage.buckets, storage.objects to authenticated, anon, service_role;
    alter table storage.buckets enable row level security;
    alter table storage.objects enable row level security;
    create policy existing_buckets on storage.buckets for all using (true);
    create policy existing_objects on storage.objects for all using (true);
    insert into storage.buckets(id) values('other');
  `);
  await pg.exec(readFileSync(new URL('../../../supabase/migrations/20270103000000_inspection_evidence.sql', import.meta.url), 'utf8'));
  await pg.exec("set role service_role; insert into storage.objects values ('other'), ('ev360-inspections');");
  assert.equal((await pg.query("select public from storage.buckets where id='ev360-inspections'")).rows[0].public, false);
  for (const role of ['authenticated', 'anon']) {
    await pg.exec('reset role; set role ' + role);
    assert.deepEqual((await pg.query('select bucket_id from storage.objects')).rows, [{ bucket_id: 'other' }]);
    await assert.rejects(pg.query("insert into storage.objects values('ev360-inspections')"), /row-level security/);
  }
});

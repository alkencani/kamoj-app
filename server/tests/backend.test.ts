import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createApp } from '../app.ts';
import { hashPassword, verifyPassword } from '../auth.ts';
import { ServerConfig, loadConfig } from '../config.ts';
import {
  calculateRideFareFromTariff,
  canRoleTransitionStatus,
  canTransitionStatus,
  sanitizePlainText,
} from '../domain.ts';
import { MemoryRepository } from '../repositories/memoryRepository.ts';
import { syncConfiguredEnvAdmins } from '../seedAdmins.ts';
import {
  createOrderSchema,
  driverApplicationSchema,
  registerSchema,
} from '../validation.ts';
import { PRIMARY_SUPER_ADMIN_EMAIL } from '../types.ts';

// Minimal valid 1x1 transparent PNG buffer for upload tests
const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

function makeTestDirs() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kamojek-test-'));
  const dataDir = path.join(root, 'data');
  const uploadDir = path.join(root, 'uploads');
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(uploadDir, { recursive: true });
  return { root, dataDir, uploadDir };
}

function makeTestConfig(
  dirs: { dataDir: string; uploadDir: string },
  overrides: Partial<ServerConfig> = {}
): ServerConfig {
  return {
    port: 0,
    host: '127.0.0.1',
    nodeEnv: 'test',
    appVersion: '1.0.0',
    databaseUrl: '',
    dataDir: dirs.dataDir,
    jwtSecret: 'test-only-signing-key-not-used-in-production-32bytes',
    jwtExpiresIn: '1h',
    corsOrigins: ['http://localhost:3000'],
    usingEphemeralJwtSecret: false,
    storage: {
      uploadDir: dirs.uploadDir,
      maxUploadBytes: 2 * 1024 * 1024,
      s3Endpoint: '',
      s3Region: 'auto',
      s3Bucket: '',
      s3AccessKeyId: '',
      s3SecretAccessKey: '',
      s3PublicBaseUrl: '',
      s3Configured: false,
    },
    payment: {
      providerName: 'midtrans-test',
      webhookSecret: 'test-webhook-secret-32chars-minimum!',
      configured: true,
    },
    ...overrides,
  };
}

async function startTestServer(overrides: Partial<ServerConfig> = {}) {
  const dirs = makeTestDirs();
  const repo = new MemoryRepository();
  const config = makeTestConfig(dirs, overrides);
  const app = createApp({
    config,
    repo,
    storageMode: 'memory',
    // Dokumen tes berupa PNG 1x1: OCR asli menolaknya (422, benar di
    // produksi). Tes alur pendaftaran memakai verifier lolos; penolakan
    // OCR diuji terpisah lewat bahan dokumen nyata.
    verifyDocuments: async () => ({
      ok: true,
      reasons: [],
      engineError: false,
      details: {},
    }),
  });
  const server = http.createServer(app);

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  // Seed one admin directly into memory repo (never via public register route)
  await repo.createUser({
    email: 'admin@kamojek.test',
    fullName: 'Admin Test',
    passwordHash: await hashPassword('AdminStrongTest!99'),
    role: 'admin',
  });

  const api = async (
    routePath: string,
    opts: {
      method?: string;
      token?: string;
      body?: unknown;
      headers?: Record<string, string>;
      rawText?: boolean;
    } = {}
  ) => {
    const res = await fetch(`${baseUrl}${routePath}`, {
      method: opts.method || 'GET',
      headers: {
        ...(opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
        ...(opts.headers || {}),
      },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
    if (opts.rawText) {
      const text = await res.text();
      return { status: res.status, text, json: {} as Record<string, any> };
    }
    const json = await res.json().catch(() => ({}));
    return { status: res.status, text: '', json: json as Record<string, any> };
  };

  const uploadPng = async (routePath: string, fileName: string, token?: string) => {
    const form = new FormData();
    const bytes = Buffer.from(TINY_PNG_BASE64, 'base64');
    form.append('file', new Blob([bytes], { type: 'image/png' }), fileName);
    form.append('category', 'driver_doc');
    const res = await fetch(`${baseUrl}${routePath}`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      body: form,
    });
    const json = await res.json().catch(() => ({}));
    return { status: res.status, json: json as Record<string, any> };
  };

  const close = async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
    fs.rmSync(dirs.root, { recursive: true, force: true });
  };

  return { repo, api, uploadPng, baseUrl, config, close };
}

test('Authenticated app-state migration is idempotent and subsequent writes are database-backed', async () => {
  const server = await startTestServer();
  try {
    assert.equal((await server.api('/api/app-state')).status, 401);
    const login = await server.api('/api/auth/login', {
      method: 'POST',
      body: { email: 'admin@kamojek.test', password: 'AdminStrongTest!99' },
    });
    assert.equal(login.status, 200);
    const token = login.json.token as string;

    const migrated = await server.api('/api/app-state/migrate', {
      method: 'POST',
      token,
      body: { entries: { 'legacy.orders': [{ id: 'old-order' }] } },
    });
    assert.equal(migrated.status, 200);
    assert.deepEqual(migrated.json.state['legacy.orders'], [{ id: 'old-order' }]);

    const repeatedMigration = await server.api('/api/app-state/migrate', {
      method: 'POST',
      token,
      body: { entries: { 'legacy.orders': [{ id: 'stale-local-order' }] } },
    });
    assert.deepEqual(repeatedMigration.json.state['legacy.orders'], [{ id: 'old-order' }]);

    const updated = await server.api('/api/app-state/legacy.orders', {
      method: 'PUT',
      token,
      body: { value: [] },
    });
    assert.equal(updated.status, 200);
    const loaded = await server.api('/api/app-state', { token });
    assert.deepEqual(loaded.json.state['legacy.orders'], []);

    const themeWrite = await server.api('/api/app-state/kamoj_theme', {
      method: 'PUT',
      token,
      body: { value: 'dark' },
    });
    assert.equal(themeWrite.status, 400);
  } finally {
    await server.close();
  }
});

test('Validation rejects coordinates outside Indonesia, sanitizes control chars, and blocks sample doc URLs', () => {
  const badCoord = createOrderSchema.safeParse({
    serviceType: 'motor',
    pickup: { name: 'A', address: 'B', lat: 48.8566, lng: 2.3522 }, // Paris
    destination: { name: 'C', address: 'D', lat: -6.2, lng: 106.84 },
  });
  assert.equal(badCoord.success, false);

  const sanitized = sanitizePlainText('Halo\u0000  KamOjek\n\tIndonesia');
  assert.equal(sanitized, 'Halo KamOjek Indonesia');

  const regBadDriver = registerSchema.safeParse({
    email: 'drv@test.id',
    password: 'Password123!',
    fullName: 'Driver Baru',
    role: 'driver',
  });
  assert.equal(regBadDriver.success, false);

  const badSampleDoc = driverApplicationSchema.safeParse({
    fullName: 'Andi Saputra',
    nik: '3273011234560001',
    phone: '081234567890',
    email: 'andi@kamojek.test',
    password: 'Password123!',
    confirmPassword: 'Password123!',
    city: 'Bandung',
    address: 'Jl. Asia Afrika No. 12 Bandung',
    serviceType: 'motor',
    vehicleModel: 'Honda Vario 160',
    vehicleYear: '2023',
    vehicleColor: 'Hitam',
    plateNumber: 'D 1234 KMO',
    documents: {
      fotoDiri: { url: '/uploads/contoh-simulasi.png', fileName: 'contoh.png', mimeType: 'image/png', sizeBytes: 1200 },
      ktp: { url: '/uploads/ktp.png', fileName: 'ktp.png', mimeType: 'image/png', sizeBytes: 1200 },
      sim: { url: '/uploads/sim.png', fileName: 'sim.png', mimeType: 'image/png', sizeBytes: 1200 },
      stnk: { url: '/uploads/stnk.png', fileName: 'stnk.png', mimeType: 'image/png', sizeBytes: 1200 },
      skck: { url: '/uploads/skck.png', fileName: 'skck.png', mimeType: 'image/png', sizeBytes: 1200 },
    },
  });
  assert.equal(badSampleDoc.success, false);
});

test('Order status transition rules enforce strict sequence and role access', () => {
  assert.equal(canTransitionStatus('baru', 'diterima'), true);
  assert.equal(canTransitionStatus('baru', 'selesai'), false);
  assert.equal(canTransitionStatus('selesai', 'dibatalkan'), false);

  assert.equal(canRoleTransitionStatus('customer', 'baru', 'dibatalkan', 'motor').allowed, true);
  assert.equal(canRoleTransitionStatus('customer', 'berjalan', 'dibatalkan', 'motor').allowed, false);
  assert.equal(canRoleTransitionStatus('customer', 'diterima', 'selesai', 'motor').allowed, false);
  assert.equal(canRoleTransitionStatus('driver', 'diterima', 'menuju_jemput', 'motor').allowed, true);
  assert.equal(canRoleTransitionStatus('driver', 'diterima', 'berjalan', 'desain').allowed, false);
  assert.equal(canRoleTransitionStatus('admin', 'diterima', 'berjalan', 'desain').allowed, true);
});

test('Server fare calculator enforces minFare and ignores negative extra', () => {
  const calc = calculateRideFareFromTariff(
    {
      id: 't1',
      region_code: 'jakarta',
      region_name: 'Jakarta',
      service_type: 'motor',
      base_fare: 6000,
      per_km_rate: 2800,
      min_fare: 10000,
      service_fee: 0,
      is_active: true,
      created_at: '',
      updated_at: '',
    },
    0.5,
    -5000
  );
  assert.equal(calc.subtotal, 10000);
});

test('Full HTTP flow: health, auth, RBAC, atomic driver claim, sync status, chat, nearby GPS, payments webhook, cart checkout', async () => {
  const { api, config, close } = await startTestServer();
  try {
    // 1. Health check
    const health = await api('/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.json.status, 'ok');
    assert.equal(health.json.databaseConnected, true);

    // 2. Public catalogs readable without auth
    assert.equal((await api('/api/tariffs')).status, 200);
    assert.equal((await api('/api/products')).status, 200);
    assert.equal((await api('/api/promos')).status, 200);

    // 3. Estimate & Promo validate endpoints
    const estRes = await api('/api/tariffs/estimate', {
      method: 'POST',
      body: {
        regionCode: 'jakarta',
        serviceType: 'motor',
        pickup: { lat: -6.1767, lng: 106.8306 },
        destination: { lat: -6.1951, lng: 106.8204 },
        promoCode: 'KAMOJBARU',
      },
    });
    assert.equal(estRes.status, 200);
    assert.ok(estRes.json.estimate.finalTotal >= 0);

    const promoRes = await api('/api/promos/validate', {
      method: 'POST',
      body: { code: 'KAMOJBARU', serviceType: 'motor', subtotal: 20000 },
    });
    assert.equal(promoRes.status, 200);
    assert.equal(promoRes.json.valid, true);
    assert.ok(promoRes.json.discountAmount > 0);

    // 4. Register customer + 2 motor drivers + 1 unrelated customer
    const custRes = await api('/api/auth/register', {
      method: 'POST',
      body: {
        email: 'budi@kamojek.test',
        password: 'CustomerPass!1',
        fullName: 'Budi Santoso',
        role: 'customer',
      },
    });
    assert.equal(custRes.status, 201);
    const custToken = custRes.json.token as string;

    const otherCustRes = await api('/api/auth/register', {
      method: 'POST',
      body: {
        email: 'lain@kamojek.test',
        password: 'CustomerPass!2',
        fullName: 'Pengguna Lain',
        role: 'customer',
      },
    });
    const otherCustToken = otherCustRes.json.token as string;

    // Self-register as admin must fail validation
    const badAdminReg = await api('/api/auth/register', {
      method: 'POST',
      body: {
        email: 'hacker@kamojek.test',
        password: 'Password123!',
        fullName: 'Nope',
        role: 'admin',
      },
    });
    assert.equal(badAdminReg.status, 400);

    const drv1Res = await api('/api/auth/register', {
      method: 'POST',
      body: {
        email: 'drv1@kamojek.test',
        password: 'DriverPass!1',
        fullName: 'Driver Satu',
        role: 'driver',
        vehicleType: 'motor',
        vehicleModel: 'Honda Vario',
        plateNumber: 'B 1111 KM',
        city: 'Jakarta',
      },
    });
    assert.equal(drv1Res.status, 201);
    const drv1Token = drv1Res.json.token as string;

    const drv2Res = await api('/api/auth/register', {
      method: 'POST',
      body: {
        email: 'drv2@kamojek.test',
        password: 'DriverPass!2',
        fullName: 'Driver Dua',
        role: 'driver',
        vehicleType: 'motor',
        vehicleModel: 'Yamaha NMAX',
        plateNumber: 'B 2222 KM',
        city: 'Jakarta',
      },
    });
    assert.equal(drv2Res.status, 201);
    const drv2Token = drv2Res.json.token as string;

    const adminLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'admin@kamojek.test', password: 'AdminStrongTest!99' },
    });
    assert.equal(adminLogin.status, 200);
    const adminToken = adminLogin.json.token as string;

    // 5. RBAC blocks unauthorized roles
    assert.equal((await api('/api/admin/orders')).status, 401);
    assert.equal((await api('/api/admin/orders', { token: custToken })).status, 403);
    assert.equal((await api('/api/admin/orders', { token: drv1Token })).status, 403);
    assert.equal((await api('/api/driver/orders/available', { token: custToken })).status, 403);
    assert.equal((await api('/api/admin/orders', { token: adminToken })).status, 200);

    // 6. Customer creates motor order with promo (server computes real fare, ignores client price)
    const createOrderRes = await api('/api/orders', {
      method: 'POST',
      token: custToken,
      body: {
        serviceType: 'motor',
        regionCode: 'jakarta',
        paymentMethod: 'qris',
        pickup: {
          name: 'Stasiun Gambir',
          address: 'Jakarta Pusat',
          lat: -6.1767,
          lng: 106.8306,
        },
        destination: {
          name: 'Grand Indonesia',
          address: 'Jl. M.H. Thamrin',
          lat: -6.1951,
          lng: 106.8204,
        },
        promoCode: 'KAMOJBARU',
        totalAmount: 1, // tampered client price — must be ignored!
      },
    });
    assert.equal(createOrderRes.status, 201);
    const orderId = createOrderRes.json.order.id as string;
    assert.ok(createOrderRes.json.order.total_amount >= 8000);
    assert.ok(createOrderRes.json.order.discount_amount > 0);

    // 7. Payment initiate + HMAC webhook verification
    const initPayRes = await api(`/api/payments/${orderId}/initiate`, {
      method: 'POST',
      token: custToken,
      body: { method: 'qris' },
    });
    assert.equal(initPayRes.status, 200);
    assert.equal(initPayRes.json.payment.status, 'menunggu');

    const webhookBody = {
      orderId,
      transactionStatus: 'settlement',
      providerReference: 'MID-TEST-001',
    };
    const badWebhook = await api('/api/payments/webhook', {
      method: 'POST',
      body: webhookBody,
      headers: { 'x-signature': 'invalid-signature' },
    });
    assert.equal(badWebhook.status, 401);

    const validHmac = crypto
      .createHmac('sha256', config.payment!.webhookSecret)
      .update(JSON.stringify(webhookBody))
      .digest('hex');
    const okWebhook = await api('/api/payments/webhook', {
      method: 'POST',
      body: webhookBody,
      headers: { 'x-signature': validHmac },
    });
    assert.equal(okWebhook.status, 200);
    assert.equal(okWebhook.json.payment.status, 'dibayar');

    // 8. Both drivers go online, update GPS location, appear in nearby search, and see incoming order
    assert.equal(
      (await api('/api/driver/status', { method: 'PATCH', token: drv1Token, body: { status: 'online' } })).status,
      200
    );
    assert.equal(
      (await api('/api/driver/status', { method: 'PATCH', token: drv2Token, body: { status: 'online' } })).status,
      200
    );
    assert.equal(
      (await api('/api/driver/location', { method: 'PATCH', token: drv1Token, body: { lat: -6.178, lng: 106.831, city: 'Jakarta' } })).status,
      200
    );
    const nearbyRes = await api('/api/drivers/nearby?lat=-6.1767&lng=106.8306&vehicleType=motor');
    assert.equal(nearbyRes.status, 200);
    assert.equal(nearbyRes.json.drivers.length >= 1, true);

    const avail1 = await api('/api/driver/orders/available', { token: drv1Token });
    assert.equal(avail1.json.orders.length, 1);

    // 9. Concurrent atomic claim: exactly ONE driver wins (200), the other gets 409
    const [claim1, claim2] = await Promise.all([
      api(`/api/driver/orders/${orderId}/accept`, { method: 'POST', token: drv1Token }),
      api(`/api/driver/orders/${orderId}/accept`, { method: 'POST', token: drv2Token }),
    ]);
    const statuses = [claim1.status, claim2.status].sort();
    assert.deepEqual(statuses, [200, 409]);

    const winnerToken = claim1.status === 200 ? drv1Token : drv2Token;
    const loserToken = claim1.status === 200 ? drv2Token : drv1Token;

    // 10. Sequential status transitions + sync check
    const badJump = await api(`/api/orders/${orderId}/status`, {
      method: 'PATCH',
      token: winnerToken,
      body: { status: 'selesai' },
    });
    assert.equal(badJump.status, 400);

    assert.equal(
      (await api(`/api/orders/${orderId}/status`, { method: 'PATCH', token: winnerToken, body: { status: 'menuju_jemput' } })).status,
      200
    );
    assert.equal(
      (await api(`/api/orders/${orderId}/status`, { method: 'PATCH', token: winnerToken, body: { status: 'berjalan' } })).status,
      200
    );
    assert.equal(
      (await api(`/api/orders/${orderId}/status`, { method: 'PATCH', token: winnerToken, body: { status: 'selesai' } })).status,
      200
    );

    const statusRes = await api(`/api/orders/${orderId}/status`, { token: custToken });
    assert.equal(statusRes.status, 200);
    assert.equal(statusRes.json.status, 'selesai');
    assert.equal(statusRes.json.history.length, 5);

    // 11. Chat privacy: participants + admin allowed; unrelated customer/loser driver blocked
    assert.equal(
      (await api(`/api/orders/${orderId}/messages`, { method: 'POST', token: custToken, body: { body: 'Halo driver!' } })).status,
      201
    );
    assert.equal(
      (await api(`/api/orders/${orderId}/messages`, { method: 'POST', token: winnerToken, body: { body: 'Siap, meluncur.' } })).status,
      201
    );
    assert.equal(
      (await api(`/api/orders/${orderId}/messages`, { token: otherCustToken })).status,
      403
    );
    assert.equal(
      (await api(`/api/orders/${orderId}/messages`, { token: loserToken })).status,
      403
    );
    const adminChat = await api(`/api/orders/${orderId}/messages`, { token: adminToken });
    assert.equal(adminChat.status, 200);
    assert.equal(adminChat.json.messages.length, 2);

    // 12. Cart add + checkout + Notifications mark read
    const productsRes = await api('/api/products?type=desain');
    const firstProduct = productsRes.json.products[0];
    assert.ok(firstProduct);
    assert.equal(
      (await api('/api/cart/items', { method: 'POST', token: custToken, body: { productId: firstProduct.id, quantity: 1 } })).status,
      201
    );
    const checkoutRes = await api('/api/cart/checkout', {
      method: 'POST',
      token: custToken,
      body: { paymentMethod: 'qris', notes: 'Tolong file PNG transparan' },
    });
    assert.equal(checkoutRes.status, 201);

    const notifRes = await api('/api/notifications', { token: custToken });
    assert.equal(notifRes.status, 200);
    assert.ok(notifRes.json.notifications.length >= 1);
    assert.equal((await api('/api/notifications/read-all', { method: 'POST', token: custToken })).status, 200);
  } finally {
    await close();
  }
});

test('Driver/Kurir registration requires valid Indonesian HP, unique email, strong hashed password, real file upload (no samples), admin approval, and supports forgot/reset password', async () => {
  const { repo, api, uploadPng, close } = await startTestServer();
  try {
    const adminLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'admin@kamojek.test', password: 'AdminStrongTest!99' },
    });
    const adminToken = adminLogin.json.token as string;

    // 1. Real file uploads for 5 required docs
    const uploadKeys = ['fotoDiri', 'ktp', 'sim', 'stnk', 'skck'] as const;
    const docs: Record<string, any> = {};
    for (const key of uploadKeys) {
      const up = await uploadPng('/api/uploads/driver-doc', `${key}.png`);
      assert.equal(up.status, 201, `Upload ${key} must succeed`);
      assert.ok(String(up.json.url).startsWith('/uploads/'));
      docs[key] = {
        url: up.json.url,
        fileName: up.json.upload.file_name,
        mimeType: up.json.upload.mime_type,
        sizeBytes: up.json.upload.size_bytes,
      };
    }

    // 2. Reject invalid Indonesian HP, invalid email, weak password, mismatch password
    const badPhone = await api('/api/driver/applications', {
      method: 'POST',
      body: {
        fullName: 'Kurir Hebat',
        nik: '3273011234560002',
        phone: '+15551234567',
        email: 'kurir.valid@kamojek.test',
        password: 'KurirStrong!9',
        confirmPassword: 'KurirStrong!9',
        city: 'Bandung',
        address: 'Jl. Dago No. 10 Bandung',
        serviceType: 'kurir',
        vehicleModel: 'Honda Beat',
        vehicleYear: '2022',
        vehicleColor: 'Merah',
        plateNumber: 'D 9876 ABC',
        documents: docs,
      },
    });
    assert.equal(badPhone.status, 400);

    const badPass = await api('/api/driver/applications', {
      method: 'POST',
      body: {
        fullName: 'Kurir Hebat',
        nik: '3273011234560002',
        phone: '081234567890',
        email: 'kurir.valid@kamojek.test',
        password: 'weak',
        confirmPassword: 'weak',
        city: 'Bandung',
        address: 'Jl. Dago No. 10 Bandung',
        serviceType: 'kurir',
        vehicleModel: 'Honda Beat',
        vehicleYear: '2022',
        vehicleColor: 'Merah',
        plateNumber: 'D 9876 ABC',
        documents: docs,
      },
    });
    assert.equal(badPass.status, 400);

    // 3. Reject missing / non-existent file on disk
    const fakeDocRes = await api('/api/driver/applications', {
      method: 'POST',
      body: {
        fullName: 'Kurir Hebat',
        nik: '3273011234560002',
        phone: '081234567890',
        email: 'kurir.valid@kamojek.test',
        password: 'KurirStrong!9',
        confirmPassword: 'KurirStrong!9',
        city: 'Bandung',
        address: 'Jl. Dago No. 10 Bandung',
        serviceType: 'kurir',
        vehicleModel: 'Honda Beat',
        vehicleYear: '2022',
        vehicleColor: 'Merah',
        plateNumber: 'D 9876 ABC',
        documents: {
          ...docs,
          fotoDiri: {
            url: '/uploads/tidak-ada-file.png',
            fileName: 'tidak-ada.png',
            mimeType: 'image/png',
            sizeBytes: 512,
          },
        },
      },
    });
    assert.equal(fakeDocRes.status, 400);

    // 4. Valid registration -> 201 + verify password stored as bcrypt hash, never plaintext or returned
    const validReg = await api('/api/driver/applications', {
      method: 'POST',
      body: {
        fullName: 'Kurir Bandung Asli',
        nik: '3273011234560002',
        phone: '+6281234567890',
        email: 'kurir.asli@kamojek.test',
        password: 'KurirStrong!9',
        confirmPassword: 'KurirStrong!9',
        city: 'Bandung',
        address: 'Jl. Dago No. 10 Bandung',
        serviceType: 'kurir',
        vehicleModel: 'Honda Beat',
        vehicleYear: '2022',
        vehicleColor: 'Merah',
        plateNumber: 'D 9876 ABC',
        documents: docs,
      },
    });
    assert.equal(validReg.status, 201);
    assert.equal(validReg.json.verificationStatus, 'menunggu');
    assert.equal(validReg.json.user.password_hash, undefined);
    assert.equal(validReg.json.user.password, undefined);

    const storedUser = await repo.findUserByEmail('kurir.asli@kamojek.test');
    assert.ok(storedUser);
    assert.notEqual(storedUser.password_hash, 'KurirStrong!9');
    assert.equal(storedUser.password_hash.startsWith('$2'), true);

    // Duplicate email rejected with 409
    const dupReg = await api('/api/driver/applications', {
      method: 'POST',
      body: {
        fullName: 'Kurir Duplikat',
        nik: '3273011234560003',
        phone: '081398765432',
        email: 'kurir.asli@kamojek.test',
        password: 'KurirStrong!9',
        confirmPassword: 'KurirStrong!9',
        city: 'Bandung',
        address: 'Jl. Dago No. 12 Bandung',
        serviceType: 'kurir',
        vehicleModel: 'Honda Beat',
        vehicleYear: '2022',
        vehicleColor: 'Biru',
        plateNumber: 'D 9877 ABC',
        documents: docs,
      },
    });
    assert.equal(dupReg.status, 409);

    const directDriver = await api('/api/auth/register', {
      method: 'POST',
      body: {
        email: 'driver.without.application@kamojek.test',
        password: 'DirectDriverPass!9',
        fullName: 'Driver Belum Verifikasi',
        role: 'driver',
        vehicleType: 'motor',
        vehicleModel: 'Honda Beat',
        plateNumber: 'B 0000 TST',
        city: 'Bandung',
      },
    });
    assert.equal(directDriver.status, 201);
    const directDriverLogin = await api('/api/auth/login', {
      method: 'POST',
      body: {
        email: 'driver.without.application@kamojek.test',
        password: 'DirectDriverPass!9',
      },
    });
    assert.equal(directDriverLogin.status, 403);

    // 5. Pending driver login blocked (403) until Admin approves
    const pendingLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'kurir.asli@kamojek.test', password: 'KurirStrong!9' },
    });
    assert.equal(pendingLogin.status, 403);

    // Admin reviews & approves
    const appId = validReg.json.application.id as string;
    const approveRes = await api(`/api/admin/driver-applications/${appId}`, {
      method: 'PATCH',
      token: adminToken,
      body: { status: 'disetujui', adminNote: 'Dokumen lengkap dan jelas' },
    });
    assert.equal(approveRes.status, 200);

    // Wrong password -> 401
    const wrongPassLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'kurir.asli@kamojek.test', password: 'WrongPassword!1' },
    });
    assert.equal(wrongPassLogin.status, 401);

    // Correct password after approval -> 200 with role='driver'
    const okDriverLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'kurir.asli@kamojek.test', password: 'KurirStrong!9' },
    });
    assert.equal(okDriverLogin.status, 200);
    assert.equal(okDriverLogin.json.user.role, 'driver');

    // 6. Forgot password + reset password flow
    const forgotRes = await api('/api/auth/forgot-password', {
      method: 'POST',
      body: { email: 'kurir.asli@kamojek.test' },
    });
    assert.equal(forgotRes.status, 200);
    assert.ok(forgotRes.json.simulationCode);

    const resetRes = await api('/api/auth/reset-password', {
      method: 'POST',
      body: {
        email: 'kurir.asli@kamojek.test',
        code: forgotRes.json.simulationCode,
        newPassword: 'KurirNewPass!22',
        confirmPassword: 'KurirNewPass!22',
      },
    });
    assert.equal(resetRes.status, 200);

    const oldPassLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'kurir.asli@kamojek.test', password: 'KurirStrong!9' },
    });
    assert.equal(oldPassLogin.status, 401);

    const newPassLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'kurir.asli@kamojek.test', password: 'KurirNewPass!22' },
    });
    assert.equal(newPassLogin.status, 200);
  } finally {
    await close();
  }
});

test('Standalone Web Admin RBAC, all admin endpoints, audit logs, suspend driver, and CSV reports export', async () => {
  const { api, close } = await startTestServer();
  try {
    // 1. Admin auth: wrong password rejected, valid login returns JWT role=admin
    const badAdmin = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'admin@kamojek.test', password: 'WrongAdminPassword!' },
    });
    assert.equal(badAdmin.status, 401);

    const okAdmin = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'admin@kamojek.test', password: 'AdminStrongTest!99' },
    });
    assert.equal(okAdmin.status, 200);
    assert.equal(okAdmin.json.user.role, 'admin');
    const adminToken = okAdmin.json.token as string;

    // Seed customer + driver + order so admin has records to manage
    const cust = await api('/api/auth/register', {
      method: 'POST',
      body: {
        email: 'pelanggan.adm@kamojek.test',
        password: 'CustomerPass!1',
        fullName: '=SUM(A1)', // Test CSV formula neutralization too!
        role: 'customer',
      },
    });
    const custToken = cust.json.token as string;

    const drv = await api('/api/auth/register', {
      method: 'POST',
      body: {
        email: 'driver.adm@kamojek.test',
        password: 'DriverPass!1',
        fullName: 'Driver Admin Test',
        role: 'driver',
        vehicleType: 'motor',
        vehicleModel: 'Honda Beat',
        plateNumber: 'B 7777 ADM',
        city: 'Bandung',
      },
    });
    const drvUserId = drv.json.user.id as string;

    const orderRes = await api('/api/orders', {
      method: 'POST',
      token: custToken,
      body: {
        serviceType: 'motor',
        regionCode: 'jakarta',
        paymentMethod: 'transfer',
        pickup: { name: 'Stasiun Bandung', address: '=HYPERLINK("http://x")', lat: -6.9175, lng: 107.6191 },
        destination: { name: 'Alun-alun Bandung', address: 'Bandung', lat: -6.9218, lng: 107.607 },
      },
    });
    const orderId = orderRes.json.order.id as string;
    const paymentId = orderRes.json.payment.id as string;

    // 2. Admin Overview, Users, Drivers, Applications, Orders, Payments
    assert.equal((await api('/api/admin/overview', { token: adminToken })).status, 200);
    assert.equal((await api('/api/admin/users?role=customer', { token: adminToken })).status, 200);
    const listedDrivers = await api('/api/admin/drivers', { token: adminToken });
    assert.equal(listedDrivers.status, 200);
    assert.ok(
      listedDrivers.json.drivers.some(
        (driver: { full_name: string; verified_by_admin: boolean }) =>
          driver.full_name === 'Driver Admin Test' && !driver.verified_by_admin
      )
    );
    assert.equal((await api('/api/admin/driver-applications', { token: adminToken })).status, 200);

    // Suspend driver -> forces offline & blocks login
    const suspendDrv = await api(`/api/admin/drivers/${drvUserId}`, {
      method: 'PATCH',
      token: adminToken,
      body: { isActive: false },
    });
    assert.equal(suspendDrv.status, 200);
    assert.equal(suspendDrv.json.driver.is_active, false);

    const suspendedLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'driver.adm@kamojek.test', password: 'DriverPass!1' },
    });
    assert.equal(suspendedLogin.status, 401);

    // Admin updates payment manually & updates order status
    const payVerify = await api(`/api/admin/payments/${paymentId}`, {
      method: 'PATCH',
      token: adminToken,
      body: { status: 'dibayar', providerReference: 'BCA-MANUAL-123' },
    });
    assert.equal(payVerify.status, 200);
    assert.equal(payVerify.json.payment.status, 'dibayar');

    const admOrderStatus = await api(`/api/orders/${orderId}/status`, {
      method: 'PATCH',
      token: adminToken,
      body: { status: 'dibatalkan', note: 'Dibatalkan admin tes' },
    });
    assert.equal(admOrderStatus.status, 200);

    // 3. Regional Tariff Save
    const tariffRes = await api('/api/admin/tariffs', {
      method: 'PUT',
      token: adminToken,
      body: {
        regionCode: 'bandung',
        regionName: 'Bandung',
        serviceType: 'motor',
        baseFare: 6500,
        perKmRate: 2600,
        minFare: 10000,
        serviceFee: 1000,
        isActive: true,
      },
    });
    assert.equal(tariffRes.status, 200);

    // 4. Promo CRUD
    const promoCreate = await api('/api/admin/promos', {
      method: 'POST',
      token: adminToken,
      body: {
        code: 'ADMIN25',
        title: 'Promo Admin 25%',
        discountPercent: 25,
        maxDiscount: 10000,
        minOrderAmount: 15000,
        serviceScope: 'semua',
        validUntil: '2099-12-31',
        maxQuota: 50,
        isActive: true,
      },
    });
    assert.equal(promoCreate.status, 201);
    const promoId = promoCreate.json.promo.id as string;

    const promoDel = await api(`/api/admin/promos/${promoId}`, {
      method: 'DELETE',
      token: adminToken,
    });
    assert.equal(promoDel.status, 200);

    // 5. Product CRUD
    const prodCreate = await api('/api/admin/products', {
      method: 'POST',
      token: adminToken,
      body: {
        productType: 'food',
        title: 'Nasi Goreng Spesial',
        category: 'Kuliner',
        description: 'Nasi goreng telur ceplok',
        price: 25000,
        stock: 20,
        isActive: true,
      },
    });
    assert.equal(prodCreate.status, 201);
    const prodId = prodCreate.json.product.id as string;
    assert.equal(
      (await api(`/api/admin/products/${prodId}`, { method: 'DELETE', token: adminToken })).status,
      200
    );

    // 6. Audit logs record admin mutations
    const auditRes = await api('/api/admin/audit-logs', { token: adminToken });
    assert.equal(auditRes.status, 200);
    assert.ok(auditRes.json.logs.length >= 5);

    // 7. Reports JSON & CSV export with formula injection neutralization
    const reportJson = await api('/api/admin/reports?type=orders', { token: adminToken });
    assert.equal(reportJson.status, 200);
    assert.ok(reportJson.json.summary.totalOrders >= 1);

    const reportCsv = await api('/api/admin/reports?type=orders&format=csv', {
      token: adminToken,
      rawText: true,
    });
    assert.equal(reportCsv.status, 200);
    assert.ok(reportCsv.text.includes('Kode Order'));
    assert.equal(reportCsv.text.includes('"=HYPERLINK'), false);
    assert.equal(reportCsv.text.includes("'=HYPERLINK"), true);
  } finally {
    await close();
  }
});

test('Public origins including https://kamoj.web.id are allowed by default CORS config without 403', async () => {
  const defaultCfg = loadConfig();
  assert.equal(defaultCfg.corsOrigins.includes('https://kamoj.web.id'), true);
  assert.equal(defaultCfg.corsOrigins.includes('https://www.kamoj.web.id'), true);

  const dirs = makeTestDirs();
  const repo = new MemoryRepository();
  const app = createApp({
    config: { ...defaultCfg, port: 0, host: '127.0.0.1', dataDir: dirs.dataDir },
    repo,
    storageMode: 'memory',
  });
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    const publicApi = await fetch(`${baseUrl}/api/tariffs`, {
      headers: { Origin: 'https://kamoj.web.id' },
    });
    assert.equal(publicApi.status, 200);
    assert.equal(publicApi.headers.get('access-control-allow-origin'), 'https://kamoj.web.id');

    const preflight = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://www.kamoj.web.id',
        'Access-Control-Request-Method': 'POST',
      },
    });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get('access-control-allow-origin'), 'https://www.kamoj.web.id');

    const publicHealth = await fetch(`${baseUrl}/health`, {
      headers: { Origin: 'https://example-public-checker.id' },
    });
    assert.equal(publicHealth.status, 200);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
    fs.rmSync(dirs.root, { recursive: true, force: true });
  }
});

test('Driver wallet Deposit, webhook idempotency, WD hold/refund/payout, ledger, and RBAC work atomically', async () => {
  const { api, close } = await startTestServer({
    wallet: {
      minDeposit: 10000,
      maxDeposit: 5_000_000,
      minWithdrawal: 20000,
      maxWithdrawal: 5_000_000,
      withdrawFee: 2500,
    },
  });

  try {
    // 1. Register customer, driver, and login admin
    const adminLogin = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'admin@kamojek.test', password: 'AdminStrongTest!99' },
    });
    assert.equal(adminLogin.status, 200);
    const adminToken = adminLogin.json.token as string;

    const custReg = await api('/api/auth/register', {
      method: 'POST',
      body: {
        email: 'cust.wallet@kamojek.test',
        password: 'CustPassword!1',
        fullName: 'Pelanggan Wallet',
        role: 'customer',
      },
    });
    assert.equal(custReg.status, 201);
    const custToken = custReg.json.token as string;

    const drvReg = await api('/api/auth/register', {
      method: 'POST',
      body: {
        email: 'drv.wallet@kamojek.test',
        password: 'DrvPassword!1',
        fullName: 'Driver Wallet',
        role: 'driver',
        vehicleType: 'kurir',
        vehicleModel: 'Honda Vario',
        plateNumber: 'B 9999 WLT',
        city: 'Jakarta',
      },
    });
    assert.equal(drvReg.status, 201);
    const drvToken = drvReg.json.token as string;

    // 2. RBAC checks
    assert.equal((await api('/api/driver/wallet')).status, 401);
    assert.equal((await api('/api/driver/wallet', { token: custToken })).status, 403);
    assert.equal((await api('/api/admin/wallet/summary', { token: drvToken })).status, 403);
    assert.equal((await api('/api/admin/wallet/summary', { token: custToken })).status, 403);

    // 3. Initial wallet balance is 0
    const initial = await api('/api/driver/wallet', { token: drvToken });
    assert.equal(initial.status, 200);
    assert.equal(initial.json.wallet.balance, 0);
    assert.equal(initial.json.wallet.held_balance, 0);
    assert.equal(initial.json.config.withdrawFee, 2500);

    // 4. Deposit below minimum rejected
    const tooSmallDep = await api('/api/driver/wallet/deposits', {
      method: 'POST',
      token: drvToken,
      body: { amount: 5000, method: 'qris' },
    });
    assert.equal(tooSmallDep.status, 400);

    // 5. Create deposit #1 (Rp100.000) & confirm by admin ONCE; double confirm rejected (409)
    const dep1 = await api('/api/driver/wallet/deposits', {
      method: 'POST',
      token: drvToken,
      body: { amount: 100000, method: 'transfer', note: 'Top-up awal' },
    });
    assert.equal(dep1.status, 201);
    assert.equal(dep1.json.deposit.status, 'menunggu');
    const dep1Id = dep1.json.deposit.id as string;

    const confirm1 = await api(`/api/admin/wallet/deposits/${dep1Id}/confirm`, {
      method: 'POST',
      token: adminToken,
      body: { status: 'dibayar', providerReference: 'TRF-001' },
    });
    assert.equal(confirm1.status, 200);
    assert.equal(confirm1.json.wallet.balance, 100000);

    const confirm1Again = await api(`/api/admin/wallet/deposits/${dep1Id}/confirm`, {
      method: 'POST',
      token: adminToken,
      body: { status: 'dibayar', providerReference: 'TRF-001-DUP' },
    });
    assert.equal(confirm1Again.status, 409);

    // Balance still 100.000 (not 200.000)
    assert.equal((await api('/api/driver/wallet', { token: drvToken })).json.wallet.balance, 100000);

    // 6. Deposit #2 via failed status leaves balance unchanged & blocks later confirmation
    const dep2 = await api('/api/driver/wallet/deposits', {
      method: 'POST',
      token: drvToken,
      body: { amount: 50000, method: 'qris' },
    });
    const dep2Id = dep2.json.deposit.id as string;
    const fail2 = await api(`/api/admin/wallet/deposits/${dep2Id}/confirm`, {
      method: 'POST',
      token: adminToken,
      body: { status: 'gagal', note: 'Tidak ada mutasi masuk' },
    });
    assert.equal(fail2.status, 200);
    assert.equal(fail2.json.wallet.balance, 100000);
    assert.equal(
      (
        await api(`/api/admin/wallet/deposits/${dep2Id}/confirm`, {
          method: 'POST',
          token: adminToken,
          body: { status: 'dibayar' },
        })
      ).status,
      409
    );

    // 7. Create deposit #3 (stays menunggu to test pending summary count)
    const dep3 = await api('/api/driver/wallet/deposits', {
      method: 'POST',
      token: drvToken,
      body: { amount: 50000, method: 'gateway' },
    });
    const dep3Ref = dep3.json.deposit.reference_code as string;

    // 8. WD validation: below min & insufficient balance (including fee)
    const tooSmallWd = await api('/api/driver/wallet/withdrawals', {
      method: 'POST',
      token: drvToken,
      body: {
        amount: 10000,
        destinationType: 'bank',
        destinationChannel: 'BCA',
        destinationAccount: '1234567890',
        destinationName: 'Driver Wallet',
      },
    });
    assert.equal(tooSmallWd.status, 400);

    // Balance is 100.000, WD 99.000 + fee 2.500 = 101.500 > 100.000 -> rejected (anti-negative!)
    const overWd = await api('/api/driver/wallet/withdrawals', {
      method: 'POST',
      token: drvToken,
      body: {
        amount: 99000,
        destinationType: 'bank',
        destinationChannel: 'BCA',
        destinationAccount: '1234567890',
        destinationName: 'Driver Wallet',
      },
    });
    assert.equal(overWd.status, 400);
    assert.equal((await api('/api/driver/wallet', { token: drvToken })).json.wallet.balance, 100000);

    // 9. WD #1 (Rp30.000 + fee Rp2.500 = Rp32.500 held) -> reject refunds full Rp32.500
    const wd1 = await api('/api/driver/wallet/withdrawals', {
      method: 'POST',
      token: drvToken,
      body: {
        amount: 30000,
        destinationType: 'ewallet',
        destinationChannel: 'DANA',
        destinationAccount: '081234567890',
        destinationName: 'Driver Wallet',
      },
    });
    assert.equal(wd1.status, 201);
    assert.equal(wd1.json.wallet.balance, 67500);
    assert.equal(wd1.json.wallet.held_balance, 32500);
    const wd1Id = wd1.json.withdrawal.id as string;

    const rejectWd1 = await api(`/api/admin/wallet/withdrawals/${wd1Id}/review`, {
      method: 'POST',
      token: adminToken,
      body: { status: 'ditolak', adminNote: 'Nomor e-wallet tidak cocok' },
    });
    assert.equal(rejectWd1.status, 200);
    assert.equal(rejectWd1.json.wallet.balance, 100000);
    assert.equal(rejectWd1.json.wallet.held_balance, 0);

    // Double reject blocked (409)
    assert.equal(
      (
        await api(`/api/admin/wallet/withdrawals/${wd1Id}/review`, {
          method: 'POST',
          token: adminToken,
          body: { status: 'ditolak' },
        })
      ).status,
      409
    );

    // 10. WD #2 (Rp40.000 + fee Rp2.500 = Rp42.500) -> approve (still held) -> paid (clears hold) -> reject blocked
    const wd2 = await api('/api/driver/wallet/withdrawals', {
      method: 'POST',
      token: drvToken,
      body: {
        amount: 40000,
        destinationType: 'bank',
        destinationChannel: 'BRI',
        destinationAccount: '001122334455',
        destinationName: 'Driver Wallet',
      },
    });
    assert.equal(wd2.status, 201);
    assert.equal(wd2.json.wallet.balance, 57500);
    assert.equal(wd2.json.wallet.held_balance, 42500);
    const wd2Id = wd2.json.withdrawal.id as string;

    const approveWd2 = await api(`/api/admin/wallet/withdrawals/${wd2Id}/review`, {
      method: 'POST',
      token: adminToken,
      body: { status: 'disetujui' },
    });
    assert.equal(approveWd2.status, 200);
    assert.equal(approveWd2.json.wallet.held_balance, 42500);

    // Double approve blocked (409)
    assert.equal(
      (
        await api(`/api/admin/wallet/withdrawals/${wd2Id}/review`, {
          method: 'POST',
          token: adminToken,
          body: { status: 'disetujui' },
        })
      ).status,
      409
    );

    const paidWd2 = await api(`/api/admin/wallet/withdrawals/${wd2Id}/review`, {
      method: 'POST',
      token: adminToken,
      body: { status: 'dibayar', proofReference: 'BRI-OUT-7788' },
    });
    assert.equal(paidWd2.status, 200);
    assert.equal(paidWd2.json.wallet.balance, 57500);
    assert.equal(paidWd2.json.wallet.held_balance, 0);

    // Reject after paid blocked (409)
    assert.equal(
      (
        await api(`/api/admin/wallet/withdrawals/${wd2Id}/review`, {
          method: 'POST',
          token: adminToken,
          body: { status: 'ditolak' },
        })
      ).status,
      409
    );

    // 11. Ledger & admin summary verification (keep dep3Ref used)
    assert.ok(dep3Ref.startsWith('DEP-'));
    const drvFinal = await api('/api/driver/wallet', { token: drvToken });
    assert.equal(drvFinal.json.wallet.balance, 57500);
    assert.equal(drvFinal.json.wallet.held_balance, 0);
    assert.ok(drvFinal.json.ledger.length >= 5);

    const summary = await api('/api/admin/wallet/summary', { token: adminToken });
    assert.equal(summary.status, 200);
    assert.equal(summary.json.summary.totalBalance, 57500);
    assert.equal(summary.json.summary.paidDepositsAmount, 100000);
    assert.equal(summary.json.summary.paidWithdrawalsAmount, 40000);
  } finally {
    await close();
  }
});

test('Wallet deposit webhook enforces secret header and credits balance only once', async () => {
  const dirs = makeTestDirs();
  const repo = new MemoryRepository();
  const secret = 'wallet-webhook-test-secret-key-12345';
  const config = makeTestConfig(dirs, {
    payment: {
      providerName: 'midtrans-test',
      webhookSecret: secret,
      configured: true,
    },
  });

  test('Admin team persists hashed credentials, protects the primary admin, and authenticates created admins', async () => {
    const { repo, api, close } = await startTestServer();
    try {
      const { user: primary } = await repo.createUser({
        email: PRIMARY_SUPER_ADMIN_EMAIL,
        fullName: 'Admin Utama',
        passwordHash: await hashPassword('PrimaryAdminPass!21'),
        role: 'admin',
        adminRole: 'Super Admin',
      });

      assert.equal(
        (await api('/api/admin/team', { method: 'GET' })).status,
        401,
        'team endpoint requires an authenticated admin'
      );
      const primaryLogin = await api('/api/admin/login', {
        method: 'POST',
        body: { email: PRIMARY_SUPER_ADMIN_EMAIL, password: 'PrimaryAdminPass!21' },
      });
      assert.equal(primaryLogin.status, 200);
      assert.equal(primaryLogin.json.user.admin_role, 'Super Admin');
      assert.equal(primaryLogin.json.user.password_hash, undefined);
      const primaryToken = primaryLogin.json.token as string;

      const shortPassword = await api('/api/admin/team', {
        method: 'POST',
        token: primaryToken,
        body: {
          fullName: 'Admin Kedua',
          email: 'admin.kedua@kamojek.test',
          password: 'short',
          adminRole: 'Admin Operasional',
        },
      });
      assert.equal(shortPassword.status, 400);

      const created = await api('/api/admin/team', {
        method: 'POST',
        token: primaryToken,
        body: {
          fullName: 'Admin Kedua',
          email: 'admin.kedua@kamojek.test',
          password: 'NewAdminPass!28',
          adminRole: 'Admin Keuangan',
        },
      });
      assert.equal(created.status, 201);
      assert.equal(created.json.admin.admin_role, 'Admin Keuangan');
      assert.equal(created.json.admin.password_hash, undefined);
      assert.equal(created.json.admin.password, undefined);

      const createdRecord = await repo.findUserByEmail('admin.kedua@kamojek.test');
      assert.ok(createdRecord);
      assert.notEqual(createdRecord.password_hash, 'NewAdminPass!28');
      assert.equal(await verifyPassword('NewAdminPass!28', createdRecord.password_hash), true);

      const secondaryLogin = await api('/api/admin/login', {
        method: 'POST',
        body: { email: createdRecord.email, password: 'NewAdminPass!28' },
      });
      assert.equal(secondaryLogin.status, 200);
      const secondaryToken = secondaryLogin.json.token as string;
      const secondaryTeam = await api('/api/admin/team', { token: secondaryToken });
      assert.equal(secondaryTeam.status, 200);
      assert.equal(secondaryTeam.json.admins.length, 3);

      const deniedCreation = await api('/api/admin/team', {
        method: 'POST',
        token: secondaryToken,
        body: {
          fullName: 'Admin Ketiga',
          email: 'admin.ketiga@kamojek.test',
          password: 'AnotherAdminPass!29',
          adminRole: 'Admin Support',
        },
      });
      assert.equal(deniedCreation.status, 403);

      const primaryRoleChange = await api(`/api/admin/team/${primary.id}`, {
        method: 'PATCH',
        token: primaryToken,
        body: { adminRole: 'Admin Support' },
      });
      assert.equal(primaryRoleChange.status, 403);

      const disabled = await api(`/api/admin/team/${createdRecord.id}`, {
        method: 'PATCH',
        token: primaryToken,
        body: { isActive: false },
      });
      assert.equal(disabled.status, 200);
      assert.equal(
        (await api('/api/admin/login', {
          method: 'POST',
          body: { email: createdRecord.email, password: 'NewAdminPass!28' },
        })).status,
        401
      );
    } finally {
      await close();
    }
  });

  test('Environment admin seeding is idempotent and supports both admin slots plus legacy fallback', async () => {
    const repo = new MemoryRepository();
    const env = {
      ADMIN1_EMAIL: PRIMARY_SUPER_ADMIN_EMAIL,
      ADMIN1_PASSWORD: 'PrimaryEnvPass!45',
      ADMIN2_EMAIL: 'jasadesainerkamoj@gmail.com',
      ADMIN2_PASSWORD: 'SecondaryEnvPass!46',
    };

    await syncConfiguredEnvAdmins(repo, env);
    const firstAdmin = await repo.findUserByEmail(PRIMARY_SUPER_ADMIN_EMAIL);
    const secondAdmin = await repo.findUserByEmail('jasadesainerkamoj@gmail.com');
    assert.ok(firstAdmin);
    assert.ok(secondAdmin);
    assert.equal(firstAdmin.admin_role, 'Super Admin');
    assert.equal(await verifyPassword('PrimaryEnvPass!45', firstAdmin.password_hash), true);
    assert.equal(await verifyPassword('SecondaryEnvPass!46', secondAdmin.password_hash), true);
    assert.equal((await repo.listAdmins()).length, 2);

    await syncConfiguredEnvAdmins(repo, env);
    assert.equal((await repo.listAdmins()).length, 2);

    const rotatedEnv = { ...env, ADMIN1_PASSWORD: 'RotatedEnvPass!47' };
    await syncConfiguredEnvAdmins(repo, rotatedEnv);
    const rotatedAdmin = await repo.findUserByEmail(PRIMARY_SUPER_ADMIN_EMAIL);
    assert.ok(rotatedAdmin);
    assert.equal(await verifyPassword('RotatedEnvPass!47', rotatedAdmin.password_hash), true);

    const legacyRepo = new MemoryRepository();
    await syncConfiguredEnvAdmins(legacyRepo, {
      ADMIN_EMAIL: 'legacy.admin@kamojek.test',
      ADMIN_PASSWORD: 'LegacyEnvPass!48',
    });
    const legacyAdmin = await legacyRepo.findUserByEmail('legacy.admin@kamojek.test');
    assert.ok(legacyAdmin);
    assert.equal(legacyAdmin.admin_role, 'Super Admin');

    const { repo: loginRepo, api, close } = await startTestServer();
    try {
      await syncConfiguredEnvAdmins(loginRepo, env);
      for (const [email, password] of [
        [PRIMARY_SUPER_ADMIN_EMAIL, env.ADMIN1_PASSWORD],
        [env.ADMIN2_EMAIL, env.ADMIN2_PASSWORD],
      ]) {
        const login = await api('/api/admin/login', {
          method: 'POST',
          body: { email, password },
        });
        assert.equal(login.status, 200);
        assert.equal(login.json.user.email, email);
        assert.equal(login.json.user.role, 'admin');
        assert.equal('password_hash' in login.json.user, false);
      }
    } finally {
      await close();
    }
  });
  const app = createApp({
    config,
    repo,
    storageMode: 'memory',
    // Dokumen tes berupa PNG 1x1: OCR asli menolaknya (422, benar di
    // produksi). Tes alur pendaftaran memakai verifier lolos; penolakan
    // OCR diuji terpisah lewat bahan dokumen nyata.
    verifyDocuments: async () => ({
      ok: true,
      reasons: [],
      engineError: false,
      details: {},
    }),
  });
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    const drvReg = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'drv.wh@kamojek.test',
        password: 'DrvPassword!1',
        fullName: 'Driver Webhook',
        role: 'driver',
        vehicleType: 'motor',
        vehicleModel: 'Yamaha NMAX',
        plateNumber: 'B 8888 WHK',
        city: 'Jakarta',
      }),
    });
    const drvData = (await drvReg.json()) as { token: string };

    const depRes = await fetch(`${baseUrl}/api/driver/wallet/deposits`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${drvData.token}`,
      },
      body: JSON.stringify({ amount: 75000, method: 'gateway' }),
    });
    const depData = (await depRes.json()) as { deposit: { reference_code: string } };
    const refCode = depData.deposit.reference_code;

    // Missing / wrong secret -> 401
    const unauth = await fetch(`${baseUrl}/api/webhooks/wallet-deposit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-webhook-secret': 'wrong-secret' },
      body: JSON.stringify({ referenceCode: refCode, transactionStatus: 'settlement' }),
    });
    assert.equal(unauth.status, 401);

    // Valid secret -> credits Rp75.000
    const ok1 = await fetch(`${baseUrl}/api/webhooks/wallet-deposit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-webhook-secret': secret },
      body: JSON.stringify({
        referenceCode: refCode,
        transactionStatus: 'settlement',
        providerReference: 'MID-DEP-99',
      }),
    });
    assert.equal(ok1.status, 200);
    const ok1Data = (await ok1.json()) as { wallet: { balance: number } };
    assert.equal(ok1Data.wallet.balance, 75000);

    // Duplicate webhook -> 200 idempotent, balance NOT doubled
    const ok2 = await fetch(`${baseUrl}/api/webhooks/wallet-deposit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-webhook-secret': secret },
      body: JSON.stringify({
        referenceCode: refCode,
        transactionStatus: 'paid',
        providerReference: 'MID-DEP-99',
      }),
    });
    assert.equal(ok2.status, 200);
    const ok2Data = (await ok2.json()) as { idempotent?: boolean };
    assert.equal(ok2Data.idempotent, true);

    const wRes = await fetch(`${baseUrl}/api/driver/wallet`, {
      headers: { Authorization: `Bearer ${drvData.token}` },
    });
    const wData = (await wRes.json()) as { wallet: { balance: number } };
    assert.equal(wData.wallet.balance, 75000);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
    fs.rmSync(dirs.root, { recursive: true, force: true });
  }
});


import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  getAdminSetupTokenFromEnv,
  getServerAdminSecretFromEnv,
  hashSecret,
  isSafeMediaUrl,
  purgeDemoRecordsIfRequested,
  sanitizeOrderForClient,
  signSessionToken,
  validateNewAdminPassword,
  verifySecret,
  verifySessionToken,
  type StoreDatabase,
} from './store';
import type { Order } from '../src/types/store';

describe('server security helpers', () => {
  it('rejects http:// URLs, enforces 700KB data URL limit, and allows https:// and local assets', () => {
    assert.equal(isSafeMediaUrl('http://example.com/banner.jpg'), false);
    assert.equal(isSafeMediaUrl('javascript:alert(1)'), false);
    assert.equal(isSafeMediaUrl('data:text/html;base64,PHNjcmlwdD4='), false);
    assert.equal(isSafeMediaUrl('https://cdn.example.com/banner.webp'), true);
    assert.equal(isSafeMediaUrl('/src/assets/images/demo.jpg'), true);
    assert.equal(isSafeMediaUrl('/assets/demo.png'), true);
    assert.equal(isSafeMediaUrl('data:image/png;base64,iVBORw0KGgo='), true);

    const oversizedDataUrl = `data:image/jpeg;base64,${'A'.repeat(700_005)}`;
    assert.equal(isSafeMediaUrl(oversizedDataUrl), false);
  });

  it('hashes and verifies secrets asynchronously with scrypt', async () => {
    const hash = await hashSecret('StrongPass#2026');
    assert.ok(hash.includes(':'));
    assert.equal(await verifySecret('StrongPass#2026', hash), true);
    assert.equal(await verifySecret('WrongPassword', hash), false);
  });

  it('only accepts ADMIN_PASSCODE with length >= 10 and ignores DB password env vars', () => {
    const prevAdmin = process.env.ADMIN_PASSCODE;
    const prevPgPass = process.env.PGPASSWORD;
    const prevDbPass = process.env.DB_PASSWORD;
    const prevDbUrl = process.env.DATABASE_URL;

    try {
      delete process.env.ADMIN_PASSCODE;
      process.env.PGPASSWORD = 'super-secret-db-password';
      process.env.DB_PASSWORD = 'another-db-password';
      process.env.DATABASE_URL = 'postgresql://user:dbsecret123456@localhost:5432/shop';
      assert.equal(getServerAdminSecretFromEnv(), null);

      process.env.ADMIN_PASSCODE = 'short9999'; // 9 chars
      assert.equal(getServerAdminSecretFromEnv(), null);

      process.env.ADMIN_PASSCODE = 'Admin1224#Ok'; // 12 chars (>=10)
      assert.equal(getServerAdminSecretFromEnv(), 'Admin1224#Ok');
    } finally {
      if (prevAdmin === undefined) delete process.env.ADMIN_PASSCODE;
      else process.env.ADMIN_PASSCODE = prevAdmin;
      if (prevPgPass === undefined) delete process.env.PGPASSWORD;
      else process.env.PGPASSWORD = prevPgPass;
      if (prevDbPass === undefined) delete process.env.DB_PASSWORD;
      else process.env.DB_PASSWORD = prevDbPass;
      if (prevDbUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = prevDbUrl;
    }
  });

  it('requires ADMIN_SETUP_TOKEN to be at least 24 characters', () => {
    const prevSetup = process.env.ADMIN_SETUP_TOKEN;
    try {
      delete process.env.ADMIN_SETUP_TOKEN;
      assert.equal(getAdminSetupTokenFromEnv(), null);

      process.env.ADMIN_SETUP_TOKEN = 'too-short-token-123';
      assert.equal(getAdminSetupTokenFromEnv(), null);

      process.env.ADMIN_SETUP_TOKEN = 'SetupToken_2026_SecureRandom_998877';
      assert.equal(getAdminSetupTokenFromEnv(), 'SetupToken_2026_SecureRandom_998877');
    } finally {
      if (prevSetup === undefined) delete process.env.ADMIN_SETUP_TOKEN;
      else process.env.ADMIN_SETUP_TOKEN = prevSetup;
    }
  });

  it('enforces 12-128 char admin password policy and blocks weak or unchanged passwords', () => {
    assert.equal(validateNewAdminPassword('short123').ok, false);
    assert.equal(validateNewAdminPassword('aaaaaaaaaaaa').ok, false);
    assert.equal(validateNewAdminPassword('MySecret123456!').ok, false);
    assert.equal(validateNewAdminPassword('SuperAdminPass#2026').ok, false);
    assert.equal(validateNewAdminPassword('MyAvaTechStore#99').ok, false);
    assert.equal(
      validateNewAdminPassword('ValidKey#90817263', 'ValidKey#90817263').ok,
      false
    );
    assert.equal(
      validateNewAdminPassword('ValidKey#90817263', 'OldKey#10293847').ok,
      true
    );
  });

  it('signs and verifies session tokens with admin version claim', () => {
    const token = signSessionToken({ sub: 'admin-root', role: 'admin', ver: 3 }, 1);
    const verified = verifySessionToken(token);
    assert.ok(verified);
    assert.equal(verified.role, 'admin');
    assert.equal(verified.ver, 3);

    // Tampered token is rejected
    const tampered = `${token.slice(0, -2)}xx`;
    assert.equal(verifySessionToken(tampered), null);
  });

  it('strips orderToken from client-facing order payloads', () => {
    const sampleOrder: Order = {
      id: 'ord-1',
      orderNumber: 'AVA-140510',
      userId: null,
      customerName: 'علی',
      customerPhone: '09121112233',
      shippingAddress: {
        fullName: 'علی',
        phone: '09121112233',
        city: 'تهران',
        address: 'خیابان ولیعصر پلاک ۱۰',
        postalCode: '1511934512',
      },
      items: [],
      paymentMethod: 'cash',
      paymentGateway: 'zarinpal',
      paymentStatus: 'pending',
      shippingStatus: 'registered',
      trackingCode: '',
      refId: '',
      subtotalOriginal: 1_000_000,
      productDiscountTotal: 0,
      couponDiscount: 0,
      finalPayable: 1_000_000,
      smsSent: false,
      isSandbox: true,
      orderToken: 'secret-token-value',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const sanitized = sanitizeOrderForClient(sampleOrder);
    assert.equal('orderToken' in sanitized, false);
    assert.equal(sanitized.isSandbox, true);
    assert.equal(sanitized.orderNumber, 'AVA-140510');
  });

  it('purges only known demo records when PURGE_DEMO_DATA=true without removing real records', () => {
    const prevPurge = process.env.PURGE_DEMO_DATA;
    try {
      process.env.PURGE_DEMO_DATA = 'true';
      const mockDb = {
        products: [],
        categories: [],
        reviews: [
          { id: 'rev-1', productId: 'p1', userId: 'usr-demo-1', userName: 'دمو', rating: 5, comment: 'ok', createdAt: '' },
          { id: 'rev-real-99', productId: 'p1', userId: 'user-real-1', userName: 'واقعی', rating: 5, comment: 'عالی', createdAt: '' },
        ],
        users: [
          { id: 'usr-demo-1', fullName: 'دمو', phone: '09121112233', email: '', city: '', address: '', postalCode: '', role: 'customer', active: true, createdAt: '' },
          { id: 'user-real-1', fullName: 'کاربر واقعی', phone: '09129998877', email: '', city: '', address: '', postalCode: '', role: 'customer', active: true, createdAt: '' },
        ],
        orders: [],
        coupons: [{ id: 'cp-1', code: 'AVA10', type: 'percent', value: 10, minOrderAmount: 0, active: true, usageCount: 0, description: '' }],
        siteConfig: {} as StoreDatabase['siteConfig'],
        storeSettings: {} as StoreDatabase['storeSettings'],
        integrations: {} as StoreDatabase['integrations'],
        smsLogs: [{ id: 'sms-boot-1', phone: '09121112233', type: 'order_confirmed', mode: 'sandbox', message: '', createdAt: '' }],
        adminPasswordHash: null,
        orderSequence: 140512,
        adminTokenVersion: 1,
      } as StoreDatabase;

      const changed = purgeDemoRecordsIfRequested(mockDb);
      assert.equal(changed, true);
      assert.equal(mockDb.users.length, 1);
      assert.equal(mockDb.users[0].id, 'user-real-1');
      assert.equal(mockDb.reviews.length, 1);
      assert.equal(mockDb.reviews[0].id, 'rev-real-99');
      assert.equal(mockDb.coupons.length, 0);
      assert.equal(mockDb.smsLogs.length, 0);
      assert.equal(mockDb.orderSequence, 140512);
    } finally {
      if (prevPurge === undefined) delete process.env.PURGE_DEMO_DATA;
      else process.env.PURGE_DEMO_DATA = prevPurge;
    }
  });
});

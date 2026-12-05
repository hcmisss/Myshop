import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  CategoryItem,
  Coupon,
  IntegrationsConfig,
  Order,
  Product,
  ProductReview,
  SiteConfig,
  SmsLogEntry,
  StoreSettings,
  UserAccount,
} from '../src/types/store';
import {
  DEFAULT_COUPONS,
  DEFAULT_INTEGRATIONS,
  DEFAULT_ORDERS,
  DEFAULT_PRODUCTS,
  DEFAULT_REVIEWS,
  DEFAULT_SITE_CONFIG,
  DEFAULT_SMS_LOGS,
  DEFAULT_USERS,
} from './defaultData';
import { normalizeAppearance } from '../src/utils/appearance';
import { DEFAULT_CATEGORIES, DEFAULT_STORE_SETTINGS } from '../src/utils/adminHelpers';

export interface StoreDatabase {
  products: Product[];
  categories: CategoryItem[];
  reviews: ProductReview[];
  users: (UserAccount & { passwordHash?: string })[];
  orders: Order[];
  coupons: Coupon[];
  siteConfig: SiteConfig;
  storeSettings: StoreSettings;
  integrations: IntegrationsConfig;
  smsLogs: SmsLogEntry[];
  adminPasswordHash: string | null;
}

interface OtpRecord {
  phone: string;
  codeHash: string;
  expiresAt: number;
  attempts: number;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DATA_FILE = path.join(DATA_DIR, 'store.json');

const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const otpStore = new Map<string, OtpRecord>();

function createInitialDb(): StoreDatabase {
  return {
    products: structuredClone(DEFAULT_PRODUCTS),
    categories: structuredClone(DEFAULT_CATEGORIES),
    reviews: structuredClone(DEFAULT_REVIEWS),
    users: structuredClone(DEFAULT_USERS),
    orders: structuredClone(DEFAULT_ORDERS),
    coupons: structuredClone(DEFAULT_COUPONS),
    siteConfig: structuredClone(DEFAULT_SITE_CONFIG),
    storeSettings: structuredClone(DEFAULT_STORE_SETTINGS),
    integrations: structuredClone(DEFAULT_INTEGRATIONS),
    smsLogs: structuredClone(DEFAULT_SMS_LOGS),
    adminPasswordHash: null,
  };
}

let cachedDb: StoreDatabase | null = null;

export function getDb(): StoreDatabase {
  if (cachedDb) return cachedDb;
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<StoreDatabase>;
      const initial = createInitialDb();
      cachedDb = {
        products: Array.isArray(parsed.products) ? parsed.products : initial.products,
        categories:
          Array.isArray(parsed.categories) && parsed.categories.length > 0
            ? parsed.categories
            : initial.categories,
        reviews: Array.isArray(parsed.reviews) ? parsed.reviews : initial.reviews,
        users: Array.isArray(parsed.users) ? parsed.users : initial.users,
        orders: Array.isArray(parsed.orders) ? parsed.orders : initial.orders,
        coupons: Array.isArray(parsed.coupons) ? parsed.coupons : initial.coupons,
        siteConfig: parsed.siteConfig
          ? {
              ...initial.siteConfig,
              ...parsed.siteConfig,
              appearance: normalizeAppearance(parsed.siteConfig.appearance),
            }
          : initial.siteConfig,
        storeSettings: parsed.storeSettings
          ? { ...initial.storeSettings, ...parsed.storeSettings }
          : initial.storeSettings,
        integrations: parsed.integrations
          ? { ...initial.integrations, ...parsed.integrations }
          : initial.integrations,
        smsLogs: Array.isArray(parsed.smsLogs) ? parsed.smsLogs : initial.smsLogs,
        adminPasswordHash:
          typeof parsed.adminPasswordHash === 'string' ? parsed.adminPasswordHash : null,
      };
      return cachedDb;
    }
  } catch {
    // Fall back to fresh initial store if disk JSON is unreadable
  }
  cachedDb = createInitialDb();
  persistDb();
  return cachedDb;
}

export function persistDb(): void {
  if (!cachedDb) return;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmpFile = `${DATA_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(cachedDb, null, 2), 'utf-8');
    fs.renameSync(tmpFile, DATA_FILE);
  } catch (err) {
    console.error('Failed to persist store database:', err);
  }
}

export function hashSecret(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifySecret(plain: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(plain, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export interface SessionPayload {
  sub: string;
  role: 'customer' | 'admin';
  phone?: string;
  exp: number;
}

export function signSessionToken(payload: Omit<SessionPayload, 'exp'>, ttlHours = 24): string {
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Date.now() + ttlHours * 60 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | undefined): SessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as SessionPayload;
    if (!parsed.exp || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function createOtpForPhone(phone: string): { code: string; expiresInSeconds: number } {
  const code = String(crypto.randomInt(100000, 999999));
  const codeHash = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(`${phone}:${code}`)
    .digest('hex');
  otpStore.set(phone, {
    phone,
    codeHash,
    expiresAt: Date.now() + 5 * 60 * 1000,
    attempts: 0,
  });
  return { code, expiresInSeconds: 300 };
}

export function verifyOtpForPhone(phone: string, code: string): { ok: boolean; error?: string } {
  const rec = otpStore.get(phone);
  if (!rec) {
    return { ok: false, error: 'کد تایید منقضی شده یا درخواست نشده است.' };
  }
  if (Date.now() > rec.expiresAt) {
    otpStore.delete(phone);
    return { ok: false, error: 'مهلت استفاده از کد تایید به پایان رسیده است.' };
  }
  if (rec.attempts >= 5) {
    otpStore.delete(phone);
    return { ok: false, error: 'تعداد تلاش‌های ناموفق بیش از حد مجاز است. مجدداً کد بگیرید.' };
  }
  rec.attempts += 1;
  const candidateHash = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(`${phone}:${code.trim()}`)
    .digest('hex');

  const a = Buffer.from(rec.codeHash, 'hex');
  const b = Buffer.from(candidateHash, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, error: 'کد تایید وارد شده نادرست است.' };
  }
  otpStore.delete(phone);
  return { ok: true };
}

export function sanitizeUser(user: UserAccount & { passwordHash?: string }): UserAccount {
  const { passwordHash: _removed, ...safe } = user;
  return safe;
}

export function isSafeMediaUrl(url: string): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (trimmed.startsWith('/src/assets/') || trimmed.startsWith('/assets/')) return true;
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed) && trimmed.length <= 3_500_000) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function getEnvIntegrationFlags() {
  return {
    zarinpal: Boolean(process.env.ZARINPAL_MERCHANT_ID?.trim()),
    snapppay: Boolean(
      process.env.SNAPPPAY_CLIENT_ID?.trim() && process.env.SNAPPPAY_CLIENT_SECRET?.trim()
    ),
    torob: Boolean(process.env.TOROB_API_TOKEN?.trim()),
    sms: Boolean(process.env.SMS_API_KEY?.trim()),
  };
}

export function recordSmsDispatch(entry: Omit<SmsLogEntry, 'id' | 'createdAt' | 'mode'>): SmsLogEntry {
  const db = getDb();
  const smsLive = Boolean(process.env.SMS_API_KEY?.trim());
  const fullEntry: SmsLogEntry = {
    ...entry,
    id: `sms-${Date.now()}-${crypto.randomInt(100, 999)}`,
    mode: smsLive ? 'live' : 'sandbox',
    createdAt: new Date().toISOString(),
  };
  db.smsLogs = [fullEntry, ...db.smsLogs].slice(0, 60);
  persistDb();
  return fullEntry;
}

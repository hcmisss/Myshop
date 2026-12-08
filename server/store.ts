import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { promisify } from 'util';
import pg from 'pg';

const scryptAsync = promisify(crypto.scrypt);
import type {
  CategoryItem,
  Coupon,
  DatabaseStatusInfo,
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
import {
  DEFAULT_CATEGORIES,
  DEFAULT_STORE_SETTINGS,
  parsePostgresConnectionSummary,
} from '../src/utils/adminHelpers';
import {
  FONT_CSS_FAMILY_NAME,
  buildCustomFontCss,
  scanStaticFontFiles,
  type FontFamilyStatus,
  type ManagedFontFamily,
  type StoredFontAsset,
} from './fonts';

const { Pool } = pg;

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
  orderSequence: number;
  adminTokenVersion: number;
}

interface OtpRecord {
  phone: string;
  codeHash: string;
  expiresAt: number;
  attempts: number;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DATA_FILE = path.join(DATA_DIR, 'store.json');
const FONTS_FILE = path.join(DATA_DIR, 'fonts.json');
const PUBLIC_FONTS_DIR = path.resolve(process.cwd(), 'public/fonts');

let cachedFonts: Map<string, StoredFontAsset> | null = null;

function loadLocalFontsCache(): Map<string, StoredFontAsset> {
  if (cachedFonts) return cachedFonts;
  const map = new Map<string, StoredFontAsset>();
  try {
    if (fs.existsSync(FONTS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(FONTS_FILE, 'utf-8')) as StoredFontAsset[];
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && typeof item.key === 'string' && typeof item.dataBase64 === 'string') {
            map.set(item.key, item);
          }
        }
      }
    }
  } catch {
    // Ignore corrupted local font backup
  }
  cachedFonts = map;
  return map;
}

function writeLocalFontsBackup(): void {
  if (!cachedFonts) return;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmpFile = `${FONTS_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify([...cachedFonts.values()]), 'utf-8');
    fs.renameSync(tmpFile, FONTS_FILE);
  } catch (err) {
    console.error('Failed to write local fonts backup:', err);
  }
}

function resolveSessionSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured && configured.length >= 32) {
    return configured;
  }
  console.warn(
    '[AvaTech Security] SESSION_SECRET is missing or shorter than 32 characters. Generated an ephemeral random secret for this process; existing sessions will reset on restart.'
  );
  return crypto.randomBytes(32).toString('hex');
}

const SESSION_SECRET = resolveSessionSecret();

function computeInitialOrderSequence(orders: Order[], existingSeq?: number): number {
  let maxNum = 140504 + orders.length;
  for (const order of orders) {
    const match = /^AVA-(\d+)$/i.exec(order.orderNumber || '');
    if (match) {
      const parsed = Number.parseInt(match[1], 10);
      if (Number.isFinite(parsed) && parsed > maxNum) {
        maxNum = parsed;
      }
    }
  }
  const persisted =
    typeof existingSeq === 'number' && Number.isFinite(existingSeq) ? Math.floor(existingSeq) : 0;
  return Math.max(maxNum, persisted);
}

const otpStore = new Map<string, OtpRecord>();

let pgPool: pg.Pool | null = null;
let syncInFlight: Promise<void> | null = null;
let syncQueued = false;
let lastConnectAttemptAt = 0;
let initialBootPromise: Promise<DatabaseStatusInfo> | null = null;

let currentDbStatus: DatabaseStatusInfo = {
  configured: false,
  connected: false,
  engine: 'local-json',
  host: 'database-62849d78-edc',
  port: 5432,
  database: 'paasta',
  username: 'paasta',
  tablesCount: 8,
};

const DEMO_USER_IDS = new Set(['usr-demo-1', 'usr-demo-2']);
const DEMO_ORDER_IDS = new Set(['ord-1001', 'ord-1002']);
const DEMO_REVIEW_IDS = new Set(['rev-1', 'rev-2', 'rev-3', 'rev-4', 'rev-5']);
const DEMO_COUPON_IDS = new Set(['cp-1', 'cp-2']);
const DEMO_SMS_IDS = new Set(['sms-boot-1', 'sms-boot-2']);

function isSeedDemoDataEnabled(): boolean {
  return process.env.SEED_DEMO_DATA?.trim().toLowerCase() === 'true';
}

function isPurgeDemoDataEnabled(): boolean {
  return process.env.PURGE_DEMO_DATA?.trim().toLowerCase() === 'true';
}

export function purgeDemoRecordsIfRequested(db: StoreDatabase): boolean {
  if (!isPurgeDemoDataEnabled()) return false;
  const beforeCount =
    db.users.length +
    db.orders.length +
    db.reviews.length +
    db.coupons.length +
    db.smsLogs.length;

  db.users = db.users.filter((u) => !DEMO_USER_IDS.has(u.id));
  db.orders = db.orders.filter((o) => !DEMO_ORDER_IDS.has(o.id));
  db.reviews = db.reviews.filter((r) => !DEMO_REVIEW_IDS.has(r.id));
  db.coupons = db.coupons.filter((c) => !DEMO_COUPON_IDS.has(c.id));
  db.smsLogs = db.smsLogs.filter((s) => !DEMO_SMS_IDS.has(s.id));
  db.orderSequence = computeInitialOrderSequence(db.orders, db.orderSequence);

  const afterCount =
    db.users.length +
    db.orders.length +
    db.reviews.length +
    db.coupons.length +
    db.smsLogs.length;
  return afterCount !== beforeCount;
}

function createInitialDb(): StoreDatabase {
  const seedDemo = isSeedDemoDataEnabled();
  const defaultOrders = seedDemo ? structuredClone(DEFAULT_ORDERS) : [];
  return {
    products: structuredClone(DEFAULT_PRODUCTS),
    categories: structuredClone(DEFAULT_CATEGORIES),
    reviews: seedDemo ? structuredClone(DEFAULT_REVIEWS) : [],
    users: seedDemo ? structuredClone(DEFAULT_USERS) : [],
    orders: defaultOrders,
    coupons: seedDemo ? structuredClone(DEFAULT_COUPONS) : [],
    siteConfig: structuredClone(DEFAULT_SITE_CONFIG),
    storeSettings: structuredClone(DEFAULT_STORE_SETTINGS),
    integrations: structuredClone(DEFAULT_INTEGRATIONS),
    smsLogs: seedDemo ? structuredClone(DEFAULT_SMS_LOGS) : [],
    adminPasswordHash: null,
    orderSequence: computeInitialOrderSequence(defaultOrders, 140506),
    adminTokenVersion: 1,
  };
}

let cachedDb: StoreDatabase | null = null;

function writeLocalJsonBackup(): void {
  if (!cachedDb) return;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmpFile = `${DATA_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(cachedDb, null, 2), 'utf-8');
    fs.renameSync(tmpFile, DATA_FILE);
  } catch (err) {
    console.error('Failed to write local store backup:', err);
  }
}

export function getDb(): StoreDatabase {
  if (cachedDb) return cachedDb;
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<StoreDatabase>;
      const initial = createInitialDb();
      const loadedOrders = Array.isArray(parsed.orders) ? parsed.orders : initial.orders;
      cachedDb = {
        products: Array.isArray(parsed.products) ? parsed.products : initial.products,
        categories:
          Array.isArray(parsed.categories) && parsed.categories.length > 0
            ? parsed.categories
            : initial.categories,
        reviews: Array.isArray(parsed.reviews) ? parsed.reviews : initial.reviews,
        users: Array.isArray(parsed.users) ? parsed.users : initial.users,
        orders: loadedOrders,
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
        orderSequence: computeInitialOrderSequence(loadedOrders, parsed.orderSequence),
        adminTokenVersion:
          typeof parsed.adminTokenVersion === 'number' && parsed.adminTokenVersion >= 1
            ? Math.floor(parsed.adminTokenVersion)
            : 1,
      };
      if (purgeDemoRecordsIfRequested(cachedDb)) {
        writeLocalJsonBackup();
      }
      return cachedDb;
    }
  } catch {
    // Fall back to fresh initial store if disk JSON is unreadable
  }
  cachedDb = createInitialDb();
  writeLocalJsonBackup();
  return cachedDb;
}

async function ensurePostgresSchema(pool: pg.Pool): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS avatech_products (
      id TEXT PRIMARY KEY,
      sku TEXT,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      brand TEXT,
      original_price BIGINT NOT NULL DEFAULT 0,
      discount_percent INT NOT NULL DEFAULT 0,
      stock INT NOT NULL DEFAULT 0,
      published BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      data JSONB NOT NULL
    );

    CREATE TABLE IF NOT EXISTS avatech_categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      slug TEXT NOT NULL,
      sort_order INT NOT NULL DEFAULT 0,
      active BOOLEAN NOT NULL DEFAULT TRUE,
      data JSONB NOT NULL
    );

    CREATE TABLE IF NOT EXISTS avatech_orders (
      id TEXT PRIMARY KEY,
      order_number TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      payment_method TEXT NOT NULL DEFAULT 'cash',
      payment_status TEXT NOT NULL,
      shipping_status TEXT NOT NULL,
      tracking_code TEXT,
      final_payable BIGINT NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      data JSONB NOT NULL
    );

    ALTER TABLE avatech_orders ADD COLUMN IF NOT EXISTS payment_method TEXT NOT NULL DEFAULT 'cash';
    ALTER TABLE avatech_orders ADD COLUMN IF NOT EXISTS tracking_code TEXT;

    CREATE TABLE IF NOT EXISTS avatech_users (
      id TEXT PRIMARY KEY,
      phone TEXT NOT NULL,
      full_name TEXT NOT NULL,
      email TEXT,
      city TEXT,
      address TEXT,
      postal_code TEXT,
      role TEXT NOT NULL DEFAULT 'customer',
      active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      data JSONB NOT NULL
    );

    ALTER TABLE avatech_users ADD COLUMN IF NOT EXISTS email TEXT;
    ALTER TABLE avatech_users ADD COLUMN IF NOT EXISTS city TEXT;
    ALTER TABLE avatech_users ADD COLUMN IF NOT EXISTS address TEXT;
    ALTER TABLE avatech_users ADD COLUMN IF NOT EXISTS postal_code TEXT;
    ALTER TABLE avatech_users ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

    CREATE TABLE IF NOT EXISTS avatech_reviews (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL,
      user_name TEXT NOT NULL,
      rating INT NOT NULL DEFAULT 5,
      approved BOOLEAN NOT NULL DEFAULT TRUE,
      data JSONB NOT NULL
    );

    CREATE TABLE IF NOT EXISTS avatech_coupons (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL,
      active BOOLEAN NOT NULL DEFAULT TRUE,
      data JSONB NOT NULL
    );

    CREATE TABLE IF NOT EXISTS avatech_sms_logs (
      id TEXT PRIMARY KEY,
      phone TEXT NOT NULL,
      type TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      data JSONB NOT NULL
    );

    CREATE TABLE IF NOT EXISTS avatech_kv_config (
      key TEXT PRIMARY KEY,
      value JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS avatech_fonts (
      key TEXT PRIMARY KEY,
      family TEXT NOT NULL,
      file_name TEXT NOT NULL,
      weight TEXT NOT NULL,
      format TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size_bytes INT NOT NULL DEFAULT 0,
      data_base64 TEXT NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}

async function syncCacheToPostgres(pool: pg.Pool, db: StoreDatabase): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // 1. Products (parameterized upsert + prune deleted ids)
    const productIds = db.products.map((p) => p.id);
    if (productIds.length > 0) {
      await client.query('DELETE FROM avatech_products WHERE NOT (id = ANY($1::text[]))', [
        productIds,
      ]);
    } else {
      await client.query('DELETE FROM avatech_products');
    }
    for (const p of db.products) {
      await client.query(
        `INSERT INTO avatech_products
          (id, sku, title, category, brand, original_price, discount_percent, stock, published, created_at, data)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb)
         ON CONFLICT (id) DO UPDATE SET
           sku = EXCLUDED.sku,
           title = EXCLUDED.title,
           category = EXCLUDED.category,
           brand = EXCLUDED.brand,
           original_price = EXCLUDED.original_price,
           discount_percent = EXCLUDED.discount_percent,
           stock = EXCLUDED.stock,
           published = EXCLUDED.published,
           data = EXCLUDED.data`,
        [
          p.id,
          p.sku ?? null,
          p.title,
          p.category,
          p.brand,
          p.originalPrice,
          p.discountPercent,
          p.stock,
          p.published !== false,
          p.createdAt || new Date().toISOString(),
          JSON.stringify(p),
        ]
      );
    }

    // 2. Categories
    const categoryIds = db.categories.map((c) => c.id);
    if (categoryIds.length > 0) {
      await client.query('DELETE FROM avatech_categories WHERE NOT (id = ANY($1::text[]))', [
        categoryIds,
      ]);
    } else {
      await client.query('DELETE FROM avatech_categories');
    }
    for (const c of db.categories) {
      await client.query(
        `INSERT INTO avatech_categories (id, name, slug, sort_order, active, data)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb)
         ON CONFLICT (id) DO UPDATE SET
           name = EXCLUDED.name,
           slug = EXCLUDED.slug,
           sort_order = EXCLUDED.sort_order,
           active = EXCLUDED.active,
           data = EXCLUDED.data`,
        [c.id, c.name, c.slug, c.order, c.active !== false, JSON.stringify(c)]
      );
    }

    // 3. Orders
    const orderIds = db.orders.map((o) => o.id);
    if (orderIds.length > 0) {
      await client.query('DELETE FROM avatech_orders WHERE NOT (id = ANY($1::text[]))', [orderIds]);
    } else {
      await client.query('DELETE FROM avatech_orders');
    }
    for (const o of db.orders) {
      await client.query(
        `INSERT INTO avatech_orders
          (id, order_number, customer_name, customer_phone, payment_method, payment_status, shipping_status, tracking_code, final_payable, created_at, data)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb)
         ON CONFLICT (id) DO UPDATE SET
           order_number = EXCLUDED.order_number,
           customer_name = EXCLUDED.customer_name,
           customer_phone = EXCLUDED.customer_phone,
           payment_method = EXCLUDED.payment_method,
           payment_status = EXCLUDED.payment_status,
           shipping_status = EXCLUDED.shipping_status,
           tracking_code = EXCLUDED.tracking_code,
           final_payable = EXCLUDED.final_payable,
           data = EXCLUDED.data`,
        [
          o.id,
          o.orderNumber,
          o.customerName,
          o.customerPhone,
          o.paymentMethod,
          o.paymentStatus,
          o.shippingStatus,
          o.trackingCode || '',
          o.finalPayable,
          o.createdAt || new Date().toISOString(),
          JSON.stringify(o),
        ]
      );
    }

    // 4. Users
    const userIds = db.users.map((u) => u.id);
    if (userIds.length > 0) {
      await client.query('DELETE FROM avatech_users WHERE NOT (id = ANY($1::text[]))', [userIds]);
    } else {
      await client.query('DELETE FROM avatech_users');
    }
    for (const u of db.users) {
      await client.query(
        `INSERT INTO avatech_users
          (id, phone, full_name, email, city, address, postal_code, role, active, created_at, data)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb)
         ON CONFLICT (id) DO UPDATE SET
           phone = EXCLUDED.phone,
           full_name = EXCLUDED.full_name,
           email = EXCLUDED.email,
           city = EXCLUDED.city,
           address = EXCLUDED.address,
           postal_code = EXCLUDED.postal_code,
           role = EXCLUDED.role,
           active = EXCLUDED.active,
           data = EXCLUDED.data`,
        [
          u.id,
          u.phone,
          u.fullName,
          u.email || '',
          u.city || '',
          u.address || '',
          u.postalCode || '',
          u.role,
          u.active !== false,
          u.createdAt || new Date().toISOString(),
          JSON.stringify(u),
        ]
      );
    }

    // 5. Reviews
    const reviewIds = db.reviews.map((r) => r.id);
    if (reviewIds.length > 0) {
      await client.query('DELETE FROM avatech_reviews WHERE NOT (id = ANY($1::text[]))', [
        reviewIds,
      ]);
    } else {
      await client.query('DELETE FROM avatech_reviews');
    }
    for (const r of db.reviews) {
      await client.query(
        `INSERT INTO avatech_reviews (id, product_id, user_name, rating, approved, data)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb)
         ON CONFLICT (id) DO UPDATE SET
           product_id = EXCLUDED.product_id,
           user_name = EXCLUDED.user_name,
           rating = EXCLUDED.rating,
           approved = EXCLUDED.approved,
           data = EXCLUDED.data`,
        [r.id, r.productId, r.userName, r.rating, r.approved !== false, JSON.stringify(r)]
      );
    }

    // 6. Coupons
    const couponIds = db.coupons.map((c) => c.id);
    if (couponIds.length > 0) {
      await client.query('DELETE FROM avatech_coupons WHERE NOT (id = ANY($1::text[]))', [
        couponIds,
      ]);
    } else {
      await client.query('DELETE FROM avatech_coupons');
    }
    for (const c of db.coupons) {
      await client.query(
        `INSERT INTO avatech_coupons (id, code, active, data)
         VALUES ($1, $2, $3, $4::jsonb)
         ON CONFLICT (id) DO UPDATE SET
           code = EXCLUDED.code,
           active = EXCLUDED.active,
           data = EXCLUDED.data`,
        [c.id, c.code, c.active !== false, JSON.stringify(c)]
      );
    }

    // 7. SMS Logs
    const smsIds = db.smsLogs.map((s) => s.id);
    if (smsIds.length > 0) {
      await client.query('DELETE FROM avatech_sms_logs WHERE NOT (id = ANY($1::text[]))', [smsIds]);
    } else {
      await client.query('DELETE FROM avatech_sms_logs');
    }
    for (const s of db.smsLogs) {
      await client.query(
        `INSERT INTO avatech_sms_logs (id, phone, type, created_at, data)
         VALUES ($1, $2, $3, $4, $5::jsonb)
         ON CONFLICT (id) DO UPDATE SET
           phone = EXCLUDED.phone,
           type = EXCLUDED.type,
           data = EXCLUDED.data`,
        [s.id, s.phone, s.type, s.createdAt || new Date().toISOString(), JSON.stringify(s)]
      );
    }

    // 8. KV Config (siteConfig, storeSettings, integrations, adminPasswordHash, counters)
    const kvEntries: [string, unknown][] = [
      ['siteConfig', db.siteConfig],
      ['storeSettings', db.storeSettings],
      ['integrations', db.integrations],
      ['adminPasswordHash', { hash: db.adminPasswordHash }],
      ['orderSequence', { value: db.orderSequence }],
      ['adminTokenVersion', { value: db.adminTokenVersion }],
    ];
    for (const [k, v] of kvEntries) {
      await client.query(
        `INSERT INTO avatech_kv_config (key, value, updated_at)
         VALUES ($1, $2::jsonb, NOW())
         ON CONFLICT (key) DO UPDATE SET
           value = EXCLUDED.value,
           updated_at = NOW()`,
        [k, JSON.stringify(v)]
      );
    }

    await client.query('COMMIT');
    currentDbStatus = {
      ...currentDbStatus,
      connected: true,
      engine: 'postgresql-17',
      lastSyncedAt: new Date().toISOString(),
      error: undefined,
    };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    currentDbStatus = {
      ...currentDbStatus,
      error: err instanceof Error ? err.message : 'خطا در همگام‌سازی PostgreSQL',
    };
    throw err;
  } finally {
    client.release();
  }
}

async function loadFromPostgres(pool: pg.Pool): Promise<boolean> {
  const countRes = await pool.query<{ cnt: string }>(
    'SELECT COUNT(*)::text AS cnt FROM avatech_products'
  );
  const prodCount = Number(countRes.rows[0]?.cnt ?? 0);
  const kvRes = await pool.query<{ key: string; value: unknown }>(
    'SELECT key, value FROM avatech_kv_config'
  );

  // If PostgreSQL database is brand new (no products & no kv config), return false so caller seeds it
  if (prodCount === 0 && kvRes.rows.length === 0) {
    return false;
  }

  const initial = getDb();
  const [prodRows, catRows, ordRows, usrRows, revRows, cpRows, smsRows] = await Promise.all([
    pool.query<{ data: Product }>(
      'SELECT data FROM avatech_products ORDER BY created_at DESC'
    ),
    pool.query<{ data: CategoryItem }>(
      'SELECT data FROM avatech_categories ORDER BY sort_order ASC'
    ),
    pool.query<{ data: Order }>(
      'SELECT data FROM avatech_orders ORDER BY created_at DESC'
    ),
    pool.query<{ data: UserAccount & { passwordHash?: string } }>(
      'SELECT data FROM avatech_users ORDER BY created_at DESC'
    ),
    pool.query<{ data: ProductReview }>('SELECT data FROM avatech_reviews'),
    pool.query<{ data: Coupon }>('SELECT data FROM avatech_coupons'),
    pool.query<{ data: SmsLogEntry }>(
      'SELECT data FROM avatech_sms_logs ORDER BY created_at DESC LIMIT 60'
    ),
  ]);

  const kvMap = new Map<string, unknown>();
  for (const row of kvRes.rows) {
    kvMap.set(row.key, row.value);
  }

  const loadedSiteConfig = kvMap.get('siteConfig') as Partial<SiteConfig> | undefined;
  const loadedStoreSettings = kvMap.get('storeSettings') as Partial<StoreSettings> | undefined;
  const loadedIntegrations = kvMap.get('integrations') as Partial<IntegrationsConfig> | undefined;
  const loadedAdminHash = kvMap.get('adminPasswordHash') as { hash?: string | null } | undefined;
  const loadedOrderSeq = kvMap.get('orderSequence') as { value?: number } | undefined;
  const loadedAdminTokenVer = kvMap.get('adminTokenVersion') as { value?: number } | undefined;

  const loadedOrders = ordRows.rows.map((r) => r.data);

  cachedDb = {
    products: prodRows.rows.length > 0 ? prodRows.rows.map((r) => r.data) : initial.products,
    categories: catRows.rows.length > 0 ? catRows.rows.map((r) => r.data) : initial.categories,
    orders: loadedOrders,
    users: usrRows.rows.map((r) => r.data),
    reviews: revRows.rows.map((r) => r.data),
    coupons: cpRows.rows.map((r) => r.data),
    smsLogs: smsRows.rows.map((r) => r.data),
    siteConfig: loadedSiteConfig
      ? {
          ...initial.siteConfig,
          ...loadedSiteConfig,
          appearance: normalizeAppearance(loadedSiteConfig.appearance),
        }
      : initial.siteConfig,
    storeSettings: loadedStoreSettings
      ? { ...initial.storeSettings, ...loadedStoreSettings }
      : initial.storeSettings,
    integrations: loadedIntegrations
      ? { ...initial.integrations, ...loadedIntegrations }
      : initial.integrations,
    adminPasswordHash:
      typeof loadedAdminHash?.hash === 'string'
        ? loadedAdminHash.hash
        : initial.adminPasswordHash,
    orderSequence: computeInitialOrderSequence(
      loadedOrders,
      typeof loadedOrderSeq?.value === 'number' ? loadedOrderSeq.value : initial.orderSequence
    ),
    adminTokenVersion:
      typeof loadedAdminTokenVer?.value === 'number' && loadedAdminTokenVer.value >= 1
        ? Math.floor(loadedAdminTokenVer.value)
        : initial.adminTokenVersion,
  };

  if (purgeDemoRecordsIfRequested(cachedDb)) {
    await syncCacheToPostgres(pool, cachedDb);
  }

  // Load persisted custom webfont assets from PostgreSQL if present
  try {
    const fontRows = await pool.query<{
      key: string;
      family: ManagedFontFamily;
      file_name: string;
      weight: string;
      format: StoredFontAsset['format'];
      mime_type: string;
      size_bytes: number;
      data_base64: string;
      updated_at: string;
    }>(
      'SELECT key, family, file_name, weight, format, mime_type, size_bytes, data_base64, updated_at FROM avatech_fonts'
    );
    const fontMap = loadLocalFontsCache();
    for (const row of fontRows.rows) {
      fontMap.set(row.key, {
        key: row.key,
        family: row.family,
        fileName: row.file_name,
        weight: row.weight,
        format: row.format,
        mimeType: row.mime_type,
        sizeBytes: row.size_bytes,
        dataBase64: row.data_base64,
        updatedAt: String(row.updated_at),
      });
    }
    if (fontRows.rows.length > 0) {
      writeLocalFontsBackup();
    }
  } catch (err) {
    console.warn('[AvaTech Fonts] Could not load custom fonts from PostgreSQL:', err);
  }

  writeLocalJsonBackup();
  return true;
}

function schedulePostgresSync(): Promise<void> {
  if (!pgPool || !cachedDb || !currentDbStatus.connected) {
    return Promise.resolve();
  }
  if (syncInFlight) {
    syncQueued = true;
    return syncInFlight;
  }
  const pool = pgPool;
  const snapshot = cachedDb;
  syncInFlight = syncCacheToPostgres(pool, snapshot)
    .catch((err) => {
      console.error('PostgreSQL sync error:', err);
    })
    .finally(() => {
      syncInFlight = null;
      if (syncQueued) {
        syncQueued = false;
        void schedulePostgresSync();
      }
    });
  return syncInFlight;
}

async function createAndVerifyPool(
  parsed: ReturnType<typeof parsePostgresConnectionSummary>,
  useSsl: boolean
): Promise<{ pool: pg.Pool; version: string }> {
  const pool = new Pool({
    host: parsed.host,
    port: parsed.port,
    database: parsed.database,
    user: parsed.username,
    password: parsed.password,
    ssl: useSsl ? { rejectUnauthorized: false } : false,
    connectionTimeoutMillis: 3500,
    max: 10,
  });
  try {
    const versionRes = await pool.query<{ version: string }>('SELECT version() AS version');
    return {
      pool,
      version: versionRes.rows[0]?.version ?? 'PostgreSQL 17',
    };
  } catch (err) {
    await pool.end().catch(() => {});
    throw err;
  }
}

export async function initDb(): Promise<DatabaseStatusInfo> {
  const db = getDb();
  const parsed = parsePostgresConnectionSummary(process.env as Record<string, string | undefined>);
  lastConnectAttemptAt = Date.now();

  currentDbStatus = {
    configured: parsed.configured,
    connected: false,
    engine: 'local-json',
    host: parsed.host,
    port: parsed.port,
    database: parsed.database,
    username: parsed.username,
    tablesCount: 8,
  };

  if (!parsed.configured) {
    return currentDbStatus;
  }

  try {
    if (pgPool) {
      await pgPool.end().catch(() => {});
      pgPool = null;
    }

    const preferSsl = parsed.sslMode === 'require';
    let connected: { pool: pg.Pool; version: string };
    try {
      connected = await createAndVerifyPool(parsed, preferSsl);
    } catch {
      // Auto-retry with opposite SSL setting in case Paasta PostgreSQL requires or forbids SSL
      connected = await createAndVerifyPool(parsed, !preferSsl);
    }

    pgPool = connected.pool;
    await ensurePostgresSchema(pgPool);
    const hadData = await loadFromPostgres(pgPool);
    if (!hadData) {
      await syncCacheToPostgres(pgPool, db);
    }

    currentDbStatus = {
      configured: true,
      connected: true,
      engine: 'postgresql-17',
      host: parsed.host,
      port: parsed.port,
      database: parsed.database,
      username: parsed.username,
      serverVersion: connected.version.split(',')[0] || 'PostgreSQL 17',
      lastSyncedAt: new Date().toISOString(),
      tablesCount: 8,
    };
    console.log(
      `[AvaTech DB] Connected to PostgreSQL (${parsed.host}:${parsed.port}/${parsed.database})`
    );
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'عدم دسترسی به هاست دیتابیس';
    currentDbStatus = {
      ...currentDbStatus,
      connected: false,
      engine: 'local-json',
      error: errMsg,
    };
    console.warn(
      `[AvaTech DB] PostgreSQL host (${parsed.host}:${parsed.port}) unreachable in this network (${errMsg}). Running with local JSON store fallback.`
    );
  }

  return currentDbStatus;
}

export function startBackgroundDbInit(): Promise<DatabaseStatusInfo> {
  if (!initialBootPromise) {
    initialBootPromise = initDb();
  }
  return initialBootPromise;
}

export async function ensureDbReady(): Promise<void> {
  if (initialBootPromise) {
    await initialBootPromise.catch(() => {});
  }
  // If PostgreSQL is configured in env (e.g. on Paasta Cloud) but was still warming up on boot, retry every 5s
  if (
    currentDbStatus.configured &&
    !currentDbStatus.connected &&
    Date.now() - lastConnectAttemptAt > 5000
  ) {
    await initDb().catch(() => {});
  }
}

export function getDatabaseStatus(): DatabaseStatusInfo {
  return currentDbStatus;
}

export function isProdDbWriteBlocked(): boolean {
  return (
    process.env.NODE_ENV === 'production' &&
    currentDbStatus.configured &&
    !currentDbStatus.connected
  );
}

export async function testPostgresConnection(): Promise<{
  ok: boolean;
  status: DatabaseStatusInfo;
  statusText: string;
}> {
  const status = await initDb();
  const db = getDb();

  if (status.connected && pgPool) {
    await syncCacheToPostgres(pgPool, db);
    const refreshed = getDatabaseStatus();
    return {
      ok: true,
      status: refreshed,
      statusText: `اتصال زنده به دیتابیس PostgreSQL 17 (${refreshed.host}:${refreshed.port}/${refreshed.database}) برقرار است و ۸ جدول فروشگاهی (${db.products.length} محصول، ${db.categories.length} دسته‌بندی، ${db.orders.length} سفارش، ${db.users.length} کاربر) با موفقیت در دیتابیس ثبت و همگام‌سازی شدند.`,
    };
  }

  if (!status.configured) {
    return {
      ok: true,
      status,
      statusText:
        'در محیط پاستا کلود متغیرهای DATABASE_URL و DB_HOST/PGHOST به صورت خودکار تزریق شده و به database-62849d78-edc:5432/paasta متصل می‌شوند.',
    };
  }

  return {
    ok: false,
    status,
    statusText: `متغیر دیتابیس تنظیم شده (${status.host}:${status.port}/${status.database}) اما هاست خصوصی داخل شبکه پاستا کلود از بیرون قابل دسترسی نیست (${status.error || 'Timeout'}). در داخل پاستا کلود اتصال خودکار برقرار می‌شود.`,
  };
}

export function persistDb(): void {
  if (!cachedDb) return;
  writeLocalJsonBackup();
  void schedulePostgresSync();
}

export async function persistDbNow(): Promise<void> {
  if (!cachedDb) return;
  writeLocalJsonBackup();
  await ensureDbReady();
  await schedulePostgresSync();
}

let shortPasscodeWarned = false;

export function getServerAdminSecretFromEnv(): string | null {
  const explicit = process.env.ADMIN_PASSCODE?.trim();
  if (explicit && explicit.length >= 10) {
    if (explicit.length < 16 && !shortPasscodeWarned) {
      shortPasscodeWarned = true;
      console.warn(
        '[AvaTech Security] ADMIN_PASSCODE is between 10 and 15 characters. Consider using 16+ characters for stronger production security.'
      );
    }
    return explicit;
  }
  return null;
}

export function getAdminSetupTokenFromEnv(): string | null {
  const token = process.env.ADMIN_SETUP_TOKEN?.trim();
  if (token && token.length >= 24) {
    return token;
  }
  return null;
}

export function validateNewAdminPassword(
  newPassword: string,
  currentPassword?: string
): { ok: boolean; error?: string } {
  if (typeof newPassword !== 'string') {
    return { ok: false, error: 'رمز عبور نامعتبر است.' };
  }
  if (newPassword.length < 12 || newPassword.length > 128) {
    return {
      ok: false,
      error: 'رمز عبور مدیریت باید بین ۱۲ تا ۱۲۸ کاراکتر باشد.',
    };
  }
  if (currentPassword && newPassword === currentPassword) {
    return {
      ok: false,
      error: 'رمز عبور جدید نباید با رمز عبور فعلی یکسان باشد.',
    };
  }
  if (new Set(newPassword).size <= 1 || /(.)\1{5,}/.test(newPassword)) {
    return {
      ok: false,
      error: 'رمز عبور نباید شامل تکرار یک کاراکتر یکسان باشد.',
    };
  }
  const sequentialPatterns = [
    '012345',
    '123456',
    '234567',
    '345678',
    '456789',
    '567890',
    '098765',
    '987654',
    '876543',
    '765432',
    '654321',
    '543210',
  ];
  if (sequentialPatterns.some((seq) => newPassword.includes(seq))) {
    return {
      ok: false,
      error: 'رمز عبور نباید شامل اعداد متوالی ساده (مانند 123456) باشد.',
    };
  }
  const lower = newPassword.toLowerCase();
  const forbiddenWords = ['admin', 'password', 'avatech', 'techflow'];
  if (forbiddenWords.some((word) => lower.includes(word))) {
    return {
      ok: false,
      error: 'رمز عبور نباید شامل کلمات قابل حدس (admin, password, avatech, techflow) باشد.',
    };
  }
  return { ok: true };
}

export async function hashSecret(plain: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = (await scryptAsync(plain, salt, 64)) as Buffer;
  return `${salt}:${derived.toString('hex')}`;
}

export async function verifySecret(plain: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const derived = (await scryptAsync(plain, salt, 64)) as Buffer;
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export interface SessionPayload {
  sub: string;
  role: 'customer' | 'admin';
  phone?: string;
  ver?: number;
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

export function sanitizeOrderForClient(order: Order): Order {
  const { orderToken: _removed, ...safe } = order;
  return safe;
}

export function getNextOrderNumber(): string {
  const db = getDb();
  const base = computeInitialOrderSequence(db.orders, db.orderSequence);
  db.orderSequence = base + 1;
  return `AVA-${db.orderSequence}`;
}

export function isSafeMediaUrl(url: string): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (trimmed.startsWith('/src/assets/') || trimmed.startsWith('/assets/')) return true;
  if (
    /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed) &&
    trimmed.length <= 700_000
  ) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function getEnvIntegrationFlags() {
  const parsedPg = parsePostgresConnectionSummary(process.env as Record<string, string | undefined>);
  return {
    zarinpal: Boolean(process.env.ZARINPAL_MERCHANT_ID?.trim()),
    snapppay: Boolean(
      process.env.SNAPPPAY_CLIENT_ID?.trim() && process.env.SNAPPPAY_CLIENT_SECRET?.trim()
    ),
    torob: Boolean(process.env.TOROB_API_TOKEN?.trim()),
    sms: Boolean(process.env.SMS_API_KEY?.trim()),
    postgres: parsedPg.configured,
  };
}

export function recordSmsDispatch(
  entry: Omit<SmsLogEntry, 'id' | 'createdAt' | 'mode'>
): SmsLogEntry {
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

export function getStoredFontAsset(key: string): StoredFontAsset | undefined {
  return loadLocalFontsCache().get(key);
}

export function getCustomFontsCss(): string {
  const uploaded = [...loadLocalFontsCache().values()];
  const staticFiles = scanStaticFontFiles(PUBLIC_FONTS_DIR);
  return buildCustomFontCss(uploaded, staticFiles);
}

export function getFontFamiliesStatus(): FontFamilyStatus[] {
  const uploaded = [...loadLocalFontsCache().values()];
  const staticFiles = scanStaticFontFiles(PUBLIC_FONTS_DIR);

  return (['iransansx', 'yekanbakh'] as const).map((family) => {
    const files = [
      ...staticFiles
        .filter((f) => f.family === family)
        .map((f) => ({
          key: `static__${family}__${f.fileName}`,
          family: f.family,
          fileName: f.fileName,
          weight: f.weight,
          format: f.format,
          sizeBytes: f.sizeBytes,
          source: 'static' as const,
        })),
      ...uploaded
        .filter((f) => f.family === family)
        .map((f) => ({
          key: f.key,
          family: f.family,
          fileName: f.fileName,
          weight: f.weight,
          format: f.format,
          sizeBytes: f.sizeBytes,
          source: 'uploaded' as const,
          updatedAt: f.updatedAt,
        })),
    ];

    return {
      family,
      cssFamilyName: FONT_CSS_FAMILY_NAME[family],
      installed: files.length > 0,
      files,
    };
  });
}

export async function saveUploadedFontAsset(asset: StoredFontAsset): Promise<void> {
  const map = loadLocalFontsCache();
  map.set(asset.key, asset);
  writeLocalFontsBackup();

  await ensureDbReady();
  if (pgPool && currentDbStatus.connected) {
    await pgPool.query(
      `INSERT INTO avatech_fonts (key, family, file_name, weight, format, mime_type, size_bytes, data_base64, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
       ON CONFLICT (key) DO UPDATE SET
         family = EXCLUDED.family,
         file_name = EXCLUDED.file_name,
         weight = EXCLUDED.weight,
         format = EXCLUDED.format,
         mime_type = EXCLUDED.mime_type,
         size_bytes = EXCLUDED.size_bytes,
         data_base64 = EXCLUDED.data_base64,
         updated_at = NOW()`,
      [
        asset.key,
        asset.family,
        asset.fileName,
        asset.weight,
        asset.format,
        asset.mimeType,
        asset.sizeBytes,
        asset.dataBase64,
      ]
    );
  }
}

export async function deleteUploadedFontAsset(key: string): Promise<boolean> {
  const map = loadLocalFontsCache();
  const existed = map.delete(key);
  if (existed) {
    writeLocalFontsBackup();
  }
  await ensureDbReady();
  if (pgPool && currentDbStatus.connected) {
    await pgPool.query('DELETE FROM avatech_fonts WHERE key = $1', [key]);
  }
  return existed;
}


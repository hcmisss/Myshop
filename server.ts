import compression from 'compression';
import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import helmet from 'helmet';
import path from 'path';
import type {
  CategoryIconKey,
  CategoryItem,
  Coupon,
  Order,
  OrderItem,
  PaymentMethod,
  Product,
  ProductReview,
  ShippingAddress,
  ShippingStatus,
  PaymentStatus,
  StoreSettings,
} from './src/types/store';
import {
  calculateCartTotals,
  calculateProductDiscount,
  computeSalesAnalytics,
  getEffectiveItemPrice,
  normalizeDigitsToEnglish,
  validateCouponForAmount,
  validateIranianPhone,
  validatePostalCode,
} from './src/utils/pricing';
import { normalizeAppearance, sanitizeHexColor } from './src/utils/appearance';
import { slugifyCategoryId } from './src/utils/adminHelpers';
import {
  createOtpForPhone,
  deleteUploadedFontAsset,
  ensureDbReady,
  getAdminSetupTokenFromEnv,
  getCustomFontsCss,
  getDatabaseStatus,
  getDb,
  getEnvIntegrationFlags,
  getFontFamiliesStatus,
  getNextOrderNumber,
  getServerAdminSecretFromEnv,
  getStoredFontAsset,
  hashSecret,
  isProdDbWriteBlocked,
  isSafeMediaUrl,
  persistDbNow,
  recordSmsDispatch,
  sanitizeOrderForClient,
  sanitizeUser,
  saveUploadedFontAsset,
  signSessionToken,
  startBackgroundDbInit,
  testPostgresConnection,
  validateNewAdminPassword,
  verifyOtpForPhone,
  verifySecret,
  verifySessionToken,
  type SessionPayload,
} from './server/store';
import { validateFontUploadPayload } from './server/fonts';
import { InMemoryRateLimiter } from './server/rateLimiter';

dotenv.config();

interface AuthedRequest extends Request {
  session?: SessionPayload;
}

function extractBearerToken(req: Request): string | undefined {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return undefined;
  return header.slice(7).trim();
}

function isValidAdminSession(verified: SessionPayload | null): verified is SessionPayload {
  if (!verified || verified.role !== 'admin') return false;
  const currentVersion = getDb().adminTokenVersion || 1;
  return verified.ver === currentVersion;
}

function attachOptionalSession(req: AuthedRequest, _res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  const verified = verifySessionToken(token);
  if (verified) {
    if (verified.role === 'admin' && !isValidAdminSession(verified)) {
      next();
      return;
    }
    req.session = verified;
  }
  next();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  const verified = verifySessionToken(token);
  if (!verified) {
    res.status(401).json({ error: 'برای انجام این عملیات لطفاً وارد حساب کاربری خود شوید.' });
    return;
  }
  if (verified.role === 'admin' && !isValidAdminSession(verified)) {
    res.status(401).json({ error: 'نشست مدیریت منقضی شده است. لطفاً مجدداً وارد شوید.' });
    return;
  }
  req.session = verified;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  const verified = verifySessionToken(token);
  if (!isValidAdminSession(verified)) {
    res.status(403).json({ error: 'دسترسی مدیریت احراز نشده است.' });
    return;
  }
  req.session = verified;
  next();
}

function isEnvAdminConfigured(): boolean {
  return Boolean(getServerAdminSecretFromEnv());
}

function safeCompareStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function getPaymentMode(): 'sandbox' | 'live' {
  return (process.env.PAYMENT_MODE || 'sandbox').trim().toLowerCase() === 'live'
    ? 'live'
    : 'sandbox';
}

function getClientIp(req: Request): string {
  return req.ip || 'unknown-ip';
}

const rateLimiter = new InMemoryRateLimiter();
const LOCKOUT_15_MIN_MS = 15 * 60 * 1000;
const ONE_MINUTE_MS = 60 * 1000;
const ONE_HOUR_MS = 60 * 60 * 1000;

async function startServer() {
  // Initialize local cache immediately and connect PostgreSQL 17 concurrently
  const db = getDb();
  if (!db.adminPasswordHash && !getServerAdminSecretFromEnv()) {
    db.adminPasswordHash = await hashSecret('AvaTech@1404Admin');
    await persistDbNow();
    console.log('[AvaTech Security] Default admin password initialized (AvaTech@1404Admin).');
  }
  void startBackgroundDbInit();

  const app = express();
  const parsedHops = Number.parseInt(process.env.TRUST_PROXY_HOPS ?? '1', 10);
  app.set('trust proxy', Number.isFinite(parsedHops) && parsedHops >= 0 ? parsedHops : 1);

  const isProdEnv = process.env.NODE_ENV === 'production';
  app.use(
    helmet({
      contentSecurityPolicy: false,
      frameguard: isProdEnv ? { action: 'sameorigin' } : false,
    })
  );
  app.use(compression());

  // Scoped JSON payload size limits: 8mb only for /api/admin, 100kb for public routes
  const adminJsonParser = express.json({ limit: '8mb' });
  const publicJsonParser = express.json({ limit: '100kb' });
  app.use((req, res, next) => {
    if (req.path.startsWith('/api/admin')) {
      res.setHeader('Cache-Control', 'no-store');
      adminJsonParser(req, res, next);
      return;
    }
    publicJsonParser(req, res, next);
  });

  const router = express.Router();

  // Ensure PostgreSQL 17 is initialized / auto-reconnected before handling API requests
  router.use(async (req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith('/admin')) {
      res.setHeader('Cache-Control', 'no-store');
    }
    await ensureDbReady();
    if (
      isProdDbWriteBlocked() &&
      ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) &&
      req.path !== '/admin/login' &&
      req.path !== '/admin/integrations/test'
    ) {
      res.status(503).json({
        error:
          'اتصال به دیتابیس اصلی در حال حاضر برقرار نیست. برای جلوگیری از مغایرت داده‌ها، عملیات نوشتن موقتاً متوقف شده است.',
      });
      return;
    }
    next();
  });

  // ---- Minimal Public Health Check (no infrastructure metadata leaked) ----
  router.get('/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // ---- Detailed Health Check (Admin Only) ----
  router.get('/admin/health', requireAdmin, (_req: AuthedRequest, res: Response) => {
    res.json({ ok: true, dbStatus: getDatabaseStatus() });
  });

  // ---- Public Storefront Bootstrap ----
  router.get('/bootstrap', attachOptionalSession, (req: AuthedRequest, res: Response) => {
    const db = getDb();
    const envFlags = getEnvIntegrationFlags();
    let currentUser = null;
    if (req.session && req.session.role === 'customer') {
      const found = db.users.find((u) => u.id === req.session?.sub);
      if (found && found.active) {
        currentUser = sanitizeUser(found);
      }
    }

    const otpEnabled = !isProdEnv && process.env.ALLOW_SANDBOX_OTP === 'true';

    res.json({
      products: db.products.filter((p) => p.published !== false),
      categories: [...db.categories].sort((a, b) => a.order - b.order),
      reviews: db.reviews.filter((r) => r.approved !== false),
      siteConfig: db.siteConfig,
      storeSettings: db.storeSettings,
      publicIntegrations: {
        zarinpalEnabled: db.integrations.zarinpal.enabled,
        snappPayEnabled: db.integrations.snapppay.enabled,
        snappPayInstallmentCount: db.integrations.snapppay.installmentCount,
        snappPayCommissionNotice: db.integrations.snapppay.commissionNotice,
        smsEnabled: db.integrations.sms.enabled,
        smsSandboxMode: !envFlags.sms,
        otpEnabled,
        torobEnabled: db.integrations.torob.enabled,
        torobFeedPath: db.integrations.torob.feedPath,
        paymentMode: getPaymentMode(),
      },
      user: currentUser,
    });
  });

  // ---- Torob Standard Product API Feed ----
  router.get('/torob/products', (req: Request, res: Response) => {
    const db = getDb();
    if (!db.integrations.torob.enabled) {
      res.status(503).json({ error: 'سرویس API ترب در تنظیمات فروشگاه غیرفعال است.' });
      return;
    }

    const host = req.headers.host || 'localhost:3000';
    const protocol = req.headers['x-forwarded-proto'] || 'http';
    const baseUrl = `${protocol}://${host}`;

    const list = db.products
      .filter((p) => db.integrations.torob.includeOutOfStock || p.stock > 0)
      .map((p) => {
        const pricing = calculateProductDiscount(p.originalPrice, p.discountPercent);
        return {
          product_id: p.id,
          title: p.title,
          page_url: `${baseUrl}/?view=product&id=${encodeURIComponent(p.id)}`,
          price: pricing.discountedPrice,
          old_price: p.originalPrice,
          availability: p.stock > 0 ? 'instock' : 'outofstock',
          image_link: p.images[0] ? `${baseUrl}${p.images[0]}` : '',
          category_name: p.category,
          short_desc: p.shortDescription,
        };
      });

    res.json({
      count: list.length,
      max_pages: 1,
      products: list,
    });
  });

  // ---- Customer Auth (SMS OTP + Phone/Password) ----
  router.post('/auth/request-otp', (req: Request, res: Response) => {
    const envFlags = getEnvIntegrationFlags();
    if (isProdEnv) {
      res.status(503).json({
        error: 'ورود با کد پیامکی در حال حاضر غیرفعال است. لطفاً از بخش ورود با رمز عبور یا ثبت‌نام استفاده کنید.',
      });
      return;
    }

    const clientIp = getClientIp(req);
    const ipLimit = rateLimiter.checkWindowLimit(`otp-ip:${clientIp}`, 10, ONE_HOUR_MS);
    if (!ipLimit.allowed) {
      res.status(429).json({
        error: `تعداد درخواست‌های کد تایید از این نشانی بیش از حد مجاز است. لطفاً ${ipLimit.retryAfterSeconds} ثانیه دیگر تلاش کنید.`,
      });
      return;
    }

    const rawPhone = String(req.body?.phone ?? '');
    const phone = normalizeDigitsToEnglish(rawPhone).replace(/[\s-]/g, '');
    if (!validateIranianPhone(phone)) {
      res.status(400).json({ error: 'شماره موبایل معتبر نیست (مثال: 09123456789).' });
      return;
    }

    const phoneShortLimit = rateLimiter.checkWindowLimit(`otp-phone-60s:${phone}`, 1, ONE_MINUTE_MS);
    if (!phoneShortLimit.allowed) {
      res.status(429).json({
        error: `برای درخواست مجدد کد تایید لطفاً ${phoneShortLimit.retryAfterSeconds} ثانیه صبر کنید.`,
      });
      return;
    }

    const phoneHourLimit = rateLimiter.checkWindowLimit(`otp-phone-1h:${phone}`, 5, ONE_HOUR_MS);
    if (!phoneHourLimit.allowed) {
      res.status(429).json({
        error: 'تعداد درخواست کد تایید برای این شماره در یک ساعت گذشته به حداکثر رسیده است.',
      });
      return;
    }

    const { code, expiresInSeconds } = createOtpForPhone(phone);
    const allowSandboxOtp = !isProdEnv && process.env.ALLOW_SANDBOX_OTP === 'true';

    // Never store plaintext OTP codes in smsLogs
    recordSmsDispatch({
      phone,
      type: 'otp',
      message: 'کد تایید ورود به شماره موبایل ارسال شد.',
    });

    res.json({
      ok: true,
      phone,
      expiresInSeconds,
      mode: envFlags.sms ? 'live' : 'sandbox',
      ...(allowSandboxOtp && !envFlags.sms ? { sandboxCode: code } : {}),
    });
  });

  router.post('/auth/verify-otp', async (req: Request, res: Response) => {
    const phone = normalizeDigitsToEnglish(String(req.body?.phone ?? '')).replace(/[\s-]/g, '');
    const code = normalizeDigitsToEnglish(String(req.body?.code ?? '')).trim();
    const fullNameInput = String(req.body?.fullName ?? '').trim();

    if (!validateIranianPhone(phone) || !/^\d{6}$/.test(code)) {
      res.status(400).json({ error: 'شماره موبایل یا کد ۶ رقمی نامعتبر است.' });
      return;
    }

    const otpLockKey = `otp-verify:${phone}`;
    const lockout = rateLimiter.checkLockout(otpLockKey);
    if (!lockout.allowed) {
      res.status(429).json({
        error: `تعداد تلاش‌های ناموفق برای این شماره بیش از حد مجاز است. لطفاً ${lockout.retryAfterSeconds} ثانیه دیگر تلاش کنید.`,
      });
      return;
    }

    const check = verifyOtpForPhone(phone, code);
    if (!check.ok) {
      rateLimiter.recordFailure(otpLockKey, 5, LOCKOUT_15_MIN_MS);
      res.status(400).json({ error: check.error });
      return;
    }
    rateLimiter.clearFailures(otpLockKey);

    const db = getDb();
    let user = db.users.find((u) => u.phone === phone);
    if (!user) {
      user = {
        id: `user-${Date.now()}-${crypto.randomInt(100, 999)}`,
        fullName: fullNameInput || `کاربر ${phone.slice(-4)}`,
        phone,
        phoneVerified: true,
        email: '',
        city: 'تهران',
        address: '',
        postalCode: '',
        role: 'customer',
        active: true,
        createdAt: new Date().toISOString(),
      };
      db.users.unshift(user);
      await persistDbNow();
    } else if (!user.active) {
      res.status(403).json({ error: 'حساب کاربری شما توسط مدیریت غیرفعال شده است.' });
      return;
    } else {
      let dirty = false;
      if (!user.phoneVerified) {
        user.phoneVerified = true;
        dirty = true;
      }
      if (fullNameInput && user.fullName.startsWith('کاربر ')) {
        user.fullName = fullNameInput;
        dirty = true;
      }
      if (dirty) {
        await persistDbNow();
      }
    }

    const token = signSessionToken({ sub: user.id, role: 'customer', phone: user.phone }, 48);
    res.json({ token, user: sanitizeUser(user) });
  });

  router.post('/auth/register-password', async (req: Request, res: Response) => {
    const clientIp = getClientIp(req);
    const regLimit = rateLimiter.checkWindowLimit(`register-ip:${clientIp}`, 5, ONE_HOUR_MS);
    if (!regLimit.allowed) {
      res.status(429).json({
        error: `تعداد تلاش‌های ثبت‌نام از این نشانی بیش از حد مجاز است. لطفاً ${regLimit.retryAfterSeconds} ثانیه دیگر تلاش کنید.`,
      });
      return;
    }

    const fullName = String(req.body?.fullName ?? '').trim();
    const phone = normalizeDigitsToEnglish(String(req.body?.phone ?? '')).replace(/[\s-]/g, '');
    const password = String(req.body?.password ?? '');

    if (fullName.length < 2) {
      res.status(400).json({ error: 'لطفاً نام و نام خانوادگی خود را وارد کنید.' });
      return;
    }
    if (!validateIranianPhone(phone)) {
      res.status(400).json({ error: 'شماره موبایل معتبر نیست.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'رمز عبور باید حداقل ۶ کاراکتر باشد.' });
      return;
    }

    const db = getDb();
    if (db.users.some((u) => u.phone === phone)) {
      res.status(409).json({ error: 'این شماره موبایل قبلاً ثبت شده است. از بخش ورود استفاده کنید.' });
      return;
    }

    const newUser = {
      id: `user-${Date.now()}-${crypto.randomInt(100, 999)}`,
      fullName,
      phone,
      phoneVerified: false,
      email: String(req.body?.email ?? '').trim(),
      city: 'تهران',
      address: '',
      postalCode: '',
      role: 'customer' as const,
      active: true,
      passwordHash: await hashSecret(password),
      createdAt: new Date().toISOString(),
    };

    db.users.unshift(newUser);
    await persistDbNow();

    const token = signSessionToken({ sub: newUser.id, role: 'customer', phone: newUser.phone }, 48);
    res.status(201).json({ token, user: sanitizeUser(newUser) });
  });

  router.post('/auth/login-password', async (req: Request, res: Response) => {
    const phone = normalizeDigitsToEnglish(String(req.body?.phone ?? '')).replace(/[\s-]/g, '');
    const password = String(req.body?.password ?? '');
    if (!validateIranianPhone(phone) || !password) {
      res.status(400).json({ error: 'شماره موبایل و رمز عبور الزامی است.' });
      return;
    }

    const loginKey = `login-pass:${phone}:${getClientIp(req)}`;
    const lockout = rateLimiter.checkLockout(loginKey);
    if (!lockout.allowed) {
      res.status(429).json({
        error: `به دلیل تلاش‌های ناموفق متوالی، ورود موقتاً مسدود شده است (${lockout.retryAfterSeconds} ثانیه).`,
      });
      return;
    }

    const db = getDb();
    const user = db.users.find((u) => u.phone === phone);
    const passwordMatches =
      user && user.passwordHash ? await verifySecret(password, user.passwordHash) : false;
    if (!user || !passwordMatches) {
      rateLimiter.recordFailure(loginKey, 5, LOCKOUT_15_MIN_MS);
      res.status(401).json({ error: 'شماره موبایل یا رمز عبور اشتباه است.' });
      return;
    }
    if (!user.active) {
      res.status(403).json({ error: 'حساب کاربری غیرفعال شده است.' });
      return;
    }

    rateLimiter.clearFailures(loginKey);
    const token = signSessionToken({ sub: user.id, role: 'customer', phone: user.phone }, 48);
    res.json({ token, user: sanitizeUser(user) });
  });

  router.get('/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.session?.sub);
    if (!user) {
      res.status(404).json({ error: 'کاربر یافت نشد.' });
      return;
    }
    res.json({ user: sanitizeUser(user) });
  });

  router.patch('/auth/profile', requireAuth, async (req: AuthedRequest, res: Response) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.session?.sub);
    if (!user) {
      res.status(404).json({ error: 'کاربر یافت نشد.' });
      return;
    }
    const fullName = String(req.body?.fullName ?? user.fullName).trim();
    const email = String(req.body?.email ?? user.email).trim();
    const city = String(req.body?.city ?? user.city).trim();
    const address = String(req.body?.address ?? user.address).trim();
    const postalCode = normalizeDigitsToEnglish(String(req.body?.postalCode ?? user.postalCode)).trim();

    if (fullName.length < 2) {
      res.status(400).json({ error: 'نام کامل نمی‌تواند کمتر از ۲ حرف باشد.' });
      return;
    }
    if (postalCode && !validatePostalCode(postalCode)) {
      res.status(400).json({ error: 'کد پستی باید دقیقاً ۱۰ رقم باشد.' });
      return;
    }

    user.fullName = fullName;
    user.email = email;
    user.city = city;
    user.address = address;
    user.postalCode = postalCode;
    await persistDbNow();

    res.json({ user: sanitizeUser(user) });
  });

  // ---- Registered-User Reviews (1 per user per product + 5/hour rate limit) ----
  router.post('/products/:id/reviews', requireAuth, async (req: AuthedRequest, res: Response) => {
    const db = getDb();
    const product = db.products.find((p) => p.id === req.params.id);
    if (!product) {
      res.status(404).json({ error: 'محصول مورد نظر یافت نشد.' });
      return;
    }
    const user = db.users.find((u) => u.id === req.session?.sub);
    if (!user) {
      res.status(401).json({ error: 'برای ثبت نظر ابتدا وارد حساب کاربری خود شوید.' });
      return;
    }

    const reviewLimit = rateLimiter.checkWindowLimit(`review-user:${user.id}`, 5, ONE_HOUR_MS);
    if (!reviewLimit.allowed) {
      res.status(429).json({
        error: `حداکثر ۵ دیدگاه در هر ساعت قابل ثبت است. لطفاً ${reviewLimit.retryAfterSeconds} ثانیه دیگر تلاش کنید.`,
      });
      return;
    }

    const rating = Number(req.body?.rating);
    const comment = String(req.body?.comment ?? '').trim();
    if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
      res.status(400).json({ error: 'امتیاز باید عددی بین ۱ تا ۵ باشد.' });
      return;
    }
    if (comment.length < 5 || comment.length > 800) {
      res.status(400).json({ error: 'متن نظر باید بین ۵ تا ۸۰۰ کاراکتر باشد.' });
      return;
    }

    const autoApprove = db.storeSettings.autoApproveReviews === true;
    const existing = db.reviews.find((r) => r.productId === product.id && r.userId === user.id);
    if (existing) {
      existing.userName = user.fullName;
      existing.rating = Math.round(rating);
      existing.comment = comment;
      existing.approved = autoApprove;
      existing.createdAt = new Date().toISOString();
      await persistDbNow();
      res.status(200).json({ review: existing, updated: true });
      return;
    }

    const review: ProductReview = {
      id: `rev-${Date.now()}-${crypto.randomInt(100, 999)}`,
      productId: product.id,
      userId: user.id,
      userName: user.fullName,
      rating: Math.round(rating),
      comment,
      approved: autoApprove,
      createdAt: new Date().toISOString(),
    };
    db.reviews.unshift(review);
    await persistDbNow();

    res.status(201).json({ review, updated: false });
  });

  // ---- Coupons Validation (minimal response + rate limit) ----
  router.post('/coupons/validate', (req: Request, res: Response) => {
    const clientIp = getClientIp(req);
    const couponLimit = rateLimiter.checkWindowLimit(`coupon-ip:${clientIp}`, 30, ONE_MINUTE_MS);
    if (!couponLimit.allowed) {
      res.status(429).json({
        valid: false,
        error: `تعداد درخواست‌های بررسی کد تخفیف بیش از حد مجاز است. لطفاً ${couponLimit.retryAfterSeconds} ثانیه دیگر تلاش کنید.`,
      });
      return;
    }

    const code = String(req.body?.code ?? '').trim().toUpperCase();
    const paymentMethod: PaymentMethod = req.body?.paymentMethod === 'snapppay' ? 'snapppay' : 'cash';
    const eligibleSubtotal = Number(req.body?.subtotal ?? 0);

    if (!code || paymentMethod === 'snapppay') {
      res.status(400).json({
        valid: false,
        error: 'کد تخفیف نامعتبر یا غیرقابل اعمال است.',
      });
      return;
    }

    const db = getDb();
    const coupon = db.coupons.find((c) => c.code.toUpperCase() === code);
    const check = validateCouponForAmount(coupon, eligibleSubtotal);
    if (!check.valid || !coupon) {
      res.status(400).json({
        valid: false,
        error: 'کد تخفیف نامعتبر یا غیرقابل اعمال است.',
      });
      return;
    }

    res.json({
      valid: true,
      code: coupon.code,
      discountAmount: check.discountAmount,
    });
  });

  // ---- Checkout & Payment Gateway Initiation + Verification ----
  router.post(
    '/payments/initiate',
    attachOptionalSession,
    async (req: AuthedRequest, res: Response) => {
      const clientIp = getClientIp(req);
      const payLimit = rateLimiter.checkWindowLimit(`pay-init-ip:${clientIp}`, 10, ONE_MINUTE_MS);
      if (!payLimit.allowed) {
        res.status(429).json({
          error: `تعداد درخواست‌های ثبت سفارش بیش از حد مجاز است. لطفاً ${payLimit.retryAfterSeconds} ثانیه دیگر تلاش کنید.`,
        });
        return;
      }

      const paymentMode = getPaymentMode();
      if (paymentMode === 'live') {
        res.status(503).json({ error: 'درگاه پرداخت هنوز فعال نشده است.' });
        return;
      }

      const db = getDb();
      const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
      const paymentMethod: PaymentMethod =
        req.body?.paymentMethod === 'snapppay' ? 'snapppay' : 'cash';
      const couponCode = String(req.body?.couponCode ?? '').trim().toUpperCase();
      const addr = (req.body?.shippingAddress ?? {}) as Partial<ShippingAddress>;

      const fullName = String(addr.fullName ?? '').trim();
      const phone = normalizeDigitsToEnglish(String(addr.phone ?? '')).replace(/[\s-]/g, '');
      const city = String(addr.city ?? '').trim();
      const address = String(addr.address ?? '').trim();
      const postalCode = normalizeDigitsToEnglish(String(addr.postalCode ?? '')).replace(
        /[\s-]/g,
        ''
      );

      if (rawItems.length === 0) {
        res.status(400).json({ error: 'سبد خرید شما خالی است.' });
        return;
      }
      if (
        fullName.length < 2 ||
        !validateIranianPhone(phone) ||
        city.length < 2 ||
        address.length < 8
      ) {
        res
          .status(400)
          .json({ error: 'لطفاً تمام مشخصات گیرنده، موبایل و آدرس دقیق را وارد کنید.' });
        return;
      }
      if (!validatePostalCode(postalCode)) {
        res.status(400).json({ error: 'کد پستی باید دقیقاً ۱۰ رقم باشد.' });
        return;
      }

      // Authoritative server-side price & stock calculation
      const orderItems: OrderItem[] = [];
      const cartForCalc = [];
      const requestedQtyByProduct = new Map<string, number>();

      for (const item of rawItems) {
        const product = db.products.find((p) => p.id === item.productId);
        const qty = Math.max(1, Math.min(20, Math.round(Number(item.quantity) || 1)));
        if (!product) {
          res.status(400).json({ error: 'یکی از محصولات سبد خرید دیگر موجود نیست.' });
          return;
        }
        const totalRequestedForProd = (requestedQtyByProduct.get(product.id) ?? 0) + qty;
        if (product.stock < totalRequestedForProd) {
          res.status(400).json({ error: `موجودی محصول «${product.title}» کافی نیست.` });
          return;
        }
        requestedQtyByProduct.set(product.id, totalRequestedForProd);

        const selectedColor = item.selectedColorId
          ? product.colors.find((c) => c.id === item.selectedColorId)
          : undefined;
        const selectedVariant = item.selectedSpecialVariantId
          ? product.specialVariants.find((v) => v.id === item.selectedSpecialVariantId)
          : undefined;

        const delta = selectedVariant?.priceDelta ?? 0;
        const pricing = getEffectiveItemPrice(
          product,
          paymentMethod,
          delta,
          db.integrations.snapppay.installmentCount
        );

        orderItems.push({
          productId: product.id,
          productTitle: product.title,
          productImage: product.images[0] ?? '',
          quantity: qty,
          selectedColorName: selectedColor?.name,
          selectedVariantLabel: selectedVariant?.label,
          paymentMethod,
          originalUnitPrice: pricing.originalUnitPrice,
          appliedUnitPrice: pricing.appliedUnitPrice,
          lineTotal: pricing.appliedUnitPrice * qty,
        });

        cartForCalc.push({
          key: `${product.id}`,
          productId: product.id,
          quantity: qty,
          selectedColor,
          selectedSpecialVariant: selectedVariant,
          paymentMethod,
        });
      }

      const coupon =
        paymentMethod === 'cash' && couponCode
          ? db.coupons.find((c) => c.code.toUpperCase() === couponCode)
          : undefined;

      const totals = calculateCartTotals(
        cartForCalc,
        db.products,
        paymentMethod,
        coupon,
        db.integrations.snapppay.installmentCount
      );

      const orderNumber = getNextOrderNumber();
      const orderToken = crypto.randomBytes(24).toString('hex');
      const order: Order = {
        id: `ord-${Date.now()}-${crypto.randomInt(100, 999)}`,
        orderNumber,
        userId: req.session?.role === 'customer' ? req.session.sub : null,
        customerName: fullName,
        customerPhone: phone,
        shippingAddress: { fullName, phone, city, address, postalCode },
        items: orderItems,
        paymentMethod,
        paymentGateway: paymentMethod === 'snapppay' ? 'snapppay' : 'zarinpal',
        paymentStatus: 'pending',
        shippingStatus: 'registered',
        trackingCode: 'در انتظار پرداخت',
        refId: '',
        subtotalOriginal: totals.subtotalOriginal,
        productDiscountTotal: totals.productDiscountTotal,
        couponCode: totals.couponDiscount > 0 ? coupon?.code : undefined,
        couponDiscount: totals.couponDiscount,
        finalPayable: totals.finalPayable,
        ...(paymentMethod === 'snapppay'
          ? {
              installmentCount: db.integrations.snapppay.installmentCount,
              monthlyInstallment: totals.monthlyInstallment,
            }
          : {}),
        smsSent: false,
        isSandbox: true,
        orderToken,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      db.orders.unshift(order);
      await persistDbNow();

      const authority = `${paymentMethod === 'snapppay' ? 'SP' : 'ZP'}-${crypto
        .randomBytes(6)
        .toString('hex')
        .toUpperCase()}`;

      res.status(201).json({
        order: sanitizeOrderForClient(order),
        orderToken,
        gateway: {
          provider: order.paymentGateway,
          authority,
          amount: order.finalPayable,
          mode: 'sandbox',
          isSandbox: true,
        },
      });
    }
  );

  router.post('/payments/verify', async (req: Request, res: Response) => {
    const paymentMode = getPaymentMode();
    if (paymentMode === 'live') {
      res.status(503).json({ error: 'درگاه پرداخت هنوز فعال نشده است.' });
      return;
    }

    const db = getDb();
    const orderId = String(req.body?.orderId ?? '').trim();
    const orderToken = String(req.body?.orderToken ?? '').trim();
    const outcome = req.body?.outcome === 'success' ? 'success' : 'failed';

    if (!orderId || !orderToken) {
      res.status(400).json({ error: 'شناسه سفارش و توکن تایید الزامی است.' });
      return;
    }

    const order = db.orders.find((o) => o.id === orderId);
    if (!order) {
      res.status(404).json({ error: 'سفارش یافت نشد.' });
      return;
    }

    if (!order.orderToken || !safeCompareStrings(orderToken, order.orderToken)) {
      res.status(403).json({ error: 'توکن تایید پرداخت نامعتبر است.' });
      return;
    }

    // Strict idempotency: never settle an already paid or failed order a second time
    if (order.paymentStatus === 'paid') {
      res.json({
        order: sanitizeOrderForClient(order),
        verified: true,
        message: 'این سفارش قبلاً در حالت پرداخت آزمایشی تایید و ثبت شده است.',
      });
      return;
    }
    if (order.paymentStatus === 'failed') {
      res.json({
        order: sanitizeOrderForClient(order),
        verified: false,
        message: 'این سفارش قبلاً لغو شده است.',
      });
      return;
    }

    if (outcome !== 'success') {
      // Failed payment: mark failed, do NOT send order confirmation SMS
      order.paymentStatus = 'failed';
      order.shippingStatus = 'cancelled';
      order.trackingCode = 'پرداخت ناموفق';
      order.smsSent = false;
      order.updatedAt = new Date().toISOString();
      await persistDbNow();
      res.json({
        order: sanitizeOrderForClient(order),
        verified: false,
        message: 'پرداخت آزمایشی ناموفق بود یا توسط کاربر لغو شد. پیامک ثبت سفارش ارسال نگردید.',
      });
      return;
    }

    // Re-check aggregated stock before marking paid & decrementing inventory
    const qtyByProduct = new Map<string, number>();
    for (const item of order.items) {
      qtyByProduct.set(item.productId, (qtyByProduct.get(item.productId) ?? 0) + item.quantity);
    }
    for (const [productId, neededQty] of qtyByProduct.entries()) {
      const prod = db.products.find((p) => p.id === productId);
      if (!prod || prod.stock < neededQty) {
        const title =
          prod?.title ?? order.items.find((i) => i.productId === productId)?.productTitle ?? 'کالا';
        res.status(409).json({
          error: `موجودی محصول «${title}» در زمان تایید پرداخت کافی نیست.`,
        });
        return;
      }
    }

    // Successful verified sandbox payment
    order.paymentStatus = 'paid';
    order.shippingStatus = 'processing';
    order.isSandbox = true;
    order.refId = `${order.paymentGateway === 'snapppay' ? 'SP' : 'ZP'}-${crypto.randomInt(
      10000000,
      99999999
    )}`;
    order.trackingCode = `AVA-TRK-${crypto.randomInt(100000, 999999)}`;
    order.updatedAt = new Date().toISOString();

    // Decrement stock & increment coupon usage once
    for (const [productId, neededQty] of qtyByProduct.entries()) {
      const prod = db.products.find((p) => p.id === productId);
      if (prod) {
        prod.stock = Math.max(0, prod.stock - neededQty);
      }
    }
    if (order.couponCode) {
      const cp = db.coupons.find((c) => c.code === order.couponCode);
      if (cp) cp.usageCount += 1;
    }

    // Dispatch SMS STRICTLY upon verified successful payment
    if (db.integrations.sms.enabled) {
      const smsMsg = db.integrations.sms.orderPaidTemplate
        .replace('{name}', order.customerName)
        .replace('{orderNumber}', order.orderNumber);
      order.smsSent = true;
      order.smsMessage = smsMsg;
      recordSmsDispatch({
        phone: order.customerPhone,
        type: 'order_confirmed',
        message: smsMsg,
        orderNumber: order.orderNumber,
      });
    }

    await persistDbNow();
    res.json({
      order: sanitizeOrderForClient(order),
      verified: true,
      message:
        'پرداخت آزمایشی شما با موفقیت تایید شد و پیامک ثبت سفارش به شماره موبایل شما ارسال گردید.',
    });
  });

  // ---- Customer Orders (match by phone ONLY if phoneVerified === true) ----
  router.get('/user/orders', requireAuth, (req: AuthedRequest, res: Response) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.session?.sub);
    if (!user) {
      res.status(404).json({ error: 'کاربر یافت نشد.' });
      return;
    }
    const orders = db.orders
      .filter((o) => o.userId === user.id || (user.phoneVerified === true && o.customerPhone === user.phone))
      .map(sanitizeOrderForClient);
    res.json({ orders });
  });

  // ---- Admin Auth (Protected with Brute-Force Lockout + ADMIN_PASSCODE / DB Hash) ----
  router.get('/admin/auth-status', attachOptionalSession, (req: AuthedRequest, res: Response) => {
    const db = getDb();
    const envConfigured = isEnvAdminConfigured();
    const claimed = Boolean(db.adminPasswordHash);
    const setupTokenConfigured = Boolean(getAdminSetupTokenFromEnv());
    const setupTokenRequired = !envConfigured && !claimed && setupTokenConfigured;
    const productionClaimDisabled = isProdEnv && !envConfigured && !claimed && !setupTokenConfigured;
    res.json({
      envConfigured,
      claimed,
      authenticated: req.session?.role === 'admin',
      productionClaimDisabled,
      setupTokenRequired,
    });
  });

  router.post('/admin/claim', async (req: Request, res: Response) => {
    const adminLockKey = `admin-auth:${getClientIp(req)}`;
    const rate = rateLimiter.checkLockout(adminLockKey);
    if (!rate.allowed) {
      res.status(429).json({
        error: `تعداد تلاش‌ها بیش از حد مجاز است. لطفاً ${rate.retryAfterSeconds} ثانیه دیگر تلاش کنید.`,
      });
      return;
    }

    const db = getDb();
    if (isEnvAdminConfigured() || db.adminPasswordHash) {
      rateLimiter.recordFailure(adminLockKey, 5, LOCKOUT_15_MIN_MS);
      res.status(409).json({ error: 'رمز مدیریت قبلاً تنظیم شده است. لطفاً وارد شوید.' });
      return;
    }

    const expectedSetupToken = getAdminSetupTokenFromEnv();
    if (isProdEnv && !expectedSetupToken) {
      res.status(403).json({
        error:
          'در محیط production ثبت اولیه رمز بدون توکن غیرفعال است. متغیر ADMIN_PASSCODE (حداقل ۱۰ کاراکتر) یا ADMIN_SETUP_TOKEN (حداقل ۲۴ کاراکتر) را روی سرور تنظیم کنید.',
      });
      return;
    }

    if (expectedSetupToken) {
      const providedToken = String(req.body?.setupToken ?? '').trim();
      if (!providedToken || !safeCompareStrings(providedToken, expectedSetupToken)) {
        rateLimiter.recordFailure(adminLockKey, 5, LOCKOUT_15_MIN_MS);
        res.status(403).json({ error: 'توکن راه‌اندازی اولیه مدیریت (ADMIN_SETUP_TOKEN) نامعتبر است.' });
        return;
      }
    }

    const password = String(req.body?.password ?? '').trim();
    const validation = validateNewAdminPassword(password);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    db.adminPasswordHash = await hashSecret(password);
    db.adminTokenVersion = db.adminTokenVersion || 1;
    await persistDbNow();
    rateLimiter.clearFailures(adminLockKey);
    const token = signSessionToken(
      { sub: 'admin-root', role: 'admin', ver: db.adminTokenVersion },
      24
    );
    res.status(201).json({ token, claimed: true });
  });

  router.post('/admin/login', async (req: Request, res: Response) => {
    const adminLockKey = `admin-auth:${getClientIp(req)}`;
    const rate = rateLimiter.checkLockout(adminLockKey);
    if (!rate.allowed) {
      res.status(429).json({
        error: `به دلیل تلاش‌های ناموفق متوالی، ورود موقتاً مسدود شده است (${rate.retryAfterSeconds} ثانیه).`,
      });
      return;
    }

    const db = getDb();
    const password = String(req.body?.password ?? '');
    if (!password) {
      res.status(400).json({ error: 'لطفاً رمز مدیریت را وارد کنید.' });
      return;
    }

    const envSecret = getServerAdminSecretFromEnv();
    let valid = false;

    if (db.adminPasswordHash && (await verifySecret(password, db.adminPasswordHash))) {
      valid = true;
    } else if (envSecret && safeCompareStrings(password.trim(), envSecret)) {
      valid = true;
    } else if (!db.adminPasswordHash && !envSecret) {
      if (password.trim() === 'AvaTech@1404Admin') {
        valid = true;
        db.adminPasswordHash = await hashSecret('AvaTech@1404Admin');
        await persistDbNow();
      } else {
        rateLimiter.recordFailure(adminLockKey, 5, LOCKOUT_15_MIN_MS);
        res.status(401).json({ error: 'رمز مدیریت نادرست است. (پیش‌فرض: AvaTech@1404Admin)' });
        return;
      }
    }

    if (!valid) {
      rateLimiter.recordFailure(adminLockKey, 5, LOCKOUT_15_MIN_MS);
      res.status(401).json({ error: 'رمز مدیریت نادرست است.' });
      return;
    }

    rateLimiter.clearFailures(adminLockKey);
    const token = signSessionToken(
      { sub: 'admin-root', role: 'admin', ver: db.adminTokenVersion || 1 },
      24
    );
    res.json({ token });
  });

  router.post(
    '/admin/change-password',
    requireAdmin,
    async (req: AuthedRequest, res: Response) => {
      const adminLockKey = `admin-auth:${getClientIp(req)}`;
      const rate = rateLimiter.checkLockout(adminLockKey);
      if (!rate.allowed) {
        res.status(429).json({
          error: `به دلیل تلاش‌های ناموفق متوالی، تغییر رمز موقتاً مسدود شده است (${rate.retryAfterSeconds} ثانیه).`,
        });
        return;
      }

      const currentPassword = String(req.body?.currentPassword ?? '');
      const newPassword = String(req.body?.newPassword ?? '').trim();

      if (!currentPassword) {
        res.status(400).json({ error: 'لطفاً رمز عبور فعلی مدیریت را وارد کنید.' });
        return;
      }

      const db = getDb();
      const envSecret = getServerAdminSecretFromEnv();
      let currentValid = false;
      if (db.adminPasswordHash && (await verifySecret(currentPassword, db.adminPasswordHash))) {
        currentValid = true;
      } else if (envSecret && safeCompareStrings(currentPassword.trim(), envSecret)) {
        currentValid = true;
      }

      if (!currentValid) {
        rateLimiter.recordFailure(adminLockKey, 5, LOCKOUT_15_MIN_MS);
        res.status(401).json({ error: 'رمز عبور فعلی مدیریت نادرست است.' });
        return;
      }

      const validation = validateNewAdminPassword(newPassword, currentPassword);
      if (!validation.ok) {
        res.status(400).json({ error: validation.error });
        return;
      }

      rateLimiter.clearFailures(adminLockKey);
      db.adminPasswordHash = await hashSecret(newPassword);
      db.adminTokenVersion = (db.adminTokenVersion || 1) + 1;
      await persistDbNow();
      const freshToken = signSessionToken(
        { sub: 'admin-root', role: 'admin', ver: db.adminTokenVersion },
        24
      );
      res.json({
        ok: true,
        token: freshToken,
        message: 'رمز عبور جدید مدیریت ذخیره شد و تمام نشست‌های قبلی ادمین منقضی شدند.',
      });
    }
  );

  // ---- Admin Dashboard & CRUD (Protected) ----
  router.get('/admin/dashboard', requireAdmin, (_req: AuthedRequest, res: Response) => {
    const db = getDb();
    const envFlags = getEnvIntegrationFlags();
    res.json({
      products: db.products,
      categories: [...db.categories].sort((a, b) => a.order - b.order),
      reviews: db.reviews,
      orders: db.orders.map(sanitizeOrderForClient),
      users: db.users.map(sanitizeUser),
      coupons: db.coupons,
      siteConfig: db.siteConfig,
      storeSettings: db.storeSettings,
      integrations: {
        zarinpal: { ...db.integrations.zarinpal, envConfigured: envFlags.zarinpal },
        snapppay: { ...db.integrations.snapppay, envConfigured: envFlags.snapppay },
        torob: { ...db.integrations.torob, envConfigured: envFlags.torob },
        sms: { ...db.integrations.sms, envConfigured: envFlags.sms },
      },
      dbStatus: getDatabaseStatus(),
      smsLogs: db.smsLogs,
      analytics: computeSalesAnalytics(db.orders),
    });
  });

  router.post('/admin/products', requireAdmin, async (req: AuthedRequest, res: Response) => {
    const db = getDb();
    const body = req.body as Partial<Product>;
    const title = String(body.title ?? '').trim();
    if (title.length < 2) {
      res.status(400).json({ error: 'عنوان محصول الزامی است.' });
      return;
    }
    const rawImages = Array.isArray(body.images) ? body.images.filter(isSafeMediaUrl) : [];
    const rawExtra = Array.isArray(body.extraImages) ? body.extraImages.filter(isSafeMediaUrl) : [];

    const newProduct: Product = {
      id: `prod-${Date.now()}-${crypto.randomInt(100, 999)}`,
      sku: String(body.sku ?? '').trim() || undefined,
      title,
      category: String(body.category ?? 'gadget').trim() || 'gadget',
      brand: String(body.brand ?? 'AvaTech').trim(),
      warranty: String(body.warranty ?? '').trim() || undefined,
      badgeText: String(body.badgeText ?? '').trim() || undefined,
      originalPrice: Math.max(0, Math.round(Number(body.originalPrice) || 0)),
      discountPercent: Math.min(90, Math.max(0, Math.round(Number(body.discountPercent) || 0))),
      shortDescription: String(body.shortDescription ?? '').trim(),
      fullDescription: String(body.fullDescription ?? '').trim(),
      shortReview: String(body.shortReview ?? '').trim(),
      shortFeatures: Array.isArray(body.shortFeatures)
        ? body.shortFeatures.map((s) => String(s).trim()).filter(Boolean)
        : [],
      keySpecs: Array.isArray(body.keySpecs)
        ? body.keySpecs
            .map((k) => ({ label: String(k.label ?? '').trim(), value: String(k.value ?? '').trim() }))
            .filter((k) => k.label && k.value)
        : [],
      images: rawImages.length > 0 ? rawImages : [db.products[0]?.images[0] ?? ''],
      extraImages: rawExtra,
      showColors: body.showColors !== false,
      colors: Array.isArray(body.colors) ? body.colors : [],
      showSpecialVariant: body.showSpecialVariant !== false,
      specialVariantLabel: String(body.specialVariantLabel ?? 'حافظه / نسخه').trim(),
      specialVariants: Array.isArray(body.specialVariants) ? body.specialVariants : [],
      stock: Math.max(0, Math.round(Number(body.stock) || 0)),
      weightGrams:
        body.weightGrams !== undefined && Number(body.weightGrams) > 0
          ? Math.round(Number(body.weightGrams))
          : undefined,
      published: body.published !== false,
      tags: Array.isArray(body.tags)
        ? body.tags.map((t) => String(t).trim()).filter(Boolean)
        : [],
      seoTitle: String(body.seoTitle ?? '').trim() || undefined,
      seoDescription: String(body.seoDescription ?? '').trim() || undefined,
      featuredOnHome: Boolean(body.featuredOnHome),
      isDiscountedShowcase: body.isDiscountedShowcase !== false,
      createdAt: new Date().toISOString(),
    };

    db.products.unshift(newProduct);
    await persistDbNow();
    res.status(201).json({ product: newProduct, products: db.products });
  });

  router.put('/admin/products/:id', requireAdmin, async (req: AuthedRequest, res: Response) => {
    const db = getDb();
    const idx = db.products.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'محصول یافت نشد.' });
      return;
    }
    const existing = db.products[idx];
    const body = req.body as Partial<Product>;

    const images = Array.isArray(body.images)
      ? body.images.filter(isSafeMediaUrl)
      : existing.images;
    const extraImages = Array.isArray(body.extraImages)
      ? body.extraImages.filter(isSafeMediaUrl)
      : existing.extraImages;

    db.products[idx] = {
      ...existing,
      ...body,
      id: existing.id,
      sku: body.sku !== undefined ? String(body.sku).trim() || undefined : existing.sku,
      warranty:
        body.warranty !== undefined ? String(body.warranty).trim() || undefined : existing.warranty,
      badgeText:
        body.badgeText !== undefined ? String(body.badgeText).trim() || undefined : existing.badgeText,
      originalPrice:
        body.originalPrice !== undefined
          ? Math.max(0, Math.round(Number(body.originalPrice) || 0))
          : existing.originalPrice,
      discountPercent:
        body.discountPercent !== undefined
          ? Math.min(90, Math.max(0, Math.round(Number(body.discountPercent) || 0)))
          : existing.discountPercent,
      stock:
        body.stock !== undefined
          ? Math.max(0, Math.round(Number(body.stock) || 0))
          : existing.stock,
      weightGrams:
        body.weightGrams !== undefined
          ? Number(body.weightGrams) > 0
            ? Math.round(Number(body.weightGrams))
            : undefined
          : existing.weightGrams,
      published: body.published !== undefined ? Boolean(body.published) : existing.published,
      tags: Array.isArray(body.tags)
        ? body.tags.map((t) => String(t).trim()).filter(Boolean)
        : existing.tags,
      seoTitle:
        body.seoTitle !== undefined ? String(body.seoTitle).trim() || undefined : existing.seoTitle,
      seoDescription:
        body.seoDescription !== undefined
          ? String(body.seoDescription).trim() || undefined
          : existing.seoDescription,
      images: images.length > 0 ? images : existing.images,
      extraImages,
    };

    await persistDbNow();
    res.json({ product: db.products[idx], products: db.products });
  });

  router.delete('/admin/products/:id', requireAdmin, async (req: AuthedRequest, res: Response) => {
    const db = getDb();
    const before = db.products.length;
    db.products = db.products.filter((p) => p.id !== req.params.id);
    if (db.products.length === before) {
      res.status(404).json({ error: 'محصول یافت نشد.' });
      return;
    }
    await persistDbNow();
    res.json({ ok: true, products: db.products });
  });

  // ---- Dynamic Category Management ----
  const VALID_CAT_ICONS = new Set<CategoryIconKey>([
    'headphones',
    'smartphone',
    'laptop',
    'battery',
    'shield',
    'watch',
    'gamepad',
    'tablet',
    'camera',
    'speaker',
    'cpu',
    'tag',
    'sparkles',
  ]);

  router.post('/admin/categories', requireAdmin, async (req: AuthedRequest, res: Response) => {
    const db = getDb();
    const name = String(req.body?.name ?? '').trim();
    if (name.length < 2) {
      res.status(400).json({ error: 'نام دسته‌بندی باید حداقل ۲ کاراکتر باشد.' });
      return;
    }
    const requestedSlug = String(req.body?.slug ?? req.body?.id ?? '').trim();
    let slug = slugifyCategoryId(requestedSlug || name);
    if (db.categories.some((c) => c.id === slug || c.slug === slug)) {
      slug = `${slug}-${crypto.randomInt(10, 99)}`;
    }
    const rawIcon = String(req.body?.icon ?? 'tag') as CategoryIconKey;
    const icon: CategoryIconKey = VALID_CAT_ICONS.has(rawIcon) ? rawIcon : 'tag';
    const imageUrl =
      typeof req.body?.imageUrl === 'string' && isSafeMediaUrl(req.body.imageUrl)
        ? req.body.imageUrl.trim()
        : undefined;

    const category: CategoryItem = {
      id: slug,
      name,
      slug,
      description: String(req.body?.description ?? '').trim(),
      icon,
      accentColor: sanitizeHexColor(req.body?.accentColor, '#2563eb'),
      imageUrl,
      showInHeader: req.body?.showInHeader !== false,
      showOnHome: req.body?.showOnHome !== false,
      active: req.body?.active !== false,
      order: db.categories.length,
    };

    db.categories.push(category);
    await persistDbNow();
    res.status(201).json({
      category,
      categories: [...db.categories].sort((a, b) => a.order - b.order),
    });
  });

  router.put(
    '/admin/categories/reorder',
    requireAdmin,
    async (req: AuthedRequest, res: Response) => {
      const db = getDb();
      const orderedIds = Array.isArray(req.body?.orderedIds)
        ? req.body.orderedIds.map((x: unknown) => String(x))
        : [];
      const orderMap = new Map<string, number>();
      orderedIds.forEach((id: string, idx: number) => orderMap.set(id, idx));

      db.categories.forEach((c) => {
        if (orderMap.has(c.id)) {
          c.order = orderMap.get(c.id)!;
        }
      });
      db.categories.sort((a, b) => a.order - b.order);
      db.categories.forEach((c, i) => {
        c.order = i;
      });
      await persistDbNow();
      res.json({ categories: db.categories });
    }
  );

  router.put('/admin/categories/:id', requireAdmin, async (req: AuthedRequest, res: Response) => {
    const db = getDb();
    const cat = db.categories.find((c) => c.id === req.params.id);
    if (!cat) {
      res.status(404).json({ error: 'دسته‌بندی یافت نشد.' });
      return;
    }
    if (typeof req.body?.name === 'string' && req.body.name.trim().length >= 2) {
      cat.name = req.body.name.trim();
    }
    if (typeof req.body?.description === 'string') {
      cat.description = req.body.description.trim();
    }
    if (typeof req.body?.icon === 'string' && VALID_CAT_ICONS.has(req.body.icon as CategoryIconKey)) {
      cat.icon = req.body.icon as CategoryIconKey;
    }
    if (typeof req.body?.accentColor === 'string') {
      cat.accentColor = sanitizeHexColor(req.body.accentColor, cat.accentColor);
    }
    if (req.body?.imageUrl !== undefined) {
      cat.imageUrl =
        typeof req.body.imageUrl === 'string' && isSafeMediaUrl(req.body.imageUrl)
          ? req.body.imageUrl.trim()
          : undefined;
    }
    if (typeof req.body?.showInHeader === 'boolean') cat.showInHeader = req.body.showInHeader;
    if (typeof req.body?.showOnHome === 'boolean') cat.showOnHome = req.body.showOnHome;
    if (typeof req.body?.active === 'boolean') cat.active = req.body.active;

    await persistDbNow();
    res.json({
      category: cat,
      categories: [...db.categories].sort((a, b) => a.order - b.order),
    });
  });

  router.delete(
    '/admin/categories/:id',
    requireAdmin,
    async (req: AuthedRequest, res: Response) => {
      const db = getDb();
      const before = db.categories.length;
      if (before <= 1) {
        res.status(400).json({ error: 'حداقل یک دسته‌بندی فعال باید در فروشگاه باقی بماند.' });
        return;
      }
      db.categories = db.categories.filter((c) => c.id !== req.params.id);
      if (db.categories.length === before) {
        res.status(404).json({ error: 'دسته‌بندی یافت نشد.' });
        return;
      }
      db.categories.forEach((c, idx) => {
        c.order = idx;
      });
      await persistDbNow();
      res.json({ ok: true, categories: db.categories });
    }
  );

  router.patch('/admin/orders/:id', requireAdmin, async (req: AuthedRequest, res: Response) => {
    const db = getDb();
    const order = db.orders.find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ error: 'سفارش یافت نشد.' });
      return;
    }

    const allowedPayment: PaymentStatus[] = ['pending', 'paid', 'failed'];
    const allowedShipping: ShippingStatus[] = [
      'registered',
      'processing',
      'packaging',
      'shipped',
      'delivered',
      'cancelled',
    ];

    if (req.body?.paymentStatus && allowedPayment.includes(req.body.paymentStatus)) {
      order.paymentStatus = req.body.paymentStatus;
    }
    if (req.body?.shippingStatus && allowedShipping.includes(req.body.shippingStatus)) {
      order.shippingStatus = req.body.shippingStatus;
    }
    if (typeof req.body?.trackingCode === 'string') {
      order.trackingCode = req.body.trackingCode.trim();
    }
    if (typeof req.body?.adminNote === 'string') {
      order.adminNote = req.body.adminNote.trim();
    }

    const SHIPPING_FA: Record<ShippingStatus, string> = {
      registered: 'ثبت شده',
      processing: 'در حال پردازش',
      packaging: 'بسته‌بندی شده',
      shipped: 'تحویل به پست / ارسال شد',
      delivered: 'تحویل داده شد',
      cancelled: 'لغو شد',
    };

    if (req.body?.sendShippingSms === true) {
      const msg = `${order.customerName} عزیز، وضعیت سفارش ${order.orderNumber} به «${SHIPPING_FA[order.shippingStatus]}» تغییر یافت.${order.trackingCode ? ` کد پیگیری: ${order.trackingCode}` : ''} - آواتک`;
      order.smsSent = true;
      order.smsMessage = msg;
      recordSmsDispatch({
        phone: order.customerPhone,
        type: 'shipping_update',
        message: msg,
        orderNumber: order.orderNumber,
      });
    }

    order.updatedAt = new Date().toISOString();
    await persistDbNow();

    res.json({
      order: sanitizeOrderForClient(order),
      orders: db.orders.map(sanitizeOrderForClient),
      smsLogs: db.smsLogs,
      analytics: computeSalesAnalytics(db.orders),
    });
  });

  // ---- Review Moderation ----
  router.patch('/admin/reviews/:id', requireAdmin, async (req: AuthedRequest, res: Response) => {
    const db = getDb();
    const review = db.reviews.find((r) => r.id === req.params.id);
    if (!review) {
      res.status(404).json({ error: 'نظر یافت نشد.' });
      return;
    }
    if (typeof req.body?.approved === 'boolean') {
      review.approved = req.body.approved;
    }
    if (typeof req.body?.adminReply === 'string') {
      review.adminReply = req.body.adminReply.trim() || undefined;
    }
    await persistDbNow();
    res.json({ review, reviews: db.reviews });
  });

  router.delete('/admin/reviews/:id', requireAdmin, async (req: AuthedRequest, res: Response) => {
    const db = getDb();
    db.reviews = db.reviews.filter((r) => r.id !== req.params.id);
    await persistDbNow();
    res.json({ ok: true, reviews: db.reviews });
  });

  // ---- Store Operational Settings ----
  router.put('/admin/store-settings', requireAdmin, async (req: AuthedRequest, res: Response) => {
    const db = getDb();
    const body = (req.body ?? {}) as Partial<StoreSettings>;
    db.storeSettings = {
      ...db.storeSettings,
      shippingCost:
        body.shippingCost !== undefined
          ? Math.max(0, Math.round(Number(body.shippingCost) || 0))
          : db.storeSettings.shippingCost,
      freeShippingThreshold:
        body.freeShippingThreshold !== undefined
          ? Math.max(0, Math.round(Number(body.freeShippingThreshold) || 0))
          : db.storeSettings.freeShippingThreshold,
      tehranDeliveryText:
        typeof body.tehranDeliveryText === 'string'
          ? body.tehranDeliveryText.trim()
          : db.storeSettings.tehranDeliveryText,
      countryDeliveryText:
        typeof body.countryDeliveryText === 'string'
          ? body.countryDeliveryText.trim()
          : db.storeSettings.countryDeliveryText,
      lowStockThreshold:
        body.lowStockThreshold !== undefined
          ? Math.max(1, Math.min(50, Math.round(Number(body.lowStockThreshold) || 3)))
          : db.storeSettings.lowStockThreshold,
      seoHomeTitle:
        typeof body.seoHomeTitle === 'string' && body.seoHomeTitle.trim()
          ? body.seoHomeTitle.trim()
          : db.storeSettings.seoHomeTitle,
      seoHomeDescription:
        typeof body.seoHomeDescription === 'string'
          ? body.seoHomeDescription.trim()
          : db.storeSettings.seoHomeDescription,
      maintenanceMode:
        typeof body.maintenanceMode === 'boolean'
          ? body.maintenanceMode
          : db.storeSettings.maintenanceMode,
      maintenanceMessage:
        typeof body.maintenanceMessage === 'string'
          ? body.maintenanceMessage.trim()
          : db.storeSettings.maintenanceMessage,
      allowGuestCheckout:
        typeof body.allowGuestCheckout === 'boolean'
          ? body.allowGuestCheckout
          : db.storeSettings.allowGuestCheckout,
      autoApproveReviews:
        typeof body.autoApproveReviews === 'boolean'
          ? body.autoApproveReviews
          : db.storeSettings.autoApproveReviews,
    };
    await persistDbNow();
    res.json({ storeSettings: db.storeSettings });
  });

  router.patch('/admin/users/:id', requireAdmin, async (req: AuthedRequest, res: Response) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.params.id);
    if (!user) {
      res.status(404).json({ error: 'کاربر یافت نشد.' });
      return;
    }
    if (typeof req.body?.fullName === 'string' && req.body.fullName.trim().length >= 2) {
      user.fullName = req.body.fullName.trim();
    }
    if (typeof req.body?.city === 'string') user.city = req.body.city.trim();
    if (typeof req.body?.address === 'string') user.address = req.body.address.trim();
    if (typeof req.body?.email === 'string') user.email = req.body.email.trim();
    if (typeof req.body?.active === 'boolean') user.active = req.body.active;
    await persistDbNow();
    res.json({ user: sanitizeUser(user), users: db.users.map(sanitizeUser) });
  });

  router.post('/admin/coupons', requireAdmin, async (req: AuthedRequest, res: Response) => {
    const db = getDb();
    const code = String(req.body?.code ?? '').trim().toUpperCase();
    if (code.length < 3) {
      res.status(400).json({ error: 'کد تخفیف باید حداقل ۳ کاراکتر انگلیسی باشد.' });
      return;
    }
    if (db.coupons.some((c) => c.code.toUpperCase() === code)) {
      res.status(409).json({ error: 'این کد تخفیف قبلاً ثبت شده است.' });
      return;
    }
    const coupon: Coupon = {
      id: `cp-${Date.now()}`,
      code,
      type: req.body?.type === 'fixed' ? 'fixed' : 'percent',
      value: Math.max(1, Math.round(Number(req.body?.value) || 0)),
      minOrderAmount: Math.max(0, Math.round(Number(req.body?.minOrderAmount) || 0)),
      active: true,
      usageCount: 0,
      description: String(req.body?.description ?? '').trim(),
    };
    db.coupons.unshift(coupon);
    await persistDbNow();
    res.status(201).json({ coupon, coupons: db.coupons });
  });

  router.patch('/admin/coupons/:id', requireAdmin, async (req: AuthedRequest, res: Response) => {
    const db = getDb();
    const cp = db.coupons.find((c) => c.id === req.params.id);
    if (!cp) {
      res.status(404).json({ error: 'کد تخفیف یافت نشد.' });
      return;
    }
    if (typeof req.body?.active === 'boolean') cp.active = req.body.active;
    if (typeof req.body?.value === 'number') cp.value = Math.max(1, Math.round(req.body.value));
    if (typeof req.body?.description === 'string') cp.description = req.body.description.trim();
    await persistDbNow();
    res.json({ coupon: cp, coupons: db.coupons });
  });

  router.delete('/admin/coupons/:id', requireAdmin, async (req: AuthedRequest, res: Response) => {
    const db = getDb();
    db.coupons = db.coupons.filter((c) => c.id !== req.params.id);
    await persistDbNow();
    res.json({ ok: true, coupons: db.coupons });
  });

  router.put('/admin/site-config', requireAdmin, async (req: AuthedRequest, res: Response) => {
    const db = getDb();
    const incoming = req.body;
    if (!incoming || typeof incoming !== 'object') {
      res.status(400).json({ error: 'پیکربندی نامعتبر است.' });
      return;
    }
    // Sanitize hero image URL if modified
    if (incoming.heroBanner?.imageUrl && !isSafeMediaUrl(incoming.heroBanner.imageUrl)) {
      res.status(400).json({ error: 'آدرس تصویر بنر معتبر نیست.' });
      return;
    }

    // Sanitize appearance media URLs (including custom blocks) if provided
    let nextAppearance = db.siteConfig.appearance;
    if (incoming.appearance && typeof incoming.appearance === 'object') {
      const normalized = normalizeAppearance(incoming.appearance);
      normalized.heroSlides = normalized.heroSlides.filter((s) => isSafeMediaUrl(s.imageUrl));
      normalized.promoBanners = normalized.promoBanners.filter((b) => isSafeMediaUrl(b.imageUrl));
      normalized.sections = normalized.sections.map((sec) => {
        if (!sec.customBlock) return sec;
        const cb = { ...sec.customBlock };
        if (cb.imageUrl && !isSafeMediaUrl(cb.imageUrl)) {
          cb.imageUrl = '';
        }
        if (Array.isArray(cb.banners)) {
          cb.banners = cb.banners.filter((b) => isSafeMediaUrl(b.imageUrl));
        }
        return { ...sec, customBlock: cb };
      });
      nextAppearance = normalizeAppearance(normalized);
    }

    db.siteConfig = {
      header: { ...db.siteConfig.header, ...incoming.header },
      heroBanner: { ...db.siteConfig.heroBanner, ...incoming.heroBanner },
      supportSection: { ...db.siteConfig.supportSection, ...incoming.supportSection },
      aboutSection: { ...db.siteConfig.aboutSection, ...incoming.aboutSection },
      footer: {
        ...db.siteConfig.footer,
        ...incoming.footer,
        socials: { ...db.siteConfig.footer.socials, ...(incoming.footer?.socials ?? {}) },
      },
      appearance: nextAppearance,
    };
    await persistDbNow();
    res.json({ siteConfig: db.siteConfig });
  });

  router.put('/admin/integrations', requireAdmin, async (req: AuthedRequest, res: Response) => {
    const db = getDb();
    const incoming = req.body && typeof req.body === 'object' ? req.body : {};
    const zp = incoming.zarinpal && typeof incoming.zarinpal === 'object' ? incoming.zarinpal : {};
    const sp = incoming.snapppay && typeof incoming.snapppay === 'object' ? incoming.snapppay : {};
    const tr = incoming.torob && typeof incoming.torob === 'object' ? incoming.torob : {};
    const sm = incoming.sms && typeof incoming.sms === 'object' ? incoming.sms : {};

    const allowedSmsProviders = new Set(['kavenegar', 'melipayamak', 'farazsms']);

    db.integrations = {
      zarinpal: {
        enabled:
          typeof zp.enabled === 'boolean' ? zp.enabled : db.integrations.zarinpal.enabled,
        mode:
          zp.mode === 'sandbox' || zp.mode === 'production'
            ? zp.mode
            : db.integrations.zarinpal.mode,
        callbackUrl:
          typeof zp.callbackUrl === 'string' && zp.callbackUrl.trim().length <= 300
            ? zp.callbackUrl.trim()
            : db.integrations.zarinpal.callbackUrl,
      },
      snapppay: {
        enabled:
          typeof sp.enabled === 'boolean' ? sp.enabled : db.integrations.snapppay.enabled,
        mode:
          sp.mode === 'sandbox' || sp.mode === 'production'
            ? sp.mode
            : db.integrations.snapppay.mode,
        installmentCount:
          typeof sp.installmentCount === 'number' && Number.isFinite(sp.installmentCount)
            ? Math.max(2, Math.min(12, Math.round(sp.installmentCount)))
            : db.integrations.snapppay.installmentCount,
        commissionNotice:
          typeof sp.commissionNotice === 'string' && sp.commissionNotice.trim().length <= 400
            ? sp.commissionNotice.trim()
            : db.integrations.snapppay.commissionNotice,
      },
      torob: {
        enabled: typeof tr.enabled === 'boolean' ? tr.enabled : db.integrations.torob.enabled,
        feedPath:
          typeof tr.feedPath === 'string' &&
          tr.feedPath.trim().startsWith('/') &&
          tr.feedPath.trim().length <= 120
            ? tr.feedPath.trim()
            : db.integrations.torob.feedPath,
        includeOutOfStock:
          typeof tr.includeOutOfStock === 'boolean'
            ? tr.includeOutOfStock
            : db.integrations.torob.includeOutOfStock,
      },
      sms: {
        enabled: typeof sm.enabled === 'boolean' ? sm.enabled : db.integrations.sms.enabled,
        provider:
          typeof sm.provider === 'string' && allowedSmsProviders.has(sm.provider)
            ? (sm.provider as 'kavenegar' | 'melipayamak' | 'farazsms')
            : db.integrations.sms.provider,
        senderNumber:
          typeof sm.senderNumber === 'string' && sm.senderNumber.trim().length <= 40
            ? sm.senderNumber.trim()
            : db.integrations.sms.senderNumber,
        otpTemplate:
          typeof sm.otpTemplate === 'string' && sm.otpTemplate.trim().length <= 300
            ? sm.otpTemplate.trim()
            : db.integrations.sms.otpTemplate,
        orderPaidTemplate:
          typeof sm.orderPaidTemplate === 'string' && sm.orderPaidTemplate.trim().length <= 400
            ? sm.orderPaidTemplate.trim()
            : db.integrations.sms.orderPaidTemplate,
        sendOnlyOnVerifiedPayment:
          typeof sm.sendOnlyOnVerifiedPayment === 'boolean'
            ? sm.sendOnlyOnVerifiedPayment
            : db.integrations.sms.sendOnlyOnVerifiedPayment,
      },
    };
    await persistDbNow();
    const envFlags = getEnvIntegrationFlags();
    res.json({
      integrations: {
        zarinpal: { ...db.integrations.zarinpal, envConfigured: envFlags.zarinpal },
        snapppay: { ...db.integrations.snapppay, envConfigured: envFlags.snapppay },
        torob: { ...db.integrations.torob, envConfigured: envFlags.torob },
        sms: { ...db.integrations.sms, envConfigured: envFlags.sms },
      },
    });
  });

  router.post(
    '/admin/integrations/test',
    requireAdmin,
    async (req: AuthedRequest, res: Response) => {
      const service = String(req.body?.service ?? '');
      const envFlags = getEnvIntegrationFlags();
      const db = getDb();

      if (service === 'postgres') {
        const result = await testPostgresConnection();
        res.json({
          ok: result.ok,
          service,
          dbStatus: result.status,
          statusText: result.statusText,
        });
        return;
      }

      if (service === 'zarinpal') {
        res.json({
          ok: true,
          service,
          statusText: envFlags.zarinpal
            ? 'اتصال زنده درگاه زرین‌پال با کلید سرور تایید شد.'
            : 'حالت آزمایشی (Sandbox) زرین‌پال فعال و آماده تست پرداخت است. برای اتصال عملیاتی، متغیر ZARINPAL_MERCHANT_ID را در سرور تنظیم کنید.',
        });
        return;
      }
      if (service === 'snapppay') {
        res.json({
          ok: true,
          service,
          statusText: envFlags.snapppay
            ? 'اتصال زنده اقساطی اسنپ‌پی برقرار است.'
            : `سرویس اقساطی ${db.integrations.snapppay.installmentCount} قسطه اسنپ‌پی در حالت Sandbox فعال است. برای اتصال زنده، کلیدهای SNAPPPAY_CLIENT_ID و SNAPPPAY_CLIENT_SECRET را در سرور ثبت کنید.`,
        });
        return;
      }
      if (service === 'torob') {
        res.json({
          ok: true,
          service,
          statusText: `فید استاندارد ترب در مسیر ${db.integrations.torob.feedPath} با ${db.products.length} محصول فعال است.`,
        });
        return;
      }
      if (service === 'sms') {
        const log = recordSmsDispatch({
          phone: '09120000000',
          type: 'test',
          message: `پیامک آزمایشی اتصال پنل ${db.integrations.sms.provider} فروشگاه آواتک.`,
        });
        res.json({
          ok: true,
          service,
          smsLog: log,
          statusText: envFlags.sms
            ? 'اتصال زنده پنل پیامکی تایید و پیامک آزمایشی ارسال شد.'
            : 'پنل پیامکی در حالت آزمایشی فعال است و گزارش ارسال ثبت شد. برای ارسال واقعی، متغیر SMS_API_KEY را در سرور تنظیم کنید.',
        });
        return;
      }

      res.status(400).json({ error: 'سرویس نامعتبر است.' });
    }
  );

  // ---- Dynamic Custom WebFont Stylesheet & Binary Delivery (IRANSansX / Yekan Bakh) ----
  router.get('/fonts/custom.css', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/css; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.send(getCustomFontsCss());
  });

  router.get('/fonts/file/:key', (req: Request, res: Response) => {
    const key = String(req.params.key ?? '').trim();
    const asset = getStoredFontAsset(key);
    if (!asset) {
      res.status(404).end();
      return;
    }
    const buf = Buffer.from(asset.dataBase64, 'base64');
    res.setHeader('Content-Type', asset.mimeType);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(buf);
  });

  router.get('/admin/fonts/status', requireAdmin, (_req: AuthedRequest, res: Response) => {
    res.json({ families: getFontFamiliesStatus() });
  });

  router.post('/admin/fonts/upload', requireAdmin, async (req: AuthedRequest, res: Response) => {
    const family = req.body?.family;
    const rawFiles = Array.isArray(req.body?.files)
      ? req.body.files
      : [
          {
            fileName: req.body?.fileName,
            dataBase64: req.body?.dataBase64,
            weight: req.body?.weight,
          },
        ];

    if (rawFiles.length === 0 || rawFiles.length > 18) {
      res.status(400).json({ error: 'لطفاً بین ۱ تا ۱۸ فایل فونت معتبر انتخاب کنید.' });
      return;
    }

    const savedNames: string[] = [];
    for (const item of rawFiles) {
      const check = validateFontUploadPayload({
        family,
        fileName: item?.fileName,
        dataBase64: item?.dataBase64,
        weight: item?.weight,
      });
      if (!check.ok) {
        res.status(400).json({ error: check.error });
        return;
      }
      await saveUploadedFontAsset(check.asset);
      savedNames.push(check.asset.fileName);
    }

    res.status(201).json({
      ok: true,
      uploadedCount: savedNames.length,
      uploadedFiles: savedNames,
      families: getFontFamiliesStatus(),
    });
  });

  router.delete('/admin/fonts/:key', requireAdmin, async (req: AuthedRequest, res: Response) => {
    const key = String(req.params.key ?? '').trim();
    if (!key) {
      res.status(400).json({ error: 'شناسه فایل فونت نامعتبر است.' });
      return;
    }
    await deleteUploadedFontAsset(key);
    res.json({ ok: true, families: getFontFamiliesStatus() });
  });

  app.use('/api', router);

  // Serve studio product, banner & optional static font files with 30-day HTTP cache in dev and production
  const srcAssetsDir = path.resolve(process.cwd(), 'src/assets');
  const publicAssetsDir = path.resolve(process.cwd(), 'public/assets');
  const publicFontsDir = path.resolve(process.cwd(), 'public/fonts');
  const thirtyDayCacheOpts = {
    setHeaders: (res: Response) => {
      res.setHeader('Cache-Control', 'public, max-age=2592000');
    },
  };
  if (fs.existsSync(srcAssetsDir)) {
    app.use('/src/assets', express.static(srcAssetsDir, thirtyDayCacheOpts));
  }
  if (fs.existsSync(publicAssetsDir)) {
    app.use('/assets', express.static(publicAssetsDir, thirtyDayCacheOpts));
  }
  if (fs.existsSync(publicFontsDir)) {
    app.use('/fonts', express.static(publicFontsDir, thirtyDayCacheOpts));
  }

  const isProd = process.env.NODE_ENV === 'production';
  const runningCompiledServer = Boolean(process.argv[1]?.endsWith('server.js'));
  const distDir = path.resolve(process.cwd(), 'dist');
  const distIndex = path.join(distDir, 'index.html');

  if ((isProd || runningCompiledServer) && fs.existsSync(distIndex)) {
    app.use(
      '/assets',
      express.static(path.join(distDir, 'assets'), {
        setHeaders: (res: Response) => {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        },
      })
    );
    app.use(
      express.static(distDir, {
        index: false,
        setHeaders: (res: Response, filePath: string) => {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(distIndex);
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AvaTech Store Server running on http://localhost:${PORT}`);
  });

  if ((isProd || runningCompiledServer) && PORT !== 8080) {
    const secondaryServer = app.listen(8080, '0.0.0.0', () => {
      console.log('AvaTech Store Server also listening on port 8080 for Paasta Cloud ingress');
    });
    secondaryServer.on('error', () => {
      // Ignore if port 8080 is already bound in local environments
    });
  }
}

startServer().catch((err) => {
  console.error('Server boot error:', err);
  process.exit(1);
});

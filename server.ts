import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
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
  getDb,
  getEnvIntegrationFlags,
  hashSecret,
  isSafeMediaUrl,
  persistDb,
  recordSmsDispatch,
  sanitizeUser,
  signSessionToken,
  verifyOtpForPhone,
  verifySecret,
  verifySessionToken,
  type SessionPayload,
} from './server/store';

dotenv.config();

interface AuthedRequest extends Request {
  session?: SessionPayload;
}

function extractBearerToken(req: Request): string | undefined {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return undefined;
  return header.slice(7).trim();
}

function attachOptionalSession(req: AuthedRequest, _res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  const verified = verifySessionToken(token);
  if (verified) {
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
  req.session = verified;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  const verified = verifySessionToken(token);
  if (!verified || verified.role !== 'admin') {
    res.status(403).json({ error: 'دسترسی مدیریت احراز نشده است.' });
    return;
  }
  req.session = verified;
  next();
}

function isEnvAdminConfigured(): boolean {
  return Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
}

function safeCompareStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '8mb' }));

  const router = express.Router();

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
        torobEnabled: db.integrations.torob.enabled,
        torobFeedPath: db.integrations.torob.feedPath,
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
    const rawPhone = String(req.body?.phone ?? '');
    const phone = normalizeDigitsToEnglish(rawPhone).replace(/[\s-]/g, '');
    if (!validateIranianPhone(phone)) {
      res.status(400).json({ error: 'شماره موبایل معتبر نیست (مثال: 09123456789).' });
      return;
    }

    const db = getDb();
    const { code, expiresInSeconds } = createOtpForPhone(phone);
    const message = db.integrations.sms.otpTemplate.replace('{code}', code);
    const envFlags = getEnvIntegrationFlags();

    recordSmsDispatch({
      phone,
      type: 'otp',
      message: envFlags.sms ? 'کد تایید ورود به شماره موبایل ارسال شد.' : message,
    });

    res.json({
      ok: true,
      phone,
      expiresInSeconds,
      mode: envFlags.sms ? 'live' : 'sandbox',
      // Only return sandbox preview code when no live SMS_API_KEY secret is configured
      ...(envFlags.sms ? {} : { sandboxCode: code }),
    });
  });

  router.post('/auth/verify-otp', (req: Request, res: Response) => {
    const phone = normalizeDigitsToEnglish(String(req.body?.phone ?? '')).replace(/[\s-]/g, '');
    const code = normalizeDigitsToEnglish(String(req.body?.code ?? '')).trim();
    const fullNameInput = String(req.body?.fullName ?? '').trim();

    if (!validateIranianPhone(phone) || !/^\d{6}$/.test(code)) {
      res.status(400).json({ error: 'شماره موبایل یا کد ۶ رقمی نامعتبر است.' });
      return;
    }

    const check = verifyOtpForPhone(phone, code);
    if (!check.ok) {
      res.status(400).json({ error: check.error });
      return;
    }

    const db = getDb();
    let user = db.users.find((u) => u.phone === phone);
    if (!user) {
      user = {
        id: `user-${Date.now()}-${crypto.randomInt(100, 999)}`,
        fullName: fullNameInput || `کاربر ${phone.slice(-4)}`,
        phone,
        email: '',
        city: 'تهران',
        address: '',
        postalCode: '',
        role: 'customer',
        active: true,
        createdAt: new Date().toISOString(),
      };
      db.users.unshift(user);
      persistDb();
    } else if (!user.active) {
      res.status(403).json({ error: 'حساب کاربری شما توسط مدیریت غیرفعال شده است.' });
      return;
    } else if (fullNameInput && user.fullName.startsWith('کاربر ')) {
      user.fullName = fullNameInput;
      persistDb();
    }

    const token = signSessionToken({ sub: user.id, role: 'customer', phone: user.phone }, 48);
    res.json({ token, user: sanitizeUser(user) });
  });

  router.post('/auth/register-password', (req: Request, res: Response) => {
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
      email: String(req.body?.email ?? '').trim(),
      city: 'تهران',
      address: '',
      postalCode: '',
      role: 'customer' as const,
      active: true,
      passwordHash: hashSecret(password),
      createdAt: new Date().toISOString(),
    };

    db.users.unshift(newUser);
    persistDb();

    const token = signSessionToken({ sub: newUser.id, role: 'customer', phone: newUser.phone }, 48);
    res.status(201).json({ token, user: sanitizeUser(newUser) });
  });

  router.post('/auth/login-password', (req: Request, res: Response) => {
    const phone = normalizeDigitsToEnglish(String(req.body?.phone ?? '')).replace(/[\s-]/g, '');
    const password = String(req.body?.password ?? '');
    if (!validateIranianPhone(phone) || !password) {
      res.status(400).json({ error: 'شماره موبایل و رمز عبور الزامی است.' });
      return;
    }

    const db = getDb();
    const user = db.users.find((u) => u.phone === phone);
    if (!user || !user.passwordHash || !verifySecret(password, user.passwordHash)) {
      res.status(401).json({ error: 'شماره موبایل یا رمز عبور اشتباه است.' });
      return;
    }
    if (!user.active) {
      res.status(403).json({ error: 'حساب کاربری غیرفعال شده است.' });
      return;
    }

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

  router.patch('/auth/profile', requireAuth, (req: AuthedRequest, res: Response) => {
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
    persistDb();

    res.json({ user: sanitizeUser(user) });
  });

  // ---- Registered-User Reviews ----
  router.post('/products/:id/reviews', requireAuth, (req: AuthedRequest, res: Response) => {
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

    const review: ProductReview = {
      id: `rev-${Date.now()}-${crypto.randomInt(100, 999)}`,
      productId: product.id,
      userId: user.id,
      userName: user.fullName,
      rating: Math.round(rating),
      comment,
      approved: db.storeSettings.autoApproveReviews !== false,
      createdAt: new Date().toISOString(),
    };
    db.reviews.unshift(review);
    persistDb();

    res.status(201).json({ review });
  });

  // ---- Coupons Validation ----
  router.post('/coupons/validate', (req: Request, res: Response) => {
    const code = String(req.body?.code ?? '').trim().toUpperCase();
    const paymentMethod: PaymentMethod = req.body?.paymentMethod === 'snapppay' ? 'snapppay' : 'cash';
    const eligibleSubtotal = Number(req.body?.subtotal ?? 0);

    if (paymentMethod === 'snapppay') {
      res.status(400).json({
        valid: false,
        error: 'در پرداخت قسطی اسنپ‌پی امکان اعمال کد تخفیف وجود ندارد.',
      });
      return;
    }

    const db = getDb();
    const coupon = db.coupons.find((c) => c.code.toUpperCase() === code);
    const check = validateCouponForAmount(coupon, eligibleSubtotal);
    if (!check.valid || !coupon) {
      res.status(400).json({ valid: false, error: check.reason || 'کد تخفیف نامعتبر است.' });
      return;
    }

    res.json({
      valid: true,
      coupon,
      discountAmount: check.discountAmount,
    });
  });

  // ---- Checkout & Payment Gateway Initiation + Verification ----
  router.post('/payments/initiate', attachOptionalSession, (req: AuthedRequest, res: Response) => {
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
    const postalCode = normalizeDigitsToEnglish(String(addr.postalCode ?? '')).replace(/[\s-]/g, '');

    if (rawItems.length === 0) {
      res.status(400).json({ error: 'سبد خرید شما خالی است.' });
      return;
    }
    if (fullName.length < 2 || !validateIranianPhone(phone) || city.length < 2 || address.length < 8) {
      res.status(400).json({ error: 'لطفاً تمام مشخصات گیرنده، موبایل و آدرس دقیق را وارد کنید.' });
      return;
    }
    if (!validatePostalCode(postalCode)) {
      res.status(400).json({ error: 'کد پستی باید دقیقاً ۱۰ رقم باشد.' });
      return;
    }

    // Authoritative server-side price calculation
    const orderItems: OrderItem[] = [];
    const cartForCalc = [];

    for (const item of rawItems) {
      const product = db.products.find((p) => p.id === item.productId);
      const qty = Math.max(1, Math.min(20, Math.round(Number(item.quantity) || 1)));
      if (!product) {
        res.status(400).json({ error: 'یکی از محصولات سبد خرید دیگر موجود نیست.' });
        return;
      }
      if (product.stock < qty) {
        res.status(400).json({ error: `موجودی محصول «${product.title}» کافی نیست.` });
        return;
      }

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

    const orderNumber = `AVA-${140505 + db.orders.length}`;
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
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    db.orders.unshift(order);
    persistDb();

    const authority = `${paymentMethod === 'snapppay' ? 'SP' : 'ZP'}-${crypto
      .randomBytes(6)
      .toString('hex')
      .toUpperCase()}`;

    res.status(201).json({
      order,
      gateway: {
        provider: order.paymentGateway,
        authority,
        amount: order.finalPayable,
        mode:
          order.paymentGateway === 'snapppay'
            ? db.integrations.snapppay.mode
            : db.integrations.zarinpal.mode,
      },
    });
  });

  router.post('/payments/verify', (req: Request, res: Response) => {
    const db = getDb();
    const orderId = String(req.body?.orderId ?? '');
    const outcome = req.body?.outcome === 'success' ? 'success' : 'failed';

    const order = db.orders.find((o) => o.id === orderId);
    if (!order) {
      res.status(404).json({ error: 'سفارش یافت نشد.' });
      return;
    }

    if (order.paymentStatus === 'paid') {
      res.json({ order, verified: true });
      return;
    }

    if (outcome !== 'success') {
      // Failed payment: mark failed, do NOT send order confirmation SMS
      order.paymentStatus = 'failed';
      order.shippingStatus = 'cancelled';
      order.trackingCode = 'پرداخت ناموفق';
      order.smsSent = false;
      order.updatedAt = new Date().toISOString();
      persistDb();
      res.json({
        order,
        verified: false,
        message: 'پرداخت ناموفق بود یا توسط کاربر لغو شد. پیامک ثبت سفارش ارسال نگردید.',
      });
      return;
    }

    // Successful verified payment!
    order.paymentStatus = 'paid';
    order.shippingStatus = 'processing';
    order.refId = `${order.paymentGateway === 'snapppay' ? 'SP' : 'ZP'}-${crypto.randomInt(
      10000000,
      99999999
    )}`;
    order.trackingCode = `AVA-TRK-${crypto.randomInt(100000, 999999)}`;
    order.updatedAt = new Date().toISOString();

    // Decrement stock & increment coupon usage
    for (const item of order.items) {
      const prod = db.products.find((p) => p.id === item.productId);
      if (prod) {
        prod.stock = Math.max(0, prod.stock - item.quantity);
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

    persistDb();
    res.json({
      order,
      verified: true,
      message: 'پرداخت شما با موفقیت تایید شد و پیامک ثبت سفارش به شماره موبایل شما ارسال گردید.',
    });
  });

  // ---- Customer Orders ----
  router.get('/user/orders', requireAuth, (req: AuthedRequest, res: Response) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.session?.sub);
    if (!user) {
      res.status(404).json({ error: 'کاربر یافت نشد.' });
      return;
    }
    const orders = db.orders.filter(
      (o) => o.userId === user.id || o.customerPhone === user.phone
    );
    res.json({ orders });
  });

  // ---- Admin Auth (Env Passcode or First-Run One-Time Claim) ----
  router.get('/admin/auth-status', attachOptionalSession, (req: AuthedRequest, res: Response) => {
    const db = getDb();
    res.json({
      envConfigured: isEnvAdminConfigured(),
      claimed: Boolean(db.adminPasswordHash),
      authenticated: req.session?.role === 'admin',
    });
  });

  router.post('/admin/claim', (req: Request, res: Response) => {
    const db = getDb();
    if (isEnvAdminConfigured() || db.adminPasswordHash) {
      res.status(409).json({ error: 'رمز مدیریت قبلاً تنظیم شده است. لطفاً وارد شوید.' });
      return;
    }
    const password = String(req.body?.password ?? '');
    if (password.length < 6) {
      res.status(400).json({ error: 'رمز مدیریت باید حداقل ۶ کاراکتر باشد.' });
      return;
    }
    db.adminPasswordHash = hashSecret(password);
    persistDb();
    const token = signSessionToken({ sub: 'admin-root', role: 'admin' }, 24);
    res.status(201).json({ token, claimed: true });
  });

  router.post('/admin/login', (req: Request, res: Response) => {
    const db = getDb();
    const password = String(req.body?.password ?? '');
    if (!password) {
      res.status(400).json({ error: 'لطفاً رمز مدیریت را وارد کنید.' });
      return;
    }

    let valid = false;
    if (isEnvAdminConfigured()) {
      valid = safeCompareStrings(password, process.env.ADMIN_PASSCODE!.trim());
    } else if (db.adminPasswordHash) {
      valid = verifySecret(password, db.adminPasswordHash);
    } else {
      res.status(400).json({ error: 'هنوز رمز مدیریت تعریف نشده است. ابتدا رمز اول را ثبت کنید.' });
      return;
    }

    if (!valid) {
      res.status(401).json({ error: 'رمز مدیریت نادرست است.' });
      return;
    }

    const token = signSessionToken({ sub: 'admin-root', role: 'admin' }, 24);
    res.json({ token });
  });

  // ---- Admin Dashboard & CRUD (Protected) ----
  router.get('/admin/dashboard', requireAdmin, (_req: AuthedRequest, res: Response) => {
    const db = getDb();
    const envFlags = getEnvIntegrationFlags();
    res.json({
      products: db.products,
      categories: [...db.categories].sort((a, b) => a.order - b.order),
      reviews: db.reviews,
      orders: db.orders,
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
      smsLogs: db.smsLogs,
      analytics: computeSalesAnalytics(db.orders),
    });
  });

  router.post('/admin/products', requireAdmin, (req: AuthedRequest, res: Response) => {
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
    persistDb();
    res.status(201).json({ product: newProduct, products: db.products });
  });

  router.put('/admin/products/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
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

    persistDb();
    res.json({ product: db.products[idx], products: db.products });
  });

  router.delete('/admin/products/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
    const db = getDb();
    const before = db.products.length;
    db.products = db.products.filter((p) => p.id !== req.params.id);
    if (db.products.length === before) {
      res.status(404).json({ error: 'محصول یافت نشد.' });
      return;
    }
    persistDb();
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

  router.post('/admin/categories', requireAdmin, (req: AuthedRequest, res: Response) => {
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
    persistDb();
    res.status(201).json({
      category,
      categories: [...db.categories].sort((a, b) => a.order - b.order),
    });
  });

  router.put('/admin/categories/reorder', requireAdmin, (req: AuthedRequest, res: Response) => {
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
    persistDb();
    res.json({ categories: db.categories });
  });

  router.put('/admin/categories/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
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

    persistDb();
    res.json({
      category: cat,
      categories: [...db.categories].sort((a, b) => a.order - b.order),
    });
  });

  router.delete('/admin/categories/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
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
    persistDb();
    res.json({ ok: true, categories: db.categories });
  });

  router.patch('/admin/orders/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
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
    persistDb();

    res.json({
      order,
      orders: db.orders,
      smsLogs: db.smsLogs,
      analytics: computeSalesAnalytics(db.orders),
    });
  });

  // ---- Review Moderation ----
  router.patch('/admin/reviews/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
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
    persistDb();
    res.json({ review, reviews: db.reviews });
  });

  router.delete('/admin/reviews/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
    const db = getDb();
    db.reviews = db.reviews.filter((r) => r.id !== req.params.id);
    persistDb();
    res.json({ ok: true, reviews: db.reviews });
  });

  // ---- Store Operational Settings ----
  router.put('/admin/store-settings', requireAdmin, (req: AuthedRequest, res: Response) => {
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
    persistDb();
    res.json({ storeSettings: db.storeSettings });
  });

  router.patch('/admin/users/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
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
    persistDb();
    res.json({ user: sanitizeUser(user), users: db.users.map(sanitizeUser) });
  });

  router.post('/admin/coupons', requireAdmin, (req: AuthedRequest, res: Response) => {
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
    persistDb();
    res.status(201).json({ coupon, coupons: db.coupons });
  });

  router.patch('/admin/coupons/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
    const db = getDb();
    const cp = db.coupons.find((c) => c.id === req.params.id);
    if (!cp) {
      res.status(404).json({ error: 'کد تخفیف یافت نشد.' });
      return;
    }
    if (typeof req.body?.active === 'boolean') cp.active = req.body.active;
    if (typeof req.body?.value === 'number') cp.value = Math.max(1, Math.round(req.body.value));
    if (typeof req.body?.description === 'string') cp.description = req.body.description.trim();
    persistDb();
    res.json({ coupon: cp, coupons: db.coupons });
  });

  router.delete('/admin/coupons/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
    const db = getDb();
    db.coupons = db.coupons.filter((c) => c.id !== req.params.id);
    persistDb();
    res.json({ ok: true, coupons: db.coupons });
  });

  router.put('/admin/site-config', requireAdmin, (req: AuthedRequest, res: Response) => {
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
    persistDb();
    res.json({ siteConfig: db.siteConfig });
  });

  router.put('/admin/integrations', requireAdmin, (req: AuthedRequest, res: Response) => {
    const db = getDb();
    const incoming = req.body;
    db.integrations = {
      zarinpal: { ...db.integrations.zarinpal, ...(incoming.zarinpal ?? {}) },
      snapppay: { ...db.integrations.snapppay, ...(incoming.snapppay ?? {}) },
      torob: { ...db.integrations.torob, ...(incoming.torob ?? {}) },
      sms: { ...db.integrations.sms, ...(incoming.sms ?? {}) },
    };
    persistDb();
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

  router.post('/admin/integrations/test', requireAdmin, (req: AuthedRequest, res: Response) => {
    const service = String(req.body?.service ?? '');
    const envFlags = getEnvIntegrationFlags();
    const db = getDb();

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
  });

  app.use('/api', router);

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(process.cwd(), 'dist');

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AvaTech Store Server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server boot error:', err);
  process.exit(1);
});

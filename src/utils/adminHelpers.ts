import type {
  CategoryItem,
  Order,
  PaymentMethod,
  PaymentStatus,
  Product,
  ShippingStatus,
  StoreSettings,
} from '../types/store';

export const DEFAULT_CATEGORIES: CategoryItem[] = [
  {
    id: 'audio',
    name: 'اسپیکر و هدفون',
    slug: 'audio',
    description: 'اسپیکرهای بلوتوثی JBL، هارمن کاردن و هدفون‌های پرچمدار',
    icon: 'headphones',
    accentColor: '#4f46e5',
    showInHeader: true,
    showOnHome: true,
    active: true,
    order: 0,
  },
  {
    id: 'mobile',
    name: 'موبایل',
    slug: 'mobile',
    description: 'جدیدترین گوشی‌های هوشمند با رجیستری رسمی همتا',
    icon: 'smartphone',
    accentColor: '#2563eb',
    showInHeader: true,
    showOnHome: true,
    active: true,
    order: 1,
  },
  {
    id: 'laptop',
    name: 'لپ‌تاپ',
    slug: 'laptop',
    description: 'اولترابوک‌ها و لپ‌تاپ‌های حرفه‌ای و مهندسی',
    icon: 'laptop',
    accentColor: '#0284c7',
    showInHeader: true,
    showOnHome: true,
    active: true,
    order: 2,
  },
  {
    id: 'powerbank',
    name: 'پاوربانک و شارژر',
    slug: 'powerbank',
    description: 'پاوربانک‌های فست‌شارژ بیسوس، شیائومی و شارژرهای GaN',
    icon: 'battery',
    accentColor: '#7c3aed',
    showInHeader: true,
    showOnHome: true,
    active: true,
    order: 3,
  },
  {
    id: 'glass',
    name: 'گلس و محافظ',
    slug: 'glass',
    description: 'گلس سرامیکی، مات ضدبازتاب و پرایوسی تمام‌چسب',
    icon: 'shield',
    accentColor: '#0d9488',
    showInHeader: true,
    showOnHome: true,
    active: true,
    order: 4,
  },
  {
    id: 'gadget',
    name: 'ساعت و گجت',
    slug: 'gadget',
    description: 'ساعت‌های هوشمند و گجت‌های پوشیدنی روزمره',
    icon: 'watch',
    accentColor: '#db2777',
    showInHeader: true,
    showOnHome: true,
    active: true,
    order: 5,
  },
];

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  shippingCost: 95_000,
  freeShippingThreshold: 5_000_000,
  tehranDeliveryText: 'تحویل اکسپرس زیر ۳ ساعت در تهران',
  countryDeliveryText: 'ارسال بیمه‌شده ۲۴ تا ۴۸ ساعته به سراسر ایران',
  lowStockThreshold: 5,
  seoHomeTitle: 'آواتک | فروشگاه تخصصی لوازم دیجیتال',
  seoHomeDescription:
    'خرید آنلاین اسپیکر JBL، هارمن کاردن، پاوربانک بیسوس، گلس، موبایل و لپ‌تاپ با ضمانت اصالت و پرداخت نقدی یا اقساطی اسنپ‌پی.',
  maintenanceMode: false,
  maintenanceMessage: 'فروشگاه در حال بروزرسانی موجودی و قیمت‌هاست؛ تا دقایقی دیگر بازمی‌گردیم.',
  allowGuestCheckout: true,
  autoApproveReviews: false,
};

export function slugifyCategoryId(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06FF\s-_]/g, '')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  if (!cleaned) return `cat-${Date.now().toString(36)}`;
  // Prefer ASCII slug if present; otherwise create stable prefixed slug
  if (/^[a-z0-9-]+$/.test(cleaned)) return cleaned.slice(0, 32);
  return `cat-${Date.now().toString(36).slice(-5)}`;
}

export function generateProductSku(brand: string, category: string): string {
  const b = (brand || 'AVA').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 3) || 'AVA';
  const c = (category || 'PRD').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 3) || 'PRD';
  const num = String(Math.floor(1000 + Math.random() * 9000));
  return `${b}-${c}-${num}`;
}

export interface AdminProductFilter {
  query: string;
  category: string;
  stockFilter: 'all' | 'in-stock' | 'low-stock' | 'out-of-stock';
  discountFilter: 'all' | 'discounted' | 'no-discount';
  lowStockThreshold?: number;
}

export function filterProductsForAdmin(
  products: Product[],
  filter: AdminProductFilter
): Product[] {
  const q = filter.query.trim().toLowerCase();
  const threshold = filter.lowStockThreshold ?? 5;

  return products.filter((p) => {
    if (filter.category !== 'all' && p.category !== filter.category) return false;

    if (filter.stockFilter === 'in-stock' && p.stock <= 0) return false;
    if (filter.stockFilter === 'low-stock' && (p.stock <= 0 || p.stock > threshold)) return false;
    if (filter.stockFilter === 'out-of-stock' && p.stock > 0) return false;

    if (filter.discountFilter === 'discounted' && p.discountPercent <= 0) return false;
    if (filter.discountFilter === 'no-discount' && p.discountPercent > 0) return false;

    if (!q) return true;
    return (
      p.title.toLowerCase().includes(q) ||
      p.brand.toLowerCase().includes(q) ||
      (p.sku ?? '').toLowerCase().includes(q) ||
      p.id.toLowerCase().includes(q)
    );
  });
}

export function getLowStockProducts(products: Product[], threshold = 5): Product[] {
  return products
    .filter((p) => p.stock <= threshold)
    .sort((a, b) => a.stock - b.stock);
}

export interface AdminOrderFilter {
  query: string;
  paymentStatus: 'all' | PaymentStatus;
  shippingStatus: 'all' | ShippingStatus;
  paymentMethod: 'all' | PaymentMethod;
}

export function filterOrdersForAdmin(orders: Order[], filter: AdminOrderFilter): Order[] {
  const q = filter.query.trim().toLowerCase();

  return orders.filter((order) => {
    if (filter.paymentStatus !== 'all' && order.paymentStatus !== filter.paymentStatus) return false;
    if (filter.shippingStatus !== 'all' && order.shippingStatus !== filter.shippingStatus) {
      return false;
    }
    if (filter.paymentMethod !== 'all' && order.paymentMethod !== filter.paymentMethod) {
      return false;
    }
    if (!q) return true;
    return (
      order.orderNumber.toLowerCase().includes(q) ||
      order.customerName.toLowerCase().includes(q) ||
      order.customerPhone.toLowerCase().includes(q) ||
      order.trackingCode.toLowerCase().includes(q) ||
      order.shippingAddress.city.toLowerCase().includes(q) ||
      order.items.some((item) => item.productTitle.toLowerCase().includes(q))
    );
  });
}

export interface OrderSummaryStats {
  total: number;
  paidCount: number;
  pendingCount: number;
  processingCount: number;
  shippedCount: number;
  deliveredCount: number;
  cancelledCount: number;
  paidRevenue: number;
}

export function computeOrderStats(orders: Order[]): OrderSummaryStats {
  let paidCount = 0;
  let pendingCount = 0;
  let processingCount = 0;
  let shippedCount = 0;
  let deliveredCount = 0;
  let cancelledCount = 0;
  let paidRevenue = 0;

  for (const o of orders) {
    if (o.paymentStatus === 'paid') {
      paidCount += 1;
      paidRevenue += o.finalPayable;
    } else if (o.paymentStatus === 'pending') {
      pendingCount += 1;
    }
    if (o.shippingStatus === 'registered' || o.shippingStatus === 'processing' || o.shippingStatus === 'packaging') {
      processingCount += 1;
    } else if (o.shippingStatus === 'shipped') {
      shippedCount += 1;
    } else if (o.shippingStatus === 'delivered') {
      deliveredCount += 1;
    } else if (o.shippingStatus === 'cancelled') {
      cancelledCount += 1;
    }
  }

  return {
    total: orders.length,
    paidCount,
    pendingCount,
    processingCount,
    shippedCount,
    deliveredCount,
    cancelledCount,
    paidRevenue,
  };
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildOrdersCsv(orders: Order[]): string {
  const headers = [
    'شماره سفارش',
    'نام مشتری',
    'موبایل',
    'شهر',
    'آدرس',
    'کد پستی',
    'روش پرداخت',
    'وضعیت پرداخت',
    'وضعیت ارسال',
    'کد رهگیری',
    'مبلغ نهایی (تومان)',
    'اقلام سفارش',
    'تاریخ ثبت',
  ];

  const rows = orders.map((o) => [
    o.orderNumber,
    o.customerName,
    o.customerPhone,
    o.shippingAddress.city,
    o.shippingAddress.address,
    o.shippingAddress.postalCode,
    o.paymentMethod === 'snapppay' ? 'اقساطی اسنپ‌پی' : 'نقدی زرین‌پال',
    o.paymentStatus,
    o.shippingStatus,
    o.trackingCode,
    o.finalPayable,
    o.items.map((i) => `${i.productTitle} x${i.quantity}`).join(' | '),
    o.createdAt,
  ]);

  const lines = [headers, ...rows].map((row) => row.map(escapeCsvCell).join(','));
  // Prepend UTF-8 BOM for proper Persian rendering in Excel
  return `\uFEFF${lines.join('\n')}`;
}

export interface ParsedPostgresConnectionSummary {
  configured: boolean;
  connectionString?: string;
  host: string;
  port: number;
  database: string;
  username: string;
  password?: string;
  sslMode: 'disable' | 'require';
}

export function parsePostgresConnectionSummary(
  env: Record<string, string | undefined>
): ParsedPostgresConnectionSummary {
  const rawUrl = env.DATABASE_URL?.trim();
  const sslMode: 'disable' | 'require' =
    env.PGSSLMODE?.trim().toLowerCase() === 'require' ||
    env.DB_SSLMODE?.trim().toLowerCase() === 'require'
      ? 'require'
      : 'disable';

  if (rawUrl) {
    try {
      const parsed = new URL(rawUrl);
      const dbName = parsed.pathname.replace(/^\/+/, '') || 'paasta';
      const urlSsl = parsed.searchParams.get('sslmode')?.toLowerCase();
      return {
        configured: true,
        connectionString: rawUrl,
        host: parsed.hostname || env.PGHOST?.trim() || env.DB_HOST?.trim() || 'database-62849d78-edc',
        port: Number(parsed.port) || Number(env.PGPORT) || Number(env.DB_PORT) || 5432,
        database: decodeURIComponent(dbName),
        username: decodeURIComponent(
          parsed.username || env.PGUSER?.trim() || env.DB_USER?.trim() || env.DB_USERNAME?.trim() || 'paasta'
        ),
        password: parsed.password
          ? decodeURIComponent(parsed.password)
          : env.PGPASSWORD?.trim() || env.DB_PASSWORD?.trim() || undefined,
        sslMode: urlSsl === 'require' ? 'require' : sslMode,
      };
    } catch {
      // Fall through to individual PG* / DB_* variables if URL is malformed
    }
  }

  const host = env.PGHOST?.trim() || env.DB_HOST?.trim() || '';
  const database =
    env.PGDATABASE?.trim() || env.DB_DATABASE?.trim() || env.DB_NAME?.trim() || 'paasta';
  const username =
    env.PGUSER?.trim() || env.DB_USER?.trim() || env.DB_USERNAME?.trim() || 'paasta';
  const password = env.PGPASSWORD?.trim() || env.DB_PASSWORD?.trim() || undefined;
  const port = Number(env.PGPORT?.trim() || env.DB_PORT?.trim()) || 5432;

  if (host) {
    return {
      configured: true,
      host,
      port,
      database,
      username,
      password,
      sslMode,
    };
  }

  return {
    configured: false,
    host: 'database-62849d78-edc',
    port: 5432,
    database: 'paasta',
    username: 'paasta',
    sslMode: 'disable',
  };
}

export async function compressImageFileToDataUrl(
  file: File,
  maxDimension = 1600,
  initialQuality = 0.8
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('فایل انتخاب‌شده باید یک تصویر معتبر باشد.');
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('خطا در خواندن فایل تصویر.'));
      el.src = objectUrl;
    });

    let width = img.naturalWidth || img.width || 1200;
    let height = img.naturalHeight || img.height || 1200;
    if (width > maxDimension || height > maxDimension) {
      if (width >= height) {
        height = Math.max(1, Math.round((height * maxDimension) / width));
        width = maxDimension;
      } else {
        width = Math.max(1, Math.round((width * maxDimension) / height));
        height = maxDimension;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('امکان پردازش تصویر در مرورگر وجود ندارد.');
    }
    ctx.drawImage(img, 0, 0, width, height);

    let quality = initialQuality;
    let dataUrl = canvas.toDataURL('image/webp', quality);
    if (!dataUrl.startsWith('data:image/webp')) {
      dataUrl = canvas.toDataURL('image/jpeg', quality);
    }

    // Ensure resulting Data URL stays comfortably under 400 KB (~540,000 base64 chars)
    while (dataUrl.length > 520_000 && quality > 0.45) {
      quality = Number((quality - 0.12).toFixed(2));
      const candidate = canvas.toDataURL('image/webp', quality);
      dataUrl = candidate.startsWith('data:image/webp')
        ? candidate
        : canvas.toDataURL('image/jpeg', quality);
    }

    if (dataUrl.length > 700_000) {
      throw new Error('حجم تصویر پس از فشرده‌سازی بیش از حد مجاز است. لطفاً تصویر سبک‌تری انتخاب کنید.');
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function evaluateAdminPasswordStrength(password: string): {
  valid: boolean;
  score: number;
  label: string;
  error?: string;
} {
  if (!password) {
    return { valid: false, score: 0, label: 'وارد نشده' };
  }
  if (password.length < 12 || password.length > 128) {
    return {
      valid: false,
      score: 1,
      label: 'کوتاه (حداقل ۱۲ کاراکتر)',
      error: 'رمز عبور مدیریت باید بین ۱۲ تا ۱۲۸ کاراکتر باشد.',
    };
  }
  if (new Set(password).size <= 1 || /(.)\1{5,}/.test(password)) {
    return {
      valid: false,
      score: 1,
      label: 'تکراری و ناامن',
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
  if (sequentialPatterns.some((seq) => password.includes(seq))) {
    return {
      valid: false,
      score: 1,
      label: 'شامل اعداد متوالی',
      error: 'رمز عبور نباید شامل اعداد متوالی ساده (مانند 123456) باشد.',
    };
  }
  const lower = password.toLowerCase();
  if (['admin', 'password', 'avatech', 'techflow'].some((w) => lower.includes(w))) {
    return {
      valid: false,
      score: 1,
      label: 'شامل کلمه قابل حدس',
      error: 'رمز عبور نباید شامل کلمات قابل حدس (admin, password, avatech, techflow) باشد.',
    };
  }

  let variety = 0;
  if (/[a-z]/.test(password)) variety += 1;
  if (/[A-Z]/.test(password)) variety += 1;
  if (/\d/.test(password)) variety += 1;
  if (/[^A-Za-z0-9]/.test(password)) variety += 1;

  if (password.length >= 16 && variety >= 3) {
    return { valid: true, score: 4, label: 'بسیار قوی و استاندارد' };
  }
  if (variety >= 2) {
    return { valid: true, score: 3, label: 'قوی و قابل قبول' };
  }
  return { valid: true, score: 2, label: 'قابل قبول' };
}




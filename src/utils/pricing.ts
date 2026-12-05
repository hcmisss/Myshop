import type {
  CartItem,
  Coupon,
  Order,
  PaymentMethod,
  Product,
  SalesAnalytics,
} from '../types/store';

export const SNAPP_PAY_COMMISSION_NOTICE =
  'در پرداخت قسطی تخفیف اعمال نمی‌شود به دلیل کارمزد اسنپ‌پی';

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export function toPersianDigits(input: string | number): string {
  return String(input).replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)] ?? digit);
}

export function normalizeDigitsToEnglish(input: string): string {
  return input
    .replace(/[۰-۹]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (ch) => String(ch.charCodeAt(0) - 0x0660));
}

export function formatToman(amount: number): string {
  const rounded = Math.max(0, Math.round(amount));
  const formatted = rounded.toLocaleString('en-US');
  return `${toPersianDigits(formatted)} تومان`;
}

export function calculateProductDiscount(
  originalPrice: number,
  discountPercent: number,
  variantPriceDelta = 0
): {
  basePrice: number;
  discountPercent: number;
  discountAmount: number;
  discountedPrice: number;
} {
  const basePrice = Math.max(0, Math.round(originalPrice + variantPriceDelta));
  const clampedPercent = Math.min(90, Math.max(0, Math.round(discountPercent)));
  const discountAmount = Math.round((basePrice * clampedPercent) / 100);
  const discountedPrice = Math.max(0, basePrice - discountAmount);
  return {
    basePrice,
    discountPercent: clampedPercent,
    discountAmount,
    discountedPrice,
  };
}

export function getEffectiveItemPrice(
  product: Pick<Product, 'originalPrice' | 'discountPercent'>,
  paymentMethod: PaymentMethod,
  variantPriceDelta = 0,
  installmentCount = 4
): {
  originalUnitPrice: number;
  appliedUnitPrice: number;
  discountAmount: number;
  discountApplied: boolean;
  monthlyInstallment: number;
  notice?: string;
} {
  const { basePrice, discountAmount, discountedPrice } = calculateProductDiscount(
    product.originalPrice,
    product.discountPercent,
    variantPriceDelta
  );

  if (paymentMethod === 'snapppay') {
    const safeInstallments = Math.max(1, installmentCount);
    return {
      originalUnitPrice: basePrice,
      appliedUnitPrice: basePrice,
      discountAmount: 0,
      discountApplied: false,
      monthlyInstallment: Math.ceil(basePrice / safeInstallments),
      notice: SNAPP_PAY_COMMISSION_NOTICE,
    };
  }

  return {
    originalUnitPrice: basePrice,
    appliedUnitPrice: discountedPrice,
    discountAmount,
    discountApplied: discountAmount > 0,
    monthlyInstallment: 0,
  };
}

export function validateCouponForAmount(
  coupon: Coupon | undefined,
  eligibleCashSubtotal: number
): {
  valid: boolean;
  discountAmount: number;
  reason?: string;
} {
  if (!coupon) {
    return { valid: false, discountAmount: 0, reason: 'کد تخفیف وارد شده معتبر نیست.' };
  }
  if (!coupon.active) {
    return { valid: false, discountAmount: 0, reason: 'این کد تخفیف غیرفعال شده است.' };
  }
  if (eligibleCashSubtotal <= 0) {
    return {
      valid: false,
      discountAmount: 0,
      reason: 'کد تخفیف فقط روی سفارش‌های پرداخت نقدی قابل اعمال است.',
    };
  }
  if (eligibleCashSubtotal < coupon.minOrderAmount) {
    return {
      valid: false,
      discountAmount: 0,
      reason: `حداقل مبلغ خرید برای این کد ${formatToman(coupon.minOrderAmount)} است.`,
    };
  }

  const rawDiscount =
    coupon.type === 'percent'
      ? Math.round((eligibleCashSubtotal * Math.min(80, Math.max(0, coupon.value))) / 100)
      : Math.max(0, Math.round(coupon.value));

  const discountAmount = Math.min(eligibleCashSubtotal, rawDiscount);
  return { valid: true, discountAmount };
}

export function calculateCartTotals(
  items: CartItem[],
  products: Product[],
  checkoutPaymentMethod: PaymentMethod,
  coupon?: Coupon,
  installmentCount = 4
): {
  subtotalOriginal: number;
  productDiscountTotal: number;
  subtotalAfterProductDiscount: number;
  couponDiscount: number;
  finalPayable: number;
  monthlyInstallment: number;
  itemCount: number;
} {
  let subtotalOriginal = 0;
  let productDiscountTotal = 0;
  let subtotalAfterProductDiscount = 0;
  let itemCount = 0;

  for (const item of items) {
    const product = products.find((p) => p.id === item.productId);
    if (!product || item.quantity <= 0) continue;
    const delta = item.selectedSpecialVariant?.priceDelta ?? 0;
    const pricing = getEffectiveItemPrice(product, checkoutPaymentMethod, delta, installmentCount);
    subtotalOriginal += pricing.originalUnitPrice * item.quantity;
    productDiscountTotal += pricing.discountAmount * item.quantity;
    subtotalAfterProductDiscount += pricing.appliedUnitPrice * item.quantity;
    itemCount += item.quantity;
  }

  let couponDiscount = 0;
  if (coupon && checkoutPaymentMethod === 'cash') {
    const couponResult = validateCouponForAmount(coupon, subtotalAfterProductDiscount);
    if (couponResult.valid) {
      couponDiscount = couponResult.discountAmount;
    }
  }

  const finalPayable = Math.max(0, subtotalAfterProductDiscount - couponDiscount);
  const monthlyInstallment =
    checkoutPaymentMethod === 'snapppay' && finalPayable > 0
      ? Math.ceil(finalPayable / Math.max(1, installmentCount))
      : 0;

  return {
    subtotalOriginal,
    productDiscountTotal,
    subtotalAfterProductDiscount,
    couponDiscount,
    finalPayable,
    monthlyInstallment,
    itemCount,
  };
}

export function validateIranianPhone(rawPhone: string): boolean {
  const normalized = normalizeDigitsToEnglish(rawPhone).replace(/[\s-]/g, '');
  return /^09\d{9}$/.test(normalized);
}

export function validatePostalCode(rawCode: string): boolean {
  const normalized = normalizeDigitsToEnglish(rawCode).replace(/[\s-]/g, '');
  return /^\d{10}$/.test(normalized);
}

export function computeSalesAnalytics(orders: Order[]): SalesAnalytics {
  const paidOrdersList = orders.filter((o) => o.paymentStatus === 'paid');
  const totalRevenue = paidOrdersList.reduce((sum, o) => sum + o.finalPayable, 0);
  const cashPaid = paidOrdersList.filter((o) => o.paymentMethod === 'cash');
  const snappPaid = paidOrdersList.filter((o) => o.paymentMethod === 'snapppay');

  const cashRevenue = cashPaid.reduce((sum, o) => sum + o.finalPayable, 0);
  const snappPayRevenue = snappPaid.reduce((sum, o) => sum + o.finalPayable, 0);

  const buckets = new Map<string, { revenue: number; orders: number }>();
  const shamsiFormatter = new Intl.DateTimeFormat('fa-IR', {
    day: 'numeric',
    month: 'short',
  });

  // Aggregate by date bucket (last 7 buckets sorted chronologically)
  const sortedOrders = [...orders].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );

  for (const order of sortedOrders) {
    const dt = new Date(order.createdAt);
    const monthLabel = Number.isNaN(dt.getTime()) ? 'سایر' : shamsiFormatter.format(dt);
    const existing = buckets.get(monthLabel) ?? { revenue: 0, orders: 0 };
    existing.orders += 1;
    if (order.paymentStatus === 'paid') {
      existing.revenue += order.finalPayable;
    }
    buckets.set(monthLabel, existing);
  }

  const series = Array.from(buckets.entries())
    .slice(-7)
    .map(([label, data]) => ({
      label,
      revenue: data.revenue,
      orders: data.orders,
    }));

  return {
    totalRevenue,
    totalOrders: orders.length,
    paidOrders: paidOrdersList.length,
    pendingOrFailedOrders: orders.length - paidOrdersList.length,
    averageOrderValue:
      paidOrdersList.length > 0 ? Math.round(totalRevenue / paidOrdersList.length) : 0,
    cashRevenue,
    snappPayRevenue,
    cashOrdersCount: cashPaid.length,
    snappPayOrdersCount: snappPaid.length,
    series,
  };
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SNAPP_PAY_COMMISSION_NOTICE,
  calculateCartTotals,
  calculateProductDiscount,
  computeSalesAnalytics,
  formatToman,
  getEffectiveItemPrice,
  validateCouponForAmount,
  validateIranianPhone,
  validatePostalCode,
} from './pricing';
import type { Coupon, Order, Product } from '../types/store';

const sampleProduct: Product = {
  id: 'p-1',
  title: 'هدفون آوا پرو',
  category: 'audio',
  brand: 'AvaTech',
  originalPrice: 20_000_000,
  discountPercent: 15,
  shortDescription: 'هدفون بی‌سیم با حذف نویز فعال',
  fullDescription: 'توضیحات کامل',
  shortReview: 'بررسی کوتاه',
  shortFeatures: ['ANC', '40h'],
  keySpecs: [],
  images: ['/img.jpg'],
  extraImages: [],
  showColors: true,
  colors: [{ id: 'c1', name: 'تیتانیوم', hex: '#cbd5e1' }],
  showSpecialVariant: true,
  specialVariantLabel: 'نسخه',
  specialVariants: [
    { id: 'v1', label: 'استاندارد', priceDelta: 0 },
    { id: 'v2', label: 'پرو پلاس', priceDelta: 2_000_000 },
  ],
  stock: 10,
  featuredOnHome: true,
  isDiscountedShowcase: true,
  createdAt: '2026-10-01T10:00:00.000Z',
};

test('cash payment applies product discount accurately', () => {
  const result = getEffectiveItemPrice(sampleProduct, 'cash', 0);
  assert.equal(result.originalUnitPrice, 20_000_000);
  assert.equal(result.discountAmount, 3_000_000);
  assert.equal(result.appliedUnitPrice, 17_000_000);
  assert.equal(result.discountApplied, true);
});

test('SnappPay installment payment removes discount due to commission and divides into 4 installments', () => {
  const result = getEffectiveItemPrice(sampleProduct, 'snapppay', 0, 4);
  assert.equal(result.originalUnitPrice, 20_000_000);
  assert.equal(result.appliedUnitPrice, 20_000_000);
  assert.equal(result.discountAmount, 0);
  assert.equal(result.discountApplied, false);
  assert.equal(result.monthlyInstallment, 5_000_000);
  assert.equal(result.notice, SNAPP_PAY_COMMISSION_NOTICE);
});

test('variant price delta is included before discount calculation', () => {
  const cashWithVariant = calculateProductDiscount(20_000_000, 10, 2_000_000);
  assert.equal(cashWithVariant.basePrice, 22_000_000);
  assert.equal(cashWithVariant.discountAmount, 2_200_000);
  assert.equal(cashWithVariant.discountedPrice, 19_800_000);
});

test('coupon applies to cash checkout and is blocked on SnappPay installment checkout', () => {
  const coupon: Coupon = {
    id: 'cp-1',
    code: 'AVATECH10',
    type: 'percent',
    value: 10,
    minOrderAmount: 5_000_000,
    active: true,
    usageCount: 0,
    description: '۱۰ درصد تخفیف نقدی',
  };

  const cartItems = [{ key: 'k1', productId: 'p-1', quantity: 1, paymentMethod: 'cash' as const }];
  const cashTotals = calculateCartTotals(cartItems, [sampleProduct], 'cash', coupon);
  assert.equal(cashTotals.subtotalAfterProductDiscount, 17_000_000);
  assert.equal(cashTotals.couponDiscount, 1_700_000);
  assert.equal(cashTotals.finalPayable, 15_300_000);

  const snappTotals = calculateCartTotals(cartItems, [sampleProduct], 'snapppay', coupon, 4);
  assert.equal(snappTotals.productDiscountTotal, 0);
  assert.equal(snappTotals.couponDiscount, 0);
  assert.equal(snappTotals.finalPayable, 20_000_000);
  assert.equal(snappTotals.monthlyInstallment, 5_000_000);
});

test('inactive coupon and below-minimum order are rejected', () => {
  const inactiveCoupon: Coupon = {
    id: 'cp-2',
    code: 'OLD',
    type: 'fixed',
    value: 500_000,
    minOrderAmount: 1_000_000,
    active: false,
    usageCount: 0,
    description: 'غیرفعال',
  };
  assert.equal(validateCouponForAmount(inactiveCoupon, 10_000_000).valid, false);

  const highMinCoupon: Coupon = { ...inactiveCoupon, active: true, minOrderAmount: 50_000_000 };
  assert.equal(validateCouponForAmount(highMinCoupon, 10_000_000).valid, false);
});

test('Iranian phone and postal code validators support Persian and English digits', () => {
  assert.equal(validateIranianPhone('09123456789'), true);
  assert.equal(validateIranianPhone('۰۹۱۲۳۴۵۶۷۸۹'), true);
  assert.equal(validateIranianPhone('02188776655'), false);
  assert.equal(validatePostalCode('1234567890'), true);
  assert.equal(validatePostalCode('۱۲۳۴۵۶۷۸۹۰'), true);
  assert.equal(validatePostalCode('12345'), false);
  assert.equal(formatToman(17_000_000), '۱۷,۰۰۰,۰۰۰ تومان');
});

test('sales analytics aggregates only paid orders into revenue', () => {
  const mockOrders: Order[] = [
    {
      id: 'o1',
      orderNumber: 'AVA-1001',
      userId: 'u1',
      customerName: 'علی',
      customerPhone: '09121112233',
      shippingAddress: { fullName: 'علی', phone: '09121112233', city: 'تهران', address: 'ولیعصر', postalCode: '1234567890' },
      items: [],
      paymentMethod: 'cash',
      paymentGateway: 'zarinpal',
      paymentStatus: 'paid',
      shippingStatus: 'delivered',
      trackingCode: 'TRK-1',
      refId: 'ZP-1',
      subtotalOriginal: 20_000_000,
      productDiscountTotal: 3_000_000,
      couponDiscount: 0,
      finalPayable: 17_000_000,
      smsSent: true,
      createdAt: '2026-11-20T10:00:00.000Z',
      updatedAt: '2026-11-20T10:00:00.000Z',
    },
    {
      id: 'o2',
      orderNumber: 'AVA-1002',
      userId: 'u1',
      customerName: 'سارا',
      customerPhone: '09121112234',
      shippingAddress: { fullName: 'سارا', phone: '09121112234', city: 'تهران', address: 'جردن', postalCode: '1234567890' },
      items: [],
      paymentMethod: 'snapppay',
      paymentGateway: 'snapppay',
      paymentStatus: 'failed',
      shippingStatus: 'cancelled',
      trackingCode: '',
      refId: '',
      subtotalOriginal: 20_000_000,
      productDiscountTotal: 0,
      couponDiscount: 0,
      finalPayable: 20_000_000,
      smsSent: false,
      createdAt: '2026-11-21T10:00:00.000Z',
      updatedAt: '2026-11-21T10:00:00.000Z',
    },
  ];
  const analytics = computeSalesAnalytics(mockOrders);
  assert.equal(analytics.totalOrders, 2);
  assert.equal(analytics.paidOrders, 1);
  assert.equal(analytics.totalRevenue, 17_000_000);
  assert.equal(analytics.cashRevenue, 17_000_000);
  assert.equal(analytics.snappPayRevenue, 0);
});

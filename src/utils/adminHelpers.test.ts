import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CATEGORIES,
  buildOrdersCsv,
  computeOrderStats,
  filterOrdersForAdmin,
  filterProductsForAdmin,
  generateProductSku,
  getLowStockProducts,
  parsePostgresConnectionSummary,
  slugifyCategoryId,
} from './adminHelpers';
import type { Order, Product } from '../types/store';

const sampleProducts: Product[] = [
  {
    id: 'p-1',
    sku: 'JBL-AUD-1001',
    title: 'اسپیکر جی‌بی‌ال',
    category: 'audio',
    brand: 'JBL',
    originalPrice: 10_000_000,
    discountPercent: 15,
    shortDescription: '',
    fullDescription: '',
    shortReview: '',
    shortFeatures: [],
    keySpecs: [],
    images: [],
    extraImages: [],
    showColors: true,
    colors: [],
    showSpecialVariant: false,
    specialVariantLabel: '',
    specialVariants: [],
    stock: 2,
    featuredOnHome: true,
    isDiscountedShowcase: true,
    createdAt: '2026-11-01T00:00:00.000Z',
  },
  {
    id: 'p-2',
    sku: 'BAS-PWR-2002',
    title: 'پاوربانک بیسوس',
    category: 'powerbank',
    brand: 'Baseus',
    originalPrice: 5_000_000,
    discountPercent: 0,
    shortDescription: '',
    fullDescription: '',
    shortReview: '',
    shortFeatures: [],
    keySpecs: [],
    images: [],
    extraImages: [],
    showColors: false,
    colors: [],
    showSpecialVariant: false,
    specialVariantLabel: '',
    specialVariants: [],
    stock: 0,
    featuredOnHome: false,
    isDiscountedShowcase: false,
    createdAt: '2026-11-02T00:00:00.000Z',
  },
];

const sampleOrders: Order[] = [
  {
    id: 'o-1',
    orderNumber: 'AVA-1001',
    userId: 'u-1',
    customerName: 'علی رضایی',
    customerPhone: '09121112233',
    shippingAddress: {
      fullName: 'علی رضایی',
      phone: '09121112233',
      city: 'تهران',
      address: 'ونک',
      postalCode: '1991911111',
    },
    items: [
      {
        productId: 'p-1',
        productTitle: 'اسپیکر جی‌بی‌ال',
        productImage: '',
        quantity: 1,
        paymentMethod: 'cash',
        originalUnitPrice: 10_000_000,
        appliedUnitPrice: 8_500_000,
        lineTotal: 8_500_000,
      },
    ],
    paymentMethod: 'cash',
    paymentGateway: 'zarinpal',
    paymentStatus: 'paid',
    shippingStatus: 'delivered',
    trackingCode: 'TRK-111',
    refId: 'ZP-111',
    subtotalOriginal: 10_000_000,
    productDiscountTotal: 1_500_000,
    couponDiscount: 0,
    finalPayable: 8_500_000,
    smsSent: true,
    createdAt: '2026-11-20T10:00:00.000Z',
    updatedAt: '2026-11-21T10:00:00.000Z',
  },
  {
    id: 'o-2',
    orderNumber: 'AVA-1002',
    userId: 'u-2',
    customerName: 'سارا احمدی',
    customerPhone: '09123334455',
    shippingAddress: {
      fullName: 'سارا احمدی',
      phone: '09123334455',
      city: 'شیراز',
      address: 'معالی‌آباد',
      postalCode: '7187711111',
    },
    items: [],
    paymentMethod: 'snapppay',
    paymentGateway: 'snapppay',
    paymentStatus: 'pending',
    shippingStatus: 'processing',
    trackingCode: 'در انتظار',
    refId: '',
    subtotalOriginal: 5_000_000,
    productDiscountTotal: 0,
    couponDiscount: 0,
    finalPayable: 5_000_000,
    smsSent: false,
    createdAt: '2026-11-22T10:00:00.000Z',
    updatedAt: '2026-11-22T10:00:00.000Z',
  },
];

describe('admin helper utilities', () => {
  it('provides 6 default categories and creates clean slugs and SKUs', () => {
    assert.equal(DEFAULT_CATEGORIES.length, 6);
    assert.equal(slugifyCategoryId('Gaming Consoles!'), 'gaming-consoles');
    const sku = generateProductSku('Baseus', 'powerbank');
    assert.match(sku, /^BAS-POW-\d{4}$/);
  });

  it('filters products by query, category, stock, and discount accurately', () => {
    assert.equal(
      filterProductsForAdmin(sampleProducts, {
        query: 'JBL-AUD',
        category: 'all',
        stockFilter: 'low-stock',
        discountFilter: 'discounted',
        lowStockThreshold: 5,
      }).length,
      1
    );

    assert.equal(
      filterProductsForAdmin(sampleProducts, {
        query: '',
        category: 'all',
        stockFilter: 'out-of-stock',
        discountFilter: 'no-discount',
      })[0].id,
      'p-2'
    );

    const low = getLowStockProducts(sampleProducts, 5);
    assert.equal(low.length, 2);
    assert.equal(low[0].stock, 0);
  });

  it('filters orders, computes stats, and exports UTF-8 BOM CSV cleanly', () => {
    const filtered = filterOrdersForAdmin(sampleOrders, {
      query: 'شیراز',
      paymentStatus: 'pending',
      shippingStatus: 'processing',
      paymentMethod: 'snapppay',
    });
    assert.equal(filtered.length, 1);
    assert.equal(filtered[0].orderNumber, 'AVA-1002');

    const stats = computeOrderStats(sampleOrders);
    assert.equal(stats.total, 2);
    assert.equal(stats.paidCount, 1);
    assert.equal(stats.paidRevenue, 8_500_000);
    assert.equal(stats.deliveredCount, 1);

    const csv = buildOrdersCsv(sampleOrders);
    assert.ok(csv.startsWith('\uFEFF'));
    assert.ok(csv.includes('AVA-1001'));
    assert.ok(csv.includes('علی رضایی'));
  });

  it('parses Paasta Cloud PostgreSQL 17 DATABASE_URL and PG*/DB_* env variables accurately', () => {
    const fromUrl = parsePostgresConnectionSummary({
      DATABASE_URL: 'postgresql://paasta:test-secret@database-62849d78-edc:5432/paasta',
    });
    assert.equal(fromUrl.configured, true);
    assert.equal(fromUrl.host, 'database-62849d78-edc');
    assert.equal(fromUrl.port, 5432);
    assert.equal(fromUrl.database, 'paasta');
    assert.equal(fromUrl.username, 'paasta');
    assert.equal(fromUrl.password, 'test-secret');

    const fromPgVars = parsePostgresConnectionSummary({
      PGHOST: 'database-62849d78-edc',
      PGPORT: '5432',
      PGDATABASE: 'paasta',
      PGUSER: 'paasta',
      PGSSLMODE: 'require',
    });
    assert.equal(fromPgVars.configured, true);
    assert.equal(fromPgVars.sslMode, 'require');

    const fromPaastaDbVars = parsePostgresConnectionSummary({
      DB_HOST: 'database-62849d78-edc',
      DB_PORT: '5432',
      DB_DATABASE: 'paasta',
      DB_USERNAME: 'paasta',
      DB_PASSWORD: 'test-db-password',
    });
    assert.equal(fromPaastaDbVars.configured, true);
    assert.equal(fromPaastaDbVars.host, 'database-62849d78-edc');
    assert.equal(fromPaastaDbVars.username, 'paasta');
    assert.equal(fromPaastaDbVars.password, 'test-db-password');

    const unconfigured = parsePostgresConnectionSummary({});
    assert.equal(unconfigured.configured, false);
    assert.equal(unconfigured.host, 'database-62849d78-edc');
  });
});


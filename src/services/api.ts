import type {
  CategoryItem,
  Coupon,
  DatabaseStatusInfo,
  IntegrationsConfig,
  Order,
  PaymentMethod,
  Product,
  ProductReview,
  SalesAnalytics,
  ShippingAddress,
  SiteConfig,
  SmsLogEntry,
  StoreSettings,
  UserAccount,
} from '../types/store';
import {
  DEFAULT_INTEGRATIONS,
  DEFAULT_PRODUCTS,
  DEFAULT_REVIEWS,
  DEFAULT_SITE_CONFIG,
} from '../../server/defaultData';
import { DEFAULT_CATEGORIES, DEFAULT_STORE_SETTINGS } from '../utils/adminHelpers';

export interface PublicIntegrations {
  zarinpalEnabled: boolean;
  snappPayEnabled: boolean;
  snappPayInstallmentCount: number;
  snappPayCommissionNotice: string;
  smsEnabled: boolean;
  smsSandboxMode: boolean;
  torobEnabled: boolean;
  torobFeedPath: string;
  paymentMode?: 'sandbox' | 'live';
}

export interface BootstrapResponse {
  products: Product[];
  categories: CategoryItem[];
  reviews: ProductReview[];
  siteConfig: SiteConfig;
  storeSettings: StoreSettings;
  publicIntegrations: PublicIntegrations;
  user: UserAccount | null;
}

export interface AdminDashboardResponse {
  products: Product[];
  categories: CategoryItem[];
  reviews: ProductReview[];
  orders: Order[];
  users: UserAccount[];
  coupons: Coupon[];
  siteConfig: SiteConfig;
  storeSettings: StoreSettings;
  integrations: IntegrationsConfig;
  dbStatus?: DatabaseStatusInfo;
  smsLogs: SmsLogEntry[];
  analytics: SalesAnalytics;
}

// Keep tokens strictly in memory (never in localStorage/sessionStorage)
let userToken: string | null = null;
let adminToken: string | null = null;

export function setUserToken(token: string | null) {
  userToken = token;
}

export function setAdminToken(token: string | null) {
  adminToken = token;
}

export function hasAdminToken(): boolean {
  return Boolean(adminToken);
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  authKind: 'none' | 'user' | 'admin' = 'none'
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };

  if (authKind === 'user' && userToken) {
    headers.Authorization = `Bearer ${userToken}`;
  } else if (authKind === 'admin' && adminToken) {
    headers.Authorization = `Bearer ${adminToken}`;
  }

  const res = await fetch(path, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'خطا در برقراری ارتباط با سرور.');
  }
  return data as T;
}

function buildFallbackBootstrap(): BootstrapResponse {
  return {
    products: DEFAULT_PRODUCTS.filter((p) => p.published !== false),
    categories: [...DEFAULT_CATEGORIES].sort((a, b) => a.order - b.order),
    reviews: DEFAULT_REVIEWS.filter((r) => r.approved !== false),
    siteConfig: DEFAULT_SITE_CONFIG,
    storeSettings: DEFAULT_STORE_SETTINGS,
    publicIntegrations: {
      zarinpalEnabled: DEFAULT_INTEGRATIONS.zarinpal.enabled,
      snappPayEnabled: DEFAULT_INTEGRATIONS.snapppay.enabled,
      snappPayInstallmentCount: DEFAULT_INTEGRATIONS.snapppay.installmentCount,
      snappPayCommissionNotice: DEFAULT_INTEGRATIONS.snapppay.commissionNotice,
      smsEnabled: DEFAULT_INTEGRATIONS.sms.enabled,
      smsSandboxMode: true,
      torobEnabled: DEFAULT_INTEGRATIONS.torob.enabled,
      torobFeedPath: DEFAULT_INTEGRATIONS.torob.feedPath,
      paymentMode: 'sandbox',
    },
    user: null,
  };
}

export const api = {
  bootstrap: async (): Promise<BootstrapResponse> => {
    try {
      return await request<BootstrapResponse>('/api/bootstrap', {}, userToken ? 'user' : 'none');
    } catch {
      return buildFallbackBootstrap();
    }
  },

  requestOtp: (phone: string) =>
    request<{ ok: boolean; phone: string; expiresInSeconds: number; mode: string; sandboxCode?: string }>(
      '/api/auth/request-otp',
      { method: 'POST', body: JSON.stringify({ phone }) }
    ),

  verifyOtp: (phone: string, code: string, fullName?: string) =>
    request<{ token: string; user: UserAccount }>('/api/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ phone, code, fullName }),
    }),

  registerPassword: (fullName: string, phone: string, password: string, email?: string) =>
    request<{ token: string; user: UserAccount }>('/api/auth/register-password', {
      method: 'POST',
      body: JSON.stringify({ fullName, phone, password, email }),
    }),

  loginPassword: (phone: string, password: string) =>
    request<{ token: string; user: UserAccount }>('/api/auth/login-password', {
      method: 'POST',
      body: JSON.stringify({ phone, password }),
    }),

  updateProfile: (payload: Partial<UserAccount>) =>
    request<{ user: UserAccount }>(
      '/api/auth/profile',
      { method: 'PATCH', body: JSON.stringify(payload) },
      'user'
    ),

  getUserOrders: () => request<{ orders: Order[] }>('/api/user/orders', {}, 'user'),

  submitReview: (productId: string, rating: number, comment: string) =>
    request<{ review: ProductReview; updated?: boolean }>(
      `/api/products/${encodeURIComponent(productId)}/reviews`,
      { method: 'POST', body: JSON.stringify({ rating, comment }) },
      'user'
    ),

  validateCoupon: (code: string, paymentMethod: PaymentMethod, subtotal: number) =>
    request<{ valid: boolean; code: string; discountAmount: number }>('/api/coupons/validate', {
      method: 'POST',
      body: JSON.stringify({ code, paymentMethod, subtotal }),
    }),

  initiatePayment: (payload: {
    items: {
      productId: string;
      quantity: number;
      selectedColorId?: string;
      selectedSpecialVariantId?: string;
    }[];
    paymentMethod: PaymentMethod;
    couponCode?: string;
    shippingAddress: ShippingAddress;
  }) =>
    request<{
      order: Order;
      orderToken: string;
      gateway: {
        provider: 'zarinpal' | 'snapppay';
        authority: string;
        amount: number;
        mode: string;
        isSandbox?: boolean;
      };
    }>(
      '/api/payments/initiate',
      { method: 'POST', body: JSON.stringify(payload) },
      userToken ? 'user' : 'none'
    ),

  verifyPayment: (orderId: string, orderToken: string, outcome: 'success' | 'failed') =>
    request<{ order: Order; verified: boolean; message: string }>('/api/payments/verify', {
      method: 'POST',
      body: JSON.stringify({ orderId, orderToken, outcome }),
    }),

  // Admin APIs
  adminAuthStatus: () =>
    request<{
      envConfigured: boolean;
      claimed: boolean;
      authenticated: boolean;
      productionClaimDisabled?: boolean;
    }>(
      '/api/admin/auth-status',
      {},
      adminToken ? 'admin' : 'none'
    ),

  adminClaim: (password: string) =>
    request<{ token: string; claimed: boolean }>('/api/admin/claim', {
      method: 'POST',
      body: JSON.stringify({ password }),
    }),

  adminLogin: (password: string) =>
    request<{ token: string }>('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify({ password }),
    }),

  adminChangePassword: (newPassword: string) =>
    request<{ ok: boolean; message: string; token?: string }>(
      '/api/admin/change-password',
      {
        method: 'POST',
        body: JSON.stringify({ newPassword }),
      },
      'admin'
    ),

  adminDashboard: () => request<AdminDashboardResponse>('/api/admin/dashboard', {}, 'admin'),

  adminCreateProduct: (product: Partial<Product>) =>
    request<{ product: Product; products: Product[] }>(
      '/api/admin/products',
      { method: 'POST', body: JSON.stringify(product) },
      'admin'
    ),

  adminUpdateProduct: (id: string, product: Partial<Product>) =>
    request<{ product: Product; products: Product[] }>(
      `/api/admin/products/${encodeURIComponent(id)}`,
      { method: 'PUT', body: JSON.stringify(product) },
      'admin'
    ),

  adminDeleteProduct: (id: string) =>
    request<{ ok: boolean; products: Product[] }>(
      `/api/admin/products/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      'admin'
    ),

  adminCreateCategory: (payload: Partial<CategoryItem>) =>
    request<{ category: CategoryItem; categories: CategoryItem[] }>(
      '/api/admin/categories',
      { method: 'POST', body: JSON.stringify(payload) },
      'admin'
    ),

  adminUpdateCategory: (id: string, payload: Partial<CategoryItem>) =>
    request<{ category: CategoryItem; categories: CategoryItem[] }>(
      `/api/admin/categories/${encodeURIComponent(id)}`,
      { method: 'PUT', body: JSON.stringify(payload) },
      'admin'
    ),

  adminDeleteCategory: (id: string) =>
    request<{ ok: boolean; categories: CategoryItem[] }>(
      `/api/admin/categories/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      'admin'
    ),

  adminReorderCategories: (orderedIds: string[]) =>
    request<{ categories: CategoryItem[] }>(
      '/api/admin/categories/reorder',
      { method: 'PUT', body: JSON.stringify({ orderedIds }) },
      'admin'
    ),

  adminUpdateOrder: (
    id: string,
    payload: {
      paymentStatus?: string;
      shippingStatus?: string;
      trackingCode?: string;
      adminNote?: string;
      sendShippingSms?: boolean;
    }
  ) =>
    request<{ order: Order; orders: Order[]; smsLogs?: SmsLogEntry[]; analytics: SalesAnalytics }>(
      `/api/admin/orders/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      'admin'
    ),

  adminUpdateReview: (id: string, payload: { approved?: boolean; adminReply?: string }) =>
    request<{ review: ProductReview; reviews: ProductReview[] }>(
      `/api/admin/reviews/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      'admin'
    ),

  adminDeleteReview: (id: string) =>
    request<{ ok: boolean; reviews: ProductReview[] }>(
      `/api/admin/reviews/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      'admin'
    ),

  adminUpdateStoreSettings: (payload: Partial<StoreSettings>) =>
    request<{ storeSettings: StoreSettings }>(
      '/api/admin/store-settings',
      { method: 'PUT', body: JSON.stringify(payload) },
      'admin'
    ),

  adminUpdateUser: (id: string, payload: Partial<UserAccount>) =>
    request<{ user: UserAccount; users: UserAccount[] }>(
      `/api/admin/users/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      'admin'
    ),

  adminCreateCoupon: (payload: Partial<Coupon>) =>
    request<{ coupon: Coupon; coupons: Coupon[] }>(
      '/api/admin/coupons',
      { method: 'POST', body: JSON.stringify(payload) },
      'admin'
    ),

  adminUpdateCoupon: (id: string, payload: Partial<Coupon>) =>
    request<{ coupon: Coupon; coupons: Coupon[] }>(
      `/api/admin/coupons/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      'admin'
    ),

  adminDeleteCoupon: (id: string) =>
    request<{ ok: boolean; coupons: Coupon[] }>(
      `/api/admin/coupons/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      'admin'
    ),

  adminUpdateSiteConfig: (siteConfig: SiteConfig) =>
    request<{ siteConfig: SiteConfig }>(
      '/api/admin/site-config',
      { method: 'PUT', body: JSON.stringify(siteConfig) },
      'admin'
    ),

  adminUpdateIntegrations: (integrations: IntegrationsConfig) =>
    request<{ integrations: IntegrationsConfig }>(
      '/api/admin/integrations',
      { method: 'PUT', body: JSON.stringify(integrations) },
      'admin'
    ),

  adminTestIntegration: (service: 'zarinpal' | 'snapppay' | 'torob' | 'sms' | 'postgres') =>
    request<{
      ok: boolean;
      service: string;
      statusText: string;
      smsLog?: SmsLogEntry;
      dbStatus?: DatabaseStatusInfo;
    }>(
      '/api/admin/integrations/test',
      { method: 'POST', body: JSON.stringify({ service }) },
      'admin'
    ),

  getTorobFeedPreview: () =>
    request<{ count: number; products: Record<string, unknown>[] }>('/api/torob/products'),
};

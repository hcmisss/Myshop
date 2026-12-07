import Medusa from '@medusajs/js-sdk';
import type { Order, PaymentMethod, ShippingAddress, UserAccount } from '../types/store';
import type { BootstrapResponse } from './api';
import { getMedusaRuntimeConfig } from './medusaConfig';
import {
  mapMedusaCategoryToCategoryItem,
  mapMedusaCustomerToUserAccount,
  mapMedusaOrderToOrder,
  mapMedusaProductToProduct,
  resolveMedusaVariantForCartItem,
  type MedusaStoreCart,
  type MedusaStoreLineItem,
  type MedusaStoreProduct,
} from './medusaMappers';

let sdkInstance: Medusa | null = null;
let cachedRegionId: string | null = null;
const cachedMedusaProducts = new Map<string, MedusaStoreProduct>();
const pendingCarts = new Map<string, { cartId: string; paymentMethod: PaymentMethod }>();

export function getMedusaSdk(): Medusa {
  if (sdkInstance) return sdkInstance;
  const cfg = getMedusaRuntimeConfig();
  if (!cfg.backendUrl || !cfg.publishableKey) {
    throw new Error(
      'پیکربندی Medusa v2 ناقص است (VITE_MEDUSA_BACKEND_URL و VITE_MEDUSA_PUBLISHABLE_KEY).'
    );
  }
  sdkInstance = new Medusa({
    baseUrl: cfg.backendUrl,
    publishableKey: cfg.publishableKey,
    auth: {
      type: 'jwt',
      jwtTokenStorageMethod: 'memory',
    },
  });
  return sdkInstance;
}

async function resolveRegionId(sdk: Medusa): Promise<string> {
  const cfg = getMedusaRuntimeConfig();
  if (cfg.regionId) return cfg.regionId;
  if (cachedRegionId) return cachedRegionId;
  const { regions } = await sdk.store.region.list({ limit: 1 });
  const firstRegionId = regions?.[0]?.id;
  if (!firstRegionId) {
    throw new Error('هیچ Region فعالی در پنل Medusa Admin تعریف نشده است.');
  }
  cachedRegionId = firstRegionId;
  return firstRegionId;
}

function splitPersianFullName(fullName: string): { first_name: string; last_name: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) {
    return { first_name: parts[0] || 'کاربر', last_name: '-' };
  }
  return {
    first_name: parts[0],
    last_name: parts.slice(1).join(' '),
  };
}

export const medusaAdapter = {
  async bootstrap(fallbackLocalBootstrap: () => Promise<BootstrapResponse>): Promise<BootstrapResponse> {
    const sdk = getMedusaSdk();
    const regionId = await resolveRegionId(sdk);

    const [localFallback, productRes, categoryRes] = await Promise.all([
      fallbackLocalBootstrap(),
      sdk.store.product.list({
        region_id: regionId,
        limit: 100,
        fields: '*variants.calculated_price,+variants.inventory_quantity,*categories,*images,*options',
      }),
      sdk.store.category.list({
        limit: 50,
      }),
    ]);

    cachedMedusaProducts.clear();
    const rawProducts = productRes.products ?? [];
    for (const p of rawProducts) {
      cachedMedusaProducts.set(p.id, p);
    }

    const products = rawProducts.map(mapMedusaProductToProduct);
    const categories = (categoryRes.product_categories ?? []).map(mapMedusaCategoryToCategoryItem);

    let user: UserAccount | null = null;
    try {
      const { customer } = await sdk.store.customer.retrieve({ fields: '*addresses' });
      user = mapMedusaCustomerToUserAccount(customer);
    } catch {
      user = null;
    }

    return {
      ...localFallback,
      products,
      categories: categories.length > 0 ? categories : localFallback.categories,
      user,
    };
  },

  async registerCustomer(
    fullName: string,
    phone: string,
    password: string,
    email?: string
  ): Promise<{ token: string; user: UserAccount }> {
    const cleanEmail = (email ?? '').trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      throw new Error('برای ثبت‌نام در Medusa v2 وارد کردن ایمیل معتبر الزامی است.');
    }

    const sdk = getMedusaSdk();
    const registrationToken = await sdk.auth.register('customer', 'emailpass', {
      email: cleanEmail,
      password,
    });

    const { first_name, last_name } = splitPersianFullName(fullName);
    await sdk.store.customer.create(
      {
        email: cleanEmail,
        first_name,
        last_name,
        phone,
      },
      undefined,
      { Authorization: `Bearer ${registrationToken}` }
    );

    const loginResult = await sdk.auth.login('customer', 'emailpass', {
      email: cleanEmail,
      password,
    });
    const token = typeof loginResult === 'string' ? loginResult : registrationToken;
    const { customer } = await sdk.store.customer.retrieve({ fields: '*addresses' });

    return {
      token,
      user: mapMedusaCustomerToUserAccount(customer),
    };
  },

  async loginCustomer(
    emailOrPhone: string,
    password: string
  ): Promise<{ token: string; user: UserAccount }> {
    const identifier = emailOrPhone.trim().toLowerCase();
    if (!identifier.includes('@')) {
      throw new Error(
        'احراز هویت استاندارد Medusa v2 (emailpass) از ایمیل پشتیبانی می‌کند. لطفاً ایمیل خود را وارد کنید.'
      );
    }

    const sdk = getMedusaSdk();
    const loginResult = await sdk.auth.login('customer', 'emailpass', {
      email: identifier,
      password,
    });
    if (typeof loginResult !== 'string') {
      throw new Error('نیاز به تکمیل مرحله احراز هویت اضافی است.');
    }

    const { customer } = await sdk.store.customer.retrieve({ fields: '*addresses' });
    return {
      token: loginResult,
      user: mapMedusaCustomerToUserAccount(customer),
    };
  },

  async logout(): Promise<void> {
    if (!sdkInstance) return;
    await sdkInstance.auth.logout().catch(() => {});
  },

  async updateProfile(payload: Partial<UserAccount>): Promise<{ user: UserAccount }> {
    const sdk = getMedusaSdk();
    const nameParts = payload.fullName ? splitPersianFullName(payload.fullName) : undefined;
    await sdk.store.customer.update({
      ...(nameParts ? nameParts : {}),
      ...(payload.phone ? { phone: payload.phone } : {}),
    });

    if (payload.address || payload.city || payload.postalCode) {
      const { addresses } = await sdk.store.customer.listAddress({ limit: 1 });
      const addrPayload = {
        first_name: nameParts?.first_name || 'کاربر',
        last_name: nameParts?.last_name || '-',
        phone: payload.phone || '',
        city: payload.city || '',
        address_1: payload.address || '',
        postal_code: payload.postalCode || '',
        is_default_shipping: true,
      };
      if (addresses?.[0]?.id) {
        await sdk.store.customer.updateAddress(addresses[0].id, addrPayload);
      } else {
        await sdk.store.customer.createAddress(addrPayload);
      }
    }

    const { customer } = await sdk.store.customer.retrieve({ fields: '*addresses' });
    return { user: mapMedusaCustomerToUserAccount(customer) };
  },

  async getUserOrders(): Promise<{ orders: Order[] }> {
    const sdk = getMedusaSdk();
    const { orders } = await sdk.store.order.list({
      limit: 50,
      fields: '*items,*shipping_address',
    });
    return { orders: (orders ?? []).map(mapMedusaOrderToOrder) };
  },

  async initiateCheckout(payload: {
    items: {
      productId: string;
      quantity: number;
      selectedColorId?: string;
      selectedSpecialVariantId?: string;
    }[];
    paymentMethod: PaymentMethod;
    couponCode?: string;
    shippingAddress: ShippingAddress;
  }): Promise<{
    order: Order;
    orderToken: string;
    gateway: {
      provider: 'zarinpal' | 'snapppay';
      authority: string;
      amount: number;
      mode: string;
      isSandbox?: boolean;
    };
  }> {
    const sdk = getMedusaSdk();
    const cfg = getMedusaRuntimeConfig();
    const regionId = await resolveRegionId(sdk);
    const { first_name, last_name } = splitPersianFullName(payload.shippingAddress.fullName);

    const { cart: createdCart } = await sdk.store.cart.create({
      region_id: regionId,
      shipping_address: {
        first_name,
        last_name,
        phone: payload.shippingAddress.phone,
        city: payload.shippingAddress.city,
        address_1: payload.shippingAddress.address,
        postal_code: payload.shippingAddress.postalCode,
      },
      metadata: {
        paymentMethod: payload.paymentMethod,
      },
    });

    let activeCart: MedusaStoreCart = createdCart as MedusaStoreCart;

    for (const item of payload.items) {
      let medusaProd = cachedMedusaProducts.get(item.productId);
      if (!medusaProd) {
        const { product } = await sdk.store.product.retrieve(item.productId, {
          region_id: regionId,
        });
        medusaProd = product;
        cachedMedusaProducts.set(product.id, product);
      }
      const variantId = resolveMedusaVariantForCartItem(
        medusaProd,
        item.selectedColorId,
        item.selectedSpecialVariantId
      );
      if (!variantId) {
        throw new Error('واریانت معتبری برای یکی از محصولات در Medusa یافت نشد.');
      }
      const { cart: nextCart } = await sdk.store.cart.createLineItem(activeCart.id, {
        variant_id: variantId,
        quantity: item.quantity,
      });
      activeCart = nextCart;
    }

    if (payload.couponCode?.trim()) {
      const { cart: promoCart } = await sdk.store.cart.addPromotions(activeCart.id, {
        promo_codes: [payload.couponCode.trim()],
      });
      activeCart = promoCart;
    }

    const { shipping_options } = await sdk.store.fulfillment.listCartOptions({
      cart_id: activeCart.id,
    });
    if (shipping_options?.[0]?.id) {
      const { cart: shippingCart } = await sdk.store.cart.addShippingMethod(activeCart.id, {
        option_id: shipping_options[0].id,
      });
      activeCart = shippingCart;
    }

    const { payment_providers } = await sdk.store.payment.listPaymentProviders({
      region_id: regionId,
    });
    const desiredProvider =
      payload.paymentMethod === 'snapppay'
        ? cfg.snappPayProviderId
        : cfg.cashPaymentProviderId;
    const chosenProviderId =
      payment_providers?.find((p: { id: string }) => p.id === desiredProvider)?.id ??
      payment_providers?.[0]?.id ??
      'pp_system_default';

    const { payment_collection } = await sdk.store.payment.initiatePaymentSession(
      activeCart as Parameters<typeof sdk.store.payment.initiatePaymentSession>[0],
      {
        provider_id: chosenProviderId,
      }
    );

    const sessionId = payment_collection?.payment_sessions?.[0]?.id ?? activeCart.id;
    pendingCarts.set(activeCart.id, {
      cartId: activeCart.id,
      paymentMethod: payload.paymentMethod,
    });

    const totalAmount = Math.round(Number(activeCart.total ?? 0));
    const draftOrder: Order = {
      id: activeCart.id,
      orderNumber: `CART-${activeCart.id.slice(-6).toUpperCase()}`,
      userId: activeCart.customer_id ?? null,
      customerName: payload.shippingAddress.fullName,
      customerPhone: payload.shippingAddress.phone,
      shippingAddress: payload.shippingAddress,
      items: (activeCart.items ?? []).map((li: MedusaStoreLineItem) => ({
        productId: li.product_id || li.variant_id || li.id,
        productTitle: li.product_title || li.title || 'محصول',
        productImage: li.thumbnail || '',
        quantity: Math.max(1, Number(li.quantity ?? 1)),
        paymentMethod: payload.paymentMethod,
        originalUnitPrice: Math.round(Number(li.unit_price ?? 0)),
        appliedUnitPrice: Math.round(Number(li.unit_price ?? 0)),
        lineTotal: Math.round(Number(li.total ?? 0)),
      })),
      paymentMethod: payload.paymentMethod,
      paymentGateway: payload.paymentMethod === 'snapppay' ? 'snapppay' : 'zarinpal',
      paymentStatus: 'pending',
      shippingStatus: 'registered',
      trackingCode: 'در انتظار پرداخت',
      refId: '',
      subtotalOriginal: Math.round(Number(activeCart.item_subtotal ?? totalAmount)),
      productDiscountTotal: 0,
      couponCode: payload.couponCode || undefined,
      couponDiscount: Math.round(Number(activeCart.discount_total ?? 0)),
      finalPayable: totalAmount,
      smsSent: false,
      isSandbox: chosenProviderId === 'pp_system_default',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    return {
      order: draftOrder,
      orderToken: sessionId,
      gateway: {
        provider: payload.paymentMethod === 'snapppay' ? 'snapppay' : 'zarinpal',
        authority: sessionId,
        amount: totalAmount,
        mode: chosenProviderId === 'pp_system_default' ? 'sandbox' : 'live',
        isSandbox: chosenProviderId === 'pp_system_default',
      },
    };
  },

  async completeCheckout(
    cartId: string,
    outcome: 'success' | 'failed'
  ): Promise<{ order: Order; verified: boolean; message: string }> {
    const pending = pendingCarts.get(cartId);
    if (outcome !== 'success') {
      pendingCarts.delete(cartId);
      throw new Error('پرداخت لغو شد یا ناموفق بود.');
    }

    const sdk = getMedusaSdk();
    const completion = await sdk.store.cart.complete(cartId);
    pendingCarts.delete(cartId);

    if (completion.type !== 'order') {
      throw new Error(
        completion.error?.message || 'تکمیل سفارش در Medusa v2 با خطا مواجه شد.'
      );
    }

    const mapped = mapMedusaOrderToOrder(completion.order);
    if (pending) {
      mapped.paymentMethod = pending.paymentMethod;
      mapped.paymentGateway = pending.paymentMethod === 'snapppay' ? 'snapppay' : 'zarinpal';
    }
    return {
      order: mapped,
      verified: true,
      message: 'سفارش شما با موفقیت در Medusa v2 ثبت شد.',
    };
  },
};

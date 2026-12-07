import type {
  CategoryIconKey,
  CategoryItem,
  Order,
  OrderItem,
  PaymentMethod,
  PaymentStatus,
  Product,
  ProductColor,
  ShippingStatus,
  SpecialVariantOption,
  UserAccount,
} from '../types/store';

export interface MedusaStoreProductCategory {
  id: string;
  name: string;
  handle?: string | null;
  description?: string | null;
  rank?: number | null;
  metadata?: Record<string, unknown> | null;
}

export interface MedusaStoreProductOptionValue {
  id?: string;
  value?: string | null;
  option_id?: string | null;
}

export interface MedusaStoreProductOption {
  id: string;
  title?: string | null;
  values?: MedusaStoreProductOptionValue[] | null;
}

export interface MedusaStoreProductVariant {
  id: string;
  sku?: string | null;
  inventory_quantity?: number | null;
  manage_inventory?: boolean | null;
  calculated_price?: {
    calculated_amount?: number | null;
    original_amount?: number | null;
  } | null;
  options?: MedusaStoreProductOptionValue[] | null;
}

export interface MedusaStoreProduct {
  id: string;
  title?: string | null;
  subtitle?: string | null;
  description?: string | null;
  handle?: string | null;
  thumbnail?: string | null;
  weight?: number | null;
  images?: { id?: string; url?: string | null }[] | null;
  categories?: MedusaStoreProductCategory[] | null;
  collection?: { id?: string; title?: string | null } | null;
  options?: MedusaStoreProductOption[] | null;
  variants?: MedusaStoreProductVariant[] | null;
  tags?: { id?: string; value?: string | null }[] | null;
  metadata?: Record<string, unknown> | null;
  created_at?: string | Date | null;
}

export interface MedusaStoreCustomerAddress {
  id?: string;
  first_name?: string | null;
  last_name?: string | null;
  phone?: string | null;
  city?: string | null;
  address_1?: string | null;
  address_2?: string | null;
  postal_code?: string | null;
  is_default_shipping?: boolean | null;
}

export interface MedusaStoreCustomer {
  id: string;
  email?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  phone?: string | null;
  addresses?: MedusaStoreCustomerAddress[] | null;
  created_at?: string | Date | null;
}

export interface MedusaStoreLineItem {
  id: string;
  product_id?: string | null;
  variant_id?: string | null;
  product_title?: string | null;
  title?: string | null;
  variant_title?: string | null;
  thumbnail?: string | null;
  quantity?: number | null;
  unit_price?: number | null;
  total?: number | null;
}

export interface MedusaStoreOrder {
  id: string;
  display_id?: number | null;
  customer_id?: string | null;
  email?: string | null;
  payment_status?: string | null;
  fulfillment_status?: string | null;
  item_subtotal?: number | null;
  subtotal?: number | null;
  discount_total?: number | null;
  total?: number | null;
  shipping_address?: MedusaStoreCustomerAddress | null;
  items?: MedusaStoreLineItem[] | null;
  metadata?: Record<string, unknown> | null;
  created_at?: string | Date | null;
  updated_at?: string | Date | null;
}

export interface MedusaStoreCart {
  id: string;
  customer_id?: string | null;
  item_subtotal?: number | null;
  discount_total?: number | null;
  total?: number | null;
  items?: MedusaStoreLineItem[] | null;
}

const ALLOWED_ICONS = new Set<CategoryIconKey>([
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

function readMetaString(meta: Record<string, unknown> | null | undefined, key: string): string {
  const value = meta?.[key];
  return typeof value === 'string' ? value.trim() : '';
}

function readMetaStringArray(
  meta: Record<string, unknown> | null | undefined,
  key: string
): string[] {
  const value = meta?.[key];
  if (!Array.isArray(value)) return [];
  return value.map((item) => String(item).trim()).filter(Boolean);
}

function readMetaSpecs(
  meta: Record<string, unknown> | null | undefined
): { label: string; value: string }[] {
  const value = meta?.keySpecs;
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) => {
      if (!entry || typeof entry !== 'object') return null;
      const rec = entry as Record<string, unknown>;
      const label = String(rec.label ?? '').trim();
      const val = String(rec.value ?? '').trim();
      return label && val ? { label, value: val } : null;
    })
    .filter((entry): entry is { label: string; value: string } => entry !== null);
}

function resolveColorHex(label: string, meta?: Record<string, unknown> | null): string {
  const customMap = meta?.colorHexMap;
  if (customMap && typeof customMap === 'object') {
    const mapped = (customMap as Record<string, unknown>)[label];
    if (typeof mapped === 'string' && /^#[0-9a-fA-F]{6}$/.test(mapped.trim())) {
      return mapped.trim();
    }
  }
  const normalized = label.toLowerCase();
  if (normalized.includes('مشکی') || normalized.includes('black')) return '#111827';
  if (normalized.includes('سفید') || normalized.includes('white')) return '#f8fafc';
  if (normalized.includes('نقره') || normalized.includes('silver')) return '#cbd5e1';
  if (normalized.includes('طلایی') || normalized.includes('gold')) return '#d97706';
  if (normalized.includes('آبی') || normalized.includes('blue')) return '#2563eb';
  if (normalized.includes('قرمز') || normalized.includes('red')) return '#dc2626';
  if (normalized.includes('سبز') || normalized.includes('green')) return '#059669';
  if (normalized.includes('تیتانیوم') || normalized.includes('titanium')) return '#64748b';
  return '#334155';
}

export function mapMedusaCategoryToCategoryItem(
  cat: MedusaStoreProductCategory,
  index: number
): CategoryItem {
  const meta = (cat.metadata ?? undefined) as Record<string, unknown> | undefined;
  const rawIcon = readMetaString(meta, 'icon') as CategoryIconKey;
  const icon: CategoryIconKey = ALLOWED_ICONS.has(rawIcon) ? rawIcon : 'tag';
  const accentColor = readMetaString(meta, 'accentColor') || '#2563eb';
  const imageUrl = readMetaString(meta, 'imageUrl') || undefined;

  return {
    id: cat.handle || cat.id,
    name: cat.name,
    slug: cat.handle || cat.id,
    description: cat.description || '',
    icon,
    accentColor,
    imageUrl,
    showInHeader: meta?.showInHeader !== false,
    showOnHome: meta?.showOnHome !== false,
    active: true,
    order: typeof cat.rank === 'number' ? cat.rank : index,
  };
}

export function mapMedusaProductToProduct(prod: MedusaStoreProduct): Product {
  const meta = (prod.metadata ?? undefined) as Record<string, unknown> | undefined;
  const variants = Array.isArray(prod.variants) ? prod.variants : [];
  const primaryVariant = variants[0];

  const calculatedAmount = Number(primaryVariant?.calculated_price?.calculated_amount ?? 0);
  const originalAmount = Number(
    primaryVariant?.calculated_price?.original_amount ?? calculatedAmount
  );

  const originalPrice = Math.max(0, Math.round(originalAmount || calculatedAmount));
  const discountPercent =
    originalPrice > 0 && calculatedAmount > 0 && calculatedAmount < originalPrice
      ? Math.min(90, Math.max(0, Math.round(((originalPrice - calculatedAmount) / originalPrice) * 100)))
      : 0;

  const images: string[] = [];
  if (prod.thumbnail) {
    images.push(prod.thumbnail);
  }
  if (Array.isArray(prod.images)) {
    for (const img of prod.images) {
      if (img?.url && !images.includes(img.url)) {
        images.push(img.url);
      }
    }
  }

  const options = Array.isArray(prod.options) ? prod.options : [];
  const colorOption = options.find((opt) => /color|رنگ/i.test(opt.title || ''));
  const specialOption = options.find((opt) => opt.id !== colorOption?.id);

  const colors: ProductColor[] = Array.isArray(colorOption?.values)
    ? colorOption.values
        .map((val) => val.value?.trim())
        .filter((v): v is string => Boolean(v))
        .filter((v, idx, arr) => arr.indexOf(v) === idx)
        .map((val, idx) => ({
          id: `col-${idx}-${val}`,
          name: val,
          hex: resolveColorHex(val, meta),
        }))
    : [];

  const specialVariants: SpecialVariantOption[] = Array.isArray(specialOption?.values)
    ? specialOption.values
        .map((val) => val.value?.trim())
        .filter((v): v is string => Boolean(v))
        .filter((v, idx, arr) => arr.indexOf(v) === idx)
        .map((val) => {
          const matchedVariant = variants.find((variant) =>
            variant.options?.some(
              (o) => o.option_id === specialOption.id && o.value?.trim() === val
            )
          );
          const varAmount = Number(
            matchedVariant?.calculated_price?.original_amount ??
              matchedVariant?.calculated_price?.calculated_amount ??
              originalPrice
          );
          const priceDelta = Math.max(0, Math.round(varAmount - originalPrice));
          return {
            id: matchedVariant?.id ?? `var-${val}`,
            label: val,
            priceDelta,
          };
        })
    : [];

  let totalStock = 0;
  for (const variant of variants) {
    if (variant.manage_inventory === false) {
      totalStock += 10;
    } else {
      totalStock += Math.max(0, Number(variant.inventory_quantity ?? 0));
    }
  }

  const primaryCategory = prod.categories?.[0];
  const categorySlug = primaryCategory?.handle || primaryCategory?.id || 'gadget';

  return {
    id: prod.id,
    sku: primaryVariant?.sku || undefined,
    title: prod.title || '',
    category: categorySlug,
    brand: readMetaString(meta, 'brand') || prod.collection?.title || 'AvaTech',
    warranty: readMetaString(meta, 'warranty') || undefined,
    badgeText: readMetaString(meta, 'badgeText') || undefined,
    originalPrice,
    discountPercent,
    shortDescription: prod.subtitle || prod.description?.slice(0, 160) || '',
    fullDescription: prod.description || '',
    shortReview: readMetaString(meta, 'shortReview') || '',
    shortFeatures: readMetaStringArray(meta, 'shortFeatures'),
    keySpecs: readMetaSpecs(meta),
    images,
    extraImages: readMetaStringArray(meta, 'extraImages'),
    showColors: colors.length > 0,
    colors,
    showSpecialVariant: specialVariants.length > 0,
    specialVariantLabel: specialOption?.title || 'حافظه / نسخه',
    specialVariants,
    stock: totalStock,
    weightGrams: typeof prod.weight === 'number' ? prod.weight : undefined,
    published: true,
    tags: Array.isArray(prod.tags)
      ? prod.tags.map((t) => t.value?.trim()).filter((v): v is string => Boolean(v))
      : [],
    seoTitle: readMetaString(meta, 'seoTitle') || undefined,
    seoDescription: readMetaString(meta, 'seoDescription') || undefined,
    featuredOnHome: meta?.featuredOnHome === true,
    isDiscountedShowcase: discountPercent > 0 || meta?.isDiscountedShowcase === true,
    createdAt: prod.created_at ? String(prod.created_at) : new Date().toISOString(),
  };
}

export function resolveMedusaVariantForCartItem(
  medusaProduct: MedusaStoreProduct | undefined,
  selectedColorName?: string,
  selectedSpecialVariantIdOrLabel?: string
): string | null {
  const variants = medusaProduct?.variants;
  if (!Array.isArray(variants) || variants.length === 0) return null;

  if (selectedSpecialVariantIdOrLabel) {
    const directById = variants.find((v) => v.id === selectedSpecialVariantIdOrLabel);
    if (directById) {
      if (!selectedColorName) return directById.id;
      const colorMatch = directById.options?.some(
        (o) => o.value?.trim().toLowerCase() === selectedColorName.trim().toLowerCase()
      );
      if (colorMatch) return directById.id;
    }
  }

  const matched = variants.find((variant) => {
    const optionValues = (variant.options ?? []).map((o) => o.value?.trim().toLowerCase() ?? '');
    const colorOk =
      !selectedColorName || optionValues.includes(selectedColorName.trim().toLowerCase());
    const specialOk =
      !selectedSpecialVariantIdOrLabel ||
      variant.id === selectedSpecialVariantIdOrLabel ||
      optionValues.includes(selectedSpecialVariantIdOrLabel.trim().toLowerCase());
    return colorOk && specialOk;
  });

  return matched?.id ?? variants[0]?.id ?? null;
}

export function mapMedusaCustomerToUserAccount(customer: MedusaStoreCustomer): UserAccount {
  const firstName = (customer.first_name ?? '').trim();
  const lastName = (customer.last_name ?? '').trim();
  const fullName = `${firstName} ${lastName}`.trim() || customer.email || 'کاربر فروشگاه';
  const defaultAddr =
    customer.addresses?.find((a) => a.is_default_shipping) ?? customer.addresses?.[0];

  return {
    id: customer.id,
    fullName,
    phone: customer.phone || defaultAddr?.phone || '',
    phoneVerified: false,
    email: customer.email || '',
    city: defaultAddr?.city || '',
    address: [defaultAddr?.address_1, defaultAddr?.address_2].filter(Boolean).join('، '),
    postalCode: defaultAddr?.postal_code || '',
    role: 'customer',
    active: true,
    createdAt: customer.created_at ? String(customer.created_at) : new Date().toISOString(),
  };
}

function mapMedusaPaymentStatus(status?: string | null): PaymentStatus {
  if (status === 'captured' || status === 'authorized' || status === 'partially_captured') {
    return 'paid';
  }
  return 'pending';
}

function mapMedusaFulfillmentStatus(status?: string | null): ShippingStatus {
  if (status === 'delivered') return 'delivered';
  if (status === 'shipped' || status === 'partially_shipped') return 'shipped';
  if (status === 'fulfilled' || status === 'partially_fulfilled') return 'packaging';
  if (status === 'canceled') return 'cancelled';
  return 'processing';
}

export function mapMedusaOrderToOrder(order: MedusaStoreOrder): Order {
  const meta = (order.metadata ?? undefined) as Record<string, unknown> | undefined;
  const addr = order.shipping_address;
  const fullName =
    [addr?.first_name, addr?.last_name].filter(Boolean).join(' ').trim() ||
    order.email ||
    'مشتری';
  const paymentMethod: PaymentMethod =
    meta?.paymentMethod === 'snapppay' ? 'snapppay' : 'cash';

  const items: OrderItem[] = (order.items ?? []).map((item) => {
    const unitPrice = Math.round(Number(item.unit_price ?? 0));
    const quantity = Math.max(1, Number(item.quantity ?? 1));
    return {
      productId: item.product_id || item.variant_id || item.id,
      productTitle: item.product_title || item.title || 'محصول',
      productImage: item.thumbnail || '',
      quantity,
      selectedVariantLabel: item.variant_title || undefined,
      paymentMethod,
      originalUnitPrice: unitPrice,
      appliedUnitPrice: unitPrice,
      lineTotal: Math.round(Number(item.total ?? unitPrice * quantity)),
    };
  });

  const subtotalOriginal = Math.round(Number(order.item_subtotal ?? order.subtotal ?? 0));
  const discountTotal = Math.round(Number(order.discount_total ?? 0));
  const finalPayable = Math.round(Number(order.total ?? subtotalOriginal));

  return {
    id: order.id,
    orderNumber: order.display_id ? `MED-${order.display_id}` : order.id,
    userId: order.customer_id ?? null,
    customerName: fullName,
    customerPhone: addr?.phone || '',
    shippingAddress: {
      fullName,
      phone: addr?.phone || '',
      city: addr?.city || '',
      address: [addr?.address_1, addr?.address_2].filter(Boolean).join('، '),
      postalCode: addr?.postal_code || '',
    },
    items,
    paymentMethod,
    paymentGateway: paymentMethod === 'snapppay' ? 'snapppay' : 'zarinpal',
    paymentStatus: mapMedusaPaymentStatus(order.payment_status),
    shippingStatus: mapMedusaFulfillmentStatus(order.fulfillment_status),
    trackingCode: readMetaString(meta, 'trackingCode') || 'در حال پردازش',
    refId: readMetaString(meta, 'refId') || '',
    subtotalOriginal,
    productDiscountTotal: 0,
    couponDiscount: discountTotal,
    finalPayable,
    smsSent: false,
    createdAt: order.created_at ? String(order.created_at) : new Date().toISOString(),
    updatedAt: order.updated_at ? String(order.updated_at) : new Date().toISOString(),
  };
}

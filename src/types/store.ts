export type ProductCategory = string;

export type CategoryIconKey =
  | 'headphones'
  | 'smartphone'
  | 'laptop'
  | 'battery'
  | 'shield'
  | 'watch'
  | 'gamepad'
  | 'tablet'
  | 'camera'
  | 'speaker'
  | 'cpu'
  | 'tag'
  | 'sparkles';

export interface CategoryItem {
  id: string;
  name: string;
  slug: string;
  description: string;
  icon: CategoryIconKey;
  accentColor: string;
  imageUrl?: string;
  showInHeader: boolean;
  showOnHome: boolean;
  active: boolean;
  order: number;
}

export interface ProductColor {
  id: string;
  name: string;
  hex: string;
}

export interface SpecialVariantOption {
  id: string;
  label: string;
  priceDelta: number;
}

export interface Product {
  id: string;
  sku?: string;
  title: string;
  category: ProductCategory;
  brand: string;
  warranty?: string;
  badgeText?: string;
  originalPrice: number;
  discountPercent: number;
  shortDescription: string;
  fullDescription: string;
  shortReview: string;
  shortFeatures: string[];
  keySpecs: { label: string; value: string }[];
  images: string[];
  extraImages: string[];
  showColors: boolean;
  colors: ProductColor[];
  showSpecialVariant: boolean;
  specialVariantLabel: string;
  specialVariants: SpecialVariantOption[];
  stock: number;
  weightGrams?: number;
  published?: boolean;
  tags?: string[];
  seoTitle?: string;
  seoDescription?: string;
  featuredOnHome: boolean;
  isDiscountedShowcase: boolean;
  createdAt: string;
}

export interface ProductReview {
  id: string;
  productId: string;
  userId: string;
  userName: string;
  rating: number;
  comment: string;
  approved?: boolean;
  adminReply?: string;
  createdAt: string;
}

export type PaymentMethod = 'cash' | 'snapppay';

export type PaymentStatus = 'pending' | 'paid' | 'failed';

export type ShippingStatus =
  | 'registered'
  | 'processing'
  | 'packaging'
  | 'shipped'
  | 'delivered'
  | 'cancelled';

export interface CartItem {
  key: string;
  productId: string;
  quantity: number;
  selectedColor?: ProductColor;
  selectedSpecialVariant?: SpecialVariantOption;
  paymentMethod: PaymentMethod;
}

export interface OrderItem {
  productId: string;
  productTitle: string;
  productImage: string;
  quantity: number;
  selectedColorName?: string;
  selectedVariantLabel?: string;
  paymentMethod: PaymentMethod;
  originalUnitPrice: number;
  appliedUnitPrice: number;
  lineTotal: number;
}

export interface ShippingAddress {
  fullName: string;
  phone: string;
  city: string;
  address: string;
  postalCode: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  userId: string | null;
  customerName: string;
  customerPhone: string;
  shippingAddress: ShippingAddress;
  items: OrderItem[];
  paymentMethod: PaymentMethod;
  paymentGateway: 'zarinpal' | 'snapppay';
  paymentStatus: PaymentStatus;
  shippingStatus: ShippingStatus;
  trackingCode: string;
  refId: string;
  subtotalOriginal: number;
  productDiscountTotal: number;
  couponCode?: string;
  couponDiscount: number;
  finalPayable: number;
  installmentCount?: number;
  monthlyInstallment?: number;
  smsSent: boolean;
  smsMessage?: string;
  adminNote?: string;
  isSandbox?: boolean;
  orderToken?: string;
  createdAt: string;
  updatedAt: string;
}

export interface UserAccount {
  id: string;
  fullName: string;
  phone: string;
  phoneVerified?: boolean;
  email: string;
  city: string;
  address: string;
  postalCode: string;
  role: 'customer' | 'admin';
  active: boolean;
  createdAt: string;
}

export interface Coupon {
  id: string;
  code: string;
  type: 'percent' | 'fixed';
  value: number;
  minOrderAmount: number;
  active: boolean;
  usageCount: number;
  description: string;
}

export interface SupportAdvisor {
  id: string;
  name: string;
  role: string;
  phone: string;
  note: string;
}

export interface WhyUsItem {
  id: string;
  title: string;
  description: string;
}

export type BuiltinHomeSectionId =
  | 'heroSlider'
  | 'amazingDeals'
  | 'audioShowcase'
  | 'promoBanners'
  | 'categoryGrid'
  | 'bottomServicesAbout';

export type HomeSectionId = BuiltinHomeSectionId | `custom-${string}`;

export type SectionWidthMode = 'container' | 'wide' | 'full';
export type SectionSizeScale = 'sm' | 'md' | 'lg' | 'xl';

export type CustomBlockType =
  | 'banner-single'
  | 'banner-grid'
  | 'product-shelf'
  | 'product-grid'
  | 'promo-box'
  | 'category-strip';

export interface CustomBannerSlot {
  id: string;
  title: string;
  imageUrl: string;
  linkType: 'category' | 'product';
  targetCategory?: string;
  targetProductId?: string;
}

export interface CustomBlockData {
  blockType: CustomBlockType;
  title: string;
  subtitle?: string;
  badgeText?: string;
  ctaText?: string;
  linkType?: 'category' | 'product';
  targetCategory?: string;
  targetProductId?: string;
  imageUrl?: string;
  banners?: CustomBannerSlot[];
  columns?: 2 | 3 | 4 | 5;
  itemLimit?: number;
  sourceFilter?: 'all' | 'discounted' | 'newest' | 'category';
  categoryId?: string;
  bgStart?: string;
  bgEnd?: string;
  textColor?: 'light' | 'dark';
  textAlign?: 'right' | 'center';
}

export interface HomeSectionConfig {
  id: HomeSectionId;
  label: string;
  description: string;
  visible: boolean;
  widthMode?: SectionWidthMode;
  sizeScale?: SectionSizeScale;
  customBlock?: CustomBlockData;
}

export interface HeroSlideItem {
  id: string;
  productId: string;
  imageUrl: string;
  title: string;
  tag: string;
  active: boolean;
}

export interface PromoBannerItem {
  id: string;
  title: string;
  imageUrl: string;
  linkType: 'category' | 'product';
  targetCategory?: string;
  targetProductId?: string;
  active: boolean;
}

export interface ThemeColorsConfig {
  presetId: string;
  primaryColor: string;
  accentColor: string;
  secondaryColor: string;
  canvasBg: string;
  headerNavBg: string;
  discountBadgeColor: string;
}

export interface LayoutSettingsConfig {
  heroWidthMode: 'full' | 'boxed';
  heroHeightMode: 'compact' | 'standard' | 'tall';
  heroAutoPlay: boolean;
  heroAutoPlaySeconds: number;
  heroShowDots: boolean;
  heroShowCaption: boolean;
  promoBannerLayout: 'stacked' | 'grid-2';
  promoBannerAspect: 'slim' | 'balanced' | 'tall';
  desktopGridCols: 3 | 4 | 5;
  mobileGridCols: 1 | 2;
  sectionSpacing: 'compact' | 'normal' | 'relaxed';
  cardStyle: 'glass' | 'minimal' | 'elevated';
  borderRadius: 'sharp' | 'balanced' | 'pill';
}

export interface ShelfSettingsConfig {
  title: string;
  subtitle: string;
  gradientStart: string;
  gradientEnd: string;
  itemLimit: number;
  showCountdown?: boolean;
  categoryFilter?: string;
}

export interface CardDisplaySettings {
  showFastDelivery: boolean;
  showColorSwatches: boolean;
  showOldPrice: boolean;
  showDiscountBadge: boolean;
  showBrandName: boolean;
}

export interface AppearanceEffectsConfig {
  glassBlur: 'low' | 'medium' | 'high';
  showAmbientOrbs: boolean;
  animationMode: 'smooth' | 'subtle' | 'none';
}

export interface HeaderExtrasConfig {
  showConsultButton: boolean;
  showCategoryBar: boolean;
  announcementBg: string;
}

export type SiteFontFamily = 'iransansx' | 'yekanbakh' | 'vazirmatn';

export type FontReadabilityScale = 'compact' | 'balanced' | 'comfortable';

export interface TypographyConfig {
  fontFamily: SiteFontFamily;
  readabilityScale: FontReadabilityScale;
  persianNumerals: boolean;
}

export interface AppearanceConfig {
  sections: HomeSectionConfig[];
  heroSlides: HeroSlideItem[];
  promoBanners: PromoBannerItem[];
  colors: ThemeColorsConfig;
  layout: LayoutSettingsConfig;
  amazingDealsShelf: ShelfSettingsConfig;
  secondaryShelf: ShelfSettingsConfig;
  cardDisplay: CardDisplaySettings;
  effects: AppearanceEffectsConfig;
  headerExtras: HeaderExtrasConfig;
  typography: TypographyConfig;
}

export interface StoreSettings {
  shippingCost: number;
  freeShippingThreshold: number;
  tehranDeliveryText: string;
  countryDeliveryText: string;
  lowStockThreshold: number;
  seoHomeTitle: string;
  seoHomeDescription: string;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  allowGuestCheckout: boolean;
  autoApproveReviews: boolean;
}

export interface SiteConfig {
  header: {
    brandName: string;
    announcementText: string;
    showAnnouncement: boolean;
  };
  heroBanner: {
    productId: string;
    kicker: string;
    title: string;
    shortDescription: string;
    imageUrl: string;
    features: string[];
    ctaText: string;
    originalPriceOverride?: number;
    discountPercentOverride?: number;
  };
  supportSection: {
    title: string;
    subtitle: string;
    advisors: SupportAdvisor[];
    generalPhone: string;
    supportHours: string;
  };
  aboutSection: {
    title: string;
    description: string;
    whyBuyTitle: string;
    reasons: WhyUsItem[];
  };
  footer: {
    aboutText: string;
    address: string;
    supportPhone: string;
    copyrightText: string;
    enamadCode: string;
    zarinpalMerchantTitle: string;
    snappPayTitle: string;
    socials: {
      instagram: string;
      telegram: string;
      aparat: string;
      twitter: string;
      linkedin: string;
    };
  };
  appearance?: AppearanceConfig;
}

export interface IntegrationsConfig {
  zarinpal: {
    enabled: boolean;
    mode: 'sandbox' | 'production';
    callbackUrl: string;
    envConfigured?: boolean;
  };
  snapppay: {
    enabled: boolean;
    mode: 'sandbox' | 'production';
    installmentCount: number;
    commissionNotice: string;
    envConfigured?: boolean;
  };
  torob: {
    enabled: boolean;
    feedPath: string;
    includeOutOfStock: boolean;
    envConfigured?: boolean;
  };
  sms: {
    enabled: boolean;
    provider: 'kavenegar' | 'melipayamak' | 'farazsms';
    senderNumber: string;
    otpTemplate: string;
    orderPaidTemplate: string;
    sendOnlyOnVerifiedPayment: boolean;
    envConfigured?: boolean;
  };
}

export interface SmsLogEntry {
  id: string;
  phone: string;
  type: 'otp' | 'order_confirmed' | 'shipping_update' | 'test';
  message: string;
  mode: 'sandbox' | 'live';
  orderNumber?: string;
  createdAt: string;
}

export interface DatabaseStatusInfo {
  configured: boolean;
  connected: boolean;
  engine: 'postgresql-17' | 'local-json';
  host: string;
  port: number;
  database: string;
  username: string;
  serverVersion?: string;
  lastSyncedAt?: string;
  tablesCount: number;
  error?: string;
}

export interface SalesAnalytics {
  totalRevenue: number;
  totalOrders: number;
  paidOrders: number;
  pendingOrFailedOrders: number;
  averageOrderValue: number;
  cashRevenue: number;
  snappPayRevenue: number;
  cashOrdersCount: number;
  snappPayOrdersCount: number;
  series: {
    label: string;
    revenue: number;
    orders: number;
  }[];
}


import type {
  AppearanceConfig,
  BuiltinHomeSectionId,
  CustomBannerSlot,
  CustomBlockData,
  CustomBlockType,
  FontReadabilityScale,
  HomeSectionConfig,
  HomeSectionId,
  SectionSizeScale,
  SectionWidthMode,
  SiteFontFamily,
  ThemeColorsConfig,
  TypographyConfig,
} from '../types/store';

export interface SiteFontOptionMeta {
  id: SiteFontFamily;
  name: string;
  englishName: string;
  badge: string;
  description: string;
  cssFamilyStack: string;
  lineHeight: string;
  headingLineHeight: string;
  requiresUploadHint?: boolean;
}

export const SITE_FONT_OPTIONS: SiteFontOptionMeta[] = [
  {
    id: 'iransansx',
    name: 'ایران‌سنس X',
    englishName: 'IRANSansX',
    badge: 'پیشنهادی و فوق‌خوانا',
    description:
      'تایپ‌فیس مدرن، چشم‌نواز و بسیار خوانا برای فروشگاه‌های آنلاین با پشتیبانی کامل از اعداد فارسی (ss02) و قیمت‌های هم‌عرض (ss03).',
    cssFamilyStack:
      '"IRANSansX", "IRANSansX VF", "Vazirmatn Variable", "Vazirmatn", -apple-system, BlinkMacSystemFont, "Segoe UI", Tahoma, sans-serif',
    lineHeight: '1.78',
    headingLineHeight: '1.42',
    requiresUploadHint: true,
  },
  {
    id: 'yekanbakh',
    name: 'یکان بخ',
    englishName: 'Yekan Bakh',
    badge: 'کلاسیک و هندسی',
    description:
      'فونت محبوب و مدرن فارسی با ساختار هندسی منسجم و خوانایی بالا در تیترها، کارت‌های محصول و پنل کاربری.',
    cssFamilyStack:
      '"Yekan Bakh", "Yekan Bakh VF", "YekanBakh", "Vazirmatn Variable", "Vazirmatn", -apple-system, BlinkMacSystemFont, "Segoe UI", Tahoma, sans-serif',
    lineHeight: '1.76',
    headingLineHeight: '1.4',
    requiresUploadHint: true,
  },
  {
    id: 'vazirmatn',
    name: 'وزیرمتن',
    englishName: 'Vazirmatn',
    badge: 'داخلی و آماده',
    description:
      'فونت متن‌باز استاندارد و سبک فارسی، همیشه آماده و بدون نیاز به آپلود فایل اضافه.',
    cssFamilyStack:
      '"Vazirmatn Variable", "Vazirmatn", -apple-system, BlinkMacSystemFont, "Segoe UI", Tahoma, sans-serif',
    lineHeight: '1.75',
    headingLineHeight: '1.42',
    requiresUploadHint: false,
  },
];

export function getSiteFontMeta(fontId?: SiteFontFamily): SiteFontOptionMeta {
  return SITE_FONT_OPTIONS.find((f) => f.id === fontId) ?? SITE_FONT_OPTIONS[0];
}

export const UPLOADED_BANNER_ASSETS = {
  boombox4: '/assets/aistudio/Picsart_26-11-29_21-37-36-785_33ae0d65.jpg',
  auraStudio5: '/assets/aistudio/Picsart_26-11-29_21-37-58-788_9f51251b.jpg',
  baseus65: '/assets/aistudio/Picsart_26-11-29_21-37-46-810_9771418c.jpg',
  giftGuide: '/assets/aistudio/Picsart_26-11-29_21-38-07-315_fc2f0fee.jpg',
  watchSale: '/assets/aistudio/Picsart_26-11-29_21-37-24-801_f928d042.jpg',
  powerbankWide: '/assets/aistudio/Picsart_26-11-29_21-38-15-980_70f57653.jpg',
  glassWide: '/assets/aistudio/Picsart_26-11-29_21-38-25-605_d06a5b5b.jpg',
} as const;

export const BANNER_GALLERY_PRESETS: { label: string; category: string; url: string }[] = [
  { label: 'بنر JBL Boombox 4', category: 'بنر اصلی', url: UPLOADED_BANNER_ASSETS.boombox4 },
  { label: 'بنر Harman Kardon Aura 5', category: 'بنر اصلی', url: UPLOADED_BANNER_ASSETS.auraStudio5 },
  { label: 'بنر شارژر و پاوربانک Baseus', category: 'بنر اصلی', url: UPLOADED_BANNER_ASSETS.baseus65 },
  { label: 'بنر پکیج هدیه JBL', category: 'بنر اصلی', url: UPLOADED_BANNER_ASSETS.giftGuide },
  { label: 'بنر فروش ویژه ساعت هوشمند', category: 'بنر اصلی', url: UPLOADED_BANNER_ASSETS.watchSale },
  { label: 'بنر عریض پاوربانک (Baseus/Xiaomi)', category: 'بنر میانی', url: UPLOADED_BANNER_ASSETS.powerbankWide },
  { label: 'بنر عریض گلس مات و شیشه‌ای', category: 'بنر میانی', url: UPLOADED_BANNER_ASSETS.glassWide },
];

export interface ThemePresetItem {
  id: string;
  name: string;
  tagline: string;
  colors: ThemeColorsConfig;
  amazingStart: string;
  amazingEnd: string;
  secondaryStart: string;
  secondaryEnd: string;
}

export const THEME_PRESETS: ThemePresetItem[] = [
  {
    id: 'avatech-ocean',
    name: 'آبی اقیانوسی آواتک',
    tagline: 'تم اصلی و امضای فروشگاه',
    colors: {
      presetId: 'avatech-ocean',
      primaryColor: '#0f2356',
      accentColor: '#4f46e5',
      secondaryColor: '#7c3aed',
      canvasBg: '#e5ebf6',
      headerNavBg: '#0d2154',
      discountBadgeColor: '#2563eb',
    },
    amazingStart: '#0f2356',
    amazingEnd: '#7c3aed',
    secondaryStart: '#0f2356',
    secondaryEnd: '#0284c7',
  },
  {
    id: 'emerald-luxury',
    name: 'زمردی لوکس',
    tagline: 'سبز مدرن و آرامش‌بخش',
    colors: {
      presetId: 'emerald-luxury',
      primaryColor: '#064e3b',
      accentColor: '#059669',
      secondaryColor: '#0d9488',
      canvasBg: '#e4f2ee',
      headerNavBg: '#064e3b',
      discountBadgeColor: '#059669',
    },
    amazingStart: '#064e3b',
    amazingEnd: '#0d9488',
    secondaryStart: '#0f766e',
    secondaryEnd: '#0284c7',
  },
  {
    id: 'royal-ruby',
    name: 'یاقوتی پرانرژی',
    tagline: 'مناسب جشنواره‌ها و تخفیف‌های داغ',
    colors: {
      presetId: 'royal-ruby',
      primaryColor: '#4c0519',
      accentColor: '#e11d48',
      secondaryColor: '#9333ea',
      canvasBg: '#f4e9f0',
      headerNavBg: '#3b0724',
      discountBadgeColor: '#e11d48',
    },
    amazingStart: '#881337',
    amazingEnd: '#e11d48',
    secondaryStart: '#581c87',
    secondaryEnd: '#be185d',
  },
  {
    id: 'sunset-amber',
    name: 'نارنجی و طلایی مدرن',
    tagline: 'گرم، پرنشاط و متمایز',
    colors: {
      presetId: 'sunset-amber',
      primaryColor: '#431407',
      accentColor: '#ea580c',
      secondaryColor: '#d97706',
      canvasBg: '#f6eee6',
      headerNavBg: '#431407',
      discountBadgeColor: '#ea580c',
    },
    amazingStart: '#7c2d12',
    amazingEnd: '#ea580c',
    secondaryStart: '#92400e',
    secondaryEnd: '#d97706',
  },
  {
    id: 'midnight-cobalt',
    name: 'سرمه‌ای نیمه‌شب',
    tagline: 'تکنولوژیک و فوق‌حرفه‌ای',
    colors: {
      presetId: 'midnight-cobalt',
      primaryColor: '#0f172a',
      accentColor: '#2563eb',
      secondaryColor: '#0891b2',
      canvasBg: '#e2eaf6',
      headerNavBg: '#090f20',
      discountBadgeColor: '#0284c7',
    },
    amazingStart: '#0f172a',
    amazingEnd: '#2563eb',
    secondaryStart: '#1e293b',
    secondaryEnd: '#0891b2',
  },
  {
    id: 'velvet-violet',
    name: 'بنفش مخملی',
    tagline: 'شیک و خاص برای گجت‌های پریمیوم',
    colors: {
      presetId: 'velvet-violet',
      primaryColor: '#2e1065',
      accentColor: '#7c3aed',
      secondaryColor: '#db2777',
      canvasBg: '#efe8fa',
      headerNavBg: '#2e1065',
      discountBadgeColor: '#7c3aed',
    },
    amazingStart: '#3b0764',
    amazingEnd: '#9333ea',
    secondaryStart: '#4c1d95',
    secondaryEnd: '#db2777',
  },
];

export const DEFAULT_HOME_SECTIONS: HomeSectionConfig[] = [
  {
    id: 'heroSlider',
    label: 'بنر اسلایدشو اصلی',
    description: 'اسلایدر بزرگ بالای صفحه با قابلیت لمس و کلیک روی محصول',
    visible: true,
    widthMode: 'full',
    sizeScale: 'md',
  },
  {
    id: 'amazingDeals',
    label: 'قفسه پیشنهاد شگفت‌انگیز',
    description: 'محصولات دارای تخفیف ویژه همراه با تایمر شمارش معکوس',
    visible: true,
    widthMode: 'container',
    sizeScale: 'md',
  },
  {
    id: 'audioShowcase',
    label: 'قفسه دوم محصولات (اسپیکر و صدا)',
    description: 'قفسه اسکرول افقی قابل تنظیم برای هر دسته‌بندی دلخواه',
    visible: true,
    widthMode: 'container',
    sizeScale: 'md',
  },
  {
    id: 'promoBanners',
    label: 'بنرهای تبلیغاتی میانی (پاوربانک و گلس)',
    description: 'بنرهای کلیکی هدایت به دسته‌بندی یا محصول خاص',
    visible: true,
    widthMode: 'container',
    sizeScale: 'md',
  },
  {
    id: 'categoryGrid',
    label: 'شبکه محصولات بر اساس دسته‌بندی',
    description: 'نمایش تب‌بندی‌شده و جدولی تمام کالاهای فروشگاه',
    visible: true,
    widthMode: 'container',
    sizeScale: 'md',
  },
  {
    id: 'bottomServicesAbout',
    label: 'خدمات فروشگاه، معرفی و تماس',
    description: '۴ کارت مزیت فروشگاه، معرفی کوتاه و شماره‌های مستقیم',
    visible: true,
    widthMode: 'container',
    sizeScale: 'md',
  },
];

export interface CustomBlockTemplateMeta {
  blockType: CustomBlockType;
  label: string;
  shortDesc: string;
  defaultWidth: SectionWidthMode;
  defaultSize: SectionSizeScale;
}

export const CUSTOM_BLOCK_TEMPLATES: CustomBlockTemplateMeta[] = [
  {
    blockType: 'banner-single',
    label: 'کادر بنر تک کلیکی',
    shortDesc: 'بنر تبلیغاتی عریض یا تمام‌عرض با لینک به دسته یا محصول',
    defaultWidth: 'container',
    defaultSize: 'md',
  },
  {
    blockType: 'banner-grid',
    label: 'گالری ۲ یا ۳ بنر کنار هم',
    shortDesc: 'چیدمان چند بنر در یک ردیف برای کمپین‌ها و دسته‌ها',
    defaultWidth: 'container',
    defaultSize: 'md',
  },
  {
    blockType: 'product-shelf',
    label: 'قفسه افقی محصولات جدید',
    shortDesc: 'اسکرول افقی محصولات فیلترشده با رنگ‌بندی گرادیانی دلخواه',
    defaultWidth: 'container',
    defaultSize: 'md',
  },
  {
    blockType: 'product-grid',
    label: 'شبکه جدولی محصولات',
    shortDesc: 'نمایش ۲ تا ۵ ستونه محصولات منتخب، تخفیف‌دار یا دسته‌بندی خاص',
    defaultWidth: 'container',
    defaultSize: 'md',
  },
  {
    blockType: 'promo-box',
    label: 'کادر تبلیغاتی / اطلاعیه + دکمه',
    shortDesc: 'کادر جذاب با تیتر، توضیحات، نشان ویژه، تصویر اختیاری و دکمه اقدام',
    defaultWidth: 'container',
    defaultSize: 'md',
  },
  {
    blockType: 'category-strip',
    label: 'نوار سریع دسته‌بندی‌ها',
    shortDesc: 'کارت‌های دسترسی سریع و رنگارنگ به تمام دسته‌بندی‌های فروشگاه',
    defaultWidth: 'container',
    defaultSize: 'md',
  },
];

export const DEFAULT_APPEARANCE: AppearanceConfig = {
  sections: DEFAULT_HOME_SECTIONS.map((s) => ({ ...s })),
  heroSlides: [
    {
      id: 'slide-boombox4',
      productId: 'prod-speaker-boombox4',
      imageUrl: UPLOADED_BANNER_ASSETS.boombox4,
      title: 'اسپیکر بلوتوثی جی‌بی‌ال مدل JBL Boombox 4',
      tag: 'پرچمدار صدای پرتابل',
      active: true,
    },
    {
      id: 'slide-aura5',
      productId: 'prod-speaker-aura5',
      imageUrl: UPLOADED_BANNER_ASSETS.auraStudio5,
      title: 'اسپیکر خانگی هارمن کاردن مدل Aura Studio 5',
      tag: 'صدای لوکس ۳۶۰ درجه',
      active: true,
    },
    {
      id: 'slide-baseus65',
      productId: 'prod-powerbank-baseus65',
      imageUrl: UPLOADED_BANNER_ASSETS.baseus65,
      title: 'پاوربانک و شارژر سریع ۶۵ وات بیسوس',
      tag: 'فست‌شارژ لپ‌تاپ و موبایل',
      active: true,
    },
    {
      id: 'slide-giftpack',
      productId: 'prod-jbl-giftpack',
      imageUrl: UPLOADED_BANNER_ASSETS.giftGuide,
      title: 'پکیج هدیه ویژه جی‌بی‌ال (هدفون + اسپیکر)',
      tag: 'پیشنهاد هدیه خاص',
      active: true,
    },
  ],
  promoBanners: [
    {
      id: 'promo-powerbank',
      title: 'خرید انواع پاور بانک Baseus و Xiaomi',
      imageUrl: UPLOADED_BANNER_ASSETS.powerbankWide,
      linkType: 'category',
      targetCategory: 'powerbank',
      active: true,
    },
    {
      id: 'promo-glass',
      title: 'خرید انواع گلس مات، شیشه‌ای و سرامیکی',
      imageUrl: UPLOADED_BANNER_ASSETS.glassWide,
      linkType: 'category',
      targetCategory: 'glass',
      active: true,
    },
  ],
  colors: {
    presetId: 'avatech-ocean',
    primaryColor: '#0f2356',
    accentColor: '#4f46e5',
    secondaryColor: '#7c3aed',
    canvasBg: '#e5ebf6',
    headerNavBg: '#0d2154',
    discountBadgeColor: '#2563eb',
  },
  layout: {
    heroWidthMode: 'full',
    heroHeightMode: 'standard',
    heroAutoPlay: true,
    heroAutoPlaySeconds: 6,
    heroShowDots: false,
    heroShowCaption: false,
    promoBannerLayout: 'stacked',
    promoBannerAspect: 'balanced',
    desktopGridCols: 4,
    mobileGridCols: 2,
    sectionSpacing: 'normal',
    cardStyle: 'glass',
    borderRadius: 'balanced',
  },
  amazingDealsShelf: {
    title: 'پیشنهاد شگفت‌انگیز',
    subtitle: 'تخفیف نقدی ویژه پرچمدارها',
    gradientStart: '#0f2356',
    gradientEnd: '#7c3aed',
    itemLimit: 8,
    showCountdown: true,
  },
  secondaryShelf: {
    title: 'اسپیکر، هدفون و صدا',
    subtitle: 'جدیدترین محصولات JBL، هارمن کاردن و آوا استودیو',
    gradientStart: '#0f2356',
    gradientEnd: '#0284c7',
    itemLimit: 8,
    categoryFilter: 'audio',
  },
  cardDisplay: {
    showFastDelivery: true,
    showColorSwatches: true,
    showOldPrice: true,
    showDiscountBadge: true,
    showBrandName: true,
  },
  effects: {
    glassBlur: 'medium',
    showAmbientOrbs: true,
    animationMode: 'smooth',
  },
  headerExtras: {
    showConsultButton: true,
    showCategoryBar: true,
    announcementBg: '#0b1f4d',
  },
  typography: {
    fontFamily: 'iransansx',
    readabilityScale: 'balanced',
    persianNumerals: true,
  },
};

const HEX_COLOR_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export function sanitizeHexColor(value: string | undefined, fallback: string): string {
  if (typeof value === 'string' && HEX_COLOR_RE.test(value.trim())) {
    return value.trim();
  }
  return fallback;
}

export function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

const VALID_WIDTH_MODES = new Set<SectionWidthMode>(['container', 'wide', 'full']);
const VALID_SIZE_SCALES = new Set<SectionSizeScale>(['sm', 'md', 'lg', 'xl']);
const VALID_CUSTOM_BLOCK_TYPES = new Set<CustomBlockType>([
  'banner-single',
  'banner-grid',
  'product-shelf',
  'product-grid',
  'promo-box',
  'category-strip',
]);
const BUILTIN_SECTION_IDS = new Set<BuiltinHomeSectionId>(
  DEFAULT_HOME_SECTIONS.map((s) => s.id as BuiltinHomeSectionId)
);

export function normalizeWidthMode(
  val: unknown,
  fallback: SectionWidthMode = 'container'
): SectionWidthMode {
  return typeof val === 'string' && VALID_WIDTH_MODES.has(val as SectionWidthMode)
    ? (val as SectionWidthMode)
    : fallback;
}

export function normalizeSizeScale(
  val: unknown,
  fallback: SectionSizeScale = 'md'
): SectionSizeScale {
  return typeof val === 'string' && VALID_SIZE_SCALES.has(val as SectionSizeScale)
    ? (val as SectionSizeScale)
    : fallback;
}

export function getSectionWidthClass(widthMode?: SectionWidthMode): string {
  if (widthMode === 'full') return 'w-full px-0';
  if (widthMode === 'wide') return 'max-w-[1680px] mx-auto px-2 sm:px-4 lg:px-6';
  return 'max-w-[1440px] mx-auto px-3 sm:px-5 lg:px-8';
}

export function normalizeCustomBlock(raw: Partial<CustomBlockData> | undefined): CustomBlockData {
  const blockType: CustomBlockType =
    raw?.blockType && VALID_CUSTOM_BLOCK_TYPES.has(raw.blockType)
      ? raw.blockType
      : 'promo-box';

  const allowedCols = [2, 3, 4, 5] as const;
  const columns = allowedCols.includes(raw?.columns as 2 | 3 | 4 | 5)
    ? (raw?.columns as 2 | 3 | 4 | 5)
    : blockType === 'banner-grid'
      ? 2
      : 4;

  const sourceFilter =
    raw?.sourceFilter === 'discounted' ||
    raw?.sourceFilter === 'newest' ||
    raw?.sourceFilter === 'category'
      ? raw.sourceFilter
      : 'all';

  const banners: CustomBannerSlot[] | undefined = Array.isArray(raw?.banners)
    ? raw.banners
        .filter((b) => b && typeof b === 'object')
        .map((b, idx) => ({
          id: typeof b.id === 'string' && b.id.trim() ? b.id : `slot-${idx + 1}`,
          title: typeof b.title === 'string' ? b.title.trim() : `بنر ${idx + 1}`,
          imageUrl:
            typeof b.imageUrl === 'string' && b.imageUrl.trim()
              ? b.imageUrl.trim()
              : UPLOADED_BANNER_ASSETS.powerbankWide,
          linkType: b.linkType === 'product' ? 'product' : 'category',
          targetCategory: typeof b.targetCategory === 'string' ? b.targetCategory : 'all',
          targetProductId: typeof b.targetProductId === 'string' ? b.targetProductId : undefined,
        }))
    : undefined;

  return {
    blockType,
    title: typeof raw?.title === 'string' && raw.title.trim() ? raw.title.trim() : 'کادر سفارشی جدید',
    subtitle: typeof raw?.subtitle === 'string' ? raw.subtitle.trim() : '',
    badgeText: typeof raw?.badgeText === 'string' ? raw.badgeText.trim() : '',
    ctaText: typeof raw?.ctaText === 'string' ? raw.ctaText.trim() : 'مشاهده محصولات',
    linkType: raw?.linkType === 'product' ? 'product' : 'category',
    targetCategory: typeof raw?.targetCategory === 'string' ? raw.targetCategory : 'all',
    targetProductId: typeof raw?.targetProductId === 'string' ? raw.targetProductId : undefined,
    imageUrl: typeof raw?.imageUrl === 'string' ? raw.imageUrl.trim() : '',
    banners,
    columns,
    itemLimit: clampNumber(raw?.itemLimit, 2, 16, 8),
    sourceFilter,
    categoryId: typeof raw?.categoryId === 'string' ? raw.categoryId : 'all',
    bgStart: sanitizeHexColor(raw?.bgStart, '#0f2356'),
    bgEnd: sanitizeHexColor(raw?.bgEnd, '#4f46e5'),
    textColor: raw?.textColor === 'dark' ? 'dark' : 'light',
    textAlign: raw?.textAlign === 'center' ? 'center' : 'right',
  };
}

export function createCustomBlockSection(blockType: CustomBlockType): HomeSectionConfig {
  const uniqueId: HomeSectionId = `custom-${blockType}-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`;
  const meta =
    CUSTOM_BLOCK_TEMPLATES.find((t) => t.blockType === blockType) ?? CUSTOM_BLOCK_TEMPLATES[0];

  const baseDefaults: Record<CustomBlockType, CustomBlockData> = {
    'banner-single': {
      blockType: 'banner-single',
      title: 'بنر ویژه جشنواره فروش',
      subtitle: 'تخفیف اختصاصی برای خرید نقدی و ارسال فوری',
      imageUrl: UPLOADED_BANNER_ASSETS.watchSale,
      linkType: 'category',
      targetCategory: 'all',
    },
    'banner-grid': {
      blockType: 'banner-grid',
      title: 'گالری بنرهای منتخب',
      columns: 2,
      banners: [
        {
          id: `slot-${Date.now()}-1`,
          title: 'انواع پاوربانک و شارژر سریع',
          imageUrl: UPLOADED_BANNER_ASSETS.powerbankWide,
          linkType: 'category',
          targetCategory: 'powerbank',
        },
        {
          id: `slot-${Date.now()}-2`,
          title: 'گلس مات، شیشه‌ای و محافظ',
          imageUrl: UPLOADED_BANNER_ASSETS.glassWide,
          linkType: 'category',
          targetCategory: 'glass',
        },
      ],
    },
    'product-shelf': {
      blockType: 'product-shelf',
      title: 'پرفروش‌ترین‌های هفته',
      subtitle: 'انتخاب مشتریان آواتک با ضمانت اصالت',
      sourceFilter: 'discounted',
      categoryId: 'all',
      itemLimit: 8,
      bgStart: '#0f2356',
      bgEnd: '#0284c7',
      textColor: 'light',
    },
    'product-grid': {
      blockType: 'product-grid',
      title: 'منتخب جدیدترین کالاها',
      subtitle: 'جدیدترین محصولات اضافه‌شده به فروشگاه',
      sourceFilter: 'newest',
      categoryId: 'all',
      columns: 4,
      itemLimit: 8,
    },
    'promo-box': {
      blockType: 'promo-box',
      title: 'جشنواره خرید اقساطی بدون کارمزد اسنپ‌پی',
      subtitle: 'همین حالا کالای دلخواهت رو در ۴ قسط مساوی بدون ضامن و چک سفارش بده!',
      badgeText: 'فروش ویژه اقساطی',
      ctaText: 'مشاهده همه کالاها',
      linkType: 'category',
      targetCategory: 'all',
      imageUrl: UPLOADED_BANNER_ASSETS.giftGuide,
      bgStart: '#0f2356',
      bgEnd: '#7c3aed',
      textColor: 'light',
      textAlign: 'right',
    },
    'category-strip': {
      blockType: 'category-strip',
      title: 'دسته‌بندی‌های محبوب فروشگاه',
      subtitle: 'دسترسی سریع به جدیدترین تجهیزات دیجیتال',
      columns: 4,
    },
  };

  const block = normalizeCustomBlock(baseDefaults[blockType]);
  return {
    id: uniqueId,
    label: block.title,
    description: meta.shortDesc,
    visible: true,
    widthMode: meta.defaultWidth,
    sizeScale: meta.defaultSize,
    customBlock: block,
  };
}

export function duplicateCustomBlockSection(
  sections: HomeSectionConfig[],
  id: HomeSectionId
): HomeSectionConfig[] {
  const idx = sections.findIndex((s) => s.id === id);
  if (idx === -1) return sections;
  const orig = sections[idx];
  if (!orig.customBlock) return sections;
  const clone: HomeSectionConfig = {
    ...structuredClone(orig),
    id: `custom-${orig.customBlock.blockType}-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`,
    label: `${orig.label} (کپی)`,
    customBlock: {
      ...structuredClone(orig.customBlock),
      title: `${orig.customBlock.title} (کپی)`,
    },
  };
  const copy = [...sections];
  copy.splice(idx + 1, 0, clone);
  return copy;
}

export function removeCustomBlockSection(
  sections: HomeSectionConfig[],
  id: HomeSectionId
): HomeSectionConfig[] {
  if (!String(id).startsWith('custom-')) return sections;
  return sections.filter((s) => s.id !== id);
}

export function normalizeAppearance(raw?: Partial<AppearanceConfig> | null): AppearanceConfig {
  if (!raw || typeof raw !== 'object') {
    return structuredClone(DEFAULT_APPEARANCE);
  }

  // Merge sections preserving user order for BOTH built-in sections and custom-* blocks
  const seenIds = new Set<HomeSectionId>();
  const normalizedSections: HomeSectionConfig[] = [];

  if (Array.isArray(raw.sections)) {
    for (const item of raw.sections) {
      if (!item || typeof item.id !== 'string' || seenIds.has(item.id)) continue;

      if (BUILTIN_SECTION_IDS.has(item.id as BuiltinHomeSectionId)) {
        const def = DEFAULT_HOME_SECTIONS.find((d) => d.id === item.id)!;
        seenIds.add(item.id);
        normalizedSections.push({
          id: item.id,
          label: typeof item.label === 'string' && item.label.trim() ? item.label.trim() : def.label,
          description:
            typeof item.description === 'string' && item.description.trim()
              ? item.description.trim()
              : def.description,
          visible: typeof item.visible === 'boolean' ? item.visible : def.visible,
          widthMode: normalizeWidthMode(item.widthMode, def.widthMode ?? 'container'),
          sizeScale: normalizeSizeScale(item.sizeScale, def.sizeScale ?? 'md'),
        });
      } else if (item.id.startsWith('custom-') && item.customBlock) {
        seenIds.add(item.id);
        const normalizedBlock = normalizeCustomBlock(item.customBlock);
        const meta = CUSTOM_BLOCK_TEMPLATES.find((t) => t.blockType === normalizedBlock.blockType);
        normalizedSections.push({
          id: item.id,
          label:
            typeof item.label === 'string' && item.label.trim()
              ? item.label.trim()
              : normalizedBlock.title,
          description:
            typeof item.description === 'string' && item.description.trim()
              ? item.description.trim()
              : meta?.shortDesc ?? 'کادر سفارشی صفحه‌ساز',
          visible: typeof item.visible === 'boolean' ? item.visible : true,
          widthMode: normalizeWidthMode(item.widthMode, meta?.defaultWidth ?? 'container'),
          sizeScale: normalizeSizeScale(item.sizeScale, meta?.defaultSize ?? 'md'),
          customBlock: normalizedBlock,
        });
      }
    }
  }
  for (const def of DEFAULT_HOME_SECTIONS) {
    if (!seenIds.has(def.id)) {
      normalizedSections.push({ ...def });
    }
  }

  const rawColors = raw.colors ?? ({} as Partial<ThemeColorsConfig>);
  const rawLayout = raw.layout ?? ({} as Partial<AppearanceConfig['layout']>);
  const rawAmazing = raw.amazingDealsShelf ?? ({} as Partial<AppearanceConfig['amazingDealsShelf']>);
  const rawSecondary = raw.secondaryShelf ?? ({} as Partial<AppearanceConfig['secondaryShelf']>);
  const rawCardDisplay = raw.cardDisplay ?? ({} as Partial<AppearanceConfig['cardDisplay']>);
  const rawEffects = raw.effects ?? ({} as Partial<AppearanceConfig['effects']>);
  const rawHeaderExtras = raw.headerExtras ?? ({} as Partial<AppearanceConfig['headerExtras']>);
  const rawTypography = raw.typography ?? ({} as Partial<TypographyConfig>);

  const heroSlides =
    Array.isArray(raw.heroSlides) && raw.heroSlides.length > 0
      ? raw.heroSlides
          .filter((s) => s && typeof s.imageUrl === 'string' && s.imageUrl.trim().length > 0)
          .map((s, idx) => ({
            id: typeof s.id === 'string' && s.id.trim() ? s.id : `slide-${idx + 1}`,
            productId: typeof s.productId === 'string' ? s.productId : 'prod-speaker-boombox4',
            imageUrl: s.imageUrl.trim(),
            title: typeof s.title === 'string' ? s.title : 'بنر ویژه فروشگاه',
            tag: typeof s.tag === 'string' ? s.tag : '',
            active: s.active !== false,
          }))
      : structuredClone(DEFAULT_APPEARANCE.heroSlides);

  const promoBanners = Array.isArray(raw.promoBanners)
    ? raw.promoBanners
        .filter((b) => b && typeof b.imageUrl === 'string' && b.imageUrl.trim().length > 0)
        .map((b, idx) => ({
          id: typeof b.id === 'string' && b.id.trim() ? b.id : `promo-${idx + 1}`,
          title: typeof b.title === 'string' ? b.title : 'بنر تبلیغاتی',
          imageUrl: b.imageUrl.trim(),
          linkType: (b.linkType === 'product' ? 'product' : 'category') as 'category' | 'product',
          targetCategory: b.targetCategory ?? 'all',
          targetProductId: b.targetProductId,
          active: b.active !== false,
        }))
    : structuredClone(DEFAULT_APPEARANCE.promoBanners);

  const allowedDesktopCols = [3, 4, 5] as const;
  const desktopGridCols = allowedDesktopCols.includes(rawLayout.desktopGridCols as 3 | 4 | 5)
    ? (rawLayout.desktopGridCols as 3 | 4 | 5)
    : DEFAULT_APPEARANCE.layout.desktopGridCols;

  const mobileGridCols: 1 | 2 = rawLayout.mobileGridCols === 1 ? 1 : 2;

  return {
    sections: normalizedSections,
    heroSlides,
    promoBanners,
    colors: {
      presetId: typeof rawColors.presetId === 'string' ? rawColors.presetId : DEFAULT_APPEARANCE.colors.presetId,
      primaryColor: sanitizeHexColor(rawColors.primaryColor, DEFAULT_APPEARANCE.colors.primaryColor),
      accentColor: sanitizeHexColor(rawColors.accentColor, DEFAULT_APPEARANCE.colors.accentColor),
      secondaryColor: sanitizeHexColor(rawColors.secondaryColor, DEFAULT_APPEARANCE.colors.secondaryColor),
      canvasBg: sanitizeHexColor(rawColors.canvasBg, DEFAULT_APPEARANCE.colors.canvasBg),
      headerNavBg: sanitizeHexColor(rawColors.headerNavBg, DEFAULT_APPEARANCE.colors.headerNavBg),
      discountBadgeColor: sanitizeHexColor(
        rawColors.discountBadgeColor,
        DEFAULT_APPEARANCE.colors.discountBadgeColor
      ),
    },
    layout: {
      heroWidthMode: rawLayout.heroWidthMode === 'boxed' ? 'boxed' : 'full',
      heroHeightMode:
        rawLayout.heroHeightMode === 'compact' || rawLayout.heroHeightMode === 'tall'
          ? rawLayout.heroHeightMode
          : 'standard',
      heroAutoPlay: rawLayout.heroAutoPlay !== false,
      heroAutoPlaySeconds: clampNumber(rawLayout.heroAutoPlaySeconds, 2, 15, 6),
      heroShowDots: Boolean(rawLayout.heroShowDots),
      heroShowCaption: Boolean(rawLayout.heroShowCaption),
      promoBannerLayout: rawLayout.promoBannerLayout === 'grid-2' ? 'grid-2' : 'stacked',
      promoBannerAspect:
        rawLayout.promoBannerAspect === 'slim' || rawLayout.promoBannerAspect === 'tall'
          ? rawLayout.promoBannerAspect
          : 'balanced',
      desktopGridCols,
      mobileGridCols,
      sectionSpacing:
        rawLayout.sectionSpacing === 'compact' || rawLayout.sectionSpacing === 'relaxed'
          ? rawLayout.sectionSpacing
          : 'normal',
      cardStyle:
        rawLayout.cardStyle === 'minimal' || rawLayout.cardStyle === 'elevated'
          ? rawLayout.cardStyle
          : 'glass',
      borderRadius:
        rawLayout.borderRadius === 'sharp' || rawLayout.borderRadius === 'pill'
          ? rawLayout.borderRadius
          : 'balanced',
    },
    amazingDealsShelf: {
      title:
        typeof rawAmazing.title === 'string' && rawAmazing.title.trim()
          ? rawAmazing.title.trim()
          : DEFAULT_APPEARANCE.amazingDealsShelf.title,
      subtitle:
        typeof rawAmazing.subtitle === 'string'
          ? rawAmazing.subtitle.trim()
          : DEFAULT_APPEARANCE.amazingDealsShelf.subtitle,
      gradientStart: sanitizeHexColor(
        rawAmazing.gradientStart,
        DEFAULT_APPEARANCE.amazingDealsShelf.gradientStart
      ),
      gradientEnd: sanitizeHexColor(
        rawAmazing.gradientEnd,
        DEFAULT_APPEARANCE.amazingDealsShelf.gradientEnd
      ),
      itemLimit: clampNumber(rawAmazing.itemLimit, 3, 12, 8),
      showCountdown: rawAmazing.showCountdown !== false,
    },
    secondaryShelf: {
      title:
        typeof rawSecondary.title === 'string' && rawSecondary.title.trim()
          ? rawSecondary.title.trim()
          : DEFAULT_APPEARANCE.secondaryShelf.title,
      subtitle:
        typeof rawSecondary.subtitle === 'string'
          ? rawSecondary.subtitle.trim()
          : DEFAULT_APPEARANCE.secondaryShelf.subtitle,
      gradientStart: sanitizeHexColor(
        rawSecondary.gradientStart,
        DEFAULT_APPEARANCE.secondaryShelf.gradientStart
      ),
      gradientEnd: sanitizeHexColor(
        rawSecondary.gradientEnd,
        DEFAULT_APPEARANCE.secondaryShelf.gradientEnd
      ),
      itemLimit: clampNumber(rawSecondary.itemLimit, 3, 12, 8),
      categoryFilter: rawSecondary.categoryFilter ?? 'audio',
    },
    cardDisplay: {
      showFastDelivery: rawCardDisplay.showFastDelivery !== false,
      showColorSwatches: rawCardDisplay.showColorSwatches !== false,
      showOldPrice: rawCardDisplay.showOldPrice !== false,
      showDiscountBadge: rawCardDisplay.showDiscountBadge !== false,
      showBrandName: rawCardDisplay.showBrandName !== false,
    },
    effects: {
      glassBlur:
        rawEffects.glassBlur === 'low' || rawEffects.glassBlur === 'high'
          ? rawEffects.glassBlur
          : 'medium',
      showAmbientOrbs: rawEffects.showAmbientOrbs !== false,
      animationMode:
        rawEffects.animationMode === 'subtle' || rawEffects.animationMode === 'none'
          ? rawEffects.animationMode
          : 'smooth',
    },
    headerExtras: {
      showConsultButton: rawHeaderExtras.showConsultButton !== false,
      showCategoryBar: rawHeaderExtras.showCategoryBar !== false,
      announcementBg: sanitizeHexColor(
        rawHeaderExtras.announcementBg,
        DEFAULT_APPEARANCE.headerExtras.announcementBg
      ),
    },
    typography: {
      fontFamily:
        rawTypography.fontFamily === 'yekanbakh' || rawTypography.fontFamily === 'vazirmatn'
          ? rawTypography.fontFamily
          : 'iransansx',
      readabilityScale:
        rawTypography.readabilityScale === 'compact' ||
        rawTypography.readabilityScale === 'comfortable'
          ? (rawTypography.readabilityScale as FontReadabilityScale)
          : 'balanced',
      persianNumerals: rawTypography.persianNumerals !== false,
    },
  };
}

export function reorderArrayItem<T>(items: T[], index: number, direction: 'up' | 'down'): T[] {
  const targetIndex = direction === 'up' ? index - 1 : index + 1;
  if (index < 0 || index >= items.length || targetIndex < 0 || targetIndex >= items.length) {
    return items;
  }
  const copy = [...items];
  const [moved] = copy.splice(index, 1);
  copy.splice(targetIndex, 0, moved);
  return copy;
}

export function reorderHomeSections(
  sections: HomeSectionConfig[],
  id: HomeSectionId,
  direction: 'up' | 'down'
): HomeSectionConfig[] {
  const idx = sections.findIndex((s) => s.id === id);
  if (idx === -1) return sections;
  return reorderArrayItem(sections, idx, direction);
}

export function computeThemeCssVariables(appearance: AppearanceConfig): Record<string, string> {
  const blurPx =
    appearance.effects.glassBlur === 'low'
      ? '10px'
      : appearance.effects.glassBlur === 'high'
        ? '34px'
        : '24px';

  const cardRadius =
    appearance.layout.borderRadius === 'sharp'
      ? '12px'
      : appearance.layout.borderRadius === 'pill'
        ? '30px'
        : '24px';

  const shelfRadius =
    appearance.layout.borderRadius === 'sharp'
      ? '14px'
      : appearance.layout.borderRadius === 'pill'
        ? '34px'
        : '26px';

  const fontMeta = getSiteFontMeta(appearance.typography?.fontFamily);
  const scale = appearance.typography?.readabilityScale ?? 'balanced';
  const baseFontSize = scale === 'compact' ? '15px' : scale === 'comfortable' ? '16.5px' : '15.75px';
  const bodyLineHeight =
    scale === 'compact'
      ? '1.68'
      : scale === 'comfortable'
        ? '1.88'
        : fontMeta.lineHeight;
  const persianNumerals = appearance.typography?.persianNumerals !== false;
  const fontFeatures = persianNumerals
    ? '"kern" on, "liga" on, "calt" on, "ss02" on'
    : '"kern" on, "liga" on, "calt" on';
  const tabularFeatures = persianNumerals
    ? '"kern" on, "liga" on, "ss02" on, "ss03" on, "tnum" on'
    : '"kern" on, "liga" on, "ss03" on, "tnum" on';

  return {
    '--font-persian': fontMeta.cssFamilyStack,
    '--font-base-size': baseFontSize,
    '--font-body-line-height': bodyLineHeight,
    '--font-heading-line-height': fontMeta.headingLineHeight,
    '--font-feature-settings': fontFeatures,
    '--font-tabular-features': tabularFeatures,
    '--surface-canvas': appearance.colors.canvasBg,
    '--theme-primary': appearance.colors.primaryColor,
    '--theme-accent': appearance.colors.accentColor,
    '--theme-secondary': appearance.colors.secondaryColor,
    '--theme-nav-bg': appearance.colors.headerNavBg,
    '--theme-discount-badge': appearance.colors.discountBadgeColor,
    '--theme-glass-blur': blurPx,
    '--theme-card-radius': cardRadius,
    '--theme-shelf-radius': shelfRadius,
  };
}

export function applyThemeCssVariablesToDocument(appearance: AppearanceConfig): void {
  if (typeof document === 'undefined') return;
  const vars = computeThemeCssVariables(appearance);
  const root = document.documentElement;
  for (const [key, val] of Object.entries(vars)) {
    root.style.setProperty(key, val);
  }
  root.dataset.font = appearance.typography?.fontFamily ?? 'iransansx';
  root.dataset.readability = appearance.typography?.readabilityScale ?? 'balanced';
}

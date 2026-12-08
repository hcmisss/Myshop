import { startTransition, useMemo, useState, type ChangeEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Columns2,
  Copy,
  Eye,
  EyeOff,
  ExternalLink,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  Monitor,
  Palette,
  Plus,
  RotateCcw,
  Save,
  Sliders,
  Smartphone,
  Sparkles,
  Trash2,
  Type,
  Upload,
} from 'lucide-react';
import type {
  AppearanceConfig,
  CategoryItem,
  CustomBlockType,
  HeroSlideItem,
  HomeSectionId,
  Product,
  ProductCategory,
  PromoBannerItem,
  SectionSizeScale,
  SectionWidthMode,
  SiteConfig,
} from '../types/store';
import {
  BANNER_GALLERY_PRESETS,
  CUSTOM_BLOCK_TEMPLATES,
  DEFAULT_APPEARANCE,
  THEME_PRESETS,
  UPLOADED_BANNER_ASSETS,
  createCustomBlockSection,
  duplicateCustomBlockSection,
  normalizeAppearance,
  removeCustomBlockSection,
  reorderArrayItem,
  reorderHomeSections,
  type ThemePresetItem,
} from '../utils/appearance';
import { DEFAULT_CATEGORIES, compressImageFileToDataUrl } from '../utils/adminHelpers';
import { toPersianDigits } from '../utils/pricing';
import { CustomBlockEditor } from './CustomBlockEditor';
import { FontSelectorSection } from './FontSelectorSection';

export type StudioTab =
  | 'layout'
  | 'hero'
  | 'banners'
  | 'colors'
  | 'shelves'
  | 'headerFooter';

export interface AppearanceStudioProps {
  siteConfig: SiteConfig;
  products: Product[];
  categories?: CategoryItem[];
  onLiveChange: (nextConfig: SiteConfig) => void;
  onSave: (nextConfig: SiteConfig) => Promise<void>;
  onReset: () => Promise<void>;
  onPreviewHome?: () => void;
}

const STUDIO_TABS: { id: StudioTab; label: string; shortDesc: string; icon: typeof Layers }[] = [
  {
    id: 'layout',
    label: 'چیدمان و جایگاه بخش‌ها',
    shortDesc: 'ترتیب، نمایش و ساختار صفحه اصلی',
    icon: Layers,
  },
  {
    id: 'hero',
    label: 'بنر اسلایدشو اصلی',
    shortDesc: 'عکس‌ها، لینک محصول و زمان‌بندی',
    icon: ImageIcon,
  },
  {
    id: 'banners',
    label: 'بنرهای میانی و تبلیغاتی',
    shortDesc: 'بنر پاوربانک، گلس و بنرهای دلخواه',
    icon: Columns2,
  },
  {
    id: 'colors',
    label: 'رنگ‌بندی، تم و فونت',
    shortDesc: 'فونت سایت، پالت‌های رنگ و افکت‌ها',
    icon: Palette,
  },
  {
    id: 'shelves',
    label: 'قفسه‌ها و کارت محصول',
    shortDesc: 'شگفت‌انگیز، صدا و ظاهر کارت‌ها',
    icon: LayoutGrid,
  },
  {
    id: 'headerFooter',
    label: 'هدر، فوتر و برندینگ',
    shortDesc: 'نام برند، نوار اعلان و متن‌ها',
    icon: Type,
  },
];

function ToggleSwitch({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="w-full flex items-center justify-between gap-3 rounded-2xl bg-white/80 hover:bg-white border border-indigo-100/90 px-4 py-3 text-right transition-colors"
    >
      <div className="min-w-0">
        <div className="text-xs sm:text-sm font-bold text-slate-900">{label}</div>
        {description && <div className="text-[11px] text-slate-500 mt-0.5 leading-5">{description}</div>}
      </div>
      <span
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 ${
          checked ? 'bg-indigo-600' : 'bg-slate-300'
        }`}
      >
        <span
          className={`inline-block h-4.5 w-4.5 rounded-full bg-white shadow-sm transition-transform duration-200 ${
            checked ? '-translate-x-5.5' : '-translate-x-1'
          }`}
        />
      </span>
    </button>
  );
}

function ColorPickerField({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (hex: string) => void;
}) {
  return (
    <div className="rounded-2xl bg-white/85 border border-indigo-100/90 p-3 flex items-center justify-between gap-3">
      <div className="min-w-0">
        <div className="text-xs font-extrabold text-slate-900">{label}</div>
        {hint && <div className="text-[10px] text-slate-500 mt-0.5">{hint}</div>}
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <code className="text-[11px] font-mono text-slate-600 bg-slate-100 px-2 py-1 rounded-lg uppercase" dir="ltr">
          {value}
        </code>
        <label className="relative h-9 w-9 rounded-xl border-2 border-white shadow-sm cursor-pointer overflow-hidden shrink-0 ring-1 ring-slate-200">
          <span className="sr-only">{label}</span>
          <input
            type="color"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="absolute inset-0 h-full w-full opacity-0 cursor-pointer"
          />
          <span className="block h-full w-full" style={{ backgroundColor: value }} />
        </label>
      </div>
    </div>
  );
}

export function AppearanceStudio({
  siteConfig,
  products,
  categories,
  onLiveChange,
  onSave,
  onReset,
  onPreviewHome,
}: AppearanceStudioProps) {
  const [activeTab, setActiveTab] = useState<StudioTab>('layout');
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [dirty, setDirty] = useState(false);
  const [openGalleryForId, setOpenGalleryForId] = useState<string | null>(null);
  const [showBlockPicker, setShowBlockPicker] = useState(false);
  const [editingCustomSectionId, setEditingCustomSectionId] = useState<HomeSectionId | null>(null);

  const resolvedCategories = useMemo(
    () => (categories && categories.length > 0 ? categories : DEFAULT_CATEGORIES),
    [categories]
  );

  const categoryOptions = useMemo<{ id: 'all' | ProductCategory; label: string }[]>(
    () => [
      { id: 'all', label: 'همه کالاها' },
      ...resolvedCategories.map((c) => ({ id: c.id, label: c.name })),
    ],
    [resolvedCategories]
  );

  const appearance = useMemo(
    () => normalizeAppearance(siteConfig.appearance),
    [siteConfig.appearance]
  );

  const flashStatus = (msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => setStatusMsg(''), 3500);
  };

  const updateAppearance = (updater: (prev: AppearanceConfig) => AppearanceConfig) => {
    const nextAppearance = normalizeAppearance(updater(appearance));
    setDirty(true);
    startTransition(() => {
      onLiveChange({
        ...siteConfig,
        appearance: nextAppearance,
      });
    });
  };

  const updateSiteRoot = (updater: (prev: SiteConfig) => SiteConfig) => {
    setDirty(true);
    const nextRoot = updater(siteConfig);
    startTransition(() => {
      onLiveChange(nextRoot);
    });
  };

  const handleApplyPreset = (preset: ThemePresetItem) => {
    updateAppearance((prev) => ({
      ...prev,
      colors: { ...preset.colors },
      amazingDealsShelf: {
        ...prev.amazingDealsShelf,
        gradientStart: preset.amazingStart,
        gradientEnd: preset.amazingEnd,
      },
      secondaryShelf: {
        ...prev.secondaryShelf,
        gradientStart: preset.secondaryStart,
        gradientEnd: preset.secondaryEnd,
      },
      headerExtras: {
        ...prev.headerExtras,
        announcementBg: preset.colors.headerNavBg,
      },
    }));
    flashStatus(`تم «${preset.name}» روی سایت اعمال شد.`);
  };

  const handleImageFileUpload = async (
    e: ChangeEvent<HTMLInputElement>,
    onUrlReady: (dataUrl: string) => void
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      flashStatus('لطفاً فقط تصویر با فرمت PNG، JPG یا WebP انتخاب کنید.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      flashStatus('حجم فایل انتخاب‌شده باید کمتر از ۸ مگابایت باشد.');
      return;
    }
    try {
      const compressedDataUrl = await compressImageFileToDataUrl(file, 1600, 0.8);
      onUrlReady(compressedDataUrl);
      flashStatus('تصویر بهینه‌سازی و با موفقیت بارگذاری شد.');
    } catch (err) {
      flashStatus(err instanceof Error ? err.message : 'خطا در بهینه‌سازی تصویر.');
    }
  };

  const handleSaveClick = async () => {
    setSaving(true);
    try {
      await onSave({
        ...siteConfig,
        appearance,
      });
      setDirty(false);
      flashStatus('تمام تنظیمات ظاهر و چیدمان با موفقیت روی سرور ذخیره و منتشر شد.');
    } catch (err) {
      flashStatus(err instanceof Error ? err.message : 'خطا در ذخیره تنظیمات.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetClick = async () => {
    setSaving(true);
    try {
      await onReset();
      setDirty(false);
      flashStatus('تمام تنظیمات ظاهری به حالت پیش‌فرض آواتک بازگشت.');
    } catch (err) {
      flashStatus(err instanceof Error ? err.message : 'خطا در بازنشانی تنظیمات.');
    } finally {
      setSaving(false);
    }
  };

  const jumpToSectionTab = (sectionId: HomeSectionId) => {
    if (String(sectionId).startsWith('custom-')) {
      setActiveTab('layout');
      setEditingCustomSectionId((prev) => (prev === sectionId ? null : sectionId));
      return;
    }
    if (sectionId === 'heroSlider') setActiveTab('hero');
    else if (sectionId === 'promoBanners') setActiveTab('banners');
    else if (sectionId === 'amazingDeals' || sectionId === 'audioShowcase') setActiveTab('shelves');
    else if (sectionId === 'bottomServicesAbout') setActiveTab('headerFooter');
    else setActiveTab('layout');
  };

  const handleAddCustomBlock = (blockType: CustomBlockType) => {
    const newSec = createCustomBlockSection(blockType);
    updateAppearance((prev) => {
      const nextSections = [...prev.sections];
      // Insert right after heroSlider if present, otherwise at end
      const heroIdx = nextSections.findIndex((s) => s.id === 'heroSlider');
      if (heroIdx !== -1) {
        nextSections.splice(heroIdx + 1, 0, newSec);
      } else {
        nextSections.push(newSec);
      }
      return { ...prev, sections: nextSections };
    });
    setEditingCustomSectionId(newSec.id);
    setShowBlockPicker(false);
    flashStatus(`کادر جدید «${newSec.label}» به صفحه اصلی اضافه شد. می‌توانید جایگاه، عرض و سایز آن را تغییر دهید.`);
  };

  const addHeroSlide = () => {
    const firstProduct = products[0];
    const nextSlide: HeroSlideItem = {
      id: `slide-${Date.now()}`,
      productId: firstProduct?.id || 'prod-speaker-boombox4',
      imageUrl: UPLOADED_BANNER_ASSETS.watchSale,
      title: firstProduct?.title || 'بنر ویژه جدید',
      tag: 'پیشنهاد ویژه',
      active: true,
    };
    updateAppearance((prev) => ({
      ...prev,
      heroSlides: [...prev.heroSlides, nextSlide],
    }));
    flashStatus('اسلاید جدید به بنر اصلی اضافه شد.');
  };

  const addPromoBanner = () => {
    const nextBanner: PromoBannerItem = {
      id: `promo-${Date.now()}`,
      title: 'بنر تبلیغاتی جدید فروشگاه',
      imageUrl: UPLOADED_BANNER_ASSETS.powerbankWide,
      linkType: 'category',
      targetCategory: 'powerbank',
      active: true,
    };
    updateAppearance((prev) => ({
      ...prev,
      promoBanners: [...prev.promoBanners, nextBanner],
    }));
    flashStatus('بنر میانی جدید اضافه شد.');
  };

  const activeHeroSlides = appearance.heroSlides.filter((s) => s.active);
  const activePromoBanners = appearance.promoBanners.filter((b) => b.active);
  const visibleSectionsCount = appearance.sections.filter((s) => s.visible).length;

  return (
    <div className="space-y-6" data-testid="appearance-studio">
      {/* Top Studio Command Bar */}
      <div className="liquid-glass-strong rounded-[26px] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5">
          <div
            className="h-12 w-12 rounded-2xl text-white flex items-center justify-center shrink-0 shadow-md"
            style={{
              background: `linear-gradient(135deg, ${appearance.colors.primaryColor}, ${appearance.colors.accentColor}, ${appearance.colors.secondaryColor})`,
            }}
          >
            <Sliders className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-950">
                استودیو مدیریت ظاهر و چیدمان سایت
              </h2>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                  dirty
                    ? 'bg-amber-100 text-amber-800 border border-amber-200'
                    : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                }`}
              >
                {dirty ? 'تغییرات آماده ذخیره' : 'همگام با سایت'}
              </span>
            </div>
            <p className="text-xs text-slate-600 leading-5">
              تمام بخش‌های فروشگاه شامل ترتیب نمایش، بنرهای اسلایدشو و میانی، پالت رنگ، ستون‌بندی، قفسه‌ها و هدر را به‌صورت زنده تغییر دهید.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleResetClick}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/90 hover:bg-rose-50 text-slate-700 hover:text-rose-700 border border-slate-200 hover:border-rose-200 text-xs font-bold transition-colors disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>بازنشانی پیش‌فرض</span>
          </button>

          {onPreviewHome && (
            <button
              type="button"
              onClick={onPreviewHome}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white hover:bg-indigo-50 text-indigo-800 border border-indigo-200 text-xs font-bold transition-colors"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              <span>مشاهده زنده در صفحه اصلی</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleSaveClick}
            disabled={saving}
            data-testid="studio-save-btn"
            className="btn-gradient-primary inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold shadow-sm disabled:opacity-50"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            <span>{saving ? 'در حال ذخیره...' : 'ذخیره و اعمال در سایت'}</span>
          </button>
        </div>
      </div>

      {/* Live Toast Notification */}
      {statusMsg && (
        <div
          role="status"
          className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 flex items-center gap-2.5 text-xs sm:text-sm font-bold text-emerald-800 shadow-2xs"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* 6 Visual Category Tabs */}
      <div
        role="tablist"
        aria-label="بخش‌های استودیو ظاهر سایت"
        className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5"
      >
        {STUDIO_TABS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              data-testid={`studio-tab-${item.id}`}
              onClick={() => setActiveTab(item.id)}
              className={`group rounded-2xl p-3 text-right transition-all border ${
                isActive
                  ? 'bg-[#0f2356] text-white border-[#0f2356] shadow-[0_14px_28px_-12px_rgba(15,35,86,0.55)]'
                  : 'liquid-glass text-slate-800 hover:border-indigo-300 hover:bg-white/90'
              }`}
              style={
                isActive
                  ? {
                      background: `linear-gradient(135deg, ${appearance.colors.primaryColor}, ${appearance.colors.accentColor})`,
                      borderColor: appearance.colors.primaryColor,
                    }
                  : undefined
              }
            >
              <div className="flex items-center gap-2">
                <span
                  className={`h-8 w-8 rounded-xl flex items-center justify-center shrink-0 ${
                    isActive ? 'bg-white/20 text-white' : 'bg-indigo-50 text-indigo-700'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="text-xs font-extrabold leading-4">{item.label}</span>
              </div>
              <p
                className={`text-[10px] mt-1.5 leading-4 line-clamp-1 ${
                  isActive ? 'text-white/80' : 'text-slate-500'
                }`}
              >
                {item.shortDesc}
              </p>
            </button>
          );
        })}
      </div>

      {/* Main Split Workspace: Controls (Right / 7 cols) + Sticky Live Preview (Left / 5 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* RIGHT COLUMN: ACTIVE CONTROLS */}
        <div className="xl:col-span-7 space-y-5">
          {/* ==============================================================
              TAB 1: SECTION ORDERING, VISIBILITY & GLOBAL LAYOUT
             ============================================================== */}
          {activeTab === 'layout' && (
            <>
              <div className="liquid-glass rounded-[26px] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-extrabold text-slate-950">
                      صفحه‌ساز کامل: ترتیب، اندازه، عرض و افزودن کادر جدید
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      هر بخش را جابه‌جا کنید، عرض و سایزش را کوچک/بزرگ کنید یا کادر جدید به هر جای سایت اضافه نمایید ({toPersianDigits(visibleSectionsCount)} بخش فعال).
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="add-custom-block-toggle"
                    onClick={() => setShowBlockPicker((v) => !v)}
                    className="btn-gradient-primary inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-extrabold shadow-xs"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>+ افزودن کادر / بخش جدید</span>
                  </button>
                </div>

                {/* Visual 6-Template Custom Block Creator */}
                {showBlockPicker && (
                  <div
                    data-testid="custom-block-picker"
                    className="rounded-2xl bg-indigo-50/80 border-2 border-dashed border-indigo-300 p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-indigo-950">
                        نوع کادر جدیدی که می‌خواهید به صفحه اصلی اضافه کنید را انتخاب نمایید:
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowBlockPicker(false)}
                        className="text-[11px] font-bold text-slate-500 hover:text-slate-800"
                      >
                        بستن
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {CUSTOM_BLOCK_TEMPLATES.map((tpl) => (
                        <button
                          key={tpl.blockType}
                          type="button"
                          data-testid={`create-block-${tpl.blockType}`}
                          onClick={() => handleAddCustomBlock(tpl.blockType)}
                          className="rounded-2xl bg-white hover:bg-indigo-600 hover:text-white border border-indigo-100 p-3 text-right transition-all group shadow-2xs"
                        >
                          <div className="text-xs font-extrabold text-slate-900 group-hover:text-white">
                            {tpl.label}
                          </div>
                          <div className="text-[10px] text-slate-500 group-hover:text-indigo-100 mt-1 leading-4">
                            {tpl.shortDesc}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-3">
                  {appearance.sections.map((section, idx) => {
                    const isCustom = Boolean(section.customBlock);
                    const isEditingThis = editingCustomSectionId === section.id;
                    const widthMode: SectionWidthMode = section.widthMode || (section.id === 'heroSlider' ? 'full' : 'container');
                    const sizeScale: SectionSizeScale = section.sizeScale || 'md';

                    return (
                      <div key={section.id} className="space-y-2.5">
                        <div
                          data-testid={`section-row-${section.id}`}
                          className={`rounded-2xl border px-3.5 py-3 space-y-2.5 transition-all ${
                            section.visible
                              ? isCustom
                                ? 'bg-indigo-50/45 border-indigo-200 shadow-2xs'
                                : 'bg-white/90 border-indigo-100 shadow-2xs'
                              : 'bg-slate-100/75 border-slate-200 opacity-70'
                          }`}
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                            <div className="flex items-center gap-3 min-w-0">
                              <span
                                className="h-7 w-7 rounded-xl text-xs font-black flex items-center justify-center shrink-0 tabular-nums text-white"
                                style={{
                                  backgroundColor: section.visible
                                    ? isCustom
                                      ? appearance.colors.accentColor
                                      : appearance.colors.primaryColor
                                    : '#94a3b8',
                                }}
                              >
                                {toPersianDigits(idx + 1)}
                              </span>
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-xs sm:text-sm font-extrabold text-slate-900">
                                    {section.customBlock?.title || section.label}
                                  </span>
                                  {isCustom && (
                                    <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[10px] font-extrabold">
                                      کادر سفارشی
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-500 truncate">
                                  {section.description}
                                </div>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 shrink-0 self-end sm:self-center">
                              <button
                                type="button"
                                onClick={() => jumpToSectionTab(section.id)}
                                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition-colors ${
                                  isEditingThis
                                    ? 'bg-indigo-700 text-white'
                                    : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700'
                                }`}
                              >
                                {isCustom ? (isEditingThis ? 'بستن ویرایش' : 'ویرایش کادر') : 'تنظیمات'}
                              </button>

                              <button
                                type="button"
                                aria-label={`انتقال ${section.label} به بالا`}
                                disabled={idx === 0}
                                onClick={() =>
                                  updateAppearance((prev) => ({
                                    ...prev,
                                    sections: reorderHomeSections(prev.sections, section.id, 'up'),
                                  }))
                                }
                                className="h-8 w-8 rounded-xl bg-white border border-slate-200 hover:border-indigo-400 text-slate-700 flex items-center justify-center disabled:opacity-35"
                              >
                                <ArrowUp className="h-4 w-4" aria-hidden="true" />
                              </button>

                              <button
                                type="button"
                                aria-label={`انتقال ${section.label} به پایین`}
                                disabled={idx === appearance.sections.length - 1}
                                onClick={() =>
                                  updateAppearance((prev) => ({
                                    ...prev,
                                    sections: reorderHomeSections(prev.sections, section.id, 'down'),
                                  }))
                                }
                                className="h-8 w-8 rounded-xl bg-white border border-slate-200 hover:border-indigo-400 text-slate-700 flex items-center justify-center disabled:opacity-35"
                              >
                                <ArrowDown className="h-4 w-4" aria-hidden="true" />
                              </button>

                              {isCustom && (
                                <>
                                  <button
                                    type="button"
                                    aria-label="کپی کردن این کادر"
                                    onClick={() => {
                                      updateAppearance((prev) => ({
                                        ...prev,
                                        sections: duplicateCustomBlockSection(prev.sections, section.id),
                                      }));
                                      flashStatus('کپی کادر سفارشی ایجاد شد.');
                                    }}
                                    className="h-8 w-8 rounded-xl bg-white border border-slate-200 hover:border-indigo-400 text-slate-600 flex items-center justify-center"
                                  >
                                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    aria-label="حذف این کادر"
                                    onClick={() => {
                                      if (editingCustomSectionId === section.id) {
                                        setEditingCustomSectionId(null);
                                      }
                                      updateAppearance((prev) => ({
                                        ...prev,
                                        sections: removeCustomBlockSection(prev.sections, section.id),
                                      }));
                                      flashStatus('کادر سفارشی حذف شد.');
                                    }}
                                    className="h-8 w-8 rounded-xl bg-white border border-rose-200 text-rose-600 hover:bg-rose-50 flex items-center justify-center"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                </>
                              )}

                              <button
                                type="button"
                                aria-label={section.visible ? `مخفی کردن ${section.label}` : `نمایش ${section.label}`}
                                onClick={() =>
                                  updateAppearance((prev) => ({
                                    ...prev,
                                    sections: prev.sections.map((s) =>
                                      s.id === section.id ? { ...s, visible: !s.visible } : s
                                    ),
                                  }))
                                }
                                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-colors ${
                                  section.visible
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                    : 'bg-white text-slate-500 border-slate-200 hover:text-slate-800'
                                }`}
                              >
                                {section.visible ? (
                                  <>
                                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>نمایش</span>
                                  </>
                                ) : (
                                  <>
                                    <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>مخفی</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>

                          {/* Per-section Individual Width & Size/Height Scale Controls */}
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[10px]">
                            <div className="flex items-center gap-1 flex-wrap">
                              <span className="font-bold text-slate-500 ml-1">عرض کادر:</span>
                              {(
                                [
                                  { id: 'container', label: 'معمولی' },
                                  { id: 'wide', label: 'عریض' },
                                  { id: 'full', label: 'تمام‌عرض' },
                                ] as const
                              ).map((w) => (
                                <button
                                  key={w.id}
                                  type="button"
                                  onClick={() =>
                                    updateAppearance((prev) => ({
                                      ...prev,
                                      sections: prev.sections.map((s) =>
                                        s.id === section.id ? { ...s, widthMode: w.id } : s
                                      ),
                                    }))
                                  }
                                  className={`px-2 py-0.5 rounded-lg font-bold border transition-colors ${
                                    widthMode === w.id
                                      ? 'bg-[#0f2356] text-white border-[#0f2356]'
                                      : 'bg-white text-slate-600 border-slate-200 hover:border-indigo-300'
                                  }`}
                                >
                                  {w.label}
                                </button>
                              ))}
                            </div>

                            <div className="flex items-center gap-1 flex-wrap">
                              <span className="font-bold text-slate-500 ml-1">سایز و ارتفاع:</span>
                              {(
                                [
                                  { id: 'sm', label: 'کوچک' },
                                  { id: 'md', label: 'متوسط' },
                                  { id: 'lg', label: 'بزرگ' },
                                  { id: 'xl', label: 'خیلی بزرگ' },
                                ] as const
                              ).map((sz) => (
                                <button
                                  key={sz.id}
                                  type="button"
                                  onClick={() =>
                                    updateAppearance((prev) => ({
                                      ...prev,
                                      sections: prev.sections.map((s) =>
                                        s.id === section.id ? { ...s, sizeScale: sz.id } : s
                                      ),
                                    }))
                                  }
                                  className={`px-2 py-0.5 rounded-lg font-bold border transition-colors ${
                                    sizeScale === sz.id
                                      ? 'bg-indigo-600 text-white border-indigo-600'
                                      : 'bg-white text-slate-600 border-slate-200 hover:border-indigo-300'
                                  }`}
                                >
                                  {sz.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>

                        {/* Inline Custom Block Editor */}
                        {isCustom && isEditingThis && (
                          <CustomBlockEditor
                            section={section}
                            products={products}
                            categories={resolvedCategories}
                            onImageFileUpload={handleImageFileUpload}
                            onClose={() => setEditingCustomSectionId(null)}
                            onUpdate={(updater) =>
                              updateAppearance((prev) => ({
                                ...prev,
                                sections: prev.sections.map((s) => {
                                  if (s.id !== section.id || !s.customBlock) return s;
                                  const nextBlock = updater(s.customBlock);
                                  return {
                                    ...s,
                                    label: nextBlock.title || s.label,
                                    customBlock: nextBlock,
                                  };
                                }),
                              }))
                            }
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Global Structure & Grid Controls */}
              <div className="liquid-glass rounded-[26px] p-5 space-y-5">
                <h3 className="text-base font-extrabold text-slate-950">
                  ساختار کلی چیدمان، ستون‌بندی و سبک کارت‌ها
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Desktop Grid Columns */}
                  <div className="rounded-2xl bg-white/80 border border-indigo-100 p-3.5 space-y-2.5">
                    <div className="text-xs font-extrabold text-slate-900">
                      تعداد ستون محصولات در دسکتاپ
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {([3, 4, 5] as const).map((cols) => (
                        <button
                          key={cols}
                          type="button"
                          onClick={() =>
                            updateAppearance((prev) => ({
                              ...prev,
                              layout: { ...prev.layout, desktopGridCols: cols },
                            }))
                          }
                          className={`py-2 rounded-xl text-xs font-extrabold border transition-all ${
                            appearance.layout.desktopGridCols === cols
                              ? 'bg-[#0f2356] text-white border-[#0f2356] shadow-xs'
                              : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300'
                          }`}
                        >
                          {toPersianDigits(cols)} ستونه
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Mobile Grid Columns */}
                  <div className="rounded-2xl bg-white/80 border border-indigo-100 p-3.5 space-y-2.5">
                    <div className="text-xs font-extrabold text-slate-900">
                      تعداد ستون محصولات در موبایل
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {([
                        { val: 1 as const, label: '۱ ستونه (بزرگ)' },
                        { val: 2 as const, label: '۲ ستونه (استاندارد)' },
                      ]).map((opt) => (
                        <button
                          key={opt.val}
                          type="button"
                          onClick={() =>
                            updateAppearance((prev) => ({
                              ...prev,
                              layout: { ...prev.layout, mobileGridCols: opt.val },
                            }))
                          }
                          className={`py-2 rounded-xl text-xs font-extrabold border transition-all ${
                            appearance.layout.mobileGridCols === opt.val
                              ? 'bg-[#0f2356] text-white border-[#0f2356] shadow-xs'
                              : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Card Visual Style */}
                  <div className="rounded-2xl bg-white/80 border border-indigo-100 p-3.5 space-y-2.5">
                    <div className="text-xs font-extrabold text-slate-900">سبک ظاهری کارت‌های محصول</div>
                    <div className="grid grid-cols-3 gap-2">
                      {([
                        { id: 'glass', label: 'شیشه‌ای مات' },
                        { id: 'minimal', label: 'سفید مینیمال' },
                        { id: 'elevated', label: 'برجسته سایه‌دار' },
                      ] as const).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            updateAppearance((prev) => ({
                              ...prev,
                              layout: { ...prev.layout, cardStyle: opt.id },
                            }))
                          }
                          className={`py-2 px-1.5 rounded-xl text-[11px] font-extrabold border transition-all ${
                            appearance.layout.cardStyle === opt.id
                              ? 'bg-[#0f2356] text-white border-[#0f2356]'
                              : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Border Radius */}
                  <div className="rounded-2xl bg-white/80 border border-indigo-100 p-3.5 space-y-2.5">
                    <div className="text-xs font-extrabold text-slate-900">میزان گردی گوشه کادرها</div>
                    <div className="grid grid-cols-3 gap-2">
                      {([
                        { id: 'sharp', label: 'کلاسیک تیز' },
                        { id: 'balanced', label: 'متعادل' },
                        { id: 'pill', label: 'خیلی گرد' },
                      ] as const).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            updateAppearance((prev) => ({
                              ...prev,
                              layout: { ...prev.layout, borderRadius: opt.id },
                            }))
                          }
                          className={`py-2 px-1.5 rounded-xl text-[11px] font-extrabold border transition-all ${
                            appearance.layout.borderRadius === opt.id
                              ? 'bg-[#0f2356] text-white border-[#0f2356]'
                              : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Section Spacing */}
                <div className="rounded-2xl bg-white/80 border border-indigo-100 p-3.5 space-y-2.5">
                  <div className="text-xs font-extrabold text-slate-900">فاصله عمودی بین بخش‌های صفحه</div>
                  <div className="grid grid-cols-3 gap-2">
                    {([
                      { id: 'compact', label: 'فشرده و نزدیک' },
                      { id: 'normal', label: 'متعادل (پیش‌فرض)' },
                      { id: 'relaxed', label: 'باز و مدرن' },
                    ] as const).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          updateAppearance((prev) => ({
                            ...prev,
                            layout: { ...prev.layout, sectionSpacing: opt.id },
                          }))
                        }
                        className={`py-2 rounded-xl text-xs font-extrabold border transition-all ${
                          appearance.layout.sectionSpacing === opt.id
                            ? 'bg-[#0f2356] text-white border-[#0f2356]'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}

          {/* ==============================================================
              TAB 2: HERO SLIDESHOW BANNER MANAGER
             ============================================================== */}
          {activeTab === 'hero' && (
            <>
              <div className="liquid-glass rounded-[26px] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-extrabold text-slate-950">
                      اسلایدهای بنر اصلی ({toPersianDigits(appearance.heroSlides.length)} اسلاید)
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      تصویر هر اسلاید، محصول متصل به آن، ترتیب نمایش و فعال/غیرفعال بودن را کنترل کنید.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addHeroSlide}
                    className="btn-gradient-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>افزودن اسلاید جدید</span>
                  </button>
                </div>

                {/* Display Mode & Timing Controls */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="rounded-2xl bg-white/80 border border-indigo-100 p-3.5 space-y-2">
                    <div className="text-xs font-extrabold text-slate-900">عرض بنر اسلایدشو</div>
                    <div className="grid grid-cols-2 gap-2">
                      {([
                        { id: 'full', label: 'تمام‌صفحه (لبه‌به‌لبه)' },
                        { id: 'boxed', label: 'کادردار گوشه‌گرد' },
                      ] as const).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            updateAppearance((prev) => ({
                              ...prev,
                              layout: { ...prev.layout, heroWidthMode: opt.id },
                            }))
                          }
                          className={`py-2 px-2 rounded-xl text-[11px] font-extrabold border ${
                            appearance.layout.heroWidthMode === opt.id
                              ? 'bg-[#0f2356] text-white border-[#0f2356]'
                              : 'bg-white text-slate-700 border-slate-200'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-2xl bg-white/80 border border-indigo-100 p-3.5 space-y-2">
                    <div className="text-xs font-extrabold text-slate-900">ارتفاع بنر اسلایدشو</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {([
                        { id: 'compact', label: 'کم‌ارتفاع' },
                        { id: 'standard', label: 'استاندارد' },
                        { id: 'tall', label: 'بلند' },
                      ] as const).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            updateAppearance((prev) => ({
                              ...prev,
                              layout: { ...prev.layout, heroHeightMode: opt.id },
                            }))
                          }
                          className={`py-2 rounded-xl text-[11px] font-extrabold border ${
                            appearance.layout.heroHeightMode === opt.id
                              ? 'bg-[#0f2356] text-white border-[#0f2356]'
                              : 'bg-white text-slate-700 border-slate-200'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <ToggleSwitch
                    checked={appearance.layout.heroAutoPlay}
                    onChange={(v) =>
                      updateAppearance((prev) => ({
                        ...prev,
                        layout: { ...prev.layout, heroAutoPlay: v },
                      }))
                    }
                    label="تعویض خودکار اسلایدها"
                    description="جابه‌جایی خودکار و روان بین بنرها"
                  />
                  <div className="rounded-2xl bg-white/80 border border-indigo-100 px-4 py-3 flex flex-col justify-center gap-1.5">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-900">
                      <span>مدت نمایش هر اسلاید</span>
                      <span className="text-indigo-700 tabular-nums">
                        {toPersianDigits(appearance.layout.heroAutoPlaySeconds)} ثانیه
                      </span>
                    </div>
                    <input
                      type="range"
                      min={3}
                      max={12}
                      step={1}
                      value={appearance.layout.heroAutoPlaySeconds}
                      onChange={(e) =>
                        updateAppearance((prev) => ({
                          ...prev,
                          layout: { ...prev.layout, heroAutoPlaySeconds: Number(e.target.value) },
                        }))
                      }
                      className="w-full accent-indigo-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <ToggleSwitch
                    checked={appearance.layout.heroShowDots}
                    onChange={(v) =>
                      updateAppearance((prev) => ({
                        ...prev,
                        layout: { ...prev.layout, heroShowDots: v },
                      }))
                    }
                    label="نمایش نقطه‌های نشانگر پایین بنر"
                    description="نمایش نقاط کوچک برای تشخیص شماره اسلاید"
                  />
                  <ToggleSwitch
                    checked={appearance.layout.heroShowCaption}
                    onChange={(v) =>
                      updateAppearance((prev) => ({
                        ...prev,
                        layout: { ...prev.layout, heroShowCaption: v },
                      }))
                    }
                    label="نمایش برچسب عنوان روی بنر"
                    description="نمایش نوار شیشه‌ای عنوان محصول روی تصویر"
                  />
                </div>
              </div>

              {/* Individual Hero Slides List */}
              <div className="space-y-3.5">
                {appearance.heroSlides.map((slide, idx) => {
                  const galleryKey = `hero-${slide.id}`;
                  return (
                    <div
                      key={slide.id}
                      className={`liquid-glass rounded-[24px] p-4 space-y-3.5 ${
                        slide.active ? '' : 'opacity-65'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row gap-4">
                        {/* Thumbnail Preview */}
                        <div className="sm:w-48 aspect-[16/10] rounded-2xl overflow-hidden bg-slate-900 border border-white shadow-xs shrink-0 relative">
                          <img
                            src={slide.imageUrl}
                            alt={slide.title}
                            className="h-full w-full object-cover"
                          />
                          <span className="absolute top-2 right-2 px-2 py-0.5 rounded-lg bg-slate-950/75 text-white text-[10px] font-extrabold tabular-nums">
                            اسلاید {toPersianDigits(idx + 1)}
                          </span>
                        </div>

                        {/* Slide Fields */}
                        <div className="flex-1 min-w-0 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-extrabold text-indigo-800">
                              تنظیمات اسلاید شماره {toPersianDigits(idx + 1)}
                            </span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={idx === 0}
                                aria-label="انتقال اسلاید به بالا"
                                onClick={() =>
                                  updateAppearance((prev) => ({
                                    ...prev,
                                    heroSlides: reorderArrayItem(prev.heroSlides, idx, 'up'),
                                  }))
                                }
                                className="h-7 w-7 rounded-lg bg-white border border-slate-200 flex items-center justify-center disabled:opacity-35"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === appearance.heroSlides.length - 1}
                                aria-label="انتقال اسلاید به پایین"
                                onClick={() =>
                                  updateAppearance((prev) => ({
                                    ...prev,
                                    heroSlides: reorderArrayItem(prev.heroSlides, idx, 'down'),
                                  }))
                                }
                                className="h-7 w-7 rounded-lg bg-white border border-slate-200 flex items-center justify-center disabled:opacity-35"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                aria-label="تکثیر اسلاید"
                                onClick={() =>
                                  updateAppearance((prev) => ({
                                    ...prev,
                                    heroSlides: [
                                      ...prev.heroSlides,
                                      { ...slide, id: `slide-${Date.now()}` },
                                    ],
                                  }))
                                }
                                className="h-7 w-7 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-indigo-700 flex items-center justify-center"
                              >
                                <Copy className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  updateAppearance((prev) => ({
                                    ...prev,
                                    heroSlides: prev.heroSlides.map((s) =>
                                      s.id === slide.id ? { ...s, active: !s.active } : s
                                    ),
                                  }))
                                }
                                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border ${
                                  slide.active
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : 'bg-slate-100 text-slate-500 border-slate-200'
                                }`}
                              >
                                {slide.active ? 'فعال' : 'غیرفعال'}
                              </button>
                              {appearance.heroSlides.length > 1 && (
                                <button
                                  type="button"
                                  aria-label="حذف اسلاید"
                                  onClick={() =>
                                    updateAppearance((prev) => ({
                                      ...prev,
                                      heroSlides: prev.heroSlides.filter((s) => s.id !== slide.id),
                                    }))
                                  }
                                  className="h-7 w-7 rounded-lg text-rose-600 hover:bg-rose-50 flex items-center justify-center"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <label className="space-y-1 text-xs">
                              <span className="font-bold text-slate-700">محصول متصل به کلیک بنر</span>
                              <select
                                value={slide.productId}
                                onChange={(e) => {
                                  const selectedProd = products.find((p) => p.id === e.target.value);
                                  updateAppearance((prev) => ({
                                    ...prev,
                                    heroSlides: prev.heroSlides.map((s) =>
                                      s.id === slide.id
                                        ? {
                                            ...s,
                                            productId: e.target.value,
                                            title: selectedProd?.title || s.title,
                                          }
                                        : s
                                    ),
                                  }));
                                }}
                                className="w-full rounded-xl border border-indigo-100 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
                              >
                                {products.map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {p.title}
                                  </option>
                                ))}
                              </select>
                            </label>

                            <label className="space-y-1 text-xs">
                              <span className="font-bold text-slate-700">عنوان یا برچسب اسلاید</span>
                              <input
                                value={slide.title}
                                onChange={(e) =>
                                  updateAppearance((prev) => ({
                                    ...prev,
                                    heroSlides: prev.heroSlides.map((s) =>
                                      s.id === slide.id ? { ...s, title: e.target.value } : s
                                    ),
                                  }))
                                }
                                className="w-full rounded-xl border border-indigo-100 bg-white px-3 py-2 text-xs text-slate-900"
                              />
                            </label>
                          </div>

                          {/* Image Source Controls */}
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              dir="ltr"
                              value={slide.imageUrl.startsWith('data:') ? 'تصویر آپلودشده از دستگاه' : slide.imageUrl}
                              onChange={(e) =>
                                updateAppearance((prev) => ({
                                  ...prev,
                                  heroSlides: prev.heroSlides.map((s) =>
                                    s.id === slide.id ? { ...s, imageUrl: e.target.value } : s
                                  ),
                                }))
                              }
                              placeholder="آدرس تصویر بنر..."
                              className="flex-1 min-w-[160px] rounded-xl border border-indigo-100 bg-white px-3 py-1.5 text-[11px] text-left font-mono"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setOpenGalleryForId(openGalleryForId === galleryKey ? null : galleryKey)
                              }
                              className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-bold shrink-0"
                            >
                              انتخاب از گالری
                            </button>
                            <label className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer shrink-0">
                              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>آپلود عکس</span>
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                className="hidden"
                                onChange={(e) =>
                                  handleImageFileUpload(e, (url) =>
                                    updateAppearance((prev) => ({
                                      ...prev,
                                      heroSlides: prev.heroSlides.map((s) =>
                                        s.id === slide.id ? { ...s, imageUrl: url } : s
                                      ),
                                    }))
                                  )
                                }
                              />
                            </label>
                          </div>
                        </div>
                      </div>

                      {openGalleryForId === galleryKey && (
                        <div className="pt-3 border-t border-indigo-100/80 grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {BANNER_GALLERY_PRESETS.map((preset) => (
                            <button
                              key={preset.url}
                              type="button"
                              onClick={() => {
                                updateAppearance((prev) => ({
                                  ...prev,
                                  heroSlides: prev.heroSlides.map((s) =>
                                    s.id === slide.id ? { ...s, imageUrl: preset.url } : s
                                  ),
                                }));
                                setOpenGalleryForId(null);
                              }}
                              className={`rounded-xl overflow-hidden border-2 text-right transition-all ${
                                slide.imageUrl === preset.url
                                  ? 'border-indigo-600 ring-2 ring-indigo-300'
                                  : 'border-white hover:border-indigo-300'
                              }`}
                            >
                              <img
                                src={preset.url}
                                alt={preset.label}
                                className="w-full h-14 object-cover"
                              />
                              <div className="px-2 py-1 bg-white text-[10px] font-bold text-slate-700 truncate">
                                {preset.label}
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {/* ==============================================================
              TAB 3: MID-PAGE PROMOTIONAL BANNERS
             ============================================================== */}
          {activeTab === 'banners' && (
            <>
              <div className="liquid-glass rounded-[26px] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-extrabold text-slate-950">
                      مدیریت بنرهای میانی صفحه ({toPersianDigits(appearance.promoBanners.length)} بنر)
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      چیدمان کنار هم یا زیر هم، عکس، ترتیب و لینک دسته‌بندی یا محصول هر بنر را تعیین کنید.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addPromoBanner}
                    className="btn-gradient-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>افزودن بنر جدید</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-2xl bg-white/80 border border-indigo-100 p-3.5 space-y-2">
                    <div className="text-xs font-extrabold text-slate-900">نحوه چیدمان بنرهای میانی</div>
                    <div className="grid grid-cols-2 gap-2">
                      {([
                        { id: 'stacked', label: 'زیر هم (عریض تمام‌عرض)' },
                        { id: 'grid-2', label: 'کنار هم (دو ستونه)' },
                      ] as const).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            updateAppearance((prev) => ({
                              ...prev,
                              layout: { ...prev.layout, promoBannerLayout: opt.id },
                            }))
                          }
                          className={`py-2 px-2 rounded-xl text-[11px] font-extrabold border ${
                            appearance.layout.promoBannerLayout === opt.id
                              ? 'bg-[#0f2356] text-white border-[#0f2356]'
                              : 'bg-white text-slate-700 border-slate-200'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-2xl bg-white/80 border border-indigo-100 p-3.5 space-y-2">
                    <div className="text-xs font-extrabold text-slate-900">تناسب ارتفاع بنرها</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {([
                        { id: 'slim', label: 'باریک' },
                        { id: 'balanced', label: 'متعادل' },
                        { id: 'tall', label: 'بزرگ' },
                      ] as const).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            updateAppearance((prev) => ({
                              ...prev,
                              layout: { ...prev.layout, promoBannerAspect: opt.id },
                            }))
                          }
                          className={`py-2 rounded-xl text-[11px] font-extrabold border ${
                            appearance.layout.promoBannerAspect === opt.id
                              ? 'bg-[#0f2356] text-white border-[#0f2356]'
                              : 'bg-white text-slate-700 border-slate-200'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-3.5">
                {appearance.promoBanners.map((banner, idx) => {
                  const galleryKey = `promo-${banner.id}`;
                  return (
                    <div
                      key={banner.id}
                      className={`liquid-glass rounded-[24px] p-4 space-y-3.5 ${
                        banner.active ? '' : 'opacity-65'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-indigo-800">
                          بنر میانی شماره {toPersianDigits(idx + 1)}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            aria-label="انتقال بنر به بالا"
                            onClick={() =>
                              updateAppearance((prev) => ({
                                ...prev,
                                promoBanners: reorderArrayItem(prev.promoBanners, idx, 'up'),
                              }))
                            }
                            className="h-7 w-7 rounded-lg bg-white border border-slate-200 flex items-center justify-center disabled:opacity-35"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === appearance.promoBanners.length - 1}
                            aria-label="انتقال بنر به پایین"
                            onClick={() =>
                              updateAppearance((prev) => ({
                                ...prev,
                                promoBanners: reorderArrayItem(prev.promoBanners, idx, 'down'),
                              }))
                            }
                            className="h-7 w-7 rounded-lg bg-white border border-slate-200 flex items-center justify-center disabled:opacity-35"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateAppearance((prev) => ({
                                ...prev,
                                promoBanners: prev.promoBanners.map((b) =>
                                  b.id === banner.id ? { ...b, active: !b.active } : b
                                ),
                              }))
                            }
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border ${
                              banner.active
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-slate-100 text-slate-500 border-slate-200'
                            }`}
                          >
                            {banner.active ? 'فعال' : 'مخفی'}
                          </button>
                          <button
                            type="button"
                            aria-label="حذف بنر"
                            onClick={() =>
                              updateAppearance((prev) => ({
                                ...prev,
                                promoBanners: prev.promoBanners.filter((b) => b.id !== banner.id),
                              }))
                            }
                            className="h-7 w-7 rounded-lg text-rose-600 hover:bg-rose-50 flex items-center justify-center"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="rounded-2xl overflow-hidden border border-white aspect-[1536/346] bg-slate-900">
                        <img
                          src={banner.imageUrl}
                          alt={banner.title}
                          className="h-full w-full object-cover"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <label className="space-y-1 text-xs">
                          <span className="font-bold text-slate-700">عنوان بنر</span>
                          <input
                            value={banner.title}
                            onChange={(e) =>
                              updateAppearance((prev) => ({
                                ...prev,
                                promoBanners: prev.promoBanners.map((b) =>
                                  b.id === banner.id ? { ...b, title: e.target.value } : b
                                ),
                              }))
                            }
                            className="w-full rounded-xl border border-indigo-100 bg-white px-3 py-2 text-xs"
                          />
                        </label>

                        <label className="space-y-1 text-xs">
                          <span className="font-bold text-slate-700">نوع مقصد کلیک</span>
                          <select
                            value={banner.linkType}
                            onChange={(e) =>
                              updateAppearance((prev) => ({
                                ...prev,
                                promoBanners: prev.promoBanners.map((b) =>
                                  b.id === banner.id
                                    ? {
                                        ...b,
                                        linkType: e.target.value as 'category' | 'product',
                                        targetProductId:
                                          e.target.value === 'product'
                                            ? b.targetProductId || products[0]?.id
                                            : b.targetProductId,
                                      }
                                    : b
                                ),
                              }))
                            }
                            className="w-full rounded-xl border border-indigo-100 bg-white px-3 py-2 text-xs font-semibold"
                          >
                            <option value="category">نمایش یک دسته‌بندی</option>
                            <option value="product">ورود به یک محصول خاص</option>
                          </select>
                        </label>

                        {banner.linkType === 'category' ? (
                          <label className="space-y-1 text-xs">
                            <span className="font-bold text-slate-700">دسته‌بندی مقصد</span>
                            <select
                              value={banner.targetCategory || 'all'}
                              onChange={(e) =>
                                updateAppearance((prev) => ({
                                  ...prev,
                                  promoBanners: prev.promoBanners.map((b) =>
                                    b.id === banner.id
                                      ? {
                                          ...b,
                                          targetCategory: e.target.value as ProductCategory | 'all',
                                        }
                                      : b
                                  ),
                                }))
                              }
                              className="w-full rounded-xl border border-indigo-100 bg-white px-3 py-2 text-xs font-semibold"
                            >
                              {categoryOptions.map((cat) => (
                                <option key={cat.id} value={cat.id}>
                                  {cat.label}
                                </option>
                              ))}
                            </select>
                          </label>
                        ) : (
                          <label className="space-y-1 text-xs">
                            <span className="font-bold text-slate-700">محصول مقصد</span>
                            <select
                              value={banner.targetProductId || products[0]?.id || ''}
                              onChange={(e) =>
                                updateAppearance((prev) => ({
                                  ...prev,
                                  promoBanners: prev.promoBanners.map((b) =>
                                    b.id === banner.id
                                      ? { ...b, targetProductId: e.target.value }
                                      : b
                                  ),
                                }))
                              }
                              className="w-full rounded-xl border border-indigo-100 bg-white px-3 py-2 text-xs font-semibold"
                            >
                              {products.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.title}
                                </option>
                              ))}
                            </select>
                          </label>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          dir="ltr"
                          value={banner.imageUrl.startsWith('data:') ? 'تصویر آپلودشده از دستگاه' : banner.imageUrl}
                          onChange={(e) =>
                            updateAppearance((prev) => ({
                              ...prev,
                              promoBanners: prev.promoBanners.map((b) =>
                                b.id === banner.id ? { ...b, imageUrl: e.target.value } : b
                              ),
                            }))
                          }
                          placeholder="آدرس تصویر..."
                          className="flex-1 min-w-[160px] rounded-xl border border-indigo-100 bg-white px-3 py-1.5 text-[11px] text-left font-mono"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setOpenGalleryForId(openGalleryForId === galleryKey ? null : galleryKey)
                          }
                          className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-bold shrink-0"
                        >
                          گالری بنرها
                        </button>
                        <label className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer shrink-0">
                          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>آپلود عکس</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="hidden"
                            onChange={(e) =>
                              handleImageFileUpload(e, (url) =>
                                updateAppearance((prev) => ({
                                  ...prev,
                                  promoBanners: prev.promoBanners.map((b) =>
                                    b.id === banner.id ? { ...b, imageUrl: url } : b
                                  ),
                                }))
                              )
                            }
                          />
                        </label>
                      </div>

                      {openGalleryForId === galleryKey && (
                        <div className="pt-3 border-t border-indigo-100/80 grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {BANNER_GALLERY_PRESETS.map((preset) => (
                            <button
                              key={preset.url}
                              type="button"
                              onClick={() => {
                                updateAppearance((prev) => ({
                                  ...prev,
                                  promoBanners: prev.promoBanners.map((b) =>
                                    b.id === banner.id ? { ...b, imageUrl: preset.url } : b
                                  ),
                                }));
                                setOpenGalleryForId(null);
                              }}
                              className={`rounded-xl overflow-hidden border-2 text-right ${
                                banner.imageUrl === preset.url
                                  ? 'border-indigo-600 ring-2 ring-indigo-300'
                                  : 'border-white hover:border-indigo-300'
                              }`}
                            >
                              <img
                                src={preset.url}
                                alt={preset.label}
                                className="w-full h-14 object-cover"
                              />
                              <div className="px-2 py-1 bg-white text-[10px] font-bold text-slate-700 truncate">
                                {preset.label}
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {/* ==============================================================
              TAB 4: FONT SELECTION, THEME PRESETS, CUSTOM COLORS & GLASS EFFECTS
             ============================================================== */}
          {activeTab === 'colors' && (
            <>
              <FontSelectorSection
                typography={appearance.typography}
                onChange={(nextTypography) =>
                  updateAppearance((prev) => ({
                    ...prev,
                    typography: nextTypography,
                  }))
                }
                onNotify={flashStatus}
              />

              <div className="liquid-glass rounded-[26px] p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                  <h3 className="text-base font-extrabold text-slate-950">
                    تم‌های رنگی آماده (اعمال با یک کلیک)
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {THEME_PRESETS.map((preset) => {
                    const selected = appearance.colors.presetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        data-testid={`theme-preset-${preset.id}`}
                        onClick={() => handleApplyPreset(preset)}
                        className={`rounded-2xl p-3.5 text-right border-2 transition-all bg-white/90 hover:bg-white ${
                          selected
                            ? 'border-indigo-600 shadow-md ring-2 ring-indigo-200'
                            : 'border-white hover:border-indigo-200'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-2.5">
                          <div className="flex items-center -space-x-1 space-x-reverse">
                            {[
                              preset.colors.primaryColor,
                              preset.colors.accentColor,
                              preset.colors.secondaryColor,
                              preset.colors.canvasBg,
                            ].map((hex, i) => (
                              <span
                                key={`${preset.id}-${i}`}
                                className="h-5 w-5 rounded-full border-2 border-white shadow-2xs"
                                style={{ backgroundColor: hex }}
                              />
                            ))}
                          </div>
                          {selected && (
                            <span className="h-5 w-5 rounded-full bg-indigo-600 text-white flex items-center justify-center">
                              <Check className="h-3 w-3" />
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-extrabold text-slate-950">{preset.name}</div>
                        <div className="text-[10px] text-slate-500 mt-0.5">{preset.tagline}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="liquid-glass rounded-[26px] p-5 space-y-4">
                <h3 className="text-base font-extrabold text-slate-950">
                  شخصی‌سازی دقیق تک‌تک رنگ‌ها
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <ColorPickerField
                    label="رنگ اصلی برند"
                    hint="قیمت‌ها، دکمه‌های تیره و آیکون‌ها"
                    value={appearance.colors.primaryColor}
                    onChange={(hex) =>
                      updateAppearance((prev) => ({
                        ...prev,
                        colors: { ...prev.colors, presetId: 'custom', primaryColor: hex },
                      }))
                    }
                  />
                  <ColorPickerField
                    label="رنگ تاکیدی (دکمه‌ها و گرادینت)"
                    hint="دکمه‌های اصلی و حالت هاور"
                    value={appearance.colors.accentColor}
                    onChange={(hex) =>
                      updateAppearance((prev) => ({
                        ...prev,
                        colors: { ...prev.colors, presetId: 'custom', accentColor: hex },
                      }))
                    }
                  />
                  <ColorPickerField
                    label="رنگ مکمل گرادینت"
                    hint="انتهای طیف دکمه‌ها و کادرها"
                    value={appearance.colors.secondaryColor}
                    onChange={(hex) =>
                      updateAppearance((prev) => ({
                        ...prev,
                        colors: { ...prev.colors, presetId: 'custom', secondaryColor: hex },
                      }))
                    }
                  />
                  <ColorPickerField
                    label="رنگ پس‌زمینه کل سایت"
                    hint="بوم پشت تمام بخش‌های صفحه"
                    value={appearance.colors.canvasBg}
                    onChange={(hex) =>
                      updateAppearance((prev) => ({
                        ...prev,
                        colors: { ...prev.colors, presetId: 'custom', canvasBg: hex },
                      }))
                    }
                  />
                  <ColorPickerField
                    label="رنگ نوار دسته‌بندی هدر"
                    hint="نوار رنگی زیر منوی اصلی دسکتاپ"
                    value={appearance.colors.headerNavBg}
                    onChange={(hex) =>
                      updateAppearance((prev) => ({
                        ...prev,
                        colors: { ...prev.colors, presetId: 'custom', headerNavBg: hex },
                      }))
                    }
                  />
                  <ColorPickerField
                    label="رنگ برچسب درصد تخفیف"
                    hint="نشانگر درصد تخفیف روی کارت محصول"
                    value={appearance.colors.discountBadgeColor}
                    onChange={(hex) =>
                      updateAppearance((prev) => ({
                        ...prev,
                        colors: { ...prev.colors, presetId: 'custom', discountBadgeColor: hex },
                      }))
                    }
                  />
                </div>
              </div>

              <div className="liquid-glass rounded-[26px] p-5 space-y-4">
                <h3 className="text-base font-extrabold text-slate-950">
                  جلوه شیشه‌ای (Liquid Glass) و انیمیشن‌ها
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-2xl bg-white/80 border border-indigo-100 p-3.5 space-y-2">
                    <div className="text-xs font-extrabold text-slate-900">شدت ماتی شیشه‌ای کادرها</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {([
                        { id: 'low', label: 'ملایم' },
                        { id: 'medium', label: 'متعادل' },
                        { id: 'high', label: 'زیاد (لوکس)' },
                      ] as const).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            updateAppearance((prev) => ({
                              ...prev,
                              effects: { ...prev.effects, glassBlur: opt.id },
                            }))
                          }
                          className={`py-2 rounded-xl text-[11px] font-extrabold border ${
                            appearance.effects.glassBlur === opt.id
                              ? 'bg-[#0f2356] text-white border-[#0f2356]'
                              : 'bg-white text-slate-700 border-slate-200'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-2xl bg-white/80 border border-indigo-100 p-3.5 space-y-2">
                    <div className="text-xs font-extrabold text-slate-900">حالت انیمیشن‌های سایت</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {([
                        { id: 'smooth', label: 'روان و مدرن' },
                        { id: 'subtle', label: 'ساده' },
                        { id: 'none', label: 'خاموش' },
                      ] as const).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            updateAppearance((prev) => ({
                              ...prev,
                              effects: { ...prev.effects, animationMode: opt.id },
                            }))
                          }
                          className={`py-2 rounded-xl text-[11px] font-extrabold border ${
                            appearance.effects.animationMode === opt.id
                              ? 'bg-[#0f2356] text-white border-[#0f2356]'
                              : 'bg-white text-slate-700 border-slate-200'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <ToggleSwitch
                  checked={appearance.effects.showAmbientOrbs}
                  onChange={(v) =>
                    updateAppearance((prev) => ({
                      ...prev,
                      effects: { ...prev.effects, showAmbientOrbs: v },
                    }))
                  }
                  label="نمایش هاله‌های نوری ملایم در پس‌زمینه"
                  description="افکت نورهای متحرک پاستلی پشت کادرهای شیشه‌ای"
                />
              </div>
            </>
          )}

          {/* ==============================================================
              TAB 5: SHELVES & PRODUCT CARD DISPLAY
             ============================================================== */}
          {activeTab === 'shelves' && (
            <>
              {/* Amazing Deals Shelf Config */}
              <div className="liquid-glass rounded-[26px] p-5 space-y-4">
                <h3 className="text-base font-extrabold text-slate-950">
                  تنظیمات قفسه اول (پیشنهاد شگفت‌انگیز)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1 text-xs">
                    <span className="font-bold text-slate-700">عنوان قفسه</span>
                    <input
                      value={appearance.amazingDealsShelf.title}
                      onChange={(e) =>
                        updateAppearance((prev) => ({
                          ...prev,
                          amazingDealsShelf: { ...prev.amazingDealsShelf, title: e.target.value },
                        }))
                      }
                      className="w-full rounded-xl border border-indigo-100 bg-white px-3 py-2 text-xs font-bold"
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    <span className="font-bold text-slate-700">زیرعنوان کوتاه</span>
                    <input
                      value={appearance.amazingDealsShelf.subtitle}
                      onChange={(e) =>
                        updateAppearance((prev) => ({
                          ...prev,
                          amazingDealsShelf: { ...prev.amazingDealsShelf, subtitle: e.target.value },
                        }))
                      }
                      className="w-full rounded-xl border border-indigo-100 bg-white px-3 py-2 text-xs"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <ColorPickerField
                    label="رنگ شروع کادر عنوان"
                    value={appearance.amazingDealsShelf.gradientStart}
                    onChange={(hex) =>
                      updateAppearance((prev) => ({
                        ...prev,
                        amazingDealsShelf: { ...prev.amazingDealsShelf, gradientStart: hex },
                      }))
                    }
                  />
                  <ColorPickerField
                    label="رنگ پایان کادر عنوان"
                    value={appearance.amazingDealsShelf.gradientEnd}
                    onChange={(hex) =>
                      updateAppearance((prev) => ({
                        ...prev,
                        amazingDealsShelf: { ...prev.amazingDealsShelf, gradientEnd: hex },
                      }))
                    }
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <ToggleSwitch
                    checked={appearance.amazingDealsShelf.showCountdown !== false}
                    onChange={(v) =>
                      updateAppearance((prev) => ({
                        ...prev,
                        amazingDealsShelf: { ...prev.amazingDealsShelf, showCountdown: v },
                      }))
                    }
                    label="نمایش تایمر شمارش معکوس"
                  />
                  <div className="rounded-2xl bg-white/80 border border-indigo-100 px-4 py-3 flex flex-col justify-center gap-1.5">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-900">
                      <span>تعداد محصولات قفسه</span>
                      <span className="text-indigo-700 tabular-nums">
                        {toPersianDigits(appearance.amazingDealsShelf.itemLimit)} کالا
                      </span>
                    </div>
                    <input
                      type="range"
                      min={4}
                      max={12}
                      value={appearance.amazingDealsShelf.itemLimit}
                      onChange={(e) =>
                        updateAppearance((prev) => ({
                          ...prev,
                          amazingDealsShelf: {
                            ...prev.amazingDealsShelf,
                            itemLimit: Number(e.target.value),
                          },
                        }))
                      }
                      className="w-full accent-indigo-600"
                    />
                  </div>
                </div>
              </div>

              {/* Secondary Horizontal Shelf Config */}
              <div className="liquid-glass rounded-[26px] p-5 space-y-4">
                <h3 className="text-base font-extrabold text-slate-950">
                  تنظیمات قفسه دوم (اسپیکر، هدفون و صدا / دلخواه)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="space-y-1 text-xs">
                    <span className="font-bold text-slate-700">عنوان قفسه دوم</span>
                    <input
                      value={appearance.secondaryShelf.title}
                      onChange={(e) =>
                        updateAppearance((prev) => ({
                          ...prev,
                          secondaryShelf: { ...prev.secondaryShelf, title: e.target.value },
                        }))
                      }
                      className="w-full rounded-xl border border-indigo-100 bg-white px-3 py-2 text-xs font-bold"
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    <span className="font-bold text-slate-700">توضیح کوتاه</span>
                    <input
                      value={appearance.secondaryShelf.subtitle}
                      onChange={(e) =>
                        updateAppearance((prev) => ({
                          ...prev,
                          secondaryShelf: { ...prev.secondaryShelf, subtitle: e.target.value },
                        }))
                      }
                      className="w-full rounded-xl border border-indigo-100 bg-white px-3 py-2 text-xs"
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    <span className="font-bold text-slate-700">دسته‌بندی محصولات این قفسه</span>
                    <select
                      value={appearance.secondaryShelf.categoryFilter || 'audio'}
                      onChange={(e) =>
                        updateAppearance((prev) => ({
                          ...prev,
                          secondaryShelf: {
                            ...prev.secondaryShelf,
                            categoryFilter: e.target.value as ProductCategory | 'all',
                          },
                        }))
                      }
                      className="w-full rounded-xl border border-indigo-100 bg-white px-3 py-2 text-xs font-semibold"
                    >
                      {categoryOptions.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <ColorPickerField
                    label="رنگ شروع کادر قفسه دوم"
                    value={appearance.secondaryShelf.gradientStart}
                    onChange={(hex) =>
                      updateAppearance((prev) => ({
                        ...prev,
                        secondaryShelf: { ...prev.secondaryShelf, gradientStart: hex },
                      }))
                    }
                  />
                  <ColorPickerField
                    label="رنگ پایان کادر قفسه دوم"
                    value={appearance.secondaryShelf.gradientEnd}
                    onChange={(hex) =>
                      updateAppearance((prev) => ({
                        ...prev,
                        secondaryShelf: { ...prev.secondaryShelf, gradientEnd: hex },
                      }))
                    }
                  />
                </div>
              </div>

              {/* Product Card Elements Visibility */}
              <div className="liquid-glass rounded-[26px] p-5 space-y-3">
                <h3 className="text-base font-extrabold text-slate-950">
                  جزئیات قابل نمایش روی کارت هر محصول
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <ToggleSwitch
                    checked={appearance.cardDisplay.showDiscountBadge}
                    onChange={(v) =>
                      updateAppearance((prev) => ({
                        ...prev,
                        cardDisplay: { ...prev.cardDisplay, showDiscountBadge: v },
                      }))
                    }
                    label="برچسب درصد تخفیف"
                  />
                  <ToggleSwitch
                    checked={appearance.cardDisplay.showOldPrice}
                    onChange={(v) =>
                      updateAppearance((prev) => ({
                        ...prev,
                        cardDisplay: { ...prev.cardDisplay, showOldPrice: v },
                      }))
                    }
                    label="قیمت قبلی خط‌خورده"
                  />
                  <ToggleSwitch
                    checked={appearance.cardDisplay.showFastDelivery}
                    onChange={(v) =>
                      updateAppearance((prev) => ({
                        ...prev,
                        cardDisplay: { ...prev.cardDisplay, showFastDelivery: v },
                      }))
                    }
                    label="نشان «ارسال سریع»"
                  />
                  <ToggleSwitch
                    checked={appearance.cardDisplay.showColorSwatches}
                    onChange={(v) =>
                      updateAppearance((prev) => ({
                        ...prev,
                        cardDisplay: { ...prev.cardDisplay, showColorSwatches: v },
                      }))
                    }
                    label="دایره‌های رنگ‌بندی محصول"
                  />
                  <ToggleSwitch
                    checked={appearance.cardDisplay.showBrandName}
                    onChange={(v) =>
                      updateAppearance((prev) => ({
                        ...prev,
                        cardDisplay: { ...prev.cardDisplay, showBrandName: v },
                      }))
                    }
                    label="نام برند در بالای کارت"
                  />
                </div>
              </div>
            </>
          )}

          {/* ==============================================================
              TAB 6: HEADER, FOOTER & BRANDING TEXTS
             ============================================================== */}
          {activeTab === 'headerFooter' && (
            <>
              <div className="liquid-glass rounded-[26px] p-5 space-y-4">
                <h3 className="text-base font-extrabold text-slate-950">
                  تنظیمات هدر، نوار اعلان و دسته‌بندی‌ها
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1 text-xs">
                    <span className="font-bold text-slate-700">نام برند در هدر</span>
                    <input
                      value={siteConfig.header.brandName}
                      onChange={(e) =>
                        updateSiteRoot((prev) => ({
                          ...prev,
                          header: { ...prev.header, brandName: e.target.value },
                        }))
                      }
                      className="w-full rounded-xl border border-indigo-100 bg-white px-3.5 py-2.5 text-sm font-bold"
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    <span className="font-bold text-slate-700">شماره تماس اصلی پشتیبانی</span>
                    <input
                      dir="ltr"
                      value={siteConfig.supportSection.generalPhone}
                      onChange={(e) =>
                        updateSiteRoot((prev) => ({
                          ...prev,
                          supportSection: {
                            ...prev.supportSection,
                            generalPhone: e.target.value,
                          },
                          footer: {
                            ...prev.footer,
                            supportPhone: e.target.value,
                          },
                        }))
                      }
                      className="w-full rounded-xl border border-indigo-100 bg-white px-3.5 py-2.5 text-sm text-left tabular-nums font-bold"
                    />
                  </label>
                </div>

                <ToggleSwitch
                  checked={siteConfig.header.showAnnouncement}
                  onChange={(v) =>
                    updateSiteRoot((prev) => ({
                      ...prev,
                      header: { ...prev.header, showAnnouncement: v },
                    }))
                  }
                  label="نمایش نوار اطلاع‌رسانی بالای هدر"
                  description="نوار باریک بالای سایت برای تخفیف‌های فصلی یا ارسال رایگان"
                />

                {siteConfig.header.showAnnouncement && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                    <label className="sm:col-span-2 space-y-1 text-xs">
                      <span className="font-bold text-slate-700">متن نوار اعلان بالای سایت</span>
                      <input
                        value={siteConfig.header.announcementText}
                        onChange={(e) =>
                          updateSiteRoot((prev) => ({
                            ...prev,
                            header: { ...prev.header, announcementText: e.target.value },
                          }))
                        }
                        className="w-full rounded-xl border border-indigo-100 bg-white px-3.5 py-2.5 text-xs"
                      />
                    </label>
                    <ColorPickerField
                      label="رنگ نوار اعلان"
                      value={appearance.headerExtras.announcementBg}
                      onChange={(hex) =>
                        updateAppearance((prev) => ({
                          ...prev,
                          headerExtras: { ...prev.headerExtras, announcementBg: hex },
                        }))
                      }
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <ToggleSwitch
                    checked={appearance.headerExtras.showCategoryBar}
                    onChange={(v) =>
                      updateAppearance((prev) => ({
                        ...prev,
                        headerExtras: { ...prev.headerExtras, showCategoryBar: v },
                      }))
                    }
                    label="نمایش نوار دسته‌بندی زیر هدر (دسکتاپ)"
                  />
                  <ToggleSwitch
                    checked={appearance.headerExtras.showConsultButton}
                    onChange={(v) =>
                      updateAppearance((prev) => ({
                        ...prev,
                        headerExtras: { ...prev.headerExtras, showConsultButton: v },
                      }))
                    }
                    label="نمایش دکمه «مشاوره خرید» در هدر"
                  />
                </div>
              </div>

              <div className="liquid-glass rounded-[26px] p-5 space-y-4">
                <h3 className="text-base font-extrabold text-slate-950">
                  معرفی فروشگاه و فوتر پایین صفحه
                </h3>
                <label className="block space-y-1 text-xs">
                  <span className="font-bold text-slate-700">عنوان بخش معرفی پایین صفحه</span>
                  <input
                    value={siteConfig.aboutSection.title}
                    onChange={(e) =>
                      updateSiteRoot((prev) => ({
                        ...prev,
                        aboutSection: { ...prev.aboutSection, title: e.target.value },
                      }))
                    }
                    className="w-full rounded-xl border border-indigo-100 bg-white px-3.5 py-2.5 text-xs font-bold"
                  />
                </label>
                <label className="block space-y-1 text-xs">
                  <span className="font-bold text-slate-700">توضیحات کوتاه معرفی فروشگاه</span>
                  <textarea
                    rows={3}
                    value={siteConfig.aboutSection.description}
                    onChange={(e) =>
                      updateSiteRoot((prev) => ({
                        ...prev,
                        aboutSection: { ...prev.aboutSection, description: e.target.value },
                      }))
                    }
                    className="w-full rounded-xl border border-indigo-100 bg-white px-3.5 py-2.5 text-xs leading-6"
                  />
                </label>
                <label className="block space-y-1 text-xs">
                  <span className="font-bold text-slate-700">متن درباره ما در فوتر</span>
                  <textarea
                    rows={2}
                    value={siteConfig.footer.aboutText}
                    onChange={(e) =>
                      updateSiteRoot((prev) => ({
                        ...prev,
                        footer: { ...prev.footer, aboutText: e.target.value },
                      }))
                    }
                    className="w-full rounded-xl border border-indigo-100 bg-white px-3.5 py-2.5 text-xs leading-6"
                  />
                </label>
              </div>
            </>
          )}
        </div>

        {/* ==============================================================
            LEFT COLUMN: STICKY INTERACTIVE LIVE MINI-STOREFRONT PREVIEW
           ============================================================== */}
        <aside className="xl:col-span-5 xl:sticky xl:top-28 space-y-3">
          <div className="liquid-glass-strong rounded-[26px] p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-slate-950">پیش‌نمایش زنده سایت</h3>
                <p className="text-[11px] text-slate-500">
                  روی هر بخش کلیک کنید تا مستقیم تنظیماتش باز شود
                </p>
              </div>
              <div className="inline-flex items-center rounded-xl bg-slate-100 p-1 gap-1">
                <button
                  type="button"
                  onClick={() => setPreviewDevice('desktop')}
                  aria-label="پیش‌نمایش دسکتاپ"
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                    previewDevice === 'desktop'
                      ? 'bg-white text-indigo-800 shadow-2xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>دسکتاپ</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewDevice('mobile')}
                  aria-label="پیش‌نمایش موبایل"
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                    previewDevice === 'mobile'
                      ? 'bg-white text-indigo-800 shadow-2xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>موبایل</span>
                </button>
              </div>
            </div>

            {/* Simulated Live Browser Frame */}
            <div
              className={`mx-auto rounded-2xl border-2 border-white shadow-[0_18px_40px_-18px_rgba(15,23,66,0.35)] overflow-hidden transition-all duration-300 ${
                previewDevice === 'mobile' ? 'max-w-[270px]' : 'w-full'
              }`}
              style={{ backgroundColor: appearance.colors.canvasBg }}
            >
              {/* Simulated Announcement Bar */}
              {siteConfig.header.showAnnouncement && (
                <button
                  type="button"
                  onClick={() => setActiveTab('headerFooter')}
                  className="w-full px-2 py-1 text-[9px] font-bold text-white text-center truncate block"
                  style={{ backgroundColor: appearance.headerExtras.announcementBg }}
                >
                  {siteConfig.header.announcementText || 'نوار اطلاع‌رسانی بالای سایت'}
                </button>
              )}

              {/* Simulated Header */}
              <button
                type="button"
                onClick={() => setActiveTab('headerFooter')}
                className="w-full bg-white/90 px-3 py-2 flex items-center justify-between gap-2 border-b border-slate-100 text-right"
              >
                <div className="flex items-center gap-1.5">
                  <span
                    className="h-5 w-5 rounded-md inline-block"
                    style={{
                      background: `linear-gradient(135deg, ${appearance.colors.accentColor}, ${appearance.colors.secondaryColor})`,
                    }}
                  />
                  <span className="text-[11px] font-black text-slate-900">
                    {siteConfig.header.brandName}
                  </span>
                </div>
                {previewDevice === 'desktop' && (
                  <span className="flex-1 max-w-[140px] h-4 rounded-md bg-indigo-50/90 border border-indigo-100" />
                )}
                <div className="flex items-center gap-1">
                  <span className="h-4 w-8 rounded-md bg-slate-100" />
                  <span
                    className="h-4 w-4 rounded-full"
                    style={{ backgroundColor: appearance.colors.accentColor }}
                  />
                </div>
              </button>

              {/* Simulated Category Strip (Desktop) */}
              {previewDevice === 'desktop' && appearance.headerExtras.showCategoryBar && (
                <button
                  type="button"
                  onClick={() => setActiveTab('headerFooter')}
                  className="w-full px-3 py-1.5 flex items-center gap-2 text-[9px] font-bold text-white/90"
                  style={{ backgroundColor: appearance.colors.headerNavBg }}
                >
                  <span>اسپیکر و صدا</span>
                  <span>موبایل</span>
                  <span>لپ‌تاپ</span>
                  <span>پاوربانک</span>
                  <span>گلس</span>
                </button>
              )}

              {/* Ordered Live Sections Preview */}
              <div
                className={`max-h-[460px] overflow-y-auto no-scrollbar pb-3 ${
                  appearance.layout.sectionSpacing === 'compact'
                    ? 'space-y-2'
                    : appearance.layout.sectionSpacing === 'relaxed'
                      ? 'space-y-4'
                      : 'space-y-3'
                }`}
              >
                {appearance.sections
                  .filter((sec) => sec.visible)
                  .map((sec) => {
                    const radiusClass =
                      appearance.layout.borderRadius === 'sharp'
                        ? 'rounded-md'
                        : appearance.layout.borderRadius === 'pill'
                          ? 'rounded-2xl'
                          : 'rounded-xl';

                    if (sec.id === 'heroSlider') {
                      const firstSlide = activeHeroSlides[0] || DEFAULT_APPEARANCE.heroSlides[0];
                      const heightClass =
                        appearance.layout.heroHeightMode === 'compact'
                          ? 'h-20'
                          : appearance.layout.heroHeightMode === 'tall'
                            ? 'h-32'
                            : 'h-24';
                      return (
                        <button
                          key={sec.id}
                          type="button"
                          onClick={() => setActiveTab('hero')}
                          className={`block w-full text-right group relative ${
                            appearance.layout.heroWidthMode === 'boxed' ? 'px-2.5 pt-2' : ''
                          }`}
                        >
                          <div
                            className={`w-full ${heightClass} overflow-hidden relative bg-slate-900 ${
                              appearance.layout.heroWidthMode === 'boxed' ? radiusClass : ''
                            }`}
                          >
                            <img
                              src={firstSlide.imageUrl}
                              alt={firstSlide.title}
                              className="h-full w-full object-cover"
                            />
                            {appearance.layout.heroShowCaption && (
                              <span className="absolute bottom-1.5 right-2 px-2 py-0.5 rounded-md bg-slate-950/70 text-white text-[9px] font-bold">
                                {firstSlide.title}
                              </span>
                            )}
                            {appearance.layout.heroShowDots && (
                              <div className="absolute bottom-1 left-1/2 -translate-x-1/2 flex gap-1">
                                {activeHeroSlides.slice(0, 4).map((s, i) => (
                                  <span
                                    key={s.id}
                                    className={`h-1.5 rounded-full ${
                                      i === 0 ? 'w-3 bg-white' : 'w-1.5 bg-white/55'
                                    }`}
                                  />
                                ))}
                              </div>
                            )}
                          </div>
                        </button>
                      );
                    }

                    if (sec.id === 'amazingDeals' || sec.id === 'audioShowcase') {
                      const cfg =
                        sec.id === 'amazingDeals'
                          ? appearance.amazingDealsShelf
                          : appearance.secondaryShelf;
                      return (
                        <button
                          key={sec.id}
                          type="button"
                          onClick={() => setActiveTab('shelves')}
                          className="block w-full px-2.5 text-right"
                        >
                          <div
                            className={`bg-white/80 border border-white p-1.5 flex ${
                              previewDevice === 'mobile' ? 'flex-col' : 'flex-row'
                            } gap-1.5 ${radiusClass}`}
                          >
                            <div
                              className={`${
                                previewDevice === 'mobile' ? 'w-full py-1.5' : 'w-20'
                              } rounded-lg p-1.5 text-white shrink-0 flex flex-col justify-center`}
                              style={{
                                background: `linear-gradient(135deg, ${cfg.gradientStart}, ${cfg.gradientEnd})`,
                              }}
                            >
                              <div className="text-[9px] font-black leading-tight">{cfg.title}</div>
                              {sec.id === 'amazingDeals' && cfg.showCountdown !== false && (
                                <div className="text-[8px] text-white/80 mt-0.5" dir="ltr">
                                  02:48:19
                                </div>
                              )}
                            </div>
                            <div className="flex-1 grid grid-cols-3 gap-1">
                              {[0, 1, 2].map((i) => (
                                <div
                                  key={i}
                                  className="rounded-lg bg-white/90 p-1 space-y-1 border border-indigo-50"
                                >
                                  {appearance.cardDisplay.showDiscountBadge && (
                                    <span
                                      className="inline-block px-1 py-0.2 rounded-full text-[7px] font-bold text-white"
                                      style={{
                                        backgroundColor: appearance.colors.discountBadgeColor,
                                      }}
                                    >
                                      ۱۸٪
                                    </span>
                                  )}
                                  <div className="h-7 rounded bg-slate-100" />
                                  <div
                                    className="h-2 w-10 rounded"
                                    style={{ backgroundColor: `${appearance.colors.primaryColor}33` }}
                                  />
                                </div>
                              ))}
                            </div>
                          </div>
                        </button>
                      );
                    }

                    if (sec.id === 'promoBanners') {
                      if (activePromoBanners.length === 0) return null;
                      return (
                        <button
                          key={sec.id}
                          type="button"
                          onClick={() => setActiveTab('banners')}
                          className="block w-full px-2.5 text-right"
                        >
                          <div
                            className={`grid gap-1.5 ${
                              appearance.layout.promoBannerLayout === 'grid-2' &&
                              previewDevice === 'desktop'
                                ? 'grid-cols-2'
                                : 'grid-cols-1'
                            }`}
                          >
                            {activePromoBanners.map((b) => (
                              <div
                                key={b.id}
                                className={`overflow-hidden border border-white bg-slate-900 ${radiusClass} ${
                                  appearance.layout.promoBannerAspect === 'slim'
                                    ? 'h-9'
                                    : appearance.layout.promoBannerAspect === 'tall'
                                      ? 'h-16'
                                      : 'h-12'
                                }`}
                              >
                                <img
                                  src={b.imageUrl}
                                  alt={b.title}
                                  className="h-full w-full object-cover"
                                />
                              </div>
                            ))}
                          </div>
                        </button>
                      );
                    }

                    if (sec.id === 'categoryGrid') {
                      const cols =
                        previewDevice === 'mobile'
                          ? appearance.layout.mobileGridCols
                          : appearance.layout.desktopGridCols;
                      return (
                        <button
                          key={sec.id}
                          type="button"
                          onClick={() => setActiveTab('layout')}
                          className="block w-full px-2.5 text-right space-y-1.5"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-extrabold text-slate-900">
                              محصولات بر اساس دسته‌بندی
                            </span>
                            <span className="text-[8px] font-bold text-indigo-700">
                              {toPersianDigits(cols)} ستونه
                            </span>
                          </div>
                          <div
                            className="grid gap-1.5"
                            style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
                          >
                            {Array.from({ length: cols }).map((_, i) => (
                              <div
                                key={i}
                                className={`p-1.5 space-y-1 ${radiusClass} ${
                                  appearance.layout.cardStyle === 'minimal'
                                    ? 'bg-white border border-slate-200'
                                    : appearance.layout.cardStyle === 'elevated'
                                      ? 'bg-white shadow-md'
                                      : 'bg-white/75 border border-white'
                                }`}
                              >
                                <div className="h-8 rounded bg-slate-100" />
                                <div className="h-1.5 w-3/4 rounded bg-slate-200" />
                                <div
                                  className="h-2 w-1/2 rounded"
                                  style={{ backgroundColor: appearance.colors.primaryColor }}
                                />
                              </div>
                            ))}
                          </div>
                        </button>
                      );
                    }

                    if (sec.customBlock) {
                      const cb = sec.customBlock;
                      const padClass = sec.widthMode === 'full' ? 'px-0' : 'px-2.5';
                      const heightPreview =
                        sec.sizeScale === 'sm'
                          ? 'h-10'
                          : sec.sizeScale === 'lg'
                            ? 'h-20'
                            : sec.sizeScale === 'xl'
                              ? 'h-24'
                              : 'h-14';

                      return (
                        <button
                          key={sec.id}
                          type="button"
                          onClick={() => {
                            setActiveTab('layout');
                            setEditingCustomSectionId(sec.id);
                          }}
                          className={`block w-full ${padClass} text-right`}
                        >
                          {cb.blockType === 'banner-single' && (
                            <div
                              className={`w-full ${heightPreview} overflow-hidden bg-slate-900 border border-white ${
                                sec.widthMode === 'full' ? '' : radiusClass
                              }`}
                            >
                              {cb.imageUrl ? (
                                <img
                                  src={cb.imageUrl}
                                  alt={cb.title}
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <div className="h-full w-full flex items-center justify-center text-[9px] text-white font-bold">
                                  {cb.title}
                                </div>
                              )}
                            </div>
                          )}

                          {cb.blockType === 'banner-grid' && (
                            <div
                              className="grid gap-1.5"
                              style={{
                                gridTemplateColumns: `repeat(${
                                  previewDevice === 'mobile' ? 1 : cb.columns || 2
                                }, minmax(0, 1fr))`,
                              }}
                            >
                              {(cb.banners ?? []).slice(0, 3).map((b) => (
                                <div
                                  key={b.id}
                                  className={`${heightPreview} overflow-hidden bg-slate-900 border border-white ${radiusClass}`}
                                >
                                  <img
                                    src={b.imageUrl}
                                    alt={b.title}
                                    className="h-full w-full object-cover"
                                  />
                                </div>
                              ))}
                            </div>
                          )}

                          {cb.blockType === 'promo-box' && (
                            <div
                              className={`p-2.5 ${radiusClass} ${
                                cb.textColor === 'dark' ? 'text-slate-900' : 'text-white'
                              } ${cb.textAlign === 'center' ? 'text-center' : 'text-right'}`}
                              style={{
                                background: `linear-gradient(135deg, ${cb.bgStart || '#0f2356'}, ${cb.bgEnd || '#7c3aed'})`,
                              }}
                            >
                              <div className="text-[10px] font-black">{cb.title}</div>
                              {cb.subtitle && (
                                <div className="text-[8px] opacity-85 line-clamp-1 mt-0.5">
                                  {cb.subtitle}
                                </div>
                              )}
                            </div>
                          )}

                          {cb.blockType === 'product-shelf' && (
                            <div className={`bg-white/85 border border-white p-1.5 flex gap-1.5 ${radiusClass}`}>
                              <div
                                className="w-20 rounded-lg p-1.5 text-white shrink-0 flex items-center"
                                style={{
                                  background: `linear-gradient(135deg, ${cb.bgStart || '#0f2356'}, ${cb.bgEnd || '#0284c7'})`,
                                }}
                              >
                                <span className="text-[8px] font-black leading-tight">{cb.title}</span>
                              </div>
                              <div className="flex-1 grid grid-cols-3 gap-1">
                                {[0, 1, 2].map((i) => (
                                  <div key={i} className="h-10 rounded bg-slate-100 border border-indigo-50" />
                                ))}
                              </div>
                            </div>
                          )}

                          {cb.blockType === 'product-grid' && (
                            <div className="space-y-1">
                              <div className="text-[9px] font-extrabold text-slate-900">{cb.title}</div>
                              <div
                                className="grid gap-1"
                                style={{
                                  gridTemplateColumns: `repeat(${
                                    previewDevice === 'mobile' ? 2 : cb.columns || 4
                                  }, minmax(0, 1fr))`,
                                }}
                              >
                                {Array.from({ length: previewDevice === 'mobile' ? 2 : cb.columns || 4 }).map((_, i) => (
                                  <div key={i} className={`h-10 bg-white/85 border border-white ${radiusClass}`} />
                                ))}
                              </div>
                            </div>
                          )}

                          {cb.blockType === 'category-strip' && (
                            <div className="space-y-1">
                              <div className="text-[9px] font-extrabold text-slate-900">{cb.title}</div>
                              <div className="grid grid-cols-4 gap-1">
                                {resolvedCategories.slice(0, 4).map((cat) => (
                                  <div
                                    key={cat.id}
                                    className="rounded-lg bg-white/90 px-1 py-1.5 text-[7px] font-extrabold text-center truncate border border-white"
                                    style={{ borderBottom: `2px solid ${cat.accentColor}` }}
                                  >
                                    {cat.name}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </button>
                      );
                    }

                    return (
                      <button
                        key={sec.id}
                        type="button"
                        onClick={() => setActiveTab('headerFooter')}
                        className="block w-full px-2.5 text-right"
                      >
                        <div className={`bg-white/75 border border-white p-2 space-y-1 ${radiusClass}`}>
                          <div className="text-[9px] font-extrabold text-slate-800">
                            خدمات فروشگاه + درباره {siteConfig.header.brandName} و تماس
                          </div>
                          <div className="grid grid-cols-4 gap-1">
                            {[0, 1, 2, 3].map((i) => (
                              <span key={i} className="h-3 rounded bg-indigo-100/80" />
                            ))}
                          </div>
                        </div>
                      </button>
                    );
                  })}
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-500 px-1">
              <span>بخش‌های فعال: {toPersianDigits(visibleSectionsCount)} از {toPersianDigits(appearance.sections.length)}</span>
              <span>بنر اصلی: {toPersianDigits(activeHeroSlides.length)} اسلاید</span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

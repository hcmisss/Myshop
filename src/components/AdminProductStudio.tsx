import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  Image as ImageIcon,
  Layers,
  Minus,
  Package,
  Palette,
  Plus,
  Search,
  Sparkles,
  Star,
  Tag,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import type {
  CategoryItem,
  Product,
  ProductColor,
  SpecialVariantOption,
} from '../types/store';
import { BANNER_GALLERY_PRESETS } from '../utils/appearance';
import {
  compressImageFileToDataUrl,
  filterProductsForAdmin,
  generateProductSku,
} from '../utils/adminHelpers';
import {
  calculateProductDiscount,
  formatToman,
  toPersianDigits,
} from '../utils/pricing';
import { ProductCard } from './ProductCard';

interface AdminProductStudioProps {
  products: Product[];
  categories: CategoryItem[];
  lowStockThreshold?: number;
  onCreate: (payload: Partial<Product>) => Promise<void>;
  onUpdate: (id: string, payload: Partial<Product>) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

type EditorTab = 'basic' | 'media' | 'variants' | 'specs' | 'seo';

const PRESET_COLORS: { name: string; hex: string }[] = [
  { name: 'مشکی مات', hex: '#1e293b' },
  { name: 'سفید صدفی', hex: '#f8fafc' },
  { name: 'آبی تیتانیوم', hex: '#1d4ed8' },
  { name: 'نقره‌ای', hex: '#cbd5e1' },
  { name: 'طلایی صحرایی', hex: '#d97706' },
  { name: 'بنفش عمیق', hex: '#7c3aed' },
  { name: 'سبز جنگلی', hex: '#047857' },
  { name: 'قرمز یاقوتی', hex: '#dc2626' },
];

function createBlankDraft(defaultCategory: string): Partial<Product> {
  return {
    title: '',
    sku: generateProductSku('AVA', defaultCategory),
    category: defaultCategory,
    brand: 'JBL',
    warranty: '۱۸ ماه گارانتی شرکتی و ضمانت اصالت آواتک',
    badgeText: '',
    originalPrice: 8_900_000,
    discountPercent: 10,
    stock: 10,
    weightGrams: 350,
    published: true,
    shortDescription: '',
    shortReview: '',
    fullDescription: '',
    shortFeatures: ['ضمانت اصالت و سلامت فیزیکی کالا', 'ارسال سریع به سراسر کشور'],
    keySpecs: [
      { label: 'اقلام همراه', value: 'کابل شارژ اورجینال و دفترچه راهنما' },
    ],
    images: [],
    extraImages: [],
    showColors: true,
    colors: [
      { id: 'c-black', name: 'مشکی', hex: '#1e293b' },
      { id: 'c-blue', name: 'آبی', hex: '#1d4ed8' },
    ],
    showSpecialVariant: false,
    specialVariantLabel: 'ظرفیت / نسخه',
    specialVariants: [],
    tags: [],
    seoTitle: '',
    seoDescription: '',
    featuredOnHome: true,
    isDiscountedShowcase: true,
  };
}

export function AdminProductStudio({
  products,
  categories,
  lowStockThreshold = 3,
  onCreate,
  onUpdate,
  onDelete,
}: AdminProductStudioProps) {
  const defaultCategory = categories[0]?.id || 'audio';
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [stockFilter, setStockFilter] = useState<'all' | 'in-stock' | 'low-stock' | 'out-of-stock'>('all');
  const [discountFilter, setDiscountFilter] = useState<'all' | 'discounted' | 'no-discount'>('all');

  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editorTab, setEditorTab] = useState<EditorTab>('basic');
  const [draft, setDraft] = useState<Partial<Product>>(() => createBlankDraft(defaultCategory));

  // Aux inputs inside editor tabs
  const [newImageUrl, setNewImageUrl] = useState('');
  const [showStudioGallery, setShowStudioGallery] = useState(false);
  const [newColorName, setNewColorName] = useState('');
  const [newColorHex, setNewColorHex] = useState('#2563eb');
  const [newVariantLabel, setNewVariantLabel] = useState('');
  const [newVariantDelta, setNewVariantDelta] = useState(0);
  const [newFeature, setNewFeature] = useState('');
  const [newSpecLabel, setNewSpecLabel] = useState('');
  const [newSpecValue, setNewSpecValue] = useState('');
  const [newTag, setNewTag] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [uploadError, setUploadError] = useState('');

  const categoryNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    categories.forEach((c) => {
      map[c.id] = c.name;
    });
    return map;
  }, [categories]);

  const filteredProducts = useMemo(
    () =>
      filterProductsForAdmin(products, {
        query: search,
        category: catFilter,
        stockFilter,
        discountFilter,
        lowStockThreshold,
      }),
    [products, search, catFilter, stockFilter, discountFilter, lowStockThreshold]
  );

  const stats = useMemo(() => {
    const total = products.length;
    const lowStock = products.filter((p) => p.stock > 0 && p.stock <= lowStockThreshold).length;
    const outOfStock = products.filter((p) => p.stock <= 0).length;
    const discounted = products.filter((p) => p.discountPercent > 0).length;
    return { total, lowStock, outOfStock, discounted };
  }, [products, lowStockThreshold]);

  const openNewProduct = () => {
    setEditingId(null);
    setDraft(createBlankDraft(defaultCategory));
    setEditorTab('basic');
    setIsEditorOpen(true);
    setUploadError('');
  };

  const openEditProduct = (p: Product) => {
    setEditingId(p.id);
    setDraft({
      ...structuredClone(p),
      sku: p.sku || generateProductSku(p.brand, p.category),
      warranty: p.warranty || '',
      badgeText: p.badgeText || '',
      published: p.published !== false,
      tags: p.tags ?? [],
      seoTitle: p.seoTitle || '',
      seoDescription: p.seoDescription || '',
    });
    setEditorTab('basic');
    setIsEditorOpen(true);
    setUploadError('');
  };

  const handleDuplicate = async (p: Product) => {
    setSubmitting(true);
    try {
      const { id: _id, createdAt: _createdAt, ...rest } = p;
      await onCreate({
        ...rest,
        title: `${p.title} (کپی)`,
        sku: generateProductSku(p.brand, p.category),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickStockDelta = async (p: Product, delta: number) => {
    const nextStock = Math.max(0, p.stock + delta);
    await onUpdate(p.id, { stock: nextStock });
  };

  const handleImageFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    setUploadError('');
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setUploadError('فقط فرمت‌های تصویری PNG، JPG یا WebP پشتیبانی می‌شوند.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setUploadError('حجم فایل انتخاب‌شده نباید بیشتر از ۸ مگابایت باشد.');
      return;
    }
    try {
      const compressedDataUrl = await compressImageFileToDataUrl(file, 1600, 0.8);
      setDraft((prev) => ({
        ...prev,
        images: [...(prev.images ?? []), compressedDataUrl],
      }));
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'خطا در بهینه‌سازی تصویر.');
    }
  };

  const handleAddImageUrl = () => {
    const trimmed = newImageUrl.trim();
    if (!trimmed) return;
    setDraft((prev) => ({
      ...prev,
      images: [...(prev.images ?? []), trimmed],
    }));
    setNewImageUrl('');
  };

  const handleSetMainImage = (idx: number) => {
    setDraft((prev) => {
      const imgs = [...(prev.images ?? [])];
      if (idx <= 0 || idx >= imgs.length) return prev;
      const [chosen] = imgs.splice(idx, 1);
      imgs.unshift(chosen);
      return { ...prev, images: imgs };
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!draft.title || draft.title.trim().length < 2) return;
    setSubmitting(true);
    try {
      const payload: Partial<Product> = {
        ...draft,
        title: draft.title.trim(),
        brand: (draft.brand || 'AvaTech').trim(),
        originalPrice: Math.max(0, Math.round(Number(draft.originalPrice) || 0)),
        discountPercent: Math.min(90, Math.max(0, Math.round(Number(draft.discountPercent) || 0))),
        stock: Math.max(0, Math.round(Number(draft.stock) || 0)),
        images:
          draft.images && draft.images.length > 0
            ? draft.images
            : [products[0]?.images[0] || BANNER_GALLERY_PRESETS[0].url],
      };

      if (editingId) {
        await onUpdate(editingId, payload);
      } else {
        await onCreate(payload);
      }
      setIsEditorOpen(false);
      setEditingId(null);
    } finally {
      setSubmitting(false);
    }
  };

  // Live preview object for ProductCard + Pricing breakdown
  const previewProduct = useMemo<Product>(() => {
    const fallbackImg = products[0]?.images[0] || BANNER_GALLERY_PRESETS[0].url;
    return {
      id: editingId || 'preview-product',
      sku: draft.sku,
      title: draft.title?.trim() || 'عنوان محصول جدید شما',
      category: draft.category || defaultCategory,
      brand: draft.brand || 'AvaTech',
      warranty: draft.warranty,
      badgeText: draft.badgeText,
      originalPrice: Math.max(0, Number(draft.originalPrice) || 0),
      discountPercent: Math.min(90, Math.max(0, Number(draft.discountPercent) || 0)),
      shortDescription: draft.shortDescription || '',
      fullDescription: draft.fullDescription || '',
      shortReview: draft.shortReview || '',
      shortFeatures: draft.shortFeatures || [],
      keySpecs: draft.keySpecs || [],
      images: draft.images && draft.images.length > 0 ? draft.images : [fallbackImg],
      extraImages: draft.extraImages || [],
      showColors: draft.showColors !== false,
      colors: draft.colors || [],
      showSpecialVariant: Boolean(draft.showSpecialVariant),
      specialVariantLabel: draft.specialVariantLabel || 'نسخه',
      specialVariants: draft.specialVariants || [],
      stock: Number(draft.stock) || 0,
      published: draft.published !== false,
      featuredOnHome: Boolean(draft.featuredOnHome),
      isDiscountedShowcase: Boolean(draft.isDiscountedShowcase),
      createdAt: new Date().toISOString(),
    };
  }, [draft, editingId, defaultCategory, products]);

  const livePricing = calculateProductDiscount(
    previewProduct.originalPrice,
    previewProduct.discountPercent
  );
  const liveInstallment = Math.ceil(previewProduct.originalPrice / 4);

  const EDITOR_TABS: { id: EditorTab; label: string; icon: typeof Package }[] = [
    { id: 'basic', label: 'اطلاعات پایه و قیمت', icon: Tag },
    { id: 'media', label: 'گالری تصاویر', icon: ImageIcon },
    { id: 'variants', label: 'رنگ‌ها و ویژگی‌ها', icon: Palette },
    { id: 'specs', label: 'توضیحات و مشخصات فنی', icon: FileText },
    { id: 'seo', label: 'سئو و نمایش', icon: Sparkles },
  ];

  return (
    <div className="space-y-5" data-testid="admin-product-studio">
      {/* Header + Quick KPIs */}
      <div className="liquid-glass rounded-[26px] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-extrabold text-slate-950 flex items-center gap-2">
            <Package className="h-5 w-5 text-indigo-700" />
            <span>استودیو مدیریت و افزودن حرفه‌ای محصولات</span>
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            مدیریت کامل کاتالوگ، کد کالا (SKU)، قیمت نقد و اقساط، گالری چندتصویری، رنگ‌ها، تنوع‌ها، مشخصات فنی و سئو
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-bold">
            <span className="px-2.5 py-1.5 rounded-xl bg-white border border-indigo-100 text-slate-700">
              کل کالاها: {toPersianDigits(stats.total)}
            </span>
            <span className="px-2.5 py-1.5 rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-800">
              تخفیف‌دار: {toPersianDigits(stats.discounted)}
            </span>
            {stats.lowStock > 0 && (
              <span className="px-2.5 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800">
                کم‌موجودی: {toPersianDigits(stats.lowStock)}
              </span>
            )}
            {stats.outOfStock > 0 && (
              <span className="px-2.5 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700">
                ناموجود: {toPersianDigits(stats.outOfStock)}
              </span>
            )}
          </div>

          <button
            type="button"
            data-testid="open-new-product-btn"
            onClick={openNewProduct}
            className="btn-gradient-primary inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-extrabold shadow-xs"
          >
            <Plus className="h-4 w-4" />
            <span>+ افزودن محصول جدید</span>
          </button>
        </div>
      </div>

      {/* ==============================================================
          5-TAB RICH PRODUCT CREATION / EDITING STUDIO + LIVE PREVIEW
         ============================================================== */}
      {isEditorOpen && (
        <form
          onSubmit={handleSubmit}
          data-testid="product-editor-form"
          className="liquid-glass-strong rounded-[28px] p-4 sm:p-6 space-y-5 border-2 border-indigo-200"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-indigo-100 pb-3.5">
            <div>
              <h3 className="text-base sm:text-lg font-extrabold text-slate-950">
                {editingId ? `ویرایش محصول: ${draft.title}` : 'ثبت محصول جدید با تمام قابلیت‌ها'}
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                کارت محصول و محاسبه قیمت نقد/اقساط را به‌صورت زنده در سمت چپ مشاهده کنید.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsEditorOpen(false)}
                className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={submitting}
                data-testid="save-product-submit-btn"
                className="btn-gradient-primary px-5 py-2 rounded-xl text-xs font-extrabold disabled:opacity-50"
              >
                {submitting
                  ? 'در حال ذخیره...'
                  : editingId
                    ? 'ذخیره تغییرات محصول'
                    : 'انتشار و ثبت محصول جدید'}
              </button>
            </div>
          </div>

          {/* 5 Editor Tabs */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {EDITOR_TABS.map((t) => {
              const Icon = t.icon;
              const active = editorTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  data-testid={`product-tab-${t.id}`}
                  onClick={() => setEditorTab(t.id)}
                  className={`flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-extrabold border transition-all ${
                    active
                      ? 'bg-[#0f2356] text-white border-[#0f2356] shadow-xs'
                      : 'bg-white/85 text-slate-700 border-indigo-100 hover:border-indigo-300'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            {/* RIGHT 8 COLS: ACTIVE TAB FIELDS */}
            <div className="xl:col-span-8 space-y-4">
              {/* TAB 1: BASIC INFO & SMART PRICING */}
              {editorTab === 'basic' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="sm:col-span-2 space-y-1 text-xs">
                      <span className="font-bold text-slate-700">عنوان کامل محصول *</span>
                      <input
                        required
                        data-testid="product-title-input"
                        value={draft.title || ''}
                        onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                        placeholder="مثال: هدفون بلوتوثی سونی مدل WH-1000XM5"
                        className="w-full rounded-xl border border-indigo-200 bg-white px-3.5 py-2.5 text-sm font-bold"
                      />
                    </label>

                    <label className="space-y-1 text-xs">
                      <span className="font-bold text-slate-700">دسته‌بندی محصول</span>
                      <select
                        value={draft.category || defaultCategory}
                        onChange={(e) => setDraft({ ...draft, category: e.target.value })}
                        className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2.5 text-xs font-bold"
                      >
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="space-y-1 text-xs">
                      <span className="font-bold text-slate-700">برند سازنده</span>
                      <input
                        value={draft.brand || ''}
                        onChange={(e) => setDraft({ ...draft, brand: e.target.value })}
                        placeholder="JBL / Apple / Samsung / Baseus"
                        className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2.5 text-xs font-bold"
                      />
                    </label>

                    <div className="space-y-1 text-xs">
                      <span className="font-bold text-slate-700 block">کد کالا / شناسه انبار (SKU)</span>
                      <div className="flex gap-1.5">
                        <input
                          dir="ltr"
                          value={draft.sku || ''}
                          onChange={(e) => setDraft({ ...draft, sku: e.target.value })}
                          className="flex-1 rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-mono text-left"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              sku: generateProductSku(prev.brand || 'AVA', prev.category || 'GEN'),
                            }))
                          }
                          title="ساخت کد خودکار"
                          className="px-2.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 flex items-center gap-1 text-[11px] font-bold"
                        >
                          <Wand2 className="h-3.5 w-3.5" />
                          <span>خودکار</span>
                        </button>
                      </div>
                    </div>

                    <label className="space-y-1 text-xs">
                      <span className="font-bold text-slate-700">نشان ویژه روی کارت (اختیاری)</span>
                      <input
                        value={draft.badgeText || ''}
                        onChange={(e) => setDraft({ ...draft, badgeText: e.target.value })}
                        placeholder="مثلاً: پرفروش / جدید / اورجینال"
                        className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs"
                      />
                    </label>
                  </div>

                  {/* Pricing & Inventory Card */}
                  <div className="rounded-2xl bg-white/90 border border-indigo-100 p-4 space-y-3">
                    <div className="text-xs font-extrabold text-indigo-950">
                      قیمت‌گذاری هوشمند، تخفیف نقدی و موجودی انبار
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <label className="space-y-1 text-xs">
                        <span className="font-bold text-slate-700">قیمت پایه (تومان)</span>
                        <input
                          type="number"
                          min={0}
                          step={10000}
                          value={draft.originalPrice ?? 0}
                          onChange={(e) =>
                            setDraft({ ...draft, originalPrice: Number(e.target.value) })
                          }
                          className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-black tabular-nums"
                        />
                      </label>
                      <label className="space-y-1 text-xs">
                        <span className="font-bold text-slate-700">درصد تخفیف نقدی (٪)</span>
                        <input
                          type="number"
                          min={0}
                          max={90}
                          value={draft.discountPercent ?? 0}
                          onChange={(e) =>
                            setDraft({ ...draft, discountPercent: Number(e.target.value) })
                          }
                          className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-black tabular-nums"
                        />
                      </label>
                      <label className="space-y-1 text-xs">
                        <span className="font-bold text-slate-700">موجودی انبار (عدد)</span>
                        <input
                          type="number"
                          min={0}
                          value={draft.stock ?? 0}
                          onChange={(e) => setDraft({ ...draft, stock: Number(e.target.value) })}
                          className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-black tabular-nums"
                        />
                      </label>
                      <label className="space-y-1 text-xs">
                        <span className="font-bold text-slate-700">وزن بسته‌بندی (گرم)</span>
                        <input
                          type="number"
                          min={0}
                          value={draft.weightGrams ?? 0}
                          onChange={(e) =>
                            setDraft({ ...draft, weightGrams: Number(e.target.value) })
                          }
                          className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs tabular-nums"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <label className="space-y-1 text-xs">
                        <span className="font-bold text-slate-700">گارانتی و ضمانت کالا</span>
                        <input
                          value={draft.warranty || ''}
                          onChange={(e) => setDraft({ ...draft, warranty: e.target.value })}
                          placeholder="مثلاً: ۱۸ ماه گارانتی رسمی شرکتی"
                          className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs"
                        />
                      </label>

                      <div className="flex items-end pb-1">
                        <label className="flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer bg-emerald-50/80 border border-emerald-200 px-3.5 py-2 rounded-xl w-full">
                          <input
                            type="checkbox"
                            checked={draft.published !== false}
                            onChange={(e) => setDraft({ ...draft, published: e.target.checked })}
                            className="accent-emerald-600 h-4 w-4"
                          />
                          <span>انتشار عمومی در فروشگاه (در صورت برداشتن، پیش‌نویس مخفی می‌ماند)</span>
                        </label>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: MULTI-IMAGE GALLERY */}
              {editorTab === 'media' && (
                <div className="space-y-4 rounded-2xl bg-white/90 border border-indigo-100 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-extrabold text-slate-900">
                        گالری تصاویر محصول ({toPersianDigits((draft.images ?? []).length)} تصویر)
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        اولین تصویر به‌عنوان کاور اصلی محصول نمایش داده می‌شود. می‌توانید چند عکس آپلود کنید یا از لینک و گالری انتخاب نمایید.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer">
                        <Upload className="h-3.5 w-3.5" />
                        <span>آپلود از دستگاه</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={handleImageFileUpload}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => setShowStudioGallery((v) => !v)}
                        className="px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-xs font-bold border border-indigo-200"
                      >
                        گالری آماده فروشگاه
                      </button>
                    </div>
                  </div>

                  {uploadError && (
                    <div className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                      {uploadError}
                    </div>
                  )}

                  <div className="flex gap-2">
                    <input
                      dir="ltr"
                      value={newImageUrl}
                      onChange={(e) => setNewImageUrl(e.target.value)}
                      placeholder="لینک تصویر جدید (https://... یا /assets/...)"
                      className="flex-1 rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs text-left"
                    />
                    <button
                      type="button"
                      onClick={handleAddImageUrl}
                      className="px-4 py-2 rounded-xl bg-[#0f2356] text-white text-xs font-bold"
                    >
                      افزودن لینک
                    </button>
                  </div>

                  {showStudioGallery && (
                    <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 p-3 rounded-2xl bg-indigo-50/70 border border-indigo-200">
                      {BANNER_GALLERY_PRESETS.map((preset) => (
                        <button
                          key={preset.url}
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              images: [...(prev.images ?? []), preset.url],
                            }))
                          }
                          className="rounded-xl overflow-hidden bg-white border border-indigo-100 hover:border-indigo-500 text-right"
                        >
                          <img
                            src={preset.url}
                            alt={preset.label}
                            className="h-16 w-full object-cover"
                          />
                          <div className="p-1 text-[10px] font-bold truncate">{preset.label}</div>
                        </button>
                      ))}
                    </div>
                  )}

                  {(draft.images ?? []).length === 0 ? (
                    <div className="rounded-2xl border-2 border-dashed border-slate-200 py-8 text-center text-xs text-slate-500">
                      هنوز تصویری اضافه نشده است. از دکمه «آپلود از دستگاه» یا «لینک تصویر» استفاده کنید.
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {(draft.images ?? []).map((img, idx) => (
                        <div
                          key={`${img.slice(0, 24)}-${idx}`}
                          className={`rounded-2xl border p-2 bg-slate-50 space-y-2 ${
                            idx === 0 ? 'border-indigo-500 ring-2 ring-indigo-200' : 'border-slate-200'
                          }`}
                        >
                          <div className="aspect-square rounded-xl overflow-hidden bg-white">
                            <img
                              src={img}
                              alt={`تصویر ${idx + 1}`}
                              className="h-full w-full object-contain p-1"
                            />
                          </div>
                          <div className="flex items-center justify-between gap-1">
                            {idx === 0 ? (
                              <span className="text-[10px] font-extrabold text-indigo-700 flex items-center gap-0.5">
                                <Star className="h-3 w-3 fill-indigo-600" />
                                کاور اصلی
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleSetMainImage(idx)}
                                className="text-[10px] font-bold text-slate-600 hover:text-indigo-700"
                              >
                                تنظیم کاور
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setDraft((prev) => ({
                                  ...prev,
                                  images: (prev.images ?? []).filter((_, i) => i !== idx),
                                }))
                              }
                              className="text-rose-600 hover:bg-rose-50 p-1 rounded-lg"
                              aria-label="حذف تصویر"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: COLORS & DYNAMIC VARIANTS */}
              {editorTab === 'variants' && (
                <div className="space-y-4">
                  {/* Colors Section */}
                  <div className="rounded-2xl bg-white/90 border border-indigo-100 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-extrabold text-slate-900">رنگ‌بندی محصول</h4>
                        <p className="text-[11px] text-slate-500">
                          رنگ‌های قابل انتخاب برای خریدار روی صفحه محصول و کارت
                        </p>
                      </div>
                      <label className="flex items-center gap-1.5 text-xs font-bold text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draft.showColors !== false}
                          onChange={(e) => setDraft({ ...draft, showColors: e.target.checked })}
                          className="accent-indigo-600"
                        />
                        <span>نمایش انتخابگر رنگ</span>
                      </label>
                    </div>

                    {/* Quick Preset Color Chips */}
                    <div className="flex flex-wrap gap-1.5">
                      {PRESET_COLORS.map((preset) => (
                        <button
                          key={preset.name}
                          type="button"
                          onClick={() => {
                            const exists = (draft.colors ?? []).some((c) => c.name === preset.name);
                            if (exists) return;
                            setDraft((prev) => ({
                              ...prev,
                              colors: [
                                ...(prev.colors ?? []),
                                { id: `c-${Date.now()}-${Math.random()}`, ...preset },
                              ],
                            }));
                          }}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-50 hover:bg-indigo-50 border border-slate-200 text-[11px] font-bold text-slate-700"
                        >
                          <span
                            className="h-3 w-3 rounded-full border border-slate-300"
                            style={{ backgroundColor: preset.hex }}
                          />
                          <span>+ {preset.name}</span>
                        </button>
                      ))}
                    </div>

                    {/* Custom Color Add */}
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        value={newColorName}
                        onChange={(e) => setNewColorName(e.target.value)}
                        placeholder="نام رنگ دلخواه (مثلاً: سبز تیتانیوم)"
                        className="flex-1 min-w-[160px] rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs"
                      />
                      <input
                        type="color"
                        value={newColorHex}
                        onChange={(e) => setNewColorHex(e.target.value)}
                        className="h-9 w-12 rounded-xl border border-indigo-200 cursor-pointer"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newColorName.trim()) return;
                          const item: ProductColor = {
                            id: `col-${Date.now()}`,
                            name: newColorName.trim(),
                            hex: newColorHex,
                          };
                          setDraft((prev) => ({
                            ...prev,
                            colors: [...(prev.colors ?? []), item],
                          }));
                          setNewColorName('');
                        }}
                        className="px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold"
                      >
                        افزودن رنگ
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {(draft.colors ?? []).map((c) => (
                        <span
                          key={c.id}
                          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-indigo-50/70 border border-indigo-200 text-xs font-bold text-slate-800"
                        >
                          <span
                            className="h-4 w-4 rounded-full border border-white shadow-xs"
                            style={{ backgroundColor: c.hex }}
                          />
                          <span>{c.name}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setDraft((prev) => ({
                                ...prev,
                                colors: (prev.colors ?? []).filter((x) => x.id !== c.id),
                              }))
                            }
                            className="text-rose-500 hover:text-rose-700"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Special Variants (Storage / Size / Edition) */}
                  <div className="rounded-2xl bg-white/90 border border-indigo-100 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-extrabold text-slate-900">
                          ویژگی انتخابی ویژه (حافظه، سایز، نسخه، ظرفیت)
                        </h4>
                        <p className="text-[11px] text-slate-500">
                          قابلیت تعیین اختلاف قیمت مجزا برای هر گزینه (مثلاً ۲۵۶ گیگابایت + ۴,۰۰۰,۰۰۰ تومان)
                        </p>
                      </div>
                      <label className="flex items-center gap-1.5 text-xs font-bold text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(draft.showSpecialVariant)}
                          onChange={(e) =>
                            setDraft({ ...draft, showSpecialVariant: e.target.checked })
                          }
                          className="accent-indigo-600"
                        />
                        <span>فعال‌سازی ویژگی انتخابی</span>
                      </label>
                    </div>

                    <label className="block space-y-1 text-xs">
                      <span className="font-bold text-slate-700">عنوان ویژگی (مثلاً: ظرفیت حافظه / نسخه گارانتی)</span>
                      <input
                        value={draft.specialVariantLabel || ''}
                        onChange={(e) =>
                          setDraft({ ...draft, specialVariantLabel: e.target.value })
                        }
                        className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-bold"
                      />
                    </label>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        value={newVariantLabel}
                        onChange={(e) => setNewVariantLabel(e.target.value)}
                        placeholder="عنوان گزینه (مثلاً: ۵۱۲ گیگابایت)"
                        className="rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs"
                      />
                      <input
                        type="number"
                        step={50000}
                        value={newVariantDelta}
                        onChange={(e) => setNewVariantDelta(Number(e.target.value))}
                        placeholder="اختلاف قیمت (تومان)"
                        className="rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newVariantLabel.trim()) return;
                          const opt: SpecialVariantOption = {
                            id: `var-${Date.now()}`,
                            label: newVariantLabel.trim(),
                            priceDelta: Math.round(Number(newVariantDelta) || 0),
                          };
                          setDraft((prev) => ({
                            ...prev,
                            showSpecialVariant: true,
                            specialVariants: [...(prev.specialVariants ?? []), opt],
                          }));
                          setNewVariantLabel('');
                          setNewVariantDelta(0);
                        }}
                        className="px-3 py-2 rounded-xl bg-[#0f2356] text-white text-xs font-bold"
                      >
                        + افزودن گزینه
                      </button>
                    </div>

                    {(draft.specialVariants ?? []).length > 0 && (
                      <div className="space-y-1.5">
                        {(draft.specialVariants ?? []).map((v) => (
                          <div
                            key={v.id}
                            className="flex items-center justify-between rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs"
                          >
                            <span className="font-bold text-slate-900">{v.label}</span>
                            <div className="flex items-center gap-3">
                              <span className="text-indigo-700 font-bold tabular-nums">
                                {v.priceDelta === 0
                                  ? 'قیمت پایه'
                                  : `${v.priceDelta > 0 ? '+' : ''}${formatToman(v.priceDelta)}`}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setDraft((prev) => ({
                                    ...prev,
                                    specialVariants: (prev.specialVariants ?? []).filter(
                                      (x) => x.id !== v.id
                                    ),
                                  }))
                                }
                                className="text-rose-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 4: DESCRIPTIONS, KEY FEATURES & TECH SPECS */}
              {editorTab === 'specs' && (
                <div className="space-y-4">
                  <div className="rounded-2xl bg-white/90 border border-indigo-100 p-4 space-y-3">
                    <label className="block space-y-1 text-xs">
                      <span className="font-bold text-slate-700">توضیح کوتاه (معرفی یک‌خطی بالای صفحه محصول)</span>
                      <input
                        value={draft.shortDescription || ''}
                        onChange={(e) => setDraft({ ...draft, shortDescription: e.target.value })}
                        className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs"
                      />
                    </label>
                    <label className="block space-y-1 text-xs">
                      <span className="font-bold text-slate-700">نقد و بررسی کوتاه تخصصی</span>
                      <textarea
                        rows={2}
                        value={draft.shortReview || ''}
                        onChange={(e) => setDraft({ ...draft, shortReview: e.target.value })}
                        className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs leading-6"
                      />
                    </label>
                    <label className="block space-y-1 text-xs">
                      <span className="font-bold text-slate-700">توضیحات کامل و جامع محصول</span>
                      <textarea
                        rows={4}
                        value={draft.fullDescription || ''}
                        onChange={(e) => setDraft({ ...draft, fullDescription: e.target.value })}
                        className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs leading-6"
                      />
                    </label>
                  </div>

                  {/* Key Highlights Bullets */}
                  <div className="rounded-2xl bg-white/90 border border-indigo-100 p-4 space-y-3">
                    <h4 className="text-xs font-extrabold text-slate-900">ویژگی‌های برجسته (بولت‌پوینت‌ها)</h4>
                    <div className="flex gap-2">
                      <input
                        value={newFeature}
                        onChange={(e) => setNewFeature(e.target.value)}
                        placeholder="مثلاً: مقاومت کامل در برابر آب با استاندارد IP67"
                        className="flex-1 rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newFeature.trim()) return;
                          setDraft((prev) => ({
                            ...prev,
                            shortFeatures: [...(prev.shortFeatures ?? []), newFeature.trim()],
                          }));
                          setNewFeature('');
                        }}
                        className="px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold"
                      >
                        افزودن
                      </button>
                    </div>
                    <div className="space-y-1.5">
                      {(draft.shortFeatures ?? []).map((feat, idx) => (
                        <div
                          key={`${feat}-${idx}`}
                          className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs"
                        >
                          <span className="font-semibold text-slate-800">{feat}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setDraft((prev) => ({
                                ...prev,
                                shortFeatures: (prev.shortFeatures ?? []).filter((_, i) => i !== idx),
                              }))
                            }
                            className="text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Technical Specs Table */}
                  <div className="rounded-2xl bg-white/90 border border-indigo-100 p-4 space-y-3">
                    <h4 className="text-xs font-extrabold text-slate-900">جدول مشخصات فنی</h4>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        value={newSpecLabel}
                        onChange={(e) => setNewSpecLabel(e.target.value)}
                        placeholder="عنوان مشخصه (مثلاً: نسخه بلوتوث)"
                        className="rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs"
                      />
                      <input
                        value={newSpecValue}
                        onChange={(e) => setNewSpecValue(e.target.value)}
                        placeholder="مقدار (مثلاً: 5.4 کم‌مصرف)"
                        className="rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newSpecLabel.trim() || !newSpecValue.trim()) return;
                          setDraft((prev) => ({
                            ...prev,
                            keySpecs: [
                              ...(prev.keySpecs ?? []),
                              { label: newSpecLabel.trim(), value: newSpecValue.trim() },
                            ],
                          }));
                          setNewSpecLabel('');
                          setNewSpecValue('');
                        }}
                        className="px-3 py-2 rounded-xl bg-[#0f2356] text-white text-xs font-bold"
                      >
                        + افزودن سطر فنی
                      </button>
                    </div>
                    <div className="space-y-1.5">
                      {(draft.keySpecs ?? []).map((spec, idx) => (
                        <div
                          key={`${spec.label}-${idx}`}
                          className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs"
                        >
                          <div>
                            <span className="font-extrabold text-slate-900">{spec.label}: </span>
                            <span className="text-slate-700">{spec.value}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setDraft((prev) => ({
                                ...prev,
                                keySpecs: (prev.keySpecs ?? []).filter((_, i) => i !== idx),
                              }))
                            }
                            className="text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 5: SEO & PLACEMENT */}
              {editorTab === 'seo' && (
                <div className="rounded-2xl bg-white/90 border border-indigo-100 p-4 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="flex items-center gap-2 rounded-xl bg-indigo-50/70 border border-indigo-100 p-3 text-xs font-bold text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(draft.featuredOnHome)}
                        onChange={(e) => setDraft({ ...draft, featuredOnHome: e.target.checked })}
                        className="accent-indigo-600 h-4 w-4"
                      />
                      <span>نمایش ویژه در صفحه اصلی (منتخب‌ها)</span>
                    </label>
                    <label className="flex items-center gap-2 rounded-xl bg-indigo-50/70 border border-indigo-100 p-3 text-xs font-bold text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft.isDiscountedShowcase !== false}
                        onChange={(e) =>
                          setDraft({ ...draft, isDiscountedShowcase: e.target.checked })
                        }
                        className="accent-indigo-600 h-4 w-4"
                      />
                      <span>نمایش در قفسه «پیشنهاد شگفت‌انگیز» (در صورت داشتن تخفیف)</span>
                    </label>
                  </div>

                  {/* Tags */}
                  <div className="space-y-2">
                    <span className="text-xs font-bold text-slate-700 block">برچسب‌ها (تگ‌های جستجو)</span>
                    <div className="flex gap-2">
                      <input
                        value={newTag}
                        onChange={(e) => setNewTag(e.target.value)}
                        placeholder="مثلاً: ضدآب، گیمینگ، فست‌شارژ"
                        className="flex-1 rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newTag.trim()) return;
                          setDraft((prev) => ({
                            ...prev,
                            tags: Array.from(new Set([...(prev.tags ?? []), newTag.trim()])),
                          }));
                          setNewTag('');
                        }}
                        className="px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold"
                      >
                        افزودن تگ
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(draft.tags ?? []).map((tag) => (
                        <span
                          key={tag}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-800 text-[11px] font-bold"
                        >
                          #{tag}
                          <button
                            type="button"
                            onClick={() =>
                              setDraft((prev) => ({
                                ...prev,
                                tags: (prev.tags ?? []).filter((t) => t !== tag),
                              }))
                            }
                            className="text-rose-500"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* SEO Meta */}
                  <div className="space-y-3 pt-2 border-t border-slate-100">
                    <label className="block space-y-1 text-xs">
                      <span className="font-bold text-slate-700">عنوان سئو (Meta Title)</span>
                      <input
                        value={draft.seoTitle || ''}
                        onChange={(e) => setDraft({ ...draft, seoTitle: e.target.value })}
                        placeholder={draft.title || 'خرید آنلاین با گارانتی اصالت از آواتک'}
                        className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs"
                      />
                    </label>
                    <label className="block space-y-1 text-xs">
                      <span className="font-bold text-slate-700">توضیحات سئو برای گوگل (Meta Description)</span>
                      <textarea
                        rows={2}
                        value={draft.seoDescription || ''}
                        onChange={(e) => setDraft({ ...draft, seoDescription: e.target.value })}
                        placeholder="توضیح کوتاه جهت نمایش در نتایج جستجوی گوگل..."
                        className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs"
                      />
                    </label>
                  </div>
                </div>
              )}

              {/* Prev/Next Tab Nav */}
              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  disabled={editorTab === 'basic'}
                  onClick={() => {
                    const order: EditorTab[] = ['basic', 'media', 'variants', 'specs', 'seo'];
                    const idx = order.indexOf(editorTab);
                    if (idx > 0) setEditorTab(order[idx - 1]);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 disabled:opacity-40"
                >
                  <ArrowRight className="h-3.5 w-3.5" />
                  <span>تب قبلی</span>
                </button>
                <button
                  type="button"
                  disabled={editorTab === 'seo'}
                  onClick={() => {
                    const order: EditorTab[] = ['basic', 'media', 'variants', 'specs', 'seo'];
                    const idx = order.indexOf(editorTab);
                    if (idx < order.length - 1) setEditorTab(order[idx + 1]);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-50 border border-indigo-200 text-xs font-bold text-indigo-800 disabled:opacity-40"
                >
                  <span>تب بعدی</span>
                  <ArrowLeft className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* LEFT 4 COLS: LIVE PRODUCT CARD & SMART PRICING CALCULATOR */}
            <aside className="xl:col-span-4 space-y-3">
              <div className="rounded-[24px] bg-white/85 border border-indigo-100 p-4 space-y-3">
                <div className="text-xs font-extrabold text-indigo-950 flex items-center justify-between">
                  <span>پیش‌نمایش زنده کارت محصول</span>
                  <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                    بروزرسانی لحظه‌ای
                  </span>
                </div>
                <div className="max-w-[260px] mx-auto pointer-events-none">
                  <ProductCard
                    product={previewProduct}
                    onSelect={() => {}}
                    categoryLabels={categoryNameMap}
                  />
                </div>
              </div>

              <div className="rounded-[24px] bg-[#0f2356] text-white p-4 space-y-2.5 text-xs">
                <div className="font-extrabold text-indigo-200 flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  <span>محاسبه‌گر هوشمند قیمت نهایی</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-white/75">قیمت پایه:</span>
                  <span className="font-bold tabular-nums">{formatToman(previewProduct.originalPrice)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-white/75">تخفیف نقدی ({toPersianDigits(previewProduct.discountPercent)}٪):</span>
                  <span className="font-bold text-emerald-300 tabular-nums">
                    - {formatToman(livePricing.discountAmount)}
                  </span>
                </div>
                <div className="flex items-center justify-between border-t border-white/15 pt-2">
                  <span className="font-extrabold">قیمت فروش نقدی:</span>
                  <span className="font-black text-sm text-white tabular-nums">
                    {formatToman(livePricing.discountedPrice)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px] bg-white/10 rounded-xl px-2.5 py-2">
                  <span className="text-indigo-200">قسطی اسنپ‌پی (۴ قسط):</span>
                  <span className="font-extrabold tabular-nums">
                    هر قسط {formatToman(liveInstallment)}
                  </span>
                </div>
              </div>
            </aside>
          </div>
        </form>
      )}

      {/* ==============================================================
          SEARCH & MULTI-FILTER BAR + PRODUCT CATALOG LIST
         ============================================================== */}
      <div className="liquid-glass rounded-[24px] p-3.5 sm:p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="relative">
          <Search className="h-4 w-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="جستجو در نام، برند یا SKU..."
            className="w-full rounded-xl border border-indigo-100 bg-white pr-9 pl-3 py-2 text-xs"
          />
        </div>

        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="rounded-xl border border-indigo-100 bg-white px-3 py-2 text-xs font-bold"
        >
          <option value="all">همه دسته‌بندی‌ها</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <select
          value={stockFilter}
          onChange={(e) => setStockFilter(e.target.value as typeof stockFilter)}
          className="rounded-xl border border-indigo-100 bg-white px-3 py-2 text-xs font-bold"
        >
          <option value="all">همه وضعیت‌های موجودی</option>
          <option value="in-stock">موجود در انبار</option>
          <option value="low-stock">کم‌موجودی (هشدار)</option>
          <option value="out-of-stock">ناموجود</option>
        </select>

        <select
          value={discountFilter}
          onChange={(e) => setDiscountFilter(e.target.value as typeof discountFilter)}
          className="rounded-xl border border-indigo-100 bg-white px-3 py-2 text-xs font-bold"
        >
          <option value="all">همه وضعیت‌های تخفیف</option>
          <option value="discounted">فقط کالاهای تخفیف‌دار</option>
          <option value="no-discount">بدون تخفیف</option>
        </select>
      </div>

      {/* Product Rows */}
      <div className="grid grid-cols-1 gap-3">
        {filteredProducts.length === 0 ? (
          <div className="liquid-glass rounded-[24px] p-8 text-center text-sm text-slate-500">
            هیچ محصولی مطابق فیلتر انتخاب‌شده یافت نشد.
          </div>
        ) : (
          filteredProducts.map((p) => {
            const disc = calculateProductDiscount(p.originalPrice, p.discountPercent);
            const isLow = p.stock > 0 && p.stock <= lowStockThreshold;
            const isOut = p.stock <= 0;
            return (
              <div
                key={p.id}
                data-testid={`admin-product-row-${p.id}`}
                className="liquid-glass rounded-2xl p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={p.images[0]}
                    alt={p.title}
                    className="h-16 w-16 rounded-xl object-contain bg-white border border-indigo-100 p-1 shrink-0"
                  />
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-extrabold text-sm text-slate-950 truncate">
                        {p.title}
                      </span>
                      {p.published === false && (
                        <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 text-[10px] font-bold">
                          پیش‌نویس مخفی
                        </span>
                      )}
                      {p.badgeText && (
                        <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[10px] font-bold">
                          {p.badgeText}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                      <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 font-bold text-indigo-800">
                        {categoryNameMap[p.category] || p.category}
                      </span>
                      <span>برند: {p.brand}</span>
                      {p.sku && (
                        <span className="font-mono text-[10px] bg-slate-100 px-1.5 py-0.5 rounded" dir="ltr">
                          {p.sku}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-black text-[#0f2356] tabular-nums">
                        نقدی: {formatToman(disc.discountedPrice)}
                      </span>
                      {p.discountPercent > 0 && (
                        <span className="text-[11px] text-slate-400 line-through tabular-nums">
                          {formatToman(p.originalPrice)}
                        </span>
                      )}
                      {p.discountPercent > 0 && (
                        <span className="px-1.5 py-0.5 rounded-md bg-blue-600 text-white text-[10px] font-extrabold tabular-nums">
                          {toPersianDigits(p.discountPercent)}٪ تخفیف
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Inline Quick Stock + Actions */}
                <div className="flex flex-wrap items-center gap-2 shrink-0 self-end lg:self-center">
                  <div
                    className={`inline-flex items-center gap-1 rounded-xl border px-2 py-1 text-xs font-extrabold ${
                      isOut
                        ? 'bg-rose-50 border-rose-200 text-rose-700'
                        : isLow
                          ? 'bg-amber-50 border-amber-200 text-amber-800'
                          : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleQuickStockDelta(p, -1)}
                      aria-label="کاهش موجودی"
                      className="h-6 w-6 rounded-lg bg-white/80 hover:bg-white flex items-center justify-center"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="px-1.5 tabular-nums">
                      موجودی: {toPersianDigits(p.stock)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleQuickStockDelta(p, 1)}
                      aria-label="افزایش موجودی"
                      className="h-6 w-6 rounded-lg bg-white/80 hover:bg-white flex items-center justify-center"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => onUpdate(p.id, { published: p.published === false })}
                    title={p.published === false ? 'انتشار در فروشگاه' : 'مخفی کردن از فروشگاه'}
                    className="h-8 w-8 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-indigo-700 flex items-center justify-center"
                  >
                    {p.published === false ? (
                      <EyeOff className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDuplicate(p)}
                    disabled={submitting}
                    title="کپی کردن محصول"
                    className="h-8 w-8 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-indigo-700 flex items-center justify-center"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => openEditProduct(p)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-xs font-extrabold"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>ویرایش</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onDelete(p.id)}
                    aria-label={`حذف ${p.title}`}
                    className="h-8 w-8 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 flex items-center justify-center"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Footer helper count */}
      <div className="text-[11px] text-slate-500 flex items-center gap-1.5 px-1">
        <Layers className="h-3.5 w-3.5" />
        <span>
          نمایش {toPersianDigits(filteredProducts.length)} محصول از {toPersianDigits(products.length)} کالای ثبت‌شده
        </span>
      </div>
    </div>
  );
}

import { useState, type ChangeEvent } from 'react';
import {
  Check,
  Image as ImageIcon,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  CategoryItem,
  CustomBannerSlot,
  CustomBlockData,
  HomeSectionConfig,
  Product,
} from '../types/store';
import {
  BANNER_GALLERY_PRESETS,
  UPLOADED_BANNER_ASSETS,
} from '../utils/appearance';
import { toPersianDigits } from '../utils/pricing';

interface CustomBlockEditorProps {
  section: HomeSectionConfig;
  products: Product[];
  categories: CategoryItem[];
  onUpdate: (updater: (prev: CustomBlockData) => CustomBlockData) => void;
  onClose: () => void;
  onImageFileUpload: (
    e: ChangeEvent<HTMLInputElement>,
    onUrlReady: (dataUrl: string) => void
  ) => void;
}

export function CustomBlockEditor({
  section,
  products,
  categories,
  onUpdate,
  onClose,
  onImageFileUpload,
}: CustomBlockEditorProps) {
  const block = section.customBlock;
  const [galleryTarget, setGalleryTarget] = useState<string | null>(null);

  if (!block) return null;

  const activeCategories = categories.filter((c) => c.active);

  const addBannerSlot = () => {
    const newSlot: CustomBannerSlot = {
      id: `slot-${Date.now()}`,
      title: `بنر جدید ${toPersianDigits((block.banners?.length ?? 0) + 1)}`,
      imageUrl: UPLOADED_BANNER_ASSETS.powerbankWide,
      linkType: 'category',
      targetCategory: activeCategories[0]?.id || 'all',
    };
    onUpdate((prev) => ({
      ...prev,
      banners: [...(prev.banners ?? []), newSlot],
    }));
  };

  return (
    <div
      data-testid={`custom-block-editor-${section.id}`}
      className="rounded-[24px] bg-indigo-50/75 border-2 border-indigo-300 p-4 sm:p-5 space-y-4 shadow-sm"
    >
      <div className="flex items-center justify-between gap-2 border-b border-indigo-200/80 pb-3">
        <div>
          <span className="text-[10px] font-extrabold text-indigo-700 bg-white px-2.5 py-0.5 rounded-full border border-indigo-200">
            ویرایشگر کادر سفارشی
          </span>
          <h4 className="text-sm sm:text-base font-extrabold text-slate-950 mt-1">
            {block.title || section.label}
          </h4>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="h-8 w-8 rounded-xl bg-white hover:bg-indigo-100 text-slate-600 flex items-center justify-center border border-indigo-200"
          aria-label="بستن ویرایشگر کادر"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Common Title & Subtitle */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="space-y-1 text-xs">
          <span className="font-bold text-slate-700">عنوان اصلی کادر</span>
          <input
            value={block.title}
            onChange={(e) => onUpdate((prev) => ({ ...prev, title: e.target.value }))}
            className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-bold"
          />
        </label>

        {block.blockType !== 'banner-grid' && (
          <label className="space-y-1 text-xs">
            <span className="font-bold text-slate-700">زیرعنوان / توضیح کوتاه</span>
            <input
              value={block.subtitle || ''}
              onChange={(e) => onUpdate((prev) => ({ ...prev, subtitle: e.target.value }))}
              className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs"
            />
          </label>
        )}
      </div>

      {/* BANNER-SINGLE CONTROLS */}
      {block.blockType === 'banner-single' && (
        <div className="space-y-3">
          {block.imageUrl && (
            <div className="rounded-2xl overflow-hidden border border-white aspect-[16/5] bg-slate-900">
              <img
                src={block.imageUrl}
                alt={block.title}
                className="h-full w-full object-cover"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 text-xs">
              <span className="font-bold text-slate-700">نوع مقصد کلیک</span>
              <select
                value={block.linkType || 'category'}
                onChange={(e) =>
                  onUpdate((prev) => ({
                    ...prev,
                    linkType: e.target.value as 'category' | 'product',
                    targetProductId:
                      e.target.value === 'product'
                        ? prev.targetProductId || products[0]?.id
                        : prev.targetProductId,
                  }))
                }
                className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-semibold"
              >
                <option value="category">هدایت به دسته‌بندی</option>
                <option value="product">هدایت به یک محصول خاص</option>
              </select>
            </label>

            {(block.linkType || 'category') === 'category' ? (
              <label className="space-y-1 text-xs">
                <span className="font-bold text-slate-700">دسته‌بندی مقصد</span>
                <select
                  value={block.targetCategory || 'all'}
                  onChange={(e) =>
                    onUpdate((prev) => ({ ...prev, targetCategory: e.target.value }))
                  }
                  className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-semibold"
                >
                  <option value="all">همه محصولات فروشگاه</option>
                  {activeCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <label className="space-y-1 text-xs">
                <span className="font-bold text-slate-700">محصول مقصد</span>
                <select
                  value={block.targetProductId || products[0]?.id || ''}
                  onChange={(e) =>
                    onUpdate((prev) => ({ ...prev, targetProductId: e.target.value }))
                  }
                  className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-semibold"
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

          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <input
                dir="ltr"
                value={block.imageUrl || ''}
                onChange={(e) => onUpdate((prev) => ({ ...prev, imageUrl: e.target.value }))}
                placeholder="آدرس تصویر بنر (https:// یا /assets/...)"
                className="flex-1 min-w-[200px] rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs text-left"
              />
              <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-indigo-100 border border-indigo-200 text-indigo-800 text-xs font-bold cursor-pointer">
                <Upload className="h-3.5 w-3.5" />
                <span>آپلود تصویر</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) =>
                    onImageFileUpload(e, (dataUrl) =>
                      onUpdate((prev) => ({ ...prev, imageUrl: dataUrl }))
                    )
                  }
                />
              </label>
              <button
                type="button"
                onClick={() => setGalleryTarget(galleryTarget === 'main' ? null : 'main')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold"
              >
                <ImageIcon className="h-3.5 w-3.5" />
                <span>گالری آماده</span>
              </button>
            </div>

            {galleryTarget === 'main' && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-2.5 rounded-2xl bg-white border border-indigo-200">
                {BANNER_GALLERY_PRESETS.map((preset) => (
                  <button
                    key={preset.url}
                    type="button"
                    onClick={() => {
                      onUpdate((prev) => ({ ...prev, imageUrl: preset.url }));
                      setGalleryTarget(null);
                    }}
                    className={`rounded-xl overflow-hidden border-2 text-right ${
                      block.imageUrl === preset.url ? 'border-indigo-600' : 'border-transparent'
                    }`}
                  >
                    <img
                      src={preset.url}
                      alt={preset.label}
                      className="h-14 w-full object-cover"
                    />
                    <div className="p-1 text-[10px] font-bold text-slate-700 truncate">
                      {preset.label}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* BANNER-GRID CONTROLS */}
      {block.blockType === 'banner-grid' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-700">تعداد بنر در هر ردیف:</span>
              {([2, 3] as const).map((cols) => (
                <button
                  key={cols}
                  type="button"
                  onClick={() => onUpdate((prev) => ({ ...prev, columns: cols }))}
                  className={`px-3 py-1 rounded-lg text-xs font-extrabold border ${
                    (block.columns || 2) === cols
                      ? 'bg-[#0f2356] text-white border-[#0f2356]'
                      : 'bg-white text-slate-700 border-indigo-200'
                  }`}
                >
                  {toPersianDigits(cols)} بنر کنار هم
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={addBannerSlot}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-bold"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>افزودن بنر به این ردیف</span>
            </button>
          </div>

          <div className="space-y-2.5">
            {(block.banners ?? []).map((slot, idx) => (
              <div
                key={slot.id}
                className="rounded-2xl bg-white border border-indigo-200/80 p-3 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-indigo-800">
                    بنر شماره {toPersianDigits(idx + 1)}
                  </span>
                  {(block.banners?.length ?? 0) > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdate((prev) => ({
                          ...prev,
                          banners: (prev.banners ?? []).filter((b) => b.id !== slot.id),
                        }))
                      }
                      className="text-rose-600 hover:bg-rose-50 p-1 rounded-lg"
                      aria-label="حذف این بنر"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    value={slot.title}
                    onChange={(e) =>
                      onUpdate((prev) => ({
                        ...prev,
                        banners: (prev.banners ?? []).map((b) =>
                          b.id === slot.id ? { ...b, title: e.target.value } : b
                        ),
                      }))
                    }
                    placeholder="عنوان بنر"
                    className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs"
                  />
                  <select
                    value={slot.linkType}
                    onChange={(e) =>
                      onUpdate((prev) => ({
                        ...prev,
                        banners: (prev.banners ?? []).map((b) =>
                          b.id === slot.id
                            ? { ...b, linkType: e.target.value as 'category' | 'product' }
                            : b
                        ),
                      }))
                    }
                    className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-semibold"
                  >
                    <option value="category">لینک دسته‌بندی</option>
                    <option value="product">لینک محصول</option>
                  </select>
                  {slot.linkType === 'category' ? (
                    <select
                      value={slot.targetCategory || 'all'}
                      onChange={(e) =>
                        onUpdate((prev) => ({
                          ...prev,
                          banners: (prev.banners ?? []).map((b) =>
                            b.id === slot.id ? { ...b, targetCategory: e.target.value } : b
                          ),
                        }))
                      }
                      className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-semibold"
                    >
                      <option value="all">همه محصولات</option>
                      {activeCategories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <select
                      value={slot.targetProductId || products[0]?.id || ''}
                      onChange={(e) =>
                        onUpdate((prev) => ({
                          ...prev,
                          banners: (prev.banners ?? []).map((b) =>
                            b.id === slot.id ? { ...b, targetProductId: e.target.value } : b
                          ),
                        }))
                      }
                      className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-semibold"
                    >
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.title}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <img
                    src={slot.imageUrl}
                    alt={slot.title}
                    className="h-10 w-20 rounded-lg object-cover border border-slate-200 shrink-0"
                  />
                  <input
                    dir="ltr"
                    value={slot.imageUrl}
                    onChange={(e) =>
                      onUpdate((prev) => ({
                        ...prev,
                        banners: (prev.banners ?? []).map((b) =>
                          b.id === slot.id ? { ...b, imageUrl: e.target.value } : b
                        ),
                      }))
                    }
                    className="flex-1 min-w-[160px] rounded-xl border border-slate-200 px-2.5 py-1.5 text-[11px] text-left"
                  />
                  <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 text-[11px] font-bold cursor-pointer">
                    <Upload className="h-3 w-3" />
                    <span>آپلود</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) =>
                        onImageFileUpload(e, (dataUrl) =>
                          onUpdate((prev) => ({
                            ...prev,
                            banners: (prev.banners ?? []).map((b) =>
                              b.id === slot.id ? { ...b, imageUrl: dataUrl } : b
                            ),
                          }))
                        )
                      }
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setGalleryTarget(galleryTarget === slot.id ? null : slot.id)}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-indigo-100 text-slate-700 text-[11px] font-bold"
                  >
                    گالری
                  </button>
                </div>

                {galleryTarget === slot.id && (
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5 pt-1">
                    {BANNER_GALLERY_PRESETS.map((preset) => (
                      <button
                        key={preset.url}
                        type="button"
                        onClick={() => {
                          onUpdate((prev) => ({
                            ...prev,
                            banners: (prev.banners ?? []).map((b) =>
                              b.id === slot.id ? { ...b, imageUrl: preset.url } : b
                            ),
                          }));
                          setGalleryTarget(null);
                        }}
                        className="rounded-lg overflow-hidden border border-slate-200 hover:border-indigo-500"
                      >
                        <img
                          src={preset.url}
                          alt={preset.label}
                          className="h-11 w-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* PRODUCT-SHELF & PRODUCT-GRID CONTROLS */}
      {(block.blockType === 'product-shelf' || block.blockType === 'product-grid') && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <label className="space-y-1 text-xs">
              <span className="font-bold text-slate-700">منبع نمایش محصولات</span>
              <select
                value={block.sourceFilter || 'all'}
                onChange={(e) =>
                  onUpdate((prev) => ({
                    ...prev,
                    sourceFilter: e.target.value as CustomBlockData['sourceFilter'],
                  }))
                }
                className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-semibold"
              >
                <option value="all">همه محصولات</option>
                <option value="discounted">فقط کالاهای تخفیف‌دار</option>
                <option value="newest">جدیدترین کالاها</option>
                <option value="category">یک دسته‌بندی خاص</option>
              </select>
            </label>

            {block.sourceFilter === 'category' && (
              <label className="space-y-1 text-xs">
                <span className="font-bold text-slate-700">انتخاب دسته‌بندی</span>
                <select
                  value={block.categoryId || activeCategories[0]?.id || 'all'}
                  onChange={(e) =>
                    onUpdate((prev) => ({ ...prev, categoryId: e.target.value }))
                  }
                  className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-semibold"
                >
                  {activeCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="space-y-1 text-xs">
              <span className="font-bold text-slate-700">
                تعداد نمایش ({toPersianDigits(block.itemLimit || 8)} کالا)
              </span>
              <input
                type="range"
                min={2}
                max={16}
                value={block.itemLimit || 8}
                onChange={(e) =>
                  onUpdate((prev) => ({ ...prev, itemLimit: Number(e.target.value) }))
                }
                className="w-full accent-indigo-600 mt-2"
              />
            </label>
          </div>

          {block.blockType === 'product-grid' && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-700">تعداد ستون در دسکتاپ:</span>
              {([2, 3, 4, 5] as const).map((cols) => (
                <button
                  key={cols}
                  type="button"
                  onClick={() => onUpdate((prev) => ({ ...prev, columns: cols }))}
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border ${
                    (block.columns || 4) === cols
                      ? 'bg-[#0f2356] text-white border-[#0f2356]'
                      : 'bg-white text-slate-700 border-indigo-200'
                  }`}
                >
                  {toPersianDigits(cols)} ستونه
                </button>
              ))}
            </div>
          )}

          {block.blockType === 'product-shelf' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-xl bg-white border border-indigo-200 px-3 py-2 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700">رنگ شروع گرادیان کادر</span>
                <input
                  type="color"
                  value={block.bgStart || '#0f2356'}
                  onChange={(e) => onUpdate((prev) => ({ ...prev, bgStart: e.target.value }))}
                  className="h-8 w-10 rounded-lg cursor-pointer"
                />
              </div>
              <div className="rounded-xl bg-white border border-indigo-200 px-3 py-2 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700">رنگ پایان گرادیان کادر</span>
                <input
                  type="color"
                  value={block.bgEnd || '#0284c7'}
                  onChange={(e) => onUpdate((prev) => ({ ...prev, bgEnd: e.target.value }))}
                  className="h-8 w-10 rounded-lg cursor-pointer"
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* PROMO-BOX CONTROLS */}
      {block.blockType === 'promo-box' && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <label className="space-y-1 text-xs">
              <span className="font-bold text-slate-700">برچسب بالای تیتر</span>
              <input
                value={block.badgeText || ''}
                onChange={(e) => onUpdate((prev) => ({ ...prev, badgeText: e.target.value }))}
                placeholder="مثلاً: پیشنهاد ویژه"
                className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-bold text-slate-700">متن دکمه اقدام (CTA)</span>
              <input
                value={block.ctaText || ''}
                onChange={(e) => onUpdate((prev) => ({ ...prev, ctaText: e.target.value }))}
                placeholder="مثلاً: مشاهده تخفیف‌ها"
                className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-bold text-slate-700">مقصد دکمه</span>
              <select
                value={block.targetCategory || 'all'}
                onChange={(e) =>
                  onUpdate((prev) => ({
                    ...prev,
                    linkType: 'category',
                    targetCategory: e.target.value,
                  }))
                }
                className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-semibold"
              >
                <option value="all">همه محصولات</option>
                {activeCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-xl bg-white border border-indigo-200 px-3 py-2 flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-700">رنگ شروع</span>
              <input
                type="color"
                value={block.bgStart || '#0f2356'}
                onChange={(e) => onUpdate((prev) => ({ ...prev, bgStart: e.target.value }))}
                className="h-7 w-9 rounded cursor-pointer"
              />
            </div>
            <div className="rounded-xl bg-white border border-indigo-200 px-3 py-2 flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-700">رنگ پایان</span>
              <input
                type="color"
                value={block.bgEnd || '#7c3aed'}
                onChange={(e) => onUpdate((prev) => ({ ...prev, bgEnd: e.target.value }))}
                className="h-7 w-9 rounded cursor-pointer"
              />
            </div>
            <button
              type="button"
              onClick={() =>
                onUpdate((prev) => ({
                  ...prev,
                  textColor: prev.textColor === 'dark' ? 'light' : 'dark',
                }))
              }
              className="rounded-xl bg-white border border-indigo-200 px-2.5 py-2 text-[11px] font-extrabold text-slate-800"
            >
              متن: {block.textColor === 'dark' ? 'تیره' : 'روشن (سفید)'}
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdate((prev) => ({
                  ...prev,
                  textAlign: prev.textAlign === 'center' ? 'right' : 'center',
                }))
              }
              className="rounded-xl bg-white border border-indigo-200 px-2.5 py-2 text-[11px] font-extrabold text-slate-800"
            >
              چینش: {block.textAlign === 'center' ? 'وسط‌چین' : 'راست‌چین'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              dir="ltr"
              value={block.imageUrl || ''}
              onChange={(e) => onUpdate((prev) => ({ ...prev, imageUrl: e.target.value }))}
              placeholder="تصویر اختیاری کنار کادر تبلیغاتی (خالی = فقط متن)"
              className="flex-1 min-w-[180px] rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs text-left"
            />
            <label className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white border border-indigo-200 text-indigo-700 text-xs font-bold cursor-pointer">
              <Upload className="h-3.5 w-3.5" />
              <span>آپلود عکس</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) =>
                  onImageFileUpload(e, (dataUrl) =>
                    onUpdate((prev) => ({ ...prev, imageUrl: dataUrl }))
                  )
                }
              />
            </label>
            {block.imageUrl && (
              <button
                type="button"
                onClick={() => onUpdate((prev) => ({ ...prev, imageUrl: '' }))}
                className="px-2.5 py-2 rounded-xl bg-rose-50 text-rose-600 text-xs font-bold"
              >
                حذف عکس
              </button>
            )}
          </div>
        </div>
      )}

      {/* CATEGORY-STRIP CONTROLS */}
      {block.blockType === 'category-strip' && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-slate-700">تعداد کارت دسته‌بندی در هر ردیف:</span>
          {([3, 4, 5] as const).map((cols) => (
            <button
              key={cols}
              type="button"
              onClick={() => onUpdate((prev) => ({ ...prev, columns: cols }))}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border ${
                (block.columns || 4) === cols
                  ? 'bg-[#0f2356] text-white border-[#0f2356]'
                  : 'bg-white text-slate-700 border-indigo-200'
              }`}
            >
              {toPersianDigits(cols)} ستونه
            </button>
          ))}
        </div>
      )}

      <div className="flex justify-end pt-1">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold"
        >
          <Check className="h-3.5 w-3.5" />
          <span>تایید و بستن ویرایشگر کادر</span>
        </button>
      </div>
    </div>
  );
}

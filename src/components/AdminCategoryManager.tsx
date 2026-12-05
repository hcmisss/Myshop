import { useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Edit3,
  Eye,
  EyeOff,
  FolderTree,
  Plus,
  Trash2,
} from 'lucide-react';
import type { CategoryIconKey, CategoryItem, Product } from '../types/store';
import { reorderArrayItem } from '../utils/appearance';
import { toPersianDigits } from '../utils/pricing';
import { CATEGORY_ICON_OPTIONS, CategoryIcon } from './CategoryIcon';

interface AdminCategoryManagerProps {
  categories: CategoryItem[];
  products: Product[];
  onCreate: (payload: Partial<CategoryItem>) => Promise<void>;
  onUpdate: (id: string, payload: Partial<CategoryItem>) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onReorder: (orderedIds: string[]) => Promise<void>;
}

const BLANK_CATEGORY: Partial<CategoryItem> = {
  name: '',
  slug: '',
  description: '',
  icon: 'sparkles',
  accentColor: '#2563eb',
  showInHeader: true,
  showOnHome: true,
  active: true,
};

export function AdminCategoryManager({
  categories,
  products,
  onCreate,
  onUpdate,
  onDelete,
  onReorder,
}: AdminCategoryManagerProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Partial<CategoryItem>>(BLANK_CATEGORY);
  const [saving, setSaving] = useState(false);

  const countProductsInCategory = (catId: string) =>
    products.filter((p) => p.category === catId).length;

  const startEdit = (cat: CategoryItem) => {
    setEditingId(cat.id);
    setDraft({ ...cat });
  };

  const resetForm = () => {
    setEditingId(null);
    setDraft(BLANK_CATEGORY);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!draft.name || draft.name.trim().length < 2) return;
    setSaving(true);
    try {
      if (editingId) {
        await onUpdate(editingId, draft);
      } else {
        await onCreate(draft);
      }
      resetForm();
    } finally {
      setSaving(false);
    }
  };

  const handleMove = async (index: number, direction: 'up' | 'down') => {
    const next = reorderArrayItem(categories, index, direction);
    await onReorder(next.map((c) => c.id));
  };

  return (
    <div className="space-y-5" data-testid="admin-category-manager">
      {/* Create / Edit Category Form */}
      <form
        onSubmit={handleSubmit}
        className="liquid-glass rounded-[26px] p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-950 flex items-center gap-2">
              <FolderTree className="h-5 w-5 text-indigo-700" />
              <span>
                {editingId ? `ویرایش دسته‌بندی: ${draft.name}` : 'افزودن دسته‌بندی جدید فروشگاه'}
              </span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              هر دسته‌بندی بلافاصله در هدر، منوی موبایل، فیلتر صفحه فروشگاه، فرم افزودن محصول و صفحه‌ساز اعمال می‌شود.
            </p>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-600"
            >
              انصراف از ویرایش
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="space-y-1 text-xs">
            <span className="font-bold text-slate-700">نام دسته‌بندی (فارسی) *</span>
            <input
              required
              data-testid="category-name-input"
              value={draft.name || ''}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              placeholder="مثلاً: تجهیزات گیمینگ"
              className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2.5 text-xs font-bold"
            />
          </label>

          <label className="space-y-1 text-xs">
            <span className="font-bold text-slate-700">شناسه انگلیسی (Slug - اختیاری)</span>
            <input
              dir="ltr"
              disabled={Boolean(editingId)}
              value={draft.slug || ''}
              onChange={(e) => setDraft({ ...draft, slug: e.target.value })}
              placeholder="gaming"
              className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2.5 text-xs font-mono text-left disabled:bg-slate-100"
            />
          </label>

          <div className="space-y-1 text-xs">
            <span className="font-bold text-slate-700 block">رنگ شاخص دسته‌بندی</span>
            <div className="flex items-center gap-2 rounded-xl border border-indigo-200 bg-white px-3 py-1.5">
              <input
                type="color"
                value={draft.accentColor || '#2563eb'}
                onChange={(e) => setDraft({ ...draft, accentColor: e.target.value })}
                className="h-7 w-10 rounded cursor-pointer"
              />
              <code className="text-xs font-mono text-slate-600" dir="ltr">
                {draft.accentColor || '#2563eb'}
              </code>
            </div>
          </div>

          <label className="sm:col-span-3 space-y-1 text-xs">
            <span className="font-bold text-slate-700">توضیح کوتاه دسته‌بندی</span>
            <input
              value={draft.description || ''}
              onChange={(e) => setDraft({ ...draft, description: e.target.value })}
              placeholder="مثال: دسته بازی، هدست گیمینگ و لوازم جانبی حرفه‌ای"
              className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs"
            />
          </label>
        </div>

        {/* Icon Picker */}
        <div className="space-y-2">
          <span className="text-xs font-bold text-slate-700 block">انتخاب آیکون دسته‌بندی</span>
          <div className="flex flex-wrap gap-2">
            {CATEGORY_ICON_OPTIONS.map((opt) => {
              const selected = (draft.icon || 'tag') === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setDraft({ ...draft, icon: opt.key as CategoryIconKey })}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                    selected
                      ? 'bg-[#0f2356] text-white border-[#0f2356]'
                      : 'bg-white text-slate-700 border-indigo-100 hover:border-indigo-300'
                  }`}
                >
                  <CategoryIcon icon={opt.key} className="h-3.5 w-3.5" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Visibility Toggles + Submit */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-indigo-100">
          <div className="flex flex-wrap items-center gap-4 text-xs font-bold text-slate-700">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.showInHeader !== false}
                onChange={(e) => setDraft({ ...draft, showInHeader: e.target.checked })}
                className="accent-indigo-600"
              />
              <span>نمایش در منوی هدر</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.showOnHome !== false}
                onChange={(e) => setDraft({ ...draft, showOnHome: e.target.checked })}
                className="accent-indigo-600"
              />
              <span>نمایش در تب‌های صفحه اصلی</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.active !== false}
                onChange={(e) => setDraft({ ...draft, active: e.target.checked })}
                className="accent-emerald-600"
              />
              <span>فعال</span>
            </label>
          </div>

          <button
            type="submit"
            disabled={saving}
            data-testid="save-category-btn"
            className="btn-gradient-primary inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-extrabold disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            <span>
              {saving
                ? 'در حال ذخیره...'
                : editingId
                  ? 'ذخیره تغییرات دسته‌بندی'
                  : 'افزودن دسته‌بندی جدید'}
            </span>
          </button>
        </div>
      </form>

      {/* Categories List */}
      <div className="space-y-2.5">
        {categories.map((cat, idx) => {
          const count = countProductsInCategory(cat.id);
          return (
            <div
              key={cat.id}
              data-testid={`admin-category-row-${cat.id}`}
              className={`liquid-glass rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                cat.active ? '' : 'opacity-65'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="h-11 w-11 rounded-2xl text-white flex items-center justify-center shrink-0 shadow-xs"
                  style={{ backgroundColor: cat.accentColor }}
                >
                  <CategoryIcon icon={cat.icon} className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-extrabold text-sm text-slate-950">{cat.name}</span>
                    <code className="text-[10px] font-mono bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded" dir="ltr">
                      {cat.slug}
                    </code>
                    <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-800 text-[10px] font-extrabold tabular-nums">
                      {toPersianDigits(count)} محصول
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-2">
                    <span>{cat.description || 'بدون توضیح'}</span>
                    <span>•</span>
                    <span>{cat.showInHeader ? 'در هدر فعال' : 'در هدر مخفی'}</span>
                    <span>•</span>
                    <span>{cat.showOnHome ? 'در صفحه اصلی فعال' : 'در صفحه اصلی مخفی'}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => handleMove(idx, 'up')}
                  aria-label="انتقال به بالا"
                  className="h-8 w-8 rounded-xl bg-white border border-slate-200 flex items-center justify-center disabled:opacity-35"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  disabled={idx === categories.length - 1}
                  onClick={() => handleMove(idx, 'down')}
                  aria-label="انتقال به پایین"
                  className="h-8 w-8 rounded-xl bg-white border border-slate-200 flex items-center justify-center disabled:opacity-35"
                >
                  <ArrowDown className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onUpdate(cat.id, { active: !cat.active })}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold border ${
                    cat.active
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-slate-100 text-slate-500 border-slate-200'
                  }`}
                >
                  {cat.active ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                  <span>{cat.active ? 'فعال' : 'مخفی'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => startEdit(cat)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-xs font-bold"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>ویرایش</span>
                </button>
                {categories.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onDelete(cat.id)}
                    aria-label={`حذف دسته‌بندی ${cat.name}`}
                    className="h-8 w-8 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 flex items-center justify-center"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

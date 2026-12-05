import { useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  Globe,
  MessageSquare,
  Save,
  Send,
  ShieldCheck,
  Star,
  Trash2,
  Truck,
} from 'lucide-react';
import type { Product, ProductReview, StoreSettings } from '../types/store';
import { formatToman, toPersianDigits } from '../utils/pricing';

interface AdminReviewsManagerProps {
  reviews: ProductReview[];
  products: Product[];
  onUpdateReview: (id: string, payload: { approved?: boolean; adminReply?: string }) => Promise<void>;
  onDeleteReview: (id: string) => Promise<void>;
}

export function AdminReviewsManager({
  reviews,
  products,
  onUpdateReview,
  onDeleteReview,
}: AdminReviewsManagerProps) {
  const [filter, setFilter] = useState<'all' | 'approved' | 'pending'>('all');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  const productTitleMap = new Map(products.map((p) => [p.id, p.title]));

  const filtered = reviews.filter((r) => {
    const isApproved = r.approved !== false;
    if (filter === 'approved') return isApproved;
    if (filter === 'pending') return !isApproved;
    return true;
  });

  return (
    <div className="space-y-4" data-testid="admin-reviews-manager">
      <div className="liquid-glass rounded-[24px] p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-slate-950 flex items-center gap-2">
            <MessageSquare className="h-5 w-5 text-indigo-700" />
            <span>مدیریت نظرات مشتریان و پاسخ رسمی مدیریت</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            تایید یا مخفی‌سازی دیدگاه‌ها و ثبت پاسخ رسمی فروشگاه که زیر نظر کاربر نمایش داده می‌شود.
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {(
            [
              { id: 'all', label: `همه (${toPersianDigits(reviews.length)})` },
              {
                id: 'approved',
                label: `منتشرشده (${toPersianDigits(reviews.filter((r) => r.approved !== false).length)})`,
              },
              {
                id: 'pending',
                label: `مخفی / در انتظار (${toPersianDigits(reviews.filter((r) => r.approved === false).length)})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border ${
                filter === tab.id
                  ? 'bg-[#0f2356] text-white border-[#0f2356]'
                  : 'bg-white text-slate-700 border-indigo-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="liquid-glass rounded-[24px] p-8 text-center text-sm text-slate-500">
          نظری در این بخش ثبت نشده است.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((rev) => {
            const isApproved = rev.approved !== false;
            const replyVal = replyDrafts[rev.id] ?? rev.adminReply ?? '';
            return (
              <div
                key={rev.id}
                className="liquid-glass rounded-2xl p-4 space-y-3 border border-indigo-100"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-sm text-slate-950">{rev.userName}</span>
                      <span className="inline-flex items-center gap-0.5 text-amber-500">
                        {Array.from({ length: 5 }).map((_, i) => (
                          <Star
                            key={i}
                            className={`h-3.5 w-3.5 ${
                              i < rev.rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'
                            }`}
                          />
                        ))}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          isApproved
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        {isApproved ? 'منتشرشده در سایت' : 'مخفی (در انتظار تایید)'}
                      </span>
                    </div>
                    <div className="text-[11px] font-bold text-indigo-700">
                      محصول: {productTitleMap.get(rev.productId) || rev.productId}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onUpdateReview(rev.id, { approved: !isApproved })}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold border ${
                        isApproved
                          ? 'bg-white text-slate-600 border-slate-200 hover:bg-amber-50'
                          : 'bg-emerald-600 text-white border-emerald-600'
                      }`}
                    >
                      {isApproved ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      <span>{isApproved ? 'مخفی کردن' : 'تایید و انتشار'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteReview(rev.id)}
                      className="h-8 w-8 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 flex items-center justify-center"
                      aria-label="حذف نظر"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <p className="text-xs sm:text-sm text-slate-700 bg-white/85 rounded-xl p-3 border border-slate-100 leading-6">
                  {rev.comment}
                </p>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    value={replyVal}
                    onChange={(e) =>
                      setReplyDrafts((prev) => ({ ...prev, [rev.id]: e.target.value }))
                    }
                    placeholder="پاسخ رسمی مدیریت فروشگاه به این دیدگاه..."
                    className="flex-1 rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => onUpdateReview(rev.id, { adminReply: replyVal })}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold shrink-0"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>ثبت پاسخ مدیریت</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface AdminStoreSettingsFormProps {
  settings: StoreSettings;
  onSave: (next: StoreSettings) => Promise<void>;
}

export function AdminStoreSettingsForm({
  settings,
  onSave,
}: AdminStoreSettingsFormProps) {
  const [draft, setDraft] = useState<StoreSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave(draft);
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 3000);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      data-testid="admin-store-settings-form"
      className="space-y-4"
    >
      {/* Shipping & Inventory Rules */}
      <div className="liquid-glass rounded-[26px] p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-extrabold text-slate-950 flex items-center gap-2">
            <Truck className="h-5 w-5 text-indigo-700" />
            <span>تنظیمات ارسال، هزینه پست و انبار</span>
          </h3>
          {savedNotice && (
            <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full">
              <CheckCircle2 className="h-3.5 w-3.5" />
              ذخیره شد
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="space-y-1 text-xs">
            <span className="font-bold text-slate-700">هزینه پایه ارسال (تومان)</span>
            <input
              type="number"
              min={0}
              step={5000}
              value={draft.shippingCost}
              onChange={(e) => setDraft({ ...draft, shippingCost: Number(e.target.value) })}
              className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-bold tabular-nums"
            />
            <span className="text-[10px] text-slate-500">
              فعلی: {formatToman(draft.shippingCost)}
            </span>
          </label>

          <label className="space-y-1 text-xs">
            <span className="font-bold text-slate-700">حداقل سبد برای ارسال رایگان (تومان)</span>
            <input
              type="number"
              min={0}
              step={100000}
              value={draft.freeShippingThreshold}
              onChange={(e) =>
                setDraft({ ...draft, freeShippingThreshold: Number(e.target.value) })
              }
              className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-bold tabular-nums"
            />
            <span className="text-[10px] text-slate-500">
              بالاتر از {formatToman(draft.freeShippingThreshold)} رایگان
            </span>
          </label>

          <label className="space-y-1 text-xs">
            <span className="font-bold text-slate-700">آستانه هشدار کم‌موجودی انبار (عدد)</span>
            <input
              type="number"
              min={1}
              max={50}
              value={draft.lowStockThreshold}
              onChange={(e) => setDraft({ ...draft, lowStockThreshold: Number(e.target.value) })}
              className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-bold tabular-nums"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="space-y-1 text-xs">
            <span className="font-bold text-slate-700">متن زمان ارسال در تهران</span>
            <input
              value={draft.tehranDeliveryText}
              onChange={(e) => setDraft({ ...draft, tehranDeliveryText: e.target.value })}
              className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="font-bold text-slate-700">متن زمان ارسال به شهرستان‌ها</span>
            <input
              value={draft.countryDeliveryText}
              onChange={(e) => setDraft({ ...draft, countryDeliveryText: e.target.value })}
              className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs"
            />
          </label>
        </div>
      </div>

      {/* SEO & Store Operational Controls */}
      <div className="liquid-glass rounded-[26px] p-5 space-y-4">
        <h3 className="text-base font-extrabold text-slate-950 flex items-center gap-2">
          <Globe className="h-5 w-5 text-indigo-700" />
          <span>سئوی صفحه اصلی و قوانین فروشگاه</span>
        </h3>

        <div className="space-y-3">
          <label className="block space-y-1 text-xs">
            <span className="font-bold text-slate-700">عنوان سئوی سایت در مرورگر و گوگل (Title)</span>
            <input
              value={draft.seoHomeTitle}
              onChange={(e) => setDraft({ ...draft, seoHomeTitle: e.target.value })}
              className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-bold"
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="font-bold text-slate-700">توضیحات سئوی صفحه اصلی (Meta Description)</span>
            <textarea
              rows={2}
              value={draft.seoHomeDescription}
              onChange={(e) => setDraft({ ...draft, seoHomeDescription: e.target.value })}
              className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="flex items-center gap-2.5 rounded-2xl bg-white/85 border border-indigo-100 p-3.5 text-xs font-bold text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.allowGuestCheckout}
              onChange={(e) => setDraft({ ...draft, allowGuestCheckout: e.target.checked })}
              className="accent-indigo-600 h-4 w-4"
            />
            <ShieldCheck className="h-4 w-4 text-indigo-600 shrink-0" />
            <span>اجازه ثبت سفارش سریع بدون نیاز به ثبت‌نام قبلی</span>
          </label>

          <label className="flex items-center gap-2.5 rounded-2xl bg-white/85 border border-indigo-100 p-3.5 text-xs font-bold text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.autoApproveReviews}
              onChange={(e) => setDraft({ ...draft, autoApproveReviews: e.target.checked })}
              className="accent-indigo-600 h-4 w-4"
            />
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>انتشار خودکار نظرات مشتریان (بدون نیاز به تایید دستی)</span>
          </label>
        </div>

        {/* Maintenance Notice Banner */}
        <div className="rounded-2xl bg-amber-50/75 border border-amber-200 p-4 space-y-2.5">
          <label className="flex items-center gap-2 text-xs font-extrabold text-amber-900 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.maintenanceMode}
              onChange={(e) => setDraft({ ...draft, maintenanceMode: e.target.checked })}
              className="accent-amber-600 h-4 w-4"
            />
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            <span>فعال‌سازی بنر هشدار «حالت تعمیرات / بروزرسانی فروشگاه» در بالای کل سایت</span>
          </label>
          {draft.maintenanceMode && (
            <input
              value={draft.maintenanceMessage}
              onChange={(e) => setDraft({ ...draft, maintenanceMessage: e.target.value })}
              placeholder="متن اطلاعیه بالای سایت در حالت بروزرسانی..."
              className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs font-bold text-amber-950"
            />
          )}
        </div>

        <button
          type="submit"
          disabled={saving}
          data-testid="save-store-settings-btn"
          className="btn-gradient-primary inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-xs font-extrabold disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          <span>{saving ? 'در حال ذخیره...' : 'ذخیره تنظیمات فروشگاه و سئو'}</span>
        </button>
      </div>
    </form>
  );
}

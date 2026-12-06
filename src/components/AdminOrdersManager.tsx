import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  MapPin,
  MessageSquare,
  Package,
  Phone,
  Printer,
  Save,
  Search,
  Send,
  ShoppingBag,
  Truck,
  X,
} from 'lucide-react';
import type { Order, PaymentStatus, ShippingStatus } from '../types/store';
import {
  buildOrdersCsv,
  computeOrderStats,
  filterOrdersForAdmin,
} from '../utils/adminHelpers';
import { formatToman, toPersianDigits } from '../utils/pricing';

interface AdminOrdersManagerProps {
  orders: Order[];
  brandName: string;
  supportPhone: string;
  onUpdateOrder: (
    id: string,
    payload: {
      paymentStatus?: PaymentStatus;
      shippingStatus?: ShippingStatus;
      trackingCode?: string;
      adminNote?: string;
      sendShippingSms?: boolean;
    }
  ) => Promise<void>;
}

const SHIPPING_STEPS: { id: ShippingStatus; label: string }[] = [
  { id: 'registered', label: 'ثبت سفارش' },
  { id: 'processing', label: 'پردازش' },
  { id: 'packaging', label: 'بسته‌بندی' },
  { id: 'shipped', label: 'ارسال شده' },
  { id: 'delivered', label: 'تحویل شده' },
];

const PAYMENT_BADGE: Record<PaymentStatus, { label: string; cls: string }> = {
  paid: { label: 'پرداخت موفق', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  pending: { label: 'در انتظار پرداخت', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  failed: { label: 'ناموفق / لغو', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
};

const SHIPPING_BADGE: Record<ShippingStatus, { label: string; cls: string }> = {
  registered: { label: 'ثبت شده', cls: 'bg-slate-100 text-slate-700' },
  processing: { label: 'در حال پردازش', cls: 'bg-blue-50 text-blue-700' },
  packaging: { label: 'بسته‌بندی', cls: 'bg-indigo-50 text-indigo-700' },
  shipped: { label: 'تحویل به پست', cls: 'bg-purple-50 text-purple-700' },
  delivered: { label: 'تحویل شده', cls: 'bg-emerald-50 text-emerald-700' },
  cancelled: { label: 'لغو شده', cls: 'bg-rose-50 text-rose-700' },
};

export function AdminOrdersManager({
  orders,
  brandName,
  supportPhone,
  onUpdateOrder,
}: AdminOrdersManagerProps) {
  const [query, setQuery] = useState('');
  const [paymentFilter, setPaymentFilter] = useState<'all' | PaymentStatus>('all');
  const [shippingFilter, setShippingFilter] = useState<'all' | ShippingStatus>('all');
  const [methodFilter, setMethodFilter] = useState<'all' | 'cash' | 'snapppay'>('all');
  const [expandedId, setExpandedId] = useState<string | null>(orders[0]?.id ?? null);
  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [trackingDrafts, setTrackingDrafts] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const stats = useMemo(() => computeOrderStats(orders), [orders]);

  const filteredOrders = useMemo(
    () =>
      filterOrdersForAdmin(orders, {
        query,
        paymentStatus: paymentFilter,
        shippingStatus: shippingFilter,
        paymentMethod: methodFilter,
      }),
    [orders, query, paymentFilter, shippingFilter, methodFilter]
  );

  const handleExportCsv = () => {
    const csv = buildOrdersCsv(filteredOrders);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `avatech-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveDetails = async (order: Order, sendShippingSms = false) => {
    setBusyId(order.id);
    try {
      await onUpdateOrder(order.id, {
        trackingCode: trackingDrafts[order.id] ?? order.trackingCode,
        adminNote: noteDrafts[order.id] ?? order.adminNote ?? '',
        sendShippingSms,
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5" data-testid="admin-orders-manager">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5">
        {[
          { label: 'کل سفارش‌ها', val: toPersianDigits(stats.total), tone: 'text-slate-900' },
          { label: 'پرداخت موفق', val: toPersianDigits(stats.paidCount), tone: 'text-emerald-700' },
          { label: 'در حال آماده‌سازی', val: toPersianDigits(stats.processingCount), tone: 'text-blue-700' },
          { label: 'ارسال شده', val: toPersianDigits(stats.shippedCount), tone: 'text-purple-700' },
          { label: 'تحویل شده', val: toPersianDigits(stats.deliveredCount), tone: 'text-emerald-800' },
          { label: 'درآمد تاییدشده', val: formatToman(stats.paidRevenue), tone: 'text-[#0f2356]' },
        ].map((k) => (
          <div key={k.label} className="liquid-glass rounded-2xl p-3">
            <div className="text-[11px] text-slate-500 font-bold">{k.label}</div>
            <div className={`text-sm sm:text-base font-black mt-1 tabular-nums ${k.tone}`}>
              {k.val}
            </div>
          </div>
        ))}
      </div>

      {/* Multi-Filter & Export Bar */}
      <div className="liquid-glass rounded-[24px] p-3.5 sm:p-4 flex flex-col lg:flex-row gap-2.5 lg:items-center justify-between">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 flex-1">
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="کد سفارش، نام مشتری، موبایل، شهر..."
              className="w-full rounded-xl border border-indigo-100 bg-white pr-9 pl-3 py-2 text-xs"
            />
          </div>

          <select
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value as typeof paymentFilter)}
            className="rounded-xl border border-indigo-100 bg-white px-3 py-2 text-xs font-bold"
          >
            <option value="all">همه وضعیت‌های پرداخت</option>
            <option value="paid">پرداخت موفق</option>
            <option value="pending">در انتظار پرداخت</option>
            <option value="failed">ناموفق</option>
          </select>

          <select
            value={shippingFilter}
            onChange={(e) => setShippingFilter(e.target.value as typeof shippingFilter)}
            className="rounded-xl border border-indigo-100 bg-white px-3 py-2 text-xs font-bold"
          >
            <option value="all">همه وضعیت‌های ارسال</option>
            <option value="registered">ثبت شده</option>
            <option value="processing">در حال پردازش</option>
            <option value="packaging">بسته‌بندی</option>
            <option value="shipped">تحویل به پست</option>
            <option value="delivered">تحویل شده</option>
            <option value="cancelled">لغو شده</option>
          </select>

          <select
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value as typeof methodFilter)}
            className="rounded-xl border border-indigo-100 bg-white px-3 py-2 text-xs font-bold"
          >
            <option value="all">همه روش‌های پرداخت</option>
            <option value="cash">نقدی (زرین‌پال)</option>
            <option value="snapppay">اقساطی اسنپ‌پی</option>
          </select>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shrink-0"
        >
          <Download className="h-3.5 w-3.5" />
          <span>خروجی اکسل (CSV)</span>
        </button>
      </div>

      {/* Order Cards */}
      <div className="space-y-3">
        {filteredOrders.length === 0 ? (
          <div className="liquid-glass rounded-[24px] p-8 text-center text-sm text-slate-500">
            سفارشی با فیلتر انتخاب‌شده وجود ندارد.
          </div>
        ) : (
          filteredOrders.map((order) => {
            const isExpanded = expandedId === order.id;
            const payBadge = PAYMENT_BADGE[order.paymentStatus];
            const shipBadge = SHIPPING_BADGE[order.shippingStatus];
            const currentStepIdx = SHIPPING_STEPS.findIndex((s) => s.id === order.shippingStatus);

            return (
              <div
                key={order.id}
                data-testid={`admin-order-card-${order.id}`}
                className="liquid-glass rounded-[24px] overflow-hidden border border-indigo-100"
              >
                {/* Compact Summary Header */}
                <div className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : order.id)}
                    className="flex items-start sm:items-center gap-3 text-right flex-1 min-w-0"
                  >
                    <div className="h-11 w-11 rounded-2xl bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
                      <ShoppingBag className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-black text-sm text-slate-950" dir="ltr">
                          {order.orderNumber}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${payBadge.cls}`}>
                          {payBadge.label}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${shipBadge.cls}`}>
                          {shipBadge.label}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-800 text-[10px] font-bold">
                          {order.paymentMethod === 'snapppay' ? 'اقساطی اسنپ‌پی' : 'نقدی زرین‌پال'}
                        </span>
                        {order.isSandbox && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-extrabold">
                            تستی
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-600 flex flex-wrap items-center gap-2">
                        <span className="font-bold text-slate-900">{order.customerName}</span>
                        <span>•</span>
                        <span dir="ltr" className="tabular-nums">{order.customerPhone}</span>
                        <span>•</span>
                        <span>{order.shippingAddress.city}</span>
                        <span>•</span>
                        <span>{toPersianDigits(order.items.length)} قلم کالا</span>
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center justify-between lg:justify-end gap-3 shrink-0">
                    <div className="text-left">
                      <div className="font-black text-sm text-[#0f2356] tabular-nums">
                        {formatToman(order.finalPayable)}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {new Date(order.createdAt).toLocaleDateString('fa-IR')}
                      </div>
                    </div>

                    <button
                      type="button"
                      data-testid={`open-invoice-${order.id}`}
                      onClick={() => setInvoiceOrder(order)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white hover:bg-indigo-50 border border-indigo-200 text-indigo-800 text-xs font-bold"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      <span>فاکتور</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : order.id)}
                      className="h-8 w-8 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-600"
                      aria-label="باز و بسته کردن جزئیات سفارش"
                    >
                      {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {/* Expanded Professional Order Workspace */}
                {isExpanded && (
                  <div className="border-t border-indigo-100 bg-white/70 p-4 sm:p-5 space-y-5">
                    {/* 5-Stage Visual Shipping Pipeline */}
                    {order.shippingStatus !== 'cancelled' && (
                      <div className="rounded-2xl bg-indigo-50/55 border border-indigo-100 p-3.5">
                        <div className="text-[11px] font-extrabold text-indigo-950 mb-2.5 flex items-center gap-1.5">
                          <Truck className="h-4 w-4 text-indigo-600" />
                          <span>مراحل پردازش و ارسال سفارش (برای تغییر سریع کلیک کنید)</span>
                        </div>
                        <div className="grid grid-cols-5 gap-1.5">
                          {SHIPPING_STEPS.map((st, idx) => {
                            const reached = currentStepIdx >= idx;
                            return (
                              <button
                                key={st.id}
                                type="button"
                                onClick={() => onUpdateOrder(order.id, { shippingStatus: st.id })}
                                className={`rounded-xl py-2 px-1 text-[10px] sm:text-xs font-extrabold border text-center transition-all ${
                                  reached
                                    ? 'bg-[#0f2356] text-white border-[#0f2356]'
                                    : 'bg-white text-slate-500 border-slate-200 hover:border-indigo-300'
                                }`}
                              >
                                {toPersianDigits(idx + 1)}. {st.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                      {/* Customer & Shipping Info */}
                      <div className="lg:col-span-5 rounded-2xl bg-white border border-indigo-100 p-4 space-y-2.5 text-xs">
                        <div className="font-extrabold text-slate-950 flex items-center gap-1.5">
                          <MapPin className="h-4 w-4 text-indigo-600" />
                          <span>مشخصات گیرنده و آدرس ارسال</span>
                        </div>
                        <div className="space-y-1.5 text-slate-700">
                          <div>
                            <span className="text-slate-500">گیرنده: </span>
                            <span className="font-bold text-slate-900">{order.shippingAddress.fullName}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-slate-500">موبایل: </span>
                            <a
                              href={`tel:${order.customerPhone}`}
                              dir="ltr"
                              className="font-bold text-indigo-700 hover:underline inline-flex items-center gap-1 tabular-nums"
                            >
                              <Phone className="h-3 w-3" />
                              {order.customerPhone}
                            </a>
                          </div>
                          <div>
                            <span className="text-slate-500">شهر: </span>
                            <span className="font-bold">{order.shippingAddress.city}</span>
                          </div>
                          <div>
                            <span className="text-slate-500">آدرس: </span>
                            <span className="leading-5">{order.shippingAddress.address}</span>
                          </div>
                          <div>
                            <span className="text-slate-500">کد پستی: </span>
                            <span dir="ltr" className="font-mono font-bold">
                              {order.shippingAddress.postalCode}
                            </span>
                          </div>
                          {order.refId && (
                            <div className="pt-1 border-t border-slate-100">
                              <span className="text-slate-500">شماره مرجع درگاه: </span>
                              <span dir="ltr" className="font-mono font-bold text-emerald-700">
                                {order.refId}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Itemized Products & Financial Breakdown */}
                      <div className="lg:col-span-7 rounded-2xl bg-white border border-indigo-100 p-4 space-y-3 text-xs">
                        <div className="font-extrabold text-slate-950 flex items-center gap-1.5">
                          <Package className="h-4 w-4 text-indigo-600" />
                          <span>اقلام سفارش و صورت‌حساب مالی</span>
                        </div>

                        <div className="space-y-2 max-h-48 overflow-y-auto">
                          {order.items.map((item, idx) => (
                            <div
                              key={`${item.productId}-${idx}`}
                              className="flex items-center justify-between gap-2.5 rounded-xl bg-slate-50 p-2 border border-slate-100"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                {item.productImage && (
                                  <img
                                    src={item.productImage}
                                    alt={item.productTitle}
                                    className="h-10 w-10 rounded-lg object-contain bg-white border border-slate-200 p-0.5 shrink-0"
                                  />
                                )}
                                <div className="min-w-0">
                                  <div className="font-bold text-slate-900 truncate">
                                    {item.productTitle}
                                  </div>
                                  <div className="text-[10px] text-slate-500 flex flex-wrap gap-1.5">
                                    <span>تعداد: {toPersianDigits(item.quantity)}</span>
                                    {item.selectedColorName && <span>• رنگ: {item.selectedColorName}</span>}
                                    {item.selectedVariantLabel && <span>• {item.selectedVariantLabel}</span>}
                                  </div>
                                </div>
                              </div>
                              <div className="font-extrabold text-slate-900 tabular-nums shrink-0">
                                {formatToman(item.lineTotal)}
                              </div>
                            </div>
                          ))}
                        </div>

                        <div className="border-t border-slate-100 pt-2.5 space-y-1 text-xs">
                          <div className="flex justify-between text-slate-600">
                            <span>جمع کل پایه:</span>
                            <span className="tabular-nums">{formatToman(order.subtotalOriginal)}</span>
                          </div>
                          {order.productDiscountTotal > 0 && (
                            <div className="flex justify-between text-emerald-700 font-bold">
                              <span>تخفیف نقدی کالاها:</span>
                              <span className="tabular-nums">- {formatToman(order.productDiscountTotal)}</span>
                            </div>
                          )}
                          {order.couponDiscount > 0 && (
                            <div className="flex justify-between text-emerald-700 font-bold">
                              <span>کد تخفیف ({order.couponCode}):</span>
                              <span className="tabular-nums">- {formatToman(order.couponDiscount)}</span>
                            </div>
                          )}
                          <div className="flex justify-between font-black text-sm text-[#0f2356] pt-1 border-t border-slate-100">
                            <span>مبلغ نهایی قابل پرداخت:</span>
                            <span className="tabular-nums">{formatToman(order.finalPayable)}</span>
                          </div>
                          {order.paymentMethod === 'snapppay' && order.monthlyInstallment && (
                            <div className="text-[11px] text-indigo-700 font-bold">
                              پرداخت اقساطی اسنپ‌پی: {toPersianDigits(order.installmentCount || 4)} قسط ماهانه {formatToman(order.monthlyInstallment)}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Controls: Statuses, Tracking Code, Admin Note, SMS Button */}
                    <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <label className="space-y-1 text-xs">
                          <span className="font-bold text-slate-700">وضعیت پرداخت</span>
                          <select
                            value={order.paymentStatus}
                            onChange={(e) =>
                              onUpdateOrder(order.id, {
                                paymentStatus: e.target.value as PaymentStatus,
                              })
                            }
                            className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-bold"
                          >
                            <option value="pending">در انتظار پرداخت</option>
                            <option value="paid">پرداخت موفق</option>
                            <option value="failed">ناموفق</option>
                          </select>
                        </label>

                        <label className="space-y-1 text-xs">
                          <span className="font-bold text-slate-700">وضعیت ارسال</span>
                          <select
                            value={order.shippingStatus}
                            onChange={(e) =>
                              onUpdateOrder(order.id, {
                                shippingStatus: e.target.value as ShippingStatus,
                              })
                            }
                            className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-bold"
                          >
                            <option value="registered">ثبت شده</option>
                            <option value="processing">در حال پردازش</option>
                            <option value="packaging">بسته‌بندی</option>
                            <option value="shipped">تحویل به پست</option>
                            <option value="delivered">تحویل شده</option>
                            <option value="cancelled">لغو شده</option>
                          </select>
                        </label>

                        <label className="space-y-1 text-xs">
                          <span className="font-bold text-slate-700">کد رهگیری مرسوله پستی / تیپاکس</span>
                          <input
                            dir="ltr"
                            value={trackingDrafts[order.id] ?? order.trackingCode}
                            onChange={(e) =>
                              setTrackingDrafts((prev) => ({
                                ...prev,
                                [order.id]: e.target.value,
                              }))
                            }
                            placeholder="کد ۲۴ رقمی پست..."
                            className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-mono text-left"
                          />
                        </label>
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-end">
                        <label className="flex-1 space-y-1 text-xs">
                          <span className="font-bold text-slate-700 flex items-center gap-1">
                            <MessageSquare className="h-3.5 w-3.5 text-indigo-600" />
                            <span>یادداشت داخلی مدیریت (فقط برای ادمین قابل مشاهده است)</span>
                          </span>
                          <input
                            value={noteDrafts[order.id] ?? order.adminNote ?? ''}
                            onChange={(e) =>
                              setNoteDrafts((prev) => ({
                                ...prev,
                                [order.id]: e.target.value,
                              }))
                            }
                            placeholder="مثلاً: با مشتری هماهنگ شد ارسال با پیک عصر انجام شود..."
                            className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs"
                          />
                        </label>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={busyId === order.id}
                            onClick={() => handleSaveDetails(order, false)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0f2356] text-white text-xs font-extrabold disabled:opacity-50"
                          >
                            <Save className="h-3.5 w-3.5" />
                            <span>ذخیره کد و یادداشت</span>
                          </button>

                          <button
                            type="button"
                            disabled={busyId === order.id}
                            onClick={() => handleSaveDetails(order, true)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold disabled:opacity-50"
                          >
                            <Send className="h-3.5 w-3.5" />
                            <span>ارسال پیامک وضعیت به مشتری</span>
                          </button>
                        </div>
                      </div>

                      {order.smsSent && order.smsMessage && (
                        <div className="text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 flex items-center gap-1.5">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                          <span>آخرین پیامک ارسالی: {order.smsMessage}</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* PRINTABLE OFFICIAL PERSIAN INVOICE MODAL */}
      {invoiceOrder && (
        <div
          data-testid="order-invoice-modal"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-[28px] max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-lg font-black text-slate-950">
                    فاکتور رسمی فروش — {brandName}
                  </h3>
                  {invoiceOrder.isSandbox && (
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[11px] font-extrabold">
                      تستی
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  شماره سفارش: <span dir="ltr" className="font-mono font-bold text-slate-900">{invoiceOrder.orderNumber}</span> • تاریخ:{' '}
                  {new Date(invoiceOrder.createdAt).toLocaleDateString('fa-IR')}
                </p>
              </div>
              <div className="flex items-center gap-2 print:hidden">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0f2356] text-white text-xs font-extrabold"
                >
                  <Printer className="h-4 w-4" />
                  <span>چاپ فاکتور</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInvoiceOrder(null)}
                  className="h-9 w-9 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center"
                  aria-label="بستن فاکتور"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-50 rounded-2xl p-4 border border-slate-200">
              <div className="space-y-1">
                <div className="font-extrabold text-slate-900">فروشنده: فروشگاه اینترنتی {brandName}</div>
                <div className="text-slate-600">تلفن پشتیبانی: {supportPhone}</div>
              </div>
              <div className="space-y-1">
                <div className="font-extrabold text-slate-900">خریدار: {invoiceOrder.customerName}</div>
                <div className="text-slate-600">تلفن: {invoiceOrder.customerPhone}</div>
                <div className="text-slate-600">
                  نشانی: {invoiceOrder.shippingAddress.city}، {invoiceOrder.shippingAddress.address} (کد پستی: {invoiceOrder.shippingAddress.postalCode})
                </div>
              </div>
            </div>

            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-800">
                  <th className="p-2.5 text-right rounded-tr-xl">ردیف</th>
                  <th className="p-2.5 text-right">شرح کالا</th>
                  <th className="p-2.5 text-center">تعداد</th>
                  <th className="p-2.5 text-left">فی (تومان)</th>
                  <th className="p-2.5 text-left rounded-tl-xl">جمع کل</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {invoiceOrder.items.map((item, idx) => (
                  <tr key={`${item.productId}-${idx}`}>
                    <td className="p-2.5 tabular-nums">{toPersianDigits(idx + 1)}</td>
                    <td className="p-2.5 font-bold text-slate-900">
                      {item.productTitle}
                      {item.selectedColorName ? ` (${item.selectedColorName})` : ''}
                    </td>
                    <td className="p-2.5 text-center tabular-nums">{toPersianDigits(item.quantity)}</td>
                    <td className="p-2.5 text-left tabular-nums">{formatToman(item.appliedUnitPrice)}</td>
                    <td className="p-2.5 text-left font-bold tabular-nums">{formatToman(item.lineTotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="rounded-2xl bg-indigo-50/70 border border-indigo-200 p-4 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span>جمع کل قبل از تخفیف:</span>
                <span className="tabular-nums font-bold">{formatToman(invoiceOrder.subtotalOriginal)}</span>
              </div>
              {invoiceOrder.productDiscountTotal + invoiceOrder.couponDiscount > 0 && (
                <div className="flex justify-between text-emerald-700 font-bold">
                  <span>مجموع تخفیف‌ها:</span>
                  <span className="tabular-nums">
                    - {formatToman(invoiceOrder.productDiscountTotal + invoiceOrder.couponDiscount)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-sm font-black text-[#0f2356] border-t border-indigo-200 pt-2">
                <span>مبلغ نهایی فاکتور:</span>
                <span className="tabular-nums">{formatToman(invoiceOrder.finalPayable)}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

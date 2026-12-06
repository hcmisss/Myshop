import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Trash2,
  Wallet,
  XCircle,
} from 'lucide-react';
import type {
  CartItem,
  Order,
  PaymentMethod,
  Product,
  ShippingAddress,
  UserAccount,
} from '../types/store';
import type { AppRoute } from '../components/Header';
import { api, type PublicIntegrations } from '../services/api';
import { AmbientOrbs } from '../components/AmbientOrbs';
import { ProductImage } from '../components/ProductImage';
import {
  SNAPP_PAY_COMMISSION_NOTICE,
  calculateCartTotals,
  formatToman,
  getEffectiveItemPrice,
  toPersianDigits,
  validateIranianPhone,
  validatePostalCode,
} from '../utils/pricing';

interface CartCheckoutPageProps {
  cart: CartItem[];
  products: Product[];
  user: UserAccount | null;
  publicIntegrations: PublicIntegrations;
  onUpdateQty: (key: string, delta: number) => void;
  onRemoveItem: (key: string) => void;
  onClearCart: () => void;
  onOrderCompleted: (order: Order) => void;
  onNavigate: (route: AppRoute) => void;
}

export function CartCheckoutPage({
  cart,
  products,
  user,
  publicIntegrations,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onOrderCompleted,
  onNavigate,
}: CartCheckoutPageProps) {
  const defaultMethod: PaymentMethod = cart[0]?.paymentMethod ?? 'cash';
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(defaultMethod);

  // Coupon state
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<
    { code: string; discountAmount: number } | undefined
  >(undefined);
  const [couponFeedback, setCouponFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  // Shipping form
  const [shipping, setShipping] = useState<ShippingAddress>({
    fullName: user?.fullName ?? '',
    phone: user?.phone ?? '',
    city: user?.city ?? 'تهران',
    address: user?.address ?? '',
    postalCode: user?.postalCode ?? '',
  });
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Payment Gateway Simulation Modal
  const [pendingGateway, setPendingGateway] = useState<{
    order: Order;
    orderToken: string;
    provider: 'zarinpal' | 'snapppay';
    authority: string;
    amount: number;
    mode: string;
    isSandbox: boolean;
  } | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [completedResult, setCompletedResult] = useState<{
    order: Order;
    verified: boolean;
    message: string;
  } | null>(null);

  const installmentCount = publicIntegrations.snappPayInstallmentCount || 4;
  const isSandboxPaymentMode = publicIntegrations.paymentMode !== 'live';
  const totals = calculateCartTotals(
    cart,
    products,
    paymentMethod,
    undefined,
    installmentCount
  );
  const effectiveCouponDiscount =
    paymentMethod === 'cash' && appliedCoupon
      ? Math.min(appliedCoupon.discountAmount, totals.subtotalAfterProductDiscount)
      : 0;
  const effectiveFinalPayable = Math.max(
    0,
    totals.subtotalAfterProductDiscount - effectiveCouponDiscount
  );

  const handleCartQtyChange = (key: string, delta: number) => {
    setAppliedCoupon(undefined);
    setCouponFeedback(null);
    onUpdateQty(key, delta);
  };

  const handleCartRemove = (key: string) => {
    setAppliedCoupon(undefined);
    setCouponFeedback(null);
    onRemoveItem(key);
  };

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setCouponFeedback(null);
    if (!couponInput.trim()) return;
    try {
      const res = await api.validateCoupon(
        couponInput.trim(),
        paymentMethod,
        totals.subtotalAfterProductDiscount
      );
      setAppliedCoupon({ code: res.code, discountAmount: res.discountAmount });
      setCouponFeedback({
        type: 'ok',
        text: `کد تخفیف ${res.code} اعمال شد (${formatToman(res.discountAmount)} کسر شد).`,
      });
    } catch (err) {
      setAppliedCoupon(undefined);
      setCouponFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'کد تخفیف معتبر نیست.',
      });
    }
  };

  const handleStartCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (shipping.fullName.trim().length < 2) {
      setFormError('لطفاً نام و نام خانوادگی گیرنده را وارد کنید.');
      return;
    }
    if (!validateIranianPhone(shipping.phone)) {
      setFormError('شماره موبایل باید ۱۱ رقم و با 09 شروع شود.');
      return;
    }
    if (shipping.city.trim().length < 2 || shipping.address.trim().length < 8) {
      setFormError('لطفاً شهر و آدرس دقیق پستی را وارد کنید.');
      return;
    }
    if (!validatePostalCode(shipping.postalCode)) {
      setFormError('کد پستی باید دقیقاً ۱۰ رقم باشد.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.initiatePayment({
        items: cart.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
          selectedColorId: item.selectedColor?.id,
          selectedSpecialVariantId: item.selectedSpecialVariant?.id,
        })),
        paymentMethod,
        couponCode: paymentMethod === 'cash' ? appliedCoupon?.code : undefined,
        shippingAddress: shipping,
      });

      setPendingGateway({
        order: res.order,
        orderToken: res.orderToken,
        provider: res.gateway.provider,
        authority: res.gateway.authority,
        amount: res.gateway.amount,
        mode: res.gateway.mode,
        isSandbox: Boolean(res.gateway.isSandbox ?? res.order.isSandbox ?? isSandboxPaymentMode),
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'خطا در اتصال به درگاه پرداخت.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyGateway = async (outcome: 'success' | 'failed') => {
    if (!pendingGateway) return;
    setVerifying(true);
    try {
      const res = await api.verifyPayment(
        pendingGateway.order.id,
        pendingGateway.orderToken,
        outcome
      );
      setPendingGateway(null);
      setCompletedResult(res);
      if (res.verified) {
        onClearCart();
        onOrderCompleted(res.order);
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'خطا در تایید تراکنش.');
    } finally {
      setVerifying(false);
    }
  };

  // Post-Payment Receipt View
  if (completedResult) {
    return (
      <div className="relative isolate py-12">
        <AmbientOrbs variant="subtle" />
        <div className="relative z-10 mx-auto max-w-2xl px-5">
          <div className="liquid-glass-strong rounded-[2rem] p-8 sm:p-10 text-center space-y-6">
            {completedResult.verified ? (
              <CheckCircle2 className="h-14 w-14 text-emerald-600 mx-auto" />
            ) : (
              <XCircle className="h-14 w-14 text-rose-600 mx-auto" />
            )}

            <div className="space-y-2">
              {completedResult.order.isSandbox && (
                <span className="inline-flex items-center px-3 py-1 rounded-full bg-amber-100 border border-amber-300 text-amber-900 text-xs font-extrabold">
                  پرداخت آزمایشی
                </span>
              )}
              <h1 className="text-2xl font-extrabold text-slate-950">
                {completedResult.verified
                  ? 'سفارش شما با موفقیت ثبت و پرداخت شد'
                  : 'پرداخت ناموفق بود'}
              </h1>
              <p className="text-sm text-slate-600 leading-7">{completedResult.message}</p>
            </div>

            <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-5 text-right space-y-2.5 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">شماره سفارش:</span>
                <strong className="font-bold text-slate-950 tabular-nums">
                  {completedResult.order.orderNumber}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">روش پرداخت:</span>
                <span className="font-semibold text-slate-900">
                  {completedResult.order.paymentMethod === 'snapppay'
                    ? 'اقساطی اسنپ‌پی'
                    : 'نقدی زرین‌پال'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">مبلغ کل:</span>
                <strong className="font-bold text-slate-950 tabular-nums">
                  {formatToman(completedResult.order.finalPayable)}
                </strong>
              </div>
              {completedResult.order.refId && (
                <div className="flex justify-between">
                  <span className="text-slate-500">شماره پیگیری بانکی:</span>
                  <span className="font-mono text-xs text-slate-800">{completedResult.order.refId}</span>
                </div>
              )}
              <div className="flex justify-between pt-2 border-t border-slate-200">
                <span className="text-slate-500">وضعیت پیامک تایید سفارش:</span>
                <span
                  className={
                    completedResult.order.smsSent
                      ? 'text-emerald-700 font-semibold'
                      : 'text-slate-500'
                  }
                >
                  {completedResult.order.smsSent
                    ? `ارسال شد به ${toPersianDigits(completedResult.order.customerPhone)}`
                    : 'ارسال نشد (پرداخت تکمیل نشده است)'}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => onNavigate({ view: 'dashboard' })}
                className="btn-gradient-primary px-6 py-3 rounded-full text-sm font-bold"
              >
                مشاهده در پنل کاربری و پیگیری سفارش
              </button>
              <button
                type="button"
                onClick={() => {
                  setCompletedResult(null);
                  onNavigate({ view: 'products' });
                }}
                className="px-6 py-3 rounded-full bg-white border border-indigo-200 text-indigo-700 text-sm font-semibold hover:bg-indigo-50/50 transition-colors"
              >
                بازگشت به فروشگاه
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative isolate pb-12">
      <div className="liquid-mesh-soft relative overflow-hidden pt-8 pb-10 mb-8 border-b border-indigo-100/70">
        <AmbientOrbs variant="subtle" />
        <div className="relative z-10 mx-auto max-w-[1240px] px-5 sm:px-8 space-y-1">
          <p className="text-xs font-semibold text-indigo-600">تکمیل خرید و پرداخت امن</p>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950">سبد خرید و تسویه حساب</h1>
        </div>
      </div>

      <div className="relative z-10 mx-auto max-w-[1240px] px-5 sm:px-8 space-y-8">
        {cart.length === 0 ? (
          <div className="liquid-glass rounded-[2rem] p-12 sm:p-14 text-center space-y-4">
            <ShoppingBag className="h-12 w-12 text-indigo-300 mx-auto" />
            <h2 className="text-xl font-bold text-slate-900">سبد خرید شما در حال حاضر خالی است</h2>
            <p className="text-sm text-slate-500">
              از میان موبایل‌ها، لپ‌تاپ‌ها، هندزفری‌ها و گجت‌های هوشمند فروشگاه انتخاب کنید.
            </p>
            <button
              type="button"
              onClick={() => onNavigate({ view: 'products' })}
              className="btn-gradient-primary mt-2 px-7 py-3 rounded-full text-sm font-bold"
            >
              مشاهده محصولات فروشگاه
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Cart Items & Shipping Form */}
            <div className="lg:col-span-7 space-y-6">
              {/* Items List */}
              <div className="liquid-glass rounded-3xl p-6 space-y-4">
                <h2 className="text-base font-bold text-slate-950">
                  اقلام سبد خرید ({toPersianDigits(totals.itemCount)} کالا)
                </h2>
                <div className="divide-y divide-slate-200/70">
                  {cart.map((item) => {
                    const product = products.find((p) => p.id === item.productId);
                    if (!product) return null;
                    const delta = item.selectedSpecialVariant?.priceDelta ?? 0;
                    const itemPricing = getEffectiveItemPrice(
                      product,
                      paymentMethod,
                      delta,
                      installmentCount
                    );
                    return (
                      <div
                        key={item.key}
                        className="py-4 first:pt-1 last:pb-1 flex flex-col sm:flex-row gap-4 items-start sm:items-center"
                      >
                        <div className="h-20 w-24 rounded-2xl overflow-hidden bg-slate-50 shrink-0">
                          <ProductImage
                            src={product.images[0]}
                            alt={product.title}
                            className="h-full w-full object-cover"
                          />
                        </div>

                        <div className="flex-1 min-w-0 space-y-1">
                          <h3 className="text-sm font-bold text-slate-950 truncate">
                            {product.title}
                          </h3>
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            {item.selectedColor && <span>رنگ: {item.selectedColor.name}</span>}
                            {item.selectedSpecialVariant && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{item.selectedSpecialVariant.label}</span>
                              </>
                            )}
                          </div>
                          <div className="flex items-center gap-2 pt-1">
                            {paymentMethod === 'cash' && itemPricing.discountAmount > 0 && (
                              <span className="text-xs text-slate-400 line-through tabular-nums">
                                {formatToman(itemPricing.originalUnitPrice)}
                              </span>
                            )}
                            <span className="text-sm font-extrabold text-slate-950 tabular-nums">
                              {formatToman(itemPricing.appliedUnitPrice)}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 self-end sm:self-center">
                          <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white">
                            <button
                              type="button"
                              aria-label={`افزایش تعداد ${product.title}`}
                              onClick={() => handleCartQtyChange(item.key, 1)}
                              className="p-2 text-slate-700 hover:bg-slate-50 rounded-r-xl"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                            <span className="px-3 text-sm font-bold tabular-nums">
                              {toPersianDigits(item.quantity)}
                            </span>
                            <button
                              type="button"
                              aria-label={`کاهش تعداد ${product.title}`}
                              onClick={() => handleCartQtyChange(item.key, -1)}
                              className="p-2 text-slate-700 hover:bg-slate-50 rounded-l-xl"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <button
                            type="button"
                            aria-label={`حذف ${product.title} از سبد خرید`}
                            onClick={() => handleCartRemove(item.key)}
                            className="p-2 rounded-xl text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Shipping Address Form */}
              <form
                id="checkout-form"
                onSubmit={handleStartCheckout}
                className="liquid-glass rounded-3xl p-6 sm:p-7 space-y-5"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-slate-950">اطلاعات گیرنده و آدرس ارسال</h2>
                  {!user && (
                    <button
                      type="button"
                      onClick={() => onNavigate({ view: 'auth' })}
                      className="text-xs font-semibold text-sky-700 hover:underline"
                    >
                      ورود سریع به حساب کاربری
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label htmlFor="ship-name" className="block text-xs font-semibold text-slate-700">
                      نام و نام خانوادگی
                    </label>
                    <input
                      id="ship-name"
                      required
                      value={shipping.fullName}
                      onChange={(e) => setShipping({ ...shipping, fullName: e.target.value })}
                      placeholder="مثلاً علی رضایی"
                      className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="ship-phone" className="block text-xs font-semibold text-slate-700">
                      شماره موبایل (جهت ارسال پیامک سفارش)
                    </label>
                    <input
                      id="ship-phone"
                      required
                      dir="ltr"
                      value={shipping.phone}
                      onChange={(e) => setShipping({ ...shipping, phone: e.target.value })}
                      placeholder="09123456789"
                      className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-left tabular-nums focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="ship-city" className="block text-xs font-semibold text-slate-700">
                      استان و شهر
                    </label>
                    <input
                      id="ship-city"
                      required
                      value={shipping.city}
                      onChange={(e) => setShipping({ ...shipping, city: e.target.value })}
                      placeholder="تهران"
                      className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="ship-postal" className="block text-xs font-semibold text-slate-700">
                      کد پستی ۱۰ رقمی
                    </label>
                    <input
                      id="ship-postal"
                      required
                      dir="ltr"
                      value={shipping.postalCode}
                      onChange={(e) => setShipping({ ...shipping, postalCode: e.target.value })}
                      placeholder="1511934512"
                      className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-left tabular-nums focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="ship-address" className="block text-xs font-semibold text-slate-700">
                    آدرس کامل پستی
                  </label>
                  <textarea
                    id="ship-address"
                    required
                    rows={3}
                    value={shipping.address}
                    onChange={(e) => setShipping({ ...shipping, address: e.target.value })}
                    placeholder="خیابان، کوچه، پلاک، طبقه و واحد..."
                    className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>

                {formError && (
                  <p role="alert" className="text-xs font-semibold text-rose-600">
                    {formError}
                  </p>
                )}
              </form>
            </div>

            {/* Order Summary + Payment Gateway Selection + Coupon */}
            <div className="lg:col-span-5 liquid-glass-strong rounded-3xl p-6 sm:p-7 space-y-6 lg:sticky lg:top-24">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h2 className="text-base font-bold text-slate-950">روش پرداخت و خلاصه فاکتور</h2>
                {isSandboxPaymentMode && (
                  <span
                    data-testid="checkout-sandbox-badge"
                    className="inline-flex items-center px-2.5 py-1 rounded-full bg-amber-100 border border-amber-300 text-amber-900 text-[11px] font-extrabold"
                  >
                    پرداخت آزمایشی
                  </span>
                )}
              </div>

              {/* Payment Gateway Toggle */}
              <div className="grid grid-cols-1 gap-3">
                <button
                  type="button"
                  onClick={() => setPaymentMethod('cash')}
                  aria-pressed={paymentMethod === 'cash'}
                  className={`text-right p-4 rounded-2xl border-2 transition-all flex items-start gap-3 ${
                    paymentMethod === 'cash'
                      ? 'border-indigo-500 bg-indigo-50/40 shadow-sm'
                      : 'border-indigo-100/80 bg-white/70 hover:border-indigo-300'
                  }`}
                >
                  <Wallet className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <div className="text-sm font-bold text-slate-950">
                      پرداخت آنلاین نقدی (زرین‌پال)
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      با اعمال کامل تخفیف محصولات و امکان استفاده از کد تخفیف
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPaymentMethod('snapppay');
                    setAppliedCoupon(undefined);
                    setCouponFeedback(null);
                  }}
                  aria-pressed={paymentMethod === 'snapppay'}
                  className={`text-right p-4 rounded-2xl border-2 transition-all flex items-start gap-3 ${
                    paymentMethod === 'snapppay'
                      ? 'border-violet-500 bg-violet-50/50 shadow-sm'
                      : 'border-indigo-100/80 bg-white/70 hover:border-indigo-300'
                  }`}
                >
                  <CreditCard className="h-5 w-5 text-sky-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <div className="text-sm font-bold text-slate-950">
                      پرداخت اقساطی اسنپ‌پی ({toPersianDigits(installmentCount)} قسط)
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      محاسبه بر اساس قیمت اصلی کالا بدون تخفیف نقدی
                    </div>
                  </div>
                </button>
              </div>

              {paymentMethod === 'snapppay' && (
                <div
                  role="alert"
                  className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 flex items-start gap-2.5 text-xs text-amber-950 leading-6"
                >
                  <AlertCircle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <p className="font-bold">
                      {publicIntegrations.snappPayCommissionNotice || SNAPP_PAY_COMMISSION_NOTICE}
                    </p>
                    <p className="tabular-nums mt-0.5">
                      مبلغ هر قسط: <strong>{formatToman(totals.monthlyInstallment)}</strong>
                    </p>
                  </div>
                </div>
              )}

              {/* Coupon Form (Cash Only) */}
              {paymentMethod === 'cash' && (
                <form onSubmit={handleApplyCoupon} className="space-y-2">
                  <label htmlFor="coupon-input" className="block text-xs font-semibold text-slate-700">
                    کد تخفیف دارید؟ (مثال: AVATECH10)
                  </label>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Tag
                        className="h-4 w-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2"
                        aria-hidden="true"
                      />
                      <input
                        id="coupon-input"
                        value={couponInput}
                        onChange={(e) => setCouponInput(e.target.value)}
                        placeholder="کد تخفیف را وارد کنید"
                        className="w-full pr-9 pl-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm uppercase focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    </div>
                    <button
                      type="submit"
                      className="btn-gradient-primary px-5 py-2.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0"
                    >
                      اعمال کد
                    </button>
                  </div>
                  {couponFeedback && (
                    <p
                      className={`text-xs font-medium ${
                        couponFeedback.type === 'ok' ? 'text-emerald-700' : 'text-rose-600'
                      }`}
                    >
                      {couponFeedback.text}
                    </p>
                  )}
                </form>
              )}

              {/* Financial Breakdown */}
              <div className="space-y-2.5 pt-4 border-t border-indigo-100/80 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>جمع قیمت اصلی کالاها</span>
                  <span className="tabular-nums">{formatToman(totals.subtotalOriginal)}</span>
                </div>
                {totals.productDiscountTotal > 0 && (
                  <div className="flex justify-between text-rose-600">
                    <span>تخفیف نقدی کالاها</span>
                    <span className="tabular-nums">− {formatToman(totals.productDiscountTotal)}</span>
                  </div>
                )}
                {effectiveCouponDiscount > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>کد تخفیف ({appliedCoupon?.code})</span>
                    <span className="tabular-nums">− {formatToman(effectiveCouponDiscount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-slate-600">
                  <span>هزینه ارسال بیمه‌شده</span>
                  <span className="text-emerald-700 font-semibold">رایگان</span>
                </div>
                <div className="flex justify-between items-center pt-3 border-t border-indigo-100 text-base font-extrabold text-slate-950">
                  <span>مبلغ قابل پرداخت</span>
                  <span className="tabular-nums text-rose-600">{formatToman(effectiveFinalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                form="checkout-form"
                disabled={submitting}
                className="btn-gradient-primary w-full py-3.5 rounded-full text-sm font-bold disabled:opacity-50"
              >
                {submitting
                  ? 'در حال انتقال به درگاه...'
                  : paymentMethod === 'snapppay'
                  ? 'پرداخت اقساطی با اسنپ‌پی'
                  : 'پرداخت نقدی با درگاه زرین‌پال'}
              </button>

              <p className="text-[11px] text-slate-500 flex items-center gap-1.5 leading-5">
                <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
                <span>پیامک تایید نهایی سفارش بلافاصله پس از تایید صحیح پرداخت ارسال می‌شود.</span>
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Payment Gateway Verification Modal */}
      {pendingGateway && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="gateway-title"
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="liquid-glass-strong rounded-[2rem] max-w-md w-full p-7 space-y-6 bg-white">
            <div className="space-y-1.5 text-center">
              {pendingGateway.isSandbox && (
                <div className="flex justify-center">
                  <span className="inline-flex items-center px-3 py-1 rounded-full bg-amber-100 border border-amber-300 text-amber-900 text-[11px] font-extrabold">
                    پرداخت آزمایشی
                  </span>
                </div>
              )}
              <div className="text-xs font-semibold text-sky-700">
                {pendingGateway.provider === 'snapppay'
                  ? 'درگاه اعتباری اسنپ‌پی'
                  : 'درگاه پرداخت اینترنتی زرین‌پال'}
              </div>
              <h2 id="gateway-title" className="text-xl font-extrabold text-slate-950">
                تایید پرداخت سفارش {pendingGateway.order.orderNumber}
              </h2>
              <p className="text-xs text-slate-500">
                شناسه مرجع درگاه: <span className="font-mono">{pendingGateway.authority}</span>
              </p>
            </div>

            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">پذیرنده:</span>
                <span className="font-bold text-slate-900">فروشگاه آنلاین آواتک</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">مبلغ تراکنش:</span>
                <strong className="font-extrabold text-slate-950 tabular-nums">
                  {formatToman(pendingGateway.amount)}
                </strong>
              </div>
              {pendingGateway.provider === 'snapppay' && (
                <div className="flex justify-between text-sky-700 text-xs pt-1 border-t border-slate-200">
                  <span>قسط اول (پرداخت امروز):</span>
                  <strong className="tabular-nums">
                    {formatToman(Math.ceil(pendingGateway.amount / installmentCount))}
                  </strong>
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                disabled={verifying}
                onClick={() => handleVerifyGateway('success')}
                className="w-full py-3.5 rounded-2xl bg-emerald-600 text-white text-sm font-bold hover:bg-emerald-700 disabled:opacity-50 transition-colors"
              >
                {verifying ? 'در حال تایید تراکنش...' : 'تایید و تکمیل پرداخت موفق'}
              </button>
              <button
                type="button"
                disabled={verifying}
                onClick={() => handleVerifyGateway('failed')}
                className="w-full py-3 rounded-2xl bg-white border border-rose-200 text-rose-600 text-sm font-semibold hover:bg-rose-50 disabled:opacity-50 transition-colors"
              >
                انصراف / خطای پرداخت (بدون ارسال پیامک)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

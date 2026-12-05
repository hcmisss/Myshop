import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Crown,
  Headphones,
  LogOut,
  MapPin,
  Palette,
  Pencil,
  Save,
  Tag,
  Truck,
  User as UserIcon,
  Wallet,
  XCircle,
} from 'lucide-react';
import type {
  CategoryItem,
  Order,
  Product,
  ShippingStatus,
  SiteConfig,
  UserAccount,
} from '../types/store';
import type { AppRoute } from '../components/Header';
import { api } from '../services/api';
import { AmbientOrbs } from '../components/AmbientOrbs';
import { ProductImage } from '../components/ProductImage';
import { AppearanceStudio } from '../components/AppearanceStudio';
import { formatToman, toPersianDigits } from '../utils/pricing';

interface UserDashboardPageProps {
  user: UserAccount | null;
  siteConfig: SiteConfig;
  products: Product[];
  categories?: CategoryItem[];
  onLiveSiteConfigChange: (next: SiteConfig) => void;
  onSaveSiteConfig: (next: SiteConfig) => Promise<void>;
  onResetSiteConfig: () => Promise<void>;
  onUserUpdated: (user: UserAccount) => void;
  onLogout: () => void;
  onNavigate: (route: AppRoute) => void;
}

const SHIPPING_STEPS: { id: ShippingStatus; label: string }[] = [
  { id: 'registered', label: 'ثبت سفارش' },
  { id: 'processing', label: 'پردازش' },
  { id: 'packaging', label: 'بسته‌بندی' },
  { id: 'shipped', label: 'در حال ارسال (پست)' },
  { id: 'delivered', label: 'تحویل شده' },
];

const SHIPPING_BADGE: Record<ShippingStatus, { label: string; badgeClass: string }> = {
  registered: { label: 'ثبت سفارش', badgeClass: 'bg-slate-600 text-white' },
  processing: { label: 'در حال پردازش', badgeClass: 'bg-indigo-600 text-white' },
  packaging: { label: 'در حال بسته‌بندی', badgeClass: 'bg-amber-500 text-white' },
  shipped: {
    label: 'در حال ارسال (پست)',
    badgeClass: 'bg-gradient-to-l from-amber-500 to-sky-600 text-white',
  },
  delivered: { label: 'تحویل شده', badgeClass: 'bg-emerald-600 text-white' },
  cancelled: { label: 'لغو شده', badgeClass: 'bg-rose-600 text-white' },
};

const shamsiDateFormatter = new Intl.DateTimeFormat('fa-IR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

export function UserDashboardPage({
  user,
  siteConfig,
  products,
  categories,
  onLiveSiteConfigChange,
  onSaveSiteConfig,
  onResetSiteConfig,
  onUserUpdated,
  onLogout,
  onNavigate,
}: UserDashboardPageProps) {
  /* Default to Appearance Studio immediately so the user can customize everything right away from پنل کاربری */
  const [panelTab, setPanelTab] = useState<'appearance' | 'account'>('appearance');
  const [orders, setOrders] = useState<Order[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [showProfileEditor, setShowProfileEditor] = useState(false);
  const [activeSection, setActiveSection] = useState<'orders' | 'address' | 'coupons'>('orders');

  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [city, setCity] = useState(user?.city ?? '');
  const [address, setAddress] = useState(user?.address ?? '');
  const [postalCode, setPostalCode] = useState(user?.postalCode ?? '');
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!user) return;
    setFullName(user.fullName);
    setEmail(user.email);
    setCity(user.city);
    setAddress(user.address);
    setPostalCode(user.postalCode);

    setLoadingOrders(true);
    api
      .getUserOrders()
      .then((res) => setOrders(res.orders))
      .catch(() => {})
      .finally(() => setLoadingOrders(false));
  }, [user]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveMsg(null);
    try {
      const res = await api.updateProfile({ fullName, email, city, address, postalCode });
      onUserUpdated(res.user);
      setSaveMsg({ type: 'ok', text: 'اطلاعات کاربری شما با موفقیت ذخیره شد.' });
    } catch (err) {
      setSaveMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'خطا در ذخیره اطلاعات.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="relative isolate pb-14">
      <AmbientOrbs variant="hero" />

      {/* Top Panel Header & Clean 2-Tab Navigation */}
      <div className="liquid-mesh-stage border-b border-white/80 pt-6 pb-7">
        <div className="relative z-10 mx-auto max-w-[1320px] px-4 sm:px-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-extrabold text-indigo-700">مرکز مدیریت و شخصی‌سازی فروشگاه</p>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950">پنل کاربری {siteConfig.header.brandName}</h1>
            </div>

            {/* Clean Primary Mode Switcher */}
            <div
              role="tablist"
              aria-label="بخش‌های پنل کاربری"
              className="inline-flex items-center gap-1.5 p-1.5 rounded-2xl bg-white/80 border border-white shadow-xs backdrop-blur-xl self-start sm:self-auto"
            >
              <button
                type="button"
                role="tab"
                aria-selected={panelTab === 'appearance'}
                data-testid="user-panel-appearance-tab"
                onClick={() => setPanelTab('appearance')}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold transition-all ${
                  panelTab === 'appearance'
                    ? 'btn-gradient-primary shadow-sm'
                    : 'text-slate-700 hover:bg-indigo-50/70'
                }`}
              >
                <Palette className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>تنظیمات ظاهر و چیدمان سایت</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={panelTab === 'account'}
                data-testid="user-panel-account-tab"
                onClick={() => setPanelTab('account')}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold transition-all ${
                  panelTab === 'account'
                    ? 'btn-gradient-primary shadow-sm'
                    : 'text-slate-700 hover:bg-indigo-50/70'
                }`}
              >
                <UserIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>پروفایل و سفارش‌های من</span>
              </button>
            </div>
          </div>

          {/* Frosted Identity Card when viewing account & signed in */}
          {panelTab === 'account' && user && (
            <div className="liquid-glass-inner rounded-[1.85rem] p-5 sm:p-7 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
              <div className="flex items-center gap-4">
                <div className="h-16 w-16 rounded-full bg-gradient-to-br from-indigo-500 via-purple-500 to-sky-400 text-white text-2xl font-extrabold flex items-center justify-center shadow-md shrink-0">
                  {user.fullName.slice(0, 1)}
                </div>
                <div className="space-y-1">
                  <h2 className="text-lg sm:text-xl font-extrabold text-slate-950">
                    {user.fullName}
                  </h2>
                  <div className="text-sm font-semibold text-slate-700 tabular-nums" dir="ltr">
                    {toPersianDigits(user.phone)}
                  </div>
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white/75 border border-white text-xs font-bold text-indigo-900">
                    <Crown className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                    <span>کاربر وفادار: VIP</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowProfileEditor((prev) => !prev)}
                className="btn-gradient-primary inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold whitespace-nowrap shrink-0"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{showProfileEditor ? 'بستن ویرایش اطلاعات' : 'ویرایش اطلاعات'}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* TAB 1: FULL VISUAL APPEARANCE & LAYOUT STUDIO */}
      {panelTab === 'appearance' && (
        <div className="relative z-10 mx-auto max-w-[1320px] px-4 sm:px-6 pt-7">
          <AppearanceStudio
            siteConfig={siteConfig}
            products={products}
            categories={categories}
            mode="user-panel"
            onLiveChange={onLiveSiteConfigChange}
            onSave={onSaveSiteConfig}
            onReset={onResetSiteConfig}
            onPreviewHome={() => onNavigate({ view: 'home' })}
          />
        </div>
      )}

      {/* TAB 2: ACCOUNT, ORDERS & PROFILE */}
      {panelTab === 'account' && !user && (
        <div className="relative z-10 mx-auto max-w-lg px-5 pt-10">
          <div className="liquid-glass-strong rounded-[2rem] p-9 text-center space-y-5">
            <div className="h-14 w-14 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
              <UserIcon className="h-7 w-7" />
            </div>
            <h2 className="text-xl font-extrabold text-slate-950">ورود به حساب کاربری</h2>
            <p className="text-sm text-slate-600 leading-7">
              برای مشاهده سفارش‌های اخیر، وضعیت پرداخت، مراحل ارسال مرسوله و ویرایش آدرس‌های خود وارد حساب کاربری شوید.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate({ view: 'auth' })}
                className="btn-gradient-primary px-7 py-3 rounded-full text-sm font-bold"
              >
                ورود یا ثبت‌نام با پیامک
              </button>
              <button
                type="button"
                onClick={() => setPanelTab('appearance')}
                className="px-5 py-3 rounded-full bg-white border border-indigo-200 text-indigo-800 text-xs sm:text-sm font-bold hover:bg-indigo-50"
              >
                بازگشت به تنظیمات ظاهر سایت
              </button>
            </div>
          </div>
        </div>
      )}

      {panelTab === 'account' && user && (
        <div className="relative z-10 mx-auto max-w-[1160px] px-4 sm:px-8 pt-8 space-y-8">
          {/* Collapsible Profile & Address Editor */}
          {(showProfileEditor || activeSection === 'address') && (
            <form
              onSubmit={handleSaveProfile}
              className="liquid-glass-strong rounded-3xl p-6 sm:p-7 space-y-5"
            >
              <h2 className="text-base font-extrabold text-slate-950">
                ویرایش مشخصات کاربری و آدرس پیش‌فرض
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="space-y-1">
                  <label htmlFor="prof-name" className="text-xs font-bold text-slate-700">
                    نام و نام خانوادگی
                  </label>
                  <input
                    id="prof-name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full rounded-xl border border-indigo-100 bg-white px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="prof-email" className="text-xs font-bold text-slate-700">
                    ایمیل
                  </label>
                  <input
                    id="prof-email"
                    dir="ltr"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-xl border border-indigo-100 bg-white px-3.5 py-2.5 text-sm text-left focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="prof-city" className="text-xs font-bold text-slate-700">
                    شهر
                  </label>
                  <input
                    id="prof-city"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full rounded-xl border border-indigo-100 bg-white px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="prof-postal" className="text-xs font-bold text-slate-700">
                    کد پستی
                  </label>
                  <input
                    id="prof-postal"
                    dir="ltr"
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    className="w-full rounded-xl border border-indigo-100 bg-white px-3.5 py-2.5 text-sm text-left tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <label htmlFor="prof-addr" className="text-xs font-bold text-slate-700">
                  آدرس کامل پستی
                </label>
                <textarea
                  id="prof-addr"
                  rows={2}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full rounded-xl border border-indigo-100 bg-white px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {saveMsg && (
                <p
                  className={`text-xs font-bold ${
                    saveMsg.type === 'ok' ? 'text-emerald-700' : 'text-rose-600'
                  }`}
                >
                  {saveMsg.text}
                </p>
              )}

              <button
                type="submit"
                disabled={saving}
                className="btn-gradient-primary inline-flex items-center gap-2 px-6 py-2.5 rounded-full text-sm font-bold disabled:opacity-50"
              >
                <Save className="h-4 w-4" aria-hidden="true" />
                <span>{saving ? 'در حال ذخیره...' : 'ذخیره اطلاعات'}</span>
              </button>
            </form>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Recent Orders Column */}
            <div className="lg:col-span-8 space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-extrabold text-slate-950">
                  سفارش‌های اخیر ({toPersianDigits(orders.length)})
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'products' })}
                  className="px-3.5 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 text-xs font-bold hover:bg-indigo-100"
                >
                  خرید جدید
                </button>
              </div>

              {loadingOrders ? (
                <div className="liquid-glass rounded-3xl p-10 text-center text-sm text-slate-500">
                  در حال بارگذاری سفارش‌ها...
                </div>
              ) : orders.length === 0 ? (
                <div className="liquid-glass rounded-3xl p-12 text-center space-y-4">
                  <p className="text-base font-bold text-slate-900">هنوز سفارشی ثبت نکرده‌اید</p>
                  <button
                    type="button"
                    onClick={() => onNavigate({ view: 'products' })}
                    className="btn-gradient-primary px-6 py-2.5 rounded-full text-sm font-bold"
                  >
                    مشاهده محصولات فروشگاه
                  </button>
                </div>
              ) : (
                orders.map((order) => {
                  const shipMeta = SHIPPING_BADGE[order.shippingStatus];
                  const currentStepIdx = SHIPPING_STEPS.findIndex(
                    (s) => s.id === order.shippingStatus
                  );
                  const shamsiDate = shamsiDateFormatter.format(new Date(order.createdAt));

                  return (
                    <article
                      key={order.id}
                      className="liquid-glass rounded-[1.75rem] p-5 sm:p-6 space-y-4"
                    >
                      <div className="flex flex-col sm:flex-row-reverse items-start sm:items-center gap-4">
                        {order.items[0] && (
                          <div className="h-24 w-24 sm:h-28 sm:w-28 rounded-2xl overflow-hidden bg-white border border-indigo-50 shrink-0">
                            <ProductImage
                              src={order.items[0].productImage}
                              alt={order.items[0].productTitle}
                              className="h-full w-full object-cover"
                            />
                          </div>
                        )}

                        <div className="flex-1 min-w-0 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h3 className="text-base font-extrabold text-slate-950">
                              {order.items[0]?.productTitle || `سفارش ${order.orderNumber}`}
                              {order.items.length > 1 && (
                                <span className="text-xs font-semibold text-indigo-600 mr-2">
                                  (+{toPersianDigits(order.items.length - 1)} کالای دیگر)
                                </span>
                              )}
                            </h3>
                            <span className="text-xs text-slate-500 tabular-nums">
                              {shamsiDate} · {order.orderNumber}
                            </span>
                          </div>

                          <div className="text-lg font-extrabold text-slate-950 tabular-nums">
                            {formatToman(order.finalPayable)}
                          </div>

                          <div className="space-y-1.5 pt-1 text-xs">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`px-2.5 py-0.5 rounded-lg font-bold ${
                                  order.paymentStatus === 'paid'
                                    ? 'bg-emerald-600 text-white'
                                    : order.paymentStatus === 'failed'
                                      ? 'bg-rose-600 text-white'
                                      : 'bg-amber-500 text-white'
                                }`}
                              >
                                وضعیت پرداخت:
                              </span>
                              <span className="font-bold text-slate-800">
                                {order.paymentStatus === 'paid'
                                  ? order.paymentMethod === 'snapppay'
                                    ? 'موفق (اقساطی اسنپ‌پی)'
                                    : 'موفق (نقدی زرین‌پال)'
                                  : order.paymentStatus === 'failed'
                                    ? 'ناموفق'
                                    : 'در انتظار پرداخت'}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <span className={`px-2.5 py-0.5 rounded-lg font-bold ${shipMeta.badgeClass}`}>
                                وضعیت ارسال:
                              </span>
                              <span className="font-bold text-slate-800">{shipMeta.label}</span>
                              {order.trackingCode && (
                                <span className="text-slate-500">
                                  · کد رهگیری: <strong className="font-mono">{order.trackingCode}</strong>
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-indigo-100/70 space-y-2.5">
                        <div className="flex items-center justify-between text-xs text-slate-600">
                          <span className="inline-flex items-center gap-1.5 font-bold text-slate-800">
                            <Truck className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
                            مراحل ارسال مرسوله
                          </span>
                          {order.smsSent && (
                            <span className="text-emerald-700 font-semibold">
                              پیامک تایید سفارش ارسال شد
                            </span>
                          )}
                        </div>

                        {order.shippingStatus === 'cancelled' ? (
                          <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2 text-xs font-semibold text-rose-700 flex items-center gap-2">
                            <XCircle className="h-4 w-4 shrink-0" />
                            <span>این سفارش لغو شده است.</span>
                          </div>
                        ) : (
                          <div className="grid grid-cols-5 gap-2">
                            {SHIPPING_STEPS.map((step, i) => {
                              const done = i <= currentStepIdx;
                              return (
                                <div key={step.id} className="space-y-1 text-center">
                                  <div
                                    className={`h-1.5 rounded-full ${
                                      done
                                        ? 'bg-gradient-to-l from-indigo-600 to-sky-500'
                                        : 'bg-slate-200'
                                    }`}
                                  />
                                  <span
                                    className={`text-[10px] sm:text-[11px] flex items-center justify-center gap-0.5 ${
                                      done ? 'font-bold text-indigo-900' : 'text-slate-400'
                                    }`}
                                  >
                                    {done && (
                                      <CheckCircle2
                                        className="h-3 w-3 text-indigo-600 hidden sm:inline shrink-0"
                                        aria-hidden="true"
                                      />
                                    )}
                                    <span>{step.label}</span>
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })
              )}
            </div>

            {/* Account Menu Sidebar */}
            <aside className="lg:col-span-4 liquid-glass rounded-[1.75rem] p-5 sm:p-6 space-y-4">
              <h2 className="text-base font-extrabold text-slate-950 pb-2 border-b border-indigo-100/80">
                بخش کاربری
              </h2>

              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => setPanelTab('appearance')}
                  className="w-full flex items-center gap-3 px-3.5 py-3 rounded-2xl text-sm font-extrabold text-indigo-800 bg-indigo-50/80 hover:bg-indigo-100/80 transition-colors text-right"
                >
                  <Palette className="h-4 w-4 text-indigo-600 shrink-0" aria-hidden="true" />
                  <span>تنظیمات ظاهر و چیدمان سایت</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveSection('address');
                    setShowProfileEditor(true);
                  }}
                  className="w-full flex items-center gap-3 px-3.5 py-3 rounded-2xl text-sm font-bold text-slate-800 hover:bg-indigo-50/70 transition-colors text-right"
                >
                  <MapPin className="h-4 w-4 text-purple-600 shrink-0" aria-hidden="true" />
                  <span>آدرس‌های من</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveSection((prev) => (prev === 'coupons' ? 'orders' : 'coupons'))}
                  className="w-full flex items-center gap-3 px-3.5 py-3 rounded-2xl text-sm font-bold text-slate-800 hover:bg-indigo-50/70 transition-colors text-right"
                >
                  <Tag className="h-4 w-4 text-purple-600 shrink-0" aria-hidden="true" />
                  <span>کدهای تخفیف من</span>
                </button>

                {activeSection === 'coupons' && (
                  <div className="rounded-2xl bg-indigo-50/70 border border-indigo-100 p-3.5 text-xs space-y-1.5 text-indigo-950">
                    <div className="font-bold">کدهای تخفیف فعال نقدی:</div>
                    <div className="flex justify-between">
                      <code className="font-mono font-bold">AVATECH10</code>
                      <span>۱۰٪ تخفیف نقدی</span>
                    </div>
                    <div className="flex justify-between">
                      <code className="font-mono font-bold">WELCOME500</code>
                      <span>۵۰۰ هزار تومان هدیه</span>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'cart' })}
                  className="w-full flex items-center gap-3 px-3.5 py-3 rounded-2xl text-sm font-bold text-slate-800 hover:bg-indigo-50/70 transition-colors text-right"
                >
                  <Wallet className="h-4 w-4 text-purple-600 shrink-0" aria-hidden="true" />
                  <span>سبد خرید و تراکنش‌ها</span>
                </button>

                <a
                  href={`tel:${siteConfig.supportSection.generalPhone}`}
                  className="w-full flex items-center gap-3 px-3.5 py-3 rounded-2xl text-sm font-bold text-slate-800 hover:bg-indigo-50/70 transition-colors text-right"
                >
                  <Headphones className="h-4 w-4 text-purple-600 shrink-0" aria-hidden="true" />
                  <span>پشتیبانی و تماس سریع</span>
                </a>

                <button
                  type="button"
                  onClick={onLogout}
                  className="w-full flex items-center gap-3 px-3.5 py-3 rounded-2xl text-sm font-bold text-rose-600 hover:bg-rose-50 transition-colors text-right"
                >
                  <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>خروج از حساب</span>
                </button>
              </div>
            </aside>
          </div>
        </div>
      )}
    </div>
  );
}

import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  Clock,
  Database,
  FolderTree,
  Lock,
  MessageSquare,
  Package,
  Palette,
  Plug,
  Save,
  Settings,
  ShoppingCart,
  Tag,
  Trash2,
  Users,
} from 'lucide-react';
import type {
  CategoryItem,
  Coupon,
  DatabaseStatusInfo,
  IntegrationsConfig,
  Order,
  PaymentStatus,
  Product,
  ProductReview,
  SalesAnalytics,
  ShippingStatus,
  SiteConfig,
  SmsLogEntry,
  StoreSettings,
  UserAccount,
} from '../types/store';
import { api, setAdminToken } from '../services/api';
import { AmbientOrbs } from '../components/AmbientOrbs';
import {
  AdminReviewsManager,
  AdminStoreSettingsForm,
} from '../components/AdminReviewsAndSettings';

const SalesCharts = lazy(() =>
  import('../components/SalesCharts').then((m) => ({ default: m.SalesCharts }))
);
const AppearanceStudio = lazy(() =>
  import('../components/AppearanceStudio').then((m) => ({ default: m.AppearanceStudio }))
);
const AdminProductStudio = lazy(() =>
  import('../components/AdminProductStudio').then((m) => ({ default: m.AdminProductStudio }))
);
const AdminCategoryManager = lazy(() =>
  import('../components/AdminCategoryManager').then((m) => ({ default: m.AdminCategoryManager }))
);
const AdminOrdersManager = lazy(() =>
  import('../components/AdminOrdersManager').then((m) => ({ default: m.AdminOrdersManager }))
);
import { formatToman, toPersianDigits } from '../utils/pricing';
import { DEFAULT_APPEARANCE } from '../utils/appearance';
import {
  DEFAULT_CATEGORIES,
  DEFAULT_STORE_SETTINGS,
  computeOrderStats,
  evaluateAdminPasswordStrength,
  getLowStockProducts,
} from '../utils/adminHelpers';

export type AdminTab =
  | 'appearance'
  | 'analytics'
  | 'products'
  | 'categories'
  | 'orders'
  | 'reviews'
  | 'users'
  | 'coupons'
  | 'cms'
  | 'integrations';

const VALID_ADMIN_TABS: ReadonlySet<AdminTab> = new Set<AdminTab>([
  'appearance',
  'analytics',
  'products',
  'categories',
  'orders',
  'reviews',
  'users',
  'coupons',
  'cms',
  'integrations',
]);

function resolveAdminTab(candidate?: string | null): AdminTab {
  if (candidate && VALID_ADMIN_TABS.has(candidate as AdminTab)) {
    return candidate as AdminTab;
  }
  return 'analytics';
}

interface AdminPageProps {
  initialTab?: string;
  onTabChange?: (tab: AdminTab) => void;
  onStorefrontDataChanged: () => Promise<void>;
  onLiveSiteConfigChange?: (next: SiteConfig) => void;
  onPreviewHome?: () => void;
}

const PRESET_STUDIO_IMAGES = [
  { label: 'هدفون پرچمدار تیتانیوم', url: '/src/assets/images/hero_flagship_headphones_1795892181706.jpg' },
  { label: 'موبایل تیتانیوم ۱۶ پرو', url: '/src/assets/images/product_smartphone_pro_1795892180830.jpg' },
  { label: 'لپ‌تاپ اولترابوک آلومینیوم', url: '/src/assets/images/product_laptop_ultrabook_1795892179883.jpg' },
  { label: 'هندزفری بی‌سیم ANC', url: '/src/assets/images/product_earbuds_anc_1795892182908.jpg' },
  { label: 'ساعت هوشمند اولترا', url: '/src/assets/images/product_smartwatch_ultra_1795892183229.jpg' },
  { label: 'شارژر مگنتی ۳ در ۱ و پاوربانک', url: '/src/assets/images/product_gadget_charger_1795892183475.jpg' },
  { label: 'اسپیکر پرتابل بوم‌باکس', url: '/src/assets/images/studio_boombox_speaker_1795985017533.jpg' },
  { label: 'اسپیکر خانگی شیشه‌ای آئورا', url: '/src/assets/images/studio_aura_speaker_1795985015499.jpg' },
  { label: 'پکیج هدیه هدفون و اسپیکر', url: '/src/assets/images/studio_gift_audio_set_1795985017763.jpg' },
  { label: 'پاوربانک ۶۵ وات دیجیتال + شارژر', url: '/src/assets/images/studio_powerbank_65w_1795985019592.jpg' },
  { label: 'پاوربانک آلومینیومی نقره‌ای', url: '/src/assets/images/studio_powerbank_silver_1795985020013.jpg' },
  { label: 'گلس سرامیکی مات و پرایوسی', url: '/src/assets/images/studio_screen_protector_1795985019916.jpg' },
];

export function AdminPage({
  initialTab,
  onTabChange,
  onStorefrontDataChanged,
  onLiveSiteConfigChange,
  onPreviewHome,
}: AdminPageProps) {
  const [authStatus, setAuthStatus] = useState<{
    envConfigured: boolean;
    claimed: boolean;
    authenticated: boolean;
    productionClaimDisabled?: boolean;
    setupTokenRequired?: boolean;
  } | null>(null);
  const [passwordInput, setPasswordInput] = useState('');
  const [setupTokenInput, setSetupTokenInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const [tab, setTab] = useState<AdminTab>(() => resolveAdminTab(initialTab));
  const [loadingDash, setLoadingDash] = useState(false);
  const [toast, setToast] = useState('');

  useEffect(() => {
    if (initialTab && VALID_ADMIN_TABS.has(initialTab as AdminTab)) {
      setTab(initialTab as AdminTab);
    }
  }, [initialTab]);

  const handleSelectTab = (nextTab: AdminTab) => {
    setTab(nextTab);
    onTabChange?.(nextTab);
  };

  // Dashboard Data
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>(DEFAULT_CATEGORIES);
  const [orders, setOrders] = useState<Order[]>([]);
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [siteConfig, setSiteConfig] = useState<SiteConfig | null>(null);
  const [storeSettings, setStoreSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);
  const [integrations, setIntegrations] = useState<IntegrationsConfig | null>(null);
  const [dbStatus, setDbStatus] = useState<DatabaseStatusInfo | null>(null);
  const [smsLogs, setSmsLogs] = useState<SmsLogEntry[]>([]);
  const [analytics, setAnalytics] = useState<SalesAnalytics | null>(null);

  // Coupon Form
  const [newCouponCode, setNewCouponCode] = useState('');
  const [newCouponType, setNewCouponType] = useState<'percent' | 'fixed'>('percent');
  const [newCouponValue, setNewCouponValue] = useState(10);
  const [newCouponMin, setNewCouponMin] = useState(2_000_000);
  const [newCouponDesc, setNewCouponDesc] = useState('');

  // Integration Test Feedback & Torob Preview
  const [testFeedback, setTestFeedback] = useState<Record<string, string>>({});
  const [torobPreview, setTorobPreview] = useState<string>('');
  const [currentAdminPassword, setCurrentAdminPassword] = useState('');
  const [newAdminPassword, setNewAdminPassword] = useState('');
  const [confirmAdminPassword, setConfirmAdminPassword] = useState('');
  const [adminPassMsg, setAdminPassMsg] = useState('');
  const [adminPassError, setAdminPassError] = useState('');

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3400);
  };

  const loadDashboard = async () => {
    setLoadingDash(true);
    try {
      const data = await api.adminDashboard();
      setProducts(data.products);
      setCategories(
        data.categories && data.categories.length > 0 ? data.categories : DEFAULT_CATEGORIES
      );
      setOrders(data.orders);
      setReviews(data.reviews ?? []);
      setUsers(data.users);
      setCoupons(data.coupons);
      setSiteConfig(data.siteConfig);
      setStoreSettings(data.storeSettings ?? DEFAULT_STORE_SETTINGS);
      setIntegrations(data.integrations);
      setDbStatus(data.dbStatus ?? null);
      setSmsLogs(data.smsLogs);
      setAnalytics(data.analytics);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'خطا در بارگذاری اطلاعات پنل.');
    } finally {
      setLoadingDash(false);
    }
  };

  const lowStockProducts = useMemo(
    () => getLowStockProducts(products, storeSettings.lowStockThreshold),
    [products, storeSettings.lowStockThreshold]
  );

  const orderStats = useMemo(() => computeOrderStats(orders), [orders]);

  useEffect(() => {
    api
      .adminAuthStatus()
      .then((status) => {
        setAuthStatus(status);
        if (status.authenticated) {
          loadDashboard();
        }
      })
      .catch(() => {});
  }, []);

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      const isFirstRunSetup =
        authStatus &&
        !authStatus.envConfigured &&
        !authStatus.claimed &&
        !authStatus.productionClaimDisabled;
      const res = isFirstRunSetup
        ? await api.adminClaim(passwordInput, setupTokenInput || undefined)
        : await api.adminLogin(passwordInput);
      setAdminToken(res.token);
      setAuthStatus((prev) =>
        prev
          ? { ...prev, claimed: true, authenticated: true, setupTokenRequired: false }
          : { envConfigured: false, claimed: true, authenticated: true }
      );
      setPasswordInput('');
      setSetupTokenInput('');
      if (initialTab && VALID_ADMIN_TABS.has(initialTab as AdminTab)) {
        setTab(initialTab as AdminTab);
      }
      await loadDashboard();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'احراز هویت ناموفق بود.');
    } finally {
      setAuthLoading(false);
    }
  };

  // ---- Product Handlers ----
  const handleCreateProduct = async (payload: Partial<Product>) => {
    const res = await api.adminCreateProduct(payload);
    setProducts(res.products);
    flash('محصول جدید با موفقیت به فروشگاه اضافه شد.');
    await onStorefrontDataChanged();
  };

  const handleUpdateProduct = async (id: string, payload: Partial<Product>) => {
    const res = await api.adminUpdateProduct(id, payload);
    setProducts(res.products);
    flash('ویرایش محصول با موفقیت ذخیره شد.');
    await onStorefrontDataChanged();
  };

  const handleDeleteProduct = async (id: string) => {
    const res = await api.adminDeleteProduct(id);
    setProducts(res.products);
    flash('محصول از فروشگاه حذف شد.');
    await onStorefrontDataChanged();
  };

  // ---- Category Handlers ----
  const handleCreateCategory = async (payload: Partial<CategoryItem>) => {
    const res = await api.adminCreateCategory(payload);
    setCategories(res.categories);
    flash('دسته‌بندی جدید با موفقیت ایجاد شد.');
    await onStorefrontDataChanged();
  };

  const handleUpdateCategory = async (id: string, payload: Partial<CategoryItem>) => {
    const res = await api.adminUpdateCategory(id, payload);
    setCategories(res.categories);
    flash('دسته‌بندی بروزرسانی شد.');
    await onStorefrontDataChanged();
  };

  const handleDeleteCategory = async (id: string) => {
    const res = await api.adminDeleteCategory(id);
    setCategories(res.categories);
    flash('دسته‌بندی حذف شد.');
    await onStorefrontDataChanged();
  };

  const handleReorderCategories = async (orderedIds: string[]) => {
    const res = await api.adminReorderCategories(orderedIds);
    setCategories(res.categories);
    flash('چیدمان دسته‌بندی‌ها ذخیره شد.');
    await onStorefrontDataChanged();
  };

  // ---- Order Handlers ----
  const handleUpdateOrder = async (
    orderId: string,
    payload: {
      paymentStatus?: PaymentStatus;
      shippingStatus?: ShippingStatus;
      trackingCode?: string;
      adminNote?: string;
      sendShippingSms?: boolean;
    }
  ) => {
    try {
      const res = await api.adminUpdateOrder(orderId, payload);
      setOrders(res.orders);
      setAnalytics(res.analytics);
      if (res.smsLogs) {
        setSmsLogs(res.smsLogs);
      }
      if (payload.sendShippingSms) {
        flash('وضعیت سفارش ذخیره و پیامک اطلاع‌رسانی برای مشتری ارسال شد.');
      } else {
        flash('اطلاعات سفارش با موفقیت بروزرسانی شد.');
      }
    } catch (err) {
      flash(err instanceof Error ? err.message : 'خطا در بروزرسانی سفارش.');
    }
  };

  // ---- Review Handlers ----
  const handleUpdateReview = async (
    id: string,
    payload: { approved?: boolean; adminReply?: string }
  ) => {
    const res = await api.adminUpdateReview(id, payload);
    setReviews(res.reviews);
    flash('تغییرات دیدگاه و پاسخ مدیریت ذخیره شد.');
    await onStorefrontDataChanged();
  };

  const handleDeleteReview = async (id: string) => {
    const res = await api.adminDeleteReview(id);
    setReviews(res.reviews);
    flash('دیدگاه حذف شد.');
    await onStorefrontDataChanged();
  };

  // ---- Store Settings Handler ----
  const handleSaveStoreSettings = async (next: StoreSettings) => {
    const res = await api.adminUpdateStoreSettings(next);
    setStoreSettings(res.storeSettings);
    flash('تنظیمات ارسال، انبار، سئو و قوانین فروشگاه ذخیره شد.');
    await onStorefrontDataChanged();
  };

  // ---- User Handlers ----
  const handleUpdateUser = async (userId: string, payload: Partial<UserAccount>) => {
    try {
      const res = await api.adminUpdateUser(userId, payload);
      setUsers(res.users);
      flash('اطلاعات کاربر ذخیره شد.');
    } catch (err) {
      flash(err instanceof Error ? err.message : 'خطا در ویرایش کاربر.');
    }
  };

  // ---- Coupon Handlers ----
  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.adminCreateCoupon({
        code: newCouponCode,
        type: newCouponType,
        value: newCouponValue,
        minOrderAmount: newCouponMin,
        description: newCouponDesc,
      });
      setCoupons(res.coupons);
      setNewCouponCode('');
      setNewCouponDesc('');
      flash('کد تخفیف جدید ساخته شد.');
    } catch (err) {
      flash(err instanceof Error ? err.message : 'خطا در ایجاد کد تخفیف.');
    }
  };

  const handleToggleCoupon = async (coupon: Coupon) => {
    const res = await api.adminUpdateCoupon(coupon.id, { active: !coupon.active });
    setCoupons(res.coupons);
    flash('وضعیت کد تخفیف تغییر یافت.');
  };

  const handleDeleteCoupon = async (id: string) => {
    const res = await api.adminDeleteCoupon(id);
    setCoupons(res.coupons);
    flash('کد تخفیف حذف شد.');
  };

  // ---- CMS Handler ----
  const handleSaveSiteConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!siteConfig) return;
    try {
      const res = await api.adminUpdateSiteConfig(siteConfig);
      setSiteConfig(res.siteConfig);
      await onStorefrontDataChanged();
      flash('تغییرات بنر، متن‌ها، هدر و فوتر در سراسر سایت اعمال شد.');
    } catch (err) {
      flash(err instanceof Error ? err.message : 'خطا در ذخیره محتوای سایت.');
    }
  };

  // ---- Integrations Handler ----
  const handleSaveIntegrations = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!integrations) return;
    try {
      const res = await api.adminUpdateIntegrations(integrations);
      setIntegrations(res.integrations);
      await onStorefrontDataChanged();
      flash('تنظیمات درگاه پرداخت، ترب، اسنپ‌پی و پنل پیامکی ذخیره شد.');
    } catch (err) {
      flash(err instanceof Error ? err.message : 'خطا در ذخیره تنظیمات API.');
    }
  };

  const handleTestService = async (
    service: 'zarinpal' | 'snapppay' | 'torob' | 'sms' | 'postgres'
  ) => {
    try {
      const res = await api.adminTestIntegration(service);
      setTestFeedback((prev) => ({ ...prev, [service]: res.statusText }));
      if (res.dbStatus) {
        setDbStatus(res.dbStatus);
      }
      if (res.smsLog) {
        setSmsLogs((prev) => [res.smsLog!, ...prev]);
      }
      if (service === 'torob') {
        const feed = await api.getTorobFeedPreview();
        setTorobPreview(JSON.stringify(feed, null, 2));
      }
    } catch (err) {
      setTestFeedback((prev) => ({
        ...prev,
        [service]: err instanceof Error ? err.message : 'خطا در تست اتصال.',
      }));
    }
  };

  const handleChangeAdminPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminPassMsg('');
    setAdminPassError('');
    if (newAdminPassword !== confirmAdminPassword) {
      setAdminPassError('رمز عبور جدید و تکرار آن با یکدیگر مطابقت ندارند.');
      return;
    }
    const strength = evaluateAdminPasswordStrength(newAdminPassword);
    if (!strength.valid) {
      setAdminPassError(strength.error || 'رمز عبور جدید شرایط امنیتی لازم را ندارد.');
      return;
    }
    try {
      const res = await api.adminChangePassword(currentAdminPassword, newAdminPassword);
      if (res.token) {
        setAdminToken(res.token);
      }
      setCurrentAdminPassword('');
      setNewAdminPassword('');
      setConfirmAdminPassword('');
      setAdminPassMsg(res.message);
      flash(res.message);
    } catch (err) {
      setAdminPassError(err instanceof Error ? err.message : 'خطا در تغییر رمز مدیریت.');
    }
  };

  const handleAdminLogout = () => {
    setAdminToken(null);
    setAuthStatus((prev) => (prev ? { ...prev, authenticated: false } : null));
  };

  // ---- Admin Auth Gate ----
  if (!authStatus?.authenticated) {
    const isFirstRunSetup =
      authStatus &&
      !authStatus.envConfigured &&
      !authStatus.claimed &&
      !authStatus.productionClaimDisabled;
    const claimStrength = isFirstRunSetup
      ? evaluateAdminPasswordStrength(passwordInput)
      : null;
    return (
      <div className="relative py-16">
        <AmbientOrbs variant="hero" />
        <div className="mx-auto max-w-md px-5">
          <form
            onSubmit={handleAdminSubmit}
            className="liquid-glass-strong rounded-[2rem] p-8 space-y-6"
          >
            <div className="text-center space-y-2">
              <div className="h-12 w-12 rounded-2xl bg-slate-900 text-white flex items-center justify-center mx-auto">
                <Lock className="h-5 w-5" />
              </div>
              <h1 className="text-2xl font-extrabold text-slate-950">
                {isFirstRunSetup ? 'راه‌اندازی اولیه رمز مدیریت' : 'ورود به پنل مدیریت آواتک'}
              </h1>
              <p className="text-xs text-slate-600 leading-6">
                {isFirstRunSetup
                  ? 'برای اولین ورود، یک رمز عبور قوی (حداقل ۱۲ کاراکتر) جهت محافظت از پنل مدیریت تعریف کنید. این رمز به صورت امن (Scrypt) در دیتابیس ذخیره می‌شود.'
                  : 'رمز عبور مدیریت فروشگاه را وارد کنید تا به محصولات، سفارش‌ها، نمودار فروش و تنظیمات API دسترسی پیدا کنید.'}
              </p>
            </div>

            {authError && (
              <p
                role="alert"
                className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-2.5 text-xs font-semibold text-rose-700"
              >
                {authError}
              </p>
            )}

            {isFirstRunSetup && authStatus?.setupTokenRequired && (
              <div className="space-y-1.5">
                <label htmlFor="admin-setup-token" className="block text-xs font-semibold text-slate-700">
                  توکن راه‌اندازی اولیه (ADMIN_SETUP_TOKEN)
                </label>
                <input
                  id="admin-setup-token"
                  type="password"
                  required
                  minLength={24}
                  value={setupTokenInput}
                  onChange={(e) => setSetupTokenInput(e.target.value)}
                  placeholder="توکن ۲۴+ کاراکتری تنظیم‌شده روی سرور"
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="admin-pass" className="block text-xs font-semibold text-slate-700">
                {isFirstRunSetup ? 'تعریف رمز عبور مدیریت (۱۲ تا ۱۲۸ کاراکتر)' : 'رمز عبور مدیریت'}
              </label>
              <input
                id="admin-pass"
                type="password"
                required
                minLength={isFirstRunSetup ? 12 : 6}
                maxLength={128}
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
              {isFirstRunSetup && passwordInput.length > 0 && claimStrength && (
                <p
                  className={`text-[11px] font-semibold ${
                    claimStrength.valid ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  قدرت رمز: {claimStrength.label}
                  {claimStrength.error ? ` — ${claimStrength.error}` : ''}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={authLoading}
              className="w-full py-3.5 rounded-2xl bg-slate-950 text-white text-sm font-bold hover:bg-slate-800 disabled:opacity-50"
            >
              {authLoading
                ? 'در حال بررسی...'
                : isFirstRunSetup
                ? 'ثبت رمز مدیریت و ورود به پنل'
                : 'ورود به پنل مدیریت'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const pendingReviewsCount = reviews.filter((r) => r.approved === false).length;

  const tabs: {
    id: AdminTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
    featured?: boolean;
  }[] = [
    { id: 'appearance', label: 'مدیریت ظاهر صفحه', icon: <Palette className="h-4 w-4" />, featured: true },
    { id: 'analytics', label: 'داشبورد و آمار', icon: <BarChart3 className="h-4 w-4" /> },
    { id: 'products', label: 'محصولات و انبار', icon: <Package className="h-4 w-4" />, badge: lowStockProducts.length || undefined },
    { id: 'categories', label: 'دسته‌بندی‌ها', icon: <FolderTree className="h-4 w-4" /> },
    { id: 'orders', label: 'مدیریت سفارش‌ها', icon: <ShoppingCart className="h-4 w-4" />, badge: orderStats.processingCount || undefined },
    { id: 'reviews', label: 'نظرات مشتریان', icon: <MessageSquare className="h-4 w-4" />, badge: pendingReviewsCount || undefined },
    { id: 'users', label: 'کاربران', icon: <Users className="h-4 w-4" /> },
    { id: 'coupons', label: 'کدهای تخفیف', icon: <Tag className="h-4 w-4" /> },
    { id: 'cms', label: 'تنظیمات فروشگاه و متن‌ها', icon: <Settings className="h-4 w-4" /> },
    { id: 'integrations', label: 'API درگاه، ترب و پیامک', icon: <Plug className="h-4 w-4" /> },
  ];

  return (
    <div className="relative py-8 sm:py-12">
      <AmbientOrbs variant="subtle" />

      <div className="mx-auto max-w-[1280px] px-5 sm:px-8 space-y-8">
        {/* Header & Toast */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-sky-700">مرکز کنترل کامل فروشگاه</p>
            <h1 className="text-3xl font-extrabold text-slate-950 mt-1">پنل مدیریت ادمین</h1>
          </div>
          <div className="flex items-center gap-3">
            {toast && (
              <div
                role="status"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{toast}</span>
              </div>
            )}
            <button
              type="button"
              onClick={handleAdminLogout}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:border-rose-300 hover:text-rose-700 transition-colors"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>قفل و خروج از پنل</span>
            </button>
          </div>
        </div>

        {/* Admin Tab Navigation */}
        <div
          role="tablist"
          aria-label="بخش‌های پنل مدیریت"
          className="liquid-glass rounded-2xl p-2 flex items-center gap-1.5 overflow-x-auto"
        >
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              data-testid={`admin-tab-${t.id}`}
              onClick={() => handleSelectTab(t.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all whitespace-nowrap shrink-0 ${
                tab === t.id
                  ? t.featured
                    ? 'btn-gradient-primary shadow-sm font-extrabold'
                    : 'bg-slate-950 text-white shadow-xs'
                  : t.featured
                  ? 'bg-indigo-50 text-indigo-800 border border-indigo-200/80 hover:bg-indigo-100 font-bold'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-950'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
              {t.badge !== undefined && t.badge > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums ${
                    tab === t.id
                      ? 'bg-white/20 text-white'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {toPersianDigits(t.badge)}
                </span>
              )}
            </button>
          ))}
        </div>

        {loadingDash && (
          <div className="text-center py-12 text-sm text-slate-500">در حال بارگذاری اطلاعات...</div>
        )}

        {/* TAB 1: ANALYTICS, OPERATIONAL ALERTS & CHARTS */}
        {!loadingDash && tab === 'analytics' && analytics && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="liquid-glass rounded-3xl p-5 space-y-1">
                <div className="text-xs text-slate-500">کل فروش تایید شده</div>
                <div className="text-xl font-extrabold text-slate-950 tabular-nums">
                  {formatToman(analytics.totalRevenue)}
                </div>
              </div>
              <div className="liquid-glass rounded-3xl p-5 space-y-1">
                <div className="text-xs text-slate-500">تعداد کل سفارش‌ها</div>
                <div className="text-xl font-extrabold text-slate-950 tabular-nums">
                  {toPersianDigits(analytics.totalOrders)} سفارش ({toPersianDigits(analytics.paidOrders)} موفق)
                </div>
              </div>
              <div className="liquid-glass rounded-3xl p-5 space-y-1">
                <div className="text-xs text-slate-500">میانگین ارزش هر سفارش</div>
                <div className="text-xl font-extrabold text-slate-950 tabular-nums">
                  {formatToman(analytics.averageOrderValue)}
                </div>
              </div>
              <div className="liquid-glass rounded-3xl p-5 space-y-1">
                <div className="text-xs text-slate-500">کاربران، دسته‌ها و محصولات</div>
                <div className="text-xl font-extrabold text-slate-950 tabular-nums">
                  {toPersianDigits(users.length)} کاربر · {toPersianDigits(products.length)} کالا · {toPersianDigits(categories.length)} دسته
                </div>
              </div>
            </div>

            {/* Operational Alerts: Low Stock + Pending Fulfillment */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="liquid-glass rounded-3xl p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="h-9 w-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                      <AlertTriangle className="h-4 w-4" />
                    </div>
                    <div>
                      <h2 className="text-sm font-extrabold text-slate-950">
                        هشدار موجودی انبار ({toPersianDigits(lowStockProducts.length)} کالا)
                      </h2>
                      <p className="text-[11px] text-slate-500">
                        کالاهایی با موجودی کمتر یا مساوی {toPersianDigits(storeSettings.lowStockThreshold)} عدد
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab('products')}
                    className="inline-flex items-center gap-1 text-xs font-bold text-indigo-700 hover:underline shrink-0"
                  >
                    <span>مدیریت انبار</span>
                    <ArrowLeft className="h-3.5 w-3.5" />
                  </button>
                </div>

                {lowStockProducts.length === 0 ? (
                  <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-2xl px-3.5 py-2.5 font-semibold">
                    تمامی محصولات فروشگاه موجودی کافی دارند.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-44 overflow-y-auto">
                    {lowStockProducts.slice(0, 5).map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-2 rounded-2xl bg-white/85 border border-amber-200/70 px-3.5 py-2 text-xs"
                      >
                        <span className="font-bold text-slate-800 truncate">{p.title}</span>
                        <span
                          className={`px-2 py-0.5 rounded-lg font-extrabold tabular-nums shrink-0 ${
                            p.stock === 0
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {p.stock === 0 ? 'ناموجود' : `${toPersianDigits(p.stock)} عدد`}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="liquid-glass rounded-3xl p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="h-9 w-9 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
                      <Clock className="h-4 w-4" />
                    </div>
                    <div>
                      <h2 className="text-sm font-extrabold text-slate-950">
                        وضعیت لحظه‌ای پردازش سفارش‌ها
                      </h2>
                      <p className="text-[11px] text-slate-500">
                        سفارش‌های نیازمند پیگیری، بسته‌بندی یا ارسال کد رهگیری
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab('orders')}
                    className="inline-flex items-center gap-1 text-xs font-bold text-indigo-700 hover:underline shrink-0"
                  >
                    <span>ورود به سفارش‌ها</span>
                    <ArrowLeft className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2.5 text-center">
                  <div className="rounded-2xl bg-white/85 border border-indigo-100 p-3">
                    <div className="text-[11px] text-slate-500">در انتظار ارسال</div>
                    <div className="text-lg font-black text-indigo-700 tabular-nums mt-0.5">
                      {toPersianDigits(orderStats.processingCount)}
                    </div>
                  </div>
                  <div className="rounded-2xl bg-white/85 border border-amber-100 p-3">
                    <div className="text-[11px] text-slate-500">در انتظار پرداخت</div>
                    <div className="text-lg font-black text-amber-600 tabular-nums mt-0.5">
                      {toPersianDigits(orderStats.pendingCount)}
                    </div>
                  </div>
                  <div className="rounded-2xl bg-white/85 border border-emerald-100 p-3">
                    <div className="text-[11px] text-slate-500">تحویل موفق</div>
                    <div className="text-lg font-black text-emerald-700 tabular-nums mt-0.5">
                      {toPersianDigits(orderStats.deliveredCount)}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <Suspense fallback={<div className="py-8 text-center text-xs text-slate-400">در حال بارگذاری نمودارها...</div>}>
              <SalesCharts analytics={analytics} />
            </Suspense>
          </div>
        )}

        <Suspense
          fallback={
            <div className="text-center py-12 text-sm text-slate-500">
              در حال آماده‌سازی بخش مدیریت...
            </div>
          }
        >
        {/* TAB 1: VISUAL PAGE BUILDER & APPEARANCE STUDIO */}
        {!loadingDash && tab === 'appearance' && siteConfig && (
          <AppearanceStudio
            siteConfig={siteConfig}
            products={products}
            categories={categories}
            onLiveChange={(next) => {
              setSiteConfig(next);
              onLiveSiteConfigChange?.(next);
            }}
            onSave={async (next) => {
              const res = await api.adminUpdateSiteConfig(next);
              setSiteConfig(res.siteConfig);
              onLiveSiteConfigChange?.(res.siteConfig);
              await onStorefrontDataChanged();
              flash('تغییرات ظاهری و چیدمان کادرها در سراسر سایت منتشر شد.');
            }}
            onReset={async () => {
              const resetConfig: SiteConfig = {
                ...siteConfig,
                appearance: structuredClone(DEFAULT_APPEARANCE),
              };
              const res = await api.adminUpdateSiteConfig(resetConfig);
              setSiteConfig(res.siteConfig);
              onLiveSiteConfigChange?.(res.siteConfig);
              await onStorefrontDataChanged();
              flash('تنظیمات ظاهر سایت به حالت پیش‌فرض بازگردانی شد.');
            }}
            onPreviewHome={onPreviewHome}
          />
        )}

        {/* TAB 3: PRO PRODUCT CREATION & MANAGEMENT STUDIO */}
        {!loadingDash && tab === 'products' && (
          <AdminProductStudio
            products={products}
            categories={categories}
            lowStockThreshold={storeSettings.lowStockThreshold}
            onCreate={handleCreateProduct}
            onUpdate={handleUpdateProduct}
            onDelete={handleDeleteProduct}
          />
        )}

        {/* TAB 4: DYNAMIC CATEGORIES MANAGER */}
        {!loadingDash && tab === 'categories' && (
          <AdminCategoryManager
            categories={categories}
            products={products}
            onCreate={handleCreateCategory}
            onUpdate={handleUpdateCategory}
            onDelete={handleDeleteCategory}
            onReorder={handleReorderCategories}
          />
        )}

        {/* TAB 5: PRO ORDERS MANAGEMENT */}
        {!loadingDash && tab === 'orders' && (
          <AdminOrdersManager
            orders={orders}
            brandName={siteConfig?.header.brandName || 'آواتک'}
            supportPhone={siteConfig?.supportSection.generalPhone || '021-88994400'}
            onUpdateOrder={handleUpdateOrder}
          />
        )}
        </Suspense>

        {/* TAB 6: CUSTOMER REVIEWS MODERATION */}
        {!loadingDash && tab === 'reviews' && (
          <AdminReviewsManager
            reviews={reviews}
            products={products}
            onUpdateReview={handleUpdateReview}
            onDeleteReview={handleDeleteReview}
          />
        )}

        {/* TAB 4: USERS MANAGEMENT */}
        {!loadingDash && tab === 'users' && (
          <div className="space-y-4">
            <h2 className="text-lg font-extrabold text-slate-950">
              مدیریت و ویرایش کاربران ({toPersianDigits(users.length)})
            </h2>
            {users.map((u) => (
              <div
                key={u.id}
                className="liquid-glass rounded-2xl p-5 grid grid-cols-1 md:grid-cols-12 gap-4 items-center"
              >
                <div className="md:col-span-3 space-y-1">
                  <label className="text-[11px] text-slate-500">نام کامل</label>
                  <input
                    defaultValue={u.fullName}
                    onBlur={(e) => handleUpdateUser(u.id, { fullName: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold"
                  />
                </div>
                <div className="md:col-span-2 space-y-1">
                  <div className="text-[11px] text-slate-500">شماره موبایل</div>
                  <div className="text-xs font-bold text-slate-900 tabular-nums" dir="ltr">
                    {u.phone}
                  </div>
                </div>
                <div className="md:col-span-4 space-y-1">
                  <label className="text-[11px] text-slate-500">شهر و آدرس</label>
                  <input
                    defaultValue={u.address}
                    onBlur={(e) => handleUpdateUser(u.id, { address: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                  />
                </div>
                <div className="md:col-span-3 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => handleUpdateUser(u.id, { active: !u.active })}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold ${
                      u.active
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-rose-50 text-rose-700 border border-rose-200'
                    }`}
                  >
                    {u.active ? 'حساب فعال است' : 'حساب غیرفعال'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* TAB 5: COUPONS MANAGEMENT */}
        {!loadingDash && tab === 'coupons' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleCreateCoupon}
              className="lg:col-span-5 liquid-glass rounded-3xl p-6 space-y-4"
            >
              <h2 className="text-base font-extrabold text-slate-950">ایجاد کد تخفیف جدید</h2>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">کد تخفیف (انگلیسی)</label>
                <input
                  required
                  value={newCouponCode}
                  onChange={(e) => setNewCouponCode(e.target.value.toUpperCase())}
                  placeholder="مثلاً NOWRUZ15"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm uppercase"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">نوع تخفیف</label>
                  <select
                    value={newCouponType}
                    onChange={(e) => setNewCouponType(e.target.value as 'percent' | 'fixed')}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"
                  >
                    <option value="percent">درصدی (%)</option>
                    <option value="fixed">مبلغ ثابت (تومان)</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">مقدار تخفیف</label>
                  <input
                    type="number"
                    min={1}
                    value={newCouponValue}
                    onChange={(e) => setNewCouponValue(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm tabular-nums"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">حداقل مبلغ سبد خرید (تومان)</label>
                <input
                  type="number"
                  min={0}
                  value={newCouponMin}
                  onChange={(e) => setNewCouponMin(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">توضیح کوتاه</label>
                <input
                  value={newCouponDesc}
                  onChange={(e) => setNewCouponDesc(e.target.value)}
                  placeholder="تخفیف کمپین فصلی"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"
                />
              </div>
              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-slate-950 text-white text-sm font-bold hover:bg-slate-800"
              >
                ثبت کد تخفیف
              </button>
            </form>

            <div className="lg:col-span-7 space-y-3">
              {coupons.map((cp) => (
                <div
                  key={cp.id}
                  className="liquid-glass rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4"
                >
                  <div>
                    <div className="text-base font-extrabold text-slate-950 font-mono">
                      {cp.code}
                    </div>
                    <div className="text-xs text-slate-600 mt-0.5">
                      {cp.type === 'percent'
                        ? `${toPersianDigits(cp.value)} درصد تخفیف`
                        : formatToman(cp.value)}{' '}
                      · حداقل خرید: {formatToman(cp.minOrderAmount)} · استفاده شده:{' '}
                      {toPersianDigits(cp.usageCount)} بار
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggleCoupon(cp)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
                        cp.active
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {cp.active ? 'فعال' : 'غیرفعال'}
                    </button>
                    <button
                      type="button"
                      aria-label={`حذف کد ${cp.code}`}
                      onClick={() => handleDeleteCoupon(cp.id)}
                      className="p-2 rounded-xl text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 9: STORE OPERATIONS SETTINGS + FULL CMS (HEADER, SUPPORT, ABOUT, FOOTER) */}
        {!loadingDash && tab === 'cms' && siteConfig && (
          <div className="space-y-8">
            <AdminStoreSettingsForm
              settings={storeSettings}
              onSave={handleSaveStoreSettings}
            />

          <form onSubmit={handleSaveSiteConfig} className="space-y-6">
            {/* Header Settings */}
            <div className="liquid-glass rounded-3xl p-6 space-y-4">
              <h2 className="text-base font-extrabold text-slate-950">تنظیمات هدر سایت</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">نام برند در هدر</label>
                  <input
                    value={siteConfig.header.brandName}
                    onChange={(e) =>
                      setSiteConfig({
                        ...siteConfig,
                        header: { ...siteConfig.header, brandName: e.target.value },
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">متن نوار اعلان بالای هدر</label>
                  <input
                    value={siteConfig.header.announcementText}
                    onChange={(e) =>
                      setSiteConfig({
                        ...siteConfig,
                        header: { ...siteConfig.header, announcementText: e.target.value },
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={siteConfig.header.showAnnouncement}
                  onChange={(e) =>
                    setSiteConfig({
                      ...siteConfig,
                      header: { ...siteConfig.header, showAnnouncement: e.target.checked },
                    })
                  }
                />
                <span>نمایش نوار اعلان بالای هدر</span>
              </label>
            </div>

            {/* Homepage Hero Banner Editor */}
            <div className="liquid-glass rounded-3xl p-6 space-y-4">
              <h2 className="text-base font-extrabold text-slate-950">
                ویرایش بنر تبلیغاتی و عکس صفحه اصلی
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label htmlFor="cms-hero-title" className="text-xs font-semibold text-slate-700">
                    تیتر اصلی بنر صفحه اصلی
                  </label>
                  <input
                    id="cms-hero-title"
                    value={siteConfig.heroBanner.title}
                    onChange={(e) =>
                      setSiteConfig({
                        ...siteConfig,
                        heroBanner: { ...siteConfig.heroBanner, title: e.target.value },
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">متن دکمه خرید بنر</label>
                  <input
                    value={siteConfig.heroBanner.ctaText}
                    onChange={(e) =>
                      setSiteConfig({
                        ...siteConfig,
                        heroBanner: { ...siteConfig.heroBanner, ctaText: e.target.value },
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">توضیح کوتاه بنر</label>
                <textarea
                  rows={2}
                  value={siteConfig.heroBanner.shortDescription}
                  onChange={(e) =>
                    setSiteConfig({
                      ...siteConfig,
                      heroBanner: { ...siteConfig.heroBanner, shortDescription: e.target.value },
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm"
                />
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-700">انتخاب عکس بنر صفحه اصلی:</div>
                <div className="flex flex-wrap gap-2">
                  {PRESET_STUDIO_IMAGES.map((img) => (
                    <button
                      key={img.url}
                      type="button"
                      onClick={() =>
                        setSiteConfig({
                          ...siteConfig,
                          heroBanner: { ...siteConfig.heroBanner, imageUrl: img.url },
                        })
                      }
                      className={`px-3 py-1.5 rounded-xl border text-xs ${
                        siteConfig.heroBanner.imageUrl === img.url
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      {img.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Support Advisors & Footer */}
            <div className="liquid-glass rounded-3xl p-6 space-y-4">
              <h2 className="text-base font-extrabold text-slate-950">
                کارشناسان پشتیبانی، درباره فروشگاه و فوتر
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {siteConfig.supportSection.advisors.map((adv, idx) => (
                  <div key={adv.id} className="rounded-2xl bg-white/80 border border-slate-200 p-4 space-y-2">
                    <div className="text-xs font-bold text-slate-800">
                      کارشناس شماره {toPersianDigits(idx + 1)}
                    </div>
                    <input
                      value={adv.name}
                      onChange={(e) => {
                        const advisors = [...siteConfig.supportSection.advisors];
                        advisors[idx] = { ...adv, name: e.target.value };
                        setSiteConfig({
                          ...siteConfig,
                          supportSection: { ...siteConfig.supportSection, advisors },
                        });
                      }}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                      placeholder="نام کارشناس"
                    />
                    <input
                      value={adv.phone}
                      dir="ltr"
                      onChange={(e) => {
                        const advisors = [...siteConfig.supportSection.advisors];
                        advisors[idx] = { ...adv, phone: e.target.value };
                        setSiteConfig({
                          ...siteConfig,
                          supportSection: { ...siteConfig.supportSection, advisors },
                        });
                      }}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-left tabular-nums"
                      placeholder="شماره تماس"
                    />
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">متن درباره ما در فوتر</label>
                  <textarea
                    rows={2}
                    value={siteConfig.footer.aboutText}
                    onChange={(e) =>
                      setSiteConfig({
                        ...siteConfig,
                        footer: { ...siteConfig.footer, aboutText: e.target.value },
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">لینک اینستاگرام در فوتر</label>
                  <input
                    dir="ltr"
                    value={siteConfig.footer.socials.instagram}
                    onChange={(e) =>
                      setSiteConfig({
                        ...siteConfig,
                        footer: {
                          ...siteConfig.footer,
                          socials: { ...siteConfig.footer.socials, instagram: e.target.value },
                        },
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-left"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-7 py-3 rounded-2xl bg-slate-950 text-white text-sm font-bold hover:bg-slate-800"
              >
                <Save className="h-4 w-4" />
                <span>ذخیره و انتشار تغییرات متون و فوتر</span>
              </button>
            </div>
          </form>
          </div>
        )}

        {/* TAB 7: IRANIAN PAYMENT GATEWAY, SNAPP PAY, TOROB API, SMS PANEL & POSTGRESQL 17 */}
        {!loadingDash && tab === 'integrations' && integrations && (
          <div className="space-y-6">
            {/* PostgreSQL 17 (Paasta Cloud) Database Card */}
            <div className="liquid-glass-strong rounded-3xl p-6 space-y-4 border border-sky-200/80">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="h-11 w-11 rounded-2xl bg-sky-600 text-white flex items-center justify-center shadow-sm">
                    <Database className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-extrabold text-slate-950">
                      دیتابیس PostgreSQL 17 (پاستا کلود - Paasta Cloud)
                    </h3>
                    <p className="text-xs text-slate-500">
                      اتصال خودکار از طریق متغیر محیطی{' '}
                      <code className="font-mono text-slate-800">DATABASE_URL</code> و همگام‌سازی تراکنشی ۸ جدول فروشگاهی
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`px-3 py-1 rounded-xl text-xs font-extrabold ${
                      dbStatus?.connected
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-sky-100 text-sky-800'
                    }`}
                  >
                    {dbStatus?.connected
                      ? 'متصل به PostgreSQL 17 (پاستا کلود)'
                      : 'آماده اتصال خودکار در شبکه پاستا کلود'}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleTestService('postgres')}
                    className="px-4 py-2 rounded-xl bg-slate-950 text-white text-xs font-bold hover:bg-slate-800 transition-colors"
                  >
                    تست اتصال و همگام‌سازی PostgreSQL
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="rounded-2xl bg-white/80 border border-slate-200/70 p-3 space-y-1">
                  <span className="text-slate-400 block">Host (شبکه پاستا)</span>
                  <code className="font-mono font-bold text-slate-900 block" dir="ltr">
                    {dbStatus?.host || 'database-62849d78-edc'}:{dbStatus?.port || 5432}
                  </code>
                </div>
                <div className="rounded-2xl bg-white/80 border border-slate-200/70 p-3 space-y-1">
                  <span className="text-slate-400 block">Database / User</span>
                  <code className="font-mono font-bold text-slate-900 block" dir="ltr">
                    {dbStatus?.database || 'paasta'} / {dbStatus?.username || 'paasta'}
                  </code>
                </div>
                <div className="rounded-2xl bg-white/80 border border-slate-200/70 p-3 space-y-1">
                  <span className="text-slate-400 block">موتور ذخیره‌سازی فعلی</span>
                  <span className="font-bold text-slate-900 block">
                    {dbStatus?.connected
                      ? dbStatus.serverVersion || 'PostgreSQL 17'
                      : 'کش محلی + آماده DATABASE_URL'}
                  </span>
                </div>
                <div className="rounded-2xl bg-white/80 border border-slate-200/70 p-3 space-y-1">
                  <span className="text-slate-400 block">جداول رابطه‌ای خودکار</span>
                  <span className="font-bold text-emerald-700 block">
                    {toPersianDigits(dbStatus?.tablesCount ?? 8)} جدول (Products, Orders, ...)
                  </span>
                </div>
              </div>

              {testFeedback.postgres && (
                <p className="text-xs text-sky-900 bg-sky-50 border border-sky-200 rounded-2xl p-3.5 leading-6">
                  {testFeedback.postgres}
                </p>
              )}
            </div>

            {/* Admin Security & Custom Password Change Card */}
            <form
              onSubmit={handleChangeAdminPassword}
              className="liquid-glass rounded-3xl p-6 space-y-4 border border-slate-200/80"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-2xl bg-slate-900 text-white flex items-center justify-center">
                    <Lock className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-base font-extrabold text-slate-950">
                      امنیت پنل مدیریت و تغییر رمز عبور ادمین
                    </h3>
                    <p className="text-xs text-slate-500">
                      نیازمند تایید رمز عبور فعلی، طول ۱۲ تا ۱۲۸ کاراکتر، ذخیره رمزنگاری‌شده (Scrypt) در PostgreSQL 17 و ابطال خودکار نشست‌های قبلی
                    </p>
                  </div>
                </div>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-slate-950 text-white text-xs font-bold hover:bg-slate-800 transition-colors shrink-0"
                >
                  بروزرسانی رمز مدیریت
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">رمز عبور فعلی</label>
                  <input
                    type="password"
                    required
                    value={currentAdminPassword}
                    onChange={(e) => setCurrentAdminPassword(e.target.value)}
                    placeholder="رمز فعلی مدیریت"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">
                    رمز عبور جدید (۱۲ تا ۱۲۸ کاراکتر)
                  </label>
                  <input
                    type="password"
                    minLength={12}
                    maxLength={128}
                    required
                    value={newAdminPassword}
                    onChange={(e) => setNewAdminPassword(e.target.value)}
                    placeholder="حداقل ۱۲ کاراکتر غیرتکراری"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">تکرار رمز عبور جدید</label>
                  <input
                    type="password"
                    minLength={12}
                    maxLength={128}
                    required
                    value={confirmAdminPassword}
                    onChange={(e) => setConfirmAdminPassword(e.target.value)}
                    placeholder="تکرار دقیق رمز جدید"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
              </div>

              {newAdminPassword.length > 0 && (() => {
                const st = evaluateAdminPasswordStrength(newAdminPassword);
                return (
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
                    <span className={st.valid ? 'text-emerald-700' : 'text-amber-700'}>
                      قدرت رمز جدید: {st.label}
                      {st.error ? ` — ${st.error}` : ''}
                    </span>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4].map((lvl) => (
                        <span
                          key={lvl}
                          className={`h-1.5 w-6 rounded-full ${
                            st.score >= lvl
                              ? st.valid
                                ? 'bg-emerald-500'
                                : 'bg-amber-500'
                              : 'bg-slate-200'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                );
              })()}

              {adminPassError && (
                <p className="text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-xl p-3 font-semibold">
                  {adminPassError}
                </p>
              )}
              {adminPassMsg && (
                <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl p-3 font-semibold">
                  {adminPassMsg}
                </p>
              )}
            </form>

            <form onSubmit={handleSaveIntegrations} className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* ZarinPal */}
              <div className="liquid-glass rounded-3xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-extrabold text-slate-950">درگاه پرداخت ایرانی زرین‌پال</h3>
                  <span className="text-xs font-semibold text-sky-700">
                    {integrations.zarinpal.envConfigured
                      ? 'کلید سرور متصل است'
                      : 'حالت آزمایشی (Sandbox)'}
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-6">
                  کلید مرچنت زرین‌پال برای امنیت کامل فقط در متغیر سرور{' '}
                  <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">
                    ZARINPAL_MERCHANT_ID
                  </code>{' '}
                  نگهداری می‌شود و از طریق مسیر سرور <code className="font-mono">/api/payments/*</code> پردازش می‌گردد.
                </p>
                <div className="flex items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold">
                    <input
                      type="checkbox"
                      checked={integrations.zarinpal.enabled}
                      onChange={(e) =>
                        setIntegrations({
                          ...integrations,
                          zarinpal: { ...integrations.zarinpal, enabled: e.target.checked },
                        })
                      }
                    />
                    <span>درگاه فعال باشد</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => handleTestService('zarinpal')}
                    className="px-3.5 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-bold hover:border-slate-900"
                  >
                    تست اتصال زرین‌پال
                  </button>
                </div>
                {testFeedback.zarinpal && (
                  <p className="text-xs text-emerald-700 bg-emerald-50 rounded-xl p-3">
                    {testFeedback.zarinpal}
                  </p>
                )}
              </div>

              {/* SnappPay */}
              <div className="liquid-glass rounded-3xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-extrabold text-slate-950">درگاه اقساطی اسنپ‌پی</h3>
                  <span className="text-xs font-semibold text-sky-700">
                    {integrations.snapppay.envConfigured
                      ? 'کلید سرور متصل است'
                      : 'حالت آزمایشی (Sandbox)'}
                  </span>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">
                    متن اطلاع‌رسانی عدم اعمال تخفیف قسطی
                  </label>
                  <input
                    value={integrations.snapppay.commissionNotice}
                    onChange={(e) =>
                      setIntegrations({
                        ...integrations,
                        snapppay: { ...integrations.snapppay, commissionNotice: e.target.value },
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                  />
                </div>
                <div className="flex items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold">
                    <input
                      type="checkbox"
                      checked={integrations.snapppay.enabled}
                      onChange={(e) =>
                        setIntegrations({
                          ...integrations,
                          snapppay: { ...integrations.snapppay, enabled: e.target.checked },
                        })
                      }
                    />
                    <span>پرداخت ۴ قسطه فعال باشد</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => handleTestService('snapppay')}
                    className="px-3.5 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-bold hover:border-slate-900"
                  >
                    تست اتصال اسنپ‌پی
                  </button>
                </div>
                {testFeedback.snapppay && (
                  <p className="text-xs text-emerald-700 bg-emerald-50 rounded-xl p-3">
                    {testFeedback.snapppay}
                  </p>
                )}
              </div>

              {/* Torob API */}
              <div className="liquid-glass rounded-3xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-extrabold text-slate-950">API ترب (Torob Feed)</h3>
                  <code className="text-xs font-mono text-sky-700 bg-sky-50 px-2 py-0.5 rounded">
                    GET {integrations.torob.feedPath}
                  </code>
                </div>
                <p className="text-xs text-slate-600 leading-6">
                  خروجی استاندارد JSON ترب با قیمت نقدی، قیمت قبل از تخفیف، موجودی و لینک مستقیم تمام محصولات به صورت خودکار بروزرسانی می‌شود.
                </p>
                <div className="flex items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold">
                    <input
                      type="checkbox"
                      checked={integrations.torob.enabled}
                      onChange={(e) =>
                        setIntegrations({
                          ...integrations,
                          torob: { ...integrations.torob, enabled: e.target.checked },
                        })
                      }
                    />
                    <span>فید API ترب فعال باشد</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => handleTestService('torob')}
                    className="px-3.5 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-bold hover:border-slate-900"
                  >
                    بررسی و پیش‌نمایش JSON ترب
                  </button>
                </div>
                {testFeedback.torob && (
                  <p className="text-xs text-emerald-700 bg-emerald-50 rounded-xl p-3">
                    {testFeedback.torob}
                  </p>
                )}
                {torobPreview && (
                  <pre
                    dir="ltr"
                    className="max-h-40 overflow-auto rounded-xl bg-slate-950 text-sky-200 p-3 text-[11px] font-mono text-left"
                  >
                    {torobPreview}
                  </pre>
                )}
              </div>

              {/* SMS Panel API */}
              <div className="liquid-glass rounded-3xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-extrabold text-slate-950">پنل پیامکی (ورود و تایید سفارش)</h3>
                  <span className="text-xs font-semibold text-sky-700">
                    {integrations.sms.envConfigured ? 'ارسال زنده متصل' : 'حالت آزمایشی'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700">سرویس‌دهنده</label>
                    <select
                      value={integrations.sms.provider}
                      onChange={(e) =>
                        setIntegrations({
                          ...integrations,
                          sms: {
                            ...integrations.sms,
                            provider: e.target.value as IntegrationsConfig['sms']['provider'],
                          },
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                    >
                      <option value="kavenegar">کاوه‌نگار (Kavenegar)</option>
                      <option value="melipayamak">ملی‌پیامک (MeliPayamak)</option>
                      <option value="farazsms">فراز اس‌ام‌اس (FarazSMS)</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700">خط ارسال‌کننده</label>
                    <input
                      dir="ltr"
                      value={integrations.sms.senderNumber}
                      onChange={(e) =>
                        setIntegrations({
                          ...integrations,
                          sms: { ...integrations.sms, senderNumber: e.target.value },
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-left tabular-nums"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">
                    قالب پیامک تایید سفارش (فقط پس از پرداخت صحیح ارسال می‌شود)
                  </label>
                  <input
                    value={integrations.sms.orderPaidTemplate}
                    onChange={(e) =>
                      setIntegrations({
                        ...integrations,
                        sms: { ...integrations.sms, orderPaidTemplate: e.target.value },
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                  />
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[11px] text-slate-500">
                    کلید سرور: <code className="font-mono">SMS_API_KEY</code>
                  </span>
                  <button
                    type="button"
                    onClick={() => handleTestService('sms')}
                    className="px-3.5 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-bold hover:border-slate-900"
                  >
                    ارسال پیامک آزمایشی
                  </button>
                </div>
                {testFeedback.sms && (
                  <p className="text-xs text-emerald-700 bg-emerald-50 rounded-xl p-3">
                    {testFeedback.sms}
                  </p>
                )}
              </div>

              <div className="lg:col-span-2 flex justify-end">
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 px-7 py-3 rounded-2xl bg-slate-950 text-white text-sm font-bold hover:bg-slate-800"
                >
                  <Save className="h-4 w-4" />
                  <span>ذخیره تنظیمات درگاه‌ها و API</span>
                </button>
              </div>
            </form>

            {/* Dispatched SMS Log */}
            <div className="liquid-glass rounded-3xl p-6 space-y-4">
              <h3 className="text-base font-extrabold text-slate-950">
                گزارش پیامک‌های ارسال‌شده (ورود و تایید پرداخت موفق)
              </h3>
              <div className="space-y-2.5 max-h-64 overflow-y-auto">
                {smsLogs.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-2xl bg-white/80 border border-slate-200/70 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="space-y-0.5">
                      <span className="font-bold text-slate-900 tabular-nums" dir="ltr">
                        {log.phone}
                      </span>
                      <span className="mx-2 text-slate-300">·</span>
                      <span className="text-slate-700">{log.message}</span>
                    </div>
                    <span className="text-slate-400 shrink-0">
                      {log.type === 'order_confirmed'
                        ? 'تایید سفارش پرداخت‌شده'
                        : log.type === 'shipping_update'
                        ? 'اطلاع‌رسانی وضعیت ارسال'
                        : log.type === 'otp'
                        ? 'کد تایید ورود'
                        : 'پیامک تست'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, ChevronUp } from 'lucide-react';
import type {
  CartItem,
  CategoryItem,
  Order,
  Product,
  ProductReview,
  SiteConfig,
  StoreSettings,
  UserAccount,
} from './types/store';
import { api, hasAdminToken, setUserToken, type PublicIntegrations } from './services/api';
import { Header, type AppRoute } from './components/Header';
import { Footer } from './components/Footer';
import { MobileBottomNav } from './components/MobileBottomNav';
import { AmbientOrbs } from './components/AmbientOrbs';
import { HomePage } from './pages/HomePage';
import {
  DEFAULT_APPEARANCE,
  applyThemeCssVariablesToDocument,
  clearLocalAppearanceOverride,
  loadLocalAppearanceOverride,
  mergeSiteConfigWithLocalOverride,
  normalizeAppearance,
  saveLocalAppearanceOverride,
  type LocalAppearanceOverride,
} from './utils/appearance';
import { DEFAULT_CATEGORIES, DEFAULT_STORE_SETTINGS } from './utils/adminHelpers';

const ProductsPage = lazy(() =>
  import('./pages/ProductsPage').then((m) => ({ default: m.ProductsPage }))
);
const ProductDetailPage = lazy(() =>
  import('./pages/ProductDetailPage').then((m) => ({ default: m.ProductDetailPage }))
);
const CartCheckoutPage = lazy(() =>
  import('./pages/CartCheckoutPage').then((m) => ({ default: m.CartCheckoutPage }))
);
const AuthPage = lazy(() => import('./pages/AuthPage').then((m) => ({ default: m.AuthPage })));
const UserDashboardPage = lazy(() =>
  import('./pages/UserDashboardPage').then((m) => ({ default: m.UserDashboardPage }))
);
const AdminPage = lazy(() => import('./pages/AdminPage').then((m) => ({ default: m.AdminPage })));

const PAGE_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

function RouteFallback() {
  return (
    <div className="mx-auto max-w-[1320px] px-4 sm:px-6 py-16 flex items-center justify-center">
      <div className="liquid-glass rounded-3xl px-6 py-4 flex items-center gap-3 text-sm font-bold text-slate-700">
        <span className="h-4 w-4 rounded-full border-2 border-indigo-600 border-t-transparent animate-spin" />
        <span>در حال آماده‌سازی صفحه...</span>
      </div>
    </div>
  );
}

function parseRouteFromUrl(): AppRoute {
  const pathname = window.location.pathname.replace(/\/+$/, '');
  if (pathname === '/admin') {
    return { view: 'admin' };
  }
  const params = new URLSearchParams(window.location.search);
  const view = params.get('view');
  const id = params.get('id');
  if (view === 'products') {
    return {
      view: 'products',
      category: params.get('category') || undefined,
      query: params.get('q') || undefined,
    };
  }
  if (view === 'product' && id) return { view: 'product', id };
  if (view === 'cart') return { view: 'cart' };
  if (view === 'auth') return { view: 'auth' };
  if (view === 'dashboard') return { view: 'dashboard' };
  if (view === 'admin') return { view: 'admin' };
  return { view: 'home' };
}

function buildUrlFromRoute(route: AppRoute): string {
  if (route.view === 'home') return '/';
  const params = new URLSearchParams();
  params.set('view', route.view);
  if (route.view === 'product') params.set('id', route.id);
  if (route.view === 'products') {
    if (route.category) params.set('category', route.category);
    if (route.query) params.set('q', route.query);
  }
  return `/?${params.toString()}`;
}

function getRouteKey(route: AppRoute): string {
  if (route.view === 'product') return `product-${route.id}`;
  if (route.view === 'products') return `products-${route.category || 'all'}-${route.query || ''}`;
  return route.view;
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() => parseRouteFromUrl());
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>(DEFAULT_CATEGORIES);
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [serverSiteConfig, setServerSiteConfig] = useState<SiteConfig | null>(null);
  const [storeSettings, setStoreSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);
  const [localOverride, setLocalOverride] = useState<LocalAppearanceOverride | null>(() =>
    loadLocalAppearanceOverride()
  );
  const [publicIntegrations, setPublicIntegrations] = useState<PublicIntegrations | null>(null);
  const [user, setUser] = useState<UserAccount | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [bootError, setBootError] = useState('');
  const [showScrollTop, setShowScrollTop] = useState(false);

  const loadBootstrap = useCallback(async () => {
    try {
      const data = await api.bootstrap();
      setProducts(data.products);
      setCategories(
        data.categories && data.categories.length > 0 ? data.categories : DEFAULT_CATEGORIES
      );
      setReviews(data.reviews);
      setServerSiteConfig(data.siteConfig);
      if (data.storeSettings) {
        setStoreSettings(data.storeSettings);
      }
      setPublicIntegrations(data.publicIntegrations);
      if (data.user) {
        setUser(data.user);
      }
      setBootError('');
    } catch (err) {
      setBootError(err instanceof Error ? err.message : 'خطا در اتصال به سرور فروشگاه.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  const effectiveSiteConfig = useMemo<SiteConfig | null>(() => {
    if (!serverSiteConfig) return null;
    return mergeSiteConfigWithLocalOverride(serverSiteConfig, localOverride);
  }, [serverSiteConfig, localOverride]);

  const effectiveAppearance = useMemo(
    () => normalizeAppearance(effectiveSiteConfig?.appearance),
    [effectiveSiteConfig?.appearance]
  );

  /* Live CSS custom properties sync whenever theme/appearance changes */
  useEffect(() => {
    applyThemeCssVariablesToDocument(effectiveAppearance);
  }, [effectiveAppearance]);

  /* Sync SEO document title from storeSettings */
  useEffect(() => {
    if (storeSettings.seoHomeTitle?.trim()) {
      document.title = storeSettings.seoHomeTitle.trim();
    }
  }, [storeSettings.seoHomeTitle]);

  const handleLiveSiteConfigChange = useCallback((nextConfig: SiteConfig) => {
    const nextOverride: LocalAppearanceOverride = {
      appearance: normalizeAppearance(nextConfig.appearance),
      header: nextConfig.header,
      aboutSection: {
        title: nextConfig.aboutSection.title,
        description: nextConfig.aboutSection.description,
      },
      supportPhone: nextConfig.supportSection.generalPhone,
      footerAboutText: nextConfig.footer.aboutText,
    };
    setLocalOverride(nextOverride);
  }, []);

  const handleSaveSiteConfigFromUserPanel = useCallback(async (nextConfig: SiteConfig) => {
    const nextOverride: LocalAppearanceOverride = {
      appearance: normalizeAppearance(nextConfig.appearance),
      header: nextConfig.header,
      aboutSection: {
        title: nextConfig.aboutSection.title,
        description: nextConfig.aboutSection.description,
      },
      supportPhone: nextConfig.supportSection.generalPhone,
      footerAboutText: nextConfig.footer.aboutText,
    };
    setLocalOverride(nextOverride);
    saveLocalAppearanceOverride(nextOverride);

    if (hasAdminToken()) {
      const res = await api.adminUpdateSiteConfig(nextConfig);
      clearLocalAppearanceOverride();
      setLocalOverride(null);
      setServerSiteConfig(res.siteConfig);
    }
  }, []);

  const handleResetSiteConfigFromUserPanel = useCallback(async () => {
    clearLocalAppearanceOverride();
    setLocalOverride(null);
    if (hasAdminToken() && serverSiteConfig) {
      const res = await api.adminUpdateSiteConfig({
        ...serverSiteConfig,
        appearance: structuredClone(DEFAULT_APPEARANCE),
      });
      setServerSiteConfig(res.siteConfig);
    }
  }, [serverSiteConfig]);

  useEffect(() => {
    const onPopState = () => setRoute(parseRouteFromUrl());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const onScroll = () => {
      setShowScrollTop(window.scrollY > 360);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const navigate = useCallback((next: AppRoute) => {
    setRoute(next);
    const nextUrl = buildUrlFromRoute(next);
    window.history.pushState({}, '', nextUrl);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleAddToCart = useCallback(
    (newItem: CartItem, goToCart = false) => {
      setCart((prev) => {
        const existingIdx = prev.findIndex((c) => c.key === newItem.key);
        if (existingIdx !== -1) {
          const copy = [...prev];
          copy[existingIdx] = {
            ...copy[existingIdx],
            quantity: copy[existingIdx].quantity + newItem.quantity,
            paymentMethod: newItem.paymentMethod,
          };
          return copy;
        }
        return [...prev, newItem];
      });
      if (goToCart) {
        navigate({ view: 'cart' });
      }
    },
    [navigate]
  );

  const handleUpdateCartQty = useCallback((key: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => (item.key === key ? { ...item, quantity: item.quantity + delta } : item))
        .filter((item) => item.quantity > 0)
    );
  }, []);

  const handleRemoveCartItem = useCallback((key: string) => {
    setCart((prev) => prev.filter((item) => item.key !== key));
  }, []);

  const handleClearCart = useCallback(() => {
    setCart([]);
  }, []);

  const handleSubmitReview = useCallback(async (productId: string, rating: number, comment: string) => {
    const res = await api.submitReview(productId, rating, comment);
    setReviews((prev) => [res.review, ...prev]);
  }, []);

  const handleOrderCompleted = useCallback(
    async (_order: Order) => {
      await loadBootstrap();
    },
    [loadBootstrap]
  );

  const handleLogout = useCallback(() => {
    setUserToken(null);
    setUser(null);
    navigate({ view: 'home' });
  }, [navigate]);

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  if (loading || !effectiveSiteConfig || !publicIntegrations) {
    return (
      <div className="min-h-screen bg-[#e5ebf6] flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          {bootError ? (
            <>
              <p className="text-sm font-bold text-rose-600">{bootError}</p>
              <button
                type="button"
                onClick={loadBootstrap}
                className="px-5 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold"
              >
                تلاش مجدد
              </button>
            </>
          ) : (
            <div className="liquid-glass rounded-3xl px-7 py-5 inline-flex items-center gap-3 text-sm font-bold text-slate-700">
              <span className="h-4 w-4 rounded-full border-2 border-indigo-600 border-t-transparent animate-spin" />
              <span>در حال بارگذاری فروشگاه آواتک...</span>
            </div>
          )}
        </div>
      </div>
    );
  }

  const activeProduct =
    route.view === 'product'
      ? products.find((p) => p.id === route.id) ?? products[0]
      : undefined;

  return (
    <div className="min-h-screen flex flex-col text-slate-900 relative isolate overflow-x-clip">
      {effectiveAppearance.effects.showAmbientOrbs && <AmbientOrbs variant="global" />}

      {storeSettings.maintenanceMode && (
        <div
          role="status"
          className="relative z-50 bg-amber-500 text-slate-950 text-xs font-extrabold px-4 py-2 text-center flex items-center justify-center gap-2"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            {storeSettings.maintenanceMessage ||
              'فروشگاه در حال بروزرسانی موجودی و قیمت‌هاست؛ به زودی بازمی‌گردیم.'}
          </span>
        </div>
      )}

      <Header
        siteConfig={effectiveSiteConfig}
        categories={categories}
        route={route}
        cartCount={cartCount}
        user={user}
        onNavigate={navigate}
      />

      <main className="flex-1 relative z-10">
        <AnimatePresence mode="wait">
          <motion.div
            key={getRouteKey(route)}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.26, ease: PAGE_EASE }}
          >
            {route.view === 'home' && (
              <HomePage
                siteConfig={effectiveSiteConfig}
                products={products}
                categories={categories}
                reviews={reviews}
                onNavigate={navigate}
              />
            )}

            {route.view !== 'home' && (
              <Suspense fallback={<RouteFallback />}>
                {route.view === 'products' && (
                  <ProductsPage
                    products={products}
                    categories={categories}
                    initialCategory={route.category}
                    initialQuery={route.query}
                    appearance={effectiveAppearance}
                    onNavigate={navigate}
                  />
                )}

                {route.view === 'product' && activeProduct && (
                  <ProductDetailPage
                    product={activeProduct}
                    reviews={reviews}
                    categories={categories}
                    user={user}
                    publicIntegrations={publicIntegrations}
                    onAddToCart={handleAddToCart}
                    onSubmitReview={handleSubmitReview}
                    onNavigate={navigate}
                  />
                )}

                {route.view === 'cart' && (
                  <CartCheckoutPage
                    cart={cart}
                    products={products}
                    user={user}
                    publicIntegrations={publicIntegrations}
                    onUpdateQty={handleUpdateCartQty}
                    onRemoveItem={handleRemoveCartItem}
                    onClearCart={handleClearCart}
                    onOrderCompleted={handleOrderCompleted}
                    onNavigate={navigate}
                  />
                )}

                {route.view === 'auth' && (
                  <AuthPage onAuthSuccess={(u) => setUser(u)} onNavigate={navigate} />
                )}

                {route.view === 'dashboard' && (
                  <UserDashboardPage
                    user={user}
                    siteConfig={effectiveSiteConfig}
                    products={products}
                    categories={categories}
                    onLiveSiteConfigChange={handleLiveSiteConfigChange}
                    onSaveSiteConfig={handleSaveSiteConfigFromUserPanel}
                    onResetSiteConfig={handleResetSiteConfigFromUserPanel}
                    onUserUpdated={(u) => setUser(u)}
                    onLogout={handleLogout}
                    onNavigate={navigate}
                  />
                )}

                {route.view === 'admin' && (
                  <AdminPage
                    onStorefrontDataChanged={async () => {
                      setLocalOverride(null);
                      await loadBootstrap();
                    }}
                    onLiveSiteConfigChange={handleLiveSiteConfigChange}
                    onPreviewHome={() => navigate({ view: 'home' })}
                  />
                )}
              </Suspense>
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      <Footer siteConfig={effectiveSiteConfig} onNavigate={navigate} />
      <MobileBottomNav route={route} cartCount={cartCount} onNavigate={navigate} />

      {/* Floating Glass Scroll-to-Top Button */}
      <AnimatePresence>
        {showScrollTop && (
          <motion.button
            type="button"
            initial={{ opacity: 0, scale: 0.8, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.8, y: 12 }}
            transition={{ duration: 0.22, ease: PAGE_EASE }}
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            aria-label="دکمه اسکرول به بالا"
            className="fixed bottom-20 lg:bottom-7 left-5 z-40 h-11 w-11 rounded-2xl bg-white/90 hover:bg-[#0f2356] text-[#0f2356] hover:text-white border border-white shadow-[0_14px_30px_-10px_rgba(15,35,86,0.32)] backdrop-blur-xl flex items-center justify-center transition-colors duration-300"
          >
            <ChevronUp className="h-5 w-5" aria-hidden="true" />
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}

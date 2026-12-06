import { useMemo, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  LayoutGrid,
  PhoneCall,
  Search,
  ShoppingCart,
  User,
  X,
} from 'lucide-react';
import type { CategoryItem, SiteConfig, UserAccount } from '../types/store';
import { toPersianDigits } from '../utils/pricing';
import { normalizeAppearance } from '../utils/appearance';
import { DEFAULT_CATEGORIES } from '../utils/adminHelpers';
import { hasAdminToken } from '../services/api';
import { CategoryIcon } from './CategoryIcon';

export type AppRoute =
  | { view: 'home' }
  | { view: 'products'; category?: string; query?: string }
  | { view: 'product'; id: string }
  | { view: 'cart' }
  | { view: 'auth' }
  | { view: 'dashboard' }
  | { view: 'admin'; tab?: string };

interface HeaderProps {
  route: AppRoute;
  onNavigate: (next: AppRoute) => void;
  cartCount: number;
  user: UserAccount | null;
  siteConfig: SiteConfig;
  categories?: CategoryItem[];
}

const TOP_BRANDS = ['JBL', 'Harman Kardon', 'Baseus', 'Apple'] as const;

export function Header({
  route,
  onNavigate,
  cartCount,
  user,
  siteConfig,
  categories,
}: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const navCategories = useMemo(() => {
    const source = categories && categories.length > 0 ? categories : DEFAULT_CATEGORIES;
    return [...source]
      .filter((c) => c.active && c.showInHeader)
      .sort((a, b) => a.order - b.order);
  }, [categories]);

  const handleGo = (next: AppRoute) => {
    setMobileOpen(false);
    onNavigate(next);
  };

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    handleGo({
      view: 'products',
      query: searchQuery.trim() || undefined,
    });
  };

  const appearance = normalizeAppearance(siteConfig.appearance);

  return (
    <header className="sticky top-0 z-40 border-b border-white/85 bg-white/78 backdrop-blur-2xl shadow-[0_10px_32px_-16px_rgba(15,23,66,0.18)]">
      {/* Slim Top Promotional Ribbon (Dynamic Color & Toggle) */}
      {siteConfig.header.showAnnouncement && siteConfig.header.announcementText && (
        <div
          className="text-white text-[11px] sm:text-xs font-semibold"
          style={{
            background: `linear-gradient(270deg, ${appearance.headerExtras.announcementBg}, ${appearance.colors.accentColor})`,
          }}
        >
          <div className="mx-auto max-w-[1320px] px-4 sm:px-6 h-8 flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => handleGo({ view: 'products' })}
              className="truncate hover:underline underline-offset-4 text-right"
            >
              {siteConfig.header.announcementText}
            </button>
            <a
              href={`tel:${siteConfig.supportSection.generalPhone}`}
              className="hidden sm:inline-flex items-center gap-1.5 text-white/95 hover:text-white shrink-0 whitespace-nowrap"
            >
              <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="tabular-nums" dir="ltr">
                {toPersianDigits(siteConfig.supportSection.generalPhone)}
              </span>
            </a>
          </div>
        </div>
      )}

      {/* Main Frosted Header Row: Brand + Kaveh/Madarimesh Squircle Search + Support, Cart, Account */}
      <div className="mx-auto max-w-[1320px] px-4 sm:px-6 h-16 flex items-center justify-between gap-3 sm:gap-6">
        {/* Right: Search/Category Drawer Toggle (Magnifying Glass) + Brand Mark */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'بستن جستجو و دسته‌بندی' : 'باز کردن جستجو و دسته‌بندی'}
            aria-expanded={mobileOpen}
            className="lg:hidden inline-flex items-center justify-center h-9 w-9 rounded-2xl bg-indigo-50/75 border border-indigo-100/80 text-[#0f2356] hover:bg-indigo-100/80 transition-all"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Search className="h-5 w-5" />}
          </button>

          <button
            type="button"
            onClick={() => handleGo({ view: 'home' })}
            className="group inline-flex items-center gap-2.5 text-xl font-extrabold tracking-tight text-slate-950 hover:text-indigo-700 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-xl px-1"
          >
            <svg
              viewBox="0 0 32 32"
              className="h-8 w-8 shrink-0 transition-transform duration-300 group-hover:scale-105"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="brandMarkGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#0ea5e9" />
                  <stop offset="50%" stopColor="#4f46e5" />
                  <stop offset="100%" stopColor="#7c3aed" />
                </linearGradient>
              </defs>
              <rect x="2" y="2" width="28" height="28" rx="9" fill="url(#brandMarkGrad)" />
              <path
                d="M11 21V11h5.2c3 0 5.3 2 5.3 5s-2.3 5-5.3 5H11zm3.4-2.8h1.7c1.4 0 2.3-.9 2.3-2.2s-.9-2.2-2.3-2.2h-1.7v4.4z"
                fill="#ffffff"
              />
            </svg>
            <span>{siteConfig.header.brandName}</span>
          </button>
        </div>

        {/* Center: Kaveh & Madarimesh Inspired Soft-Tinted Search Box with Squircle Action Button */}
        <form
          onSubmit={handleSearchSubmit}
          className="hidden md:flex flex-1 max-w-xl items-center rounded-2xl bg-indigo-50/55 hover:bg-white/95 focus-within:bg-white border border-indigo-200/80 shadow-2xs p-1 focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-400/30 transition-all duration-300"
        >
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="دنبال چی میگردی؟ (اسپیکر JBL، پاوربانک، گلس، آیفون...)"
            className="flex-1 min-w-0 bg-transparent px-3.5 py-1.5 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />

          <button
            type="submit"
            aria-label="جستجو"
            style={{ backgroundColor: appearance.colors.primaryColor }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl hover:opacity-90 text-white text-xs font-bold whitespace-nowrap shrink-0 shadow-xs transition-all duration-200 active:scale-95"
          >
            <Search className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
            <span>جستجو</span>
          </button>
        </form>

        {/* Left: Quick Phone, Cart, Account */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          {appearance.headerExtras.showConsultButton && (
            <a
              href={`tel:${siteConfig.supportSection.generalPhone}`}
              className="hidden xl:inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-white/85 border border-white/95 text-xs font-bold text-slate-700 hover:text-indigo-700 hover:border-indigo-200 hover:-translate-y-0.5 transition-all whitespace-nowrap shrink-0 shadow-2xs"
            >
              <PhoneCall className="h-3.5 w-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
              <span>مشاوره خرید</span>
            </a>
          )}

          <button
            type="button"
            onClick={() => handleGo({ view: 'cart' })}
            aria-label={`سبد خرید با ${toPersianDigits(cartCount)} کالا`}
            className="relative inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-white/88 border border-white/95 text-slate-900 hover:border-indigo-300 hover:bg-white hover:-translate-y-0.5 transition-all shrink-0 shadow-2xs"
          >
            <ShoppingCart className="h-4 w-4 text-indigo-700 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline text-xs font-bold">سبد خرید</span>
            <span className="min-w-5 h-5 px-1.5 rounded-full btn-gradient-primary text-[10px] font-bold flex items-center justify-center tabular-nums">
              {toPersianDigits(cartCount)}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleGo(user ? { view: 'dashboard' } : { view: 'dashboard' })}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-white/88 border border-white/95 text-slate-900 text-xs font-bold hover:border-indigo-300 hover:bg-white hover:-translate-y-0.5 transition-all whitespace-nowrap shrink-0 shadow-2xs"
          >
            <User className="h-4 w-4 text-indigo-600 shrink-0" aria-hidden="true" />
            <span className="truncate max-w-[110px]">
              {user ? user.fullName : 'پنل کاربری'}
            </span>
          </button>
        </div>
      </div>

      {/* Signature Category Navigation Strip (Dynamic Color & Toggle) */}
      {appearance.headerExtras.showCategoryBar && (
        <div
          className="hidden lg:block text-white border-t border-white/10"
          style={{
            background: `linear-gradient(270deg, ${appearance.colors.headerNavBg}, ${appearance.colors.primaryColor})`,
          }}
        >
        <div className="mx-auto max-w-[1320px] px-6 h-11 flex items-center justify-between gap-4">
          {/* Right: Primary Category Links with Icons & Smooth Hover Lift */}
          <nav aria-label="دسته‌بندی‌های فروشگاه" className="flex items-center gap-1">
            {navCategories.map((cat) => {
              const isActive = route.view === 'products' && route.category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleGo({ view: 'products', category: cat.id })}
                  className={`relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-white/20 text-white shadow-inner'
                      : 'text-indigo-100/90 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <CategoryIcon
                    icon={cat.icon}
                    className="h-3.5 w-3.5 text-sky-300 shrink-0"
                  />
                  <span>{cat.name}</span>
                </button>
              );
            })}

            <span className="mx-1.5 h-4 w-px bg-white/15" aria-hidden="true" />

            <button
              type="button"
              onClick={() => handleGo({ view: 'dashboard' })}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                route.view === 'dashboard'
                  ? 'bg-white/18 text-white'
                  : 'text-indigo-100/80 hover:text-white hover:bg-white/10'
              }`}
            >
              پنل کاربری
            </button>

            {(hasAdminToken() || route.view === 'admin') && (
              <button
                type="button"
                onClick={() => handleGo({ view: 'admin' })}
                className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                  route.view === 'admin'
                    ? 'bg-white/18 text-white'
                    : 'text-indigo-100/80 hover:text-white hover:bg-white/10'
                }`}
              >
                پنل مدیریت
              </button>
            )}
          </nav>

          {/* Left: Quick Brand Shortcuts + All Products Pill */}
          <div className="flex items-center gap-3 shrink-0">
            <div
              className="hidden xl:flex items-center gap-3 text-[11px] font-extrabold tracking-wide text-indigo-200/85"
              dir="ltr"
            >
              {TOP_BRANDS.map((brand) => (
                <button
                  key={brand}
                  type="button"
                  onClick={() => handleGo({ view: 'products', query: brand })}
                  className="hover:text-white transition-colors whitespace-nowrap"
                >
                  {brand}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => handleGo({ view: 'products' })}
              className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full border border-sky-400/50 bg-sky-400/15 hover:bg-sky-400/25 text-sky-200 hover:text-white text-xs font-bold transition-all whitespace-nowrap shrink-0"
            >
              <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
              <span>همه محصولات</span>
            </button>
          </div>
        </div>
      </div>
      )}

      {/* Mobile Navigation Drawer — Only Search + Categories (Animated Smoothly) */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="lg:hidden border-t border-white/80 bg-white/95 backdrop-blur-2xl px-4 py-4 space-y-3 shadow-xl"
          >
            <form onSubmit={handleSearchSubmit} className="flex items-center gap-1.5">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="دنبال چی میگردی؟..."
                className="flex-1 rounded-2xl bg-indigo-50/75 border border-indigo-100 px-4 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-400"
              />
              <button
                type="submit"
                className="btn-gradient-primary px-4 py-2 rounded-2xl text-xs font-bold shrink-0"
              >
                جستجو
              </button>
            </form>

            <div className="grid grid-cols-2 gap-2">
              {navCategories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleGo({ view: 'products', category: cat.id })}
                  className="flex items-center gap-2 px-3 py-2.5 rounded-2xl bg-indigo-50/60 hover:bg-indigo-100/70 text-xs font-bold text-slate-800 transition-colors"
                >
                  <CategoryIcon
                    icon={cat.icon}
                    className="h-4 w-4 text-indigo-600 shrink-0"
                  />
                  <span className="truncate">{cat.name}</span>
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}

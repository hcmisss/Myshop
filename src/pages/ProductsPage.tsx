import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import type { AppearanceConfig, CategoryItem, Product, ProductCategory } from '../types/store';
import type { AppRoute } from '../components/Header';
import { AmbientOrbs } from '../components/AmbientOrbs';
import { ProductCard } from '../components/ProductCard';
import { calculateProductDiscount, toPersianDigits } from '../utils/pricing';
import { DEFAULT_CATEGORIES } from '../utils/adminHelpers';

interface ProductsPageProps {
  products: Product[];
  categories?: CategoryItem[];
  initialCategory?: string;
  initialQuery?: string;
  appearance?: AppearanceConfig;
  onNavigate: (route: AppRoute) => void;
}

const QUICK_BRANDS = ['JBL', 'Harman Kardon', 'Baseus', 'Xiaomi', 'Apple', 'Samsung', 'Spigen'] as const;

export function ProductsPage({
  products,
  categories,
  initialCategory,
  initialQuery,
  appearance,
  onNavigate,
}: ProductsPageProps) {
  const [category, setCategory] = useState<'all' | ProductCategory>(
    (initialCategory as ProductCategory) || 'all'
  );
  const [query, setQuery] = useState(initialQuery || '');
  const [sortBy, setSortBy] = useState<'newest' | 'price-asc' | 'price-desc' | 'discount'>('newest');

  const categoryTabs = useMemo(() => {
    const source = categories && categories.length > 0 ? categories : DEFAULT_CATEGORIES;
    const active = [...source]
      .filter((c) => c.active)
      .sort((a, b) => a.order - b.order)
      .map((c) => ({ id: c.id as ProductCategory, label: c.name }));
    return [{ id: 'all' as const, label: 'همه کالاها' }, ...active];
  }, [categories]);

  const categoryLabels = useMemo(() => {
    const source = categories && categories.length > 0 ? categories : DEFAULT_CATEGORIES;
    return Object.fromEntries(source.map((c) => [c.id, c.name]));
  }, [categories]);

  useEffect(() => {
    setCategory((initialCategory as ProductCategory) || 'all');
  }, [initialCategory]);

  useEffect(() => {
    setQuery(initialQuery || '');
  }, [initialQuery]);

  const activeCategoryLabel =
    categoryTabs.find((c) => c.id === category)?.label || 'همه کالاها';

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = products.filter((p) => {
      if (category !== 'all' && p.category !== category) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.shortDescription.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      const priceA = calculateProductDiscount(a.originalPrice, a.discountPercent).discountedPrice;
      const priceB = calculateProductDiscount(b.originalPrice, b.discountPercent).discountedPrice;
      if (sortBy === 'price-asc') return priceA - priceB;
      if (sortBy === 'price-desc') return priceB - priceA;
      if (sortBy === 'discount') return b.discountPercent - a.discountPercent;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [products, category, query, sortBy]);

  return (
    <div className="relative isolate pb-12">
      <AmbientOrbs variant="catalog" />

      {/* Top Frosted Catalog Header Band (Kaveh + Madarimesh + Liquid Glass fusion) */}
      <div className="liquid-mesh-soft border-b border-white/80 pt-7 pb-8">
        <div className="relative z-10 mx-auto max-w-[1320px] px-4 sm:px-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div className="flex items-center gap-3.5">
              <span
                aria-hidden="true"
                className="hidden sm:block h-9 w-6 rounded-lg kaveh-dot-grid opacity-80 shrink-0"
              />
              <div className="space-y-1">
                <div className="text-xs text-slate-500 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onNavigate({ view: 'home' })}
                    className="hover:text-indigo-700"
                  >
                    خانه
                  </button>
                  <span>/</span>
                  <span className="font-bold text-slate-900">{activeCategoryLabel}</span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950">
                  {category === 'all' ? 'فروشگاه محصولات دیجیتال آواتک' : activeCategoryLabel}
                </h1>
              </div>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 tabular-nums">
              نمایش {toPersianDigits(filteredProducts.length)} کالا از {toPersianDigits(products.length)} محصول موجود
            </p>
          </div>

          {/* Search Bar + Brand Quick Pills */}
          <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center">
            <label className="relative flex-1 block">
              <span className="sr-only">جستجوی محصول</span>
              <Search
                className="h-4 w-4 text-indigo-600 absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="جستجو بر اساس نام کالا یا برند (JBL، بیسوس، شیائومی، گلس، آیفون)..."
                className="w-full pr-11 pl-10 py-2.5 rounded-2xl bg-white/85 backdrop-blur-xl border border-white/95 shadow-xs text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="پاک کردن جستجو"
                  className="absolute left-3 top-1/2 -translate-y-1/2 h-6 w-6 rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200 flex items-center justify-center"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </label>

            <div className="flex items-center gap-1.5 horizontal-shelf-track no-scrollbar pb-1 lg:pb-0 select-none" dir="ltr">
              {QUICK_BRANDS.map((brand) => {
                const active = query.trim().toLowerCase() === brand.toLowerCase();
                return (
                  <button
                    key={brand}
                    type="button"
                    onClick={() => setQuery(active ? '' : brand)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 border ${
                      active
                        ? 'bg-[#0f2356] text-white border-[#0f2356] shadow-xs'
                        : 'bg-white/80 text-slate-700 border-white/95 hover:border-indigo-300'
                    }`}
                  >
                    {brand}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Madarimesh Spring-Animated Category Filter Chips + Sort Control */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="فیلتر دسته‌بندی محصولات"
              className="flex items-center gap-1.5 horizontal-shelf-track no-scrollbar p-1.5 rounded-2xl bg-white/65 border border-white/90 backdrop-blur-xl shadow-2xs select-none"
            >
              {categoryTabs.map((cat) => {
                const active = category === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setCategory(cat.id)}
                    className={`relative px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 ${
                      active ? 'text-white' : 'text-slate-700 hover:text-indigo-700'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="catalogActiveCategoryTab"
                        transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                        className="absolute inset-0 rounded-xl bg-gradient-to-l from-[#0f2356] via-indigo-700 to-indigo-600 shadow-[0_8px_18px_-6px_rgba(15,35,86,0.55)]"
                      />
                    )}
                    <span className="relative z-10">{cat.label}</span>
                  </button>
                );
              })}
            </div>

            <label className="inline-flex items-center gap-2 bg-white/85 backdrop-blur-md border border-white/95 rounded-2xl px-4 py-2 text-xs sm:text-sm text-slate-800 shrink-0 shadow-2xs">
              <SlidersHorizontal className="h-4 w-4 text-indigo-600 shrink-0" aria-hidden="true" />
              <span className="sr-only">مرتب‌سازی</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                className="bg-transparent text-xs sm:text-sm font-bold text-slate-800 focus:outline-none cursor-pointer"
              >
                <option value="newest">جدیدترین محصولات</option>
                <option value="discount">بیشترین تخفیف نقدی</option>
                <option value="price-asc">ارزان‌ترین</option>
                <option value="price-desc">گران‌ترین</option>
              </select>
            </label>
          </div>
        </div>
      </div>

      {/* Products Grid */}
      <div className="relative z-10 mx-auto max-w-[1320px] px-4 sm:px-6 pt-8">
        {filteredProducts.length === 0 ? (
          <div className="liquid-glass rounded-3xl p-12 text-center space-y-3">
            <h2 className="text-lg font-bold text-slate-900">محصولی با این مشخصات یافت نشد</h2>
            <p className="text-sm text-slate-500">
              عبارت جستجو یا دسته‌بندی انتخاب‌شده را تغییر دهید تا سایر محصولات نمایش داده شوند.
            </p>
            <button
              type="button"
              onClick={() => {
                setCategory('all');
                setQuery('');
              }}
              className="mt-2 px-6 py-2.5 rounded-full btn-gradient-primary text-sm font-bold"
            >
              نمایش همه محصولات
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-5">
            {filteredProducts.map((product, idx) => (
              <ProductCard
                key={product.id}
                product={product}
                index={idx}
                appearance={appearance}
                categoryLabels={categoryLabels}
                onSelect={(id) => onNavigate({ view: 'product', id })}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

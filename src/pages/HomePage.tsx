import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  Award,
  ChevronLeft,
  ChevronRight,
  Clock,
  Headphones,
  PhoneCall,
  ShieldCheck,
  Sparkles,
  Truck,
} from 'lucide-react';
import type {
  AppearanceConfig,
  CategoryItem,
  CustomBlockData,
  HeroSlideItem,
  HomeSectionConfig,
  Product,
  ProductCategory,
  ProductReview,
  SectionSizeScale,
  SectionWidthMode,
  SiteConfig,
} from '../types/store';
import type { AppRoute } from '../components/Header';
import { ProductCard } from '../components/ProductCard';
import { CategoryIcon } from '../components/CategoryIcon';
import { toPersianDigits } from '../utils/pricing';
import {
  DEFAULT_APPEARANCE,
  getSectionWidthClass,
  normalizeAppearance,
} from '../utils/appearance';
import { DEFAULT_CATEGORIES } from '../utils/adminHelpers';

const SMOOTH_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

interface HomePageProps {
  products: Product[];
  categories?: CategoryItem[];
  reviews: ProductReview[];
  siteConfig: SiteConfig;
  onNavigate: (route: AppRoute) => void;
}

const VALUE_PILLS = [
  { icon: Truck, title: 'ارسال سریع اکسپرس', sub: 'تهران زیر ۳ ساعت و سراسر ایران' },
  { icon: ShieldCheck, title: 'ضمانت اصالت و رجیستری', sub: 'کد همتا و گارانتی معتبر' },
  { icon: Award, title: 'اقساطی اسنپ‌پی و نقدی', sub: '۴ قسط ماهانه یا تخفیف نقدی' },
  { icon: Headphones, title: 'مشاوره تخصصی رایگان', sub: 'پشتیبانی مستقیم کارشناسان' },
];

function getShelfCardWidthClass(sizeScale?: SectionSizeScale): string {
  if (sizeScale === 'sm') return 'w-[174px] sm:w-[190px]';
  if (sizeScale === 'lg') return 'w-[218px] sm:w-[240px]';
  if (sizeScale === 'xl') return 'w-[240px] sm:w-[266px]';
  return 'w-[196px] sm:w-[214px]';
}

function getBannerHeightClass(sizeScale?: SectionSizeScale): string {
  if (sizeScale === 'sm') return 'aspect-[16/5] sm:aspect-[21/5] max-h-[260px]';
  if (sizeScale === 'lg') return 'aspect-[16/7] sm:aspect-[21/8] max-h-[460px]';
  if (sizeScale === 'xl') return 'aspect-[16/9] sm:aspect-[21/10] max-h-[560px]';
  return 'aspect-[16/6] sm:aspect-[21/6.5] max-h-[360px]';
}

function getPromoBoxPaddingClass(sizeScale?: SectionSizeScale): string {
  if (sizeScale === 'sm') return 'p-4 sm:p-5';
  if (sizeScale === 'lg') return 'p-7 sm:p-9';
  if (sizeScale === 'xl') return 'p-8 sm:p-12';
  return 'p-5 sm:p-7';
}

function filterProductsForCustomBlock(products: Product[], block: CustomBlockData): Product[] {
  const limit = Math.max(2, Math.min(16, block.itemLimit ?? 6));
  const source = block.sourceFilter ?? 'all';
  let list = [...products];
  if (source === 'discounted') {
    list = list
      .filter((p) => p.discountPercent > 0)
      .sort((a, b) => b.discountPercent - a.discountPercent);
  } else if (source === 'newest') {
    list = list.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  } else if (source === 'category' && block.categoryId) {
    list = list.filter((p) => p.category === block.categoryId);
  }
  return list.slice(0, limit);
}

/* Reusable horizontal scrollable custom product shelf */
const CustomProductShelfSection = memo(function CustomProductShelfSection({
  section,
  block,
  products,
  appearance,
  shelfRadiusClass,
  categoryLabels,
  onSelectProduct,
  onNavigate,
}: {
  section: HomeSectionConfig;
  block: CustomBlockData;
  products: Product[];
  appearance: AppearanceConfig;
  shelfRadiusClass: string;
  categoryLabels: Record<string, string>;
  onSelectProduct: (id: string) => void;
  onNavigate: (route: AppRoute) => void;
}) {
  const shelfRef = useRef<HTMLDivElement | null>(null);
  const items = useMemo(
    () => filterProductsForCustomBlock(products, block),
    [products, block]
  );

  if (items.length === 0) return null;

  const scrollShelf = (dir: 'next' | 'prev') => {
    const el = shelfRef.current;
    if (!el) return;
    el.scrollBy({ left: dir === 'next' ? -380 : 380, behavior: 'smooth' });
  };

  const bgStart = block.bgStart || appearance.colors.primaryColor;
  const bgEnd = block.bgEnd || appearance.colors.accentColor;
  const isDarkText = block.textColor === 'dark';

  return (
    <section
      data-section-id={section.id}
      data-custom-block="product-shelf"
      aria-label={block.title || section.label}
      className={getSectionWidthClass(section.widthMode)}
    >
      <div className={`liquid-glass ${shelfRadiusClass} p-3 sm:p-4`}>
        <div className="flex flex-col lg:flex-row gap-3 items-stretch">
          <div
            className={`lg:w-56 shrink-0 rounded-[20px] p-3.5 sm:p-4 flex flex-col justify-between gap-2.5 lg:items-center lg:text-center shadow-md ${
              isDarkText ? 'text-slate-950' : 'text-white'
            }`}
            style={{ background: `linear-gradient(135deg, ${bgStart}, ${bgEnd})` }}
          >
            <div className="space-y-1.5 text-right lg:text-center">
              {block.badgeText && (
                <span
                  className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                    isDarkText
                      ? 'bg-slate-900/10 text-slate-900'
                      : 'bg-white/20 text-white'
                  }`}
                >
                  {block.badgeText}
                </span>
              )}
              <h2 className="text-base sm:text-lg font-extrabold leading-tight">
                {block.title || section.label}
              </h2>
              {block.subtitle && (
                <p
                  className={`text-[10px] sm:text-[11px] leading-4 ${
                    isDarkText ? 'text-slate-700' : 'text-white/85'
                  }`}
                >
                  {block.subtitle}
                </p>
              )}
            </div>

            <div className="flex items-center gap-1.5 w-full">
              <button
                type="button"
                onClick={() => {
                  if (block.linkType === 'product' && block.targetProductId) {
                    onNavigate({ view: 'product', id: block.targetProductId });
                  } else if (block.sourceFilter === 'category' && block.categoryId) {
                    onNavigate({ view: 'products', category: block.categoryId });
                  } else if (block.targetCategory && block.targetCategory !== 'all') {
                    onNavigate({ view: 'products', category: block.targetCategory });
                  } else {
                    onNavigate({ view: 'products' });
                  }
                }}
                className="flex-1 py-2 px-3 rounded-xl bg-white text-[#0f2356] hover:bg-indigo-50 text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 transition-all shadow-sm"
              >
                <span>{block.ctaText || 'مشاهده همه'}</span>
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => scrollShelf('prev')}
                  aria-label="اسکرول به راست"
                  className="h-8 w-8 rounded-xl bg-white/18 hover:bg-white/30 border border-white/25 text-current flex items-center justify-center"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollShelf('next')}
                  aria-label="اسکرول به چپ"
                  className="h-8 w-8 rounded-xl bg-white/18 hover:bg-white/30 border border-white/25 text-current flex items-center justify-center"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          <div
            ref={shelfRef}
            className="flex-1 min-w-0 flex items-stretch horizontal-shelf-track no-scrollbar snap-x snap-mandatory divide-x divide-indigo-100/75 select-none"
          >
            {items.map((product, idx) => (
              <div
                key={product.id}
                className={`${getShelfCardWidthClass(section.sizeScale)} shrink-0 snap-start px-1.5 first:pr-0 last:pl-0 overflow-hidden`}
              >
                <ProductCard
                  product={product}
                  index={idx}
                  compact
                  unifiedShelf
                  appearance={appearance}
                  categoryLabels={categoryLabels}
                  onSelect={onSelectProduct}
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
});

function useDealCountdown() {
  const [secondsLeft, setSecondsLeft] = useState(2 * 3600 + 48 * 60 + 19);

  useEffect(() => {
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 1 ? prev - 1 : 3 * 3600));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const h = Math.floor(secondsLeft / 3600);
  const m = Math.floor((secondsLeft % 3600) / 60);
  const s = secondsLeft % 60;
  const pad = (n: number) => toPersianDigits(String(n).padStart(2, '0'));
  return {
    hours: pad(h),
    minutes: pad(m),
    seconds: pad(s),
    compact: `${pad(h)} : ${pad(m)} : ${pad(s)}`,
  };
}

/* Isolated component so the 1-second deal countdown only re-renders this shelf, not the whole HomePage */
const AmazingDealsSection = memo(function AmazingDealsSection({
  products,
  appearance,
  widthMode,
  sizeScale,
  categoryLabels,
  onSelectProduct,
  onViewAll,
}: {
  products: Product[];
  appearance: AppearanceConfig;
  widthMode?: SectionWidthMode;
  sizeScale?: SectionSizeScale;
  categoryLabels?: Record<string, string>;
  onSelectProduct: (id: string) => void;
  onViewAll: () => void;
}) {
  const countdown = useDealCountdown();
  const shelfRef = useRef<HTMLDivElement | null>(null);
  const shelfCfg = appearance.amazingDealsShelf;
  const disableMotion = appearance.effects.animationMode === 'none';

  const shelfRadiusClass =
    appearance.layout.borderRadius === 'sharp'
      ? 'rounded-xl'
      : appearance.layout.borderRadius === 'pill'
        ? 'rounded-[34px]'
        : 'rounded-[26px]';

  const scrollShelf = (dir: 'next' | 'prev') => {
    const el = shelfRef.current;
    if (!el) return;
    const delta = dir === 'next' ? -380 : 380;
    el.scrollBy({ left: delta, behavior: 'smooth' });
  };

  return (
    <motion.section
      aria-label={shelfCfg.title}
      data-section-id="amazingDeals"
      initial={disableMotion ? false : { opacity: 0, y: 22 }}
      whileInView={disableMotion ? undefined : { opacity: 1, y: 0 }}
      viewport={disableMotion ? undefined : { once: true, amount: 0.08 }}
      transition={disableMotion ? undefined : { duration: 0.6, ease: SMOOTH_EASE }}
      className={getSectionWidthClass(widthMode)}
    >
      <div className={`liquid-glass ${shelfRadiusClass} p-3 sm:p-4`}>
        <div className="flex flex-col lg:flex-row gap-3 items-stretch">
          {/* Right Anchor Gradient Panel inside the unified shelf frame */}
          <div
            className="lg:w-56 shrink-0 rounded-[20px] text-white p-3.5 sm:p-4 flex flex-col justify-between gap-2.5 lg:items-center lg:text-center shadow-[0_14px_30px_-14px_rgba(15,35,86,0.48)]"
            style={{
              background: `linear-gradient(135deg, ${shelfCfg.gradientStart}, ${shelfCfg.gradientEnd})`,
            }}
          >
            <div className="flex items-center justify-between gap-3 lg:flex-col lg:gap-1.5">
              <div className="flex items-center gap-2.5 lg:flex-col lg:gap-1.5">
                <div className="h-9 w-9 lg:h-10 lg:w-10 rounded-2xl bg-white/18 border border-white/30 backdrop-blur-md flex items-center justify-center text-base font-black shrink-0 shadow-inner">
                  ٪
                </div>
                <div className="text-right lg:text-center">
                  <h2 className="text-base sm:text-lg font-extrabold leading-tight">
                    {shelfCfg.title}
                  </h2>
                  {shelfCfg.subtitle && (
                    <p className="text-[10px] sm:text-[11px] text-white/85 mt-0.5 leading-4">
                      {shelfCfg.subtitle}
                    </p>
                  )}
                </div>
              </div>

              {shelfCfg.showCountdown !== false && (
                <div className="flex items-center gap-1.5 tabular-nums shrink-0 lg:mt-1.5" dir="ltr">
                  {[
                    { v: countdown.hours, l: 'ساعت' },
                    { v: countdown.minutes, l: 'دقیقه' },
                    { v: countdown.seconds, l: 'ثانیه' },
                  ].map((box) => (
                    <div
                      key={box.l}
                      className="w-10 sm:w-11 rounded-xl bg-white/16 border border-white/25 py-1 text-center backdrop-blur-md"
                    >
                      <div className="text-xs sm:text-sm font-extrabold leading-tight">{box.v}</div>
                      <div className="text-[9px] text-white/80 leading-tight">{box.l}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5 w-full">
              <button
                type="button"
                onClick={onViewAll}
                className="flex-1 py-2 px-3 rounded-xl bg-white text-[#0f2356] hover:bg-indigo-50 text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 transition-all shadow-sm active:scale-95"
              >
                <span>مشاهده همه</span>
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </button>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => scrollShelf('prev')}
                  aria-label="اسکرول پیشنهاد شگفت‌انگیز به راست"
                  className="h-8 w-8 rounded-xl bg-white/18 hover:bg-white/30 border border-white/25 text-white flex items-center justify-center transition-colors"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollShelf('next')}
                  aria-label="اسکرول پیشنهاد شگفت‌انگیز به چپ"
                  className="h-8 w-8 rounded-xl bg-white/18 hover:bg-white/30 border border-white/25 text-white flex items-center justify-center transition-colors"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          {/* Horizontal Scrollable Shelf — products share the single shelf frame and stay vertically locked */}
          <div
            ref={shelfRef}
            className="flex-1 min-w-0 flex items-stretch horizontal-shelf-track no-scrollbar snap-x snap-mandatory divide-x divide-indigo-100/75 select-none"
          >
            {products.map((product, idx) => (
              <div
                key={product.id}
                className={`${getShelfCardWidthClass(sizeScale)} shrink-0 snap-start px-1.5 first:pr-0 last:pl-0 overflow-hidden`}
              >
                <ProductCard
                  product={product}
                  index={idx}
                  countdownText={shelfCfg.showCountdown !== false ? countdown.compact : undefined}
                  compact
                  unifiedShelf
                  appearance={appearance}
                  categoryLabels={categoryLabels}
                  onSelect={onSelectProduct}
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </motion.section>
  );
});

export function HomePage({ products, categories, siteConfig, onNavigate }: HomePageProps) {
  const { supportSection, aboutSection } = siteConfig;
  const appearance = useMemo(
    () => normalizeAppearance(siteConfig.appearance),
    [siteConfig.appearance]
  );

  const activeCategories = useMemo(() => {
    const source = categories && categories.length > 0 ? categories : DEFAULT_CATEGORIES;
    return [...source].filter((c) => c.active).sort((a, b) => a.order - b.order);
  }, [categories]);

  const homeTabs = useMemo(() => {
    const onHome = activeCategories.filter((c) => c.showOnHome);
    return [
      { id: 'all' as const, label: 'همه کالاها' },
      ...onHome.map((c) => ({ id: c.id as ProductCategory, label: c.name })),
    ];
  }, [activeCategories]);

  const categoryLabels = useMemo(
    () => Object.fromEntries(activeCategories.map((c) => [c.id, c.name])),
    [activeCategories]
  );

  const heroSlides: HeroSlideItem[] = useMemo(() => {
    const active = appearance.heroSlides.filter((s) => s.active);
    return active.length > 0 ? active : DEFAULT_APPEARANCE.heroSlides;
  }, [appearance.heroSlides]);

  const heroTrackSlides = useMemo<HeroSlideItem[]>(() => {
    if (heroSlides.length <= 1) return heroSlides;
    return [heroSlides[heroSlides.length - 1], ...heroSlides, heroSlides[0]];
  }, [heroSlides]);

  const isInfiniteTrack = heroSlides.length > 1;

  /* Seamless infinite hero slider state (index 1..heroSlides.length are real slides) */
  const [trackIndex, setTrackIndex] = useState(isInfiniteTrack ? 1 : 0);
  const [transitionMs, setTransitionMs] = useState(740);
  const [dragOffsetPx, setDragOffsetPx] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [interactionVersion, setInteractionVersion] = useState(0);
  const [activeTab, setActiveTab] = useState<'all' | ProductCategory>('all');

  const sliderRef = useRef<HTMLDivElement | null>(null);
  const secondaryShelfRef = useRef<HTMLDivElement | null>(null);
  const suppressClickRef = useRef(false);

  /* Reset track index cleanly when user adds/removes hero slides from the studio */
  useEffect(() => {
    setTransitionMs(0);
    setTrackIndex(heroSlides.length > 1 ? 1 : 0);
  }, [heroSlides.length]);

  const scrollSecondaryShelf = (dir: 'next' | 'prev') => {
    const el = secondaryShelfRef.current;
    if (!el) return;
    const delta = dir === 'next' ? -380 : 380;
    el.scrollBy({ left: delta, behavior: 'smooth' });
  };

  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    startY: number;
    maxAbsX: number;
    lockedHorizontal: boolean;
  }>({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    maxAbsX: 0,
    lockedHorizontal: false,
  });

  /* Auto-advance respecting studio toggle & interval seconds */
  useEffect(() => {
    if (!appearance.layout.heroAutoPlay || !isInfiniteTrack || isPaused || isDragging) return;
    const intervalMs = Math.max(2, appearance.layout.heroAutoPlaySeconds) * 1000;
    const timer = window.setInterval(() => {
      setTransitionMs(740);
      setTrackIndex((prev) => (prev >= heroTrackSlides.length - 1 ? 1 : prev + 1));
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [
    appearance.layout.heroAutoPlay,
    appearance.layout.heroAutoPlaySeconds,
    isInfiniteTrack,
    isPaused,
    isDragging,
    interactionVersion,
    heroTrackSlides.length,
  ]);

  /* Fallback clone-boundary normalization */
  useEffect(() => {
    if (!isInfiniteTrack) return;
    if (trackIndex !== 0 && trackIndex !== heroTrackSlides.length - 1) return;
    const normalizeTimer = window.setTimeout(() => {
      setTransitionMs(0);
      setTrackIndex((curr) => {
        if (curr === 0) return heroSlides.length;
        if (curr === heroTrackSlides.length - 1) return 1;
        return curr;
      });
    }, 820);
    return () => window.clearTimeout(normalizeTimer);
  }, [trackIndex, isInfiniteTrack, heroSlides.length, heroTrackSlides.length]);

  const slideIdx = !isInfiniteTrack
    ? 0
    : trackIndex === 0
      ? heroSlides.length - 1
      : trackIndex >= heroTrackSlides.length - 1
        ? 0
        : Math.max(0, Math.min(heroSlides.length - 1, trackIndex - 1));

  const activeSlide = heroSlides[slideIdx] || heroSlides[0];
  const activeHeroProduct = useMemo(
    () => products.find((p) => p.id === activeSlide?.productId) ?? products[0],
    [products, activeSlide?.productId]
  );

  const handleSelectProduct = useCallback(
    (id: string) => onNavigate({ view: 'product', id }),
    [onNavigate]
  );

  const handleViewAllProducts = useCallback(
    () => onNavigate({ view: 'products' }),
    [onNavigate]
  );

  const handleHeroPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!isInfiniteTrack) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    suppressClickRef.current = false;

    if (trackIndex === 0) {
      setTransitionMs(0);
      setTrackIndex(heroSlides.length);
    } else if (trackIndex === heroTrackSlides.length - 1) {
      setTransitionMs(0);
      setTrackIndex(1);
    }

    dragStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      maxAbsX: 0,
      lockedHorizontal: false,
    };

    setIsDragging(true);
    setTransitionMs(0);
    setDragOffsetPx(0);

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };

  const handleHeroPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    if (!state.active || state.pointerId !== e.pointerId) return;

    const dx = e.clientX - state.startX;
    const dy = e.clientY - state.startY;

    if (!state.lockedHorizontal) {
      if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 12) {
        state.active = false;
        state.pointerId = null;
        setIsDragging(false);
        setDragOffsetPx(0);
        try {
          e.currentTarget.releasePointerCapture(e.pointerId);
        } catch {
          /* ignore */
        }
        return;
      }
      if (Math.abs(dx) > 6) {
        state.lockedHorizontal = true;
      }
    }

    state.maxAbsX = Math.max(state.maxAbsX, Math.abs(dx));
    const width = sliderRef.current?.clientWidth || 720;
    const clampedDx = Math.max(-width * 0.92, Math.min(width * 0.92, dx));
    setDragOffsetPx(clampedDx);
  };

  const finishHeroDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    if (!state.active || state.pointerId !== e.pointerId) return;

    const dx = e.clientX - state.startX;
    const movedAsDrag = state.maxAbsX >= 10;

    state.active = false;
    state.pointerId = null;

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      /* ignore */
    }

    setIsDragging(false);
    setDragOffsetPx(0);

    const swipeThreshold = 46;
    if (dx <= -swipeThreshold) {
      suppressClickRef.current = true;
      setTransitionMs(540);
      setTrackIndex((prev) => Math.min(prev + 1, heroTrackSlides.length - 1));
      setInteractionVersion((v) => v + 1);
    } else if (dx >= swipeThreshold) {
      suppressClickRef.current = true;
      setTransitionMs(540);
      setTrackIndex((prev) => Math.max(prev - 1, 0));
      setInteractionVersion((v) => v + 1);
    } else {
      if (movedAsDrag) {
        suppressClickRef.current = true;
      }
      setTransitionMs(400);
    }
  };

  const handleTrackTransitionEnd = () => {
    if (!isInfiniteTrack) return;
    if (trackIndex === 0) {
      setTransitionMs(0);
      setTrackIndex(heroSlides.length);
    } else if (trackIndex === heroTrackSlides.length - 1) {
      setTransitionMs(0);
      setTrackIndex(1);
    }
  };

  const handleHeroClick = () => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    onNavigate({ view: 'product', id: activeHeroProduct?.id || activeSlide.productId });
  };

  /* Secondary Showcase Shelf (defaults to audio, customizable to any category) */
  const secondaryShelfProducts = useMemo(() => {
    const cat = appearance.secondaryShelf.categoryFilter || 'audio';
    const baseList =
      cat === 'all' ? products : products.filter((p) => p.category === cat);
    if (cat === 'audio') {
      const ordered = [
        ...baseList.filter((p) =>
          ['prod-speaker-boombox4', 'prod-speaker-aura5', 'prod-jbl-giftpack'].includes(p.id)
        ),
        ...baseList.filter(
          (p) => !['prod-speaker-boombox4', 'prod-speaker-aura5', 'prod-jbl-giftpack'].includes(p.id)
        ),
      ];
      return ordered.slice(0, appearance.secondaryShelf.itemLimit);
    }
    return baseList.slice(0, appearance.secondaryShelf.itemLimit);
  }, [products, appearance.secondaryShelf.categoryFilter, appearance.secondaryShelf.itemLimit]);

  /* Amazing Deals Shelf */
  const amazingDeals = useMemo(
    () =>
      [...products]
        .filter((p) => p.discountPercent > 0)
        .sort((a, b) => b.discountPercent - a.discountPercent)
        .slice(0, appearance.amazingDealsShelf.itemLimit),
    [products, appearance.amazingDealsShelf.itemLimit]
  );

  /* Active Mid-Page Promo Banners */
  const activePromoBanners = useMemo(
    () => appearance.promoBanners.filter((b) => b.active),
    [appearance.promoBanners]
  );

  /* Tabbed Products Grid */
  const tabbedProducts = useMemo(() => {
    if (activeTab === 'all') return products.slice(0, 8);
    return products.filter((p) => p.category === activeTab).slice(0, 8);
  }, [products, activeTab]);

  const disableMotion = appearance.effects.animationMode === 'none';

  const spacingClass =
    appearance.layout.sectionSpacing === 'compact'
      ? 'space-y-4 sm:space-y-6'
      : appearance.layout.sectionSpacing === 'relaxed'
        ? 'space-y-10 sm:space-y-12'
        : 'space-y-7 sm:space-y-9';

  const shelfRadiusClass =
    appearance.layout.borderRadius === 'sharp'
      ? 'rounded-xl'
      : appearance.layout.borderRadius === 'pill'
        ? 'rounded-[34px]'
        : 'rounded-[26px]';

  const heroHeightClass =
    appearance.layout.heroHeightMode === 'compact'
      ? 'aspect-[16/8] sm:aspect-[21/9] lg:aspect-auto lg:h-[420px]'
      : appearance.layout.heroHeightMode === 'tall'
        ? 'aspect-[16/11] sm:aspect-[16/9] lg:aspect-auto lg:h-[calc(100vh-100px)] lg:min-h-[580px] lg:max-h-[780px]'
        : 'aspect-[16/10] sm:aspect-[16/9] lg:aspect-auto lg:h-[calc(100vh-108px)] lg:min-h-[520px] lg:max-h-[680px]';

  const promoAspectClass =
    appearance.layout.promoBannerAspect === 'slim'
      ? 'aspect-[1536/270]'
      : appearance.layout.promoBannerAspect === 'tall'
        ? 'aspect-[1536/440]'
        : 'aspect-[1536/346]';

  const gridColsClass = `${
    appearance.layout.mobileGridCols === 1 ? 'grid-cols-1' : 'grid-cols-2'
  } sm:grid-cols-3 ${
    appearance.layout.desktopGridCols === 3
      ? 'lg:grid-cols-3'
      : appearance.layout.desktopGridCols === 5
        ? 'lg:grid-cols-5'
        : 'lg:grid-cols-4'
  }`;

  const renderCustomBlock = (section: HomeSectionConfig) => {
    const block = section.customBlock;
    if (!block) return null;
    const widthClass = getSectionWidthClass(section.widthMode);

    const navigateByBlockLink = (
      linkType?: 'category' | 'product',
      targetCategory?: string,
      targetProductId?: string
    ) => {
      if (linkType === 'product' && targetProductId) {
        onNavigate({ view: 'product', id: targetProductId });
      } else if (targetCategory && targetCategory !== 'all') {
        onNavigate({ view: 'products', category: targetCategory });
      } else {
        onNavigate({ view: 'products' });
      }
    };

    switch (block.blockType) {
      case 'banner-single': {
        const bannerHeight = getBannerHeightClass(section.sizeScale);
        return (
          <section
            key={section.id}
            data-section-id={section.id}
            data-custom-block="banner-single"
            aria-label={block.title || section.label}
            className={widthClass}
          >
            <button
              type="button"
              onClick={() =>
                navigateByBlockLink(block.linkType, block.targetCategory, block.targetProductId)
              }
              className={`relative block w-full ${bannerHeight} ${
                section.widthMode === 'full' ? '' : `${shelfRadiusClass} border-2 border-white/95`
              } overflow-hidden shadow-[0_20px_48px_-20px_rgba(15,23,66,0.36)] group text-right`}
            >
              {block.imageUrl ? (
                <img
                  src={block.imageUrl}
                  alt={block.title || section.label}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover group-hover:scale-[1.02] transition-transform duration-700"
                />
              ) : (
                <div
                  className="h-full w-full"
                  style={{
                    background: `linear-gradient(135deg, ${block.bgStart || appearance.colors.primaryColor}, ${block.bgEnd || appearance.colors.accentColor})`,
                  }}
                />
              )}
              {(block.title || block.subtitle || block.ctaText) && (
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-slate-950/20 to-transparent flex flex-col justify-end p-5 sm:p-8 text-white">
                  <div className="max-w-xl space-y-1.5">
                    {block.badgeText && (
                      <span className="inline-block px-2.5 py-0.5 rounded-full bg-white/20 backdrop-blur-md text-[10px] font-extrabold">
                        {block.badgeText}
                      </span>
                    )}
                    {block.title && (
                      <h2 className="text-lg sm:text-2xl font-black drop-shadow-sm">
                        {block.title}
                      </h2>
                    )}
                    {block.subtitle && (
                      <p className="text-xs sm:text-sm text-white/90 line-clamp-2">
                        {block.subtitle}
                      </p>
                    )}
                    {block.ctaText && (
                      <span className="inline-flex items-center gap-1.5 mt-1 px-4 py-1.5 rounded-xl bg-white text-slate-950 text-xs font-extrabold shadow-sm">
                        <span>{block.ctaText}</span>
                        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    )}
                  </div>
                </div>
              )}
            </button>
          </section>
        );
      }

      case 'banner-grid': {
        const slots = block.banners ?? [];
        if (slots.length === 0) return null;
        const colsCls =
          block.columns === 3 ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3' : 'grid-cols-1 md:grid-cols-2';
        const aspectCls =
          section.sizeScale === 'sm'
            ? 'aspect-[16/7]'
            : section.sizeScale === 'lg' || section.sizeScale === 'xl'
              ? 'aspect-[16/10]'
              : 'aspect-[16/8.5]';
        return (
          <section
            key={section.id}
            data-section-id={section.id}
            data-custom-block="banner-grid"
            aria-label={block.title || section.label}
            className={`${widthClass} space-y-4`}
          >
            {block.title && (
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg sm:text-xl font-extrabold text-slate-950">{block.title}</h2>
                {block.subtitle && (
                  <p className="text-xs text-slate-500 hidden sm:block">{block.subtitle}</p>
                )}
              </div>
            )}
            <div className={`grid ${colsCls} gap-4`}>
              {slots.map((slot) => (
                <button
                  key={slot.id}
                  type="button"
                  onClick={() =>
                    navigateByBlockLink(slot.linkType, slot.targetCategory, slot.targetProductId)
                  }
                  className={`relative block w-full ${aspectCls} ${shelfRadiusClass} overflow-hidden border-2 border-white/95 shadow-md group text-right`}
                >
                  <img
                    src={slot.imageUrl}
                    alt={slot.title}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover group-hover:scale-[1.03] transition-transform duration-700"
                  />
                  {slot.title && (
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/75 via-slate-950/20 to-transparent p-4 text-white">
                      <div className="text-sm sm:text-base font-extrabold">{slot.title}</div>
                    </div>
                  )}
                </button>
              ))}
            </div>
          </section>
        );
      }

      case 'product-shelf':
        return (
          <CustomProductShelfSection
            key={section.id}
            section={section}
            block={block}
            products={products}
            appearance={appearance}
            shelfRadiusClass={shelfRadiusClass}
            categoryLabels={categoryLabels}
            onSelectProduct={handleSelectProduct}
            onNavigate={onNavigate}
          />
        );

      case 'product-grid': {
        const items = filterProductsForCustomBlock(products, block);
        if (items.length === 0) return null;
        const desktopCols =
          block.columns === 2
            ? 'lg:grid-cols-2'
            : block.columns === 3
              ? 'lg:grid-cols-3'
              : block.columns === 5
                ? 'lg:grid-cols-5'
                : 'lg:grid-cols-4';
        return (
          <section
            key={section.id}
            data-section-id={section.id}
            data-custom-block="product-grid"
            aria-label={block.title || section.label}
            className={`${widthClass} space-y-5`}
          >
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="space-y-1">
                {block.badgeText && (
                  <span
                    className="inline-block text-[11px] font-extrabold"
                    style={{ color: appearance.colors.accentColor }}
                  >
                    {block.badgeText}
                  </span>
                )}
                <h2 className="text-xl sm:text-2xl font-extrabold text-slate-950">
                  {block.title || section.label}
                </h2>
                {block.subtitle && (
                  <p className="text-xs sm:text-sm text-slate-500">{block.subtitle}</p>
                )}
              </div>
              {block.ctaText && (
                <button
                  type="button"
                  onClick={() =>
                    navigateByBlockLink(
                      block.linkType,
                      block.sourceFilter === 'category' ? block.categoryId : block.targetCategory,
                      block.targetProductId
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/85 border border-indigo-100 text-xs font-extrabold text-indigo-800 hover:bg-indigo-50"
                >
                  <span>{block.ctaText}</span>
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
            <div className={`grid grid-cols-2 sm:grid-cols-3 ${desktopCols} gap-3.5 sm:gap-5`}>
              {items.map((product, idx) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  index={idx}
                  appearance={appearance}
                  categoryLabels={categoryLabels}
                  onSelect={handleSelectProduct}
                />
              ))}
            </div>
          </section>
        );
      }

      case 'promo-box': {
        const isDark = block.textColor === 'dark';
        const isCenter = block.textAlign === 'center';
        const bgStart = block.bgStart || appearance.colors.primaryColor;
        const bgEnd = block.bgEnd || appearance.colors.accentColor;
        return (
          <section
            key={section.id}
            data-section-id={section.id}
            data-custom-block="promo-box"
            aria-label={block.title || section.label}
            className={widthClass}
          >
            <div
              className={`${shelfRadiusClass} ${getPromoBoxPaddingClass(section.sizeScale)} shadow-[0_22px_50px_-20px_rgba(15,23,66,0.38)] overflow-hidden ${
                isDark ? 'text-slate-950' : 'text-white'
              }`}
              style={{ background: `linear-gradient(135deg, ${bgStart}, ${bgEnd})` }}
            >
              <div
                className={`flex flex-col ${
                  block.imageUrl && !isCenter ? 'md:flex-row md:items-center justify-between' : ''
                } ${isCenter ? 'items-center text-center' : 'items-start text-right'} gap-5`}
              >
                <div className={`space-y-2.5 ${isCenter ? 'max-w-2xl' : 'flex-1'}`}>
                  {block.badgeText && (
                    <span
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold ${
                        isDark
                          ? 'bg-slate-950/10 text-slate-900'
                          : 'bg-white/18 border border-white/25 text-white backdrop-blur-md'
                      }`}
                    >
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{block.badgeText}</span>
                    </span>
                  )}
                  <h2 className="text-xl sm:text-2xl lg:text-3xl font-black leading-tight">
                    {block.title || section.label}
                  </h2>
                  {block.subtitle && (
                    <p
                      className={`text-xs sm:text-sm leading-7 ${
                        isDark ? 'text-slate-700' : 'text-white/90'
                      }`}
                    >
                      {block.subtitle}
                    </p>
                  )}
                  {block.ctaText && (
                    <div className="pt-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          navigateByBlockLink(
                            block.linkType,
                            block.targetCategory,
                            block.targetProductId
                          )
                        }
                        className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold shadow-sm transition-transform hover:-translate-y-0.5 ${
                          isDark
                            ? 'bg-slate-950 text-white hover:bg-slate-800'
                            : 'bg-white text-[#0f2356] hover:bg-indigo-50'
                        }`}
                      >
                        <span>{block.ctaText}</span>
                        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>

                {block.imageUrl && (
                  <div className="w-full md:w-64 lg:w-72 aspect-[16/10] rounded-2xl overflow-hidden border border-white/30 shadow-lg shrink-0">
                    <img
                      src={block.imageUrl}
                      alt={block.title || section.label}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </div>
                )}
              </div>
            </div>
          </section>
        );
      }

      case 'category-strip': {
        const colsCls =
          block.columns === 3
            ? 'grid-cols-2 sm:grid-cols-3'
            : block.columns === 4
              ? 'grid-cols-2 sm:grid-cols-4'
              : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6';
        return (
          <section
            key={section.id}
            data-section-id={section.id}
            data-custom-block="category-strip"
            aria-label={block.title || section.label}
            className={`${widthClass} space-y-4`}
          >
            {(block.title || block.subtitle) && (
              <div className="text-right space-y-0.5">
                {block.title && (
                  <h2 className="text-lg sm:text-xl font-extrabold text-slate-950">
                    {block.title}
                  </h2>
                )}
                {block.subtitle && <p className="text-xs text-slate-500">{block.subtitle}</p>}
              </div>
            )}
            <div className={`grid ${colsCls} gap-3`}>
              {activeCategories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => onNavigate({ view: 'products', category: cat.id })}
                  className={`group liquid-glass ${shelfRadiusClass} p-4 flex flex-col items-center text-center gap-2.5 hover:-translate-y-1 transition-all duration-300`}
                >
                  <div
                    className="h-12 w-12 rounded-2xl text-white flex items-center justify-center shadow-sm transition-transform group-hover:scale-105"
                    style={{ backgroundColor: cat.accentColor || appearance.colors.accentColor }}
                  >
                    <CategoryIcon icon={cat.icon} className="h-6 w-6" />
                  </div>
                  <div className="space-y-0.5">
                    <div className="text-xs sm:text-sm font-extrabold text-slate-950 group-hover:text-indigo-700 transition-colors">
                      {cat.name}
                    </div>
                    {cat.description && (
                      <div className="text-[10px] text-slate-500 line-clamp-1">
                        {cat.description}
                      </div>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </section>
        );
      }
    }
  };

  const renderSection = (section: HomeSectionConfig) => {
    if (section.customBlock) {
      return renderCustomBlock(section);
    }

    const sectionWidthClass = getSectionWidthClass(section.widthMode);

    switch (section.id) {
      case 'heroSlider': {
        const heroWidthClass =
          section.widthMode === 'container' || appearance.layout.heroWidthMode === 'boxed'
            ? 'mx-auto max-w-[1320px] px-4 sm:px-6 pt-3'
            : section.widthMode === 'wide'
              ? 'mx-auto max-w-[1520px] px-3 sm:px-5 pt-2'
              : 'w-full';
        const heroScaleHeight =
          section.sizeScale === 'sm'
            ? 'aspect-[16/7.5] sm:aspect-[21/8] lg:aspect-auto lg:h-[360px]'
            : section.sizeScale === 'lg'
              ? 'aspect-[16/10.5] sm:aspect-[16/9] lg:aspect-auto lg:h-[calc(100vh-92px)] lg:min-h-[580px] lg:max-h-[760px]'
              : section.sizeScale === 'xl'
                ? 'aspect-[16/11] sm:aspect-[16/9] lg:aspect-auto lg:h-[calc(100vh-80px)] lg:min-h-[640px] lg:max-h-[840px]'
                : heroHeightClass;
        const isBoxedHero =
          section.widthMode === 'container' ||
          section.widthMode === 'wide' ||
          appearance.layout.heroWidthMode === 'boxed';
        return (
          <motion.section
            key="heroSlider"
            data-section-id="heroSlider"
            aria-label="بنر اصلی محصولات ویژه"
            initial={disableMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.55, ease: SMOOTH_EASE }}
            className={heroWidthClass}
          >
            <div
              ref={sliderRef}
              data-testid="hero-slider"
              data-active-slide={slideIdx}
              role="button"
              tabIndex={0}
              aria-label={`مشاهده و خرید ${activeHeroProduct?.title || activeSlide?.title || ''} — برای تغییر بنر به چپ یا راست بکشید`}
              onMouseEnter={() => setIsPaused(true)}
              onMouseLeave={() => setIsPaused(false)}
              onPointerDown={handleHeroPointerDown}
              onPointerMove={handleHeroPointerMove}
              onPointerUp={finishHeroDrag}
              onPointerCancel={finishHeroDrag}
              onClick={handleHeroClick}
              onKeyDown={(e) => {
                if (e.key === 'ArrowLeft' && isInfiniteTrack) {
                  e.preventDefault();
                  setTransitionMs(680);
                  setTrackIndex((prev) => Math.min(prev + 1, heroTrackSlides.length - 1));
                  setInteractionVersion((v) => v + 1);
                } else if (e.key === 'ArrowRight' && isInfiniteTrack) {
                  e.preventDefault();
                  setTransitionMs(680);
                  setTrackIndex((prev) => Math.max(prev - 1, 0));
                  setInteractionVersion((v) => v + 1);
                } else if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onNavigate({ view: 'product', id: activeHeroProduct?.id || activeSlide.productId });
                }
              }}
              className={`w-full relative overflow-hidden border-b border-white/85 shadow-[0_20px_50px_-22px_rgba(15,23,66,0.32)] bg-slate-900 ${heroScaleHeight} ${
                isBoxedHero ? `${shelfRadiusClass} border-2` : ''
              } select-none touch-pan-y group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 banner-smooth ${
                isDragging ? 'cursor-grabbing' : 'cursor-grab'
              }`}
            >
              {/* Continuous GPU-accelerated horizontal track */}
              <div
                dir="ltr"
                onTransitionEnd={handleTrackTransitionEnd}
                className="flex h-full w-full will-change-transform"
                style={{
                  transform: `translate3d(calc(${-trackIndex * 100}% + ${dragOffsetPx}px), 0, 0)`,
                  transition:
                    transitionMs > 0
                      ? `transform ${transitionMs}ms cubic-bezier(0.22, 1, 0.36, 1)`
                      : 'none',
                }}
              >
                {heroTrackSlides.map((slide, idx) => {
                  const isFirstReal = idx === (isInfiniteTrack ? 1 : 0);
                  return (
                    <div key={`${slide.id}-${idx}`} className="h-full w-full shrink-0 overflow-hidden">
                      <img
                        src={slide.imageUrl}
                        alt={slide.title}
                        width={1200}
                        height={640}
                        loading={isFirstReal || idx === 2 ? 'eager' : 'lazy'}
                        decoding="async"
                        fetchPriority={isFirstReal ? 'high' : 'auto'}
                        draggable={false}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover object-[50%_58%] pointer-events-none select-none transition-transform duration-1000 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.018]"
                      />
                    </div>
                  );
                })}
              </div>

              {/* Optional Caption Pill (toggled via Appearance Studio) */}
              {appearance.layout.heroShowCaption && activeSlide?.title && (
                <div className="absolute bottom-4 right-4 sm:right-6 z-20 pointer-events-none">
                  <div className="px-4 py-2 rounded-2xl bg-slate-950/65 backdrop-blur-md border border-white/20 text-white shadow-lg">
                    <div className="text-xs sm:text-sm font-extrabold">{activeSlide.title}</div>
                  </div>
                </div>
              )}

              {/* Optional Dots Indicator (toggled via Appearance Studio) */}
              {appearance.layout.heroShowDots && heroSlides.length > 1 && (
                <div
                  className="absolute bottom-3.5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-950/45 backdrop-blur-md"
                  onClick={(e) => e.stopPropagation()}
                >
                  {heroSlides.map((s, idx) => (
                    <button
                      key={s.id}
                      type="button"
                      aria-label={`نمایش اسلاید ${toPersianDigits(idx + 1)}`}
                      onClick={() => {
                        setTransitionMs(600);
                        setTrackIndex(idx + 1);
                        setInteractionVersion((v) => v + 1);
                      }}
                      className={`h-2 rounded-full transition-all ${
                        idx === slideIdx ? 'w-6 bg-white' : 'w-2 bg-white/50 hover:bg-white/80'
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>
          </motion.section>
        );
      }

      case 'amazingDeals':
        return (
          <AmazingDealsSection
            key="amazingDeals"
            products={amazingDeals}
            appearance={appearance}
            widthMode={section.widthMode}
            sizeScale={section.sizeScale}
            categoryLabels={categoryLabels}
            onSelectProduct={handleSelectProduct}
            onViewAll={handleViewAllProducts}
          />
        );

      case 'audioShowcase':
        return (
          <motion.section
            key="audioShowcase"
            data-section-id="audioShowcase"
            aria-label={appearance.secondaryShelf.title}
            initial={disableMotion ? false : { opacity: 0, y: 20 }}
            whileInView={disableMotion ? undefined : { opacity: 1, y: 0 }}
            viewport={disableMotion ? undefined : { once: true, amount: 0.08 }}
            transition={disableMotion ? undefined : { duration: 0.58, ease: SMOOTH_EASE }}
            className={sectionWidthClass}
          >
            <div className={`liquid-glass ${shelfRadiusClass} p-3 sm:p-4`}>
              <div className="flex flex-col lg:flex-row gap-3 items-stretch">
                {/* Right Anchor Gradient Panel inside the unified shelf frame */}
                <div
                  className="lg:w-56 shrink-0 rounded-[20px] text-white p-3.5 sm:p-4 flex flex-col justify-between gap-2.5 lg:items-center lg:text-center shadow-[0_14px_30px_-14px_rgba(15,35,86,0.48)]"
                  style={{
                    background: `linear-gradient(135deg, ${appearance.secondaryShelf.gradientStart}, ${appearance.secondaryShelf.gradientEnd})`,
                  }}
                >
                  <div className="flex items-center justify-between gap-3 lg:flex-col lg:gap-2">
                    <div className="flex items-center gap-2.5 lg:flex-col lg:gap-2">
                      <div className="h-9 w-9 lg:h-10 lg:w-10 rounded-2xl bg-white/18 border border-white/30 backdrop-blur-md flex items-center justify-center shrink-0 shadow-inner">
                        <Headphones className="h-5 w-5 text-sky-200" aria-hidden="true" />
                      </div>
                      <div className="text-right lg:text-center">
                        <h2 className="text-base sm:text-lg font-extrabold leading-tight">
                          {appearance.secondaryShelf.title}
                        </h2>
                        {appearance.secondaryShelf.subtitle && (
                          <p className="text-[10px] sm:text-[11px] text-white/85 mt-0.5 leading-4">
                            {appearance.secondaryShelf.subtitle}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 w-full">
                    <button
                      type="button"
                      onClick={() =>
                        onNavigate(
                          appearance.secondaryShelf.categoryFilter &&
                            appearance.secondaryShelf.categoryFilter !== 'all'
                            ? { view: 'products', category: appearance.secondaryShelf.categoryFilter }
                            : { view: 'products' }
                        )
                      }
                      className="flex-1 py-2 px-3 rounded-xl bg-white text-[#0f2356] hover:bg-indigo-50 text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 transition-all shadow-sm active:scale-95"
                    >
                      <span>مشاهده همه</span>
                      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => scrollSecondaryShelf('prev')}
                        aria-label="اسکرول قفسه دوم به راست"
                        className="h-8 w-8 rounded-xl bg-white/18 hover:bg-white/30 border border-white/25 text-white flex items-center justify-center transition-colors"
                      >
                        <ChevronRight className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => scrollSecondaryShelf('next')}
                        aria-label="اسکرول قفسه دوم به چپ"
                        className="h-8 w-8 rounded-xl bg-white/18 hover:bg-white/30 border border-white/25 text-white flex items-center justify-center transition-colors"
                      >
                        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Horizontal Left/Right Scrollable Shelf */}
                <div
                  ref={secondaryShelfRef}
                  className="flex-1 min-w-0 flex items-stretch horizontal-shelf-track no-scrollbar snap-x snap-mandatory divide-x divide-indigo-100/75 select-none"
                >
                  {secondaryShelfProducts.map((product, idx) => (
                    <div
                      key={product.id}
                      className={`${getShelfCardWidthClass(section.sizeScale)} shrink-0 snap-start px-1.5 first:pr-0 last:pl-0 overflow-hidden`}
                    >
                      <ProductCard
                        product={product}
                        index={idx}
                        compact
                        unifiedShelf
                        appearance={appearance}
                        categoryLabels={categoryLabels}
                        onSelect={handleSelectProduct}
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </motion.section>
        );

      case 'promoBanners': {
        if (activePromoBanners.length === 0) return null;
        const promoScaleAspect =
          section.sizeScale === 'sm'
            ? 'aspect-[1536/250]'
            : section.sizeScale === 'lg'
              ? 'aspect-[1536/430]'
              : section.sizeScale === 'xl'
                ? 'aspect-[1536/520]'
                : promoAspectClass;
        return (
          <motion.section
            key="promoBanners"
            data-section-id="promoBanners"
            aria-label="بنرهای تبلیغاتی میانی"
            initial={disableMotion ? false : { opacity: 0, y: 20 }}
            whileInView={disableMotion ? undefined : { opacity: 1, y: 0 }}
            viewport={disableMotion ? undefined : { once: true, amount: 0.12 }}
            transition={disableMotion ? undefined : { duration: 0.6, ease: SMOOTH_EASE }}
            className={`perf-section ${sectionWidthClass}`}
          >
            <div
              className={
                appearance.layout.promoBannerLayout === 'grid-2'
                  ? 'grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5'
                  : 'space-y-5 sm:space-y-7'
              }
            >
              {activePromoBanners.map((banner) => (
                <button
                  key={banner.id}
                  type="button"
                  onClick={() => {
                    if (banner.linkType === 'product' && banner.targetProductId) {
                      onNavigate({ view: 'product', id: banner.targetProductId });
                    } else if (banner.targetCategory && banner.targetCategory !== 'all') {
                      onNavigate({ view: 'products', category: banner.targetCategory });
                    } else {
                      onNavigate({ view: 'products' });
                    }
                  }}
                  aria-label={banner.title}
                  className={`block w-full ${promoScaleAspect} ${shelfRadiusClass} overflow-hidden border-2 border-white/95 shadow-[0_20px_48px_-20px_rgba(15,23,66,0.38)] group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 banner-smooth`}
                >
                  <img
                    src={banner.imageUrl}
                    alt={banner.title}
                    loading="lazy"
                    decoding="async"
                    draggable={false}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover group-hover:scale-[1.015] transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  />
                </button>
              ))}
            </div>
          </motion.section>
        );
      }

      case 'categoryGrid':
        return (
          <motion.section
            key="categoryGrid"
            data-section-id="categoryGrid"
            aria-label="خرید بر اساس دسته‌بندی"
            initial={disableMotion ? false : { opacity: 0, y: 20 }}
            whileInView={disableMotion ? undefined : { opacity: 1, y: 0 }}
            viewport={disableMotion ? undefined : { once: true, amount: 0.08 }}
            transition={disableMotion ? undefined : { duration: 0.58, ease: SMOOTH_EASE }}
            className={`perf-section ${sectionWidthClass} space-y-6`}
          >
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <span
                  aria-hidden="true"
                  className="hidden sm:block h-9 w-6 rounded-lg kaveh-dot-grid opacity-80 shrink-0"
                />
                <div className="space-y-1">
                  <div
                    className="text-[11px] font-extrabold"
                    style={{ color: appearance.colors.accentColor }}
                  >
                    دسته‌بندی‌های منتخب {siteConfig.header.brandName}
                  </div>
                  <h2 className="text-xl sm:text-2xl font-extrabold text-slate-950">
                    <span>محصولات برگزیده </span>
                    <span
                      className="underline decoration-2 underline-offset-8"
                      style={{ color: appearance.colors.accentColor }}
                    >
                      بر اساس دسته‌بندی
                    </span>
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 pt-0.5">
                    مقایسه سریع قیمت نقدی و انتخاب هوشمند میان تمامی دسته‌بندی‌ها
                  </p>
                </div>
              </div>

              <div
                role="tablist"
                aria-label="تب‌های دسته‌بندی"
                className="flex items-center gap-1.5 horizontal-shelf-track no-scrollbar p-1.5 rounded-2xl bg-white/65 border border-white/90 backdrop-blur-xl shadow-2xs select-none"
              >
                {homeTabs.map((tab) => {
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveTab(tab.id)}
                      className={`relative px-4 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                        active ? 'text-white' : 'text-slate-700 hover:text-indigo-700'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="homeActiveCategoryTab"
                          transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                          className="absolute inset-0 rounded-xl shadow-sm"
                          style={{
                            background: `linear-gradient(270deg, ${appearance.colors.primaryColor}, ${appearance.colors.accentColor})`,
                          }}
                        />
                      )}
                      <span className="relative z-10">{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <motion.div
              key={activeTab}
              initial={disableMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.32, ease: SMOOTH_EASE }}
              className={`grid ${gridColsClass} gap-3.5 sm:gap-5`}
            >
              {tabbedProducts.map((product, idx) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  index={idx}
                  appearance={appearance}
                  categoryLabels={categoryLabels}
                  onSelect={handleSelectProduct}
                />
              ))}
            </motion.div>

            <div className="text-center pt-1">
              <button
                type="button"
                onClick={() =>
                  onNavigate(
                    activeTab === 'all' ? { view: 'products' } : { view: 'products', category: activeTab }
                  )
                }
                className="inline-flex items-center gap-2 px-7 py-3 rounded-2xl btn-gradient-primary text-xs sm:text-sm font-bold shadow-sm hover:-translate-y-0.5 transition-transform"
              >
                <span>مشاهده تمامی محصولات فروشگاه ({toPersianDigits(products.length)} کالا)</span>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </motion.section>
        );

      case 'bottomServicesAbout':
        return (
          <motion.section
            key="bottomServicesAbout"
            data-section-id="bottomServicesAbout"
            aria-label="خدمات فروشگاه، معرفی کوتاه و شماره‌های تماس"
            initial={disableMotion ? false : { opacity: 0, y: 20 }}
            whileInView={disableMotion ? undefined : { opacity: 1, y: 0 }}
            viewport={disableMotion ? undefined : { once: true, amount: 0.08 }}
            transition={disableMotion ? undefined : { duration: 0.6, ease: SMOOTH_EASE }}
            className={`perf-section ${sectionWidthClass} space-y-5`}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {VALUE_PILLS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="group liquid-glass rounded-2xl p-4 flex items-center gap-3.5 hover:-translate-y-1 hover:border-indigo-300/90 transition-all duration-300"
                  >
                    <div className="h-11 w-11 rounded-2xl btn-gradient-primary flex items-center justify-center shrink-0 shadow-xs transition-transform duration-300 group-hover:scale-105">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="text-xs sm:text-sm font-extrabold text-slate-950 leading-5 group-hover:text-indigo-700 transition-colors">
                        {item.title}
                      </div>
                      <div className="text-[11px] sm:text-xs text-slate-600 leading-5">
                        {item.sub}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className={`liquid-glass ${shelfRadiusClass} p-5 sm:p-6 space-y-5`}>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                <div className="lg:col-span-5 space-y-2 text-right">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span
                        aria-hidden="true"
                        className="hidden sm:block h-6 w-4 rounded kaveh-dot-grid opacity-75 shrink-0"
                      />
                      <h2 className="text-base sm:text-lg font-extrabold text-slate-950">
                        {aboutSection.title}
                      </h2>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-100 px-2.5 py-1 rounded-full">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{supportSection.supportHours}</span>
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-600 leading-7">
                    {aboutSection.description}
                  </p>
                </div>

                <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {supportSection.advisors.map((advisor) => (
                    <a
                      key={advisor.id}
                      href={`tel:${advisor.phone}`}
                      className="group rounded-2xl bg-white/90 hover:bg-white border border-indigo-100/90 hover:border-indigo-300 hover:-translate-y-1 p-3.5 flex flex-col justify-between gap-2.5 transition-all duration-300 shadow-2xs hover:shadow-md"
                    >
                      <div>
                        <div className="text-xs sm:text-sm font-extrabold text-slate-950 group-hover:text-indigo-700 transition-colors">
                          {advisor.name}
                        </div>
                        <div className="text-[11px] font-semibold text-indigo-700 mt-0.5 leading-4">
                          {advisor.role}
                        </div>
                      </div>
                      <div className="pt-2 border-t border-indigo-100/80 flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-slate-900 tabular-nums" dir="ltr">
                          {toPersianDigits(advisor.phone)}
                        </span>
                        <span className="h-7 w-7 rounded-xl btn-gradient-primary flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-110">
                          <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                      </div>
                    </a>
                  ))}

                  <a
                    href={`tel:${supportSection.generalPhone}`}
                    className="group rounded-2xl bg-white/90 hover:bg-white border border-indigo-100/90 hover:border-indigo-300 hover:-translate-y-1 p-3.5 flex flex-col justify-between gap-2.5 transition-all duration-300 shadow-2xs hover:shadow-md"
                  >
                    <div>
                      <div className="text-xs sm:text-sm font-extrabold text-slate-950 group-hover:text-indigo-700 transition-colors">
                        خط ویژه پشتیبانی
                      </div>
                      <div className="text-[11px] font-semibold text-indigo-700 mt-0.5 leading-4">
                        پیگیری سفارش‌ها و مشاوره خرید
                      </div>
                    </div>
                    <div className="pt-2 border-t border-indigo-100/80 flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-slate-900 tabular-nums" dir="ltr">
                        {toPersianDigits(supportSection.generalPhone)}
                      </span>
                      <span className="h-7 w-7 rounded-xl btn-gradient-primary flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-110">
                        <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    </div>
                  </a>
                </div>
              </div>
            </div>
          </motion.section>
        );
      default:
        return null;
    }
  };

  return (
    <div className={`${spacingClass} pb-8`}>
      {appearance.sections.filter((s) => s.visible).map((s) => renderSection(s))}
    </div>
  );
}

import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  MessageSquare,
  ShieldCheck,
  ShoppingCart,
  Star,
  Truck,
} from 'lucide-react';
import type {
  CartItem,
  CategoryItem,
  PaymentMethod,
  Product,
  ProductColor,
  ProductReview,
  SpecialVariantOption,
  UserAccount,
} from '../types/store';
import type { AppRoute } from '../components/Header';
import type { PublicIntegrations } from '../services/api';
import { AmbientOrbs } from '../components/AmbientOrbs';
import { ProductImage } from '../components/ProductImage';
import {
  SNAPP_PAY_COMMISSION_NOTICE,
  formatToman,
  getEffectiveItemPrice,
  toPersianDigits,
} from '../utils/pricing';
import { DEFAULT_CATEGORIES } from '../utils/adminHelpers';

interface ProductDetailPageProps {
  product: Product;
  reviews: ProductReview[];
  categories?: CategoryItem[];
  user: UserAccount | null;
  publicIntegrations: PublicIntegrations;
  onAddToCart: (item: CartItem, goToCart?: boolean) => void;
  onSubmitReview: (
    productId: string,
    rating: number,
    comment: string
  ) => Promise<{ review: ProductReview; updated?: boolean } | void>;
  onNavigate: (route: AppRoute) => void;
}

export function ProductDetailPage({
  product,
  reviews,
  categories,
  user,
  publicIntegrations,
  onAddToCart,
  onSubmitReview,
  onNavigate,
}: ProductDetailPageProps) {
  const slides = product.images.length > 0 ? product.images : [''];
  const [slideIdx, setSlideIdx] = useState(0);
  const [selectedColor, setSelectedColor] = useState<ProductColor | undefined>(
    product.showColors && product.colors.length > 0 ? product.colors[0] : undefined
  );
  const [selectedVariant, setSelectedVariant] = useState<SpecialVariantOption | undefined>(
    product.showSpecialVariant && product.specialVariants.length > 0
      ? product.specialVariants[0]
      : undefined
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [addedNotice, setAddedNotice] = useState(false);
  const [detailTab, setDetailTab] = useState<'specs' | 'review' | 'comments'>('review');

  // Review state
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const [reviewSuccess, setReviewSuccess] = useState('');

  useEffect(() => {
    setSlideIdx(0);
    setSelectedColor(product.showColors && product.colors.length > 0 ? product.colors[0] : undefined);
    setSelectedVariant(
      product.showSpecialVariant && product.specialVariants.length > 0
        ? product.specialVariants[0]
        : undefined
    );
    setPaymentMethod('cash');
    setDetailTab('review');
  }, [product.id, product.showColors, product.showSpecialVariant, product.colors, product.specialVariants]);

  const variantDelta = selectedVariant?.priceDelta ?? 0;
  const installmentCount = publicIntegrations.snappPayInstallmentCount || 4;
  const activePricing = getEffectiveItemPrice(
    product,
    paymentMethod,
    variantDelta,
    installmentCount
  );

  const snappPayNoticeText =
    publicIntegrations.snappPayCommissionNotice || SNAPP_PAY_COMMISSION_NOTICE;

  const productReviews = reviews.filter((r) => r.productId === product.id);
  const avgRating =
    productReviews.length > 0
      ? (productReviews.reduce((s, r) => s + r.rating, 0) / productReviews.length).toFixed(1)
      : '۵.۰';

  const handleNextSlide = () => setSlideIdx((prev) => (prev + 1) % slides.length);
  const handlePrevSlide = () => setSlideIdx((prev) => (prev - 1 + slides.length) % slides.length);

  const handleAdd = (overrideMethod?: PaymentMethod, goToCart = false) => {
    const finalMethod = overrideMethod ?? paymentMethod;
    if (overrideMethod) setPaymentMethod(overrideMethod);
    const item: CartItem = {
      key: `${product.id}__${selectedColor?.id ?? 'nocolor'}__${selectedVariant?.id ?? 'novar'}`,
      productId: product.id,
      quantity: 1,
      selectedColor,
      selectedSpecialVariant: selectedVariant,
      paymentMethod: finalMethod,
    };
    onAddToCart(item, goToCart);
    if (!goToCart) {
      setAddedNotice(true);
      setTimeout(() => setAddedNotice(false), 2400);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setReviewError('');
    setReviewSuccess('');
    if (comment.trim().length < 5) {
      setReviewError('لطفاً دیدگاه خود را با حداقل ۵ کاراکتر بنویسید.');
      return;
    }
    setReviewLoading(true);
    try {
      const res = await onSubmitReview(product.id, rating, comment.trim());
      setComment('');
      setRating(5);
      if (res && res.review.approved === false) {
        setReviewSuccess(
          res.updated
            ? 'دیدگاه شما بروزرسانی شد و پس از تایید مدیریت نمایش داده می‌شود.'
            : 'دیدگاه شما ثبت شد و پس از تایید مدیریت نمایش داده می‌شود.'
        );
      } else if (res?.updated) {
        setReviewSuccess('دیدگاه شما با موفقیت بروزرسانی شد.');
      } else {
        setReviewSuccess('دیدگاه شما با موفقیت ثبت و در صفحه محصول منتشر شد.');
      }
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'خطا در ثبت نظر.');
    } finally {
      setReviewLoading(false);
    }
  };

  const skuDisplay = product.sku?.trim() || product.id.replace(/^prod-/, '').toUpperCase();
  const categoryList = categories && categories.length > 0 ? categories : DEFAULT_CATEGORIES;
  const categoryLabel =
    categoryList.find((c) => c.id === product.category)?.name || product.category;

  return (
    <div className="relative isolate pb-14 space-y-10">
      <AmbientOrbs variant="hero" />

      {/* Top Section: Breadcrumb + tehranspeaker.com 3-Column PDP Architecture in Liquid Glass */}
      <div className="liquid-mesh-soft border-b border-white/80 pt-5 pb-10">
        <div className="relative z-10 mx-auto max-w-[1320px] px-4 sm:px-6 space-y-5">
          {/* Breadcrumb */}
          <nav aria-label="مسیر صفحه" className="flex items-center gap-2 text-xs text-slate-500">
            <button
              type="button"
              onClick={() => onNavigate({ view: 'home' })}
              className="hover:text-indigo-700"
            >
              خانه
            </button>
            <span>›</span>
            <button
              type="button"
              onClick={() => onNavigate({ view: 'products', category: product.category })}
              className="hover:text-indigo-700"
            >
              {categoryLabel}
            </button>
            <span>›</span>
            <span className="text-slate-900 font-bold truncate">{product.title}</span>
          </nav>

          {/* 3-Column Desktop Layout (Gallery 5 | Info & Key Specs 4 | Sticky Buy Box 3 — matches tehranspeaker.com PDP) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
            {/* Column 1 (Right in RTL): Slider Gallery + Thumbnails */}
            <div className="lg:col-span-5 space-y-3.5">
              <div className="liquid-glass rounded-[28px] p-4 space-y-3.5">
                <div className="relative aspect-[4/3] w-full rounded-2xl overflow-hidden bg-white/80">
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={slideIdx}
                      initial={{ opacity: 0, scale: 1.02 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.25 }}
                      className="h-full w-full"
                    >
                      <ProductImage
                        src={slides[slideIdx]}
                        alt={`${product.title} - تصویر ${toPersianDigits(slideIdx + 1)}`}
                        className="h-full w-full object-cover scale-[1.12] transition-transform duration-500"
                      />
                    </motion.div>
                  </AnimatePresence>

                  {slides.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={handlePrevSlide}
                        aria-label="تصویر قبلی محصول"
                        className="absolute right-3 top-1/2 -translate-y-1/2 h-9 w-9 rounded-full bg-white/90 backdrop-blur-md border border-indigo-100 text-[#0f2356] flex items-center justify-center shadow-sm hover:bg-white transition-all"
                      >
                        <ChevronRight className="h-5 w-5" />
                      </button>
                      <button
                        type="button"
                        onClick={handleNextSlide}
                        aria-label="تصویر بعدی محصول"
                        className="absolute left-3 top-1/2 -translate-y-1/2 h-9 w-9 rounded-full bg-white/90 backdrop-blur-md border border-indigo-100 text-[#0f2356] flex items-center justify-center shadow-sm hover:bg-white transition-all"
                      >
                        <ChevronLeft className="h-5 w-5" />
                      </button>
                    </>
                  )}
                </div>

                {/* Square Thumbnail Strip */}
                {slides.length > 1 && (
                  <div className="flex items-center justify-center gap-2.5">
                    {slides.map((imgUrl, i) => (
                      <button
                        key={`${imgUrl}-${i}`}
                        type="button"
                        onClick={() => setSlideIdx(i)}
                        aria-label={`انتخاب تصویر ${toPersianDigits(i + 1)}`}
                        className={`h-16 w-16 sm:h-[72px] sm:w-[72px] rounded-2xl overflow-hidden border-2 bg-white transition-all ${
                          i === slideIdx
                            ? 'border-[#0f2356] ring-2 ring-indigo-500/25 shadow-sm'
                            : 'border-white/90 opacity-75 hover:opacity-100'
                        }`}
                      >
                        <ProductImage src={imgUrl} alt="" className="h-full w-full object-cover" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Column 2 (Center in RTL): Title, Rating, Highlights & Key Specs Grid (tehranspeaker.com style) */}
            <div className="lg:col-span-4 space-y-4">
              <div className="liquid-glass rounded-[28px] p-5 sm:p-6 space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="px-2.5 py-1 rounded-full bg-indigo-50 border border-indigo-100 font-bold text-indigo-800">
                      {product.brand}
                    </span>
                    <span className="inline-flex items-center gap-1 font-bold text-slate-800 tabular-nums">
                      <Star className="h-4 w-4 fill-amber-400 text-amber-400" aria-hidden="true" />
                      {toPersianDigits(avgRating)}
                      <span className="text-slate-400 font-normal">
                        ({toPersianDigits(productReviews.length)} نظر)
                      </span>
                    </span>
                  </div>

                  <h1 className="text-xl sm:text-2xl font-extrabold text-slate-950 leading-snug">
                    {product.title}
                  </h1>
                  <p className="text-xs sm:text-sm text-slate-600 leading-6">
                    {product.shortDescription}
                  </p>
                </div>

                {/* Key Specs 2-Col Pills (exact tehranspeaker.com center spec cards) */}
                <div className="space-y-2.5 pt-3 border-t border-indigo-100/75">
                  <h2 className="text-xs font-extrabold text-slate-900">مشخصات کلیدی</h2>
                  <div className="grid grid-cols-2 gap-2.5">
                    {product.keySpecs.slice(0, 6).map((spec) => (
                      <div
                        key={spec.label}
                        className="rounded-2xl bg-white/80 border border-indigo-100/70 px-3 py-2.5"
                      >
                        <div className="text-[10px] text-slate-500">{spec.label}</div>
                        <div className="text-xs font-bold text-slate-900 mt-0.5 leading-snug">
                          {spec.value}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Short Feature Chips */}
                {product.shortFeatures.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {product.shortFeatures.map((feat) => (
                      <span
                        key={feat}
                        className="px-2.5 py-1 rounded-xl bg-indigo-50/75 border border-indigo-100/80 text-[11px] font-semibold text-indigo-950"
                      >
                        {feat}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Column 3 (Left in RTL): Sticky Buy Box (Colors, Variants, Cash vs SnappPay, CTA, SKU) */}
            <div className="lg:col-span-3 space-y-3.5 lg:sticky lg:top-28">
              <div className="liquid-glass-strong rounded-[28px] p-5 space-y-4">
                {/* Stock & Guarantee Badge */}
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-indigo-100/80">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
                    <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
                    <span className="truncate">{product.warranty || 'گارانتی اصالت و سلامت'}</span>
                  </span>
                  <span
                    className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                      product.stock > 0
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-rose-50 text-rose-600'
                    }`}
                  >
                    {product.stock > 0 ? 'موجود در انبار' : 'ناموجود'}
                  </span>
                </div>

                {/* Color Swatches */}
                {product.showColors && product.colors.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-extrabold text-slate-900">
                      رنگ:{' '}
                      <span className="font-semibold text-indigo-700">{selectedColor?.name}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      {product.colors.map((color) => {
                        const active = selectedColor?.id === color.id;
                        return (
                          <button
                            key={color.id}
                            type="button"
                            onClick={() => setSelectedColor(color)}
                            aria-label={`رنگ ${color.name}`}
                            aria-pressed={active}
                            title={color.name}
                            className={`h-8 w-8 rounded-full border-2 transition-all flex items-center justify-center ${
                              active
                                ? 'border-indigo-600 ring-2 ring-indigo-500/30 scale-110'
                                : 'border-slate-300 hover:scale-105'
                            }`}
                            style={{ backgroundColor: color.hex }}
                          >
                            {active && (
                              <Check className="h-3.5 w-3.5 text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Special Variant Selector */}
                {product.showSpecialVariant && product.specialVariants.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-indigo-100/70">
                    <div className="text-xs font-extrabold text-slate-900">
                      {product.specialVariantLabel || 'انتخاب نسخه'}:
                    </div>
                    <div className="flex flex-col gap-1.5">
                      {product.specialVariants.map((variant) => {
                        const active = selectedVariant?.id === variant.id;
                        return (
                          <button
                            key={variant.id}
                            type="button"
                            onClick={() => setSelectedVariant(variant)}
                            aria-pressed={active}
                            className={`w-full text-right px-3 py-2 rounded-xl border text-xs font-bold transition-all flex items-center justify-between gap-2 ${
                              active
                                ? 'border-indigo-600 bg-indigo-50 text-indigo-950'
                                : 'border-slate-200 bg-white/90 text-slate-700 hover:border-indigo-300'
                            }`}
                          >
                            <span className="truncate">{variant.label}</span>
                            {variant.priceDelta > 0 && (
                              <span className="text-[10px] opacity-80 tabular-nums shrink-0">
                                +{formatToman(variant.priceDelta)}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Payment Method Switcher: Cash (with Discount) vs SnappPay (Installments without Discount) */}
                <div className="space-y-3 pt-2 border-t border-indigo-100/70">
                  <div className="text-[11px] font-bold text-slate-600">انتخاب روش پرداخت:</div>
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-indigo-50/85 border border-indigo-100">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('cash')}
                      aria-pressed={paymentMethod === 'cash'}
                      className={`py-2 px-2 rounded-xl text-[11px] font-bold transition-all ${
                        paymentMethod === 'cash'
                          ? 'bg-white text-indigo-950 shadow-sm ring-1 ring-indigo-200'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      نقدی (با تخفیف)
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('snapppay')}
                      aria-pressed={paymentMethod === 'snapppay'}
                      className={`py-2 px-2 rounded-xl text-[11px] font-bold transition-all ${
                        paymentMethod === 'snapppay'
                          ? 'bg-white text-indigo-950 shadow-sm ring-1 ring-indigo-200'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      قسطی اسنپ‌پی
                    </button>
                  </div>

                  {/* Price Output */}
                  <div className="space-y-1.5 pt-1">
                    {paymentMethod === 'cash' && activePricing.discountAmount > 0 && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2.5 py-0.5 rounded-lg bg-gradient-to-l from-[#0f2356] via-indigo-600 to-sky-500 text-white text-[11px] font-extrabold tabular-nums">
                          {toPersianDigits(product.discountPercent)}٪ تخفیف
                        </span>
                        <span className="text-xs text-slate-400 line-through tabular-nums">
                          {formatToman(activePricing.originalUnitPrice)}
                        </span>
                      </div>
                    )}

                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-xs text-slate-500">قیمت محصول:</span>
                      <span className="text-xl font-extrabold text-slate-950 tabular-nums">
                        {formatToman(activePricing.appliedUnitPrice)}
                      </span>
                    </div>

                    {/* Exact SnappPay Commission Notice */}
                    {paymentMethod === 'snapppay' ? (
                      <div
                        role="alert"
                        className="rounded-2xl bg-rose-50/90 border border-rose-200 p-3 flex items-start gap-2 text-rose-900"
                      >
                        <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                        <div className="space-y-1 text-[11px] leading-5">
                          <p className="font-extrabold">{snappPayNoticeText}</p>
                          <p className="tabular-nums text-rose-800">
                            {toPersianDigits(installmentCount)} قسط ماهانه:{' '}
                            <strong>{formatToman(activePricing.monthlyInstallment)}</strong>
                          </p>
                        </div>
                      </div>
                    ) : (
                      <p className="text-[11px] font-medium text-rose-600/90 leading-5">
                        {snappPayNoticeText}
                      </p>
                    )}
                  </div>

                  {/* Action Buttons */}
                  <div className="space-y-2 pt-1">
                    <button
                      type="button"
                      disabled={product.stock <= 0}
                      onClick={() => handleAdd(undefined, false)}
                      className="w-full btn-gradient-primary inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl text-sm font-bold disabled:opacity-50 shadow-sm"
                    >
                      {addedNotice ? (
                        <>
                          <Check className="h-4 w-4" aria-hidden="true" />
                          <span>به سبد خرید اضافه شد</span>
                        </>
                      ) : (
                        <>
                          <ShoppingCart className="h-4 w-4" aria-hidden="true" />
                          <span>افزودن به سبد خرید</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={product.stock <= 0}
                      onClick={() => handleAdd('snapppay', true)}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl bg-white border border-indigo-200 text-[#0f2356] text-xs font-extrabold hover:border-indigo-500 hover:bg-indigo-50/50 disabled:opacity-50 transition-all"
                    >
                      <span>خرید اقساطی با اسنپ‌پی</span>
                    </button>
                  </div>
                </div>

                {/* Fast Delivery + SKU Strip (tehranspeaker.com bottom of buy box) */}
                <div className="pt-3 border-t border-indigo-100/80 flex items-center justify-between text-[11px] text-slate-600">
                  <span className="inline-flex items-center gap-1 font-semibold">
                    <Truck className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
                    <span>ارسال سریع</span>
                  </span>
                  <span className="font-mono text-[10px] text-slate-500" dir="ltr">
                    SKU: {skuDisplay}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Tabbed Product Sections (tehranspeaker.com clean horizontal tab bar) */}
      <div className="relative z-10 mx-auto max-w-[1320px] px-4 sm:px-6 space-y-6">
        <div
          role="tablist"
          aria-label="بخش‌های اطلاعات محصول"
          className="liquid-glass rounded-2xl p-1.5 flex items-center gap-2 overflow-x-auto"
        >
          {[
            { id: 'review', label: 'نقد و بررسی تخصصی و تصاویر' },
            { id: 'specs', label: 'مشخصات فنی کامل' },
            { id: 'comments', label: `نظرات کاربران (${toPersianDigits(productReviews.length)})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={detailTab === tab.id}
              onClick={() => setDetailTab(tab.id as typeof detailTab)}
              className={`px-5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold transition-all whitespace-nowrap shrink-0 ${
                detailTab === tab.id
                  ? 'bg-[#0f2356] text-white shadow-sm'
                  : 'text-slate-700 hover:bg-white/70'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {detailTab === 'review' && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 liquid-glass rounded-[28px] p-6 sm:p-8 space-y-6">
              <div className="space-y-2.5">
                <h2 className="text-xl font-extrabold text-slate-950">توضیحات کامل محصول</h2>
                <p className="text-sm sm:text-base text-slate-600 leading-8">
                  {product.fullDescription}
                </p>
              </div>
              <div className="pt-5 border-t border-indigo-100/70 space-y-2.5">
                <h3 className="text-base font-extrabold text-indigo-950">بررسی کوتاه تخصصی آواتک</h3>
                <p className="text-sm text-slate-700 leading-8 rounded-2xl bg-indigo-50/55 border border-indigo-100/80 p-4">
                  {product.shortReview}
                </p>
              </div>
            </div>

            <div className="lg:col-span-5 space-y-3.5">
              <h2 className="text-lg font-extrabold text-slate-950">تصاویر بیشتر محصول</h2>
              <div className="grid grid-cols-2 gap-3.5">
                {(product.extraImages.length > 0 ? product.extraImages : slides.slice(0, 2)).map(
                  (extraSrc, idx) => (
                    <div
                      key={`${extraSrc}-${idx}`}
                      className="liquid-glass rounded-3xl overflow-hidden aspect-[4/3] bg-slate-50"
                    >
                      <ProductImage
                        src={extraSrc}
                        alt={`نمای تکمیلی ${product.title}`}
                        className="h-full w-full object-cover"
                      />
                    </div>
                  )
                )}
              </div>
            </div>
          </section>
        )}

        {detailTab === 'specs' && (
          <section className="liquid-glass rounded-[28px] p-6 sm:p-8 space-y-4">
            <h2 className="text-xl font-extrabold text-slate-950">جدول مشخصات فنی</h2>
            <div className="divide-y divide-indigo-100/70">
              {product.keySpecs.map((spec) => (
                <div key={spec.label} className="py-3.5 grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <div className="sm:col-span-4 text-xs sm:text-sm font-bold text-slate-500">
                    {spec.label}
                  </div>
                  <div className="sm:col-span-8 text-xs sm:text-sm font-extrabold text-slate-950">
                    {spec.value}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {detailTab === 'comments' && (
          <section className="liquid-glass rounded-[28px] p-6 sm:p-8 space-y-7">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-indigo-100/70">
              <h2 className="text-xl font-extrabold text-slate-950 flex items-center gap-2">
                <MessageSquare className="h-5 w-5 text-indigo-600" aria-hidden="true" />
                <span>نظرات کاربران ({toPersianDigits(productReviews.length)})</span>
              </h2>
              <div className="flex items-center gap-1 text-amber-400">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star key={i} className="h-4 w-4 fill-amber-400 text-amber-400" aria-hidden="true" />
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <div className="lg:col-span-5">
                {user ? (
                  <form
                    onSubmit={handleReviewSubmit}
                    className="rounded-3xl bg-white/90 border border-indigo-100 p-5 sm:p-6 space-y-4"
                  >
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-950">ثبت دیدگاه جدید</h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        ثبت با نام <strong className="text-indigo-800">{user.fullName}</strong>
                      </p>
                    </div>

                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((starVal) => (
                        <button
                          key={starVal}
                          type="button"
                          onClick={() => setRating(starVal)}
                          aria-label={`امتیاز ${toPersianDigits(starVal)} ستاره`}
                          className="p-1 rounded-lg hover:bg-indigo-50"
                        >
                          <Star
                            className={`h-6 w-6 ${
                              starVal <= rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'
                            }`}
                          />
                        </button>
                      ))}
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="review-comment" className="block text-xs font-bold text-slate-700">
                        متن نظر شما
                      </label>
                      <textarea
                        id="review-comment"
                        rows={4}
                        value={comment}
                        onChange={(e) => setComment(e.target.value)}
                        placeholder="تجربه خرید و کیفیت این محصول را بنویسید..."
                        className="w-full rounded-2xl border border-indigo-100 bg-white px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>

                    {reviewError && <p className="text-xs text-rose-600 font-semibold">{reviewError}</p>}
                    {reviewSuccess && (
                      <p className="text-xs text-emerald-700 font-semibold">{reviewSuccess}</p>
                    )}

                    <button
                      type="submit"
                      disabled={reviewLoading}
                      className="w-full btn-gradient-primary py-3 rounded-full text-sm font-bold disabled:opacity-50"
                    >
                      {reviewLoading ? 'در حال ثبت...' : 'ثبت نظر'}
                    </button>
                  </form>
                ) : (
                  <div className="rounded-3xl bg-white/85 border border-indigo-100 p-6 text-center space-y-3.5">
                    <h3 className="text-sm font-extrabold text-slate-950">
                      ثبت نظر مخصوص کاربران عضو فروشگاه
                    </h3>
                    <p className="text-xs text-slate-600 leading-6">
                      برای ثبت دیدگاه خود ابتدا وارد حساب کاربری شوید یا در چند ثانیه ثبت‌نام کنید.
                    </p>
                    <button
                      type="button"
                      onClick={() => onNavigate({ view: 'auth' })}
                      className="btn-gradient-primary px-6 py-2.5 rounded-full text-xs font-bold"
                    >
                      ورود یا ثبت‌نام برای ثبت نظر
                    </button>
                  </div>
                )}
              </div>

              <div className="lg:col-span-7 space-y-3.5">
                {productReviews.length === 0 ? (
                  <p className="text-sm text-slate-500 py-8 text-center">
                    هنوز نظری ثبت نشده است.
                  </p>
                ) : (
                  productReviews.map((rev) => (
                    <article
                      key={rev.id}
                      className="rounded-2xl bg-white/90 border border-indigo-100/80 p-4 sm:p-5 flex items-start gap-3.5"
                    >
                      <div className="h-10 w-10 rounded-full bg-[#0f2356] text-white text-sm font-extrabold flex items-center justify-center shrink-0">
                        {rev.userName.slice(0, 1)}
                      </div>
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <strong className="text-sm font-extrabold text-slate-950">
                            {rev.userName}
                          </strong>
                          <div className="flex items-center gap-0.5">
                            {Array.from({ length: 5 }).map((_, i) => (
                              <Star
                                key={i}
                                className={`h-3.5 w-3.5 ${
                                  i < rev.rating ? 'fill-amber-400 text-amber-400' : 'text-slate-200'
                                }`}
                              />
                            ))}
                          </div>
                        </div>
                        <p className="text-xs sm:text-sm text-slate-700 leading-7">{rev.comment}</p>
                        {rev.adminReply && (
                          <div className="mt-2.5 rounded-xl bg-indigo-50/85 border border-indigo-200/80 px-3.5 py-2.5 space-y-1">
                            <div className="text-[11px] font-extrabold text-indigo-800 flex items-center gap-1.5">
                              <ShieldCheck className="h-3.5 w-3.5 text-indigo-600 shrink-0" />
                              <span>پاسخ مدیریت فروشگاه</span>
                            </div>
                            <p className="text-xs text-slate-700 leading-6">{rev.adminReply}</p>
                          </div>
                        )}
                      </div>
                    </article>
                  ))
                )}
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

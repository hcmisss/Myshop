import { memo } from 'react';
import { motion } from 'motion/react';
import { Eye, Truck } from 'lucide-react';
import type { AppearanceConfig, Product } from '../types/store';
import { ProductImage } from './ProductImage';
import { calculateProductDiscount, formatToman, toPersianDigits } from '../utils/pricing';
import { DEFAULT_APPEARANCE } from '../utils/appearance';

interface ProductCardProps {
  product: Product;
  onSelect: (productId: string) => void;
  index?: number;
  countdownText?: string;
  compact?: boolean;
  /** When true, the card sits inside a unified shelf container so it shares the shelf's single frame instead of drawing a second outer card box */
  unifiedShelf?: boolean;
  appearance?: AppearanceConfig;
  categoryLabels?: Record<string, string>;
}

const DEFAULT_CATEGORY_LABELS: Record<string, string> = {
  mobile: 'موبایل',
  laptop: 'لپ‌تاپ',
  audio: 'اسپیکر و صدا',
  gadget: 'گجت هوشمند',
  powerbank: 'پاوربانک و شارژر',
  glass: 'گلس و محافظ صفحه',
};

const SMOOTH_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const ProductCard = memo(function ProductCard({
  product,
  onSelect,
  index = 0,
  countdownText,
  compact = false,
  unifiedShelf = false,
  appearance,
  categoryLabels,
}: ProductCardProps) {
  const cfg = appearance ?? DEFAULT_APPEARANCE;
  const pricing = calculateProductDiscount(product.originalPrice, product.discountPercent);
  const swatches =
    cfg.cardDisplay.showColorSwatches && product.showColors ? product.colors.slice(0, 4) : [];
  const resolvedCategoryLabel =
    categoryLabels?.[product.category] ??
    DEFAULT_CATEGORY_LABELS[product.category] ??
    product.category;

  const disableMotion = unifiedShelf || cfg.effects.animationMode === 'none';

  const cardRadiusClass =
    cfg.layout.borderRadius === 'sharp'
      ? 'rounded-xl'
      : cfg.layout.borderRadius === 'pill'
        ? 'rounded-[1.85rem]'
        : compact
          ? 'rounded-[1.35rem]'
          : 'rounded-[1.5rem]';

  const cardSurfaceClass =
    cfg.layout.cardStyle === 'minimal'
      ? 'bg-white border border-slate-200/90 shadow-2xs hover:border-indigo-300'
      : cfg.layout.cardStyle === 'elevated'
        ? 'bg-white/95 border border-white shadow-[0_18px_38px_-16px_rgba(15,23,66,0.22)] hover:shadow-[0_26px_50px_-18px_rgba(15,23,66,0.3)]'
        : 'liquid-glass hover:border-indigo-300/95 hover:shadow-[0_24px_46px_-18px_rgba(67,56,202,0.26)]';

  return (
    <motion.article
      initial={disableMotion ? false : { opacity: 0, y: 14 }}
      whileInView={disableMotion ? undefined : { opacity: 1, y: 0 }}
      viewport={disableMotion ? undefined : { once: true, amount: 0.08 }}
      transition={
        disableMotion
          ? undefined
          : {
              duration: cfg.effects.animationMode === 'subtle' ? 0.24 : 0.45,
              delay: Math.min(index, 4) * 0.04,
              ease: SMOOTH_EASE,
            }
      }
      onClick={() => onSelect(product.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(product.id);
        }
      }}
      className={`group relative flex flex-col justify-between cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 h-full overflow-hidden ${
        unifiedShelf
          ? 'rounded-2xl p-2.5 sm:p-3 gap-2 bg-transparent hover:bg-white/55 transition-colors duration-200'
          : `${cardSurfaceClass} ${cardRadiusClass} ${
              compact ? 'p-2.5 gap-1.5' : 'p-3 sm:p-3.5 gap-2.5'
            } ${
              cfg.effects.animationMode === 'none' ? '' : 'hover:-translate-y-1.5'
            } transition-[transform,box-shadow,border-color,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]`
      }`}
    >
      <div className={compact ? 'space-y-1.5' : 'space-y-2'}>
        {/* Top Row: Capsule Discount Badge (Dynamic Theme Color) + Brand / Countdown */}
        {(cfg.cardDisplay.showDiscountBadge ||
          cfg.cardDisplay.showBrandName ||
          Boolean(product.badgeText) ||
          countdownText) && (
          <div className="flex items-center justify-between gap-1.5 min-h-[22px]">
            {cfg.cardDisplay.showDiscountBadge && pricing.discountPercent > 0 ? (
              <span
                className="px-2.5 py-0.5 rounded-full text-white text-[10px] font-extrabold tabular-nums shadow-xs shrink-0"
                style={{
                  background: `linear-gradient(120deg, ${cfg.colors.primaryColor}, ${cfg.colors.discountBadgeColor})`,
                }}
              >
                {toPersianDigits(pricing.discountPercent)}٪ تخفیف
              </span>
            ) : product.badgeText ? (
              <span
                className="px-2.5 py-0.5 rounded-full text-white text-[10px] font-extrabold shadow-xs shrink-0 truncate max-w-[115px]"
                style={{
                  background: `linear-gradient(120deg, ${cfg.colors.primaryColor}, ${cfg.colors.accentColor})`,
                }}
              >
                {product.badgeText}
              </span>
            ) : cfg.cardDisplay.showBrandName ? (
              <span className="px-2.5 py-0.5 rounded-full bg-indigo-50/90 text-indigo-800 text-[10px] font-bold shrink-0">
                {product.brand}
              </span>
            ) : (
              <span />
            )}

            {countdownText ? (
              <span
                className="px-1.5 py-0.5 rounded-lg bg-indigo-50/95 text-indigo-800 text-[10px] font-bold tabular-nums"
                dir="ltr"
              >
                {countdownText}
              </span>
            ) : cfg.cardDisplay.showBrandName ? (
              <span className="text-[10px] font-bold text-slate-500 truncate max-w-[90px] group-hover:text-indigo-700 transition-colors">
                {product.brand}
              </span>
            ) : null}
          </div>
        )}

        {/* Seamless Product Image Stage (one single unified frame behind the product) */}
        <div
          className={`relative w-full overflow-hidden ${
            compact ? 'aspect-[4/3] rounded-xl' : 'aspect-[4/3] rounded-2xl'
          }`}
        >
          <ProductImage
            src={product.images[0] || ''}
            alt={product.title}
            eager={index < 2}
            className={`relative z-10 h-full w-full object-cover scale-[1.15] pointer-events-none select-none ${
              unifiedShelf || cfg.effects.animationMode === 'none'
                ? ''
                : 'group-hover:scale-[1.22] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]'
            }`}
          />
        </div>

        {/* Meta Row: Fast Delivery + Color Swatches / Category */}
        {(cfg.cardDisplay.showFastDelivery || swatches.length > 0) && (
          <div className="flex items-center justify-between gap-2 pt-0.5 min-h-[20px]">
            {cfg.cardDisplay.showFastDelivery ? (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-600 shrink-0">
                <Truck
                  className="h-3 w-3 shrink-0"
                  style={{ color: cfg.colors.accentColor }}
                  aria-hidden="true"
                />
                <span>ارسال سریع</span>
              </span>
            ) : (
              <span />
            )}

            {swatches.length > 0 ? (
              <div className="flex items-center gap-1" aria-label="رنگ‌های موجود">
                {swatches.map((color) => (
                  <span
                    key={color.id}
                    title={color.name}
                    className="h-2.5 w-2.5 rounded-full border border-slate-300/90 shrink-0 transition-transform duration-200 group-hover:scale-110"
                    style={{ backgroundColor: color.hex }}
                  />
                ))}
              </div>
            ) : (
              <span
                className="text-[10px] font-semibold truncate"
                style={{ color: cfg.colors.accentColor }}
              >
                {resolvedCategoryLabel}
              </span>
            )}
          </div>
        )}

        {/* Concise Product Title */}
        <div className="space-y-0.5 text-right pt-0.5">
          <h3
            className={`font-extrabold text-slate-950 line-clamp-2 group-hover:text-indigo-700 transition-colors ${
              compact
                ? 'text-[11px] sm:text-xs leading-5 min-h-[38px]'
                : 'text-xs sm:text-[13px] leading-6 min-h-[44px]'
            }`}
          >
            {product.title}
          </h3>
        </div>
      </div>

      {/* Bottom Row: Full Unclipped Strikethrough Old Price + Final Price + View Icon Button */}
      <div
        className={`border-t border-indigo-100/70 flex items-end justify-between gap-2 ${
          compact ? 'pt-2' : 'pt-2.5'
        }`}
      >
        <div className="flex-1 text-right space-y-0.5">
          {cfg.cardDisplay.showOldPrice && pricing.discountAmount > 0 ? (
            <div className="text-[11px] font-semibold text-slate-400 line-through decoration-rose-400/75 tabular-nums whitespace-nowrap leading-4">
              {formatToman(pricing.basePrice)}
            </div>
          ) : (
            <div className="text-[10px] font-semibold text-slate-400 leading-4">
              قیمت نقدی:
            </div>
          )}
          <div
            className={`font-black transition-colors tabular-nums whitespace-nowrap leading-5 ${
              compact ? 'text-xs sm:text-[13px]' : 'text-[13px] sm:text-sm'
            }`}
            style={{ color: cfg.colors.primaryColor }}
          >
            {formatToman(pricing.discountedPrice)}
          </div>
        </div>

        <span
          aria-hidden="true"
          style={{ backgroundColor: cfg.colors.primaryColor }}
          className={`inline-flex items-center justify-center rounded-xl text-white font-bold shrink-0 shadow-xs transition-all duration-300 group-hover:opacity-90 ${
            compact
              ? 'h-7 w-7'
              : 'h-8 w-8 sm:w-auto sm:px-2.5 sm:py-1.5 sm:gap-1 sm:rounded-full text-[11px]'
          }`}
        >
          {!compact && <span className="hidden sm:inline">مشاهده</span>}
          <Eye className="h-3.5 w-3.5 text-sky-200" />
        </span>
      </div>
    </motion.article>
  );
});

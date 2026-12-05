import { Headphones, MapPin, Phone, ShieldCheck, Truck } from 'lucide-react';
import type { SiteConfig } from '../types/store';
import type { AppRoute } from './Header';
import { toPersianDigits } from '../utils/pricing';

interface FooterProps {
  siteConfig: SiteConfig;
  onNavigate: (next: AppRoute) => void;
}

export function Footer({ siteConfig, onNavigate }: FooterProps) {
  const { footer, header } = siteConfig;

  const socialButtons = [
    {
      id: 'instagram',
      label: 'اینستاگرام',
      href: footer.socials.instagram,
      bg: 'bg-gradient-to-tr from-amber-500 via-pink-500 to-purple-600 text-white border-transparent',
      icon: (
        <svg viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current" strokeWidth="2" aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
        </svg>
      ),
    },
    {
      id: 'telegram',
      label: 'تلگرام',
      href: footer.socials.telegram,
      bg: 'bg-sky-500 text-white border-transparent',
      icon: (
        <svg viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current" strokeWidth="2" aria-hidden="true">
          <path d="M21 4L3 11l6.5 2.5L18 7l-6.2 8.2L12 20l3-3.5L19 19l2-15z" />
        </svg>
      ),
    },
    {
      id: 'aparat',
      label: 'آپارات',
      href: footer.socials.aparat,
      bg: 'bg-white text-slate-700 border-indigo-100 hover:border-indigo-400',
      icon: (
        <svg viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current" strokeWidth="1.9" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <polygon points="10,8.5 16,12 10,15.5" fill="currentColor" stroke="none" />
        </svg>
      ),
    },
    {
      id: 'twitter',
      label: 'ایکس',
      href: footer.socials.twitter,
      bg: 'bg-white text-slate-700 border-indigo-100 hover:border-indigo-400',
      icon: (
        <svg viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current" strokeWidth="1.9" aria-hidden="true">
          <path d="M4 4l16 16M20 4L4 20" />
        </svg>
      ),
    },
    {
      id: 'linkedin',
      label: 'لینکدین',
      href: footer.socials.linkedin,
      bg: 'bg-white text-slate-700 border-indigo-100 hover:border-indigo-400',
      icon: (
        <svg viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current" strokeWidth="1.9" aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="3" />
          <path d="M8 11v6M8 8v.01M12 17v-6m0 2c0-1.5 1-2 2.2-2s2.3.8 2.3 2.5V17" />
        </svg>
      ),
    },
  ];

  return (
    <footer className="relative z-10 mt-14 pb-20 md:pb-0 border-t border-white/90 bg-white/70 backdrop-blur-2xl shadow-[0_-10px_34px_-18px_rgba(15,23,66,0.16)]">
      {/* Top 3-Pillar Service Strip (tehranspeaker.com signature footer header) */}
      <div className="border-b border-indigo-100/80 bg-white/55">
        <div className="mx-auto max-w-[1320px] px-5 sm:px-8 py-5 grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="flex items-center justify-center sm:justify-start gap-3">
            <div className="h-10 w-10 rounded-2xl bg-[#0f2356] text-sky-300 flex items-center justify-center shrink-0">
              <Headphones className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <div className="text-sm font-extrabold text-slate-950">پشتیبانی ۲۴ ساعته</div>
              <div className="text-xs text-slate-500">مشاوره تخصصی قبل و بعد از خرید</div>
            </div>
          </div>

          <div className="flex items-center justify-center gap-3">
            <div className="h-10 w-10 rounded-2xl bg-[#0f2356] text-sky-300 flex items-center justify-center shrink-0">
              <Truck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <div className="text-sm font-extrabold text-slate-950">ارسال اکسپرس سراسری</div>
              <div className="text-xs text-slate-500">تحویل فوری تهران و پست پیشتاز ایران</div>
            </div>
          </div>

          <div className="flex items-center justify-center sm:justify-end gap-3">
            <div className="h-10 w-10 rounded-2xl bg-[#0f2356] text-sky-300 flex items-center justify-center shrink-0">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <div className="text-sm font-extrabold text-slate-950">ضمانت اصالت و ۷ روز بازگشت</div>
              <div className="text-xs text-slate-500">تضمین کالاهای اورجینال و رجیستری رسمی</div>
            </div>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-[1320px] px-5 sm:px-8 py-11">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 pb-10 border-b border-indigo-100/80">
          {/* Store Summary & Contact */}
          <div className="lg:col-span-4 space-y-3.5">
            <h2 className="text-xl font-extrabold text-slate-950">{header.brandName}</h2>
            <p className="text-xs sm:text-sm leading-7 text-slate-600">
              {siteConfig.aboutSection?.description || footer.aboutText}
            </p>
            <div className="space-y-2 text-xs sm:text-sm text-slate-600 pt-1">
              <a
                href={`tel:${footer.supportPhone}`}
                className="flex items-center gap-2 hover:text-indigo-700 transition-colors"
              >
                <Phone className="h-4 w-4 text-indigo-600 shrink-0" aria-hidden="true" />
                <span>خط ویژه پشتیبانی:</span>
                <span className="tabular-nums font-extrabold text-slate-900" dir="ltr">
                  {toPersianDigits(footer.supportPhone)}
                </span>
              </a>
              {siteConfig.supportSection?.advisors?.map((adv) => (
                <a
                  key={adv.id}
                  href={`tel:${adv.phone}`}
                  className="flex items-center gap-2 hover:text-indigo-700 transition-colors"
                >
                  <Phone className="h-4 w-4 text-indigo-600 shrink-0" aria-hidden="true" />
                  <span>{adv.name}:</span>
                  <span className="tabular-nums font-extrabold text-slate-900" dir="ltr">
                    {toPersianDigits(adv.phone)}
                  </span>
                </a>
              ))}
              <p className="flex items-start gap-2 pt-0.5">
                <MapPin className="h-4 w-4 text-indigo-600 shrink-0 mt-1" aria-hidden="true" />
                <span>{footer.address}</span>
              </p>
            </div>
          </div>

          {/* Quick Category & Page Links */}
          <div className="lg:col-span-3 grid grid-cols-2 gap-4">
            <div className="space-y-3">
              <h3 className="text-sm font-extrabold text-slate-950">دسترسی سریع</h3>
              <ul className="space-y-2 text-xs sm:text-sm text-slate-600">
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate({ view: 'home' })}
                    className="hover:text-indigo-700 transition-colors"
                  >
                    صفحه اصلی
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate({ view: 'products' })}
                    className="hover:text-indigo-700 transition-colors"
                  >
                    همه محصولات
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate({ view: 'cart' })}
                    className="hover:text-indigo-700 transition-colors"
                  >
                    سبد خرید
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate({ view: 'dashboard' })}
                    className="hover:text-indigo-700 transition-colors"
                  >
                    پیگیری سفارش
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate({ view: 'admin' })}
                    className="hover:text-indigo-700 transition-colors"
                  >
                    پنل مدیریت
                  </button>
                </li>
              </ul>
            </div>

            <div className="space-y-3">
              <h3 className="text-sm font-extrabold text-slate-950">دسته‌بندی‌ها</h3>
              <ul className="space-y-2 text-xs sm:text-sm text-slate-600">
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate({ view: 'products', category: 'audio' })}
                    className="hover:text-indigo-700 transition-colors"
                  >
                    اسپیکر و هدفون
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate({ view: 'products', category: 'powerbank' })}
                    className="hover:text-indigo-700 transition-colors"
                  >
                    پاوربانک و شارژر
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate({ view: 'products', category: 'glass' })}
                    className="hover:text-indigo-700 transition-colors"
                  >
                    گلس و محافظ
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate({ view: 'products', category: 'mobile' })}
                    className="hover:text-indigo-700 transition-colors"
                  >
                    موبایل پرچمدار
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate({ view: 'products', category: 'laptop' })}
                    className="hover:text-indigo-700 transition-colors"
                  >
                    لپ‌تاپ و گجت
                  </button>
                </li>
              </ul>
            </div>
          </div>

          {/* Trust & Payment Tiles (eNamad, ZarinPal, SnappPay) */}
          <div className="lg:col-span-5 space-y-4">
            <h3 className="text-sm font-extrabold text-slate-950">نمادهای اعتماد و درگاه‌های رسمی</h3>
            <div className="grid grid-cols-3 gap-3">
              {/* SnappPay Tile */}
              <div className="bg-white rounded-2xl p-4 border border-indigo-100/80 shadow-[0_8px_24px_-12px_rgba(79,70,229,0.2)] flex flex-col items-center justify-center text-center gap-1.5 min-h-[92px]">
                <span className="text-lg sm:text-xl font-extrabold text-emerald-500 tracking-tight">
                  اسنپ‌پی
                </span>
                <span className="text-[11px] text-slate-500 line-clamp-1">
                  {footer.snappPayTitle}
                </span>
              </div>

              {/* ZarinPal Tile */}
              <div className="bg-white rounded-2xl p-4 border border-indigo-100/80 shadow-[0_8px_24px_-12px_rgba(79,70,229,0.2)] flex flex-col items-center justify-center text-center gap-1.5 min-h-[92px]">
                <div className="text-base sm:text-lg font-extrabold tracking-tight flex items-center gap-0.5" dir="ltr">
                  <span className="text-indigo-950">Zarin</span>
                  <span className="text-amber-500">زرین</span>
                </div>
                <span className="text-[11px] text-slate-500 line-clamp-1">
                  {footer.zarinpalMerchantTitle}
                </span>
              </div>

              {/* eNamad Tile */}
              <div className="bg-white rounded-2xl p-4 border border-indigo-100/80 shadow-[0_8px_24px_-12px_rgba(79,70,229,0.2)] flex flex-col items-center justify-center text-center gap-1 min-h-[92px]">
                <svg viewBox="0 0 36 36" className="h-8 w-8" aria-hidden="true">
                  <path
                    d="M19 6c-4 0-7 3.5-7 8.5 0 4.5 2.5 8 6.5 9.5 3.8-1.5 6.5-5 6.5-9.5 0-2-.5-3.8-1.3-5.2"
                    fill="none"
                    stroke="#1e3a8a"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                  />
                  <path
                    d="M11 26c4-2 9-4 15-13"
                    fill="none"
                    stroke="#3b82f6"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                </svg>
                <span className="text-xs font-extrabold text-indigo-950">اینماد</span>
                <span className="text-[10px] text-slate-400 tabular-nums">{footer.enamadCode}</span>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs text-slate-500">
              <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
              <span>پرداخت امن بانکی زرین‌پال، اقساطی اسنپ‌پی و نماد اعتماد الکترونیکی</span>
            </div>
          </div>
        </div>

        {/* Social Media Buttons & Copyright */}
        <div className="pt-7 flex flex-col sm:flex-row items-center justify-between gap-5">
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {socialButtons.map((soc) => (
              <a
                key={soc.id}
                href={soc.href || '#'}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border text-xs font-semibold transition-all whitespace-nowrap shrink-0 shadow-2xs hover:scale-[1.03] ${soc.bg}`}
              >
                {soc.icon}
                <span>{soc.label}</span>
              </a>
            ))}
          </div>

          <p className="text-xs text-slate-500 text-center sm:text-left">
            {footer.copyrightText}
          </p>
        </div>
      </div>
    </footer>
  );
}

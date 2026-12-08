import { useEffect, useState, type ChangeEvent } from 'react';
import { Check, CheckCircle2, Trash2, Type, Upload } from 'lucide-react';
import type { FontReadabilityScale, SiteFontFamily, TypographyConfig } from '../types/store';
import { SITE_FONT_OPTIONS } from '../utils/appearance';
import { api } from '../services/api';
import { toPersianDigits } from '../utils/pricing';

interface FontFamilyStatusItem {
  family: 'iransansx' | 'yekanbakh';
  cssFamilyName: string;
  installed: boolean;
  files: {
    key: string;
    family: 'iransansx' | 'yekanbakh';
    fileName: string;
    weight: string;
    format: 'woff2' | 'woff' | 'truetype';
    sizeBytes: number;
    source: 'uploaded' | 'static';
    updatedAt?: string;
  }[];
}

export interface FontSelectorSectionProps {
  typography: TypographyConfig;
  onChange: (next: TypographyConfig) => void;
  onNotify: (msg: string) => void;
}

function reloadCustomFontStylesheet(): void {
  if (typeof document === 'undefined') return;
  const existing = document.getElementById('avatech-custom-fonts') as HTMLLinkElement | null;
  const nextHref = `/api/fonts/custom.css?v=${Date.now()}`;
  if (existing) {
    existing.href = nextHref;
  } else {
    const link = document.createElement('link');
    link.id = 'avatech-custom-fonts';
    link.rel = 'stylesheet';
    link.href = nextHref;
    document.head.appendChild(link);
  }
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const idx = result.indexOf(',');
      resolve(idx !== -1 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error(`خطا در خواندن فایل ${file.name}`));
    reader.readAsDataURL(file);
  });
}

export function FontSelectorSection({
  typography,
  onChange,
  onNotify,
}: FontSelectorSectionProps) {
  const [fontStatuses, setFontStatuses] = useState<FontFamilyStatusItem[]>([]);
  const [uploadingFamily, setUploadingFamily] = useState<'iransansx' | 'yekanbakh' | null>(null);
  const [uploadError, setUploadError] = useState('');

  useEffect(() => {
    let active = true;
    api
      .adminGetFontsStatus()
      .then((res) => {
        if (active && Array.isArray(res.families)) {
          setFontStatuses(res.families);
        }
      })
      .catch(() => {
        // Ignore if admin session is initializing
      });
    return () => {
      active = false;
    };
  }, []);

  const getStatus = (family: SiteFontFamily): FontFamilyStatusItem | undefined => {
    if (family === 'vazirmatn') return undefined;
    return fontStatuses.find((f) => f.family === family);
  };

  const handleFontUpload = async (
    family: 'iransansx' | 'yekanbakh',
    e: ChangeEvent<HTMLInputElement>
  ) => {
    const selectedFiles = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (selectedFiles.length === 0) return;

    setUploadError('');
    setUploadingFamily(family);
    try {
      const payloadFiles: { fileName: string; dataBase64: string }[] = [];
      for (const file of selectedFiles.slice(0, 12)) {
        const lower = file.name.toLowerCase();
        if (!lower.endsWith('.woff2') && !lower.endsWith('.woff') && !lower.endsWith('.ttf')) {
          throw new Error(
            `فایل «${file.name}» مجاز نیست. لطفاً فایل‌های با پسوند woff2، woff یا ttf انتخاب کنید.`
          );
        }
        if (file.size > 2 * 1024 * 1024) {
          throw new Error(`حجم فایل «${file.name}» بیش از ۲ مگابایت است.`);
        }
        const dataBase64 = await readFileAsBase64(file);
        payloadFiles.push({ fileName: file.name, dataBase64 });
      }

      const res = await api.adminUploadFonts(family, payloadFiles);
      setFontStatuses(res.families);
      reloadCustomFontStylesheet();
      onChange({ ...typography, fontFamily: family });
      onNotify(
        `${toPersianDigits(res.uploadedCount)} فایل فونت برای «${
          family === 'iransansx' ? 'ایران‌سنس X' : 'یکان بخ'
        }» با موفقیت نصب و فعال شد.`
      );
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'خطا در آپلود فایل فونت.');
    } finally {
      setUploadingFamily(null);
    }
  };

  const handleDeleteFontFile = async (key: string) => {
    try {
      const res = await api.adminDeleteFont(key);
      setFontStatuses(res.families);
      reloadCustomFontStylesheet();
      onNotify('فایل فونت حذف شد.');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'خطا در حذف فایل فونت.');
    }
  };

  return (
    <div className="liquid-glass rounded-[26px] p-5 space-y-4" data-testid="font-selector-section">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Type className="h-4 w-4 text-indigo-600" aria-hidden="true" />
          <div>
            <h3 className="text-base font-extrabold text-slate-950">
              انتخاب فونت و تنظیمات خوانایی سایت
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              فونت اصلی فروشگاه را بین ایران‌سنس X، یکان بخ و وزیرمتن انتخاب کنید و فایل‌های woff2 لایسنس‌دار خود را مستقیماً نصب نمایید.
            </p>
          </div>
        </div>
      </div>

      {uploadError && (
        <div
          role="alert"
          className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-bold text-rose-700"
        >
          {uploadError}
        </div>
      )}

      {/* Font Family Selection Cards */}
      <div className="grid grid-cols-1 gap-3">
        {SITE_FONT_OPTIONS.map((font) => {
          const isSelected = typography.fontFamily === font.id;
          const status = getStatus(font.id);
          const isManaged = font.id === 'iransansx' || font.id === 'yekanbakh';
          const isUploading = uploadingFamily === font.id;

          return (
            <div
              key={font.id}
              data-testid={`font-option-${font.id}`}
              className={`rounded-2xl p-4 border-2 transition-all bg-white/90 ${
                isSelected
                  ? 'border-indigo-600 shadow-md ring-2 ring-indigo-200/80'
                  : 'border-white hover:border-indigo-200'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <button
                  type="button"
                  data-testid={`select-font-${font.id}`}
                  aria-pressed={isSelected}
                  onClick={() => {
                    onChange({ ...typography, fontFamily: font.id });
                    onNotify(`فونت سایت به «${font.name}» تغییر یافت.`);
                  }}
                  className="flex-1 text-right space-y-1.5"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-extrabold text-slate-950">{font.name}</span>
                    <span
                      className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-lg"
                      dir="ltr"
                    >
                      {font.englishName}
                    </span>
                    <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-lg border border-indigo-100">
                      {font.badge}
                    </span>
                    {isManaged && status?.installed && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-200">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        <span>نصب شده ({toPersianDigits(status.files.length)} فایل)</span>
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 leading-6">{font.description}</p>
                  <div
                    className="mt-2 rounded-xl bg-slate-50/90 border border-slate-100 px-3 py-2 text-xs text-slate-800 flex flex-wrap items-center justify-between gap-2"
                    style={{ fontFamily: font.cssFamilyStack }}
                  >
                    <span className="font-bold">
                      آواتک | تجربه خرید سریع و مطمئن لوازم دیجیتال
                    </span>
                    <span className="font-extrabold text-indigo-700 tabular-nums">
                      ۱۲٬۴۵۰٬۰۰۰ تومان
                    </span>
                  </div>
                </button>

                <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      onChange({ ...typography, fontFamily: font.id });
                      onNotify(`فونت سایت به «${font.name}» تغییر یافت.`);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold transition-colors ${
                      isSelected
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700'
                    }`}
                  >
                    {isSelected && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                    <span>{isSelected ? 'فونت فعال' : 'انتخاب فونت'}</span>
                  </button>

                  {isManaged && (
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer transition-colors">
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{isUploading ? 'در حال آپلود...' : 'آپلود فایل .woff2'}</span>
                      <input
                        type="file"
                        accept=".woff2,.woff,.ttf"
                        multiple
                        disabled={isUploading}
                        className="hidden"
                        onChange={(e) => handleFontUpload(font.id as 'iransansx' | 'yekanbakh', e)}
                      />
                    </label>
                  )}
                </div>
              </div>

              {isManaged && status && status.files.length > 0 && (
                <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-wrap gap-1.5">
                  {status.files.map((file) => (
                    <span
                      key={file.key}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 border border-slate-200/80 px-2 py-1 text-[10px] font-semibold text-slate-700"
                    >
                      <span dir="ltr">{file.fileName}</span>
                      <span className="text-indigo-600 font-bold">({file.weight})</span>
                      {file.source === 'uploaded' && (
                        <button
                          type="button"
                          aria-label={`حذف فایل ${file.fileName}`}
                          onClick={() => handleDeleteFontFile(file.key)}
                          className="text-rose-500 hover:text-rose-700"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              )}

              {isManaged && (!status || !status.installed) && (
                <p className="mt-2.5 text-[11px] text-amber-700 bg-amber-50/90 border border-amber-200/70 rounded-xl px-3 py-2 leading-5">
                  برای نمایش دقیق فایل اصلی{' '}
                  <strong>{font.name}</strong> در تمام دستگاه‌ها، فایل‌های{' '}
                  <code className="font-mono text-[10px]" dir="ltr">
                    .woff2
                  </code>{' '}
                  (مانند{' '}
                  <code className="font-mono text-[10px]" dir="ltr">
                    {font.id === 'iransansx'
                      ? 'IRANSansX-Regular.woff2, IRANSansX-Medium.woff2, IRANSansX-Bold.woff2'
                      : 'YekanBakh-VF.woff2'}
                  </code>
                  ) را با دکمه «آپلود فایل .woff2» انتخاب کنید تا دائماً در دیتابیس ذخیره شوند.
                </p>
              )}
            </div>
          );
        })}
      </div>

      {/* Readability Scale + Persian Numerals OpenType (ss02) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
        <div className="rounded-2xl bg-white/85 border border-indigo-100 p-3.5 space-y-2">
          <div className="text-xs font-extrabold text-slate-900">سایز پایه و فاصله خطوط (خوانایی)</div>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: 'compact' as FontReadabilityScale, label: 'فشرده' },
                { id: 'balanced' as FontReadabilityScale, label: 'متعادل' },
                { id: 'comfortable' as FontReadabilityScale, label: 'بسیار خوانا' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                data-testid={`readability-${opt.id}`}
                onClick={() => onChange({ ...typography, readabilityScale: opt.id })}
                className={`py-2 rounded-xl text-[11px] font-extrabold border transition-colors ${
                  typography.readabilityScale === opt.id
                    ? 'bg-[#0f2356] text-white border-[#0f2356]'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={typography.persianNumerals}
          data-testid="toggle-persian-numerals"
          onClick={() =>
            onChange({ ...typography, persianNumerals: !typography.persianNumerals })
          }
          className="rounded-2xl bg-white/85 hover:bg-white border border-indigo-100 px-4 py-3 text-right flex items-center justify-between gap-3 transition-colors"
        >
          <div className="min-w-0">
            <div className="text-xs font-extrabold text-slate-900">
              فارسی‌سازی خودکار اعداد (ss02 / ss03)
            </div>
            <div className="text-[10px] text-slate-500 mt-0.5 leading-4">
              نمایش فارسی و هم‌عرض تمام قیمت‌ها و شماره‌ها در جدول‌ها و کارت‌ها
            </div>
          </div>
          <span
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 ${
              typography.persianNumerals ? 'bg-indigo-600' : 'bg-slate-300'
            }`}
          >
            <span
              className={`inline-block h-4.5 w-4.5 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                typography.persianNumerals ? '-translate-x-5.5' : '-translate-x-1'
              }`}
            />
          </span>
        </button>
      </div>
    </div>
  );
}

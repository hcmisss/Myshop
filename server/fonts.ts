import fs from 'fs';
import path from 'path';

export type ManagedFontFamily = 'iransansx' | 'yekanbakh';
export type ManagedFontFormat = 'woff2' | 'woff' | 'truetype';

export interface StoredFontAsset {
  key: string;
  family: ManagedFontFamily;
  fileName: string;
  weight: string;
  format: ManagedFontFormat;
  mimeType: string;
  sizeBytes: number;
  dataBase64: string;
  updatedAt: string;
}

export interface FontAssetSummary {
  key: string;
  family: ManagedFontFamily;
  fileName: string;
  weight: string;
  format: ManagedFontFormat;
  sizeBytes: number;
  source: 'uploaded' | 'static';
  updatedAt?: string;
}

export interface FontFamilyStatus {
  family: ManagedFontFamily;
  cssFamilyName: string;
  installed: boolean;
  files: FontAssetSummary[];
}

export const FONT_CSS_FAMILY_NAME: Record<ManagedFontFamily, string> = {
  iransansx: 'IRANSansX',
  yekanbakh: 'Yekan Bakh',
};

const MAX_FONT_FILE_BYTES = 2 * 1024 * 1024; // 2 MB per font file

export function isManagedFontFamily(value: unknown): value is ManagedFontFamily {
  return value === 'iransansx' || value === 'yekanbakh';
}

export function detectFontFormat(
  fileName: string
): { format: ManagedFontFormat; mimeType: string; ext: string } | null {
  const lower = fileName.trim().toLowerCase();
  if (lower.endsWith('.woff2')) {
    return { format: 'woff2', mimeType: 'font/woff2', ext: '.woff2' };
  }
  if (lower.endsWith('.woff')) {
    return { format: 'woff', mimeType: 'font/woff', ext: '.woff' };
  }
  if (lower.endsWith('.ttf')) {
    return { format: 'truetype', mimeType: 'font/ttf', ext: '.ttf' };
  }
  return null;
}

export function inferFontWeightFromFilename(fileName: string): string {
  const normalized = fileName
    .toLowerCase()
    .replace(/\.(woff2|woff|ttf)$/i, '')
    .replace(/[_\s]+/g, '-');

  if (/(^|-)vf($|-)|vf$|variable/.test(normalized)) return '100 950';
  if (/extra-?bold|extrabold|heavy/.test(normalized)) return '800';
  if (/ultra-?light|ultralight|extra-?light|extralight/.test(normalized)) return '200';
  if (/demi-?bold|demibold|semi-?bold|semibold/.test(normalized)) return '600';
  if (/black|fat/.test(normalized)) return '900';
  if (/bold/.test(normalized)) return '700';
  if (/medium/.test(normalized)) return '500';
  if (/light/.test(normalized)) return '300';
  if (/thin|hairline/.test(normalized)) return '100';
  if (/regular|normal|book/.test(normalized)) return '400';

  const numericMatch = normalized.match(/(?:^|-)([1-9]00)(?:$|-)/);
  if (numericMatch) return numericMatch[1];

  return '400';
}

export function sanitizeFontFileName(rawName: string): string {
  const base = path.basename(rawName || '').replace(/[^a-zA-Z0-9._-]/g, '-');
  return base.slice(0, 96) || 'font.woff2';
}

export function makeFontAssetKey(family: ManagedFontFamily, fileName: string): string {
  const safeName = sanitizeFontFileName(fileName);
  return `${family}__${safeName}`;
}

export function validateFontUploadPayload(input: {
  family: unknown;
  fileName: unknown;
  dataBase64: unknown;
  weight?: unknown;
}):
  | {
      ok: true;
      asset: StoredFontAsset;
    }
  | {
      ok: false;
      error: string;
    } {
  if (!isManagedFontFamily(input.family)) {
    return { ok: false, error: 'خانواده فونت نامعتبر است (فقط iransansx یا yekanbakh مجاز است).' };
  }
  const safeName = sanitizeFontFileName(String(input.fileName ?? ''));
  const formatInfo = detectFontFormat(safeName);
  if (!formatInfo) {
    return {
      ok: false,
      error: 'فرمت فایل فونت پشتیبانی نمی‌شود. فقط فایل‌های woff2، woff یا ttf مجاز هستند.',
    };
  }

  let rawBase64 = String(input.dataBase64 ?? '').trim();
  const dataUrlPrefix = /^data:[^;]+;base64,/i;
  if (dataUrlPrefix.test(rawBase64)) {
    rawBase64 = rawBase64.replace(dataUrlPrefix, '');
  }
  rawBase64 = rawBase64.replace(/\s+/g, '');

  if (!rawBase64 || !/^[A-Za-z0-9+/=]+$/.test(rawBase64)) {
    return { ok: false, error: 'داده فایل فونت نامعتبر است.' };
  }

  const buf = Buffer.from(rawBase64, 'base64');
  if (buf.length < 128) {
    return { ok: false, error: 'فایل فونت بسیار کوچک یا خراب است.' };
  }
  if (buf.length > MAX_FONT_FILE_BYTES) {
    return { ok: false, error: 'حداکثر حجم مجاز برای هر فایل فونت ۲ مگابایت است.' };
  }

  // Basic magic byte verification for WOFF2 ('wOF2'), WOFF ('wOFF'), or TTF/OTF
  const sig4 = buf.subarray(0, 4).toString('ascii');
  const ttfMagic =
    (buf[0] === 0x00 && buf[1] === 0x01 && buf[2] === 0x00 && buf[3] === 0x00) ||
    sig4 === 'true' ||
    sig4 === 'OTTO';
  if (formatInfo.format === 'woff2' && sig4 !== 'wOF2') {
    return { ok: false, error: 'فایل انتخاب‌شده یک فایل WOFF2 معتبر نیست.' };
  }
  if (formatInfo.format === 'woff' && sig4 !== 'wOFF') {
    return { ok: false, error: 'فایل انتخاب‌شده یک فایل WOFF معتبر نیست.' };
  }
  if (formatInfo.format === 'truetype' && !ttfMagic) {
    return { ok: false, error: 'فایل انتخاب‌شده یک فایل TTF معتبر نیست.' };
  }

  const explicitWeight = typeof input.weight === 'string' ? input.weight.trim() : '';
  const weight =
    /^(?:[1-9]00|100 900|100 950|100 1000)$/.test(explicitWeight)
      ? explicitWeight
      : inferFontWeightFromFilename(safeName);

  const key = makeFontAssetKey(input.family, safeName);
  return {
    ok: true,
    asset: {
      key,
      family: input.family,
      fileName: safeName,
      weight,
      format: formatInfo.format,
      mimeType: formatInfo.mimeType,
      sizeBytes: buf.length,
      dataBase64: rawBase64,
      updatedAt: new Date().toISOString(),
    },
  };
}

export function scanStaticFontFiles(
  publicFontsRoot: string
): {
  family: ManagedFontFamily;
  fileName: string;
  weight: string;
  format: ManagedFontFormat;
  sizeBytes: number;
  urlPath: string;
}[] {
  const results: {
    family: ManagedFontFamily;
    fileName: string;
    weight: string;
    format: ManagedFontFormat;
    sizeBytes: number;
    urlPath: string;
  }[] = [];

  for (const family of ['iransansx', 'yekanbakh'] as const) {
    const dir = path.join(publicFontsRoot, family);
    if (!fs.existsSync(dir)) continue;
    let entries: string[] = [];
    try {
      entries = fs.readdirSync(dir);
    } catch {
      continue;
    }
    for (const fileName of entries) {
      const formatInfo = detectFontFormat(fileName);
      if (!formatInfo) continue;
      const fullPath = path.join(dir, fileName);
      try {
        const stat = fs.statSync(fullPath);
        if (!stat.isFile() || stat.size < 128) continue;
        results.push({
          family,
          fileName,
          weight: inferFontWeightFromFilename(fileName),
          format: formatInfo.format,
          sizeBytes: stat.size,
          urlPath: `/fonts/${family}/${encodeURIComponent(fileName)}`,
        });
      } catch {
        // Ignore unreadable entries
      }
    }
  }

  return results;
}

interface FontFaceSourceEntry {
  url: string;
  format: ManagedFontFormat;
}

const FORMAT_PRIORITY: Record<ManagedFontFormat, number> = {
  woff2: 0,
  woff: 1,
  truetype: 2,
};

export function buildCustomFontCss(
  uploadedAssets: StoredFontAsset[],
  staticFiles: {
    family: ManagedFontFamily;
    fileName: string;
    weight: string;
    format: ManagedFontFormat;
    urlPath: string;
  }[]
): string {
  // Group by (family + weight) so woff2 and woff for the same weight merge into one @font-face rule, woff2 first
  const grouped = new Map<
    string,
    {
      family: ManagedFontFamily;
      weight: string;
      sources: FontFaceSourceEntry[];
    }
  >();

  const addSource = (
    family: ManagedFontFamily,
    weight: string,
    url: string,
    format: ManagedFontFormat
  ) => {
    const groupKey = `${family}::${weight}`;
    const existing = grouped.get(groupKey);
    if (existing) {
      if (!existing.sources.some((s) => s.url === url)) {
        existing.sources.push({ url, format });
      }
    } else {
      grouped.set(groupKey, {
        family,
        weight,
        sources: [{ url, format }],
      });
    }
  };

  for (const item of staticFiles) {
    addSource(item.family, item.weight, item.urlPath, item.format);
  }

  for (const asset of uploadedAssets) {
    const url = `/api/fonts/file/${encodeURIComponent(asset.key)}`;
    addSource(asset.family, asset.weight, url, asset.format);
  }

  if (grouped.size === 0) {
    return '/* AvaTech Custom WebFonts: no custom .woff2/.woff font files installed yet. */\n';
  }

  const blocks: string[] = [];
  for (const entry of grouped.values()) {
    const sortedSources = [...entry.sources].sort(
      (a, b) => FORMAT_PRIORITY[a.format] - FORMAT_PRIORITY[b.format]
    );
    const srcCss = sortedSources
      .map((s) => `url('${s.url}') format('${s.format}')`)
      .join(',\n       ');
    const cssFamily = FONT_CSS_FAMILY_NAME[entry.family];
    blocks.push(
      `@font-face {\n  font-family: '${cssFamily}';\n  font-style: normal;\n  font-weight: ${entry.weight};\n  font-display: swap;\n  src: ${srcCss};\n}`
    );
  }

  return `${blocks.join('\n\n')}\n`;
}

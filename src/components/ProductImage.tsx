import { useState } from 'react';
import { Package } from 'lucide-react';

interface ProductImageProps {
  src?: string;
  alt: string;
  className?: string;
  eager?: boolean;
  draggable?: boolean;
}

export function ProductImage({
  src,
  alt,
  className = '',
  eager = false,
  draggable = false,
}: ProductImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 via-white to-sky-50 text-slate-400 ${className}`}
        role="img"
        aria-label={alt}
      >
        <Package className="h-10 w-10 mb-2 opacity-60" />
        <span className="text-xs font-medium text-slate-500 px-4 text-center line-clamp-2">
          {alt}
        </span>
      </div>
    );
  }

  const isStudioJpg =
    src.startsWith('/src/assets/images/') &&
    src.endsWith('.jpg') &&
    !src.endsWith('-640.jpg');
  const srcSet = isStudioJpg
    ? `${src.slice(0, -4)}-640.jpg 640w, ${src} 1200w`
    : undefined;
  const sizes = isStudioJpg
    ? eager
      ? '(max-width: 768px) 100vw, 50vw'
      : '(max-width: 640px) 50vw, 280px'
    : undefined;

  return (
    <img
      src={src}
      srcSet={srcSet}
      sizes={sizes}
      width={640}
      height={480}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      fetchPriority={eager ? 'high' : 'auto'}
      draggable={draggable}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

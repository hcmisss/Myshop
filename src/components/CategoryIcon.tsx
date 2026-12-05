import {
  BatteryCharging,
  Camera,
  Cpu,
  Gamepad2,
  Headphones,
  Laptop,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Speaker,
  Tablet,
  Tag,
  Watch,
} from 'lucide-react';
import type { CategoryIconKey } from '../types/store';

export const CATEGORY_ICON_OPTIONS: { key: CategoryIconKey; label: string }[] = [
  { key: 'headphones', label: 'هدفون و صدا' },
  { key: 'speaker', label: 'اسپیکر' },
  { key: 'smartphone', label: 'موبایل' },
  { key: 'laptop', label: 'لپ‌تاپ' },
  { key: 'battery', label: 'پاوربانک و شارژر' },
  { key: 'shield', label: 'گلس و محافظ' },
  { key: 'watch', label: 'ساعت هوشمند' },
  { key: 'tablet', label: 'تبلت' },
  { key: 'gamepad', label: 'گیمینگ' },
  { key: 'camera', label: 'دوربین' },
  { key: 'cpu', label: 'قطعات و سخت‌افزار' },
  { key: 'sparkles', label: 'اکسسوری خاص' },
  { key: 'tag', label: 'عمومی' },
];

export function CategoryIcon({
  icon,
  className = 'h-4 w-4',
}: {
  icon: CategoryIconKey | string;
  className?: string;
}) {
  switch (icon) {
    case 'headphones':
      return <Headphones className={className} aria-hidden="true" />;
    case 'speaker':
      return <Speaker className={className} aria-hidden="true" />;
    case 'smartphone':
      return <Smartphone className={className} aria-hidden="true" />;
    case 'laptop':
      return <Laptop className={className} aria-hidden="true" />;
    case 'battery':
      return <BatteryCharging className={className} aria-hidden="true" />;
    case 'shield':
      return <ShieldCheck className={className} aria-hidden="true" />;
    case 'watch':
      return <Watch className={className} aria-hidden="true" />;
    case 'tablet':
      return <Tablet className={className} aria-hidden="true" />;
    case 'gamepad':
      return <Gamepad2 className={className} aria-hidden="true" />;
    case 'camera':
      return <Camera className={className} aria-hidden="true" />;
    case 'cpu':
      return <Cpu className={className} aria-hidden="true" />;
    case 'sparkles':
      return <Sparkles className={className} aria-hidden="true" />;
    default:
      return <Tag className={className} aria-hidden="true" />;
  }
}

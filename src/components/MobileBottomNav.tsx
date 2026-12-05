import { Home, LayoutGrid, ShoppingCart, User } from 'lucide-react';
import type { AppRoute } from './Header';
import { toPersianDigits } from '../utils/pricing';

interface MobileBottomNavProps {
  route: AppRoute;
  cartCount: number;
  onNavigate: (next: AppRoute) => void;
}

export function MobileBottomNav({ route, cartCount, onNavigate }: MobileBottomNavProps) {
  const items: {
    id: string;
    label: string;
    target: AppRoute;
    active: boolean;
    icon: React.ReactNode;
    badge?: number;
  }[] = [
    {
      id: 'home',
      label: 'خانه',
      target: { view: 'home' },
      active: route.view === 'home',
      icon: <Home className="h-5 w-5" aria-hidden="true" />,
    },
    {
      id: 'products',
      label: 'محصولات',
      target: { view: 'products' },
      active: route.view === 'products' || route.view === 'product',
      icon: <LayoutGrid className="h-5 w-5" aria-hidden="true" />,
    },
    {
      id: 'cart',
      label: 'سبد خرید',
      target: { view: 'cart' },
      active: route.view === 'cart',
      icon: <ShoppingCart className="h-5 w-5" aria-hidden="true" />,
      badge: cartCount,
    },
    {
      id: 'profile',
      label: 'پروفایل من',
      target: { view: 'dashboard' },
      active: route.view === 'dashboard' || route.view === 'auth',
      icon: <User className="h-5 w-5" aria-hidden="true" />,
    },
  ];

  return (
    <nav
      aria-label="ناوبری پایین موبایل"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 h-16 px-3 flex items-center justify-around bg-white/88 backdrop-blur-2xl border-t border-indigo-100/90 shadow-[0_-8px_28px_-12px_rgba(79,70,229,0.18)]"
    >
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={() => onNavigate(item.target)}
          className={`relative flex flex-col items-center justify-center gap-0.5 px-3.5 py-1.5 rounded-2xl transition-all ${
            item.active
              ? 'bg-indigo-50/90 text-indigo-700 font-bold shadow-2xs'
              : 'text-slate-600 hover:text-indigo-700'
          }`}
        >
          <span className="relative">
            {item.icon}
            {item.badge !== undefined && item.badge > 0 && (
              <span className="absolute -top-1.5 -left-2 h-4 min-w-4 px-1 rounded-full bg-indigo-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                {toPersianDigits(item.badge)}
              </span>
            )}
          </span>
          <span className="text-[11px] whitespace-nowrap">{item.label}</span>
        </button>
      ))}
    </nav>
  );
}

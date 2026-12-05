import type { SalesAnalytics } from '../types/store';
import { formatToman, toPersianDigits } from '../utils/pricing';

interface SalesChartsProps {
  analytics: SalesAnalytics;
}

export function SalesCharts({ analytics }: SalesChartsProps) {
  const maxRevenue = Math.max(1, ...analytics.series.map((s) => s.revenue));
  const maxOrders = Math.max(1, ...analytics.series.map((s) => s.orders));
  const totalMethodRevenue = Math.max(1, analytics.cashRevenue + analytics.snappPayRevenue);
  const cashShare = Math.round((analytics.cashRevenue / totalMethodRevenue) * 100);
  const snappShare = 100 - cashShare;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Revenue Bar Chart */}
      <div className="liquid-glass rounded-3xl p-6 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-950">نمودار میزان فروش (تومان)</h3>
            <p className="text-xs text-slate-500 mt-0.5">مجموع درآمد سفارش‌های پرداخت‌شده در بازه‌های اخیر</p>
          </div>
          <span className="text-sm font-bold text-sky-700 tabular-nums">
            {formatToman(analytics.totalRevenue)}
          </span>
        </div>

        {analytics.series.length === 0 ? (
          <p className="text-sm text-slate-500 py-12 text-center">هنوز داده‌ای برای نمودار ثبت نشده است.</p>
        ) : (
          <div className="w-full overflow-x-auto">
            <svg
              viewBox="0 0 520 210"
              className="w-full h-52 min-w-[340px]"
              role="img"
              aria-label="نمودار میله‌ای میزان فروش"
            >
              {[0.25, 0.5, 0.75, 1].map((ratio) => (
                <line
                  key={ratio}
                  x1="16"
                  y1={170 - ratio * 135}
                  x2="504"
                  y2={170 - ratio * 135}
                  stroke="#e2e8f0"
                  strokeDasharray="4 4"
                />
              ))}
              {analytics.series.map((item, idx) => {
                const slot = 480 / Math.max(1, analytics.series.length);
                const barW = Math.min(44, slot * 0.55);
                const x = 20 + idx * slot + (slot - barW) / 2;
                const h = Math.max(8, (item.revenue / maxRevenue) * 135);
                const y = 170 - h;
                return (
                  <g key={item.label}>
                    <rect
                      x={x}
                      y={y}
                      width={barW}
                      height={h}
                      rx="8"
                      fill="url(#salesGrad)"
                    />
                    <text
                      x={x + barW / 2}
                      y={y - 6}
                      textAnchor="middle"
                      fontSize="10"
                      fill="#0f172a"
                      fontWeight="600"
                    >
                      {toPersianDigits(Math.round(item.revenue / 1_000_000))}م
                    </text>
                    <text
                      x={x + barW / 2}
                      y="192"
                      textAnchor="middle"
                      fontSize="10"
                      fill="#64748b"
                    >
                      {item.label}
                    </text>
                  </g>
                );
              })}
              <defs>
                <linearGradient id="salesGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0284c7" />
                  <stop offset="100%" stopColor="#38bdf8" />
                </linearGradient>
              </defs>
            </svg>
          </div>
        )}
      </div>

      {/* Orders Count Chart + Payment Split */}
      <div className="liquid-glass rounded-3xl p-6 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-950">نمودار تعداد سفارش‌ها و سهم روش پرداخت</h3>
            <p className="text-xs text-slate-500 mt-0.5">تعداد کل سفارش‌های ثبت‌شده به تفکیک روز</p>
          </div>
          <span className="text-sm font-bold text-slate-900 tabular-nums">
            {toPersianDigits(analytics.totalOrders)} سفارش
          </span>
        </div>

        {analytics.series.length > 0 && (
          <div className="w-full overflow-x-auto">
            <svg
              viewBox="0 0 520 155"
              className="w-full h-36 min-w-[340px]"
              role="img"
              aria-label="نمودار تعداد سفارش‌ها"
            >
              {analytics.series.map((item, idx) => {
                const slot = 480 / Math.max(1, analytics.series.length);
                const barW = Math.min(40, slot * 0.5);
                const x = 20 + idx * slot + (slot - barW) / 2;
                const h = Math.max(10, (item.orders / maxOrders) * 95);
                const y = 120 - h;
                return (
                  <g key={item.label}>
                    <rect x={x} y={y} width={barW} height={h} rx="7" fill="#0f172a" />
                    <text
                      x={x + barW / 2}
                      y={y - 6}
                      textAnchor="middle"
                      fontSize="11"
                      fill="#0f172a"
                      fontWeight="700"
                    >
                      {toPersianDigits(item.orders)}
                    </text>
                    <text x={x + barW / 2} y="142" textAnchor="middle" fontSize="10" fill="#64748b">
                      {item.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        )}

        {/* Cash vs SnappPay Split */}
        <div className="pt-3 border-t border-slate-100 space-y-2.5">
          <div className="flex items-center justify-between text-xs text-slate-600">
            <span>
              پرداخت نقدی زرین‌پال ({toPersianDigits(analytics.cashOrdersCount)} سفارش — {toPersianDigits(cashShare)}٪)
            </span>
            <span>
              اقساطی اسنپ‌پی ({toPersianDigits(analytics.snappPayOrdersCount)} سفارش — {toPersianDigits(snappShare)}٪)
            </span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden flex">
            <div className="bg-slate-900 h-full transition-all" style={{ width: `${cashShare}%` }} />
            <div className="bg-sky-500 h-full transition-all" style={{ width: `${snappShare}%` }} />
          </div>
        </div>
      </div>
    </div>
  );
}

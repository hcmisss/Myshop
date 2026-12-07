import { useState } from 'react';
import { KeyRound, Smartphone, UserPlus, CheckCircle2 } from 'lucide-react';
import type { UserAccount } from '../types/store';
import type { AppRoute } from '../components/Header';
import { api, setUserToken } from '../services/api';
import { AmbientOrbs } from '../components/AmbientOrbs';
import { toPersianDigits, validateIranianPhone } from '../utils/pricing';

interface AuthPageProps {
  onAuthSuccess: (user: UserAccount) => void;
  onNavigate: (route: AppRoute) => void;
  otpEnabled?: boolean;
}

export function AuthPage({ onAuthSuccess, onNavigate, otpEnabled = false }: AuthPageProps) {
  const [mode, setMode] = useState<'otp' | 'login' | 'register'>(() =>
    otpEnabled ? 'otp' : 'login'
  );

  // OTP state
  const [otpPhone, setOtpPhone] = useState('');
  const [otpName, setOtpName] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpRequested, setOtpRequested] = useState(false);
  const [sandboxOtpHint, setSandboxOtpHint] = useState<string | null>(null);

  // Password login/register state
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!validateIranianPhone(otpPhone)) {
      setError('شماره موبایل معتبر نیست (مثال: 09123456789).');
      return;
    }
    setLoading(true);
    try {
      const res = await api.requestOtp(otpPhone);
      setOtpRequested(true);
      setSandboxOtpHint(res.sandboxCode ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ارسال پیامک کد تایید.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.verifyOtp(otpPhone, otpCode, otpName);
      setUserToken(res.token);
      onAuthSuccess(res.user);
      onNavigate({ view: 'dashboard' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'کد تایید نامعتبر است.');
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.loginPassword(phone, password);
      setUserToken(res.token);
      onAuthSuccess(res.user);
      onNavigate({ view: 'dashboard' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ورود ناموفق بود.');
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.registerPassword(fullName, phone, password, email);
      setUserToken(res.token);
      onAuthSuccess(res.user);
      onNavigate({ view: 'dashboard' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ثبت‌نام ناموفق بود.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative isolate liquid-mesh-soft py-12 sm:py-16 min-h-[72vh] flex items-center">
      <AmbientOrbs variant="hero" />

      <div className="relative z-10 mx-auto max-w-md w-full px-5">
        <div className="liquid-glass-strong rounded-[2rem] p-7 sm:p-9 space-y-6">
          <div className="text-center space-y-2">
            <p className="text-xs font-semibold text-indigo-600">حساب کاربری آواتک</p>
            <h1 className="text-2xl font-extrabold text-slate-950">ورود و ثبت‌نام کاربران</h1>
            <p className="text-xs text-slate-500 leading-6">
              برای پیگیری سفارش‌ها، خرید سریع‌تر و ثبت دیدگاه محصولات وارد حساب کاربری خود شوید.
            </p>
          </div>

          {/* Segmented Auth Mode Tabs */}
          <div
            className={`grid ${
              otpEnabled ? 'grid-cols-3' : 'grid-cols-2'
            } gap-1 p-1 rounded-full bg-indigo-50/80 border border-indigo-100/80`}
          >
            {otpEnabled && (
              <button
                type="button"
                onClick={() => {
                  setMode('otp');
                  setError('');
                }}
                className={`py-2 rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-1.5 ${
                  mode === 'otp' ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600'
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                <span>ورود پیامکی</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`py-2 rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-1.5 ${
                mode === 'login' ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600'
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              <span>با رمز عبور</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`py-2 rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-1.5 ${
                mode === 'register' ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600'
              }`}
            >
              <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>ثبت‌نام</span>
            </button>
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-2.5 text-xs font-semibold text-rose-700"
            >
              {error}
            </p>
          )}

          {/* MODE 1: SMS OTP Login / Registration */}
          {mode === 'otp' && (
            <div className="space-y-4">
              {!otpRequested ? (
                <form onSubmit={handleSendOtp} className="space-y-4">
                  <div className="space-y-1.5">
                    <label htmlFor="otp-phone" className="block text-xs font-semibold text-slate-700">
                      شماره موبایل
                    </label>
                    <input
                      id="otp-phone"
                      dir="ltr"
                      required
                      value={otpPhone}
                      onChange={(e) => setOtpPhone(e.target.value)}
                      placeholder="09121112233"
                      className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-left tabular-nums focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="otp-name" className="block text-xs font-semibold text-slate-700">
                      نام و نام خانوادگی (اختیاری برای کاربران جدید)
                    </label>
                    <input
                      id="otp-name"
                      value={otpName}
                      onChange={(e) => setOtpName(e.target.value)}
                      placeholder="مثلاً سارا احمدی"
                      className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="btn-gradient-primary w-full py-3.5 rounded-full text-sm font-bold disabled:opacity-50"
                  >
                    {loading ? 'در حال ارسال پیامک...' : 'دریافت کد تایید پیامکی'}
                  </button>

                  <p className="text-[11px] text-slate-500 text-center leading-5">
                    برای تست حساب دارای سفارش نمونه، می‌توانید شماره{' '}
                    <button
                      type="button"
                      onClick={() => setOtpPhone('09121112233')}
                      className="font-bold text-sky-700 underline tabular-nums"
                      dir="ltr"
                    >
                      09121112233
                    </button>{' '}
                    را وارد کنید.
                  </p>
                </form>
              ) : (
                <form onSubmit={handleVerifyOtp} className="space-y-4">
                  <div className="rounded-2xl bg-sky-50/80 border border-sky-200/80 p-4 space-y-1.5 text-xs text-sky-950">
                    <div className="flex items-center gap-2 font-bold">
                      <CheckCircle2 className="h-4 w-4 text-sky-600 shrink-0" />
                      <span>کد ۶ رقمی به شماره {toPersianDigits(otpPhone)} ارسال شد.</span>
                    </div>
                    {sandboxOtpHint && (
                      <p className="text-sky-800 leading-5">
                        حالت آزمایشی پنل پیامکی فعال است — کد تایید ارسال‌شده:{' '}
                        <strong className="font-mono text-sm bg-white px-2 py-0.5 rounded border border-sky-200">
                          {sandboxOtpHint}
                        </strong>
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="otp-code" className="block text-xs font-semibold text-slate-700">
                      کد تایید ۶ رقمی
                    </label>
                    <input
                      id="otp-code"
                      dir="ltr"
                      required
                      maxLength={6}
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value)}
                      placeholder="123456"
                      className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-center text-lg font-bold tracking-[0.4em] tabular-nums focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="btn-gradient-primary w-full py-3.5 rounded-full text-sm font-bold disabled:opacity-50"
                  >
                    {loading ? 'در حال بررسی کد...' : 'تایید و ورود به حساب'}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setOtpRequested(false);
                      setOtpCode('');
                      setSandboxOtpHint(null);
                    }}
                    className="w-full py-2 text-xs font-semibold text-slate-600 hover:text-slate-950"
                  >
                    تغییر شماره موبایل یا ارسال مجدد کد
                  </button>
                </form>
              )}
            </div>
          )}

          {/* MODE 2: Password Login */}
          {mode === 'login' && (
            <form onSubmit={handlePasswordLogin} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="login-phone" className="block text-xs font-semibold text-slate-700">
                  شماره موبایل
                </label>
                <input
                  id="login-phone"
                  dir="ltr"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="09123456789"
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-left tabular-nums focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="login-pass" className="block text-xs font-semibold text-slate-700">
                  رمز عبور
                </label>
                <input
                  id="login-pass"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="btn-gradient-primary w-full py-3.5 rounded-full text-sm font-bold disabled:opacity-50"
              >
                {loading ? 'در حال ورود...' : 'ورود به حساب کاربری'}
              </button>
            </form>
          )}

          {/* MODE 3: Password Registration */}
          {mode === 'register' && (
            <form onSubmit={handlePasswordRegister} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="reg-name" className="block text-xs font-semibold text-slate-700">
                  نام و نام خانوادگی
                </label>
                <input
                  id="reg-name"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="نام کامل شما"
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="reg-phone" className="block text-xs font-semibold text-slate-700">
                  شماره موبایل
                </label>
                <input
                  id="reg-phone"
                  dir="ltr"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="09123456789"
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-left tabular-nums focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="reg-email" className="block text-xs font-semibold text-slate-700">
                  ایمیل (اختیاری)
                </label>
                <input
                  id="reg-email"
                  type="email"
                  dir="ltr"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-left focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="reg-pass" className="block text-xs font-semibold text-slate-700">
                  رمز عبور (حداقل ۶ کاراکتر)
                </label>
                <input
                  id="reg-pass"
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="btn-gradient-primary w-full py-3.5 rounded-full text-sm font-bold disabled:opacity-50"
              >
                {loading ? 'در حال ثبت‌نام...' : 'ساخت حساب کاربری'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

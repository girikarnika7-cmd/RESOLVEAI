import { useState, type FormEvent } from 'react';
import { ArrowLeft, Eye, EyeOff, Loader2, Shield } from 'lucide-react';
import { api, setAuthToken } from '../lib/api';
import type { AuthUser } from '../shared/types';

interface AuthViewProps {
  mode: 'login' | 'signup';
  onBack: () => void;
  onSwitchMode: (mode: 'login' | 'signup') => void;
  onAuthenticated: (user: AuthUser) => void;
}

export function AuthViews({
  mode,
  onBack,
  onSwitchMode,
  onAuthenticated,
}: AuthViewProps) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'login') {
      if (!email.trim() || !password) {
        setError('Please enter your work email and password.');
        return;
      }
      setLoading(true);
      try {
        const res = await api.login(email.trim(), password);
        setAuthToken(res.token);
        onAuthenticated(res.user);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to sign in.');
      } finally {
        setLoading(false);
      }
    } else {
      if (!fullName.trim() || fullName.trim().length < 2) {
        setError('Please enter your full name.');
        return;
      }
      if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        setError('Please enter a valid work email address.');
        return;
      }
      if (password.length < 8) {
        setError('Password must be at least 8 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
      setLoading(true);
      try {
        const res = await api.signup({
          fullName: fullName.trim(),
          email: email.trim(),
          employeeId: employeeId.trim() || undefined,
          password,
        });
        setAuthToken(res.token);
        onAuthenticated(res.user);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to create account.');
      } finally {
        setLoading(false);
      }
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F5F3] flex flex-col">
      {/* Top Bar with Top-Left Back Arrow */}
      <header className="h-16 border-b border-[#DDE2E0] bg-[#FFFFFF] px-5 sm:px-8 flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          aria-label="Go back"
          className="inline-flex items-center gap-2 text-sm font-medium text-[#27323A] hover:text-[#167C72] transition-colors min-h-[40px] px-2 -ml-2 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>

        <div className="flex items-center gap-2 text-sm font-semibold text-[#27323A]">
          <span className="inline-flex h-6 w-6 items-center justify-center rounded bg-[#167C72] text-white text-[11px] font-bold">
            RC
          </span>
          <span>ResolveCore</span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md bg-[#FFFFFF] border border-[#DDE2E0] rounded-xl p-6 sm:p-8 shadow-sm">
          <div className="mb-6">
            <h1 className="text-2xl font-semibold text-[#27323A] tracking-tight">
              {mode === 'login' ? 'Sign in to ResolveCore' : 'Employee Account Registration'}
            </h1>
            <p className="text-sm text-[#68747C] mt-1.5">
              {mode === 'login'
                ? 'Access your employee or IT administrator portal.'
                : 'Register with your corporate work email. Administrator access is provisioned internally by IT.'}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-sm text-[#991B1B]"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {mode === 'signup' && (
              <>
                <div>
                  <label
                    htmlFor="auth-full-name"
                    className="block text-sm font-medium text-[#27323A] mb-1.5"
                  >
                    Full Name
                  </label>
                  <input
                    id="auth-full-name"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Jordan Patel"
                    className="w-full rounded-lg border border-[#DDE2E0] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#27323A] placeholder:text-[#68747C]/60 focus:outline-none focus:border-[#167C72]"
                    required
                  />
                </div>

                <div>
                  <label
                    htmlFor="auth-employee-id"
                    className="block text-sm font-medium text-[#27323A] mb-1.5"
                  >
                    Employee ID <span className="text-[#68747C] font-normal">(optional)</span>
                  </label>
                  <input
                    id="auth-employee-id"
                    type="text"
                    value={employeeId}
                    onChange={(e) => setEmployeeId(e.target.value)}
                    placeholder="EMP-3104"
                    className="w-full rounded-lg border border-[#DDE2E0] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#27323A] placeholder:text-[#68747C]/60 focus:outline-none focus:border-[#167C72]"
                  />
                </div>
              </>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="block text-sm font-medium text-[#27323A] mb-1.5"
              >
                Work Email
              </label>
              <input
                id="auth-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
                autoComplete="email"
                className="w-full rounded-lg border border-[#DDE2E0] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#27323A] placeholder:text-[#68747C]/60 focus:outline-none focus:border-[#167C72]"
                required
              />
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="block text-sm font-medium text-[#27323A] mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  className="w-full rounded-lg border border-[#DDE2E0] bg-[#FFFFFF] pl-3.5 pr-10 py-2.5 text-sm text-[#27323A] placeholder:text-[#68747C]/60 focus:outline-none focus:border-[#167C72]"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-[#68747C] hover:text-[#27323A] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {mode === 'signup' && (
              <div>
                <label
                  htmlFor="auth-confirm-password"
                  className="block text-sm font-medium text-[#27323A] mb-1.5"
                >
                  Confirm Password
                </label>
                <div className="relative">
                  <input
                    id="auth-confirm-password"
                    type={showConfirm ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    autoComplete="new-password"
                    className="w-full rounded-lg border border-[#DDE2E0] bg-[#FFFFFF] pl-3.5 pr-10 py-2.5 text-sm text-[#27323A] placeholder:text-[#68747C]/60 focus:outline-none focus:border-[#167C72]"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((v) => !v)}
                    aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-[#68747C] hover:text-[#27323A] cursor-pointer"
                  >
                    {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-[#167C72] hover:bg-[#12665E] disabled:opacity-60 text-white font-medium text-sm py-2.5 px-4 transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{mode === 'login' ? 'Login' : 'Create Employee Account'}</span>
            </button>
          </form>

          {mode === 'login' && (
            <div className="mt-5 pt-5 border-t border-[#DDE2E0] space-y-3">
              <div className="flex items-center justify-between text-xs text-[#68747C]">
                <span>Demo Credentials</span>
                <span className="inline-flex items-center gap-1">
                  <Shield className="w-3.5 h-3.5 text-[#167C72]" />
                  <span>Manual Login</span>
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2.5 text-xs">
                <div className="rounded-lg border border-[#DDE2E0] bg-[#F4F5F3] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-[#27323A]">Demo Employee</p>
                    <p className="font-mono text-[11px] text-[#68747C]">
                      employee@resolvecore.demo
                    </p>
                  </div>
                  <p className="font-mono text-[11px] font-medium text-[#27323A]">
                    Employee@123
                  </p>
                </div>
                <div className="rounded-lg border border-[#DDE2E0] bg-[#F4F5F3] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-[#27323A]">Demo Administrator</p>
                    <p className="font-mono text-[11px] text-[#68747C]">
                      admin@resolvecore.demo
                    </p>
                  </div>
                  <p className="font-mono text-[11px] font-medium text-[#27323A]">
                    Admin@123
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="mt-6 text-center text-sm text-[#68747C]">
            {mode === 'login' ? (
              <p>
                Don&apos;t have an account?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    onSwitchMode('signup');
                  }}
                  className="font-medium text-[#167C72] hover:text-[#12665E] underline underline-offset-2 cursor-pointer"
                >
                  Sign up
                </button>
              </p>
            ) : (
              <p>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    onSwitchMode('login');
                  }}
                  className="font-medium text-[#167C72] hover:text-[#12665E] underline underline-offset-2 cursor-pointer"
                >
                  Login
                </button>
              </p>
            )}
          </div>

          <p className="mt-5 pt-4 border-t border-[#DDE2E0] text-xs text-[#68747C] text-center leading-relaxed">
            For password assistance, please contact your respective company
            administrator or IT support team.
          </p>
        </div>
      </main>
    </div>
  );
}

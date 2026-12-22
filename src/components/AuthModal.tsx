import { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';

interface AuthModalProps {
  onClose?: () => void;
  dismissible?: boolean;
}

type AuthMode = 'login' | 'register' | 'forgot';

export function AuthModal({ onClose, dismissible = true }: AuthModalProps) {
  const { registerAccount, loginAccount, loginWithGoogle, resetPassword } = useApp();
  const [mode, setMode] = useState<AuthMode>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resetSent, setResetSent] = useState(false);
  const [busy, setBusy] = useState(false);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
    setResetSent(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === 'forgot') {
        const res = await resetPassword(email);
        if (!res.ok) {
          setError(res.error ?? 'Could not send reset email.');
        } else {
          setResetSent(true);
        }
        return;
      }

      const result =
        mode === 'register'
          ? await registerAccount({ displayName, email, password })
          : await loginAccount(email, password);

      if (!result.ok) {
        setError(result.error ?? 'Authentication failed.');
      } else {
        onClose?.();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setBusy(true);
    try {
      const result = await loginWithGoogle();
      if (!result.ok) {
        setError(result.error ?? 'Google sign-in failed.');
      } else {
        onClose?.();
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#080B12]/96 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="TIME PASS Authentication"
    >
      <div className="w-full max-w-md bg-[#0E131D] border border-white/[0.1] rounded-2xl overflow-hidden my-auto shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-6 pt-6 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-lg bg-[#3987FF] flex items-center justify-center font-display font-bold text-sm text-white shrink-0">
              TP
            </span>
            <div>
              <span className="font-display font-bold text-xl tracking-tight text-white block leading-none">
                TIME PASS
              </span>
              <span className="text-[11px] text-[#6C7689]">
                {mode === 'login'
                  ? 'Sign in to continue'
                  : mode === 'register'
                    ? 'Create your account'
                    : 'Reset your password'}
              </span>
            </div>
          </div>
          {dismissible && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close sign in"
              className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-[#9BA5B7] hover:text-white hover:bg-white/[0.06]"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Mode switcher for login/register */}
        {mode !== 'forgot' ? (
          <div className="px-6 pb-2">
            <div className="grid grid-cols-2 p-1 rounded-xl bg-[#141B29] border border-white/[0.06]">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`h-9 rounded-lg text-sm font-semibold transition-colors ${
                  mode === 'login'
                    ? 'bg-[#3987FF] text-white'
                    : 'text-[#9BA5B7] hover:text-white'
                }`}
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => switchMode('register')}
                className={`h-9 rounded-lg text-sm font-semibold transition-colors ${
                  mode === 'register'
                    ? 'bg-[#3987FF] text-white'
                    : 'text-[#9BA5B7] hover:text-white'
                }`}
              >
                Sign up
              </button>
            </div>
          </div>
        ) : (
          <div className="px-6 pb-1">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#9BA5B7] hover:text-white transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to login
            </button>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-3.5">
          {mode === 'forgot' && resetSent ? (
            <div className="p-4 rounded-xl bg-[#3987FF]/12 border border-[#3987FF]/30 space-y-2 text-center">
              <CheckCircle2 className="w-8 h-8 text-[#3987FF] mx-auto" />
              <p className="text-sm font-semibold text-white">Reset link sent</p>
              <p className="text-xs text-[#9BA5B7] leading-relaxed">
                Check <span className="text-white font-medium">{email}</span> for a password reset link from Firebase Authentication.
              </p>
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="mt-2 px-5 h-10 rounded-xl bg-[#3987FF] hover:bg-[#5398FF] text-xs font-semibold text-white transition-colors"
              >
                Return to login
              </button>
            </div>
          ) : (
            <>
              {mode === 'register' && (
                <div>
                  <label
                    htmlFor="auth-name"
                    className="block text-xs font-medium text-[#9BA5B7] mb-1.5"
                  >
                    Full name
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    required
                    autoComplete="name"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Alex Rivera"
                    maxLength={40}
                    className="w-full h-11 px-3.5 rounded-xl bg-[#141B29] border border-white/[0.08] text-sm text-white placeholder:text-[#6C7689] focus:border-[#3987FF] focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-email"
                  className="block text-xs font-medium text-[#9BA5B7] mb-1.5"
                >
                  Email address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#6C7689] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-[#141B29] border border-white/[0.08] text-sm text-white placeholder:text-[#6C7689] focus:border-[#3987FF] focus:outline-none"
                  />
                </div>
              </div>

              {mode !== 'forgot' && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="auth-password"
                      className="text-xs font-medium text-[#9BA5B7]"
                    >
                      Password
                    </label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => switchMode('forgot')}
                        className="text-xs font-medium text-[#3987FF] hover:text-[#5398FF] transition-colors"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#6C7689] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={mode === 'register' ? 'At least 6 characters' : 'Enter password'}
                      className="w-full h-11 pl-10 pr-11 rounded-xl bg-[#141B29] border border-white/[0.08] text-sm text-white placeholder:text-[#6C7689] focus:border-[#3987FF] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg flex items-center justify-center text-[#6C7689] hover:text-white"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}

              {error && (
                <p
                  role="alert"
                  className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl px-3.5 py-2.5 leading-relaxed"
                >
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full h-11 rounded-xl bg-[#3987FF] hover:bg-[#5398FF] disabled:opacity-60 text-sm font-semibold text-white transition-colors mt-1"
              >
                {busy
                  ? 'Please wait...'
                  : mode === 'register'
                    ? 'Create account'
                    : mode === 'forgot'
                      ? 'Send reset link'
                      : 'Sign in'}
              </button>
            </>
          )}

          {mode !== 'forgot' && (
            <>
              <div className="flex items-center gap-3 py-1">
                <div className="h-px flex-1 bg-white/[0.08]" />
                <span className="text-[11px] text-[#6C7689]">or</span>
                <div className="h-px flex-1 bg-white/[0.08]" />
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={() => void handleGoogleSignIn()}
                className="w-full h-11 rounded-xl bg-[#141B29] hover:bg-[#1A2233] border border-white/[0.08] text-sm font-semibold text-white flex items-center justify-center gap-2.5 transition-colors disabled:opacity-60"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
                Continue with Google
              </button>
            </>
          )}
        </form>

        <div className="px-6 py-4 border-t border-white/[0.08] bg-[#0B0F18] flex items-start gap-2.5 text-[11px] text-[#6C7689] leading-relaxed">
          <ShieldCheck className="w-4 h-4 text-[#3987FF] shrink-0 mt-0.5" />
          <span>
            Secured by Firebase Authentication. Public profile details and private account information (email & privacy controls) are stored separately in Cloud Firestore.
          </span>
        </div>
      </div>
    </div>
  );
}

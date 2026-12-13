import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff, KeyRound, Lock, ShieldCheck, Sparkles, Users } from 'lucide-react';
import { z } from 'zod';
import {
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
  signupSchema,
} from '../../lib/validators';
import {
  sendPasswordReset,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
  updatePassword,
} from '../../services/auth.service';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { Button, Card } from '../../components/ui/primitives';
import { BrandLogo } from '../../components/ui/BrandLogo';
import FluxLines from '../../components/ui/FluxLines';
import { ThemeToggle } from '../../components/ui/ThemeToggle';

type LoginForm = z.infer<typeof loginSchema>;
type SignupForm = z.infer<typeof signupSchema>;
type ForgotForm = z.infer<typeof forgotPasswordSchema>;
type ResetForm = z.infer<typeof resetPasswordSchema>;

function AuthShell({
  label,
  title,
  subtitle,
  children,
}: {
  label: string;
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  const { theme } = useTheme();
  const isLight = theme === 'light';

  return (
    <main className="min-h-screen observatory-backdrop text-[var(--ink-primary)] grid grid-cols-1 lg:grid-cols-[1.05fr_1fr]">
      {/* Left Brand Observatory Panel (Desktop) */}
      <aside className="hidden lg:flex flex-col justify-between p-12 border-r border-[var(--border-hairline)] bg-[var(--bg-card)]/65 backdrop-blur-xl relative overflow-hidden">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <FluxLines
            colors={isLight ? ['#2563EB', '#0EA5E9', '#7C3AED'] : ['#38BDF8', '#3B82F6', '#A855F7']}
            lightMode={isLight}
            glow={isLight ? 1.25 : 1.65}
            rimWidth={0.2}
            lineWidth={1}
            shimmer={1.6}
            speed={0.35}
            scale={1.85}
            opacity={isLight ? 0.28 : 0.36}
            flowDirection="down"
            dpr={1.5}
          />
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -left-24 w-96 h-96 rounded-full bg-gradient-to-br from-[#38BDF8]/12 to-[#A855F7]/12 blur-3xl"
        />

        <div className="relative flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <BrandLogo size="md" />
            <span className="font-display font-semibold text-[18px] text-[var(--ink-primary)]">
              oneUPONzero
            </span>
          </Link>
          <ThemeToggle compact />
        </div>

        <div className="relative max-w-md flex flex-col gap-6 my-auto py-8">
          <img
            src="/images/hero-logo.png"
            alt="oneUPONzero"
            className="w-28 h-auto object-contain select-none drop-shadow-[0_2px_10px_rgba(15,23,42,0.28)] dark:drop-shadow-[0_8px_24px_rgba(56,189,248,0.24)]"
          />

          <div className="flex flex-col gap-2.5">
            <p className="font-mono text-[11px] uppercase tracking-widest text-[var(--accent)]">
              {label}
            </p>
            <h2 className="font-display text-[36px] leading-[1.12] font-semibold text-[var(--ink-primary)]">
              Find your kind of{' '}
              <span className="bg-gradient-to-r from-[#38BDF8] via-[#3B82F6] to-[#A855F7] bg-clip-text text-transparent">
                curious.
              </span>
            </h2>
            <p className="text-[15px] leading-relaxed text-[var(--ink-muted)]">
              Built for curious minds, students, and young builders across the globe who prefer slow,
              multilingual, thoughtful text conversations over viral feeds.
            </p>
          </div>

          <div className="flex flex-col gap-2.5 pt-2">
            {[
              { icon: Sparkles, text: '85+ curated topics & 4,500+ OpenAlex research subjects' },
              { icon: Users, text: 'Symmetric matching based on interests, topics & language' },
              { icon: ShieldCheck, text: 'Private email protection, blocking & community moderation' },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.text}
                  className="flex items-center gap-3 p-3 rounded-xl bg-[var(--bg-elevated)]/75 border border-[var(--border-hairline)] text-[13.5px] text-[var(--ink-secondary)]"
                >
                  <span className="w-8 h-8 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent)] flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4" />
                  </span>
                  <span>{item.text}</span>
                </div>
              );
            })}
          </div>
        </div>

        <p className="relative font-mono text-[12px] text-[var(--ink-muted)]">
          © 2026 oneUPONzero • Free forever.
        </p>
      </aside>

      {/* Right Auth Form Column */}
      <section className="flex flex-col items-center justify-center px-4 py-10 relative">
        <div className="lg:hidden w-full max-w-md flex items-center justify-between mb-6">
          <Link to="/" className="flex items-center gap-2">
            <BrandLogo size="sm" />
            <span className="font-display font-semibold text-[16px]">oneUPONzero</span>
          </Link>
          <ThemeToggle compact />
        </div>

        <Card className="w-full max-w-md overflow-hidden">
          <div
            aria-hidden="true"
            className="h-[2px] w-full bg-gradient-to-r from-[#38BDF8] via-[#3B82F6] to-[#A855F7]"
          />
          <div className="p-6 sm:p-8 flex flex-col gap-6">
            <div className="flex flex-col gap-1.5">
              <span className="font-mono text-[10.5px] uppercase tracking-widest text-[var(--accent)]">
                {label}
              </span>
              <h1 className="font-display text-[25px] font-semibold text-[var(--ink-primary)]">
                {title}
              </h1>
              <p className="text-[14px] text-[var(--ink-muted)]">{subtitle}</p>
            </div>
            {children}
          </div>
        </Card>
      </section>
    </main>
  );
}

const inputCls = 'editorial-input px-3.5 py-2.5 text-[14px]';

export function LoginPage() {
  const navigate = useNavigate();
  const { isConfigured, refreshProfile } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({ resolver: zodResolver(loginSchema) });

  const onSubmit = async (values: LoginForm) => {
    setServerError(null);
    if (!isConfigured) {
      setServerError('Supabase is not configured. Add your credentials to .env first.');
      return;
    }
    try {
      await signInWithEmail(values);
      await refreshProfile();
      navigate('/discover');
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Unable to log in');
    }
  };

  const handleGoogle = async () => {
    setServerError(null);
    if (!isConfigured) {
      setServerError('Supabase is not configured. Add your credentials to .env first.');
      return;
    }
    try {
      await signInWithGoogle();
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Google sign-in failed');
    }
  };

  return (
    <AuthShell
      label="oneUPONzero • AUTH"
      title="Welcome back"
      subtitle="Log in to continue your conversations on oneUPONzero."
    >
      <Button variant="secondary" onClick={handleGoogle} className="w-full">
        <KeyRound className="w-4 h-4 text-[var(--accent)]" />
        <span>Continue with Google</span>
      </Button>

      <div className="flex items-center gap-3">
        <div className="h-px flex-1 bg-[var(--border-hairline)]" />
        <span className="font-mono text-[11px] text-[var(--ink-muted)]">or with email</span>
        <div className="h-px flex-1 bg-[var(--border-hairline)]" />
      </div>

      {serverError && (
        <div
          role="alert"
          className="rounded-xl bg-red-500/10 border border-red-500/30 p-3 text-[13px] text-red-500"
        >
          {serverError}
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1.5">
          <span className="text-[12px] font-medium text-[var(--ink-secondary)]">Email</span>
          <input type="email" {...register('email')} placeholder="you@example.com" className={inputCls} />
          {errors.email && <span className="text-[12px] text-red-500">{errors.email.message}</span>}
        </label>

        <label className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium text-[var(--ink-secondary)]">Password</span>
            <Link to="/forgot-password" className="text-[12px] font-medium text-[var(--accent)] hover:underline">
              Forgot password?
            </Link>
          </div>
          <div className="relative flex items-center">
            <input
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              {...register('password')}
              placeholder="Enter your password"
              className={`${inputCls} pr-10`}
            />
            <button
              type="button"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              onClick={() => setShowPassword((v) => !v)}
              className="absolute right-3 text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          {errors.password && (
            <span className="text-[12px] text-red-500">{errors.password.message}</span>
          )}
        </label>

        <Button type="submit" disabled={isSubmitting} className="w-full py-2.5">
          {isSubmitting ? 'Logging in...' : 'Log in'}
        </Button>
      </form>

      <p className="text-center text-[13px] text-[var(--ink-muted)]">
        New to oneUPONzero?{' '}
        <Link to="/signup" className="font-semibold text-[var(--accent)] hover:underline">
          Create a free account
        </Link>
      </p>
    </AuthShell>
  );
}

export function SignupPage() {
  const navigate = useNavigate();
  const { isConfigured, refreshProfile } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);
  const [confirmationSent, setConfirmationSent] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignupForm>({
    resolver: zodResolver(signupSchema),
    defaultValues: { agreeTerms: true },
  });

  const onSubmit = async (values: SignupForm) => {
    setServerError(null);
    if (!isConfigured) {
      setServerError('Supabase is not configured. Add your credentials to .env first.');
      return;
    }
    try {
      const res = await signUpWithEmail({
        email: values.email,
        password: values.password,
        fullName: values.fullName,
        username: values.username,
      });
      if (res.session) {
        await refreshProfile();
        navigate('/onboarding');
      } else {
        setConfirmationSent(true);
      }
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Unable to create account');
    }
  };

  return (
    <AuthShell
      label="oneUPONzero • REGISTER"
      title="Join oneUPONzero"
      subtitle="Free forever. Find your kind of curious."
    >
      {serverError && (
        <div
          role="alert"
          className="rounded-xl bg-red-500/10 border border-red-500/30 p-3 text-[13px] text-red-500"
        >
          {serverError}
        </div>
      )}

      {confirmationSent ? (
        <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-4 text-[14px] text-emerald-700 dark:text-emerald-400 flex flex-col gap-3">
          <p>Check your inbox to verify your email address, then log in to begin onboarding.</p>
          <Link to="/login">
            <Button size="sm" variant="secondary">
              Go to log in
            </Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] font-medium text-[var(--ink-secondary)]">Full name</span>
            <input type="text" {...register('fullName')} placeholder="Arjun Mohanty" className={inputCls} />
            {errors.fullName && (
              <span className="text-[12px] text-red-500">{errors.fullName.message}</span>
            )}
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] font-medium text-[var(--ink-secondary)]">Username</span>
            <input type="text" {...register('username')} placeholder="arjun_curious" className={inputCls} />
            {errors.username && (
              <span className="text-[12px] text-red-500">{errors.username.message}</span>
            )}
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] font-medium text-[var(--ink-secondary)]">Email</span>
            <input type="email" {...register('email')} placeholder="arjun@example.com" className={inputCls} />
            {errors.email && (
              <span className="text-[12px] text-red-500">{errors.email.message}</span>
            )}
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-[12px] font-medium text-[var(--ink-secondary)]">Password</span>
              <div className="relative flex items-center">
                <input
                  type={showPassword ? 'text' : 'password'}
                  {...register('password')}
                  placeholder="Min 8 chars"
                  className={`${inputCls} pr-9`}
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                >
                  {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
              {errors.password && (
                <span className="text-[12px] text-red-500">{errors.password.message}</span>
              )}
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-[12px] font-medium text-[var(--ink-secondary)]">Confirm</span>
              <input
                type={showPassword ? 'text' : 'password'}
                {...register('confirmPassword')}
                placeholder="Repeat password"
                className={inputCls}
              />
              {errors.confirmPassword && (
                <span className="text-[12px] text-red-500">{errors.confirmPassword.message}</span>
              )}
            </label>
          </div>

          <label className="flex items-start gap-2.5 cursor-pointer pt-1">
            <input
              type="checkbox"
              {...register('agreeTerms')}
              className="mt-0.5 rounded border-[var(--border-strong)] text-[var(--accent)]"
            />
            <span className="text-[13px] text-[var(--ink-muted)]">
              I agree to the{' '}
              <Link to="/privacy" className="text-[var(--accent)] hover:underline">
                Terms of Service &amp; Privacy Policy
              </Link>
              .
            </span>
          </label>
          {errors.agreeTerms && (
            <span className="text-[12px] text-red-500">{errors.agreeTerms.message}</span>
          )}

          <Button type="submit" disabled={isSubmitting} className="w-full mt-1 py-2.5">
            {isSubmitting ? 'Creating account...' : 'Create account'}
          </Button>
        </form>
      )}

      <p className="text-center text-[13px] text-[var(--ink-muted)]">
        Already have an account?{' '}
        <Link to="/login" className="font-semibold text-[var(--accent)] hover:underline">
          Log in
        </Link>
      </p>
    </AuthShell>
  );
}

export function ForgotPasswordPage() {
  const { isConfigured } = useAuth();
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotForm>({ resolver: zodResolver(forgotPasswordSchema) });

  const onSubmit = async (values: ForgotForm) => {
    setError(null);
    if (!isConfigured) {
      setError('Supabase is not configured.');
      return;
    }
    try {
      await sendPasswordReset(values.email);
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send reset link');
    }
  };

  return (
    <AuthShell
      label="oneUPONzero • RECOVERY"
      title="Reset your password"
      subtitle="Enter your email address and we will send a recovery link."
    >
      {error && (
        <div role="alert" className="rounded-xl bg-red-500/10 border border-red-500/30 p-3 text-[13px] text-red-500">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1.5">
          <span className="text-[12px] font-medium text-[var(--ink-secondary)]">Email address</span>
          <input type="email" {...register('email')} placeholder="arjun@example.com" className={inputCls} />
          {errors.email && <span className="text-[12px] text-red-500">{errors.email.message}</span>}
        </label>

        <Button type="submit" disabled={isSubmitting} className="w-full py-2.5">
          {isSubmitting ? 'Sending...' : 'Send reset link'}
        </Button>
      </form>

      {sent && (
        <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3 text-[13px] text-emerald-700 dark:text-emerald-400">
          If an account exists for that email, a reset link has been sent.
        </div>
      )}

      <p className="text-center text-[13px] text-[var(--ink-muted)]">
        <Link to="/login" className="font-semibold text-[var(--accent)] hover:underline">
          Back to log in
        </Link>
      </p>
    </AuthShell>
  );
}

export function ResetPasswordPage() {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetForm>({ resolver: zodResolver(resetPasswordSchema) });

  const onSubmit = async (values: ResetForm) => {
    setError(null);
    try {
      await updatePassword(values.password);
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update password');
    }
  };

  return (
    <AuthShell
      label="oneUPONzero • NEW PASSWORD"
      title="Create new password"
      subtitle="Choose a strong password of at least 8 characters."
    >
      <div className="flex items-center gap-2 text-[13px] text-[var(--ink-muted)]">
        <Lock className="w-4 h-4 text-[var(--accent)]" />
        <span>End-to-end encrypted by Supabase Auth</span>
      </div>
      {error && (
        <div role="alert" className="rounded-xl bg-red-500/10 border border-red-500/30 p-3 text-[13px] text-red-500">
          {error}
        </div>
      )}
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1.5">
          <span className="text-[12px] font-medium text-[var(--ink-secondary)]">New password</span>
          <input type="password" {...register('password')} className={inputCls} />
          {errors.password && (
            <span className="text-[12px] text-red-500">{errors.password.message}</span>
          )}
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-[12px] font-medium text-[var(--ink-secondary)]">Confirm password</span>
          <input type="password" {...register('confirmPassword')} className={inputCls} />
          {errors.confirmPassword && (
            <span className="text-[12px] text-red-500">{errors.confirmPassword.message}</span>
          )}
        </label>
        <Button type="submit" disabled={isSubmitting} className="w-full py-2.5">
          Update password
        </Button>
      </form>
      {done && (
        <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3 text-[13px] text-emerald-700 dark:text-emerald-400 flex justify-between items-center">
          <span>Password updated.</span>
          <Button size="sm" variant="secondary" onClick={() => navigate('/discover')}>
            Continue
          </Button>
        </div>
      )}
    </AuthShell>
  );
}

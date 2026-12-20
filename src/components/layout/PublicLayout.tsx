import React from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { BrandLogo } from '../ui/BrandLogo';
import { Button } from '../ui/primitives';
import { ThemeToggle } from '../ui/ThemeToggle';

export function PublicLayout({ children }: { children: React.ReactNode }) {
  const { user, isConfigured } = useAuth();

  return (
    <div className="min-h-screen flex flex-col observatory-backdrop text-[var(--ink-primary)] relative overflow-x-hidden">
      {!isConfigured && (
        <div className="relative z-40 bg-[var(--accent-soft)] border-b border-[var(--accent-border)] px-4 py-2 text-center font-mono text-[12px] text-[var(--ink-primary)]">
          Supabase not configured — add <code className="text-[var(--accent)]">VITE_SUPABASE_URL</code> &amp;{' '}
          <code className="text-[var(--accent)]">VITE_SUPABASE_ANON_KEY</code> to{' '}
          <code className="text-[var(--accent)]">.env</code>.
        </div>
      )}

      <header className="sticky top-0 z-30 border-b border-[var(--border-hairline)] bg-[var(--bg-glass)] backdrop-blur-2xl">
        <div className="max-w-[1240px] mx-auto px-4 lg:px-6 h-16 flex items-center justify-between gap-4">
          <Link
            to="/"
            className="flex items-center gap-2.5 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-xl"
          >
            <BrandLogo size="sm" />
            <span className="font-display font-semibold text-[17px] tracking-tight text-[var(--ink-primary)]">
              oneUPONzero
            </span>
          </Link>

          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-1 p-1 rounded-full bg-[var(--bg-elevated)]/80 border border-[var(--border-hairline)]"
          >
            {[
              { to: '/communities', label: 'Communities' },
              { to: '/about', label: 'About' },
              { to: '/how-it-works', label: 'How it works' },
              { to: '/help', label: 'FAQ' },
            ].map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `px-3.5 py-1 rounded-full text-[13px] font-medium transition-all ${
                    isActive
                      ? 'bg-[var(--bg-card)] text-[var(--accent)] shadow-sm border border-[var(--border-hairline)]'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggle compact />
            {user ? (
              <Link to="/discover">
                <Button size="sm">Open Discover</Button>
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="px-3 py-1.5 rounded-xl text-[13px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)] transition-colors"
                >
                  Log in
                </Link>
                <Link to="/signup">
                  <Button size="sm">Join free</Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="relative z-10 flex-1">{children}</main>

      <footer className="relative z-10 border-t border-[var(--border-hairline)] bg-[var(--bg-card)]/90 backdrop-blur-md">
        <div className="max-w-[1240px] mx-auto px-4 lg:px-6 py-10 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <BrandLogo size="sm" />
            <div>
              <p className="font-display font-semibold text-[15px] text-[var(--ink-primary)]">
                oneUPONzero
              </p>
              <p className="font-mono text-[11.5px] text-[var(--ink-muted)]">
                Find your kind of curious • Multilingual global interest network
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-[13px] text-[var(--ink-muted)]">
            <Link to="/communities" className="hover:text-[var(--accent)] transition-colors">
              Communities
            </Link>
            <Link to="/about" className="hover:text-[var(--accent)] transition-colors">
              About
            </Link>
            <Link to="/how-it-works" className="hover:text-[var(--accent)] transition-colors">
              How it works
            </Link>
            <Link to="/help" className="hover:text-[var(--accent)] transition-colors">
              Help &amp; FAQ
            </Link>
            <Link to="/privacy" className="hover:text-[var(--accent)] transition-colors">
              Privacy &amp; Terms
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

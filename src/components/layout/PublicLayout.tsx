import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { BrandLogo } from '../ui/BrandLogo';
import { ThemeToggle } from '../ui/ThemeToggle';
import CardNav, { CardNavItem, CardNavRouterLink } from '../ui/CardNav';

export function PublicLayout({ children }: { children: React.ReactNode }) {
  const { user, isConfigured } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const isLight = theme === 'light';

  const navItems: CardNavItem[] = [
    {
      label: 'Platform',
      description: 'Interest-first matching and calm real conversations.',
      links: [
        { label: 'How it works', href: '/how-it-works' },
        { label: 'About oneUPONzero', href: '/about' },
        { label: 'Help & FAQ', href: '/help' },
      ],
    },
    {
      label: 'Communities',
      description: 'Curiosity circles from astrophysics to philosophy.',
      links: [
        { label: 'Explore circles', href: '/communities' },
        { label: 'Discussions', href: '/discussions' },
        { label: 'Privacy & safety', href: '/privacy' },
      ],
    },
    {
      label: 'Account',
      description: 'Join free or switch your reading appearance.',
      links: [
        ...(user
          ? [{ label: 'Open Discover', href: '/discover' }]
          : [
              { label: 'Log in', href: '/login' },
              { label: 'Join free', href: '/signup' },
            ]),
        { label: isLight ? 'Switch to dark mode' : 'Switch to light mode', onClick: toggleTheme },
      ],
    },
  ];

  return (
    <div className="min-h-dvh flex flex-col observatory-backdrop text-[var(--ink-primary)] relative overflow-x-hidden">
      {!isConfigured && (
        <div className="relative z-40 bg-[var(--accent-soft)] border-b border-[var(--accent-border)] px-4 py-2 text-center font-mono text-[12px] text-[var(--ink-primary)]">
          Supabase not configured — add <code className="text-[var(--accent)]">VITE_SUPABASE_URL</code> &amp;{' '}
          <code className="text-[var(--accent)]">VITE_SUPABASE_ANON_KEY</code> to{' '}
          <code className="text-[var(--accent)]">.env</code>.
        </div>
      )}

      <header className="sticky top-0 z-30 pt-2.5 sm:pt-3 px-3 sm:px-4 lg:px-6 pointer-events-none">
        <div className="pointer-events-auto">
          <CardNav
            logo={
              <span className="inline-flex items-center gap-2">
                <BrandLogo size="sm" />
                <span className="hidden min-[420px]:inline font-display font-semibold text-[15px] sm:text-[17px] tracking-tight text-[var(--ink-primary)]">
                  oneUPONzero
                </span>
              </span>
            }
            logoAlt="oneUPONzero Home"
            logoHref="/"
            items={navItems}
            rightSlot={
              <div className="flex items-center gap-1.5 shrink-0">
                <ThemeToggle compact />
                {!user && (
                  <Link
                    to="/login"
                    className="hidden sm:inline-flex px-2.5 py-1.5 rounded-xl text-[13px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)] transition-colors"
                  >
                    Log in
                  </Link>
                )}
              </div>
            }
            cta={{ label: user ? 'Open Discover' : 'Join free', href: user ? '/discover' : '/signup' }}
            theme={isLight ? 'light' : 'dark'}
            surface="glass"
            cardEffect="rise"
            accentColor={isLight ? '#dc2626' : '#ef4444'}
            maxWidth={1200}
            cardHeight={164}
            linkComponent={CardNavRouterLink}
          />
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

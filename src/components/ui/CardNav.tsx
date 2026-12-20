import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { HugeiconsIcon } from '@hugeicons/react';
import { ArrowUpRight01Icon } from '@hugeicons/core-free-icons';

import './CardNav.css';

const THEMES = {
  dark: {
    '--cn-panel': 'rgba(15, 11, 14, 0.86)',
    '--cn-solid': '#150f13',
    '--cn-edge': 'rgba(255, 255, 255, 0.09)',
    '--cn-highlight': 'rgba(255, 255, 255, 0.08)',
    '--cn-shadow':
      '0 24px 48px -20px rgba(0, 0, 0, 0.82), 0 6px 16px -8px rgba(0, 0, 0, 0.5)',
    '--cn-text': '#faf7f8',
    '--cn-muted': 'rgba(250, 247, 248, 0.6)',
    '--cn-hover': 'rgba(255, 255, 255, 0.07)',
    '--cn-ring': 'rgba(239, 68, 68, 0.65)',
    '--cn-tile': 'linear-gradient(180deg, #22181d 0%, #171115 100%)',
    '--cn-tile-rim':
      'inset 0 0 0 1px rgba(255, 255, 255, 0.07), inset 0 1px 0 rgba(255, 255, 255, 0.1), 0 4px 10px -4px rgba(0, 0, 0, 0.6)',
    '--cn-cta': 'linear-gradient(180deg, #ef4444 0%, #dc2626 100%)',
    '--cn-cta-ink': '#ffffff',
    '--cn-cta-shadow':
      'inset 0 1px 0 rgba(255, 255, 255, 0.22), 0 6px 16px -6px rgba(220, 38, 38, 0.55)',
    '--cn-cta-hover': 'brightness(1.08)',
  },
  light: {
    '--cn-panel': 'rgba(255, 255, 255, 0.9)',
    '--cn-solid': '#ffffff',
    '--cn-edge': 'rgba(24, 16, 20, 0.08)',
    '--cn-highlight': 'rgba(255, 255, 255, 0.98)',
    '--cn-shadow':
      '0 24px 48px -24px rgba(24, 16, 20, 0.24), 0 6px 16px -10px rgba(24, 16, 20, 0.12)',
    '--cn-text': '#120a0d',
    '--cn-muted': 'rgba(59, 45, 50, 0.68)',
    '--cn-hover': 'rgba(220, 38, 38, 0.06)',
    '--cn-ring': 'rgba(220, 38, 38, 0.5)',
    '--cn-tile': 'linear-gradient(180deg, #ffffff 0%, #f6eff1 100%)',
    '--cn-tile-rim':
      'inset 0 0 0 1px rgba(24, 16, 20, 0.07), inset 0 1px 0 rgba(255, 255, 255, 1), 0 4px 10px -5px rgba(24, 16, 20, 0.16)',
    '--cn-cta': 'linear-gradient(180deg, #dc2626 0%, #b91c1c 100%)',
    '--cn-cta-ink': '#ffffff',
    '--cn-cta-shadow':
      'inset 0 1px 0 rgba(255, 255, 255, 0.22), 0 6px 14px -6px rgba(220, 38, 38, 0.45)',
    '--cn-cta-hover': 'brightness(1.08)',
  },
} as const;

export interface CardNavLink {
  label: string;
  href?: string;
  ariaLabel?: string;
  onClick?: (event: React.MouseEvent<HTMLElement>) => void;
}

export interface CardNavItem {
  label: string;
  description?: string;
  bgColor?: string;
  textColor?: string;
  links: CardNavLink[];
}

export interface CardNavCta {
  label: string;
  href?: string;
  onClick?: (event: React.MouseEvent<HTMLElement>) => void;
}

export interface CardNavLinkAdapterProps {
  href?: string;
  className?: string;
  tabIndex?: number;
  'aria-label'?: string;
  onClick?: React.MouseEventHandler<HTMLElement>;
  children: React.ReactNode;
}

export interface CardNavProps {
  logo?: string | React.ReactNode;
  logoAlt?: string;
  logoHref?: string;
  items?: CardNavItem[];
  cta?: CardNavCta;
  leftSlot?: React.ReactNode;
  rightSlot?: React.ReactNode;
  drawerHeader?: React.ReactNode;
  theme?: 'dark' | 'light';
  surface?: 'glass' | 'solid';
  openOn?: 'click' | 'hover';
  cardEffect?: 'rise' | 'unfold' | 'fade';
  stagger?: number;
  bounce?: number;
  speed?: number;
  cardHeight?: number;
  maxWidth?: number;
  accentColor?: string;
  menuLabel?: boolean;
  intro?: boolean;
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  linkComponent?: React.ElementType;
  onLinkClick?: (
    link: CardNavLink,
    item: CardNavItem,
    event: React.MouseEvent<HTMLElement>
  ) => void;
  ariaLabel?: string;
  className?: string;
  style?: React.CSSProperties;
}

const ROOT = 'card-nav';
const PANEL = 'card-nav__panel';
const RIM = 'card-nav__rim';
const BAR = 'card-nav__bar';
const LEFT = 'card-nav__left';
const RIGHT = 'card-nav__right';
const MENU = 'card-nav__menu';
const BURGER = 'card-nav__burger';
const LINE_TOP = 'card-nav__line card-nav__line--top';
const LINE_BOTTOM = 'card-nav__line card-nav__line--bottom';
const MENU_LABEL = 'card-nav__menu-label';
const WORD_OPEN = 'card-nav__word card-nav__word--open';
const WORD_CLOSE = 'card-nav__word card-nav__word--close';
const LOGO = 'card-nav__logo';
const CTA = 'card-nav__cta';
const CTA_WIDE = 'card-nav__cta card-nav__cta--wide';
const CONTENT = 'card-nav__content';
const CARDS = 'card-nav__cards';
const CARD = 'card-nav__card';
const CARD_HEAD = 'card-nav__card-head';
const LABEL = 'card-nav__label';
const DESCRIPTION = 'card-nav__description';
const LINKS = 'card-nav__links';
const LINK = 'card-nav__link';
const ARROW = 'card-nav__arrow';
const ARROW_OUT = 'card-nav__arrow-icon card-nav__arrow-icon--out';
const ARROW_IN = 'card-nav__arrow-icon card-nav__arrow-icon--in';

const DEFAULT_ITEMS: CardNavItem[] = [
  {
    label: 'Explore',
    description: 'Discover curious conversations and niche circles.',
    links: [
      { label: 'Discover', href: '/discover' },
      { label: 'Communities', href: '/communities' },
    ],
  },
  {
    label: 'Connect',
    description: 'Exchange ideas in rooms or 1-on-1 with AI.',
    links: [
      { label: 'Discussions', href: '/discussions' },
      { label: 'Messages', href: '/messages' },
    ],
  },
  {
    label: 'Account',
    description: 'Manage your curiosity profile and settings.',
    links: [
      { label: 'People', href: '/people' },
      { label: 'Settings', href: '/settings' },
    ],
  },
];

const NARROW = 560;
const EASE_OUT = 'cubic-bezier(0.22, 1, 0.36, 1)';
const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const easeOut = (t: number) => 1 - (1 - t) ** 3;

const contrastInk = (color: string) => {
  const hex = String(color || '')
    .trim()
    .replace('#', '');
  if (!/^([0-9a-f]{3}|[0-9a-f]{6})$/i.test(hex)) return null;
  const full =
    hex.length === 3
      ? hex
          .split('')
          .map((c) => c + c)
          .join('')
      : hex;
  const channel = (index: number) => {
    const value = parseInt(full.slice(index, index + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
  return luminance > 0.36 ? '#121016' : '#ffffff';
};

export function CardNavRouterLink({
  href = '/',
  children,
  ...props
}: CardNavLinkAdapterProps) {
  if (href.startsWith('http') || href.startsWith('mailto:') || href.startsWith('#')) {
    return (
      <a href={href} {...props}>
        {children}
      </a>
    );
  }
  return (
    <Link to={href} {...props}>
      {children}
    </Link>
  );
}

export default function CardNav({
  logo,
  logoAlt = 'Logo',
  logoHref = '#',
  items = DEFAULT_ITEMS,
  cta,
  leftSlot,
  rightSlot,
  drawerHeader,
  theme = 'dark',
  surface = 'glass',
  openOn = 'click',
  cardEffect = 'rise',
  stagger = 0.12,
  bounce = 0.2,
  speed = 1,
  cardHeight = 176,
  maxWidth = 800,
  accentColor,
  menuLabel = true,
  intro = true,
  defaultOpen = false,
  open: openProp,
  onOpenChange,
  linkComponent: LinkComponent = 'a',
  onLinkClick,
  ariaLabel = 'Main',
  className = '',
  style,
}: CardNavProps) {
  const contentId = useId();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLButtonElement | null>(null);
  const cardRefs = useRef<Array<HTMLDivElement | null>>([]);
  const engineRef = useRef<{ wake: () => void; refresh: () => void } | null>(null);
  const leaveRef = useRef(0);
  const barRef = useRef<HTMLDivElement | null>(null);
  const introRef = useRef(intro);
  const [openState, setOpenState] = useState(defaultOpen);
  const [narrow, setNarrow] = useState(false);
  const [shown, setShown] = useState(defaultOpen);

  const controlled = openProp !== undefined;
  const hasCta = Boolean(cta);
  const open = controlled ? Boolean(openProp) : openState;

  const settings = {
    open,
    cardEffect,
    stagger: clamp(stagger, 0, 0.3),
    bounce: clamp(bounce, 0, 1),
    speed: clamp(speed, 0.2, 3),
  };
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const palette = THEMES[theme] ?? THEMES.dark;
  const vars: Record<string, string> = {
    ...palette,
    '--cn-max': `${maxWidth}px`,
    '--cn-bar': '60px',
    '--cn-inset': '8px',
    '--cn-gap': '8px',
    '--cn-radius': '18px',
    '--cn-logo': '24px',
    '--cn-card': `${cardHeight}px`,
  };
  if (surface === 'glass') vars['--cn-blur'] = 'blur(12px) saturate(1.25)';
  if (surface === 'solid') {
    vars['--cn-panel'] = palette['--cn-solid'];
    vars['--cn-blur'] = 'none';
  }
  if (accentColor) {
    vars['--cn-cta'] = accentColor;
    vars['--cn-cta-ink'] = contrastInk(accentColor) || '#ffffff';
    vars['--cn-cta-shadow'] =
      'inset 0 1px 0 rgba(255, 255, 255, 0.22), 0 6px 16px -6px rgba(0, 0, 0, 0.45)';
    vars['--cn-cta-hover'] = 'brightness(1.08)';
  }

  const setOpen = (next: boolean) => {
    if (next === open) return;
    if (!controlled) setOpenState(next);
    onOpenChange?.(next);
  };
  const setOpenRef = useRef(setOpen);
  setOpenRef.current = setOpen;

  useEffect(() => {
    const panel = panelRef.current;
    const content = contentRef.current;
    if (!panel || !content) return undefined;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const state = {
      p: settingsRef.current.open ? 1 : 0,
      v: 0,
      height: content.offsetHeight,
      bar: parseFloat(getComputedStyle(panel).getPropertyValue('--cn-bar')) || 60,
    };
    let raf = 0;
    let last = 0;

    const render = () => {
      const s = settingsRef.current;
      panel.style.height = `${state.bar + Math.max(0, state.p) * state.height}px`;
      const cards = cardRefs.current.filter((c): c is HTMLDivElement => Boolean(c));
      const count = cards.length;
      const lag = count > 1 ? Math.min(s.stagger, 0.7 / (count - 1)) : 0;
      const span = 1 - lag * (count - 1);
      cards.forEach((card, index) => {
        const local = clamp((state.p - index * lag) / Math.max(span, 0.05), 0, 1);
        const e = easeOut(local);
        if (s.cardEffect === 'unfold') {
          card.style.transform = `translateY(${(1 - e) * -10}px) rotateX(${(1 - e) * -72}deg)`;
          card.style.opacity = `${clamp(local * 1.8, 0, 1)}`;
          card.style.filter = '';
        } else if (s.cardEffect === 'fade') {
          card.style.transform = `translateY(${(1 - e) * 6}px)`;
          card.style.opacity = `${e}`;
          card.style.filter = e < 0.999 ? `blur(${(1 - e) * 6}px)` : '';
        } else {
          card.style.transform = `translateY(${(1 - e) * 26}px) scale(${0.97 + 0.03 * e})`;
          card.style.opacity = `${e}`;
          card.style.filter = '';
        }
      });
    };

    const tick = (now: number) => {
      raf = 0;
      const s = settingsRef.current;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;
      const target = s.open ? 1 : 0;
      if (reduce) {
        state.p = target;
        state.v = 0;
      } else {
        const k = 160 * s.speed * s.speed;
        const zeta = s.open ? 1 - 0.68 * s.bounce : 1;
        const steps = Math.ceil(dt / (1 / 240));
        const h = dt / steps;
        for (let i = 0; i < steps; i++) {
          state.v += (-k * (state.p - target) - 2 * zeta * Math.sqrt(k) * state.v) * h;
          state.p += state.v * h;
        }
      }
      const done = Math.abs(state.p - target) < 0.0005 && Math.abs(state.v) < 0.002;
      if (done) {
        state.p = target;
        state.v = 0;
      }
      render();
      if (done && target === 0) setShown(false);
      if (!done) raf = requestAnimationFrame(tick);
    };

    const wake = () => {
      if (!raf) {
        last = 0;
        raf = requestAnimationFrame(tick);
      }
    };

    engineRef.current = {
      wake,
      refresh: () => {
        state.bar = parseFloat(getComputedStyle(panel).getPropertyValue('--cn-bar')) || 60;
        state.height = content.offsetHeight;
        render();
      },
    };

    render();
    const observer = new ResizeObserver(() => {
      state.height = content.offsetHeight;
      render();
    });
    observer.observe(content);

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      engineRef.current = null;
    };
  }, [items.length, hasCta, narrow]);

  useIsomorphicLayoutEffect(() => {
    if (open) setShown(true);
    engineRef.current?.refresh();
    engineRef.current?.wake();
  }, [open]);

  useEffect(() => {
    engineRef.current?.refresh();
  }, [open, cardEffect, stagger, bounce, speed]);

  useIsomorphicLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    const measure = () => setNarrow(root.offsetWidth < NARROW);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Node && rootRef.current?.contains(target)) return;
      setOpenRef.current(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpenRef.current(false);
      menuRef.current?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  useEffect(() => () => window.clearTimeout(leaveRef.current), []);

  useIsomorphicLayoutEffect(() => {
    const panel = panelRef.current;
    const bar = barRef.current;
    if (!panel || !bar || !introRef.current) return;
    introRef.current = false;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const width = panel.offsetWidth;
    const height = panel.offsetHeight;
    const radius = parseFloat(getComputedStyle(panel).borderTopLeftRadius) || 18;
    panel.animate(
      [
        {
          clipPath: `inset(0px ${Math.max(0, (width - height) / 2)}px round ${height / 2}px)`,
          opacity: 0,
        },
        { clipPath: `inset(0px 0px round ${radius}px)`, opacity: 1 },
      ],
      { duration: 820, easing: EASE_OUT, fill: 'backwards' }
    );
    Array.from(bar.children).forEach((child, index) => {
      child.animate(
        [
          { opacity: 0, transform: 'translateY(8px)' },
          { opacity: 1, transform: 'translateY(0)' },
        ],
        { duration: 560, delay: 220 + index * 70, easing: EASE_OUT, fill: 'backwards' }
      );
    });
  }, []);

  const hover = openOn === 'hover';

  const onPointerEnter = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!hover || event.pointerType === 'touch') return;
    window.clearTimeout(leaveRef.current);
    setOpen(true);
  };

  const onPointerLeave = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!hover || event.pointerType === 'touch') return;
    window.clearTimeout(leaveRef.current);
    leaveRef.current = window.setTimeout(() => setOpenRef.current(false), 160);
  };

  const anchor = (
    target: { href?: string; onClick?: (event: React.MouseEvent<HTMLElement>) => void },
    props: {
      className?: string;
      tabIndex?: number;
      'aria-label'?: string;
      onClick?: React.MouseEventHandler<HTMLElement>;
    },
    children: React.ReactNode
  ) => {
    if (!target.href) {
      return (
        <button type="button" {...props}>
          {children}
        </button>
      );
    }
    return (
      <LinkComponent href={target.href} {...props}>
        {children}
      </LinkComponent>
    );
  };

  const ctaButton = (target: CardNavCta, wide: boolean) =>
    anchor(
      target,
      {
        className: wide ? CTA_WIDE : CTA,
        tabIndex: wide && !open ? -1 : undefined,
        onClick: (event) => {
          target.onClick?.(event);
          if (wide) setOpen(false);
        },
      },
      target.label
    );

  const menuButton = (
    <button
      ref={menuRef}
      type="button"
      className={MENU}
      data-icon-only={menuLabel ? undefined : ''}
      aria-expanded={open}
      aria-controls={contentId}
      aria-label={menuLabel ? undefined : open ? 'Close menu' : 'Open menu'}
      onClick={() => setOpen(!open)}
    >
      <span className={BURGER} aria-hidden="true">
        <span className={LINE_TOP} />
        <span className={LINE_BOTTOM} />
      </span>
      {menuLabel && (
        <span className={MENU_LABEL}>
          <span className={WORD_OPEN} aria-hidden={open}>
            Menu
          </span>
          <span className={WORD_CLOSE} aria-hidden={!open}>
            Close
          </span>
        </span>
      )}
    </button>
  );

  return (
    <div
      ref={rootRef}
      className={[ROOT, className].filter(Boolean).join(' ')}
      data-open={open ? '' : undefined}
      data-shown={shown || open ? '' : undefined}
      data-narrow={narrow ? '' : undefined}
      style={{ ...(vars as unknown as React.CSSProperties), ...style }}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
    >
      <nav ref={panelRef} className={PANEL} aria-label={ariaLabel}>
        <div ref={barRef} className={BAR}>
          <div className={LEFT}>
            {!narrow && menuButton}
            {leftSlot}
          </div>

          {logo && (
            <LinkComponent href={logoHref} className={LOGO} aria-label={logoAlt}>
              {typeof logo === 'string' ? <img src={logo} alt="" draggable={false} /> : logo}
            </LinkComponent>
          )}

          <div className={RIGHT}>
            {rightSlot}
            {cta && !narrow && ctaButton(cta, false)}
            {narrow && menuButton}
          </div>
        </div>

        <div ref={contentRef} id={contentId} className={CONTENT} aria-hidden={!open}>
          {drawerHeader}
          <div className={CARDS}>
            {items.map((item, index) => (
              <div
                key={`${item.label}-${index}`}
                ref={(element) => {
                  cardRefs.current[index] = element;
                }}
                className={CARD}
                data-tinted={item.bgColor ? '' : undefined}
                style={
                  item.bgColor ? { background: item.bgColor, color: item.textColor } : undefined
                }
              >
                <div className={CARD_HEAD}>
                  <span className={LABEL}>{item.label}</span>
                  {item.description && <p className={DESCRIPTION}>{item.description}</p>}
                </div>
                <ul className={LINKS}>
                  {(item.links ?? []).map((link, linkIndex) => (
                    <li key={`${link.label}-${linkIndex}`}>
                      {anchor(
                        link,
                        {
                          className: LINK,
                          'aria-label': link.ariaLabel,
                          tabIndex: open ? undefined : -1,
                          onClick: (event) => {
                            link.onClick?.(event);
                            onLinkClick?.(link, item, event);
                            setOpen(false);
                          },
                        },
                        <>
                          <span className={ARROW} aria-hidden="true">
                            <HugeiconsIcon
                              className={ARROW_OUT}
                              icon={ArrowUpRight01Icon}
                              size={14}
                              strokeWidth={2}
                            />
                            <HugeiconsIcon
                              className={ARROW_IN}
                              icon={ArrowUpRight01Icon}
                              size={14}
                              strokeWidth={2}
                            />
                          </span>
                          {link.label}
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          {cta && narrow && (
            <div
              ref={(element) => {
                cardRefs.current[items.length] = element;
              }}
            >
              {ctaButton(cta, true)}
            </div>
          )}
        </div>
        <span className={RIM} />
      </nav>
    </div>
  );
}

import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from 'motion/react';
import {
  ArrowRight,
  ChevronDown,
  Compass,
  Globe2,
  Layers,
  Lock,
  MessageSquareText,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { isSupabaseConfigured } from '../../integrations/supabase/client';
import { listCommunities } from '../../services/community.service';
import { Badge, Button, Card } from '../../components/ui/primitives';
import { BrandLogo } from '../../components/ui/BrandLogo';
import FluxLines from '../../components/ui/FluxLines';
import TechText from '../../components/ui/TechText';
import { ThemeToggle } from '../../components/ui/ThemeToggle';
import CardNav, { CardNavItem, CardNavRouterLink } from '../../components/ui/CardNav';

type PreviewTab = 'overview' | 'communities' | 'matching' | 'discussions';

const TOPIC_REALMS = [
  'Mythology & Epics',
  'Quantum Physics',
  'Artificial Intelligence',
  'Neuroscience',
  'Stoic Philosophy',
  'Indian History',
  'World Cinema',
  'Anime & Manga',
  'Creative Writing',
  'Architecture',
  'Chess & Strategy',
  'Sustainability',
];

const PREVIEW_PROMPTS = [
  {
    id: 'cosmos',
    question: 'Who around the world discusses backyard astronomy & orbital mechanics?',
    answer:
      'Space & The Unknown brings together stargazers, physics students, and amateur astronomers across time zones comparing optical telescope setups, exoplanet light curves, and orbital math.',
    highlights: [
      { label: 'Space & The Unknown', meta: '# orbital-math • Calm reading & gear notes' },
      { label: 'Transparent peer score', meta: '94% overlap across interests, languages & region' },
    ],
  },
  {
    id: 'myth',
    question: 'Where can I compare Indian, Greek, Japanese, and Norse mythology without surface-level memes?',
    answer:
      'Mythology & Folklore explores world epics, ancient pantheons, and comparative symbolism alongside 85+ curated topic realms and 4,500+ OpenAlex research subjects.',
    highlights: [
      { label: 'Mythology & Folklore', meta: 'Multilingual • Primary sources welcome' },
      { label: 'Click-to-verify links', meta: 'Wikipedia & research links right in threads' },
    ],
  },
  {
    id: 'scoring',
    question: 'How does oneUPONzero match people without swiping?',
    answer:
      'Compatibility is symmetric and transparent: 60% shared interests, 25% conversation topics, 10% shared languages, and 5% optional regional proximity—normalized gracefully across countries and languages.',
    highlights: [
      { label: 'Curiosity over appearance', meta: 'Zero swiping, zero vanity rankings' },
      { label: 'Safety built in', meta: 'Row-level security, blocking & moderation tools' },
    ],
  },
];

const FAQ_ITEMS = [
  {
    q: 'Is oneUPONzero really free?',
    a: 'Yes. oneUPONzero is 100% free with no subscriptions, no paywalls, and no ad-driven feeds.',
  },
  {
    q: 'Is this a dating app?',
    a: 'No. There is zero swiping and zero appearance-based matching. Connections are built purely around shared interests, conversation topics, and languages.',
  },
  {
    q: 'How does matching work?',
    a: 'Our PostgreSQL matching engine scores compatibility symmetrically: 60% shared interests, 25% conversation topics ("What can you talk about for hours?"), 10% language match, and 5% optional city/region proximity.',
  },
  {
    q: 'Which languages and countries are supported?',
    a: 'Everyone worldwide is welcome. You can choose from dozens of global languages or add any custom language during onboarding and in settings, and connect across any country.',
  },
];

function Reveal({
  children,
  delay = 0,
  className = '',
}: {
  children: React.ReactNode;
  delay?: number;
  className?: string;
}) {
  const prefersReduced = useReducedMotion();
  if (prefersReduced) return <div className={className}>{children}</div>;
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.4, delay, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

function ResponsiveHeroLogo({ isLight }: { isLight: boolean }) {
  const prefersReduced = useReducedMotion();
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);

  const springX = useSpring(pointerX, { stiffness: 220, damping: 20, mass: 0.5 });
  const springY = useSpring(pointerY, { stiffness: 220, damping: 20, mass: 0.5 });

  const rotateY = useTransform(springX, [-0.5, 0.5], [-10, 10]);
  const rotateX = useTransform(springY, [-0.5, 0.5], [10, -10]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (prefersReduced || e.pointerType === 'touch') return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    pointerX.set((e.clientX - rect.left) / rect.width - 0.5);
    pointerY.set((e.clientY - rect.top) / rect.height - 0.5);
  };

  const resetPointer = () => {
    pointerX.set(0);
    pointerY.set(0);
  };

  return (
    <div
      style={{ perspective: 900 }}
      className="relative my-1 w-full flex items-center justify-center px-2"
    >
      <motion.div
        initial={prefersReduced ? false : { opacity: 0, scale: 0.94, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        whileHover={prefersReduced ? undefined : { scale: 1.04 }}
        whileTap={prefersReduced ? undefined : { scale: 0.97 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        style={prefersReduced ? undefined : { rotateX, rotateY, transformStyle: 'preserve-3d' }}
        onPointerMove={handlePointerMove}
        onPointerLeave={resetPointer}
        onPointerCancel={resetPointer}
        className="group relative flex items-center justify-center cursor-pointer touch-manipulation"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-4 rounded-full bg-gradient-to-tr from-[#FB7185]/18 via-[#EF4444]/16 to-[#991B1B]/20 opacity-60 blur-2xl transition-opacity duration-300 group-hover:opacity-100"
        />
        <img
          src={isLight ? '/images/hero-logo-light.png' : '/images/hero-logo.png'}
          alt="oneUPONzero — Find your kind of curious"
          width={isLight ? 993 : 991}
          height={isLight ? 1019 : 1011}
          draggable={false}
          className="relative w-[clamp(11.5rem,38vw,21rem)] max-w-full h-auto aspect-[991/1011] object-contain select-none transition-[filter] duration-300 drop-shadow-[0_4px_14px_rgba(18,10,13,0.18)] group-hover:drop-shadow-[0_10px_24px_rgba(220,38,38,0.28)] dark:drop-shadow-[0_12px_34px_rgba(239,68,68,0.22)] dark:group-hover:drop-shadow-[0_16px_46px_rgba(239,68,68,0.4)]"
        />
      </motion.div>
    </div>
  );
}

export function LandingAtmosPage() {
  const { user, isConfigured } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const isLight = theme === 'light';
  const [previewTab, setPreviewTab] = useState<PreviewTab>('overview');
  const [activePromptIdx, setActivePromptIdx] = useState(0);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const navItems: CardNavItem[] = [
    {
      label: 'Platform',
      description: 'Calm, chronological interest rooms built for depth.',
      links: [
        { label: 'Features', href: '#features' },
        { label: 'How it works', href: '/how-it-works' },
        { label: 'FAQ', href: '#faq' },
      ],
    },
    {
      label: 'Communities',
      description: 'Connect across astrophysics, philosophy, literature, and AI.',
      links: [
        { label: 'Explore communities', href: '/communities' },
        { label: 'About us', href: '/about' },
        { label: 'Help & safety', href: '/help' },
      ],
    },
    {
      label: 'Account',
      description: 'Start exploring or adjust theme preferences.',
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

  const { data: communities = [] } = useQuery({
    queryKey: ['public-landing-communities'],
    queryFn: () => listCommunities(),
    enabled: Boolean(isConfigured && isSupabaseConfigured),
  });

  const activePrompt = PREVIEW_PROMPTS[activePromptIdx];

  return (
    <div className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--ink-primary)] relative overflow-x-hidden atmos-grid-bg">
      {!isConfigured && (
        <div className="relative z-40 bg-[var(--accent-soft)] border-b border-[var(--accent)]/25 px-4 py-2 text-center font-mono text-[12px]">
          Supabase not configured — add <code className="text-[var(--accent)]">VITE_SUPABASE_URL</code> &amp;{' '}
          <code className="text-[var(--accent)]">VITE_SUPABASE_ANON_KEY</code> to <code className="text-[var(--accent)]">.env</code>.
        </div>
      )}

      {/* Floating CardNav Header */}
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

      <main className="relative z-10">
        {/* Editorial Hero with Interactive FluxLines */}
        <section className="relative overflow-hidden">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0">
            <FluxLines
              colors={isLight ? ['#DC2626', '#E11D48', '#991B1B'] : ['#FB7185', '#EF4444', '#B91C1C']}
              lightMode={isLight}
              glow={isLight ? 1.35 : 1.75}
              rimWidth={0.2}
              lineWidth={1}
              shimmer={1.6}
              speed={0.42}
              scale={1.7}
              opacity={isLight ? 0.34 : 0.44}
              flowDirection="down"
              mouseInteraction
              clickSwirl
            />
            <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-[var(--bg-canvas)] to-transparent" />
          </div>

          <div className="relative z-10 max-w-[1200px] mx-auto px-4 lg:px-6 pt-10 pb-16 lg:pt-14 lg:pb-24 flex flex-col items-center gap-12">
          <div className="max-w-3xl mx-auto flex flex-col items-center text-center gap-6">
            <Badge variant="primary" className="w-fit px-3.5 py-1">
              Global • Multilingual Interest Network
            </Badge>

            {/* Centered Responsive Transparent Brand Logo */}
            <ResponsiveHeroLogo isLight={isLight} />

            <div className="w-full flex flex-col items-center">
              <h1 className="sr-only">Find people you can talk to for hours.</h1>
              <div className="w-full h-[64px] sm:h-[82px] lg:h-[94px] text-[var(--ink-primary)]">
                <TechText
                  text="Find people you can"
                  fontFamily="'Space Grotesk', sans-serif"
                  fontWeight={600}
                  fontSize={62}
                  letterSpacing={-0.03}
                  color="currentColor"
                  accentColor={isLight ? '#DC2626' : '#EF4444'}
                  reveal="letter"
                  dashLength={4}
                  dashGap={2}
                  specks={15}
                  intro="none"
                  introDuration={2}
                  clickKick
                  guides={false}
                />
              </div>
              <div className="w-full h-[64px] sm:h-[82px] lg:h-[94px] -mt-2 sm:-mt-3 text-[var(--accent)]">
                <TechText
                  text="talk to for hours."
                  fontFamily="'Space Grotesk', sans-serif"
                  fontWeight={600}
                  fontSize={62}
                  letterSpacing={-0.03}
                  color="currentColor"
                  accentColor={isLight ? '#991B1B' : '#FB7185'}
                  reveal="letter"
                  dashLength={4}
                  dashGap={2}
                  specks={15}
                  intro="none"
                  introDuration={2}
                  clickKick
                  guides={false}
                />
              </div>
            </div>

            <p className="text-[17px] leading-relaxed text-[var(--ink-muted)] max-w-2xl text-pretty">
              oneUPONzero connects thoughtful students and young builders through{' '}
              <span className="text-[var(--ink-primary)] font-medium">85+ curated topics</span>,
              the 4,500+ OpenAlex subject index, calm niche communities, and real-time text threads—never
              swipe decks or noisy feeds.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <Link to={user ? '/discover' : '/signup'}>
                <Button size="lg">
                  <Compass className="w-4 h-4" />
                  <span>{user ? 'Open Discover' : 'Create free profile'}</span>
                </Button>
              </Link>
              <Link to="/communities">
                <Button variant="secondary" size="lg">
                  <span>Browse communities</span>
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
            </div>

            {/* Topic Realms Strip */}
            <div className="flex flex-wrap items-center justify-center gap-1.5 pt-2">
              {TOPIC_REALMS.map((realm) => (
                <span
                  key={realm}
                  className="px-2.5 py-1 rounded-full text-[11.5px] font-medium bg-[var(--bg-card)] border border-[var(--border-hairline)] text-[var(--ink-muted)]"
                >
                  {realm}
                </span>
              ))}
            </div>
          </div>

          {/* Interactive Workspace Preview Card */}
          <Reveal className="w-full">
            <Card className="overflow-hidden shadow-[0_24px_60px_rgba(15,23,42,0.08)] dark:shadow-[0_32px_80px_rgba(0,0,0,0.55)]">
              <div className="px-4 py-3 border-b border-[var(--border-hairline)] bg-[var(--bg-elevated)]/70 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-[12px] font-mono text-[var(--ink-muted)]">
                  <BrandLogo size="sm" className="w-5 h-5" />
                  <span>oneUPONzero workspace</span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {(
                    [
                      { id: 'overview', label: 'Overview' },
                      { id: 'communities', label: 'Circles' },
                      { id: 'matching', label: 'Match Math' },
                      { id: 'discussions', label: 'Threads' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setPreviewTab(item.id)}
                      className={`px-3 py-1 rounded-lg text-[12px] font-medium transition-colors ${
                        previewTab === item.id
                          ? 'bg-[var(--bg-card)] text-[var(--ink-primary)] border border-[var(--border-hairline)] shadow-sm'
                          : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-6 sm:p-8 min-h-[290px] flex flex-col justify-between">
                <AnimatePresence mode="wait">
                  {previewTab === 'overview' && (
                    <motion.div
                      key="overview"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.18 }}
                      className="flex flex-col gap-6"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h2 className="font-headline text-[20px] font-semibold text-[var(--ink-primary)]">
                            Built for curious minds, not algorithms
                          </h2>
                          <p className="text-[14px] text-[var(--ink-muted)] mt-0.5">
                            Chronological threads, nested replies, and transparent compatibility.
                          </p>
                        </div>
                        <Badge variant="success">Live Supabase Sync</Badge>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {[
                          { label: 'Communities', value: String(communities.length || 13) },
                          { label: 'Curated Topics', value: '85+' },
                          { label: 'OpenAlex Index', value: '4,500+' },
                          { label: 'Ads / Swiping', value: '0%' },
                        ].map((stat) => (
                          <div
                            key={stat.label}
                            className="rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] p-4"
                          >
                            <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                              {stat.label}
                            </p>
                            <p className="font-display text-[26px] font-semibold text-[var(--ink-primary)] mt-1 tabular-nums">
                              {stat.value}
                            </p>
                          </div>
                        ))}
                      </div>
                    </motion.div>
                  )}

                  {previewTab === 'communities' && (
                    <motion.div
                      key="communities"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.18 }}
                      className="grid grid-cols-1 sm:grid-cols-2 gap-3"
                    >
                      {(communities.length > 0
                        ? communities.slice(0, 4)
                        : [
                            { id: '1', name: 'Space & The Unknown', category: 'Space', languages: 'English · Multilingual', member_count: 18 },
                            { id: '2', name: 'Mythology & Folklore', category: 'Mythology', languages: 'Multilingual', member_count: 14 },
                            { id: '3', name: 'AI Explorers', category: 'AI', languages: 'English · Multilingual', member_count: 22 },
                            { id: '4', name: 'Philosophy Corner', category: 'Philosophy', languages: 'Multilingual', member_count: 15 },
                          ]
                      ).map((c) => (
                        <div
                          key={c.id}
                          className="rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] p-4 flex flex-col justify-between gap-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-semibold text-[15px] text-[var(--ink-primary)]">{c.name}</p>
                            <Badge>{c.category}</Badge>
                          </div>
                          <p className="font-mono text-[11px] text-[var(--ink-muted)]">
                            {c.languages} • {c.member_count} members
                          </p>
                        </div>
                      ))}
                    </motion.div>
                  )}

                  {previewTab === 'matching' && (
                    <motion.div
                      key="matching"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.18 }}
                      className="grid grid-cols-2 sm:grid-cols-4 gap-3"
                    >
                      {[
                        { pct: '60%', label: 'Shared interests', desc: 'Symmetric overlap' },
                        { pct: '25%', label: 'Talk topics', desc: 'What you love' },
                        { pct: '10%', label: 'Languages', desc: 'Any shared language' },
                        { pct: '5%', label: 'Location', desc: 'City or country' },
                      ].map((w) => (
                        <div
                          key={w.label}
                          className="rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] p-4"
                        >
                          <p className="font-display text-[26px] font-semibold text-[var(--accent)]">
                            {w.pct}
                          </p>
                          <p className="text-[13px] font-semibold text-[var(--ink-primary)] mt-1">
                            {w.label}
                          </p>
                          <p className="text-[12px] text-[var(--ink-muted)] mt-0.5">{w.desc}</p>
                        </div>
                      ))}
                    </motion.div>
                  )}

                  {previewTab === 'discussions' && (
                    <motion.div
                      key="discussions"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.18 }}
                      className="rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] p-5 flex flex-col gap-2.5"
                    >
                      <span className="font-mono text-[11px] text-[var(--accent)]">
                        AI EXPLORERS • # LOW-RESOURCE-NLP
                      </span>
                      <h3 className="text-[17px] font-semibold text-[var(--ink-primary)]">
                        Can small, community-curated datasets outperform web-scale scraping for multilingual NLP?
                      </h3>
                      <p className="text-[14px] text-[var(--ink-muted)] leading-relaxed">
                        Threaded replies update live in real time, shared URLs become clickable references, and conversations stay chronological without viral ranking tricks.
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </Card>
          </Reveal>
          </div>
        </section>

        {/* Bento Feature Strip */}
        <section id="features" className="max-w-[1200px] mx-auto px-4 lg:px-6 py-16 border-t border-[var(--border-hairline)]">
          <Reveal className="max-w-xl mb-10">
            <p className="font-mono text-[11px] uppercase tracking-widest text-[var(--accent)] mb-2">
              Architecture &amp; Craft
            </p>
            <h2 className="font-headline text-[30px] sm:text-[34px] leading-tight font-semibold text-[var(--ink-primary)]">
              Quiet spaces engineered for long-form curiosity.
            </h2>
          </Reveal>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                icon: Layers,
                title: '85+ Curated Realms',
                body: 'Explore everything from Mythology and Literature to Quantum Physics and Systems Design—plus 4,500+ OpenAlex topics.',
              },
              {
                icon: Sparkles,
                title: 'Symmetric Matching',
                body: 'Weighted compatibility (60/25/10/5) connects minds over curiosity and language, never photos or swipe tricks.',
              },
              {
                icon: MessageSquareText,
                title: 'Threaded Depth',
                body: 'Chronological discussions, nested replies up to 3 levels, live Realtime popups, and automatic clickable references.',
              },
              {
                icon: ShieldCheck,
                title: 'RLS Safety Built In',
                body: 'Private emails stay hidden, blocked users disappear everywhere, and reports go directly to community moderators.',
              },
            ].map((item, idx) => {
              const IconComp = item.icon;
              return (
                <Reveal key={item.title} delay={idx * 0.05}>
                  <Card className="h-full p-5 flex flex-col gap-3">
                    <span className="w-9 h-9 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent)]/25 text-[var(--accent)] flex items-center justify-center">
                      <IconComp className="w-4 h-4" />
                    </span>
                    <h3 className="text-[16px] font-semibold text-[var(--ink-primary)]">
                      {item.title}
                    </h3>
                    <p className="text-[13.5px] leading-relaxed text-[var(--ink-muted)]">
                      {item.body}
                    </p>
                  </Card>
                </Reveal>
              );
            })}
          </div>
        </section>

        {/* Interactive Discovery Q&A */}
        <section className="max-w-[1200px] mx-auto px-4 lg:px-6 py-16 border-t border-[var(--border-hairline)]">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <Reveal className="lg:col-span-5 flex flex-col gap-4">
              <p className="font-mono text-[11px] uppercase tracking-widest text-[var(--accent)]">
                Explore Use Cases
              </p>
              <h2 className="font-headline text-[28px] sm:text-[32px] leading-tight font-semibold text-[var(--ink-primary)]">
                Find people you actually want to talk to.
              </h2>
              <div className="flex flex-col gap-2 pt-2">
                {PREVIEW_PROMPTS.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActivePromptIdx(idx)}
                    className={`text-left px-4 py-3 rounded-xl border text-[13.5px] font-medium transition-all ${
                      activePromptIdx === idx
                        ? 'bg-[var(--bg-card)] border-[var(--accent)]/45 text-[var(--ink-primary)] shadow-sm'
                        : 'bg-[var(--bg-elevated)]/60 border-[var(--border-hairline)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {item.question}
                  </button>
                ))}
              </div>
            </Reveal>

            <Reveal delay={0.08} className="lg:col-span-7">
              <Card className="p-6 flex flex-col gap-5">
                <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-3">
                  <span className="font-mono text-[11px] text-[var(--accent)]">
                    CURIOSITY MATCH PREVIEW
                  </span>
                  <Badge variant="success">Live</Badge>
                </div>

                <AnimatePresence mode="wait">
                  <motion.div
                    key={activePrompt.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.18 }}
                    className="flex flex-col gap-4"
                  >
                    <p className="text-[17px] font-semibold text-[var(--ink-primary)]">
                      {activePrompt.question}
                    </p>
                    <p className="text-[14.5px] leading-relaxed text-[var(--ink-muted)]">
                      {activePrompt.answer}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      {activePrompt.highlights.map((h) => (
                        <div
                          key={h.label}
                          className="rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] p-3.5"
                        >
                          <p className="text-[13px] font-semibold text-[var(--ink-primary)]">
                            {h.label}
                          </p>
                          <p className="font-mono text-[11px] text-[var(--ink-muted)] mt-1">
                            {h.meta}
                          </p>
                        </div>
                      ))}
                    </div>
                  </motion.div>
                </AnimatePresence>
              </Card>
            </Reveal>
          </div>
        </section>

        {/* Global + Multilingual Strip */}
        <section className="max-w-[1200px] mx-auto px-4 lg:px-6 py-12 border-t border-[var(--border-hairline)]">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Card className="p-5 flex items-start gap-3">
              <Globe2 className="w-5 h-5 text-[var(--accent)] shrink-0 mt-0.5" />
              <div>
                <p className="text-[14px] font-semibold text-[var(--ink-primary)]">
                  Built Without Borders
                </p>
                <p className="text-[13px] text-[var(--ink-muted)] mt-1">
                  Open to curious students, researchers, and builders across every country and time zone.
                </p>
              </div>
            </Card>
            <Card className="p-5 flex items-start gap-3">
              <Users className="w-5 h-5 text-[var(--accent)] shrink-0 mt-0.5" />
              <div>
                <p className="text-[14px] font-semibold text-[var(--ink-primary)]">
                  Multilingual by Design
                </p>
                <p className="text-[13px] text-[var(--ink-muted)] mt-1">
                  Pick any languages you think and converse best in—and match with peers who share them.
                </p>
              </div>
            </Card>
            <Card className="p-5 flex items-start gap-3">
              <Lock className="w-5 h-5 text-[var(--accent)] shrink-0 mt-0.5" />
              <div>
                <p className="text-[14px] font-semibold text-[var(--ink-primary)]">
                  Calm &amp; Ad-Free Forever
                </p>
                <p className="text-[13px] text-[var(--ink-muted)] mt-1">
                  No paywalls, no influencer vanity metrics, and strict RLS privacy controls.
                </p>
              </div>
            </Card>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="max-w-[820px] mx-auto px-4 lg:px-6 py-16 border-t border-[var(--border-hairline)]">
          <div className="text-center mb-8">
            <h2 className="font-headline text-[28px] font-semibold text-[var(--ink-primary)]">
              Frequently asked questions
            </h2>
          </div>

          <div className="flex flex-col gap-2.5">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <Card key={item.q} className="overflow-hidden">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left"
                  >
                    <span className="text-[14.5px] font-semibold text-[var(--ink-primary)]">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-[var(--accent)] shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.18 }}
                        className="overflow-hidden"
                      >
                        <p className="px-5 pb-4 text-[13.5px] leading-relaxed text-[var(--ink-muted)] border-t border-[var(--border-hairline)] pt-3">
                          {item.a}
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </Card>
              );
            })}
          </div>
        </section>

        {/* Final CTA */}
        <section className="max-w-[1200px] mx-auto px-4 lg:px-6 pb-20">
          <Card className="p-8 md:p-12 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 bg-gradient-to-br from-[var(--accent-soft)] via-[var(--bg-card)] to-[var(--bg-card)]">
            <div className="max-w-xl">
              <h2 className="font-headline text-[28px] sm:text-[32px] font-semibold text-[var(--ink-primary)]">
                Start exploring your kind of curious today.
              </h2>
              <p className="text-[14.5px] text-[var(--ink-muted)] mt-2">
                Free forever. Connect with thoughtful people across languages, disciplines, and borders.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <Link to="/signup">
                <Button size="lg">Create free account</Button>
              </Link>
              <Link to="/login">
                <Button variant="secondary" size="lg">
                  Log in
                </Button>
              </Link>
            </div>
          </Card>
        </section>
      </main>

      <footer className="border-t border-[var(--border-hairline)] bg-[var(--bg-card)]">
        <div className="max-w-[1200px] mx-auto px-4 lg:px-6 py-10 grid grid-cols-2 md:grid-cols-4 gap-8">
          <div className="col-span-2 md:col-span-1 flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <BrandLogo size="sm" />
              <span className="font-display font-semibold text-[16px] text-[var(--ink-primary)]">
                oneUPONzero
              </span>
            </div>
            <p className="text-[13px] text-[var(--ink-muted)]">
              Find your kind of curious. Built for meaningful text conversations.
            </p>
          </div>

          <div className="flex flex-col gap-2 text-[13px] text-[var(--ink-muted)]">
            <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--accent)]">Explore</p>
            <Link to="/" className="hover:text-[var(--ink-primary)]">Home</Link>
            <Link to="/communities" className="hover:text-[var(--ink-primary)]">Communities</Link>
            <Link to="/how-it-works" className="hover:text-[var(--ink-primary)]">How it works</Link>
            <Link to="/about" className="hover:text-[var(--ink-primary)]">About</Link>
          </div>

          <div className="flex flex-col gap-2 text-[13px] text-[var(--ink-muted)]">
            <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--accent)]">Account</p>
            <Link to="/signup" className="hover:text-[var(--ink-primary)]">Create account</Link>
            <Link to="/login" className="hover:text-[var(--ink-primary)]">Log in</Link>
            <Link to="/discover" className="hover:text-[var(--ink-primary)]">Discover</Link>
          </div>

          <div className="flex flex-col gap-2 text-[13px] text-[var(--ink-muted)]">
            <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--accent)]">Support</p>
            <Link to="/help" className="hover:text-[var(--ink-primary)]">Help &amp; FAQ</Link>
            <Link to="/privacy" className="hover:text-[var(--ink-primary)]">Privacy &amp; Terms</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

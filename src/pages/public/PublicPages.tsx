import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Brain,
  ChevronDown,
  Compass,
  HelpCircle,
  MessageSquareText,
  ShieldCheck,
  Sparkles,
  UserPlus,
  UserSearch,
  Users,
} from 'lucide-react';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { Button, Card, PageHero } from '../../components/ui/primitives';

export function AboutPage() {
  return (
    <PublicLayout>
      <div className="max-w-5xl mx-auto px-4 lg:px-6 py-12 flex flex-col gap-8">
        <PageHero
          eyebrow="OUR MISSION"
          icon={<Sparkles className="w-3.5 h-3.5" />}
          title="Built for the curious ones who felt out of place."
          description="oneUPONzero exists for a simple reason: thoughtful students, builders, and lifelong learners around the world often have nobody nearby who wants to talk about astrophysics, world literature, systems thinking, or philosophy for hours."
        />

        <section className="grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch">
          <Card interactive className="h-full p-6 flex flex-col gap-3">
            <span className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent)] flex items-center justify-center">
              <Brain className="w-5 h-5" />
            </span>
            <h2 className="font-display text-[20px] font-semibold text-[var(--ink-primary)]">
              Why oneUPONzero exists
            </h2>
            <p className="text-[14.5px] leading-relaxed text-[var(--ink-muted)] text-pretty">
              Conventional social platforms reward outrage, selfies, and viral brevity. We built a
              calm, ad-free sanctuary where shared intellectual curiosity is the only currency.
            </p>
          </Card>

          <Card interactive className="h-full p-6 flex flex-col gap-3">
            <span className="w-10 h-10 rounded-xl bg-[#E11D48]/12 border border-[#E11D48]/25 text-[#E11D48] flex items-center justify-center">
              <Users className="w-5 h-5" />
            </span>
            <h2 className="font-display text-[20px] font-semibold text-[var(--ink-primary)]">
              Community-first philosophy
            </h2>
            <p className="text-[14.5px] leading-relaxed text-[var(--ink-muted)] text-pretty">
              No influencer hierarchies, no follower counts, and no algorithmic traps. Every room is
              shaped by its members across dozens of languages and borders.
            </p>
          </Card>
        </section>

        <Card className="overflow-hidden">
          <div className="h-[2px] bg-gradient-to-r from-[#FB7185] via-[#EF4444] to-[#991B1B]" />
          <div className="p-6 sm:p-8 flex flex-col gap-6">
            <h2 className="font-display text-[22px] font-semibold text-[var(--ink-primary)]">
              Platform values
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[
                {
                  num: '01 • IDENTITY',
                  title: 'Interests over appearance',
                  body: 'Profiles highlight what you can talk about for hours, not curated photos.',
                },
                {
                  num: '02 • CONVERSATION',
                  title: 'Depth over likes',
                  body: 'Threaded discussions encourage thoughtful replies rather than quick reactions.',
                },
                {
                  num: '03 • ACCESS',
                  title: 'Always free',
                  body: 'Zero paywalls, zero subscriptions, and zero ad-driven engagement loops.',
                },
              ].map((val) => (
                <div
                  key={val.num}
                  className="p-4 rounded-xl bg-[var(--bg-elevated)]/70 border border-[var(--border-hairline)] flex flex-col gap-2"
                >
                  <p className="font-mono text-[10.5px] text-[var(--accent)]">{val.num}</p>
                  <h3 className="font-display text-[17px] font-semibold text-[var(--ink-primary)]">
                    {val.title}
                  </h3>
                  <p className="text-[13.5px] leading-relaxed text-[var(--ink-muted)]">{val.body}</p>
                </div>
              ))}
            </div>
          </div>
        </Card>
      </div>
    </PublicLayout>
  );
}

const HOW_STEPS = [
  {
    icon: UserPlus,
    num: 'STEP 01',
    title: 'Create your profile',
    body: 'Sign up for free and tell us what you can talk about for hours, along with any languages you prefer conversing in.',
  },
  {
    icon: Sparkles,
    num: 'STEP 02',
    title: 'Select your interests',
    body: 'Choose from 85+ curated topics—or explore 4,500+ OpenAlex research subjects with Wikipedia references.',
  },
  {
    icon: UserSearch,
    num: 'STEP 03',
    title: 'Discover peers symmetrically',
    body: 'See peers from around the world ranked by transparent weighted interest, topic, language, and optional location compatibility.',
  },
  {
    icon: Users,
    num: 'STEP 04',
    title: 'Join focused communities',
    body: 'Step into moderated rooms with clear community guidelines and dedicated discussion channels.',
  },
  {
    icon: MessageSquareText,
    num: 'STEP 05',
    title: 'Start meaningful conversations',
    body: 'Publish threaded questions, exchange nested replies in real time, and build genuine connections.',
  },
];

export function HowItWorksPage() {
  return (
    <PublicLayout>
      <div className="max-w-5xl mx-auto px-4 lg:px-6 py-12 flex flex-col gap-8">
        <PageHero
          eyebrow="5 SIMPLE STEPS"
          icon={<Compass className="w-3.5 h-3.5" />}
          title="From quiet curiosity to real conversation."
          description="No algorithms to game, no swiping—just five intentional steps to find your intellectual circle."
          actions={
            <div className="flex flex-wrap gap-2">
              <Link to="/signup">
                <Button size="sm">Create free account</Button>
              </Link>
              <Link to="/communities">
                <Button size="sm" variant="secondary">
                  Explore circles
                </Button>
              </Link>
            </div>
          }
        />

        <section className="flex flex-col gap-4">
          {HOW_STEPS.map((step) => {
            const StepIcon = step.icon;
            return (
              <Card key={step.title} interactive className="p-5 sm:p-6 flex items-start gap-4 sm:gap-5">
                <span className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#EF4444]/15 to-[#991B1B]/20 border border-[var(--accent-border)] text-[var(--accent)] flex items-center justify-center shrink-0">
                  <StepIcon className="w-5 h-5" />
                </span>
                <div>
                  <p className="font-mono text-[10.5px] text-[var(--accent)]">{step.num}</p>
                  <h2 className="font-display text-[18px] font-semibold text-[var(--ink-primary)] mt-0.5">
                    {step.title}
                  </h2>
                  <p className="text-[14px] leading-relaxed text-[var(--ink-muted)] mt-1">
                    {step.body}
                  </p>
                </div>
              </Card>
            );
          })}
        </section>
      </div>
    </PublicLayout>
  );
}

const HELP_FAQ_ITEMS = [
  {
    q: 'Is oneUPONzero really free?',
    a: 'Yes. oneUPONzero is 100% free with no subscriptions, no paywalls, and no ad-driven feeds.',
  },
  {
    q: 'Is this a dating app?',
    a: 'No. There is no swiping or appearance-based matching. Connections are scored purely on shared interests, conversation topics, languages, and location relevance.',
  },
  {
    q: 'Which languages and regions are supported?',
    a: 'oneUPONzero is open worldwide with no regional lock. Choose from 20+ global languages or add any custom language in onboarding and settings.',
  },
  {
    q: 'Can I add niche topics outside the default list?',
    a: 'Yes. Both Onboarding and Settings include our OpenAlex / Custom topic explorer spanning 4,500+ subjects with Wikipedia links.',
  },
];

export function HelpFaqPage() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  return (
    <PublicLayout>
      <div className="max-w-3xl mx-auto px-4 lg:px-6 py-12 flex flex-col gap-6 w-full">
        <PageHero
          eyebrow="SUPPORT"
          icon={<HelpCircle className="w-3.5 h-3.5" />}
          title="Help & FAQ"
          description="Common questions about oneUPONzero, symmetric matching, and safety."
        />

        <div className="flex flex-col gap-3">
          {HELP_FAQ_ITEMS.map((item, idx) => {
            const isOpen = openIdx === idx;
            return (
              <Card key={item.q} className="overflow-hidden">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenIdx(isOpen ? null : idx)}
                  className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-[var(--bg-elevated)]/40 transition-colors"
                >
                  <span className="font-display text-[15.5px] font-semibold text-[var(--ink-primary)]">
                    {item.q}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-[var(--accent)] shrink-0 transition-transform duration-200 ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <p className="px-5 pb-4 text-[14px] leading-relaxed text-[var(--ink-muted)] border-t border-[var(--border-hairline)] pt-3">
                    {item.a}
                  </p>
                )}
              </Card>
            );
          })}
        </div>
      </div>
    </PublicLayout>
  );
}

export function PrivacyTermsPage() {
  return (
    <PublicLayout>
      <div className="max-w-3xl mx-auto px-4 lg:px-6 py-12 flex flex-col gap-6">
        <PageHero
          eyebrow="LEGAL & PRIVACY"
          icon={<ShieldCheck className="w-3.5 h-3.5" />}
          title="Privacy Policy & Terms of Service"
          description="How we protect private credentials, enforce row-level security, and keep circles calm."
        />

        <Card className="p-6 flex flex-col gap-2.5">
          <h2 className="font-display text-[18px] font-semibold text-[var(--ink-primary)]">
            1. Your privacy comes first
          </h2>
          <p className="text-[14px] leading-relaxed text-[var(--ink-muted)] max-w-prose">
            Private email addresses remain strictly within authentication storage and are never
            exposed on public profiles. We never sell personal data or run third-party ad trackers.
          </p>
        </Card>

        <Card className="p-6 flex flex-col gap-2.5">
          <h2 className="font-display text-[18px] font-semibold text-[var(--ink-primary)]">
            2. Community conduct
          </h2>
          <p className="text-[14px] leading-relaxed text-[var(--ink-muted)] max-w-prose">
            Treat fellow members with intellectual generosity. Harassment, hate speech, threats, or
            spam results in moderation review and potential suspension or ban.
          </p>
        </Card>
      </div>
    </PublicLayout>
  );
}

export function NotFoundPage() {
  return (
    <main className="relative z-10 min-h-screen observatory-backdrop flex flex-col items-center justify-center px-4 text-center gap-5 overflow-hidden">
      <img
        src="/images/hero-logo.png"
        alt="oneUPONzero"
        className="w-28 h-auto object-contain opacity-90 drop-shadow-[0_2px_10px_rgba(18,10,13,0.28)] dark:drop-shadow-[0_10px_28px_rgba(239,68,68,0.25)]"
      />
      <p className="font-mono text-[11px] uppercase tracking-widest text-[var(--accent)]">
        ERROR 404 • OFF THE MAP
      </p>
      <h1 className="font-display text-[28px] sm:text-[36px] font-semibold text-[var(--ink-primary)]">
        This curiosity trail doesn&apos;t exist.
      </h1>
      <p className="text-[14.5px] text-[var(--ink-muted)] max-w-md">
        The discussion or community you were looking for may have moved or been archived.
      </p>
      <Link to="/discover">
        <Button size="lg">
          <Compass className="w-4 h-4" />
          <span>Return to Discover</span>
        </Button>
      </Link>
    </main>
  );
}

import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Compass, Flag, MessageSquarePlus, Search, ShieldCheck, Users } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { Community } from '../../types/database';
import { ModerationOutcomeError, UploadedMediaResult } from '../../lib/mediaModeration';
import { MediaAttachmentPicker, ModerationFeedbackBanner, ReportDialog } from '../../components/moderation/ModerationModals';
import { AppShell } from '../../components/layout/AppShell';
import { PublicLayout } from '../../components/layout/PublicLayout';
import {
  getCommunityById,
  joinCommunity,
  leaveCommunity,
  listCommunities,
  listCommunityMembers,
} from '../../services/community.service';
import { createDiscussion, listDiscussions } from '../../services/discussion.service';
import { DiscussionCard } from '../../components/discussions/DiscussionCard';
import { MentionTextarea } from '../../components/ui/MentionTextarea';
import SlingButton from '../../components/ui/SlingButton';
import { CarouselPreset, CircularCarousel } from '../../components/ui/CircularCarousel';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FilterChip,
  Modal,
  PageHero,
  SegmentedTabs,
  UserAvatar,
} from '../../components/ui/primitives';

const CATEGORY_GRADIENTS: Record<string, string> = {
  Space: 'from-rose-700/35 via-red-900/30 to-zinc-950/60',
  Psychology: 'from-red-600/30 via-rose-800/25 to-stone-950/60',
  Technology: 'from-red-700/35 via-rose-900/25 to-neutral-950/60',
  History: 'from-amber-700/30 via-red-800/25 to-stone-950/60',
  Philosophy: 'from-rose-800/35 via-red-950/30 to-zinc-950/60',
  Fitness: 'from-red-700/30 via-amber-800/20 to-neutral-950/60',
  'Artificial Intelligence': 'from-red-600/35 via-rose-700/25 to-zinc-950/60',
  Gaming: 'from-rose-600/35 via-red-800/25 to-neutral-950/60',
  Mythology: 'from-amber-600/30 via-red-700/30 to-zinc-950/60',
  Literature: 'from-rose-700/30 via-stone-800/25 to-neutral-950/60',
  Science: 'from-red-600/35 via-rose-900/25 to-zinc-950/60',
  Movies: 'from-rose-500/35 via-red-800/25 to-neutral-950/60',
  Economics: 'from-red-800/30 via-amber-900/25 to-stone-950/60',
};

function CommunityBanner({
  name,
  category,
  coverUrl,
  heightClass = 'h-24',
}: {
  name: string;
  category: string;
  coverUrl: string | null;
  heightClass?: string;
}) {
  if (coverUrl) {
    return (
      <img
        src={coverUrl}
        alt={`${name} cover`}
        className={`w-full ${heightClass} object-cover`}
      />
    );
  }
  const gradient =
    CATEGORY_GRADIENTS[category] ?? 'from-red-600/30 via-rose-800/25 to-zinc-950/55';
  return (
    <div
      className={`w-full ${heightClass} bg-gradient-to-br ${gradient} border-b border-[var(--border-hairline)] px-5 flex items-end justify-between pb-3 relative overflow-hidden`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-25"
        style={{
          backgroundImage:
            'radial-gradient(circle at 80% 25%, rgba(255,255,255,0.28), transparent 45%)',
        }}
      />
      <span className="relative font-mono text-[10px] uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-[var(--bg-card)]/90 backdrop-blur-sm border border-[var(--border-hairline)] text-[var(--ink-primary)]">
        {category}
      </span>
    </div>
  );
}

const CATEGORY_ACCENTS: Record<string, [string, string]> = {
  Space: ['#ef4444', '#7f1d1d'],
  Psychology: ['#f43f5e', '#881337'],
  Technology: ['#dc2626', '#450a0a'],
  History: ['#fb7185', '#991b1b'],
  Philosophy: ['#e11d48', '#4c0519'],
  Fitness: ['#ef4444', '#7c2d12'],
  'Artificial Intelligence': ['#f43f5e', '#991b1b'],
  Gaming: ['#e11d48', '#881337'],
  Mythology: ['#fb7185', '#7f1d1d'],
  Literature: ['#f43f5e', '#450a0a'],
  Science: ['#ef4444', '#7f1d1d'],
  Movies: ['#e11d48', '#9f1239'],
  Economics: ['#dc2626', '#7f1d1d'],
};

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

const COMMUNITY_STATIC_COVERS: Record<string, string> = {
  'psychology-lab': '/images/communities/psychology-lab.jpg',
  'psychology lab': '/images/communities/psychology-lab.jpg',
  'ai-explorers': '/images/communities/ai-explorers.jpg',
  'ai explorers': '/images/communities/ai-explorers.jpg',
  'history-unpacked': '/images/communities/history-unpacked.jpg',
  'history unpacked': '/images/communities/history-unpacked.jpg',
  'tech-after-hours': '/images/communities/tech-after-hours.jpg',
  'tech after hours': '/images/communities/tech-after-hours.jpg',
  'cinema-anime-and-music': '/images/communities/cinema-anime-music.jpg',
  'cinema, anime & music': '/images/communities/cinema-anime-music.jpg',
  'cinema, anime and music': '/images/communities/cinema-anime-music.jpg',
  'economics-and-builders': '/images/communities/economics-builders.jpg',
  'economics & builders': '/images/communities/economics-builders.jpg',
  'economics and builders': '/images/communities/economics-builders.jpg',
  'fitness-human-body': '/images/communities/fitness-human-body.jpg',
  'fitness & human body': '/images/communities/fitness-human-body.jpg',
  'fitness and human body': '/images/communities/fitness-human-body.jpg',
  'gaming-universe': '/images/communities/gaming-universe.jpg',
  'gaming universe': '/images/communities/gaming-universe.jpg',
  'literature-and-worldbuilding': '/images/communities/literature-worldbuilding.jpg',
  'literature-worldbuilding': '/images/communities/literature-worldbuilding.jpg',
  'literature & worldbuilding': '/images/communities/literature-worldbuilding.jpg',
  'literature and worldbuilding': '/images/communities/literature-worldbuilding.jpg',
  'literature and world building': '/images/communities/literature-worldbuilding.jpg',
  'mythology-and-folklore': '/images/communities/mythology-folklore.jpg',
  'mythology-folklore': '/images/communities/mythology-folklore.jpg',
  'mythology & folklore': '/images/communities/mythology-folklore.jpg',
  'mythology and folklore': '/images/communities/mythology-folklore.jpg',
  'science-and-physics-circle': '/images/communities/science-physics-circle.jpg',
  'science-physics-circle': '/images/communities/science-physics-circle.jpg',
  'science & physics circle': '/images/communities/science-physics-circle.jpg',
  'science and physics circle': '/images/communities/science-physics-circle.jpg',
  'space-and-the-unknown': '/images/communities/space-the-unknown.jpg',
  'space-the-unknown': '/images/communities/space-the-unknown.jpg',
  'space & the unknown': '/images/communities/space-the-unknown.jpg',
  'space and the unknown': '/images/communities/space-the-unknown.jpg',
  'philosophy-corner': '/images/communities/philosophy-corner.jpg',
  'philosophy corner': '/images/communities/philosophy-corner.jpg',
};

function resolveCommunityCover(community: Community): string | null {
  return (
    COMMUNITY_STATIC_COVERS[community.slug.toLowerCase()] ??
    COMMUNITY_STATIC_COVERS[community.name.toLowerCase()] ??
    community.banner_url ??
    community.cover_url ??
    null
  );
}

function buildCommunityArtworkUrl(community: Community): string {
  const uploaded = resolveCommunityCover(community);
  if (uploaded) return uploaded;

  const [c1, c2] = CATEGORY_ACCENTS[community.category] ?? ['#ef4444', '#7f1d1d'];
  const nameWords = community.name.trim().split(/\s+/);
  const line1 = escapeXml(nameWords.slice(0, 2).join(' '));
  const line2 = escapeXml(nameWords.slice(2).join(' '));
  const cat = escapeXml(community.category.toUpperCase());
  const members = escapeXml(`${community.member_count} MEMBERS`);
  const channels = escapeXml(`${community.channels.length} CHANNELS`);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="540" height="540" viewBox="0 0 540 540">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#13090d"/>
        <stop offset="55%" stop-color="#09070a"/>
        <stop offset="100%" stop-color="#050406"/>
      </linearGradient>
      <radialGradient id="orb" cx="76%" cy="22%" r="65%">
        <stop offset="0%" stop-color="${c1}" stop-opacity="0.45"/>
        <stop offset="55%" stop-color="${c2}" stop-opacity="0.18"/>
        <stop offset="100%" stop-color="#050406" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="orb2" cx="20%" cy="85%" r="55%">
        <stop offset="0%" stop-color="${c1}" stop-opacity="0.22"/>
        <stop offset="100%" stop-color="#050406" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="540" height="540" fill="url(#bg)"/>
    <rect width="540" height="540" fill="url(#orb)"/>
    <rect width="540" height="540" fill="url(#orb2)"/>
    <circle cx="400" cy="140" r="150" fill="none" stroke="${c1}" stroke-opacity="0.22" stroke-width="1.5"/>
    <circle cx="400" cy="140" r="96" fill="none" stroke="#ffffff" stroke-opacity="0.09" stroke-width="1"/>
    <rect x="28" y="28" width="484" height="484" rx="22" fill="none" stroke="#ffffff" stroke-opacity="0.1"/>
    <rect x="44" y="46" width="${Math.min(290, cat.length * 10.5 + 38)}" height="32" rx="16" fill="${c1}" fill-opacity="0.22" stroke="${c1}" stroke-opacity="0.55"/>
    <text x="63" y="67" fill="#fca5a5" font-family="ui-monospace, monospace" font-size="14" font-weight="600" letter-spacing="1.4">${cat}</text>
    <text x="44" y="${line2 ? '252' : '282'}" fill="#f8fafc" font-family="system-ui, -apple-system, sans-serif" font-size="42" font-weight="700" letter-spacing="-0.8">${line1}</text>
    ${line2 ? `<text x="44" y="304" fill="#f8fafc" font-family="system-ui, -apple-system, sans-serif" font-size="42" font-weight="700" letter-spacing="-0.8">${line2}</text>` : ''}
    <line x1="44" y1="432" x2="496" y2="432" stroke="#ffffff" stroke-opacity="0.12"/>
    <text x="44" y="476" fill="#e2e8f0" font-family="ui-monospace, monospace" font-size="16" font-weight="600" letter-spacing="1">${members}</text>
    <text x="496" y="476" text-anchor="end" fill="#fca5a5" font-family="ui-monospace, monospace" font-size="16" font-weight="600" letter-spacing="1">${channels}</text>
  </svg>`;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function CommunitiesExplorePage() {
  const { user, isConfigured } = useAuth();
  const { theme } = useTheme();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [carouselPreset, setCarouselPreset] = useState<CarouselPreset>('cylinder');
  const [activeIndex, setActiveIndex] = useState(0);

  const { data: communities = [], isLoading } = useQuery({
    queryKey: ['communities', user?.id],
    queryFn: () => listCommunities(user?.id),
    enabled: isConfigured,
  });

  const joinMutation = useMutation({
    mutationFn: ({ id, isMember }: { id: string; isMember: boolean }) =>
      isMember ? leaveCommunity(id, user!.id) : joinCommunity(id, user!.id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['communities', user?.id] }),
  });

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(communities.map((c) => c.category)))],
    [communities]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return communities.filter((c) => {
      const catMatch = selectedCategory === 'All' || c.category === selectedCategory;
      const qMatch =
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        c.languages.toLowerCase().includes(q);
      return catMatch && qMatch;
    });
  }, [communities, search, selectedCategory]);

  const carouselItems = useMemo(
    () =>
      filtered.map((community) => ({
        id: community.id,
        src: buildCommunityArtworkUrl(community),
        alt: community.name,
        title: community.name,
        subtitle: `${community.category} • ${community.member_count} members`,
      })),
    [filtered]
  );

  const safeActiveIndex = filtered.length > 0 ? activeIndex % filtered.length : 0;
  const activeCommunity = filtered[safeActiveIndex] ?? filtered[0] ?? null;

  const content = (
    <div className="flex flex-col gap-6">
      <PageHero
        eyebrow="INTEREST CIRCLES"
        icon={<Compass className="w-3.5 h-3.5" />}
        title="Explore communities"
        description="Quiet, topic-driven circles across Space, Mythology, AI, Philosophy, Literature, and more."
        actions={
          <Badge variant="primary" className="px-3 py-1 tabular-nums">
            {communities.length} active circles
          </Badge>
        }
      >
        <label className="relative flex items-center">
          <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-3.5 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter communities by topic, language, or keyword..."
            className="editorial-input pl-10 pr-4 py-2.5 text-[14px]"
          />
        </label>

        <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
          {categories.map((cat) => (
            <FilterChip
              key={cat}
              label={cat}
              selected={selectedCategory === cat}
              onClick={() => setSelectedCategory(cat)}
            />
          ))}
        </div>
      </PageHero>

      {isLoading ? (
        <Card className="p-6 text-[14px] text-[var(--ink-muted)]">Loading communities...</Card>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Users className="w-5 h-5" />}
          title="No matching communities"
          description="Try clearing your search or switching category filters."
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setSearch('');
                setSelectedCategory('All');
              }}
            >
              Reset filters
            </Button>
          }
        />
      ) : (
        <section className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="font-mono text-[11px] uppercase tracking-widest text-[var(--ink-muted)]">
              Drag, scroll, or click any circle • Click centered circle to enter
            </span>
            <SegmentedTabs
              ariaLabel="Carousel view mode"
              value={carouselPreset}
              onChange={setCarouselPreset}
              tabs={[
                { id: 'cylinder', label: 'Cylinder' },
                { id: 'orbit', label: 'Orbit' },
                { id: 'wheel', label: 'Wheel' },
              ]}
            />
          </div>

          <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] shadow-[var(--shadow-card)] relative overflow-hidden p-0 sm:p-2">
            <div className="w-full h-[460px] sm:h-[610px] relative">
              <CircularCarousel
                items={carouselItems}
                preset={carouselPreset}
                intro="rise"
                cardWidth={380}
                aspectRatio={0.85}
                gap={16}
                perspective={1400}
                zoom={2.15}
                speed={14}
                captions
                momentum={0.66}
                fadeColor={theme === 'light' ? '#f8fafc' : '#060507'}
                onChange={(idx) => setActiveIndex(idx)}
                onItemClick={(item, idx) => {
                  if (idx === safeActiveIndex && item.id) {
                    navigate(`/communities/${item.id}`);
                  } else {
                    setActiveIndex(idx);
                  }
                }}
              />
            </div>
          </div>

          {activeCommunity && (
            <Card className="p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex flex-col gap-1.5 min-w-0 max-w-2xl">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-[20px] font-semibold text-[var(--ink-primary)]">
                    {activeCommunity.name}
                  </h2>
                  <Badge variant="primary">{activeCommunity.category}</Badge>
                  <Badge>{activeCommunity.member_count} members</Badge>
                </div>
                <p className="font-mono text-[11px] text-[var(--accent)] tabular-nums">
                  {activeCommunity.channels.length} channels • {activeCommunity.languages}
                </p>
                <p className="text-[13.5px] text-[var(--ink-muted)] leading-relaxed">
                  {activeCommunity.description}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <Link to={`/communities/${activeCommunity.id}`}>
                  <Button variant="secondary" size="sm">
                    Open circle →
                  </Button>
                </Link>
                <Button
                  size="sm"
                  variant={activeCommunity.is_member ? 'success' : 'primary'}
                  disabled={joinMutation.isPending}
                  onClick={() => {
                    if (!user) {
                      navigate('/login');
                      return;
                    }
                    joinMutation.mutate({
                      id: activeCommunity.id,
                      isMember: Boolean(activeCommunity.is_member),
                    });
                  }}
                >
                  {activeCommunity.is_member ? 'Joined' : 'Join'}
                </Button>
              </div>
            </Card>
          )}
        </section>
      )}
    </div>
  );

  if (!user) {
    return (
      <PublicLayout>
        <div className="max-w-5xl mx-auto px-4 lg:px-6 py-10">{content}</div>
      </PublicLayout>
    );
  }

  return <AppShell>{content}</AppShell>;
}

export function CommunityDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const [activeChannel, setActiveChannel] = useState<string>('all');
  const createFormRef = useRef<HTMLFormElement | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [channel, setChannel] = useState('# general');
  const [mediaItems, setMediaItems] = useState<UploadedMediaResult[]>([]);
  const [modError, setModError] = useState<ModerationOutcomeError | null>(null);
  const [reportOpen, setReportOpen] = useState(false);

  const { data: community, isLoading } = useQuery({
    queryKey: ['community', id, user?.id],
    queryFn: () => getCommunityById(id!, user?.id),
    enabled: Boolean(id),
  });

  const { data: members = [] } = useQuery({
    queryKey: ['community-members', community?.id],
    queryFn: () => listCommunityMembers(community!.id),
    enabled: Boolean(community?.id),
  });

  const { data: discussions = [] } = useQuery({
    queryKey: ['discussions', 'community', community?.id, activeChannel, user?.id],
    queryFn: () =>
      listDiscussions({
        communityId: community!.id,
        channel: activeChannel,
        userId: user?.id,
      }),
    enabled: Boolean(community?.id),
  });

  const joinMutation = useMutation({
    mutationFn: () =>
      community?.is_member
        ? leaveCommunity(community.id, user!.id)
        : joinCommunity(community!.id, user!.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['community', id, user?.id] });
      queryClient.invalidateQueries({ queryKey: ['communities', user?.id] });
      queryClient.invalidateQueries({ queryKey: ['community-members', community?.id] });
    },
  });

  const createMutation = useMutation({
    mutationFn: () =>
      createDiscussion({
        community_id: community!.id,
        author_id: user!.id,
        channel,
        title,
        content,
        tags: [community!.category],
        media_submission_ids: mediaItems.map((m) => m.submissionId),
      }),
    onSuccess: (created) => {
      setModError(null);
      queryClient.invalidateQueries({ queryKey: ['discussions'] });
      setTitle('');
      setContent('');
      setMediaItems([]);
      setComposerOpen(false);
      navigate(`/discussions/${created.id}`);
    },
    onError: (err) => {
      if (err instanceof ModerationOutcomeError) {
        setModError(err);
      }
    },
  });

  const sidebarExtras = community ? (
    <>
      <Card className="p-4 flex flex-col gap-2.5">
        <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-widest text-[var(--accent)]">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Circle guidelines</span>
        </span>
        {community.rules.length === 0 ? (
          <p className="text-[13px] text-[var(--ink-muted)]">
            Be curious, respectful, and cite sources when making factual claims.
          </p>
        ) : (
          <ul className="flex flex-col gap-2 text-[13px] text-[var(--ink-muted)]">
            {community.rules.map((r, i) => (
              <li key={r}>
                <span className="font-mono text-[var(--accent)] mr-1.5">0{i + 1}.</span>
                {r}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="p-4 flex flex-col gap-3">
        <h2 className="font-mono text-[10.5px] uppercase tracking-widest text-[var(--accent)]">
          Members ({community.member_count})
        </h2>
        <div className="flex flex-col gap-2.5">
          {members.slice(0, 6).map((m) => (
            <Link
              key={m.id}
              to={`/profile/${m.username}`}
              className="flex items-center gap-2.5 text-[13px] text-[var(--ink-secondary)] hover:text-[var(--accent)] transition-colors"
            >
              <UserAvatar src={m.avatar_url} name={m.full_name} size="sm" />
              <span className="font-medium truncate">{m.full_name}</span>
            </Link>
          ))}
        </div>
      </Card>
    </>
  ) : null;

  return (
    <AppShell rightSidebarExtras={sidebarExtras}>
      {isLoading || !community ? (
        <Card className="p-6 text-[14px] text-[var(--ink-muted)]">
          {isLoading ? 'Loading community...' : 'Community not found.'}
        </Card>
      ) : (
        <>
          <Link
            to="/communities"
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--accent)] hover:underline w-fit"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to communities</span>
          </Link>

          <Card className="overflow-hidden">
            <CommunityBanner
              name={community.name}
              category={community.category}
              coverUrl={resolveCommunityCover(community)}
              heightClass="h-44 sm:h-52"
            />
            <div className="p-6 flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-xl flex flex-col gap-1.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="font-display text-[26px] font-semibold text-[var(--ink-primary)]">
                    {community.name}
                  </h1>
                  <Badge variant="primary">{community.category}</Badge>
                </div>
                <p className="font-mono text-[11px] text-[var(--accent)] tabular-nums">
                  {community.member_count} members • {community.channels.length} channels •{' '}
                  {community.languages}
                </p>
                <p className="text-[14px] text-[var(--ink-muted)] mt-1 leading-relaxed">
                  {community.description}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant={community.is_member ? 'success' : 'primary'}
                  disabled={joinMutation.isPending}
                  onClick={() => joinMutation.mutate()}
                >
                  {community.is_member ? 'Joined' : 'Join community'}
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setChannel(community.channels[0] ?? '# general');
                    setComposerOpen(true);
                  }}
                >
                  <MessageSquarePlus className="w-4 h-4" />
                  <span>New post</span>
                </Button>
                {user && (
                  <Button
                    variant="secondary"
                    aria-label="Report community"
                    onClick={() => setReportOpen(true)}
                  >
                    <Flag className="w-4 h-4" />
                    <span>Report</span>
                  </Button>
                )}
              </div>
            </div>
          </Card>

          <section className="flex flex-wrap items-center gap-2">
            <FilterChip
              label="All channels"
              selected={activeChannel === 'all'}
              onClick={() => setActiveChannel('all')}
            />
            {community.channels.map((ch) => (
              <FilterChip
                key={ch}
                label={ch}
                selected={activeChannel === ch}
                onClick={() => setActiveChannel(ch)}
              />
            ))}
          </section>

          <section className="flex flex-col gap-4">
            <h2 className="font-display text-[16px] font-semibold text-[var(--ink-primary)]">
              Discussions
            </h2>
            {discussions.length === 0 ? (
              <EmptyState
                icon={<MessageSquarePlus className="w-5 h-5" />}
                title="No discussions in this channel yet"
                description="Start the first conversation in this community."
                action={<Button onClick={() => setComposerOpen(true)}>Start discussion</Button>}
              />
            ) : (
              discussions.map((d) => <DiscussionCard key={d.id} discussion={d} />)
            )}
          </section>

          <Modal
            open={composerOpen}
            onClose={() => setComposerOpen(false)}
            title={`New discussion in ${community.name}`}
          >
            <form
              ref={createFormRef}
              onSubmit={(e) => {
                e.preventDefault();
                createMutation.mutate();
              }}
              className="flex flex-col gap-4"
            >
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value)}
                className="editorial-input px-3 py-2.5 text-[14px]"
              >
                {community.channels.map((ch) => (
                  <option key={ch} value={ch}>
                    {ch}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Discussion title"
                className="editorial-input px-3.5 py-2.5 text-[14px]"
              />
              {modError && (
                <ModerationFeedbackBanner error={modError} onClear={() => setModError(null)} />
              )}
              <MentionTextarea
                rows={4}
                required
                value={content}
                onValueChange={setContent}
                placeholder="Write your thoughts... (type @username to mention someone)"
                className="editorial-input p-3 text-[14px]"
              />
              <MediaAttachmentPicker
                items={mediaItems}
                onChange={setMediaItems}
                associatedText={`${title}\n${content}`}
              />
              <div className="flex items-center justify-end gap-3">
                <Button variant="secondary" size="sm" onClick={() => setComposerOpen(false)}>
                  Cancel
                </Button>
                <SlingButton
                  size={42}
                  armAt={34}
                  maxPull={100}
                  disabled={createMutation.isPending}
                  ariaLabel={createMutation.isPending ? 'Scanning and publishing' : 'Publish discussion'}
                  onSend={() => createFormRef.current?.requestSubmit()}
                />
              </div>
            </form>
          </Modal>

          <ReportDialog
            open={reportOpen}
            onClose={() => setReportOpen(false)}
            targetType="community"
            targetId={community.id}
            targetLabel={community.name}
          />
        </>
      )}
    </AppShell>
  );
}

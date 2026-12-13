import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Compass, Flag, MessageSquarePlus, Search, ShieldCheck, Users } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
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
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FilterChip,
  Modal,
  PageHero,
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

export function CommunitiesExplorePage() {
  const { user, isConfigured } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');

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
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((community) => (
            <Card
              key={community.id}
              interactive
              className="h-full overflow-hidden flex flex-col justify-between"
            >
              <Link to={`/communities/${community.id}`} className="block group">
                <CommunityBanner
                  name={community.name}
                  category={community.category}
                  coverUrl={community.cover_url}
                  heightClass="h-24"
                />
                <div className="p-5 flex flex-col gap-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-display text-[17px] font-semibold text-[var(--ink-primary)] group-hover:text-[var(--accent)] transition-colors">
                      {community.name}
                    </h2>
                    <Badge>{community.member_count} members</Badge>
                  </div>
                  <p className="font-mono text-[11px] text-[var(--ink-muted)] tabular-nums">
                    {community.channels.length} channels • {community.languages}
                  </p>
                  <p className="text-[13.5px] text-[var(--ink-muted)] line-clamp-2 pt-1 leading-relaxed">
                    {community.description}
                  </p>
                </div>
              </Link>
              <footer className="px-5 pb-4 pt-3 border-t border-[var(--border-hairline)] flex items-center justify-between">
                <Link
                  to={`/communities/${community.id}`}
                  className="text-[12.5px] font-medium text-[var(--accent)] hover:underline"
                >
                  Open circle →
                </Link>
                <Button
                  size="sm"
                  variant={community.is_member ? 'success' : 'primary'}
                  disabled={joinMutation.isPending}
                  onClick={() => {
                    if (!user) {
                      navigate('/login');
                      return;
                    }
                    joinMutation.mutate({
                      id: community.id,
                      isMember: Boolean(community.is_member),
                    });
                  }}
                >
                  {community.is_member ? 'Joined' : 'Join'}
                </Button>
              </footer>
            </Card>
          ))}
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
              coverUrl={community.banner_url ?? community.cover_url}
              heightClass="h-36"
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
              <textarea
                rows={4}
                required
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Write your thoughts..."
                className="editorial-input p-3 text-[14px]"
              />
              <MediaAttachmentPicker
                items={mediaItems}
                onChange={setMediaItems}
                associatedText={`${title}\n${content}`}
              />
              <div className="flex justify-end gap-2.5">
                <Button variant="secondary" size="sm" onClick={() => setComposerOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={createMutation.isPending}>
                  {createMutation.isPending ? 'Scanning & Publishing...' : 'Publish'}
                </Button>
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

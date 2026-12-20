import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Compass, MessageSquarePlus, Search, Sparkles, Users } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { AppShell } from '../../components/layout/AppShell';
import { discussionSchema } from '../../lib/validators';
import { joinCommunity, leaveCommunity, listCommunities } from '../../services/community.service';
import { createDiscussion, listDiscussions } from '../../services/discussion.service';
import { DiscussionCard } from '../../components/discussions/DiscussionCard';
import { MentionTextarea } from '../../components/ui/MentionTextarea';
import SlingButton from '../../components/ui/SlingButton';
import { ModerationOutcomeError, UploadedMediaResult } from '../../lib/mediaModeration';
import { MediaAttachmentPicker, ModerationFeedbackBanner } from '../../components/moderation/ModerationModals';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FilterChip,
  Modal,
  PageHero,
} from '../../components/ui/primitives';

type NewDiscussionForm = z.infer<typeof discussionSchema>;

export function DiscoverPage() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [selectedInterest, setSelectedInterest] = useState<string>('All');
  const [searchInput, setSearchInput] = useState('');
  const [composerOpen, setComposerOpen] = useState(false);
  const [mediaItems, setMediaItems] = useState<UploadedMediaResult[]>([]);
  const [modError, setModError] = useState<ModerationOutcomeError | null>(null);

  const { data: communities = [] } = useQuery({
    queryKey: ['communities', user?.id],
    queryFn: () => listCommunities(user?.id),
  });

  const { data: discussions = [], isLoading: discussionsLoading } = useQuery({
    queryKey: ['discussions', 'discover', user?.id],
    queryFn: () => listDiscussions({ sort: 'latest', userId: user?.id, limit: 25 }),
  });

  const joinMutation = useMutation({
    mutationFn: ({ id, isMember }: { id: string; isMember: boolean }) =>
      isMember ? leaveCommunity(id, user!.id) : joinCommunity(id, user!.id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['communities', user?.id] }),
  });

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<NewDiscussionForm>({
    resolver: zodResolver(discussionSchema),
    defaultValues: {
      community_id: communities[0]?.id ?? '',
      channel: '# general',
      title: '',
      content: '',
      tags: [],
    },
  });

  const selectedCommunityId = watch('community_id');
  const activeCommunityObj = communities.find((c) => c.id === selectedCommunityId) ?? communities[0];

  const onCreateDiscussion = async (values: NewDiscussionForm) => {
    setModError(null);
    try {
      const created = await createDiscussion({
        community_id: values.community_id,
        author_id: user!.id,
        channel: values.channel,
        title: values.title,
        content: values.content,
        tags: values.tags,
        media_submission_ids: mediaItems.map((m) => m.submissionId),
      });
      queryClient.invalidateQueries({ queryKey: ['discussions'] });
      reset();
      setMediaItems([]);
      setComposerOpen(false);
      navigate(`/discussions/${created.id}`);
    } catch (err) {
      if (err instanceof ModerationOutcomeError) {
        setModError(err);
      } else {
        setModError(
          new ModerationOutcomeError({
            status: 'rejected',
            targetType: 'discussion',
            reason: err instanceof Error ? err.message : 'Unable to publish discussion.',
          })
        );
      }
    }
  };

  const userInterestNames = useMemo(
    () => profile?.interests?.map((i) => i.name) ?? [],
    [profile?.interests]
  );

  const joinedCount = useMemo(
    () => communities.filter((c) => c.is_member).length,
    [communities]
  );

  const recommendedCommunities = useMemo(() => {
    if (userInterestNames.length === 0) return communities.slice(0, 4);
    const interestSet = new Set(userInterestNames.map((n) => n.toLowerCase()));
    return [...communities]
      .sort((a, b) => {
        const aMatch = interestSet.has(a.category.toLowerCase()) ? 1 : 0;
        const bMatch = interestSet.has(b.category.toLowerCase()) ? 1 : 0;
        return bMatch - aMatch;
      })
      .slice(0, 4);
  }, [communities, userInterestNames]);

  const filteredDiscussions = useMemo(() => {
    if (selectedInterest === 'All') return discussions;
    const key = selectedInterest.toLowerCase();
    return discussions.filter(
      (d) =>
        d.community?.category.toLowerCase() === key ||
        d.tags.some((t) => t.toLowerCase() === key)
    );
  }, [discussions, selectedInterest]);

  return (
    <AppShell>
      <PageHero
        eyebrow="OBSERVATORY BRIEF"
        icon={<Compass className="w-3.5 h-3.5" />}
        title={`Welcome back, ${profile?.full_name.split(' ')[0] ?? 'friend'}`}
        description={
          userInterestNames.length > 0
            ? `Curated around ${userInterestNames.slice(0, 3).join(', ')} and your active circles.`
            : 'Explore focused communities and start calm, thoughtful text conversations.'
        }
        actions={
          <Button onClick={() => setComposerOpen(true)}>
            <MessageSquarePlus className="w-4 h-4" />
            <span>Start discussion</span>
          </Button>
        }
      >
        <div className="grid grid-cols-3 gap-2.5">
          {[
            { label: 'Joined circles', value: joinedCount },
            { label: 'Topics followed', value: userInterestNames.length },
            { label: 'Active threads', value: discussions.length },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-xl bg-[var(--bg-elevated)]/75 border border-[var(--border-hairline)] px-3.5 py-2.5 flex flex-col gap-0.5"
            >
              <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">
                {stat.label}
              </span>
              <span className="font-display text-[18px] font-semibold text-[var(--ink-primary)] tabular-nums">
                {stat.value}
              </span>
            </div>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (searchInput.trim()) {
              navigate(`/search?q=${encodeURIComponent(searchInput.trim())}`);
            }
          }}
        >
          <label className="relative flex items-center">
            <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-3.5 pointer-events-none" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search people, communities, discussions, or topics..."
              className="editorial-input pl-10 pr-4 py-2.5 text-[14px]"
            />
          </label>
        </form>

        <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
          <FilterChip
            label="All"
            selected={selectedInterest === 'All'}
            onClick={() => setSelectedInterest('All')}
          />
          {userInterestNames.map((name) => (
            <FilterChip
              key={name}
              label={name}
              selected={selectedInterest === name}
              onClick={() => setSelectedInterest(name)}
            />
          ))}
        </div>
      </PageHero>

      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[var(--accent)]" />
            <h2 className="font-display text-[16px] font-semibold text-[var(--ink-primary)]">
              Recommended circles
            </h2>
          </span>
          <Link to="/communities" className="text-[13px] font-medium text-[var(--accent)] hover:underline">
            See all →
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {recommendedCommunities.slice(0, 2).map((c) => (
            <Card key={c.id} interactive className="overflow-hidden flex flex-col justify-between">
              <div className="h-1.5 w-full bg-gradient-to-r from-[#FB7185]/80 via-[#EF4444]/80 to-[#991B1B]/80" />
              <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      to={`/communities/${c.id}`}
                      className="font-display text-[16px] font-semibold text-[var(--ink-primary)] hover:text-[var(--accent)] transition-colors"
                    >
                      {c.name}
                    </Link>
                    <Badge variant="primary">{c.category}</Badge>
                  </div>
                  <p className="text-[13px] text-[var(--ink-muted)] line-clamp-2">{c.description}</p>
                </div>
                <footer className="flex items-center justify-between pt-2.5 border-t border-[var(--border-hairline)]">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[var(--ink-muted)] tabular-nums">
                    <Users className="w-3.5 h-3.5 text-[var(--accent)]" />
                    {c.member_count} • {c.languages}
                  </span>
                  <Button
                    size="sm"
                    variant={c.is_member ? 'success' : 'secondary'}
                    disabled={joinMutation.isPending}
                    onClick={() => joinMutation.mutate({ id: c.id, isMember: Boolean(c.is_member) })}
                  >
                    {c.is_member ? 'Joined' : 'Join'}
                  </Button>
                </footer>
              </div>
            </Card>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-3.5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-[16px] font-semibold text-[var(--ink-primary)]">
            Recent discussions
          </h2>
          <Link to="/discussions" className="text-[13px] font-medium text-[var(--accent)] hover:underline">
            All discussions →
          </Link>
        </div>

        {discussionsLoading ? (
          <Card className="p-6 text-[14px] text-[var(--ink-muted)]">Loading discussions...</Card>
        ) : filteredDiscussions.length === 0 ? (
          <EmptyState
            icon={<MessageSquarePlus className="w-5 h-5" />}
            title="No discussions in this topic yet"
            description="Start the first thoughtful conversation for your community."
            action={<Button onClick={() => setComposerOpen(true)}>Start discussion</Button>}
          />
        ) : (
          filteredDiscussions.map((d) => <DiscussionCard key={d.id} discussion={d} />)
        )}
      </section>

      <Modal
        open={composerOpen}
        onClose={() => setComposerOpen(false)}
        title="Start a discussion"
        subtitle="Share a question or topic for deep conversation."
      >
        <form onSubmit={handleSubmit(onCreateDiscussion)} className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] font-medium text-[var(--ink-secondary)]">Community</span>
            <select {...register('community_id')} className="editorial-input px-3 py-2.5 text-[14px]">
              <option value="">Select community...</option>
              {communities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            {errors.community_id && (
              <span className="text-[12px] text-red-500">{errors.community_id.message}</span>
            )}
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] font-medium text-[var(--ink-secondary)]">Channel</span>
            <select {...register('channel')} className="editorial-input px-3 py-2.5 text-[14px]">
              {(activeCommunityObj?.channels ?? ['# general']).map((ch) => (
                <option key={ch} value={ch}>
                  {ch}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] font-medium text-[var(--ink-secondary)]">Title</span>
            <input
              type="text"
              {...register('title')}
              placeholder="What would you like to explore?"
              className="editorial-input px-3.5 py-2.5 text-[14px]"
            />
            {errors.title && (
              <span className="text-[12px] text-red-500">{errors.title.message}</span>
            )}
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] font-medium text-[var(--ink-secondary)]">Thoughts</span>
            <MentionTextarea
              rows={4}
              value={watch('content') ?? ''}
              onValueChange={(next) =>
                setValue('content', next, { shouldValidate: true, shouldDirty: true })
              }
              placeholder="Give context so others can reply thoughtfully... (type @username to mention)"
              className="editorial-input p-3 text-[14px]"
            />
            {errors.content && (
              <span className="text-[12px] text-red-500">{errors.content.message}</span>
            )}
          </label>

          {modError && (
            <ModerationFeedbackBanner error={modError} onClear={() => setModError(null)} />
          )}

          <MediaAttachmentPicker
            items={mediaItems}
            onChange={setMediaItems}
            associatedText={`${watch('title') ?? ''}\n${watch('content') ?? ''}`}
          />

          <div className="flex items-center justify-end gap-3 pt-2">
            <Button variant="secondary" size="sm" onClick={() => setComposerOpen(false)}>
              Cancel
            </Button>
            <SlingButton
              size={42}
              armAt={34}
              maxPull={100}
              disabled={isSubmitting}
              ariaLabel={isSubmitting ? 'Publishing discussion' : 'Publish discussion'}
              onSend={() => {
                void handleSubmit(onCreateDiscussion)();
              }}
            />
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}

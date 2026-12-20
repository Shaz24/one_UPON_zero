import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, MessageSquarePlus, MessageSquareText, Search } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useDebounce } from '../../hooks/useDebounce';
import { buildCommentTree } from '../../lib/utils';
import { AppShell } from '../../components/layout/AppShell';
import { listCommunities } from '../../services/community.service';
import {
  createComment,
  createDiscussion,
  getDiscussionById,
  listComments,
  listDiscussions,
} from '../../services/discussion.service';
import { DiscussionCard } from '../../components/discussions/DiscussionCard';
import { CommentTree } from '../../components/discussions/CommentTree';
import { Button, Card, EmptyState, Modal, PageHero, SegmentedTabs } from '../../components/ui/primitives';
import { ModerationOutcomeError, UploadedMediaResult } from '../../lib/mediaModeration';
import { MediaAttachmentPicker, ModerationFeedbackBanner } from '../../components/moderation/ModerationModals';
import { StickerPicker } from '../../components/stickers/StickerPicker';
import { MentionTextarea } from '../../components/ui/MentionTextarea';
import SlingButton from '../../components/ui/SlingButton';
import { StickerItem } from '../../types/database';

export function DiscussionsFeedPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [sort, setSort] = useState<'latest' | 'popular'>('latest');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);

  const [composerOpen, setComposerOpen] = useState(false);
  const [communityId, setCommunityId] = useState('');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [mediaItems, setMediaItems] = useState<UploadedMediaResult[]>([]);
  const [postSticker, setPostSticker] = useState<StickerItem | null>(null);
  const [modError, setModError] = useState<ModerationOutcomeError | null>(null);
  const createFormRef = useRef<HTMLFormElement | null>(null);

  const { data: communities = [] } = useQuery({
    queryKey: ['communities', user?.id],
    queryFn: () => listCommunities(user?.id),
  });

  const { data: discussions = [], isLoading } = useQuery({
    queryKey: ['discussions', sort, debouncedSearch, user?.id],
    queryFn: () =>
      listDiscussions({
        sort,
        search: debouncedSearch,
        userId: user?.id,
        limit: 30,
      }),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      createDiscussion({
        community_id: communityId || communities[0]?.id,
        author_id: user!.id,
        channel: '# general',
        title,
        content,
        tags: [],
        media_submission_ids: mediaItems.map((m) => m.submissionId),
        sticker_id: postSticker?.id ?? null,
      }),
    onSuccess: (created) => {
      setModError(null);
      queryClient.invalidateQueries({ queryKey: ['discussions'] });
      setTitle('');
      setContent('');
      setMediaItems([]);
      setPostSticker(null);
      setComposerOpen(false);
      navigate(`/discussions/${created.id}`);
    },
    onError: (err) => {
      if (err instanceof ModerationOutcomeError) {
        setModError(err);
      }
    },
  });

  return (
    <AppShell>
      <PageHero
        eyebrow="THREAD ROOMS"
        icon={<MessageSquareText className="w-3.5 h-3.5" />}
        title="Discussion rooms"
        description="Chronological and community-driven conversations without noisy viral algorithms."
        actions={
          <Button onClick={() => setComposerOpen(true)}>
            <MessageSquarePlus className="w-4 h-4" />
            <span>New discussion</span>
          </Button>
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="relative flex-1 min-w-0 w-full sm:min-w-[220px] flex items-center">
            <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-3.5 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search discussions..."
              className="editorial-input pl-10 pr-4 py-2 text-[14px]"
            />
          </label>

          <SegmentedTabs
            ariaLabel="Sort discussions"
            value={sort}
            onChange={setSort}
            tabs={[
              { id: 'latest', label: 'Latest' },
              { id: 'popular', label: 'Popular' },
            ]}
          />
        </div>
      </PageHero>

      {isLoading ? (
        <Card className="p-6 text-[14px] text-[var(--ink-muted)]">Loading discussions...</Card>
      ) : discussions.length === 0 ? (
        <EmptyState
          icon={<MessageSquarePlus className="w-5 h-5" />}
          title="No discussions found"
          description="Be the first to start a thoughtful thread."
          action={<Button onClick={() => setComposerOpen(true)}>Start discussion</Button>}
        />
      ) : (
        <div className="flex flex-col gap-4">
          {discussions.map((d) => (
            <DiscussionCard key={d.id} discussion={d} />
          ))}
        </div>
      )}

      <Modal open={composerOpen} onClose={() => setComposerOpen(false)} title="Start a discussion">
        <form
          ref={createFormRef}
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate();
          }}
          className="flex flex-col gap-4"
        >
          <select
            value={communityId || communities[0]?.id || ''}
            onChange={(e) => setCommunityId(e.target.value)}
            className="editorial-input px-3 py-2.5 text-[14px]"
          >
            {communities.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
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
            placeholder="Share your perspective... (type @username to mention someone)"
            className="editorial-input p-3 text-[14px]"
          />
          <MediaAttachmentPicker
            items={mediaItems}
            onChange={setMediaItems}
            associatedText={`${title}\n${content}`}
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <StickerPicker selected={postSticker} onSelect={setPostSticker} buttonLabel="Add sticker" />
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
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}

export function DiscussionDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [replyContent, setReplyContent] = useState('');
  const [replySticker, setReplySticker] = useState<StickerItem | null>(null);
  const [replyModError, setReplyModError] = useState<ModerationOutcomeError | null>(null);

  const { data: discussion, isLoading } = useQuery({
    queryKey: ['discussion', id, user?.id],
    queryFn: () => getDiscussionById(id!, user?.id),
    enabled: Boolean(id),
  });

  const { data: flatComments = [] } = useQuery({
    queryKey: ['comments', id, user?.id],
    queryFn: () => listComments(id!, user?.id),
    enabled: Boolean(id),
  });

  const commentTree = useMemo(() => buildCommentTree(flatComments), [flatComments]);

  const threadParticipants = useMemo(() => {
    const list = [];
    if (discussion?.author) list.push(discussion.author);
    for (const c of flatComments) {
      if (c.author) list.push(c.author);
    }
    return list;
  }, [discussion?.author, flatComments]);

  const replyMutation = useMutation({
    mutationFn: () =>
      createComment({
        discussion_id: id!,
        author_id: user!.id,
        parent_id: null,
        depth: 0,
        content: replyContent,
        sticker_id: replySticker?.id ?? null,
      }),
    onSuccess: () => {
      setReplyModError(null);
      queryClient.invalidateQueries({ queryKey: ['comments', id] });
      queryClient.invalidateQueries({ queryKey: ['discussion', id] });
      setReplyContent('');
      setReplySticker(null);
    },
    onError: (err) => {
      if (err instanceof ModerationOutcomeError) {
        setReplyModError(err);
      }
    },
  });

  return (
    <AppShell activeDiscussionId={id}>
      <Link
        to="/discussions"
        className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--accent)] hover:underline w-fit"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Back to discussions</span>
      </Link>

      {isLoading ? (
        <Card className="p-6 text-[14px] text-[var(--ink-muted)]">Loading thread...</Card>
      ) : !discussion ? (
        <Card className="p-6 text-[14px] text-[var(--ink-muted)]">Discussion not found or removed.</Card>
      ) : (
        <>
          <DiscussionCard
            discussion={discussion}
            expanded
            onDeleted={() => navigate('/discussions')}
          />

          <Card className="p-5 lg:p-6 flex flex-col gap-5">
            <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-3">
              <h2 className="font-display text-[17px] font-semibold text-[var(--ink-primary)]">
                Replies ({flatComments.length})
              </h2>
              <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                Live thread updates enabled
              </span>
            </div>

            {user && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!replyContent.trim() && !replySticker) return;
                  replyMutation.mutate();
                }}
                className="flex flex-col gap-3"
              >
                {replyModError && (
                  <ModerationFeedbackBanner error={replyModError} onClear={() => setReplyModError(null)} />
                )}
                <MentionTextarea
                  rows={3}
                  required={!replySticker}
                  value={replyContent}
                  onValueChange={setReplyContent}
                  priorityUsers={threadParticipants}
                  placeholder="Add a thoughtful reply or attach a sticker... (type @username to mention someone)"
                  className="editorial-input p-3.5 text-[14px]"
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <StickerPicker selected={replySticker} onSelect={setReplySticker} buttonLabel="Attach sticker" />
                  <SlingButton
                    size={44}
                    armAt={36}
                    maxPull={120}
                    disabled={(!replyContent.trim() && !replySticker) || replyMutation.isPending}
                    ariaLabel={replyMutation.isPending ? 'Posting reply' : 'Post reply'}
                    onSend={() => {
                      if ((replyContent.trim() || replySticker) && !replyMutation.isPending) {
                        replyMutation.mutate();
                      }
                    }}
                  />
                </div>
              </form>
            )}

            {commentTree.length === 0 ? (
              <p className="text-[14px] text-[var(--ink-muted)]">
                No replies yet — share the first thoughtful response.
              </p>
            ) : (
              <CommentTree
                comments={commentTree}
                discussionId={discussion.id}
                priorityUsers={threadParticipants}
              />
            )}
          </Card>
        </>
      )}
    </AppShell>
  );
}

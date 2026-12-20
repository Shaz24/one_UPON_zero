import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CornerDownRight, Flag, Lightbulb, Trash2 } from 'lucide-react';
import { DiscussionComment, StickerItem } from '../../types/database';
import { useAuth } from '../../contexts/AuthContext';
import { formatRelativeTime } from '../../lib/utils';
import { ModerationOutcomeError } from '../../lib/mediaModeration';
import { createComment, deleteComment, toggleCommentReaction } from '../../services/discussion.service';
import { Button, UserAvatar } from '../ui/primitives';
import { LinkedText } from '../ui/LinkedText';
import { MentionTextarea } from '../ui/MentionTextarea';
import { MentionCandidate } from '../../services/profile.service';
import { ModerationFeedbackBanner, ReportDialog } from '../moderation/ModerationModals';
import { StickerPicker } from '../stickers/StickerPicker';
import SlingButton from '../ui/SlingButton';

export function CommentTree({
  comments,
  discussionId,
  priorityUsers = [],
}: {
  comments: DiscussionComment[];
  discussionId: string;
  priorityUsers?: Array<MentionCandidate | null | undefined>;
}) {
  return (
    <div className="flex flex-col gap-3.5">
      {comments.map((comment) => (
        <CommentNode
          key={comment.id}
          comment={comment}
          discussionId={discussionId}
          priorityUsers={priorityUsers}
        />
      ))}
    </div>
  );
}

function CommentNode({
  comment,
  discussionId,
  priorityUsers = [],
}: {
  comment: DiscussionComment;
  discussionId: string;
  priorityUsers?: Array<MentionCandidate | null | undefined>;
}) {
  const { user, profile } = useAuth();
  const queryClient = useQueryClient();
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyContent, setReplyContent] = useState('');
  const [replySticker, setReplySticker] = useState<StickerItem | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [replyModError, setReplyModError] = useState<ModerationOutcomeError | null>(null);
  const [reportOpen, setReportOpen] = useState(false);

  const canNest = comment.depth < 3;
  const canDelete = Boolean(
    user &&
      (user.id === comment.author_id ||
        profile?.role === 'admin' ||
        profile?.role === 'moderator')
  );

  const reactMutation = useMutation({
    mutationFn: () =>
      toggleCommentReaction(comment.id, user!.id, Boolean(comment.has_reacted)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['comments', discussionId] });
    },
  });

  const replyMutation = useMutation({
    mutationFn: () =>
      createComment({
        discussion_id: discussionId,
        author_id: user!.id,
        parent_id: comment.id,
        depth: comment.depth + 1,
        content: replyContent,
        sticker_id: replySticker?.id ?? null,
      }),
    onSuccess: () => {
      setReplyModError(null);
      queryClient.invalidateQueries({ queryKey: ['comments', discussionId] });
      queryClient.invalidateQueries({ queryKey: ['discussion', discussionId] });
      setReplyContent('');
      setReplySticker(null);
      setReplyOpen(false);
    },
    onError: (err) => {
      if (err instanceof ModerationOutcomeError) {
        setReplyModError(err);
      }
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => deleteComment(comment.id),
    onSuccess: () => {
      setConfirmDelete(false);
      queryClient.invalidateQueries({ queryKey: ['comments', discussionId] });
      queryClient.invalidateQueries({ queryKey: ['discussion', discussionId] });
    },
  });

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-start gap-2.5">
        <Link to={`/profile/${comment.author?.username ?? ''}`}>
          <UserAvatar
            src={comment.author?.avatar_url}
            name={comment.author?.full_name ?? 'Member'}
            size="sm"
          />
        </Link>
        <div
          className={`flex-1 rounded-2xl px-4 py-3 flex flex-col gap-1.5 border ${
            comment.depth > 0
              ? 'bg-[var(--bg-elevated)]/85 border-[var(--border-hairline)]'
              : 'bg-[var(--bg-elevated)]/50 border-[var(--border-hairline)]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <Link
              to={`/profile/${comment.author?.username ?? ''}`}
              className="text-[13px] font-semibold text-[var(--ink-primary)] hover:text-[var(--accent)] transition-colors"
            >
              {comment.author?.full_name ?? 'Curious Mind'}{' '}
              <span className="font-mono text-[11px] text-[var(--ink-muted)] font-normal">
                • {formatRelativeTime(comment.created_at)}
              </span>
            </Link>
            <div className="flex items-center gap-2 shrink-0">
              {canDelete && (
                confirmDelete ? (
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={deleteMutation.isPending}
                      onClick={() => deleteMutation.mutate()}
                      className="px-2 py-0.5 rounded-md bg-red-500/15 border border-red-500/35 text-[11px] font-medium text-red-400 hover:bg-red-500/25"
                    >
                      {deleteMutation.isPending ? 'Deleting...' : 'Confirm'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="text-[11px] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    aria-label="Delete reply"
                    onClick={() => setConfirmDelete(true)}
                    className="text-[var(--ink-muted)] hover:text-red-500 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )
              )}
              {user && user.id !== comment.author_id && (
                <button
                  type="button"
                  aria-label="Report comment"
                  onClick={() => setReportOpen(true)}
                  className="text-[var(--ink-muted)] hover:text-red-500 transition-colors"
                >
                  <Flag className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {comment.content.trim().length > 0 && (
            <p className="text-[14px] leading-relaxed text-[var(--ink-secondary)] whitespace-pre-wrap break-words">
              <LinkedText text={comment.content} />
            </p>
          )}

          {comment.sticker_url && (
            <div className="pt-1">
              <img
                src={comment.sticker_url}
                alt="Reply sticker"
                loading="lazy"
                className="w-28 h-28 object-contain rounded-xl bg-[var(--bg-card)]/60 border border-[var(--border-hairline)] p-1.5"
              />
            </div>
          )}

          <div className="flex items-center gap-4 pt-1">
            <button
              type="button"
              disabled={!user || reactMutation.isPending}
              onClick={() => reactMutation.mutate()}
              className={`inline-flex items-center gap-1 font-mono text-[11px] transition-colors ${
                comment.has_reacted
                  ? 'text-[var(--accent)] font-semibold'
                  : 'text-[var(--ink-muted)] hover:text-[var(--accent)]'
              }`}
            >
              <Lightbulb className="w-3.5 h-3.5" />
              <span className="tabular-nums">{comment.reaction_count}</span>
            </button>

            {canNest && user && (
              <button
                type="button"
                onClick={() => setReplyOpen((v) => !v)}
                className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--ink-muted)] hover:text-[var(--ink-primary)] transition-colors"
              >
                <CornerDownRight className="w-3.5 h-3.5" />
                <span>Reply</span>
              </button>
            )}
          </div>

          {replyOpen && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!replyContent.trim() && !replySticker) return;
                replyMutation.mutate();
              }}
              className="flex flex-col gap-2 pt-2"
            >
              {replyModError && (
                <ModerationFeedbackBanner error={replyModError} onClear={() => setReplyModError(null)} />
              )}
              <MentionTextarea
                rows={2}
                required={!replySticker}
                value={replyContent}
                onValueChange={setReplyContent}
                priorityUsers={priorityUsers}
                placeholder="Write a thoughtful reply or attach a sticker... (type @username to mention)"
                className="editorial-input p-2.5 text-[13px]"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <StickerPicker selected={replySticker} onSelect={setReplySticker} buttonLabel="Add sticker" />
                <div className="flex items-center justify-end gap-2.5">
                  <Button size="sm" variant="secondary" onClick={() => setReplyOpen(false)}>
                    Cancel
                  </Button>
                  <SlingButton
                    size={38}
                    armAt={30}
                    maxPull={90}
                    disabled={(!replyContent.trim() && !replySticker) || replyMutation.isPending}
                    ariaLabel={replyMutation.isPending ? 'Posting reply' : 'Post reply'}
                    onSend={() => {
                      if ((replyContent.trim() || replySticker) && !replyMutation.isPending) {
                        replyMutation.mutate();
                      }
                    }}
                  />
                </div>
              </div>
            </form>
          )}
        </div>
      </div>

      {comment.replies && comment.replies.length > 0 && (
        <div className="ml-4 pl-4 md:ml-5 md:pl-5 border-l-2 border-[var(--accent-border)] flex flex-col gap-3">
          {comment.replies.map((child) => (
            <CommentNode
              key={child.id}
              comment={child}
              discussionId={discussionId}
              priorityUsers={priorityUsers}
            />
          ))}
        </div>
      )}

      <ReportDialog
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        targetType="comment"
        targetId={comment.id}
      />
    </div>
  );
}

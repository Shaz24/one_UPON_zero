import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CornerDownRight, Flag, Lightbulb } from 'lucide-react';
import { DiscussionComment } from '../../types/database';
import { useAuth } from '../../contexts/AuthContext';
import { formatRelativeTime } from '../../lib/utils';
import { ModerationOutcomeError } from '../../lib/mediaModeration';
import { createComment, toggleCommentReaction } from '../../services/discussion.service';
import { Button, UserAvatar } from '../ui/primitives';
import { LinkedText } from '../ui/LinkedText';
import { ModerationFeedbackBanner, ReportDialog } from '../moderation/ModerationModals';

export function CommentTree({
  comments,
  discussionId,
}: {
  comments: DiscussionComment[];
  discussionId: string;
}) {
  return (
    <div className="flex flex-col gap-3.5">
      {comments.map((comment) => (
        <CommentNode key={comment.id} comment={comment} discussionId={discussionId} />
      ))}
    </div>
  );
}

function CommentNode({
  comment,
  discussionId,
}: {
  comment: DiscussionComment;
  discussionId: string;
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyContent, setReplyContent] = useState('');
  const [replyModError, setReplyModError] = useState<ModerationOutcomeError | null>(null);
  const [reportOpen, setReportOpen] = useState(false);

  const canNest = comment.depth < 3;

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
      }),
    onSuccess: () => {
      setReplyModError(null);
      queryClient.invalidateQueries({ queryKey: ['comments', discussionId] });
      queryClient.invalidateQueries({ queryKey: ['discussion', discussionId] });
      setReplyContent('');
      setReplyOpen(false);
    },
    onError: (err) => {
      if (err instanceof ModerationOutcomeError) {
        setReplyModError(err);
      }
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

          <p className="text-[14px] leading-relaxed text-[var(--ink-secondary)] whitespace-pre-wrap break-words">
            <LinkedText text={comment.content} />
          </p>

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
                if (!replyContent.trim()) return;
                replyMutation.mutate();
              }}
              className="flex flex-col gap-2 pt-2"
            >
              {replyModError && (
                <ModerationFeedbackBanner error={replyModError} onClear={() => setReplyModError(null)} />
              )}
              <textarea
                rows={2}
                required
                value={replyContent}
                onChange={(e) => setReplyContent(e.target.value)}
                placeholder="Write a thoughtful reply..."
                className="editorial-input p-2.5 text-[13px]"
              />
              <div className="flex justify-end gap-2">
                <Button size="sm" variant="secondary" onClick={() => setReplyOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={replyMutation.isPending}>
                  Post reply
                </Button>
              </div>
            </form>
          )}
        </div>
      </div>

      {comment.replies && comment.replies.length > 0 && (
        <div className="ml-4 pl-4 md:ml-5 md:pl-5 border-l-2 border-[var(--accent-border)] flex flex-col gap-3">
          {comment.replies.map((child) => (
            <CommentNode key={child.id} comment={child} discussionId={discussionId} />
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

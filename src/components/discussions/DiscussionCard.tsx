import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  Flag,
  Lightbulb,
  MessageSquare,
  Pencil,
  Share2,
  Trash2,
} from 'lucide-react';
import { Discussion, ReportCategory } from '../../types/database';
import { useAuth } from '../../contexts/AuthContext';
import { formatRelativeTime } from '../../lib/utils';
import {
  deleteDiscussion,
  toggleDiscussionReaction,
  updateDiscussion,
} from '../../services/discussion.service';
import { submitReport } from '../../services/moderation.service';
import { Badge, Button, Card, Modal, UserAvatar } from '../ui/primitives';
import { LinkedText } from '../ui/LinkedText';

export function DiscussionCard({
  discussion,
  expanded = false,
  onDeleted,
}: {
  discussion: Discussion;
  expanded?: boolean;
  onDeleted?: () => void;
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [copied, setCopied] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editTitle, setEditTitle] = useState(discussion.title);
  const [editContent, setEditContent] = useState(discussion.content);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportCat, setReportCat] = useState<ReportCategory>('spam');
  const [reportReason, setReportReason] = useState('');
  const [reportSent, setReportSent] = useState(false);

  const isAuthor = user?.id === discussion.author_id;

  const reactMutation = useMutation({
    mutationFn: () =>
      toggleDiscussionReaction(discussion.id, user!.id, Boolean(discussion.has_reacted)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['discussions'] });
      queryClient.invalidateQueries({ queryKey: ['discussion', discussion.id] });
    },
  });

  const editMutation = useMutation({
    mutationFn: () => updateDiscussion(discussion.id, { title: editTitle, content: editContent }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['discussions'] });
      queryClient.invalidateQueries({ queryKey: ['discussion', discussion.id] });
      setEditOpen(false);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => deleteDiscussion(discussion.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['discussions'] });
      onDeleted?.();
    },
  });

  const reportMutation = useMutation({
    mutationFn: () =>
      submitReport({
        reporter_id: user!.id,
        target_type: 'discussion',
        target_id: discussion.id,
        category: reportCat,
        reason: reportReason,
      }),
    onSuccess: () => {
      setReportSent(true);
      setReportReason('');
    },
  });

  const handleShare = async () => {
    const url = `${window.location.origin}/discussions/${discussion.id}`;
    await navigator.clipboard?.writeText(url);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <Card interactive={!expanded} className="overflow-hidden">
      {expanded && (
        <div
          aria-hidden="true"
          className="h-[2px] w-full bg-gradient-to-r from-[#FB7185] via-[#EF4444] to-[#991B1B]"
        />
      )}

      <div className="p-5 sm:p-6 flex flex-col gap-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link to={`/profile/${discussion.author?.username ?? ''}`}>
              <UserAvatar
                src={discussion.author?.avatar_url}
                name={discussion.author?.full_name ?? 'Member'}
                size="sm"
              />
            </Link>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px]">
                <Link
                  to={`/profile/${discussion.author?.username ?? ''}`}
                  className="font-semibold text-[var(--ink-primary)] hover:text-[var(--accent)] truncate transition-colors"
                >
                  {discussion.author?.full_name ?? 'Curious Mind'}
                </Link>
                <span className="text-[var(--ink-muted)]">•</span>
                <Link
                  to={`/communities/${discussion.community_id}`}
                  className="px-2 py-0.5 rounded-full bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[11px] font-medium text-[var(--accent)] hover:opacity-85 truncate"
                >
                  {discussion.community?.name ?? 'Community'}
                </Link>
              </div>
              <p className="font-mono text-[11px] text-[var(--ink-muted)] mt-0.5">
                {discussion.channel} • {formatRelativeTime(discussion.created_at)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {isAuthor && (
              <>
                <Button
                  variant="tertiary"
                  size="icon"
                  aria-label="Edit discussion"
                  onClick={() => {
                    setEditTitle(discussion.title);
                    setEditContent(discussion.content);
                    setEditOpen(true);
                  }}
                  className="w-8 h-8 text-[var(--ink-muted)]"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </Button>
                <Button
                  variant="tertiary"
                  size="icon"
                  aria-label="Delete discussion"
                  onClick={() => deleteMutation.mutate()}
                  disabled={deleteMutation.isPending}
                  className="w-8 h-8 text-red-500 hover:bg-red-500/10"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </>
            )}
            {user && !isAuthor && (
              <Button
                variant="tertiary"
                size="icon"
                aria-label="Report discussion"
                onClick={() => {
                  setReportSent(false);
                  setReportOpen(true);
                }}
                className="w-8 h-8 text-[var(--ink-muted)]"
              >
                <Flag className="w-3.5 h-3.5" />
              </Button>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          {expanded ? (
            <h1 className="font-display text-[23px] sm:text-[27px] leading-snug font-semibold text-[var(--ink-primary)]">
              {discussion.title}
            </h1>
          ) : (
            <Link to={`/discussions/${discussion.id}`} className="group">
              <h3 className="font-display text-[17.5px] leading-snug font-semibold text-[var(--ink-primary)] group-hover:text-[var(--accent)] transition-colors">
                {discussion.title}
              </h3>
            </Link>
          )}

          <p
            className={`text-[14.5px] leading-relaxed text-[var(--ink-secondary)] whitespace-pre-wrap break-words ${
              expanded ? 'max-w-[68ch]' : 'line-clamp-3'
            }`}
          >
            <LinkedText text={discussion.content} />
          </p>

          {discussion.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {discussion.tags.map((tag) => (
                <Badge key={tag}>{tag}</Badge>
              ))}
            </div>
          )}
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[var(--border-hairline)]">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!user || reactMutation.isPending}
              onClick={() => reactMutation.mutate()}
              aria-pressed={discussion.has_reacted}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-mono text-[12px] border transition-colors ${
                discussion.has_reacted
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent-border)] font-semibold'
                  : 'bg-[var(--bg-elevated)] text-[var(--ink-muted)] border-[var(--border-hairline)] hover:text-[var(--ink-primary)] hover:border-[var(--border-strong)]'
              }`}
            >
              <Lightbulb className="w-3.5 h-3.5" />
              <span className="tabular-nums">{discussion.reaction_count}</span>
            </button>

            <Link
              to={`/discussions/${discussion.id}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:border-[var(--border-strong)] font-mono text-[12px] transition-colors"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span className="tabular-nums">{discussion.comment_count} replies</span>
            </Link>

            <button
              type="button"
              onClick={handleShare}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:border-[var(--border-strong)] font-mono text-[12px] transition-colors"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Share2 className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Share'}</span>
            </button>
          </div>

          {!expanded && (
            <Link
              to={`/discussions/${discussion.id}`}
              className="text-[12.5px] font-medium text-[var(--accent)] hover:underline"
            >
              Read thread →
            </Link>
          )}
        </footer>
      </div>

      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Edit discussion">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            editMutation.mutate();
          }}
          className="flex flex-col gap-4"
        >
          <input
            type="text"
            required
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
            className="editorial-input px-3.5 py-2.5 text-[14px]"
          />
          <textarea
            rows={4}
            required
            value={editContent}
            onChange={(e) => setEditContent(e.target.value)}
            className="editorial-input p-3 text-[14px]"
          />
          <div className="flex justify-end gap-2.5">
            <Button variant="secondary" size="sm" onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={editMutation.isPending}>
              Save changes
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        title="Report discussion"
        subtitle="Select a category for moderator review."
      >
        {reportSent ? (
          <div className="flex flex-col gap-4">
            <p className="text-[14px] text-emerald-600 dark:text-emerald-400">
              Report submitted. Moderators will review this thread shortly.
            </p>
            <div className="flex justify-end">
              <Button size="sm" variant="secondary" onClick={() => setReportOpen(false)}>
                Close
              </Button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              reportMutation.mutate();
            }}
            className="flex flex-col gap-4"
          >
            <select
              value={reportCat}
              onChange={(e) => setReportCat(e.target.value as ReportCategory)}
              className="editorial-input px-3 py-2.5 text-[14px]"
            >
              <option value="spam">Spam</option>
              <option value="harassment">Harassment</option>
              <option value="hate_speech">Hate speech</option>
              <option value="misinformation">Misinformation</option>
              <option value="inappropriate_content">Inappropriate content</option>
              <option value="threats">Threats</option>
              <option value="other">Other</option>
            </select>
            <textarea
              rows={3}
              required
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Briefly describe the issue..."
              className="editorial-input p-3 text-[14px]"
            />
            <div className="flex justify-end gap-2.5">
              <Button variant="secondary" size="sm" onClick={() => setReportOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="danger" size="sm" disabled={reportMutation.isPending}>
                Submit report
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </Card>
  );
}

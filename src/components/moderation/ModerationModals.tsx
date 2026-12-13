import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileVideo,
  Flag,
  ImagePlus,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { Badge, Button, Modal } from '../ui/primitives';
import {
  ModerationOutcomeError,
  stageLabel,
  uploadAndModerateMedia,
  UploadedMediaResult,
  UploadStage,
} from '../../lib/mediaModeration';
import { submitModerationAppeal, submitReport } from '../../services/moderation.service';
import { ReportCategory, ReportTargetType } from '../../types/database';

const REPORT_CATEGORY_OPTIONS: Array<{
  value: ReportCategory;
  label: string;
  description: string;
}> = [
  {
    value: 'sexual_content',
    label: 'Explicit Sexual Content',
    description: 'Pornography, sexually explicit text, or adult solicitation.',
  },
  {
    value: 'nudity_adult',
    label: 'Nudity or Adult Imagery',
    description: 'Explicit nudity or NSFW visual media.',
  },
  {
    value: 'child_safety',
    label: 'Child Safety Violation (Zero Tolerance)',
    description: 'Any suspected exploitation, abuse, or harm involving minors.',
  },
  {
    value: 'harassment',
    label: 'Harassment or Sexual Harassment',
    description: 'Unwanted sexual advances, bullying, stalking, or targeted abuse.',
  },
  {
    value: 'hate_speech',
    label: 'Hate Speech',
    description: 'Dehumanizing attacks based on protected characteristics.',
  },
  {
    value: 'threats',
    label: 'Threats or Violence',
    description: 'Credible threats of harm, graphic violence, or self-harm.',
  },
  {
    value: 'misinformation',
    label: 'Misinformation',
    description: 'Deliberately deceptive claims presented as fact.',
  },
  {
    value: 'spam',
    label: 'Spam or Scam',
    description: 'Unsolicited promotions, phishing links, or repetitive junk.',
  },
  {
    value: 'inappropriate_content',
    label: 'Inappropriate Content',
    description: 'Violates community discussion standards.',
  },
  {
    value: 'other',
    label: 'Other Safety Issue',
    description: 'Describe what needs moderator attention.',
  },
];

export function ReportDialog({
  open,
  onClose,
  targetType,
  targetId,
  targetLabel,
  onSubmitted,
}: {
  open: boolean;
  onClose: () => void;
  targetType: ReportTargetType;
  targetId: string;
  targetLabel?: string;
  onSubmitted?: () => void;
}) {
  const { user } = useAuth();
  const [category, setCategory] = useState<ReportCategory>('sexual_content');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (reason.trim().length < 5) {
      setError('Please provide at least a short explanation (5+ characters).');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await submitReport({
        reporter_id: user.id,
        target_type: targetType,
        target_id: targetId,
        category,
        reason: reason.trim(),
      });
      setDone(true);
      onSubmitted?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit report.');
    } finally {
      setSubmitting(false);
    }
  };

  const resetAndClose = () => {
    setDone(false);
    setReason('');
    setError('');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={resetAndClose}
      title={`Report ${targetType}`}
      subtitle={targetLabel ? `Target: ${targetLabel}` : 'Reports are confidentially reviewed by Trust & Safety moderators.'}
    >
      {done ? (
        <div className="flex flex-col gap-4 py-2">
          <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-4 flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
            <div className="text-[13.5px] text-[var(--ink-primary)]">
              Thank you for keeping <strong>oneUPONzero</strong> safe. Your report has been added to the priority moderation queue.
            </div>
          </div>
          <Button variant="primary" onClick={resetAndClose} className="self-end">
            Close
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="font-mono text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
              Violation Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as ReportCategory)}
              className="w-full rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] px-3.5 py-2.5 text-[13.5px] text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent)]"
            >
              {REPORT_CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <p className="text-[12px] text-[var(--ink-muted)]">
              {REPORT_CATEGORY_OPTIONS.find((o) => o.value === category)?.description}
            </p>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="font-mono text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
              Context for Moderators
            </label>
            <textarea
              rows={3}
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Share what happened or why this violates safety standards..."
              className="w-full rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] px-3.5 py-2.5 text-[13.5px] text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>

          {error && (
            <div className="rounded-xl bg-red-500/10 border border-red-500/25 px-3.5 py-2 text-[12.5px] text-red-400">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <Button variant="secondary" onClick={resetAndClose}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" disabled={submitting}>
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Flag className="w-4 h-4" />}
              <span>{submitting ? 'Submitting...' : 'Submit Report'}</span>
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

export function AppealModal({
  open,
  onClose,
  targetType,
  targetId,
  originalReason,
  onSubmitted,
}: {
  open: boolean;
  onClose: () => void;
  targetType: 'media' | 'discussion' | 'comment' | 'profile' | 'community';
  targetId: string;
  originalReason: string;
  onSubmitted?: () => void;
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (message.trim().length < 10) {
      setError('Please write at least 10 characters explaining why this should be reconsidered.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await submitModerationAppeal({
        userId: user.id,
        targetType,
        targetId,
        originalReason,
        appealMessage: message.trim(),
      });
      queryClient.invalidateQueries({ queryKey: ['my-appeals'] });
      queryClient.invalidateQueries({ queryKey: ['admin-appeals'] });
      setSubmitted(true);
      onSubmitted?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit appeal.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleClose = () => {
    setSubmitted(false);
    setMessage('');
    setError('');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Appeal Moderation Decision"
      subtitle="Human moderators review educational, artistic, scientific, and false-positive flags."
    >
      {submitted ? (
        <div className="flex flex-col gap-4">
          <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-4 text-[13.5px] text-[var(--ink-primary)]">
            Your appeal has been queued for human moderator review. You will receive a notification once reviewed.
          </div>
          <Button variant="primary" onClick={handleClose} className="self-end">
            Done
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] p-3 text-[12.5px] text-[var(--ink-muted)]">
            <strong className="text-[var(--ink-primary)]">Decision notice:</strong> {originalReason}
          </div>
          <textarea
            rows={4}
            required
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Explain the context (e.g., scientific discussion, photography, false positive)..."
            className="w-full rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] px-3.5 py-2.5 text-[13.5px] text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent)]"
          />
          {error && <p className="text-[12.5px] text-red-400">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={handleClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={submitting}>
              {submitting ? 'Submitting...' : 'Submit Appeal'}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

export function ModerationFeedbackBanner({
  error,
  status,
  reason,
  targetType,
  targetId,
  onClear,
}: {
  error?: ModerationOutcomeError | null;
  status?: 'quarantined' | 'rejected' | 'csam_hold';
  reason?: string;
  targetType?: 'media' | 'discussion' | 'comment' | 'profile' | 'community';
  targetId?: string | null;
  onClear?: () => void;
}) {
  const { user } = useAuth();
  const [appealOpen, setAppealOpen] = useState(false);

  const activeStatus = error?.status ?? status;
  const activeReason = error?.reason ?? reason;
  const activeTargetType = error?.targetType ?? targetType ?? 'media';
  const activeTargetId = error?.targetId ?? error?.submissionId ?? targetId ?? user?.id ?? null;

  if (!activeStatus || !activeReason) return null;

  const isQuarantine = activeStatus === 'quarantined';
  const isCsam = activeStatus === 'csam_hold';

  return (
    <>
      <div
        className={`rounded-xl border p-3.5 flex flex-col gap-2 text-[13px] ${
          isQuarantine
            ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
            : 'bg-red-500/10 border-red-500/30 text-red-200'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2.5">
            {isQuarantine ? (
              <Clock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            ) : (
              <ShieldAlert className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            )}
            <div className="flex flex-col gap-0.5">
              <span className="font-semibold text-[var(--ink-primary)]">
                {isCsam
                  ? 'Zero-Tolerance Child Safety Hold'
                  : isQuarantine
                  ? 'Held Privately for Safety Review'
                  : 'Blocked by Safety Policy'}
              </span>
              <span className="text-[var(--ink-secondary)]">{activeReason}</span>
            </div>
          </div>
          {onClear && (
            <button
              type="button"
              onClick={onClear}
              className="text-[11px] font-mono text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
            >
              Dismiss
            </button>
          )}
        </div>

        {!isCsam && activeTargetId && (
          <div className="flex items-center justify-end">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setAppealOpen(true)}
            >
              Appeal Decision
            </Button>
          </div>
        )}
      </div>

      {activeTargetId && (
        <AppealModal
          open={appealOpen}
          onClose={() => setAppealOpen(false)}
          targetType={activeTargetType}
          targetId={activeTargetId}
          originalReason={activeReason}
        />
      )}
    </>
  );
}

export function MediaAttachmentPicker({
  items,
  onChange,
  associatedText = '',
  maxItems = 3,
}: {
  items: UploadedMediaResult[];
  onChange: (next: UploadedMediaResult[]) => void;
  associatedText?: string;
  maxItems?: number;
}) {
  const { user } = useAuth();
  const [stage, setStage] = useState<UploadStage>('idle');
  const [feedbackError, setFeedbackError] = useState<ModerationOutcomeError | null>(null);
  const [plainError, setPlainError] = useState('');

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !user) return;

    setFeedbackError(null);
    setPlainError('');
    try {
      const uploaded = await uploadAndModerateMedia({
        userId: user.id,
        file,
        purpose: 'discussion_media',
        associatedText,
        onStageChange: setStage,
      });
      onChange([...items, uploaded]);
      window.setTimeout(() => setStage('idle'), 1200);
    } catch (err) {
      if (err instanceof ModerationOutcomeError) {
        setFeedbackError(err);
      } else {
        setPlainError(err instanceof Error ? err.message : 'Upload failed safety screening.');
      }
      setStage('idle');
    }
  };

  const removeItem = (submissionId: string) => {
    onChange(items.filter((i) => i.submissionId !== submissionId));
  };

  const isBusy =
    stage === 'validating' ||
    stage === 'extracting_frames' ||
    stage === 'uploading_quarantine' ||
    stage === 'scanning_ai';

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
          Media Attachments (AI Moderated Before Publication)
        </span>
        {items.length < maxItems && (
          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] text-[12px] font-medium text-[var(--ink-primary)] cursor-pointer transition-colors">
            {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent)]" /> : <ImagePlus className="w-3.5 h-3.5 text-[var(--accent)]" />}
            <span>{isBusy ? stageLabel(stage) : 'Attach Image or Video'}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
              disabled={isBusy}
              onChange={handleFileSelect}
              className="hidden"
            />
          </label>
        )}
      </div>

      {isBusy && (
        <div className="rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] px-3 py-2 flex items-center gap-2 text-[12.5px] text-[var(--ink-secondary)]">
          <Loader2 className="w-4 h-4 animate-spin text-[var(--accent)]" />
          <span>{stageLabel(stage)}</span>
        </div>
      )}

      {feedbackError && (
        <ModerationFeedbackBanner
          error={feedbackError}
          onClear={() => setFeedbackError(null)}
        />
      )}

      {plainError && (
        <div className="rounded-xl bg-red-500/10 border border-red-500/25 px-3 py-2 flex items-center gap-2 text-[12.5px] text-red-400">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{plainError}</span>
        </div>
      )}

      {items.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {items.map((item) => (
            <div
              key={item.submissionId}
              className="relative rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-2 flex flex-col gap-1.5"
            >
              {item.status === 'approved' && item.publicUrl ? (
                item.mediaType === 'video' ? (
                  <video
                    src={item.publicUrl}
                    controls
                    className="w-full h-24 object-cover rounded-lg bg-black"
                  />
                ) : (
                  <img
                    src={item.publicUrl}
                    alt="Approved attachment"
                    className="w-full h-24 object-cover rounded-lg"
                  />
                )
              ) : (
                <div className="w-full h-24 rounded-lg bg-[var(--bg-card)] border border-dashed border-amber-500/40 flex flex-col items-center justify-center gap-1 text-center px-2">
                  <FileVideo className="w-5 h-5 text-amber-400" />
                  <span className="text-[11px] text-amber-300 font-medium">Held for Review</span>
                </div>
              )}

              <div className="flex items-center justify-between gap-1">
                <Badge variant={item.status === 'approved' ? 'success' : 'muted'}>
                  {item.status === 'approved' ? (
                    <>
                      <CheckCircle2 className="w-3 h-3" /> Safe
                    </>
                  ) : (
                    <>
                      <Clock className="w-3 h-3" /> Quarantined
                    </>
                  )}
                </Badge>
                <button
                  type="button"
                  onClick={() => removeItem(item.submissionId)}
                  aria-label="Remove attachment"
                  className="p-1 text-[var(--ink-muted)] hover:text-red-400 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

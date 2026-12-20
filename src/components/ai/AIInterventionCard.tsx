import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  Check,
  ExternalLink,
  Flag,
  HelpCircle,
  MessageSquareQuote,
  Scale,
  SearchCheck,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  X,
} from 'lucide-react';
import {
  AI_MODE_META,
  CLAIM_CLASSIFICATION_LABELS,
  getBotEmotionForMode,
} from '../../lib/aiCompanion';
import { formatRelativeTime } from '../../lib/utils';
import { AIIntervention } from '../../types/database';
import { Badge, Button } from '../ui/primitives';
import { AIBotAvatar } from './AIBotAvatar';

interface AIInterventionCardProps {
  intervention: AIIntervention;
  currentUserId: string;
  onUseSuggestedQuestion: (question: string) => void;
  onFollowUp: (action: 'another_perspective' | 'clarify' | 'fact_check', focus: string) => void;
  onFeedback: (rating: 'helpful' | 'not_helpful') => void;
  onDismiss: () => void;
  onReport: (reason: string) => Promise<void>;
}

export function AIInterventionCard({
  intervention,
  currentUserId,
  onUseSuggestedQuestion,
  onFollowUp,
  onFeedback,
  onDismiss,
  onReport,
}: AIInterventionCardProps) {
  const prefersReduced = useReducedMotion();
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reporting, setReporting] = useState(false);

  const modeMeta = AI_MODE_META[intervention.mode];
  const myFeedback = intervention.feedback?.find((fb) => fb.user_id === currentUserId);
  const payload = intervention.structured_payload ?? {};
  const botEmotion =
    myFeedback?.rating === 'helpful'
      ? 'happy'
      : myFeedback?.rating === 'not_helpful'
      ? 'concerned'
      : getBotEmotionForMode(intervention.mode);

  return (
    <motion.article
      initial={prefersReduced ? false : { opacity: 0, y: 10, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      aria-label={`oneUPONzero AI ${modeMeta.label} insight`}
      className="relative rounded-2xl bg-[var(--bg-card)] backdrop-blur-md border border-[var(--accent-border)] shadow-[var(--shadow-card)] text-[var(--ink-primary)] overflow-hidden"
    >
      <div
        aria-hidden="true"
        className="h-[2px] w-full bg-gradient-to-r from-[#FB7185] via-[#EF4444] to-[#991B1B]"
      />

      <div className="p-4 sm:p-5 flex flex-col gap-3.5">
        <header className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <AIBotAvatar emotion={botEmotion} size="md" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-display text-[13.5px] font-semibold text-[var(--ink-primary)]">
                  oneUPONzero AI
                </span>
                <Badge variant="primary">AI · {modeMeta.label}</Badge>
                {intervention.topic && (
                  <Badge variant="default" className="truncate max-w-[200px]">
                    {intervention.topic}
                  </Badge>
                )}
              </div>
              <p className="font-mono text-[10.5px] text-[var(--ink-muted)] mt-0.5">
                Your third perspective · {Math.round(intervention.confidence * 100)}% confidence ·{' '}
                {formatRelativeTime(intervention.created_at)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss AI intervention"
            title="Dismiss"
            className="w-7 h-7 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:border-[var(--border-strong)] flex items-center justify-center transition-colors shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </header>

        <div className="text-[13.5px] leading-relaxed text-[var(--ink-primary)]">
          {intervention.message}
        </div>

        {intervention.summary && (
          <div className="rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] px-3.5 py-2.5 text-[12.5px] text-[var(--ink-secondary)]">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--accent)] block mb-1">
              Synthesis
            </span>
            {intervention.summary}
          </div>
        )}

        {payload.main_disagreement && (
          <div className="rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] p-3.5 flex flex-col gap-2 text-[12.5px]">
            <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[var(--accent)]">
              <Scale className="w-3.5 h-3.5" />
              <span>Disagreement map</span>
            </div>
            <p className="text-[var(--ink-primary)] font-medium">{payload.main_disagreement}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-1">
              {payload.participant_a_reasoning && (
                <div className="rounded-lg bg-[var(--bg-card)] border border-[var(--border-hairline)] p-2.5">
                  <span className="font-mono text-[10px] text-[var(--accent)] block mb-0.5">
                    Participant A reasoning
                  </span>
                  <p className="text-[var(--ink-secondary)]">{payload.participant_a_reasoning}</p>
                </div>
              )}
              {payload.participant_b_reasoning && (
                <div className="rounded-lg bg-[var(--bg-card)] border border-[var(--border-hairline)] p-2.5">
                  <span className="font-mono text-[10px] text-[var(--ink-muted)] block mb-0.5">
                    Participant B reasoning
                  </span>
                  <p className="text-[var(--ink-secondary)]">{payload.participant_b_reasoning}</p>
                </div>
              )}
            </div>
            {payload.points_of_agreement && payload.points_of_agreement.length > 0 && (
              <p className="text-[12px] text-emerald-600 dark:text-emerald-400">
                <strong>Shared ground:</strong> {payload.points_of_agreement.join(' · ')}
              </p>
            )}
            {payload.points_requiring_clarification &&
              payload.points_requiring_clarification.length > 0 && (
                <p className="text-[12px] text-[var(--ink-muted)]">
                  <strong>Needs clarification:</strong>{' '}
                  {payload.points_requiring_clarification.join(' · ')}
                </p>
              )}
          </div>
        )}

        {payload.alternative_perspective && (
          <div className="rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] p-3.5 flex flex-col gap-1.5 text-[12.5px]">
            {payload.original_claim && (
              <p className="text-[var(--ink-muted)]">
                <strong className="text-[var(--accent)]">Claim examined:</strong>{' '}
                {payload.original_claim}
              </p>
            )}
            <p className="text-[var(--ink-primary)]">
              <strong className="text-[var(--accent)]">Alternative lens:</strong>{' '}
              {payload.alternative_perspective}
            </p>
            {payload.supporting_reasoning && (
              <p className="text-[var(--ink-secondary)]">{payload.supporting_reasoning}</p>
            )}
            {payload.evidence_or_uncertainty && (
              <p className="text-[12px] text-[var(--ink-muted)]">
                <strong>Evidence / uncertainty:</strong> {payload.evidence_or_uncertainty}
              </p>
            )}
          </div>
        )}

        {payload.intellectual_connection && (
          <div className="rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] p-3.5 flex flex-col gap-1.5 text-[12.5px]">
            {payload.disciplines && payload.disciplines.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {payload.disciplines.map((d) => (
                  <Badge key={d} variant="primary">
                    {d}
                  </Badge>
                ))}
              </div>
            )}
            <p className="text-[var(--ink-secondary)]">{payload.intellectual_connection}</p>
          </div>
        )}

        {(payload.claim_classification ||
          (payload.retrieved_evidence && payload.retrieved_evidence.length > 0) ||
          payload.model_interpretation) && (
          <div className="rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] p-3.5 flex flex-col gap-2 text-[12.5px]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[var(--accent)]">
                <SearchCheck className="w-3.5 h-3.5" />
                <span>Fact Explorer</span>
              </span>
              {payload.claim_classification && (
                <Badge variant="primary">
                  {CLAIM_CLASSIFICATION_LABELS[payload.claim_classification]}
                </Badge>
              )}
            </div>

            {payload.retrieved_evidence && payload.retrieved_evidence.length > 0 ? (
              <div className="flex flex-col gap-1.5">
                <span className="font-mono text-[10px] uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  Retrieved external evidence
                </span>
                {payload.retrieved_evidence.map((ev, i) => (
                  <a
                    key={`${ev.url}-${i}`}
                    href={ev.url}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-lg bg-[var(--bg-card)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] p-2 flex items-start justify-between gap-2 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-[12px] font-medium text-[var(--ink-primary)] truncate">
                        [{ev.source}] {ev.title}
                      </p>
                      {ev.snippet && (
                        <p className="text-[11px] text-[var(--ink-muted)] line-clamp-2 mt-0.5">
                          {ev.snippet}
                        </p>
                      )}
                    </div>
                    <ExternalLink className="w-3.5 h-3.5 text-[var(--accent)] shrink-0 mt-0.5" />
                  </a>
                ))}
              </div>
            ) : (
              <p className="text-[11.5px] text-amber-600 dark:text-amber-300">
                No external database sources were retrieved for this claim — treat analysis below as
                model interpretation requiring primary verification.
              </p>
            )}

            {payload.model_interpretation && (
              <div className="pt-1 border-t border-[var(--border-hairline)]">
                <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--ink-muted)] block mb-0.5">
                  Model interpretation (distinct from retrieved sources)
                </span>
                <p className="text-[var(--ink-secondary)]">{payload.model_interpretation}</p>
              </div>
            )}
          </div>
        )}

        {intervention.perspectives && intervention.perspectives.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {intervention.perspectives.map((p, idx) => (
              <div
                key={`${p.label}-${idx}`}
                className="rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] p-3 flex flex-col gap-1"
              >
                <span className="font-mono text-[10.5px] uppercase tracking-wider text-[var(--accent)]">
                  {p.label}
                </span>
                <p className="text-[12.5px] font-medium text-[var(--ink-primary)]">{p.viewpoint}</p>
                <p className="text-[12px] text-[var(--ink-secondary)]">{p.reasoning}</p>
              </div>
            ))}
          </div>
        )}

        {intervention.suggested_question && (
          <button
            type="button"
            onClick={() => onUseSuggestedQuestion(intervention.suggested_question)}
            className="text-left rounded-xl bg-[var(--accent-soft)] hover:bg-[var(--accent)]/15 border border-[var(--accent-border)] px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors group"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <MessageSquareQuote className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
              <div>
                <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--accent)] block">
                  Explore next (click to reply)
                </span>
                <span className="text-[13px] text-[var(--ink-primary)] font-medium">
                  {intervention.suggested_question}
                </span>
              </div>
            </div>
            <Sparkles className="w-3.5 h-3.5 text-[var(--accent)] opacity-75 group-hover:opacity-100 shrink-0" />
          </button>
        )}

        <footer className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-hairline)]">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                onFollowUp(
                  'another_perspective',
                  `Explore another angle on: ${intervention.topic || intervention.summary}`
                )
              }
              className="px-2.5 py-1 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-[11px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-[var(--border-strong)] transition-colors"
            >
              Another perspective
            </button>
            <button
              type="button"
              onClick={() =>
                onFollowUp(
                  'clarify',
                  `Clarify key assumptions in: ${intervention.topic || intervention.summary}`
                )
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-[11px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-[var(--border-strong)] transition-colors"
            >
              <HelpCircle className="w-3 h-3 text-[var(--accent)]" />
              <span>Clarify</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onFollowUp(
                  'fact_check',
                  intervention.topic || intervention.summary || intervention.message
                )
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-[11px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-[var(--border-strong)] transition-colors"
            >
              <SearchCheck className="w-3 h-3 text-[var(--accent)]" />
              <span>Fact check</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onFeedback('helpful')}
              aria-pressed={myFeedback?.rating === 'helpful'}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] transition-colors ${
                myFeedback?.rating === 'helpful'
                  ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-600 dark:text-emerald-400'
                  : 'bg-[var(--bg-elevated)] border-[var(--border-hairline)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {myFeedback?.rating === 'helpful' ? (
                <Check className="w-3 h-3" />
              ) : (
                <ThumbsUp className="w-3 h-3" />
              )}
              <span>Helpful</span>
            </button>
            <button
              type="button"
              onClick={() => onFeedback('not_helpful')}
              aria-pressed={myFeedback?.rating === 'not_helpful'}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] transition-colors ${
                myFeedback?.rating === 'not_helpful'
                  ? 'bg-amber-500/15 border-amber-500/35 text-amber-600 dark:text-amber-300'
                  : 'bg-[var(--bg-elevated)] border-[var(--border-hairline)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <ThumbsDown className="w-3 h-3" />
              <span>Not helpful</span>
            </button>
            <button
              type="button"
              onClick={() => setReportOpen((prev) => !prev)}
              aria-label="Report AI intervention"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-[11px] text-[var(--ink-muted)] hover:text-red-500 hover:border-red-500/35 transition-colors"
            >
              <Flag className="w-3 h-3" />
              <span>Report</span>
            </button>
          </div>
        </footer>

        {reportOpen && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setReporting(true);
              try {
                await onReport(reportReason);
                setReportOpen(false);
                setReportReason('');
              } finally {
                setReporting(false);
              }
            }}
            className="rounded-xl bg-[var(--bg-elevated)] border border-red-500/30 p-3 flex flex-col sm:flex-row gap-2"
          >
            <input
              type="text"
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Why are you reporting this AI response?"
              className="editorial-input flex-1 px-3 py-1.5 text-[12px]"
            />
            <div className="flex gap-2">
              <Button type="submit" size="sm" variant="danger" disabled={reporting}>
                {reporting ? 'Sending...' : 'Submit report'}
              </Button>
              <Button size="sm" variant="secondary" onClick={() => setReportOpen(false)}>
                Cancel
              </Button>
            </div>
          </form>
        )}
      </div>
    </motion.article>
  );
}

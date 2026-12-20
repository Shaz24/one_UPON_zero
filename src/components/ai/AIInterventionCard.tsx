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
      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
      aria-label={`oneUPONzero AI ${modeMeta.label} insight`}
      className="relative rounded-2xl bg-gradient-to-br from-[#090D16]/95 via-[#101827]/95 to-[#151E30]/95 backdrop-blur-xl border border-[#398BFF]/35 shadow-[0_12px_36px_rgba(9,13,22,0.55),0_0_24px_rgba(57,139,255,0.14)] text-[#EFF6FF] overflow-hidden"
    >
      {/* Distinct AI top glow accent */}
      <div
        aria-hidden="true"
        className="h-[2px] w-full bg-gradient-to-r from-[#398BFF] via-[#65C9FF] to-[#9AABFF]"
      />

      <div className="p-4 sm:p-5 flex flex-col gap-3.5">
        {/* Header: AI Avatar + Identity + Mode Label + Dismiss */}
        <header className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <AIBotAvatar emotion={botEmotion} size="md" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-display text-[13.5px] font-semibold text-white keep-white">
                  oneUPONzero AI
                </span>
                <span className="px-2 py-0.5 rounded-full bg-[#398BFF]/20 border border-[#65C9FF]/40 font-mono text-[10px] uppercase tracking-wider text-[#65C9FF]">
                  AI · {modeMeta.label}
                </span>
                {intervention.topic && (
                  <span className="px-2 py-0.5 rounded-full bg-[#151E30] border border-[#398BFF]/25 font-mono text-[10px] text-[#9AABFF] truncate max-w-[200px]">
                    {intervention.topic}
                  </span>
                )}
              </div>
              <p className="font-mono text-[10.5px] text-[#9AABFF]/85 mt-0.5">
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
            className="w-7 h-7 rounded-lg bg-[#151E30] border border-[#398BFF]/20 text-[#9AABFF] hover:text-white hover:border-[#65C9FF]/45 flex items-center justify-center transition-colors shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </header>

        {/* Main AI Message */}
        <div className="text-[13.5px] leading-relaxed text-[#E6F0FF]">{intervention.message}</div>

        {/* Summary & Mode-specific Structured Insights */}
        {intervention.summary && (
          <div className="rounded-xl bg-[#090D16]/75 border border-[#398BFF]/20 px-3.5 py-2.5 text-[12.5px] text-[#B9CEFF]">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#65C9FF] block mb-1">
              Synthesis
            </span>
            {intervention.summary}
          </div>
        )}

        {/* Mode 2: Perspective Bridge Details */}
        {payload.main_disagreement && (
          <div className="rounded-xl bg-[#090D16]/75 border border-[#398BFF]/20 p-3.5 flex flex-col gap-2 text-[12.5px]">
            <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[#65C9FF]">
              <Scale className="w-3.5 h-3.5" />
              <span>Disagreement map</span>
            </div>
            <p className="text-[#E6F0FF] font-medium">{payload.main_disagreement}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-1">
              {payload.participant_a_reasoning && (
                <div className="rounded-lg bg-[#151E30]/90 border border-[#398BFF]/20 p-2.5">
                  <span className="font-mono text-[10px] text-[#65C9FF] block mb-0.5">
                    Participant A reasoning
                  </span>
                  <p className="text-[#D2E3FF]">{payload.participant_a_reasoning}</p>
                </div>
              )}
              {payload.participant_b_reasoning && (
                <div className="rounded-lg bg-[#151E30]/90 border border-[#398BFF]/20 p-2.5">
                  <span className="font-mono text-[10px] text-[#9AABFF] block mb-0.5">
                    Participant B reasoning
                  </span>
                  <p className="text-[#D2E3FF]">{payload.participant_b_reasoning}</p>
                </div>
              )}
            </div>
            {payload.points_of_agreement && payload.points_of_agreement.length > 0 && (
              <p className="text-[12px] text-emerald-300">
                <strong>Shared ground:</strong> {payload.points_of_agreement.join(' · ')}
              </p>
            )}
            {payload.points_requiring_clarification &&
              payload.points_requiring_clarification.length > 0 && (
                <p className="text-[12px] text-[#9AABFF]">
                  <strong>Needs clarification:</strong>{' '}
                  {payload.points_requiring_clarification.join(' · ')}
                </p>
              )}
          </div>
        )}

        {/* Mode 3: Devil's Advocate Details */}
        {payload.alternative_perspective && (
          <div className="rounded-xl bg-[#090D16]/75 border border-[#398BFF]/20 p-3.5 flex flex-col gap-1.5 text-[12.5px]">
            {payload.original_claim && (
              <p className="text-[#9AABFF]">
                <strong className="text-[#65C9FF]">Claim examined:</strong> {payload.original_claim}
              </p>
            )}
            <p className="text-[#E6F0FF]">
              <strong className="text-[#65C9FF]">Alternative lens:</strong>{' '}
              {payload.alternative_perspective}
            </p>
            {payload.supporting_reasoning && (
              <p className="text-[#D2E3FF]">{payload.supporting_reasoning}</p>
            )}
            {payload.evidence_or_uncertainty && (
              <p className="text-[12px] text-[#9AABFF]">
                <strong>Evidence / uncertainty:</strong> {payload.evidence_or_uncertainty}
              </p>
            )}
          </div>
        )}

        {/* Mode 4: Knowledge Connector Details */}
        {payload.intellectual_connection && (
          <div className="rounded-xl bg-[#090D16]/75 border border-[#398BFF]/20 p-3.5 flex flex-col gap-1.5 text-[12.5px]">
            {payload.disciplines && payload.disciplines.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {payload.disciplines.map((d) => (
                  <span
                    key={d}
                    className="px-2 py-0.5 rounded-full bg-[#398BFF]/15 border border-[#65C9FF]/30 font-mono text-[10px] text-[#65C9FF]"
                  >
                    {d}
                  </span>
                ))}
              </div>
            )}
            <p className="text-[#D2E3FF]">{payload.intellectual_connection}</p>
          </div>
        )}

        {/* Mode 5: Fact Explorer Details (strictly separates retrieved evidence vs model interpretation) */}
        {(payload.claim_classification ||
          (payload.retrieved_evidence && payload.retrieved_evidence.length > 0) ||
          payload.model_interpretation) && (
          <div className="rounded-xl bg-[#090D16]/75 border border-[#398BFF]/25 p-3.5 flex flex-col gap-2 text-[12.5px]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[#65C9FF]">
                <SearchCheck className="w-3.5 h-3.5" />
                <span>Fact Explorer</span>
              </span>
              {payload.claim_classification && (
                <span className="px-2 py-0.5 rounded-full bg-[#398BFF]/20 border border-[#65C9FF]/40 font-mono text-[10px] text-[#65C9FF]">
                  {CLAIM_CLASSIFICATION_LABELS[payload.claim_classification]}
                </span>
              )}
            </div>

            {payload.retrieved_evidence && payload.retrieved_evidence.length > 0 ? (
              <div className="flex flex-col gap-1.5">
                <span className="font-mono text-[10px] uppercase tracking-wider text-emerald-300">
                  Retrieved external evidence
                </span>
                {payload.retrieved_evidence.map((ev, i) => (
                  <a
                    key={`${ev.url}-${i}`}
                    href={ev.url}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-lg bg-[#151E30]/90 border border-[#398BFF]/20 hover:border-[#65C9FF]/50 p-2 flex items-start justify-between gap-2 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-[12px] font-medium text-[#E8F4FF] truncate">
                        [{ev.source}] {ev.title}
                      </p>
                      {ev.snippet && (
                        <p className="text-[11px] text-[#9AABFF] line-clamp-2 mt-0.5">{ev.snippet}</p>
                      )}
                    </div>
                    <ExternalLink className="w-3.5 h-3.5 text-[#65C9FF] shrink-0 mt-0.5" />
                  </a>
                ))}
              </div>
            ) : (
              <p className="text-[11.5px] text-amber-200/90">
                No external database sources were retrieved for this claim — treat analysis below as
                model interpretation requiring primary verification.
              </p>
            )}

            {payload.model_interpretation && (
              <div className="pt-1 border-t border-white/10">
                <span className="font-mono text-[10px] uppercase tracking-wider text-[#9AABFF] block mb-0.5">
                  Model interpretation (distinct from retrieved sources)
                </span>
                <p className="text-[#D2E3FF]">{payload.model_interpretation}</p>
              </div>
            )}
          </div>
        )}

        {/* Relevant Perspectives List */}
        {intervention.perspectives && intervention.perspectives.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {intervention.perspectives.map((p, idx) => (
              <div
                key={`${p.label}-${idx}`}
                className="rounded-xl bg-[#151E30]/80 border border-[#398BFF]/20 p-3 flex flex-col gap-1"
              >
                <span className="font-mono text-[10.5px] uppercase tracking-wider text-[#65C9FF]">
                  {p.label}
                </span>
                <p className="text-[12.5px] font-medium text-[#EFF6FF]">{p.viewpoint}</p>
                <p className="text-[12px] text-[#B9CEFF]">{p.reasoning}</p>
              </div>
            ))}
          </div>
        )}

        {/* Suggested Question */}
        {intervention.suggested_question && (
          <button
            type="button"
            onClick={() => onUseSuggestedQuestion(intervention.suggested_question)}
            className="text-left rounded-xl bg-[#398BFF]/12 hover:bg-[#398BFF]/20 border border-[#65C9FF]/35 px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors group"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <MessageSquareQuote className="w-4 h-4 text-[#65C9FF] shrink-0 mt-0.5" />
              <div>
                <span className="font-mono text-[10px] uppercase tracking-wider text-[#65C9FF] block">
                  Explore next (click to reply)
                </span>
                <span className="text-[13px] text-white keep-white">
                  {intervention.suggested_question}
                </span>
              </div>
            </div>
            <Sparkles className="w-3.5 h-3.5 text-[#65C9FF] opacity-70 group-hover:opacity-100 shrink-0" />
          </button>
        )}

        {/* Footer Actions: Follow-ups, Feedback, Report */}
        <footer className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#398BFF]/20">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                onFollowUp('another_perspective', `Explore another angle on: ${intervention.topic || intervention.summary}`)
              }
              className="px-2.5 py-1 rounded-lg bg-[#151E30] border border-[#398BFF]/25 text-[11px] text-[#D8E7FF] hover:border-[#65C9FF]/50"
            >
              Another perspective
            </button>
            <button
              type="button"
              onClick={() =>
                onFollowUp('clarify', `Clarify key assumptions in: ${intervention.topic || intervention.summary}`)
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#151E30] border border-[#398BFF]/25 text-[11px] text-[#D8E7FF] hover:border-[#65C9FF]/50"
            >
              <HelpCircle className="w-3 h-3 text-[#65C9FF]" />
              <span>Clarify</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onFollowUp('fact_check', intervention.topic || intervention.summary || intervention.message)
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#151E30] border border-[#398BFF]/25 text-[11px] text-[#D8E7FF] hover:border-[#65C9FF]/50"
            >
              <SearchCheck className="w-3 h-3 text-[#65C9FF]" />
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
                  ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                  : 'bg-[#151E30] border-[#398BFF]/20 text-[#9AABFF] hover:text-white'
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
                  ? 'bg-amber-500/20 border-amber-400/40 text-amber-200'
                  : 'bg-[#151E30] border-[#398BFF]/20 text-[#9AABFF] hover:text-white'
              }`}
            >
              <ThumbsDown className="w-3 h-3" />
              <span>Not helpful</span>
            </button>
            <button
              type="button"
              onClick={() => setReportOpen((prev) => !prev)}
              aria-label="Report AI intervention"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#151E30] border border-[#398BFF]/20 text-[11px] text-[#9AABFF] hover:text-red-300 hover:border-red-400/40"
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
            className="rounded-xl bg-[#090D16]/90 border border-red-400/30 p-3 flex flex-col sm:flex-row gap-2"
          >
            <input
              type="text"
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Why are you reporting this AI response?"
              className="flex-1 rounded-lg bg-[#151E30] border border-white/10 px-3 py-1.5 text-[12px] text-white"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={reporting}
                className="px-3 py-1.5 rounded-lg bg-red-600 text-white keep-white text-[12px] font-medium"
              >
                {reporting ? 'Sending...' : 'Submit report'}
              </button>
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="px-2.5 py-1.5 rounded-lg bg-[#151E30] text-[#9AABFF] text-[12px]"
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>
    </motion.article>
  );
}

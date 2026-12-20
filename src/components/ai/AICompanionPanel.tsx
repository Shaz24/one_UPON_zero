import { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  CheckCircle2,
  Compass,
  Lightbulb,
  PauseCircle,
  PlayCircle,
  Scale,
  SearchCheck,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  AI_MODE_META,
  AI_MODES,
  AICompanionStatusSummary,
  BOT_EMOTION_LABELS,
  evaluateAICompanionStatus,
  getBotEmotionForStatus,
} from '../../lib/aiCompanion';
import { AIConversationSettings, AIMode, AIUsageLimit } from '../../types/database';
import { Badge, Button } from '../ui/primitives';
import { AIBotAvatar } from './AIBotAvatar';

interface AICompanionTriggerButtonProps {
  settings: AIConversationSettings | null | undefined;
  currentUserId: string | undefined;
  open: boolean;
  isBusy?: boolean;
  hasError?: boolean;
  onToggle: () => void;
}

export function AICompanionTriggerButton({
  settings,
  currentUserId,
  open,
  isBusy = false,
  hasError = false,
  onToggle,
}: AICompanionTriggerButtonProps) {
  const status = evaluateAICompanionStatus(settings, currentUserId);
  const emotion = getBotEmotionForStatus(status.statusCode, isBusy, hasError);

  const pillLabel = isBusy
    ? 'Thinking'
    : status.active
    ? 'Active'
    : status.statusCode === 'paused'
    ? 'Paused'
    : status.statusCode === 'disabled'
    ? 'Off'
    : 'Setup';

  const dotColor = isBusy
    ? 'bg-[var(--accent)] animate-pulse'
    : status.active
    ? 'bg-emerald-500'
    : status.statusCode === 'awaiting_consent'
    ? 'bg-amber-500'
    : 'bg-[var(--ink-muted)]';

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      aria-label="Toggle oneUPONzero AI Companion menu"
      className={`inline-flex items-center gap-2 h-9 pl-1.5 pr-2.5 rounded-xl border text-[12.5px] font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
        open || status.active
          ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--ink-primary)]'
          : 'bg-[var(--bg-elevated)] border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-[var(--border-strong)]'
      }`}
    >
      <AIBotAvatar
        emotion={emotion}
        size="xs"
        animated={false}
        className="w-6 h-6 rounded-lg border-[var(--border-hairline)]"
      />
      <span className="hidden sm:inline font-display font-semibold tracking-tight">
        oneUPONzero AI
      </span>
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[var(--bg-card)] border border-[var(--border-hairline)] font-mono text-[10px] text-[var(--ink-secondary)]">
        <span aria-hidden="true" className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />
        <span>{pillLabel}</span>
      </span>
    </button>
  );
}

interface AICompanionPanelProps {
  open: boolean;
  onClose: () => void;
  settings: AIConversationSettings | null | undefined;
  usage: AIUsageLimit | null | undefined;
  currentUserId: string;
  partnerName: string;
  busyAction: string | null;
  errorMessage: string | null;
  onUpdateSettings: (updates: {
    consent?: boolean;
    enabled?: boolean;
    pause_minutes?: number;
    revival_enabled?: boolean;
    perspective_bridge_enabled?: boolean;
    devils_advocate_enabled?: boolean;
    knowledge_connector_enabled?: boolean;
    fact_explorer_enabled?: boolean;
    revival_inactivity_minutes?: number;
    revival_min_messages?: number;
    cooldown_seconds?: number;
    retention_days?: number;
  }) => Promise<void>;
  onAskAI: (params: {
    action: 'ask_ai' | 'another_perspective' | 'clarify' | 'fact_check';
    mode?: AIMode;
    promptFocus?: string;
  }) => Promise<void>;
  onDeleteHistory: () => Promise<void>;
}

const MODE_ICONS: Record<AIMode, typeof Sparkles> = {
  conversation_revival: Sparkles,
  perspective_bridge: Scale,
  devils_advocate: Compass,
  knowledge_connector: Lightbulb,
  fact_explorer: SearchCheck,
};

function statusBadgeVariant(
  status: AICompanionStatusSummary['statusCode']
): 'success' | 'primary' | 'muted' | 'default' {
  switch (status) {
    case 'active':
      return 'success';
    case 'awaiting_consent':
      return 'primary';
    case 'paused':
    case 'disabled':
      return 'muted';
  }
}

export function AICompanionPanel({
  open,
  onClose,
  settings,
  usage,
  currentUserId,
  partnerName,
  busyAction,
  errorMessage,
  onUpdateSettings,
  onAskAI,
  onDeleteHistory,
}: AICompanionPanelProps) {
  const prefersReduced = useReducedMotion();
  const [promptFocus, setPromptFocus] = useState('');
  const [selectedAskMode, setSelectedAskMode] = useState<AIMode>('perspective_bridge');
  const [showThresholds, setShowThresholds] = useState(false);

  const status = evaluateAICompanionStatus(settings, currentUserId);
  const botEmotion = getBotEmotionForStatus(
    status.statusCode,
    busyAction !== null && busyAction !== 'settings',
    Boolean(errorMessage)
  );

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          initial={prefersReduced ? false : { opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={prefersReduced ? undefined : { opacity: 0, y: -6 }}
          transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          aria-label="oneUPONzero AI Companion settings and controls"
          className="rounded-2xl bg-[var(--bg-card)] backdrop-blur-xl border border-[var(--border-hairline)] shadow-[var(--shadow-card)] text-[var(--ink-primary)] overflow-hidden"
        >
          <div
            aria-hidden="true"
            className="h-[2px] w-full bg-gradient-to-r from-[#FB7185] via-[#EF4444] to-[#991B1B]"
          />

          <div className="p-4 flex flex-col gap-3.5">
            {/* Compact Header (single-row with right-aligned close button) */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <AIBotAvatar emotion={botEmotion} size="md" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-[14.5px] font-semibold text-[var(--ink-primary)]">
                      oneUPONzero AI
                    </h3>
                    <Badge variant={statusBadgeVariant(status.statusCode)}>{status.label}</Badge>
                  </div>
                  <p className="text-[11.5px] text-[var(--ink-muted)] truncate">
                    Your third perspective · {BOT_EMOTION_LABELS[botEmotion]}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close AI Companion panel"
                className="w-8 h-8 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:border-[var(--border-strong)] flex items-center justify-center transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {errorMessage && (
              <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-3.5 py-2 text-[12.5px] text-red-500">
                {errorMessage}
              </div>
            )}

            {/* Consent & Participation Controls */}
            <div className="rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] p-3 flex flex-col gap-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="inline-flex items-center gap-1.5 text-[12px] text-[var(--ink-secondary)]">
                  <ShieldCheck className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  <span>
                    Requires consent from both you and <strong>{partnerName}</strong>.
                  </span>
                </p>
                <div className="flex items-center gap-1.5 font-mono text-[10.5px]">
                  <Badge variant={status.myConsent ? 'success' : 'muted'}>
                    <CheckCircle2 className="w-3 h-3" />
                    You: {status.myConsent ? 'Consented' : 'Off'}
                  </Badge>
                  <Badge variant={status.partnerConsent ? 'success' : 'muted'}>
                    Partner: {status.partnerConsent ? 'Consented' : 'Pending'}
                  </Badge>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant={status.myConsent ? 'secondary' : 'primary'}
                  disabled={busyAction !== null}
                  onClick={() => onUpdateSettings({ consent: !status.myConsent })}
                >
                  {status.myConsent ? 'Withdraw consent' : 'Give explicit consent'}
                </Button>

                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busyAction !== null}
                  onClick={() => onUpdateSettings({ enabled: !status.myEnabled })}
                >
                  {status.myEnabled ? 'Disable AI' : 'Enable AI'}
                </Button>

                <Button
                  size="sm"
                  variant="tertiary"
                  disabled={busyAction !== null || !status.myConsent}
                  onClick={() =>
                    onUpdateSettings({ pause_minutes: status.isPaused ? 0 : 30 })
                  }
                >
                  {status.isPaused ? (
                    <>
                      <PlayCircle className="w-3.5 h-3.5" />
                      <span>Resume</span>
                    </>
                  ) : (
                    <>
                      <PauseCircle className="w-3.5 h-3.5" />
                      <span>Pause 30m</span>
                    </>
                  )}
                </Button>
              </div>
            </div>

            {/* 5 Companion Modes (clean 2-col readable cards, zero truncated names) */}
            <div className="flex flex-col gap-2">
              <p className="font-mono text-[10px] uppercase tracking-widest text-[var(--accent)]">
                Companion modes
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {AI_MODES.map((mode) => {
                  const meta = AI_MODE_META[mode];
                  const Icon = MODE_ICONS[mode];
                  const enabled = settings ? Boolean(settings[meta.settingKey]) : true;
                  return (
                    <button
                      key={mode}
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => onUpdateSettings({ [meta.settingKey]: !enabled })}
                      className={`text-left px-3 py-2.5 rounded-xl border transition-all flex items-center justify-between gap-2.5 ${
                        enabled
                          ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--ink-primary)]'
                          : 'bg-[var(--bg-elevated)] border-[var(--border-hairline)] text-[var(--ink-muted)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border ${
                            enabled
                              ? 'bg-[var(--bg-card)] border-[var(--accent-border)] text-[var(--accent)]'
                              : 'bg-[var(--bg-card)] border-[var(--border-hairline)] text-[var(--ink-muted)]'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-[12.5px] font-semibold leading-tight text-[var(--ink-primary)]">
                            {meta.label}
                          </span>
                          <span className="block text-[11px] text-[var(--ink-muted)] line-clamp-1 mt-0.5">
                            {meta.description}
                          </span>
                        </span>
                      </span>
                      <span
                        className={`shrink-0 px-2 py-0.5 rounded-full font-mono text-[10px] font-semibold border ${
                          enabled
                            ? 'bg-[var(--bg-card)] border-[var(--accent-border)] text-[var(--accent)]'
                            : 'bg-transparent border-[var(--border-hairline)] text-[var(--ink-muted)]'
                        }`}
                      >
                        {enabled ? 'ON' : 'OFF'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Explicit Ask AI Bar */}
            <div className="rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] p-3 flex flex-col gap-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[10px] uppercase tracking-widest text-[var(--accent)]">
                  Ask oneUPONzero AI
                </span>
                <select
                  aria-label="Select AI mode for Ask AI"
                  value={selectedAskMode}
                  onChange={(e) => setSelectedAskMode(e.target.value as AIMode)}
                  className="editorial-input w-auto px-2.5 py-1 text-[12px]"
                >
                  {AI_MODES.map((m) => (
                    <option key={m} value={m}>
                      {AI_MODE_META[m].label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={promptFocus}
                  onChange={(e) => setPromptFocus(e.target.value)}
                  placeholder="Optional focus (e.g. 'Fact-check that study' or 'Compare both views')"
                  className="editorial-input flex-1 px-3 py-2 text-[13px]"
                />
                <Button
                  size="md"
                  disabled={!status.active || busyAction !== null}
                  onClick={async () => {
                    await onAskAI({
                      action: 'ask_ai',
                      mode: selectedAskMode,
                      promptFocus: promptFocus.trim() || undefined,
                    });
                    setPromptFocus('');
                  }}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{busyAction === 'ask_ai' ? 'Thinking...' : 'Ask AI'}</span>
                </Button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={!status.active || busyAction !== null}
                  onClick={() => onAskAI({ action: 'another_perspective', mode: 'devils_advocate' })}
                >
                  Another perspective
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={!status.active || busyAction !== null}
                  onClick={() => onAskAI({ action: 'clarify', mode: 'perspective_bridge' })}
                >
                  Ask for clarification
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={!status.active || busyAction !== null}
                  onClick={() => onAskAI({ action: 'fact_check', mode: 'fact_explorer' })}
                >
                  Fact check
                </Button>
              </div>
            </div>

            {/* Footer: Thresholds, Usage & Delete History */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--border-hairline)] text-[11.5px] text-[var(--ink-muted)]">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowThresholds((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-[var(--accent)] hover:underline font-medium"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>{showThresholds ? 'Hide thresholds' : 'Thresholds & retention'}</span>
                </button>
                {usage && (
                  <span className="font-mono text-[10.5px]">
                    Today: {usage.interventions_count}/20 insights
                  </span>
                )}
              </div>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={onDeleteHistory}
                className="inline-flex items-center gap-1 text-red-500 hover:underline font-medium"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete AI history</span>
              </button>
            </div>

            {showThresholds && settings && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)]">
                <label className="flex flex-col gap-1 text-[11px] text-[var(--ink-muted)]">
                  <span>Revival idle (min)</span>
                  <input
                    type="number"
                    min={1}
                    max={1440}
                    defaultValue={settings.revival_inactivity_minutes}
                    onBlur={(e) =>
                      onUpdateSettings({
                        revival_inactivity_minutes: Number(e.target.value) || 4,
                      })
                    }
                    className="editorial-input px-2.5 py-1 text-[12px]"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] text-[var(--ink-muted)]">
                  <span>Min msgs for revival</span>
                  <input
                    type="number"
                    min={2}
                    max={100}
                    defaultValue={settings.revival_min_messages}
                    onBlur={(e) =>
                      onUpdateSettings({
                        revival_min_messages: Number(e.target.value) || 6,
                      })
                    }
                    className="editorial-input px-2.5 py-1 text-[12px]"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] text-[var(--ink-muted)]">
                  <span>Cooldown (sec)</span>
                  <input
                    type="number"
                    min={30}
                    max={3600}
                    defaultValue={settings.cooldown_seconds}
                    onBlur={(e) =>
                      onUpdateSettings({
                        cooldown_seconds: Number(e.target.value) || 180,
                      })
                    }
                    className="editorial-input px-2.5 py-1 text-[12px]"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] text-[var(--ink-muted)]">
                  <span>Retention (days)</span>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    defaultValue={settings.retention_days}
                    onBlur={(e) =>
                      onUpdateSettings({
                        retention_days: Number(e.target.value) || 30,
                      })
                    }
                    className="editorial-input px-2.5 py-1 text-[12px]"
                  />
                </label>
              </div>
            )}
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}

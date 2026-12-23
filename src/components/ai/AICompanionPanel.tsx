import { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  CheckCircle2,
  ChevronDown,
  Clock,
  Compass,
  Lightbulb,
  MessageCircle,
  Scale,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
  Users,
  X,
} from 'lucide-react';
import {
  AI_MODE_META,
  AI_MODES,
  BOT_EMOTION_LABELS,
  evaluateAICompanionStatus,
  getBotEmotionForStatus,
} from '../../lib/aiCompanion';
import { AIConversationSettings, AIMode, AIUsageLimit } from '../../types/database';
import { AIBotAvatar } from './AIBotAvatar';
import { Button, Modal } from '../ui/primitives';
import SlingButton from '../ui/SlingButton';
import SquishSwitch from '../ui/SquishSwitch';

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
  fact_explorer: Search,
};

const MODE_SHORT_DESCRIPTIONS: Record<AIMode, string> = {
  conversation_revival: 'Revives quiet conversations',
  perspective_bridge: 'Maps both viewpoints',
  devils_advocate: 'Offers counterarguments',
  knowledge_connector: 'Connects ideas across disciplines',
  fact_explorer: 'Separates evidence from interpretation',
};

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
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const status = evaluateAICompanionStatus(settings, currentUserId);
  const botEmotion = getBotEmotionForStatus(
    status.statusCode,
    busyAction !== null && busyAction !== 'settings',
    Boolean(errorMessage)
  );
  const ActiveAskIcon = MODE_ICONS[selectedAskMode];

  const handleSubmitAsk = async () => {
    if (!status.active || busyAction !== null) return;
    await onAskAI({
      action: 'ask_ai',
      mode: selectedAskMode,
      promptFocus: promptFocus.trim() || undefined,
    });
    setPromptFocus('');
  };

  const statusPillStyle =
    status.statusCode === 'active'
      ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
      : status.statusCode === 'awaiting_consent'
      ? 'bg-amber-500/15 border-amber-500/35 text-amber-700 dark:text-amber-300'
      : 'bg-[var(--bg-elevated)] border-[var(--border-hairline)] text-[var(--ink-muted)]';

  const statusDotStyle =
    status.statusCode === 'active'
      ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)]'
      : status.statusCode === 'awaiting_consent'
      ? 'bg-amber-500'
      : 'bg-[var(--ink-muted)]';

  const shortStatusLabel =
    status.statusCode === 'active'
      ? 'Active'
      : status.statusCode === 'awaiting_consent'
      ? 'Needs consent'
      : status.statusCode === 'paused'
      ? 'Paused'
      : 'Disabled';

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          initial={prefersReduced ? false : { opacity: 0, y: -6, scale: 0.99 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={prefersReduced ? undefined : { opacity: 0, y: -6, scale: 0.99 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          aria-label="oneUPONzero AI Companion settings and controls"
          className="relative rounded-[24px] bg-[var(--bg-card)] border border-[var(--accent-border)] shadow-[0_18px_46px_-18px_rgba(220,38,38,0.18),0_4px_16px_rgba(18,10,13,0.06)] dark:shadow-[0_0_0_1px_rgba(239,68,68,0.22),0_24px_56px_-16px_rgba(239,68,68,0.24),inset_0_1px_0_rgba(255,255,255,0.06)] text-[var(--ink-primary)] overflow-hidden"
        >
          {/* Ambient crimson corner luminescence */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_70%_35%_at_18%_0%,var(--accent-soft),transparent_68%)]"
          />

          <div className="relative z-10 p-4 sm:p-5 flex flex-col gap-3.5">
            {/* Hero Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="relative shrink-0">
                  <AIBotAvatar
                    emotion={botEmotion}
                    size="lg"
                    className="w-14 h-14 rounded-full border-2 border-[var(--accent-border)] shadow-[0_6px_18px_-4px_rgba(220,38,38,0.28)]"
                  />
                  <Sparkles
                    aria-hidden="true"
                    className="w-3.5 h-3.5 text-[var(--accent)] absolute -top-0.5 -right-0.5 drop-shadow-sm"
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-[18px] sm:text-[19px] font-bold tracking-tight text-[var(--ink-primary)]">
                      oneUPONzero <span className="text-[var(--accent)]">AI</span>
                    </h3>
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${statusPillStyle}`}
                    >
                      <span aria-hidden="true" className={`w-1.5 h-1.5 rounded-full ${statusDotStyle}`} />
                      <span>{shortStatusLabel}</span>
                    </span>
                  </div>
                  <p className="text-[12px] sm:text-[12.5px] text-[var(--ink-muted)] mt-0.5 truncate">
                    Your third perspective · {BOT_EMOTION_LABELS[botEmotion]}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close AI Companion panel"
                className="w-8 h-8 rounded-full bg-[var(--bg-elevated)]/80 border border-[var(--border-hairline)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:border-[var(--accent-border)] flex items-center justify-center transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {errorMessage && (
              <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-3.5 py-2 text-[12.5px] text-red-500">
                {errorMessage}
              </div>
            )}

            {/* Split 2-Row Participation & Consent Card */}
            <div className="rounded-2xl bg-[var(--bg-elevated)]/65 border border-[var(--border-hairline)] overflow-hidden">
              <div className="px-3.5 py-2.5 border-b border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-[12.5px] font-semibold text-[var(--ink-primary)]">
                  <ShieldCheck className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  <span>Participation &amp; Consent</span>
                </span>

                <div className="flex flex-wrap items-center gap-2 text-[11.5px]">
                  <span className="inline-flex items-center gap-1 text-[var(--ink-secondary)]">
                    <User className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                    <span>You:</span>
                  </span>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    aria-pressed={status.myConsent}
                    onClick={() => onUpdateSettings({ consent: !status.myConsent })}
                    title={
                      status.myConsent
                        ? 'Click to withdraw your AI consent'
                        : 'Click to give consent for oneUPONzero AI'
                    }
                    className={`px-2.5 py-0.5 rounded-full border font-semibold transition-all disabled:opacity-50 ${
                      status.myConsent
                        ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25'
                        : 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)] hover:brightness-110'
                    }`}
                  >
                    {status.myConsent ? 'Consented' : 'Give consent'}
                  </button>

                  <span
                    aria-hidden="true"
                    className="hidden sm:inline-block h-3.5 w-px bg-[var(--border-hairline)]"
                  />

                  <span className="inline-flex items-center gap-1 text-[var(--ink-secondary)]">
                    <Users className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                    <span>Partner:</span>
                  </span>
                  <span
                    title={partnerName}
                    className={`px-2.5 py-0.5 rounded-full border font-semibold ${
                      status.partnerConsent
                        ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                        : 'bg-[var(--bg-card)] border-[var(--border-hairline)] text-[var(--ink-muted)]'
                    }`}
                  >
                    {status.partnerConsent ? 'Consented' : 'Pending'}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-hairline)]">
                <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-2 text-[12.5px] font-medium text-[var(--ink-primary)]">
                    <Sparkles className="w-4 h-4 text-[var(--accent)] shrink-0" />
                    <span>AI enabled</span>
                  </span>
                  <SquishSwitch
                    checked={status.myEnabled}
                    disabled={busyAction !== null}
                    onChange={(next) => onUpdateSettings({ enabled: next })}
                    ariaLabel="Toggle AI enabled"
                    width={46}
                    height={24}
                    radius={12}
                  />
                </div>

                <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-2 text-[12.5px] font-medium text-[var(--ink-primary)]">
                    <Clock className="w-4 h-4 text-[var(--ink-muted)] shrink-0" />
                    <span>Pause 30m</span>
                  </span>
                  <SquishSwitch
                    checked={status.isPaused}
                    disabled={busyAction !== null || !status.myConsent}
                    onChange={(next) => onUpdateSettings({ pause_minutes: next ? 30 : 0 })}
                    ariaLabel="Pause AI for 30 minutes"
                    width={46}
                    height={24}
                    radius={12}
                  />
                </div>
              </div>
            </div>

            {/* 5 Companion Modes Grid */}
            <div className="flex flex-col gap-2">
              <p className="inline-flex items-center gap-1.5 text-[13px] font-display font-semibold text-[var(--accent)]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Companion Modes</span>
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {AI_MODES.map((mode) => {
                  const meta = AI_MODE_META[mode];
                  const Icon = MODE_ICONS[mode];
                  const enabled = settings ? Boolean(settings[meta.settingKey]) : true;
                  return (
                    <div
                      key={mode}
                      className={`px-3 py-2.5 rounded-2xl border transition-all flex items-center justify-between gap-2.5 ${
                        enabled
                          ? 'bg-[var(--bg-elevated)]/85 border-[var(--accent-border)] shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]'
                          : 'bg-[var(--bg-elevated)]/45 border-[var(--border-hairline)] opacity-80'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 border transition-colors ${
                            enabled
                              ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent)]'
                              : 'bg-[var(--bg-card)] border-[var(--border-hairline)] text-[var(--ink-muted)]'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <span className="block text-[12.5px] font-semibold leading-tight text-[var(--ink-primary)]">
                            {meta.label}
                          </span>
                          <span className="block text-[11px] text-[var(--ink-muted)] leading-snug mt-0.5">
                            {MODE_SHORT_DESCRIPTIONS[mode]}
                          </span>
                        </div>
                      </div>
                      <SquishSwitch
                        checked={enabled}
                        disabled={busyAction !== null}
                        onChange={(next) => onUpdateSettings({ [meta.settingKey]: next })}
                        ariaLabel={`Toggle ${meta.label}`}
                        width={44}
                        height={24}
                        radius={12}
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Explicit Ask AI Bar */}
            <div className="rounded-2xl bg-[var(--bg-elevated)]/65 border border-[var(--border-hairline)] p-3.5 flex flex-col gap-2.5">
              <div className="flex items-center gap-2 text-[13px] font-display font-semibold text-[var(--ink-primary)]">
                <MessageCircle className="w-4 h-4 text-[var(--accent)]" />
                <span>
                  Ask <span className="text-[var(--accent)]">oneUPONzero AI</span>
                </span>
              </div>

              {!status.active && (
                <p className="text-[11.5px] text-[var(--ink-muted)] bg-[var(--bg-card)]/75 border border-[var(--border-hairline)] rounded-xl px-3 py-1.5">
                  {!status.myConsent
                    ? 'Tap "Give consent" above to unlock Ask AI.'
                    : !status.partnerConsent
                    ? `Waiting for ${partnerName} to consent before Ask AI unlocks.`
                    : status.isPaused
                    ? 'Turn off "Pause 30m" above to ask questions.'
                    : 'Enable AI above to ask questions.'}
                </p>
              )}

              <div className="relative flex items-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-card)]/85 px-3 py-1.5 focus-within:border-[var(--accent)] transition-colors">
                <ActiveAskIcon className="w-4 h-4 text-[var(--accent)] shrink-0 mr-2" />
                <select
                  aria-label="Select AI mode for Ask AI"
                  value={selectedAskMode}
                  onChange={(e) => setSelectedAskMode(e.target.value as AIMode)}
                  className="w-full bg-transparent border-0 py-1 pr-6 text-[13px] font-medium text-[var(--ink-primary)] focus:outline-none appearance-none cursor-pointer"
                >
                  {AI_MODES.map((m) => (
                    <option key={m} value={m} className="bg-[var(--bg-elevated)] text-[var(--ink-primary)]">
                      {AI_MODE_META[m].label}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-[var(--ink-muted)] pointer-events-none absolute right-3" />
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSubmitAsk();
                }}
                className="flex items-center gap-2.5"
              >
                <input
                  type="text"
                  value={promptFocus}
                  onChange={(e) => setPromptFocus(e.target.value)}
                  placeholder="What should the AI focus on?"
                  className="editorial-input flex-1 min-w-0 rounded-full px-4 py-2 text-[13px]"
                />
                <SlingButton
                  size={40}
                  armAt={34}
                  maxPull={100}
                  padColor="var(--accent)"
                  iconColor="#ffffff"
                  accentColor="var(--accent)"
                  wellColor="var(--bg-subtle)"
                  bandColor="var(--border-strong)"
                  disabled={!status.active || busyAction !== null}
                  ariaLabel={busyAction === 'ask_ai' ? 'Thinking' : 'Ask oneUPONzero AI'}
                  onSend={() => {
                    void handleSubmitAsk();
                  }}
                />
              </form>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!status.active || busyAction !== null}
                  onClick={() => onAskAI({ action: 'another_perspective', mode: 'devils_advocate' })}
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11.5px] font-medium bg-[var(--bg-card)]/90 border border-[var(--border-hairline)] text-[var(--ink-primary)] hover:border-[var(--accent-border)] transition-colors disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
                  <span>Another perspective</span>
                </button>
                <button
                  type="button"
                  disabled={!status.active || busyAction !== null}
                  onClick={() => onAskAI({ action: 'clarify', mode: 'perspective_bridge' })}
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11.5px] font-medium bg-[var(--bg-card)]/90 border border-[var(--border-hairline)] text-[var(--ink-primary)] hover:border-[var(--accent-border)] transition-colors disabled:opacity-50"
                >
                  <MessageCircle className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                  <span>Ask for clarification</span>
                </button>
                <button
                  type="button"
                  disabled={!status.active || busyAction !== null}
                  onClick={() => onAskAI({ action: 'fact_check', mode: 'fact_explorer' })}
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11.5px] font-medium bg-[var(--bg-card)]/90 border border-[var(--border-hairline)] text-[var(--ink-primary)] hover:border-[var(--accent-border)] transition-colors disabled:opacity-50"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                  <span>Fact check</span>
                </button>
              </div>
            </div>

            {/* Footer: Thresholds, Usage & Delete History */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[12px] text-[var(--ink-muted)]">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowThresholds((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] font-medium transition-colors"
                >
                  <Settings className="w-3.5 h-3.5 text-[var(--accent)]" />
                  <span>Thresholds &amp; retention</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform duration-150 ${
                      showThresholds ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {usage && (
                  <span className="font-mono text-[10.5px] text-[var(--ink-muted)]">
                    Today: {usage.interventions_count}/20
                  </span>
                )}
              </div>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => setConfirmDeleteOpen(true)}
                className="inline-flex items-center gap-1.5 text-[var(--accent)] hover:underline font-medium disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete AI history</span>
              </button>
            </div>

            <Modal
              open={confirmDeleteOpen}
              onClose={() => setConfirmDeleteOpen(false)}
              title="Delete AI history?"
              subtitle="This permanently clears all oneUPONzero AI interventions and feedback for this conversation."
            >
              <div className="flex items-center justify-end gap-2.5">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setConfirmDeleteOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  disabled={busyAction !== null}
                  onClick={async () => {
                    setConfirmDeleteOpen(false);
                    await onDeleteHistory();
                  }}
                >
                  Delete history
                </Button>
              </div>
            </Modal>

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

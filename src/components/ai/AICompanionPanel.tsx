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

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      aria-label="Toggle oneUPONzero AI Companion panel"
      className={`group relative inline-flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-xl border text-[12px] font-medium transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#65C9FF] ${
        open || status.active
          ? 'bg-[#101827]/95 border-[#398BFF]/45 text-[#E8F4FF] shadow-[0_0_20px_rgba(57,139,255,0.22)] hover:border-[#65C9FF]/70'
          : 'bg-[#090D16]/85 border-[#398BFF]/25 text-[#9AABFF] hover:text-[#E8F4FF] hover:border-[#398BFF]/50'
      }`}
    >
      <span className="relative inline-flex items-center justify-center shrink-0">
        <AIBotAvatar emotion={emotion} size="xs" className="rounded-lg" />
        <span
          aria-hidden="true"
          className={`absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-[#090D16] ${
            isBusy
              ? 'bg-[#65C9FF] animate-pulse'
              : status.active
              ? 'bg-[#65C9FF] shadow-[0_0_8px_#65C9FF]'
              : status.statusCode === 'awaiting_consent'
              ? 'bg-amber-400'
              : 'bg-slate-500'
          }`}
        />
      </span>
      <span className="hidden sm:inline font-display tracking-tight">oneUPONzero AI</span>
      <span className="font-mono text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#398BFF]/15 text-[#65C9FF] border border-[#398BFF]/25">
        {isBusy ? 'Thinking' : status.active ? 'Active' : status.statusCode === 'paused' ? 'Paused' : 'AI'}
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

function statusBadgeClasses(status: AICompanionStatusSummary['statusCode']): string {
  switch (status) {
    case 'active':
      return 'bg-[#398BFF]/20 text-[#65C9FF] border-[#65C9FF]/40';
    case 'awaiting_consent':
      return 'bg-amber-500/15 text-amber-300 border-amber-400/35';
    case 'paused':
      return 'bg-indigo-500/15 text-[#9AABFF] border-[#9AABFF]/35';
    case 'disabled':
      return 'bg-slate-700/40 text-slate-300 border-slate-600/50';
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
          initial={prefersReduced ? false : { opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={prefersReduced ? undefined : { opacity: 0, y: -8 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          aria-label="oneUPONzero AI Companion settings and controls"
          className="rounded-2xl bg-[#090D16]/95 backdrop-blur-2xl border border-[#398BFF]/35 shadow-[0_18px_50px_rgba(9,13,22,0.75),0_0_28px_rgba(57,139,255,0.16)] text-[#F1F6FF] overflow-hidden"
        >
          {/* Glowing electric-blue top hairline */}
          <div
            aria-hidden="true"
            className="h-[2px] w-full bg-gradient-to-r from-[#398BFF] via-[#65C9FF] to-[#9AABFF]"
          />

          <div className="p-4 sm:p-5 flex flex-col gap-4">
            {/* Header */}
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <AIBotAvatar emotion={botEmotion} size="lg" />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-[15px] font-semibold text-white keep-white">
                      oneUPONzero AI
                    </h3>
                    <span
                      className={`px-2 py-0.5 rounded-full border font-mono text-[10px] uppercase tracking-wider ${statusBadgeClasses(
                        status.statusCode
                      )}`}
                    >
                      {status.label}
                    </span>
                  </div>
                  <p className="text-[12px] text-[#9AABFF]">
                    Your third perspective · Mood: {BOT_EMOTION_LABELS[botEmotion]}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close AI Companion panel"
                className="w-8 h-8 rounded-lg bg-[#151E30] border border-[#398BFF]/25 text-[#9AABFF] hover:text-white hover:border-[#65C9FF]/50 flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {errorMessage && (
              <div className="rounded-xl bg-red-500/15 border border-red-400/35 px-3.5 py-2.5 text-[12.5px] text-red-200">
                {errorMessage}
              </div>
            )}

            {/* Mandatory Dual-Consent & Individual Enable Bar */}
            <div className="rounded-xl bg-[#101827]/95 border border-[#398BFF]/25 p-3.5 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[12.5px] text-[#D8E7FF]">
                  <ShieldCheck className="w-4 h-4 text-[#65C9FF] shrink-0" />
                  <span>
                    Both you and <strong>{partnerName}</strong> must consent before AI analyzes this
                    conversation.
                  </span>
                </div>
                <div className="flex items-center gap-2 font-mono text-[11px]">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border ${
                      status.myConsent
                        ? 'bg-[#398BFF]/15 border-[#65C9FF]/40 text-[#65C9FF]'
                        : 'bg-[#151E30] border-white/10 text-slate-400'
                    }`}
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    You: {status.myConsent ? 'Consented' : 'No consent'}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border ${
                      status.partnerConsent
                        ? 'bg-[#398BFF]/15 border-[#65C9FF]/40 text-[#65C9FF]'
                        : 'bg-[#151E30] border-white/10 text-slate-400'
                    }`}
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    Partner: {status.partnerConsent ? 'Consented' : 'Pending'}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => onUpdateSettings({ consent: !status.myConsent })}
                  className={`px-3 py-1.5 rounded-xl text-[12px] font-semibold border transition-all ${
                    status.myConsent
                      ? 'bg-[#151E30] border-[#398BFF]/35 text-[#9AABFF] hover:text-white hover:border-red-400/50'
                      : 'bg-gradient-to-r from-[#398BFF] to-[#2563EB] border-[#65C9FF]/40 text-white keep-white shadow-[0_0_16px_rgba(57,139,255,0.35)]'
                  }`}
                >
                  {status.myConsent ? 'Withdraw my consent' : 'Give explicit consent'}
                </button>

                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => onUpdateSettings({ enabled: !status.myEnabled })}
                  className={`px-3 py-1.5 rounded-xl text-[12px] font-medium border transition-colors ${
                    status.myEnabled
                      ? 'bg-[#151E30] border-[#65C9FF]/35 text-[#65C9FF] hover:bg-[#1B2740]'
                      : 'bg-slate-800/70 border-slate-600/50 text-slate-300 hover:text-white'
                  }`}
                >
                  {status.myEnabled ? 'AI Enabled (Disable)' : 'AI Disabled (Enable)'}
                </button>

                <button
                  type="button"
                  disabled={busyAction !== null || !status.myConsent}
                  onClick={() =>
                    onUpdateSettings({ pause_minutes: status.isPaused ? 0 : 30 })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[12px] font-medium bg-[#151E30] border border-[#398BFF]/25 text-[#D8E7FF] hover:border-[#65C9FF]/50 disabled:opacity-45"
                >
                  {status.isPaused ? (
                    <>
                      <PlayCircle className="w-3.5 h-3.5 text-[#65C9FF]" />
                      <span>Resume AI</span>
                    </>
                  ) : (
                    <>
                      <PauseCircle className="w-3.5 h-3.5 text-[#9AABFF]" />
                      <span>Pause 30m</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* 5 Mode Toggles */}
            <div className="flex flex-col gap-2">
              <p className="font-mono text-[10.5px] uppercase tracking-widest text-[#65C9FF]">
                Companion Modes
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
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
                      className={`text-left p-2.5 rounded-xl border transition-all flex items-start gap-2.5 ${
                        enabled
                          ? 'bg-[#151E30]/90 border-[#398BFF]/40 text-[#F1F6FF] shadow-[0_0_12px_rgba(57,139,255,0.12)]'
                          : 'bg-[#0D1320]/70 border-white/10 text-slate-400 hover:border-white/20'
                      }`}
                    >
                      <span
                        className={`mt-0.5 w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border ${
                          enabled
                            ? 'bg-[#398BFF]/20 border-[#65C9FF]/40 text-[#65C9FF]'
                            : 'bg-white/5 border-white/10 text-slate-500'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-2">
                          <span className="text-[12.5px] font-semibold truncate">{meta.label}</span>
                          <span
                            className={`font-mono text-[9.5px] uppercase ${
                              enabled ? 'text-[#65C9FF]' : 'text-slate-500'
                            }`}
                          >
                            {enabled ? 'ON' : 'OFF'}
                          </span>
                        </span>
                        <span className="block text-[11px] text-[#9AABFF]/80 line-clamp-2 mt-0.5">
                          {meta.description}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Explicit Ask AI Controls */}
            <div className="rounded-xl bg-[#101827]/95 border border-[#398BFF]/25 p-3.5 flex flex-col gap-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-mono text-[10.5px] uppercase tracking-widest text-[#65C9FF]">
                  Ask oneUPONzero AI explicitly
                </p>
                <select
                  aria-label="Select AI mode for Ask AI"
                  value={selectedAskMode}
                  onChange={(e) => setSelectedAskMode(e.target.value as AIMode)}
                  className="rounded-lg bg-[#151E30] border border-[#398BFF]/30 px-2.5 py-1 text-[12px] text-[#E8F4FF] focus:outline-none focus:border-[#65C9FF]"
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
                  placeholder="Optional focus (e.g. 'Check the claim about sleep debt' or 'Connect this to economics')"
                  className="flex-1 rounded-xl bg-[#151E30] border border-[#398BFF]/25 px-3 py-2 text-[13px] text-white placeholder:text-[#9AABFF]/60 focus:outline-none focus:border-[#65C9FF]"
                />
                <button
                  type="button"
                  disabled={!status.active || busyAction !== null}
                  onClick={async () => {
                    await onAskAI({
                      action: 'ask_ai',
                      mode: selectedAskMode,
                      promptFocus: promptFocus.trim() || undefined,
                    });
                    setPromptFocus('');
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#398BFF] to-[#0EA5E9] text-white keep-white text-[12.5px] font-semibold shadow-[0_0_18px_rgba(57,139,255,0.35)] hover:brightness-110 disabled:opacity-45 shrink-0"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{busyAction === 'ask_ai' ? 'Thinking...' : 'Ask AI'}</span>
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!status.active || busyAction !== null}
                  onClick={() => onAskAI({ action: 'another_perspective', mode: 'devils_advocate' })}
                  className="px-2.5 py-1 rounded-lg bg-[#151E30] border border-[#398BFF]/25 text-[11.5px] text-[#D8E7FF] hover:border-[#65C9FF]/50 disabled:opacity-45"
                >
                  Request another perspective
                </button>
                <button
                  type="button"
                  disabled={!status.active || busyAction !== null}
                  onClick={() => onAskAI({ action: 'clarify', mode: 'perspective_bridge' })}
                  className="px-2.5 py-1 rounded-lg bg-[#151E30] border border-[#398BFF]/25 text-[11.5px] text-[#D8E7FF] hover:border-[#65C9FF]/50 disabled:opacity-45"
                >
                  Ask for clarification
                </button>
                <button
                  type="button"
                  disabled={!status.active || busyAction !== null}
                  onClick={() => onAskAI({ action: 'fact_check', mode: 'fact_explorer' })}
                  className="px-2.5 py-1 rounded-lg bg-[#151E30] border border-[#398BFF]/25 text-[11.5px] text-[#D8E7FF] hover:border-[#65C9FF]/50 disabled:opacity-45"
                >
                  Request a fact check
                </button>
              </div>
            </div>

            {/* Footer: Configurable Thresholds, Usage & Retention Deletion */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-[#398BFF]/20 text-[11.5px] text-[#9AABFF]">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowThresholds((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-[#65C9FF] hover:underline"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>{showThresholds ? 'Hide thresholds' : 'Configure thresholds & retention'}</span>
                </button>
                {usage && (
                  <span className="font-mono text-[10.5px] text-[#9AABFF]/80">
                    Today: {usage.interventions_count}/20 interventions · {usage.requests_count}/60 checks
                  </span>
                )}
              </div>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={onDeleteHistory}
                className="inline-flex items-center gap-1 text-red-300 hover:text-red-200 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete AI history</span>
              </button>
            </div>

            {showThresholds && settings && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3 rounded-xl bg-[#101827]/90 border border-[#398BFF]/20">
                <label className="flex flex-col gap-1 text-[11px] text-[#9AABFF]">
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
                    className="rounded-lg bg-[#151E30] border border-[#398BFF]/25 px-2.5 py-1 text-[12px] text-white"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] text-[#9AABFF]">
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
                    className="rounded-lg bg-[#151E30] border border-[#398BFF]/25 px-2.5 py-1 text-[12px] text-white"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] text-[#9AABFF]">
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
                    className="rounded-lg bg-[#151E30] border border-[#398BFF]/25 px-2.5 py-1 text-[12px] text-white"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] text-[#9AABFF]">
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
                    className="rounded-lg bg-[#151E30] border border-[#398BFF]/25 px-2.5 py-1 text-[12px] text-white"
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

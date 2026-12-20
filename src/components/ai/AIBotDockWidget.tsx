import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { MessageCircle, Sparkles, X } from 'lucide-react';
import { AIBotEmotion, BOT_EMOTION_LABELS } from '../../lib/aiCompanion';
import { AIBotAvatar } from './AIBotAvatar';
import { Button } from '../ui/primitives';

const EMOTIONS: AIBotEmotion[] = ['happy', 'thoughtful', 'curious', 'concerned'];

export function AIBotDockWidget() {
  const { pathname } = useLocation();
  const prefersReduced = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [previewEmotion, setPreviewEmotion] = useState<AIBotEmotion>('happy');

  if (pathname.startsWith('/messages')) {
    return null;
  }

  return (
    <div className="fixed bottom-20 right-4 md:bottom-6 md:right-6 z-40 flex flex-col items-end gap-2.5">
      <AnimatePresence>
        {open && (
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: 10, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReduced ? undefined : { opacity: 0, y: 10, scale: 0.97 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="w-[300px] sm:w-[328px] rounded-2xl bg-[var(--bg-card)] backdrop-blur-xl border border-[var(--border-hairline)] shadow-[var(--shadow-card)] text-[var(--ink-primary)] overflow-hidden"
          >
            <div
              aria-hidden="true"
              className="h-[2px] w-full bg-gradient-to-r from-[#FB7185] via-[#EF4444] to-[#991B1B]"
            />
            <div className="p-4 flex flex-col gap-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <AIBotAvatar emotion={previewEmotion} size="lg" />
                  <div>
                    <p className="font-display text-[14.5px] font-semibold text-[var(--ink-primary)]">
                      oneUPONzero AI
                    </p>
                    <p className="text-[11.5px] text-[var(--accent)] font-medium">
                      Your third perspective
                    </p>
                    <p className="font-mono text-[10px] text-[var(--ink-muted)] mt-0.5">
                      {BOT_EMOTION_LABELS[previewEmotion]}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close AI Companion preview"
                  className="w-7 h-7 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)] flex items-center justify-center transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <p className="text-[12.5px] leading-relaxed text-[var(--ink-secondary)]">
                Joins your 1-on-1 conversations only when both participants consent — reviving
                quiet chats, bridging disagreements, and fact-checking claims.
              </p>

              <div className="grid grid-cols-4 gap-1.5">
                {EMOTIONS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setPreviewEmotion(em)}
                    title={BOT_EMOTION_LABELS[em]}
                    className={`p-1.5 rounded-xl border flex flex-col items-center gap-1 transition-all ${
                      previewEmotion === em
                        ? 'bg-[var(--accent-soft)] border-[var(--accent-border)]'
                        : 'bg-[var(--bg-elevated)] border-[var(--border-hairline)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <AIBotAvatar emotion={em} size="xs" animated={false} />
                    <span className="font-mono text-[9.5px] capitalize text-[var(--ink-secondary)]">
                      {em}
                    </span>
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 pt-1">
                <Link to="/messages" onClick={() => setOpen(false)} className="flex-1">
                  <Button size="sm" className="w-full">
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>Open AI Chat</span>
                  </Button>
                </Link>
                <Link to="/people?tab=connected" onClick={() => setOpen(false)}>
                  <Button size="sm" variant="secondary">
                    Peers
                  </Button>
                </Link>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label="Open oneUPONzero AI Companion"
        className="group flex items-center gap-2.5 pl-1.5 pr-3.5 py-1.5 rounded-2xl bg-[var(--bg-card)] backdrop-blur-xl border border-[var(--border-hairline)] hover:border-[var(--border-strong)] text-[var(--ink-primary)] shadow-[var(--shadow-card)] hover:-translate-y-0.5 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
      >
        <AIBotAvatar emotion={open ? 'curious' : 'happy'} size="sm" />
        <span className="text-left hidden sm:block">
          <span className="flex items-center gap-1 font-display text-[12.5px] font-semibold leading-tight text-[var(--ink-primary)]">
            <span>oneUPONzero AI</span>
            <Sparkles className="w-3 h-3 text-[var(--accent)]" />
          </span>
          <span className="block font-mono text-[10px] text-[var(--ink-muted)]">
            Your third perspective
          </span>
        </span>
      </button>
    </div>
  );
}

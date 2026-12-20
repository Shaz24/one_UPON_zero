import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { MessageCircle, Sparkles, X } from 'lucide-react';
import {
  AIBotEmotion,
  BOT_EMOTION_LABELS,
} from '../../lib/aiCompanion';
import { AIBotAvatar } from './AIBotAvatar';

const EMOTIONS: AIBotEmotion[] = ['happy', 'thoughtful', 'curious', 'concerned'];

export function AIBotDockWidget() {
  const { pathname } = useLocation();
  const prefersReduced = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [previewEmotion, setPreviewEmotion] = useState<AIBotEmotion>('happy');

  // MessagesPage already hosts the full inline AI Companion header & panel
  if (pathname.startsWith('/messages')) {
    return null;
  }

  return (
    <div className="fixed bottom-20 right-4 md:bottom-6 md:right-6 z-40 flex flex-col items-end gap-3">
      <AnimatePresence>
        {open && (
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReduced ? undefined : { opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="w-[310px] sm:w-[340px] rounded-2xl bg-[#090D16]/95 backdrop-blur-2xl border border-[#398BFF]/40 shadow-[0_18px_48px_rgba(6,9,18,0.8),0_0_28px_rgba(57,139,255,0.2)] text-[#F1F6FF] overflow-hidden"
          >
            <div
              aria-hidden="true"
              className="h-[2px] w-full bg-gradient-to-r from-[#398BFF] via-[#65C9FF] to-[#9AABFF]"
            />
            <div className="p-4 flex flex-col gap-3.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <AIBotAvatar emotion={previewEmotion} size="lg" />
                  <div>
                    <p className="font-display text-[15px] font-semibold text-white keep-white">
                      oneUPONzero AI
                    </p>
                    <p className="text-[11.5px] text-[#65C9FF]">
                      Your third perspective
                    </p>
                    <p className="font-mono text-[10px] text-[#9AABFF] mt-0.5">
                      {BOT_EMOTION_LABELS[previewEmotion]}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close AI Companion preview"
                  className="w-7 h-7 rounded-lg bg-[#151E30] border border-[#398BFF]/25 text-[#9AABFF] hover:text-white flex items-center justify-center"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <p className="text-[12.5px] leading-relaxed text-[#D8E7FF]">
                I join your 1-on-1 conversations only when both participants consent — reviving
                quiet chats, bridging disagreements, and fact-checking claims.
              </p>

              <div className="grid grid-cols-4 gap-1.5">
                {EMOTIONS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setPreviewEmotion(em)}
                    title={BOT_EMOTION_LABELS[em]}
                    className={`p-1 rounded-xl border flex flex-col items-center gap-1 transition-all ${
                      previewEmotion === em
                        ? 'bg-[#151E30] border-[#65C9FF]/60 shadow-[0_0_12px_rgba(101,201,255,0.22)]'
                        : 'bg-[#0E1525] border-white/10 hover:border-[#398BFF]/40'
                    }`}
                  >
                    <AIBotAvatar emotion={em} size="xs" animated={false} />
                    <span className="font-mono text-[9px] capitalize text-[#9AABFF]">
                      {em}
                    </span>
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 pt-1">
                <Link
                  to="/messages"
                  onClick={() => setOpen(false)}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#398BFF] to-[#0EA5E9] text-white keep-white text-[12.5px] font-semibold shadow-[0_0_18px_rgba(57,139,255,0.35)] hover:brightness-110 transition-all"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Open AI Chat</span>
                </Link>
                <Link
                  to="/people?tab=connected"
                  onClick={() => setOpen(false)}
                  className="px-3 py-2 rounded-xl bg-[#151E30] border border-[#398BFF]/25 text-[12px] text-[#D8E7FF] hover:border-[#65C9FF]/50"
                >
                  Peers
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
        className="group flex items-center gap-2.5 pl-1.5 pr-3.5 py-1.5 rounded-2xl bg-[#090D16]/95 backdrop-blur-xl border border-[#398BFF]/45 text-white keep-white shadow-[0_10px_30px_rgba(0,0,0,0.5),0_0_22px_rgba(57,139,255,0.28)] hover:border-[#65C9FF]/75 hover:-translate-y-0.5 transition-all"
      >
        <span className="relative">
          <AIBotAvatar emotion={open ? 'curious' : 'happy'} size="sm" />
          <span
            aria-hidden="true"
            className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#65C9FF] ring-2 ring-[#090D16] shadow-[0_0_8px_#65C9FF]"
          />
        </span>
        <span className="text-left hidden sm:block">
          <span className="flex items-center gap-1 font-display text-[12.5px] font-semibold leading-tight">
            <span>oneUPONzero AI</span>
            <Sparkles className="w-3 h-3 text-[#65C9FF]" />
          </span>
          <span className="block font-mono text-[10px] text-[#9AABFF]">
            Your third perspective
          </span>
        </span>
      </button>
    </div>
  );
}

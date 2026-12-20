import { motion, useReducedMotion } from 'motion/react';
import {
  AIBotEmotion,
  BOT_EMOTION_IMAGES,
  BOT_EMOTION_LABELS,
} from '../../lib/aiCompanion';
import { cn } from '../../lib/utils';

const SIZE_CLASSES = {
  xs: 'w-7 h-7',
  sm: 'w-9 h-9',
  md: 'w-11 h-11',
  lg: 'w-14 h-14',
  xl: 'w-20 h-20',
} as const;

export function AIBotAvatar({
  emotion = 'happy',
  size = 'md',
  animated = true,
  className,
  alt,
}: {
  emotion?: AIBotEmotion;
  size?: keyof typeof SIZE_CLASSES;
  animated?: boolean;
  className?: string;
  alt?: string;
}) {
  const prefersReduced = useReducedMotion();
  const src = BOT_EMOTION_IMAGES[emotion];
  const label = alt ?? `oneUPONzero AI — ${BOT_EMOTION_LABELS[emotion]}`;

  return (
    <span
      className={cn(
        'relative inline-flex items-center justify-center rounded-xl bg-[var(--bg-elevated)] border border-[var(--accent-border)] shadow-sm overflow-hidden shrink-0',
        SIZE_CLASSES[size],
        className
      )}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_35%,var(--accent-soft),transparent_72%)]"
      />
      {animated && !prefersReduced ? (
        <motion.img
          src={src}
          alt={label}
          animate={{ y: [0, -1.5, 0] }}
          transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
          className="relative z-10 w-[108%] h-[108%] object-contain select-none"
        />
      ) : (
        <img
          src={src}
          alt={label}
          className="relative z-10 w-[108%] h-[108%] object-contain select-none"
        />
      )}
    </span>
  );
}

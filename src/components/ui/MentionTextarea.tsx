import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AtSign } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useDebounce } from '../../hooks/useDebounce';
import {
  ActiveMentionMatch,
  findActiveMentionQuery,
  insertMentionAtCursor,
} from '../../lib/mentions';
import { MentionCandidate, searchMentionCandidates } from '../../services/profile.service';
import { cn } from '../../lib/utils';
import { UserAvatar } from './primitives';

export interface MentionTextareaProps
  extends Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange'> {
  value: string;
  onValueChange: (nextValue: string) => void;
  priorityUsers?: Array<MentionCandidate | null | undefined>;
  menuPlacement?: 'top' | 'bottom';
  wrapperClassName?: string;
}

export function MentionTextarea({
  value,
  onValueChange,
  priorityUsers = [],
  menuPlacement = 'bottom',
  wrapperClassName,
  className,
  onKeyDown,
  onBlur,
  ...textareaProps
}: MentionTextareaProps) {
  const { user, isConfigured } = useAuth();
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [activeMention, setActiveMention] = useState<ActiveMentionMatch | null>(null);
  const [remoteResults, setRemoteResults] = useState<MentionCandidate[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const debouncedQuery = useDebounce(activeMention?.query ?? '', 180);

  const normalizedPriority = useMemo(() => {
    const map = new Map<string, MentionCandidate>();
    for (const candidate of priorityUsers) {
      if (!candidate || candidate.id === user?.id || !candidate.username) continue;
      if (!map.has(candidate.id)) {
        map.set(candidate.id, candidate);
      }
    }
    return Array.from(map.values());
  }, [priorityUsers, user?.id]);

  useEffect(() => {
    if (!activeMention || !isConfigured) {
      setRemoteResults([]);
      return;
    }

    let cancelled = false;
    searchMentionCandidates(debouncedQuery, user?.id, 6)
      .then((rows) => {
        if (!cancelled) setRemoteResults(rows);
      })
      .catch(() => {
        if (!cancelled) setRemoteResults([]);
      });

    return () => {
      cancelled = true;
    };
  }, [activeMention, debouncedQuery, isConfigured, user?.id]);

  const candidates = useMemo(() => {
    if (!activeMention) return [];
    const q = activeMention.query.toLowerCase();
    const merged = new Map<string, MentionCandidate>();

    for (const p of normalizedPriority) {
      if (
        !q ||
        p.username.toLowerCase().includes(q) ||
        p.full_name.toLowerCase().includes(q)
      ) {
        merged.set(p.id, p);
      }
    }
    for (const r of remoteResults) {
      if (!merged.has(r.id)) {
        merged.set(r.id, r);
      }
    }
    return Array.from(merged.values()).slice(0, 6);
  }, [activeMention, normalizedPriority, remoteResults]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [activeMention?.query, candidates.length]);

  const syncCursorMatch = (nextText: string, cursorPos: number | null | undefined) => {
    const pos = typeof cursorPos === 'number' ? cursorPos : nextText.length;
    setActiveMention(findActiveMentionQuery(nextText, pos));
  };

  const selectCandidate = (candidate: MentionCandidate) => {
    if (!activeMention) return;
    const { nextText, nextCursor } = insertMentionAtCursor(
      value,
      activeMention.startIndex,
      activeMention.endIndex,
      candidate.username
    );
    onValueChange(nextText);
    setActiveMention(null);

    window.requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(nextCursor, nextCursor);
      }
    });
  };

  const menuOpen = Boolean(activeMention && candidates.length > 0);

  return (
    <div className={cn('relative w-full', wrapperClassName)}>
      <textarea
        ref={textareaRef}
        value={value}
        onChange={(e) => {
          const next = e.target.value;
          onValueChange(next);
          syncCursorMatch(next, e.target.selectionStart);
        }}
        onClick={(e) => {
          syncCursorMatch(e.currentTarget.value, e.currentTarget.selectionStart);
        }}
        onKeyUp={(e) => {
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'Escape') return;
          syncCursorMatch(e.currentTarget.value, e.currentTarget.selectionStart);
        }}
        onKeyDown={(e) => {
          if (menuOpen) {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setSelectedIndex((prev) => (prev + 1) % candidates.length);
              return;
            }
            if (e.key === 'ArrowUp') {
              e.preventDefault();
              setSelectedIndex((prev) => (prev - 1 + candidates.length) % candidates.length);
              return;
            }
            if (e.key === 'Enter' || e.key === 'Tab') {
              e.preventDefault();
              const chosen = candidates[selectedIndex] ?? candidates[0];
              if (chosen) selectCandidate(chosen);
              return;
            }
            if (e.key === 'Escape') {
              e.preventDefault();
              setActiveMention(null);
              return;
            }
          }
          onKeyDown?.(e);
        }}
        onBlur={(e) => {
          window.setTimeout(() => setActiveMention(null), 150);
          onBlur?.(e);
        }}
        className={className}
        {...textareaProps}
      />

      {menuOpen && (
        <div
          role="listbox"
          aria-label="Mention user suggestions"
          className={cn(
            'absolute left-0 right-0 z-50 rounded-xl bg-[var(--bg-card)] backdrop-blur-xl border border-[var(--border-strong)] shadow-[0_14px_40px_rgba(0,0,0,0.35)] overflow-hidden p-1.5 flex flex-col gap-0.5',
            menuPlacement === 'top' ? 'bottom-full mb-2' : 'top-full mt-2'
          )}
        >
          <div className="px-2.5 py-1 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">
            <AtSign className="w-3 h-3 text-[var(--accent)]" />
            <span>Mention a member</span>
          </div>
          {candidates.map((candidate, idx) => {
            const active = idx === selectedIndex;
            return (
              <button
                key={candidate.id}
                type="button"
                role="option"
                aria-selected={active}
                onMouseDown={(e) => {
                  e.preventDefault();
                  selectCandidate(candidate);
                }}
                className={cn(
                  'w-full text-left px-2.5 py-2 rounded-lg flex items-center justify-between gap-2.5 transition-colors',
                  active
                    ? 'bg-[var(--accent-soft)] text-[var(--ink-primary)]'
                    : 'hover:bg-[var(--bg-elevated)] text-[var(--ink-secondary)]'
                )}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <UserAvatar
                    src={candidate.avatar_url}
                    name={candidate.full_name}
                    size="sm"
                  />
                  <span className="min-w-0">
                    <span className="block text-[13px] font-semibold text-[var(--ink-primary)] truncate">
                      {candidate.full_name}
                    </span>
                    <span className="block font-mono text-[11px] text-[var(--accent)] truncate">
                      @{candidate.username}
                    </span>
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

import React from 'react';
import { isBlockedAdultUrl } from '../../lib/adultLinks';

const URL_PATTERN =
  /((?:https?:\/\/|www\.)[^\s<>]+|\b(?:[a-z0-9-]+\.)+(?:com|org|net|io|dev|edu|gov|in|ai|app|co|me|xyz)(?:\/[^\s<>]*)?)/gi;

function splitTrailingPunctuation(raw: string): { clean: string; trailing: string } {
  let clean = raw;
  let trailing = '';

  while (clean.length > 0) {
    const last = clean[clean.length - 1];
    if ('.,!?;:\'"'.includes(last)) {
      trailing = last + trailing;
      clean = clean.slice(0, -1);
      continue;
    }
    if (last === ')' || last === ']') {
      const openChar = last === ')' ? '(' : '[';
      const opens = (clean.match(new RegExp(`\\${openChar}`, 'g')) ?? []).length;
      const closes = (clean.match(new RegExp(`\\${last}`, 'g')) ?? []).length;
      if (closes > opens) {
        trailing = last + trailing;
        clean = clean.slice(0, -1);
        continue;
      }
    }
    break;
  }

  return { clean, trailing };
}

function toSafeHref(candidate: string): string | null {
  const withScheme = /^https?:\/\//i.test(candidate) ? candidate : `https://${candidate}`;
  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.href;
  } catch {
    return null;
  }
}

export function LinkedText({ text }: { text: string }) {
  if (!text) return null;

  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;

  for (const match of text.matchAll(URL_PATTERN)) {
    const matchIndex = match.index ?? 0;
    const rawMatch = match[0];

    // Skip matches preceded by '@' or email-like prefixes (e.g. user@example.com)
    if (matchIndex > 0 && text[matchIndex - 1] === '@') {
      continue;
    }

    if (matchIndex > lastIndex) {
      nodes.push(text.slice(lastIndex, matchIndex));
    }

    const { clean, trailing } = splitTrailingPunctuation(rawMatch);
    const safeHref = clean ? toSafeHref(clean) : null;

    if (clean && isBlockedAdultUrl(clean)) {
      nodes.push(
        <span
          key={`${matchIndex}-blocked`}
          className="font-mono text-[12px] text-red-400 bg-red-500/10 border border-red-500/25 rounded px-1.5 py-0.5"
        >
          [link removed by safety policy]
        </span>
      );
      if (trailing) nodes.push(trailing);
    } else if (safeHref) {
      nodes.push(
        <a
          key={`${matchIndex}-${clean}`}
          href={safeHref}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="text-[var(--accent)] hover:text-[var(--accent-2)] underline underline-offset-2 decoration-[var(--accent)]/45 hover:decoration-current break-words transition-colors"
        >
          {clean}
        </a>
      );
      if (trailing) nodes.push(trailing);
    } else {
      nodes.push(rawMatch);
    }

    lastIndex = matchIndex + rawMatch.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return <>{nodes}</>;
}

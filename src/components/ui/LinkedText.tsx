import React from 'react';
import { Link } from 'react-router-dom';
import { isBlockedAdultUrl } from '../../lib/adultLinks';
import { MENTION_TOKEN_REGEX } from '../../lib/mentions';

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

function renderTextWithMentions(segment: string, keyPrefix: string): React.ReactNode[] {
  if (!segment) return [];
  const out: React.ReactNode[] = [];
  let cursor = 0;

  for (const match of segment.matchAll(MENTION_TOKEN_REGEX)) {
    const fullIndex = match.index ?? 0;
    const prefix = match[1] ?? '';
    const username = match[2];
    const atIndex = fullIndex + prefix.length;

    if (atIndex > cursor) {
      out.push(segment.slice(cursor, atIndex));
    }

    out.push(
      <Link
        key={`${keyPrefix}-mention-${atIndex}-${username}`}
        to={`/profile/${username}`}
        onClick={(e) => e.stopPropagation()}
        className="inline-flex items-center rounded-md px-1 py-0.5 mx-0.5 bg-[var(--accent-soft)] text-[var(--accent)] hover:underline font-medium transition-colors"
      >
        @{username}
      </Link>
    );

    cursor = atIndex + 1 + username.length;
  }

  if (cursor < segment.length) {
    out.push(segment.slice(cursor));
  }

  return out;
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
      nodes.push(...renderTextWithMentions(text.slice(lastIndex, matchIndex), `seg-${lastIndex}`));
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
      nodes.push(...renderTextWithMentions(rawMatch, `raw-${matchIndex}`));
    }

    lastIndex = matchIndex + rawMatch.length;
  }

  if (lastIndex < text.length) {
    nodes.push(...renderTextWithMentions(text.slice(lastIndex), `tail-${lastIndex}`));
  }

  return <>{nodes}</>;
}

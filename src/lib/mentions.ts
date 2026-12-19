export interface ActiveMentionMatch {
  query: string;
  startIndex: number;
  endIndex: number;
}

/**
 * Matches @username handles (3-30 chars of letters, numbers, underscores)
 * while ignoring email addresses like user@example.com.
 */
export const MENTION_TOKEN_REGEX = /(^|[^a-zA-Z0-9_.+-])@([a-zA-Z0-9_]{3,30})(?![a-zA-Z0-9_.]*\.[a-zA-Z]{2,})\b/g;

export function extractMentionedUsernames(text: string): string[] {
  if (!text) return [];
  const seen = new Set<string>();
  const results: string[] = [];

  for (const match of text.matchAll(MENTION_TOKEN_REGEX)) {
    const username = match[2];
    if (!username) continue;
    const key = username.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      results.push(username);
    }
  }

  return results;
}

/**
 * Detects if the user is actively typing an `@query` token right before `cursorPos`.
 */
export function findActiveMentionQuery(
  text: string,
  cursorPos: number
): ActiveMentionMatch | null {
  if (cursorPos < 0 || cursorPos > text.length) return null;
  const beforeCursor = text.slice(0, cursorPos);
  const match = beforeCursor.match(/(?:^|[^a-zA-Z0-9_.+-])@([a-zA-Z0-9_]{0,30})$/);
  if (!match) return null;

  const query = match[1] ?? '';
  const atIndex = beforeCursor.lastIndexOf('@');
  if (atIndex < 0) return null;

  return {
    query,
    startIndex: atIndex,
    endIndex: cursorPos,
  };
}

export function insertMentionAtCursor(
  text: string,
  startIndex: number,
  endIndex: number,
  username: string
): { nextText: string; nextCursor: number } {
  const before = text.slice(0, startIndex);
  const after = text.slice(endIndex);
  const needsTrailingSpace = after.length === 0 || !/^\s/.test(after);
  const inserted = `@${username}${needsTrailingSpace ? ' ' : ''}`;
  const nextText = `${before}${inserted}${after}`;
  const nextCursor = before.length + inserted.length;
  return { nextText, nextCursor };
}

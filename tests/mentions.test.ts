import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  extractMentionedUsernames,
  findActiveMentionQuery,
  insertMentionAtCursor,
} from '../src/lib/mentions.ts';

test('extractMentionedUsernames parses valid handles and ignores emails/duplicates', () => {
  const text =
    'Hey @alice_dev and @Bob99, check @ALICE_DEV notes or email help@example.com or @gmail.com!';
  const mentions = extractMentionedUsernames(text);
  assert.deepEqual(mentions, ['alice_dev', 'Bob99']);
});

test('findActiveMentionQuery detects @query at cursor and ignores emails', () => {
  const typing = 'What do you think @sha';
  const match = findActiveMentionQuery(typing, typing.length);
  assert.deepEqual(match, { query: 'sha', startIndex: 18, endIndex: 22 });

  const justAt = '@';
  assert.deepEqual(findActiveMentionQuery(justAt, 1), {
    query: '',
    startIndex: 0,
    endIndex: 1,
  });

  const email = 'contact me at user@gm';
  assert.equal(findActiveMentionQuery(email, email.length), null);
});

test('insertMentionAtCursor replaces partial query and updates cursor position', () => {
  const text = 'Hey @sh check this out';
  const res = insertMentionAtCursor(text, 4, 7, 'shaz24');
  assert.equal(res.nextText, 'Hey @shaz24 check this out');
  assert.equal(res.nextCursor, 11);

  const endText = 'Hey @sh';
  const endRes = insertMentionAtCursor(endText, 4, 7, 'shaz24');
  assert.equal(endRes.nextText, 'Hey @shaz24 ');
  assert.equal(endRes.nextCursor, 12);
});

test('Mention SQL migration defines safe triggers for discussions, comments, and messages', () => {
  const sql = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/migrations/202612190002_user_mentions.sql'),
    'utf8'
  );

  assert.ok(sql.includes('trg_notify_discussion_mentions'));
  assert.ok(sql.includes('trg_notify_comment_mentions'));
  assert.ok(sql.includes('trg_notify_message_mentions'));
  assert.ok(sql.includes('is_blocked_between'));
  assert.ok(sql.includes("v_target_id <> v_conv.participant_one_id"));
  assert.ok(sql.includes("moderation_status, 'approved') <> 'approved'"));
});

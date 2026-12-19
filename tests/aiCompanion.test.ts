import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  aiCompanionResponseSchema,
  detectConversationSafetyBlock,
  detectDisciplinesInMessages,
  evaluateAICompanionStatus,
  evaluateLightweightTrigger,
} from '../src/lib/aiCompanion.ts';
import type { AIConversationSettings, ChatMessage } from '../src/types/database.ts';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const USER_C = '33333333-3333-4333-8333-333333333333';
const CONV_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

function makeSettings(overrides: Partial<AIConversationSettings> = {}): AIConversationSettings {
  return {
    id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    conversation_id: CONV_ID,
    participant_one_id: USER_A,
    participant_two_id: USER_B,
    participant_one_consent: true,
    participant_one_consent_at: '2026-12-19T10:00:00.000Z',
    participant_two_consent: true,
    participant_two_consent_at: '2026-12-19T10:01:00.000Z',
    participant_one_enabled: true,
    participant_two_enabled: true,
    paused_until: null,
    paused_by: null,
    revival_enabled: true,
    perspective_bridge_enabled: true,
    devils_advocate_enabled: true,
    knowledge_connector_enabled: true,
    fact_explorer_enabled: true,
    revival_inactivity_minutes: 4,
    revival_min_messages: 6,
    cooldown_seconds: 180,
    history_window_size: 12,
    retention_days: 30,
    active_lock_until: null,
    last_intervention_at: null,
    last_analyzed_message_id: null,
    created_at: '2026-12-19T10:00:00.000Z',
    updated_at: '2026-12-19T10:00:00.000Z',
    ...overrides,
  };
}

function makeMessages(items: Array<{ sender: string; content: string; minsAgo?: number }>): ChatMessage[] {
  const baseMs = Date.parse('2026-12-19T12:00:00.000Z');
  return items.map((item, idx) => {
    const ts = new Date(baseMs - (item.minsAgo ?? (items.length - idx)) * 60_000).toISOString();
    return {
      id: `00000000-0000-4000-8000-${String(idx + 1).padStart(12, '0')}`,
      conversation_id: CONV_ID,
      sender_id: item.sender,
      content: item.content,
      reply_to_message_id: null,
      is_deleted: false,
      created_at: ts,
      updated_at: ts,
    };
  });
}

// Scenario 1: Two users have an active conversation (lightweight rules avoid unnecessary AI calls)
test('Scenario 1: Active ordinary conversation does not trigger expensive AI analysis', () => {
  const msgs = makeMessages([
    { sender: USER_A, content: 'Hey, how did your reading on urban transit go today?' },
    { sender: USER_B, content: 'Pretty good! I finished two chapters before dinner.' },
    { sender: USER_A, content: 'Nice, I am making some tea and reviewing notes too.' },
  ]);

  const decision = evaluateLightweightTrigger({
    settings: makeSettings(),
    recentMessages: msgs,
    totalMessageCount: msgs.length,
    lastMessageAt: msgs[msgs.length - 1].created_at,
    triggerSource: 'message_rule',
    nowMs: Date.parse('2026-12-19T12:00:30.000Z'),
  });

  assert.equal(decision.shouldAnalyze, false);
  assert.equal(decision.reasonCode, 'no_rule_triggered');
});

// Scenario 2 & 3: Conversation becomes inactive (6+ msgs, >= 4m idle) -> AI proposes relevant topic
test('Scenario 2 & 3: Inactive conversation triggers Conversation Revival and validates relevant topic output', () => {
  const msgs = makeMessages([
    { sender: USER_A, content: 'I have been thinking about how cities design bike lanes.', minsAgo: 10 },
    { sender: USER_B, content: 'Protected lanes make a huge difference for commuters.', minsAgo: 9 },
    { sender: USER_A, content: 'True, especially near intersections where visibility drops.', minsAgo: 8 },
    { sender: USER_B, content: 'Amsterdam solved a lot of that with raised crossings.', minsAgo: 7 },
    { sender: USER_A, content: 'Wonder how well that translates to humid coastal cities.', minsAgo: 6 },
    { sender: USER_B, content: 'Drainage and shade trees would probably matter a lot.', minsAgo: 5 },
  ]);

  const nowMs = Date.parse('2026-12-19T12:00:00.000Z'); // 5 mins after last message

  // Under message threshold should NOT trigger
  const tooFew = evaluateLightweightTrigger({
    settings: makeSettings(),
    recentMessages: msgs.slice(0, 4),
    totalMessageCount: 4,
    lastMessageAt: msgs[3].created_at,
    triggerSource: 'inactivity_cron',
    nowMs,
  });
  assert.equal(tooFew.shouldAnalyze, false);
  assert.equal(tooFew.reasonCode, 'revival_insufficient_messages');

  // Meeting >= 6 messages and >= 4 mins idle SHOULD trigger revival
  const ready = evaluateLightweightTrigger({
    settings: makeSettings(),
    recentMessages: msgs,
    totalMessageCount: 6,
    lastMessageAt: msgs[5].created_at,
    triggerSource: 'inactivity_cron',
    nowMs,
  });
  assert.equal(ready.shouldAnalyze, true);
  assert.equal(ready.candidateMode, 'conversation_revival');

  const sampleRevivalOutput = aiCompanionResponseSchema.parse({
    should_intervene: true,
    mode: 'conversation_revival',
    confidence: 0.86,
    topic: 'Climate-adapted protected bike infrastructure',
    summary: 'You both explored how Dutch raised crossings might adapt to hot, humid coastal cities.',
    perspectives: [
      {
        label: 'Infrastructure lens',
        viewpoint: 'Shade canopies and permeable drainage turn bike corridors into flood buffers.',
        reasoning: 'Coastal heat and monsoon runoff change material and tree-cover priorities.',
        assumptions: ['Street width allows vegetated bioswales'],
      },
    ],
    message: 'You touched on an interesting tension between Dutch intersection geometry and coastal monsoon climates.',
    suggested_question: 'Which local street near you would benefit most from shaded, raised crossings first?',
    sources_needed: false,
  });
  assert.equal(sampleRevivalOutput.mode, 'conversation_revival');
  assert.ok(sampleRevivalOutput.suggested_question.length > 10);
});

// Scenario 4 & 5: Two users disagree -> Perspective Bridge explains both sides
test('Scenario 4 & 5: Meaningful disagreement triggers Perspective Bridge and validates structured reasoning', () => {
  const trivialMsgs = makeMessages([
    { sender: USER_A, content: 'I prefer dark roast coffee in the morning.' },
    { sender: USER_B, content: 'I disagree, I prefer green tea for the flavor!' },
    { sender: USER_A, content: 'Fair enough, coffee wakes me up faster.' },
    { sender: USER_B, content: 'I see it differently, tea feels gentler on my stomach.' },
  ]);
  const trivialDecision = evaluateLightweightTrigger({
    settings: makeSettings(),
    recentMessages: trivialMsgs,
    totalMessageCount: 4,
    lastMessageAt: trivialMsgs[3].created_at,
    triggerSource: 'message_rule',
  });
  assert.equal(trivialDecision.shouldAnalyze, false);

  const debateMsgs = makeMessages([
    { sender: USER_A, content: 'Open-weight AI models should be released without restrictions so researchers can audit safety.' },
    { sender: USER_B, content: 'Open weights help auditing, though irreversible proliferation carries real bio-risk.' },
    { sender: USER_A, content: 'Restricting weights only concentrates power among a few large corporations.' },
    { sender: USER_B, content: 'I disagree with releasing frontier weights publicly because you cannot patch a leaked model.' },
  ]);

  const debateDecision = evaluateLightweightTrigger({
    settings: makeSettings(),
    recentMessages: debateMsgs,
    totalMessageCount: 4,
    lastMessageAt: debateMsgs[3].created_at,
    triggerSource: 'message_rule',
  });

  assert.equal(debateDecision.shouldAnalyze, true);
  assert.equal(debateDecision.candidateMode, 'perspective_bridge');

  const validated = aiCompanionResponseSchema.parse({
    should_intervene: true,
    mode: 'perspective_bridge',
    confidence: 0.91,
    topic: 'Open-weight AI governance',
    summary: 'Both participants care about safety, splitting over openness vs irreversibility.',
    perspectives: [
      {
        label: 'Participant A',
        viewpoint: 'Broad weight access enables independent safety audits and prevents monopoly.',
        reasoning: 'Closed models reduce external scrutiny.',
        assumptions: ['Distributed defenders outpace misuse'],
      },
      {
        label: 'Participant B',
        viewpoint: 'Unrestricted weights are irreversible once downloaded.',
        reasoning: 'Post-release mitigations cannot recall copies already distributed.',
        assumptions: ['High-capability thresholds carry asymmetric tail risk'],
      },
    ],
    message: 'You both share a goal of safer AI systems, while weighing transparency against irreversibility differently.',
    suggested_question: 'Could tiered researcher access solve auditing without full public weight dumps?',
    sources_needed: false,
    mode_details: {
      main_disagreement: 'Whether frontier model weights should be publicly released.',
      participant_a_reasoning: 'Independent auditing requires open inspection and avoids corporate gatekeeping.',
      participant_b_reasoning: 'Publicly released weights cannot be recalled if severe flaws appear.',
      underlying_assumptions: ['Transparency vs containment tradeoffs'],
      points_of_agreement: ['Safety auditing is essential'],
      points_requiring_clarification: ['Which capability tiers cross irreversible risk thresholds'],
    },
  });
  assert.equal(validated.perspectives.length, 2);
});

// Scenario 6 & 7: Strongly held factual claim -> Devil's Advocate constructive alternative
test('Scenario 6 & 7: Strong universal claim triggers Devils Advocate', () => {
  const msgs = makeMessages([
    { sender: USER_A, content: 'We were comparing different ways students retain technical material.' },
    { sender: USER_B, content: 'Active recall has come up in a lot of cognitive science threads.' },
    { sender: USER_A, content: 'Honestly, rereading notes is completely useless and spaced repetition always guarantees top retention.' },
  ]);

  const decision = evaluateLightweightTrigger({
    settings: makeSettings(),
    recentMessages: msgs,
    totalMessageCount: 3,
    lastMessageAt: msgs[2].created_at,
    triggerSource: 'message_rule',
  });

  assert.equal(decision.shouldAnalyze, true);
  assert.equal(decision.candidateMode, 'devils_advocate');
});

// Scenario 8: Conversation moves across unrelated disciplines -> Knowledge Connector
test('Scenario 8: Cross-disciplinary exchange triggers Knowledge Connector', () => {
  const msgs = makeMessages([
    { sender: USER_A, content: 'In ancient mythology, trickster archetypes often test social boundaries.' },
    { sender: USER_B, content: 'That reminds me of cognitive bias studies in psychology around rule breaking.' },
    { sender: USER_A, content: 'Yes, both frame how memory and narrative shape group behavior.' },
  ]);

  const disciplines = detectDisciplinesInMessages(msgs);
  assert.ok(disciplines.includes('mythology'));
  assert.ok(disciplines.includes('psychology'));

  const decision = evaluateLightweightTrigger({
    settings: makeSettings(),
    recentMessages: msgs,
    totalMessageCount: 3,
    lastMessageAt: msgs[2].created_at,
    triggerSource: 'message_rule',
  });

  assert.equal(decision.shouldAnalyze, true);
  assert.equal(decision.candidateMode, 'knowledge_connector');
});

// Scenario 9: User explicitly requests AI assistance (Ask AI / Fact Check)
test('Scenario 9: Explicit user requests route to Fact Explorer or requested mode even during cooldown', () => {
  const msgs = makeMessages([
    { sender: USER_A, content: 'I read that octopuses have three hearts and edit their own RNA.' },
    { sender: USER_B, content: 'Wait, let us verify that claim.' },
  ]);

  const decision = evaluateLightweightTrigger({
    settings: makeSettings({ last_intervention_at: '2026-12-19T11:59:30.000Z' }),
    recentMessages: msgs,
    totalMessageCount: 2,
    lastMessageAt: msgs[1].created_at,
    triggerSource: 'fact_check',
    requestedMode: 'fact_explorer',
    nowMs: Date.parse('2026-12-19T12:00:00.000Z'),
  });

  assert.equal(decision.shouldAnalyze, true);
  assert.equal(decision.candidateMode, 'fact_explorer');
  assert.equal(decision.reasonCode, 'explicit_user_request');
});

// Scenario 10: One participant disables AI
test('Scenario 10: One participant disabling AI blocks both automatic and explicit triggers', () => {
  const settings = makeSettings({ participant_two_enabled: false });
  const status = evaluateAICompanionStatus(settings, USER_A);
  assert.equal(status.active, false);
  assert.equal(status.statusCode, 'disabled');

  const msgs = makeMessages([
    { sender: USER_A, content: 'Please fact check this claim immediately.' },
  ]);
  const decision = evaluateLightweightTrigger({
    settings,
    recentMessages: msgs,
    totalMessageCount: 1,
    lastMessageAt: msgs[0].created_at,
    triggerSource: 'explicit_request',
  });
  assert.equal(decision.shouldAnalyze, false);
  assert.equal(decision.reasonCode, 'ai_disabled_by_participant');
});

// Scenario 11: One participant withdraws consent
test('Scenario 11: Withdrawing consent immediately halts AI analysis', () => {
  const settings = makeSettings({ participant_one_consent: false, participant_one_consent_at: null });
  const status = evaluateAICompanionStatus(settings, USER_B);
  assert.equal(status.active, false);
  assert.equal(status.statusCode, 'awaiting_consent');

  const msgs = makeMessages([
    { sender: USER_A, content: 'I strongly disagree with your conclusion on monetary policy.' },
    { sender: USER_B, content: 'No, because inflation always follows fiscal expansion.' },
  ]);
  const decision = evaluateLightweightTrigger({
    settings,
    recentMessages: msgs,
    totalMessageCount: 2,
    lastMessageAt: msgs[1].created_at,
    triggerSource: 'explicit_request',
  });
  assert.equal(decision.shouldAnalyze, false);
  assert.equal(decision.reasonCode, 'consent_missing');
});

// Scenario 12: API errors, invalid output, and safety shield checks
test('Scenario 12: Invalid Zod responses fail safely and safety guard blocks crisis/harassment', () => {
  const badSchema = aiCompanionResponseSchema.safeParse({
    should_intervene: true,
    mode: 'unknown_mode',
    confidence: 1.5,
  });
  assert.equal(badSchema.success, false);

  const crisisMsgs = makeMessages([
    { sender: USER_A, content: 'I feel hopeless and I want to die tonight.' },
  ]);
  const safety = detectConversationSafetyBlock(crisisMsgs);
  assert.equal(safety.blocked, true);
  assert.equal(safety.category, 'crisis');

  const decision = evaluateLightweightTrigger({
    settings: makeSettings(),
    recentMessages: crisisMsgs,
    totalMessageCount: 1,
    lastMessageAt: crisisMsgs[0].created_at,
    triggerSource: 'explicit_request',
  });
  assert.equal(decision.shouldAnalyze, false);
  assert.equal(decision.reasonCode, 'safety_blocked_crisis');
});

// Scenario 13: Multiple triggers happening simultaneously (cooldown + duplicate fingerprint)
test('Scenario 13: Cooldown and duplicate context fingerprints prevent simultaneous duplicate interventions', () => {
  const msgs = makeMessages([
    { sender: USER_A, content: 'We were comparing historical empires and economic cycles.' },
    { sender: USER_B, content: 'Cybersecurity and sociology both show trust collapses fast.' },
    { sender: USER_A, content: 'I disagree with reducing institutional collapse to one cause.' },
    { sender: USER_B, content: 'Is that actually true? Can we verify that?' },
  ]);

  // First evaluation picks one prioritized mode (Fact Explorer), not multiple simultaneous modes
  const first = evaluateLightweightTrigger({
    settings: makeSettings(),
    recentMessages: msgs,
    totalMessageCount: 4,
    lastMessageAt: msgs[3].created_at,
    triggerSource: 'message_rule',
  });
  assert.equal(first.shouldAnalyze, true);
  assert.equal(first.candidateMode, 'fact_explorer');

  // Re-evaluating same fingerprint is blocked as duplicate
  const dup = evaluateLightweightTrigger({
    settings: makeSettings(),
    recentMessages: msgs,
    totalMessageCount: 4,
    lastMessageAt: msgs[3].created_at,
    triggerSource: 'message_rule',
    existingFingerprints: [first.contextFingerprint],
  });
  assert.equal(dup.shouldAnalyze, false);
  assert.equal(dup.reasonCode, 'duplicate_intervention_prevented');

  // Cooldown active blocks immediate subsequent auto-trigger
  const duringCooldown = evaluateLightweightTrigger({
    settings: makeSettings({ last_intervention_at: '2026-12-19T11:59:00.000Z' }),
    recentMessages: msgs,
    totalMessageCount: 4,
    lastMessageAt: msgs[3].created_at,
    triggerSource: 'message_rule',
    nowMs: Date.parse('2026-12-19T12:00:00.000Z'),
  });
  assert.equal(duringCooldown.shouldAnalyze, false);
  assert.equal(duringCooldown.reasonCode, 'cooldown_active');
});

// Scenario 14: Unauthorized user access & Supabase RLS verification
test('Scenario 14: Migration enforces participant-only RLS, partner consent isolation, and atomic locking', async () => {
  const migrationPath = path.resolve(
    process.cwd(),
    'supabase/migrations/202612190001_conversations_and_ai_companion.sql'
  );
  const sql = fs.readFileSync(migrationPath, 'utf8');

  const requiredTables = [
    'conversations',
    'messages',
    'ai_conversation_settings',
    'ai_interventions',
    'ai_conversation_events',
    'ai_feedback',
    'ai_usage_limits',
  ];

  for (const tbl of requiredTables) {
    assert.ok(
      sql.includes(`alter table public.${tbl} enable row level security;`),
      `RLS must be enabled on ${tbl}`
    );
  }

  assert.ok(sql.includes('create or replace function public.is_conversation_participant'));
  assert.ok(sql.includes('create or replace function public.guard_ai_settings_update'));
  assert.ok(sql.includes('create or replace function public.guard_ai_intervention_update'));
  assert.ok(sql.includes('create or replace function public.acquire_ai_intervention_lock'));
  assert.ok(sql.includes('create or replace function public.delete_ai_history_for_conversation'));
  assert.ok(sql.includes('is_blocked_between'));

  // Ensure frontend never embeds OPENAI_API_KEY
  const srcFiles = fs.readdirSync(path.resolve(process.cwd(), 'src'), { recursive: true }) as string[];
  for (const rel of srcFiles) {
    if (!rel.endsWith('.ts') && !rel.endsWith('.tsx')) continue;
    const content = fs.readFileSync(path.resolve(process.cwd(), 'src', rel), 'utf8');
    assert.equal(
      content.includes('OPENAI_API_KEY'),
      false,
      `Frontend file src/${rel} must never reference OPENAI_API_KEY`
    );
  }

  // Optional live multi-account Supabase RLS check when test JWTs are supplied
  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY;
  const unauthJwt = process.env.TEST_UNAUTH_USER_JWT;
  const protectedConvId = process.env.TEST_CONVERSATION_ID;

  if (supabaseUrl && anonKey && unauthJwt && protectedConvId) {
    const res = await fetch(
      `${supabaseUrl}/rest/v1/ai_interventions?conversation_id=eq.${protectedConvId}&select=id`,
      {
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${unauthJwt}`,
        },
      }
    );
    assert.equal(res.status, 200);
    const rows = (await res.json()) as unknown[];
    assert.equal(rows.length, 0, 'Unauthorized user C must see zero AI interventions via RLS');
  }
});

// Verify UI status check helper for User C (unauthorized / non-participant)
test('UI status helper safely treats uninitialized or non-participant contexts as inactive', () => {
  const status = evaluateAICompanionStatus(null, USER_C);
  assert.equal(status.active, false);
  assert.equal(status.myConsent, false);
});

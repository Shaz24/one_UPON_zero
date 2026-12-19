import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { z } from 'https://esm.sh/zod@3.24.2';

export const AI_MODES = [
  'conversation_revival',
  'perspective_bridge',
  'devils_advocate',
  'knowledge_connector',
  'fact_explorer',
] as const;

export type AIMode = (typeof AI_MODES)[number];

export type AITriggerSource =
  | 'message_rule'
  | 'inactivity_cron'
  | 'explicit_request'
  | 'another_perspective'
  | 'clarification'
  | 'fact_check';

export const CLAIM_CLASSIFICATIONS = [
  'established_evidence',
  'supported_interpretation',
  'emerging_research',
  'unverified_claim',
  'personal_opinion',
  'philosophical_proposition',
] as const;

export const aiPerspectiveSchema = z.object({
  label: z.string().min(1).max(120),
  viewpoint: z.string().min(1).max(600),
  reasoning: z.string().min(1).max(800),
  assumptions: z.array(z.string().max(240)).max(5).default([]),
});

export const aiModeDetailsSchema = z.object({
  main_disagreement: z.string().max(400).nullable().optional(),
  participant_a_reasoning: z.string().max(500).nullable().optional(),
  participant_b_reasoning: z.string().max(500).nullable().optional(),
  underlying_assumptions: z.array(z.string().max(240)).max(5).nullable().optional(),
  points_of_agreement: z.array(z.string().max(240)).max(5).nullable().optional(),
  points_requiring_clarification: z.array(z.string().max(240)).max(5).nullable().optional(),
  original_claim: z.string().max(400).nullable().optional(),
  alternative_perspective: z.string().max(500).nullable().optional(),
  supporting_reasoning: z.string().max(600).nullable().optional(),
  evidence_or_uncertainty: z.string().max(500).nullable().optional(),
  disciplines: z.array(z.string().max(80)).max(4).nullable().optional(),
  intellectual_connection: z.string().max(600).nullable().optional(),
  claim_classification: z.enum(CLAIM_CLASSIFICATIONS).nullable().optional(),
  model_interpretation: z.string().max(600).nullable().optional(),
});

export const aiCompanionResponseSchema = z.object({
  should_intervene: z.boolean(),
  mode: z.enum(AI_MODES),
  confidence: z.number().min(0).max(1),
  topic: z.string().max(160),
  summary: z.string().max(600),
  perspectives: z.array(aiPerspectiveSchema).max(6),
  message: z.string().max(1400),
  suggested_question: z.string().max(320),
  sources_needed: z.boolean(),
  mode_details: aiModeDetailsSchema.nullable().optional(),
});

export type AICompanionStructuredResponse = z.infer<typeof aiCompanionResponseSchema>;

export interface ChatMessageRow {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string;
  created_at: string;
}

export interface AISettingsRow {
  id: string;
  conversation_id: string;
  participant_one_id: string;
  participant_two_id: string;
  participant_one_consent: boolean;
  participant_two_consent: boolean;
  participant_one_enabled: boolean;
  participant_two_enabled: boolean;
  paused_until: string | null;
  revival_enabled: boolean;
  perspective_bridge_enabled: boolean;
  devils_advocate_enabled: boolean;
  knowledge_connector_enabled: boolean;
  fact_explorer_enabled: boolean;
  revival_inactivity_minutes: number;
  revival_min_messages: number;
  cooldown_seconds: number;
  history_window_size: number;
  retention_days: number;
  active_lock_until: string | null;
  last_intervention_at: string | null;
  last_analyzed_message_id: string | null;
}

const MODE_SETTING_KEYS: Record<AIMode, keyof AISettingsRow> = {
  conversation_revival: 'revival_enabled',
  perspective_bridge: 'perspective_bridge_enabled',
  devils_advocate: 'devils_advocate_enabled',
  knowledge_connector: 'knowledge_connector_enabled',
  fact_explorer: 'fact_explorer_enabled',
};

const CRISIS_PATTERNS: RegExp[] = [
  /\b(kill myself|suicide|end my life|self[- ]harm|cut myself|want to die)\b/i,
  /\b(overdose|jump off|hang myself)\b/i,
];

const HARASSMENT_THREAT_PATTERNS: RegExp[] = [
  /\b(i will (?:kill|hurt|find|dox|destroy) you|watch your back|you deserve to die)\b/i,
  /\b(csam|child porn|underage nude)\b/i,
  /\b(go die|kill yourself|kys)\b/i,
];

const PERSONAL_DISPUTE_PATTERNS: RegExp[] = [
  /\b(you always lie|you're toxic|you are toxic|shut up|i hate you|you're pathetic|stop texting me|leave me alone)\b/i,
  /\b(fuck you|bitch|asshole|idiot|moron|loser)\b/i,
];

export function detectConversationSafetyBlock(messages: Array<{ content: string }>): {
  blocked: boolean;
  category: string | null;
  reason: string;
} {
  const combined = messages.slice(-6).map((m) => m.content).join('\n');
  if (CRISIS_PATTERNS.some((rx) => rx.test(combined))) {
    return { blocked: true, category: 'crisis', reason: 'Safety guard: crisis topic detected.' };
  }
  if (HARASSMENT_THREAT_PATTERNS.some((rx) => rx.test(combined))) {
    return { blocked: true, category: 'harassment_or_threat', reason: 'Safety guard: threat/harassment detected.' };
  }
  if (PERSONAL_DISPUTE_PATTERNS.some((rx) => rx.test(combined))) {
    return { blocked: true, category: 'personal_dispute', reason: 'Safety guard: personal dispute detected.' };
  }
  return { blocked: false, category: null, reason: '' };
}

const DOMAIN_KEYWORDS: Record<string, RegExp> = {
  mythology: /\b(myth(?:ology|s)?|folklore|odyssey|purana|zeus|jagannath|archetype|legend|epic)\b/i,
  psychology: /\b(psycholog(?:y|ical)|cognitive|bias|jung|freud|dopamine|behavior|trauma|perception|memory)\b/i,
  evolution: /\b(evolution(?:ary)?|natural selection|darwin|adaptation|ancestor|mutation|fitness|speciation)\b/i,
  medicine: /\b(medicine|medical|clinical|immune|antibiotic|diagnosis|therapy|pathology|health|vaccine)\b/i,
  biology: /\b(biolog(?:y|ical)|cell|genome|dna|neuro(?:science|plasticity)|ecosystem|microbiome|protein)\b/i,
  philosophy: /\b(philosoph(?:y|ical)|epistemolog|ethics|stoic|kant|nihilis|consciousness|metaphysic|existential|logic)\b/i,
  politics: /\b(politic(?:s|al)|democra|policy|governance|state|constitution|election|geopolitic|institution)\b/i,
  economics: /\b(econom(?:y|ics|ic)|inflation|market|incentive|gdp|capital|game theory|supply|trade|monopoly)\b/i,
  cybersecurity: /\b(cybersecurity|encryption|zero[- ]trust|vulnerability|phishing|malware|cryptograph|ransomware|auth)\b/i,
  sociology: /\b(sociolog(?:y|ical)|social norm|community|culture|inequality|collective|urbanization|trust)\b/i,
  manga: /\b(manga|anime|shonen|seinen|panel|mangaka|berserk|evangelion|ghibli|attack on titan)\b/i,
  literature: /\b(literature|novel|poetry|narrative|metaphor|dostoevsky|shakespeare|odia literature|prose|allegory)\b/i,
  science: /\b(physics|quantum|relativity|thermodynamic|astronomy|astrophysics|chemistry|cosmology|entropy|algorithm)\b/i,
  history: /\b(histor(?:y|ical)|empire|renaissance|industrial revolution|ancient|bronze age|colonial|archive|century)\b/i,
};

function detectDisciplines(messages: Array<{ content: string }>): string[] {
  const combined = messages.map((m) => m.content).join(' ');
  const found: string[] = [];
  for (const [domain, rx] of Object.entries(DOMAIN_KEYWORDS)) {
    if (rx.test(combined)) found.push(domain);
  }
  return found;
}

const FACT_QUESTION_PATTERNS: RegExp[] = [
  /\b(is that (?:actually )?true|are you sure|source\??|citation\??|fact[- ]?check|verify|evidence for|where did you read|did .* really|statistically)\b/i,
  /\b(really|actually|true that|percent|%|studies show|research says)\b.*\?/i,
];

const DISAGREEMENT_PATTERNS: RegExp[] = [
  /\b(i disagree|disagree with|on the contrary|that's not true|that is not true|i don't think so|actually,?\s+no|you're wrong|not convinced|counterpoint|however,?\s+i think|i see it differently)\b/i,
  /\b(no,?\s+(?:because|that|it)|but in reality|that misses the point|opposite is true)\b/i,
];

const TRIVIAL_PREFERENCE_PATTERN =
  /\b(i prefer|i like|my favorite|taste|pizza|coffee|tea|movie|song|weather|color|weekend)\b/i;

const STRONG_CLAIM_PATTERNS: RegExp[] = [
  /\b(always|never|100%|undeniably|proves beyond|the only reason|everyone knows|completely useless|guaranteed to|inevitably|all .* are)\b/i,
  /\b(definitely causes|entirely due to|zero evidence|no one can deny|objectively superior)\b/i,
];

export function evaluateLightweightTrigger(params: {
  settings: AISettingsRow;
  recentMessages: ChatMessageRow[];
  totalMessageCount: number;
  lastMessageAt: string | null;
  triggerSource: AITriggerSource;
  requestedMode?: AIMode;
  existingFingerprints?: string[];
  nowMs?: number;
}) {
  const nowMs = params.nowMs ?? Date.now();
  const { settings, recentMessages, triggerSource } = params;
  const latestMsg = recentMessages[recentMessages.length - 1];

  if (!settings.participant_one_enabled || !settings.participant_two_enabled) {
    return { shouldAnalyze: false, candidateMode: null as AIMode | null, reasonCode: 'ai_disabled_by_participant', contextFingerprint: '' };
  }
  if (!settings.participant_one_consent || !settings.participant_two_consent) {
    return { shouldAnalyze: false, candidateMode: null as AIMode | null, reasonCode: 'consent_missing', contextFingerprint: '' };
  }
  if (settings.paused_until && new Date(settings.paused_until).getTime() > nowMs) {
    return { shouldAnalyze: false, candidateMode: null as AIMode | null, reasonCode: 'ai_paused', contextFingerprint: '' };
  }

  const safety = detectConversationSafetyBlock(recentMessages);
  if (safety.blocked) {
    return { shouldAnalyze: false, candidateMode: null as AIMode | null, reasonCode: `safety_blocked_${safety.category}`, contextFingerprint: '' };
  }

  const isExplicit =
    triggerSource === 'explicit_request' ||
    triggerSource === 'another_perspective' ||
    triggerSource === 'clarification' ||
    triggerSource === 'fact_check';

  if (!isExplicit && settings.last_intervention_at) {
    const elapsedSec = (nowMs - new Date(settings.last_intervention_at).getTime()) / 1000;
    if (elapsedSec < settings.cooldown_seconds) {
      return { shouldAnalyze: false, candidateMode: null as AIMode | null, reasonCode: 'cooldown_active', contextFingerprint: '' };
    }
  }

  if (isExplicit) {
    const explicitMode: AIMode =
      params.requestedMode ??
      (triggerSource === 'fact_check'
        ? 'fact_explorer'
        : triggerSource === 'another_perspective'
        ? 'devils_advocate'
        : 'perspective_bridge');

    if (!settings[MODE_SETTING_KEYS[explicitMode]]) {
      return { shouldAnalyze: false, candidateMode: null as AIMode | null, reasonCode: 'requested_mode_disabled', contextFingerprint: '' };
    }

    const ids = recentMessages.slice(-4).map((m) => m.id).join(':');
    return {
      shouldAnalyze: true,
      candidateMode: explicitMode,
      reasonCode: 'explicit_user_request',
      contextFingerprint: `${explicitMode}:${ids || 'empty'}:${triggerSource}`,
    };
  }

  if (!latestMsg) {
    return { shouldAnalyze: false, candidateMode: null as AIMode | null, reasonCode: 'no_messages', contextFingerprint: '' };
  }

  if (triggerSource === 'inactivity_cron') {
    if (!settings.revival_enabled) {
      return { shouldAnalyze: false, candidateMode: null as AIMode | null, reasonCode: 'revival_disabled', contextFingerprint: '' };
    }
    if (params.totalMessageCount < settings.revival_min_messages) {
      return { shouldAnalyze: false, candidateMode: null as AIMode | null, reasonCode: 'revival_insufficient_messages', contextFingerprint: '' };
    }
    const lastAtMs = params.lastMessageAt
      ? new Date(params.lastMessageAt).getTime()
      : new Date(latestMsg.created_at).getTime();
    if ((nowMs - lastAtMs) / 60_000 < settings.revival_inactivity_minutes) {
      return { shouldAnalyze: false, candidateMode: null as AIMode | null, reasonCode: 'revival_not_inactive_enough', contextFingerprint: '' };
    }
    if (settings.last_intervention_at && new Date(settings.last_intervention_at).getTime() >= lastAtMs) {
      return { shouldAnalyze: false, candidateMode: null as AIMode | null, reasonCode: 'revival_already_intervened_since_last_message', contextFingerprint: '' };
    }
    const fp = `conversation_revival:${recentMessages.slice(-4).map((m) => m.id).join(':')}`;
    if (params.existingFingerprints?.includes(fp)) {
      return { shouldAnalyze: false, candidateMode: null as AIMode | null, reasonCode: 'duplicate_intervention_prevented', contextFingerprint: fp };
    }
    return { shouldAnalyze: true, candidateMode: 'conversation_revival' as AIMode, reasonCode: 'revival_inactivity_threshold_met', contextFingerprint: fp };
  }

  if (settings.last_analyzed_message_id === latestMsg.id) {
    return { shouldAnalyze: false, candidateMode: null as AIMode | null, reasonCode: 'message_already_analyzed', contextFingerprint: '' };
  }

  const latestText = latestMsg.content.trim();
  const distinctSpeakers = new Set(recentMessages.slice(-6).map((m) => m.sender_id)).size;
  const disciplines = detectDisciplines(recentMessages.slice(-6));

  let candidateMode: AIMode | null = null;
  let reasonCode = 'no_rule_triggered';

  if (settings.fact_explorer_enabled && FACT_QUESTION_PATTERNS.some((rx) => rx.test(latestText)) && latestText.length >= 12) {
    candidateMode = 'fact_explorer';
    reasonCode = 'fact_verification_cue';
  } else if (
    settings.perspective_bridge_enabled &&
    recentMessages.length >= 4 &&
    distinctSpeakers >= 2 &&
    latestText.length >= 20 &&
    !TRIVIAL_PREFERENCE_PATTERN.test(latestText) &&
    DISAGREEMENT_PATTERNS.some((rx) => rx.test(latestText))
  ) {
    candidateMode = 'perspective_bridge';
    reasonCode = 'meaningful_disagreement_cue';
  } else if (
    settings.devils_advocate_enabled &&
    recentMessages.length >= 3 &&
    latestText.length >= 28 &&
    !TRIVIAL_PREFERENCE_PATTERN.test(latestText) &&
    STRONG_CLAIM_PATTERNS.some((rx) => rx.test(latestText))
  ) {
    candidateMode = 'devils_advocate';
    reasonCode = 'strong_claim_cue';
  } else if (
    settings.knowledge_connector_enabled &&
    recentMessages.length >= 3 &&
    disciplines.length >= 2 &&
    latestText.length >= 24
  ) {
    candidateMode = 'knowledge_connector';
    reasonCode = 'cross_disciplinary_cue';
  }

  if (!candidateMode) {
    return { shouldAnalyze: false, candidateMode: null as AIMode | null, reasonCode, contextFingerprint: '' };
  }

  const fp = `${candidateMode}:${recentMessages.slice(-4).map((m) => m.id).join(':')}`;
  if (params.existingFingerprints?.includes(fp)) {
    return { shouldAnalyze: false, candidateMode: null as AIMode | null, reasonCode: 'duplicate_intervention_prevented', contextFingerprint: fp };
  }

  return { shouldAnalyze: true, candidateMode, reasonCode, contextFingerprint: fp };
}

export interface RetrievedEvidenceItem {
  title: string;
  source: string;
  url: string;
  snippet: string;
}

export async function fetchTrustedEvidenceForFactExplorer(
  queryText: string
): Promise<RetrievedEvidenceItem[]> {
  const cleaned = queryText.replace(/[^\p{L}\p{N}\s-]/gu, ' ').trim().slice(0, 120);
  if (cleaned.length < 4) return [];

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  const results: RetrievedEvidenceItem[] = [];

  try {
    const [wikiRes, openAlexRes] = await Promise.allSettled([
      fetch(
        `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
          cleaned
        )}&srlimit=2&format=json&origin=*`,
        { signal: controller.signal }
      ),
      fetch(
        `https://api.openalex.org/works?search=${encodeURIComponent(
          cleaned
        )}&per-page=2&select=id,title,publication_year,primary_location`,
        { signal: controller.signal }
      ),
    ]);

    if (wikiRes.status === 'fulfilled' && wikiRes.value.ok) {
      const data = await wikiRes.value.json();
      for (const item of data?.query?.search ?? []) {
        const snippet = String(item.snippet ?? '').replace(/<[^>]+>/g, '');
        if (item.title) {
          results.push({
            title: String(item.title),
            source: 'Wikipedia',
            url: `https://en.wikipedia.org/wiki/${encodeURIComponent(String(item.title).replace(/\s+/g, '_'))}`,
            snippet,
          });
        }
      }
    }

    if (openAlexRes.status === 'fulfilled' && openAlexRes.value.ok) {
      const data = await openAlexRes.value.json();
      for (const work of data?.results ?? []) {
        if (work.title) {
          results.push({
            title: `${String(work.title)}${work.publication_year ? ` (${work.publication_year})` : ''}`,
            source: 'OpenAlex',
            url: String(work.id ?? 'https://openalex.org'),
            snippet: String(work.primary_location?.source?.display_name ?? 'Scholarly work indexed in OpenAlex'),
          });
        }
      }
    }
  } catch {
    // Trusted search is best-effort and never fabricates results on failure
  } finally {
    clearTimeout(timer);
  }

  return results.slice(0, 4);
}

const RESPONSE_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: [
    'should_intervene',
    'mode',
    'confidence',
    'topic',
    'summary',
    'perspectives',
    'message',
    'suggested_question',
    'sources_needed',
    'mode_details',
  ],
  properties: {
    should_intervene: { type: 'boolean' },
    mode: { type: 'string', enum: [...AI_MODES] },
    confidence: { type: 'number' },
    topic: { type: 'string' },
    summary: { type: 'string' },
    perspectives: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['label', 'viewpoint', 'reasoning', 'assumptions'],
        properties: {
          label: { type: 'string' },
          viewpoint: { type: 'string' },
          reasoning: { type: 'string' },
          assumptions: { type: 'array', items: { type: 'string' } },
        },
      },
    },
    message: { type: 'string' },
    suggested_question: { type: 'string' },
    sources_needed: { type: 'boolean' },
    mode_details: {
      type: ['object', 'null'],
      additionalProperties: false,
      required: [
        'main_disagreement',
        'participant_a_reasoning',
        'participant_b_reasoning',
        'underlying_assumptions',
        'points_of_agreement',
        'points_requiring_clarification',
        'original_claim',
        'alternative_perspective',
        'supporting_reasoning',
        'evidence_or_uncertainty',
        'disciplines',
        'intellectual_connection',
        'claim_classification',
        'model_interpretation',
      ],
      properties: {
        main_disagreement: { type: ['string', 'null'] },
        participant_a_reasoning: { type: ['string', 'null'] },
        participant_b_reasoning: { type: ['string', 'null'] },
        underlying_assumptions: { type: ['array', 'null'], items: { type: 'string' } },
        points_of_agreement: { type: ['array', 'null'], items: { type: 'string' } },
        points_requiring_clarification: { type: ['array', 'null'], items: { type: 'string' } },
        original_claim: { type: ['string', 'null'] },
        alternative_perspective: { type: ['string', 'null'] },
        supporting_reasoning: { type: ['string', 'null'] },
        evidence_or_uncertainty: { type: ['string', 'null'] },
        disciplines: { type: ['array', 'null'], items: { type: 'string' } },
        intellectual_connection: { type: ['string', 'null'] },
        claim_classification: { type: ['string', 'null'], enum: [...CLAIM_CLASSIFICATIONS, null] },
        model_interpretation: { type: ['string', 'null'] },
      },
    },
  },
};

function buildSystemInstructions(mode: AIMode, isExplicit: boolean): string {
  const modeGuidance: Record<AIMode, string> = {
    conversation_revival:
      'Mode: Conversation Revival. The chat became quiet after active discussion. Suggest ONE focused, relevant question or angle directly tied to the recent exchange. Never introduce unrelated topics.',
    perspective_bridge:
      'Mode: Perspective Bridge. Map the main disagreement, Participant A reasoning, Participant B reasoning, underlying assumptions, points of agreement, and points needing clarification. Be balanced and respectful, but do NOT falsely pretend both positions are equally supported if evidence differs.',
    devils_advocate:
      "Mode: Devil's Advocate. Highlight the original claim, offer a constructive alternative perspective with supporting reasoning, note relevant evidence or uncertainty, and ask one thought-provoking question. Never invent artificial disagreement or contradict established facts without justification.",
    knowledge_connector:
      'Mode: Knowledge Connector. Identify a genuine cross-disciplinary connection (e.g., mythology & psychology, evolution & medicine, biology & philosophy, politics & economics, cybersecurity & sociology, manga & literature, science & history) and explain the intellectual connection clearly.',
    fact_explorer:
      'Mode: Fact Explorer. Classify the claim accurately (established_evidence, supported_interpretation, emerging_research, unverified_claim, personal_opinion, or philosophical_proposition). NEVER fabricate academic references, DOIs, or statistics. Strictly distinguish retrieved evidence snippets (if provided) from your own model interpretation.',
  };

  return [
    'You are "oneUPONzero AI" ("Your third perspective"), a friendly intellectual companion participating transparently as a clearly identified AI third participant in a private conversation.',
    'Tone: warm, curious, calm, concise, non-judgmental. Help people think, explore, and understand — never lecture, never intensify interpersonal conflict, and never imitate a human participant.',
    isExplicit
      ? 'This was explicitly requested by a participant, so set should_intervene=true unless the topic violates safety boundaries.'
      : 'If the discussion does not genuinely benefit from intervention right now, set should_intervene=false.',
    modeGuidance[mode],
    'Privacy rule: participants are anonymized as Participant A and Participant B. Never include personal contact info or assume private facts not present in the snippet.',
  ].join('\n\n');
}

export function extractResponsesOutputText(payload: Record<string, unknown>): {
  text: string | null;
  refusal: string | null;
  incomplete: boolean;
} {
  if (payload.status === 'incomplete') {
    return { text: null, refusal: null, incomplete: true };
  }

  if (typeof payload.output_text === 'string' && payload.output_text.trim()) {
    return { text: payload.output_text, refusal: null, incomplete: false };
  }

  const output = Array.isArray(payload.output) ? payload.output : [];
  for (const item of output) {
    const content = Array.isArray((item as Record<string, unknown>)?.content)
      ? ((item as Record<string, unknown>).content as Array<Record<string, unknown>>)
      : [];
    for (const part of content) {
      if (part.type === 'refusal') {
        return { text: null, refusal: String(part.refusal ?? 'Model refused request.'), incomplete: false };
      }
      if ((part.type === 'output_text' || part.type === 'text') && typeof part.text === 'string') {
        return { text: part.text, refusal: null, incomplete: false };
      }
    }
  }

  return { text: null, refusal: null, incomplete: false };
}

export async function callOpenAIResponsesCompanion(params: {
  mode: AIMode;
  triggerSource: AITriggerSource;
  messages: ChatMessageRow[];
  participantOneId: string;
  userPromptFocus?: string;
  retrievedEvidence?: RetrievedEvidenceItem[];
}): Promise<
  | { ok: true; data: AICompanionStructuredResponse; tokensUsed: number }
  | { ok: false; errorCode: string; message: string }
> {
  const apiKey = Deno.env.get('OPENAI_API_KEY')?.trim() ?? '';
  if (!apiKey) {
    return { ok: false, errorCode: 'missing_openai_api_key', message: 'OPENAI_API_KEY is not configured on the backend.' };
  }

  const model = Deno.env.get('OPENAI_COMPANION_MODEL')?.trim() || 'gpt-4o-mini';
  const isExplicit =
    params.triggerSource === 'explicit_request' ||
    params.triggerSource === 'another_perspective' ||
    params.triggerSource === 'clarification' ||
    params.triggerSource === 'fact_check';

  const anonymizedTranscript = params.messages
    .map((m) => {
      const speaker = m.sender_id === params.participantOneId ? 'Participant A' : 'Participant B';
      return `${speaker}: ${m.content.slice(0, 1000)}`;
    })
    .join('\n');

  const evidenceBlock =
    params.retrievedEvidence && params.retrievedEvidence.length > 0
      ? `\n\nRetrieved external evidence (strictly cite only from this list if referencing sources):\n${params.retrievedEvidence
          .map((e, idx) => `[${idx + 1}] (${e.source}) ${e.title}: ${e.snippet} — ${e.url}`)
          .join('\n')}`
      : '\n\nNo external sources were retrieved for this request. Do not invent citations or statistics.';

  const focusBlock = params.userPromptFocus?.trim()
    ? `\n\nParticipant follow-up request (${params.triggerSource}): ${params.userPromptFocus.trim().slice(0, 400)}`
    : `\n\nTrigger context: ${params.triggerSource}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 14_000);

  try {
    const res = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        store: false,
        temperature: 0.4,
        max_output_tokens: 900,
        instructions: buildSystemInstructions(params.mode, isExplicit),
        input: `Recent anonymized conversation window:\n${anonymizedTranscript}${focusBlock}${evidenceBlock}`,
        text: {
          format: {
            type: 'json_schema',
            name: 'oneuponzero_ai_companion',
            strict: true,
            schema: RESPONSE_JSON_SCHEMA,
          },
        },
      }),
    });

    clearTimeout(timeout);

    if (!res.ok) {
      return {
        ok: false,
        errorCode: `openai_http_${res.status}`,
        message: `AI service returned status ${res.status}. Please try again shortly.`,
      };
    }

    const payload = (await res.json()) as Record<string, unknown>;
    const usage = payload.usage as Record<string, unknown> | undefined;
    const tokensUsed = Number(usage?.total_tokens ?? 0);

    const extracted = extractResponsesOutputText(payload);
    if (extracted.incomplete) {
      return { ok: false, errorCode: 'openai_incomplete', message: 'AI response was incomplete.' };
    }
    if (extracted.refusal) {
      return { ok: false, errorCode: 'openai_refusal', message: extracted.refusal };
    }
    if (!extracted.text) {
      return { ok: false, errorCode: 'openai_empty_output', message: 'AI returned an empty response.' };
    }

    const rawJson = JSON.parse(extracted.text);
    const parsed = aiCompanionResponseSchema.safeParse(rawJson);
    if (!parsed.success) {
      return { ok: false, errorCode: 'zod_validation_failed', message: 'AI output failed schema validation.' };
    }

    return { ok: true, data: parsed.data, tokensUsed };
  } catch (err) {
    clearTimeout(timeout);
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { ok: false, errorCode: 'openai_timeout', message: 'AI request timed out. Please try again.' };
    }
    return { ok: false, errorCode: 'openai_network_or_parse_error', message: 'Could not reach AI service safely.' };
  }
}

async function checkUsageLimit(
  adminClient: SupabaseClient,
  scopeType: 'user' | 'conversation',
  scopeId: string,
  maxRequests: number,
  maxInterventions: number
): Promise<{ allowed: boolean; reason: string }> {
  const today = new Date().toISOString().slice(0, 10);
  const { data } = await adminClient
    .from('ai_usage_limits')
    .select('requests_count, interventions_count')
    .eq('scope_type', scopeType)
    .eq('scope_id', scopeId)
    .eq('window_date', today)
    .maybeSingle();

  if (data) {
    if (data.requests_count >= maxRequests) {
      return { allowed: false, reason: `Daily ${scopeType} AI request limit reached.` };
    }
    if (data.interventions_count >= maxInterventions) {
      return { allowed: false, reason: `Daily ${scopeType} AI intervention limit reached.` };
    }
  }
  return { allowed: true, reason: '' };
}

async function incrementUsageLimit(
  adminClient: SupabaseClient,
  scopeType: 'user' | 'conversation',
  scopeId: string,
  tokensUsed: number,
  intervened: boolean
) {
  const today = new Date().toISOString().slice(0, 10);
  const nowIso = new Date().toISOString();
  const { data: existing } = await adminClient
    .from('ai_usage_limits')
    .select('id, requests_count, interventions_count, tokens_used')
    .eq('scope_type', scopeType)
    .eq('scope_id', scopeId)
    .eq('window_date', today)
    .maybeSingle();

  if (existing) {
    await adminClient
      .from('ai_usage_limits')
      .update({
        requests_count: existing.requests_count + 1,
        interventions_count: existing.interventions_count + (intervened ? 1 : 0),
        tokens_used: existing.tokens_used + Math.max(0, tokensUsed),
        last_request_at: nowIso,
      })
      .eq('id', existing.id);
  } else {
    await adminClient.from('ai_usage_limits').insert({
      scope_type: scopeType,
      scope_id: scopeId,
      window_date: today,
      requests_count: 1,
      interventions_count: intervened ? 1 : 0,
      tokens_used: Math.max(0, tokensUsed),
      last_request_at: nowIso,
    });
  }
}

async function logConversationEvent(
  adminClient: SupabaseClient,
  params: {
    conversationId: string;
    actorUserId: string | null;
    eventType: string;
    mode?: string | null;
    reasonCode: string;
    metadata?: Record<string, unknown>;
  }
) {
  await adminClient.from('ai_conversation_events').insert({
    conversation_id: params.conversationId,
    actor_user_id: params.actorUserId,
    event_type: params.eventType,
    mode: params.mode ?? null,
    reason_code: params.reasonCode,
    metadata: params.metadata ?? {},
  });
}

export async function runAICompanionPipeline(params: {
  adminClient: SupabaseClient;
  conversationId: string;
  actorUserId: string | null;
  triggerSource: AITriggerSource;
  requestedMode?: AIMode;
  userPromptFocus?: string;
}) {
  const { adminClient, conversationId, actorUserId, triggerSource } = params;

  const { data: conv } = await adminClient
    .from('conversations')
    .select('*')
    .eq('id', conversationId)
    .maybeSingle();

  if (!conv || conv.is_deleted || conv.deleted_for_participant_one_at || conv.deleted_for_participant_two_at) {
    return { ok: false, skipped: true, reasonCode: 'conversation_deleted_or_missing', status: 404 };
  }

  if (actorUserId && actorUserId !== conv.participant_one_id && actorUserId !== conv.participant_two_id) {
    return { ok: false, skipped: true, reasonCode: 'unauthorized_participant', status: 403 };
  }

  const { data: blockRow } = await adminClient
    .from('blocked_users')
    .select('blocker_id')
    .or(
      `and(blocker_id.eq.${conv.participant_one_id},blocked_id.eq.${conv.participant_two_id}),and(blocker_id.eq.${conv.participant_two_id},blocked_id.eq.${conv.participant_one_id})`
    )
    .limit(1)
    .maybeSingle();

  if (blockRow) {
    return { ok: false, skipped: true, reasonCode: 'participants_blocked', status: 403 };
  }

  const { data: settings } = await adminClient
    .from('ai_conversation_settings')
    .select('*')
    .eq('conversation_id', conversationId)
    .maybeSingle();

  if (!settings) {
    return { ok: false, skipped: true, reasonCode: 'settings_missing', status: 404 };
  }

  const windowSize = Math.min(20, Math.max(4, Number(settings.history_window_size ?? 12)));
  const { data: msgRowsDesc } = await adminClient
    .from('messages')
    .select('id, conversation_id, sender_id, content, created_at')
    .eq('conversation_id', conversationId)
    .eq('is_deleted', false)
    .order('created_at', { ascending: false })
    .limit(windowSize);

  const recentMessages = ((msgRowsDesc ?? []) as ChatMessageRow[]).reverse();

  const { data: recentInterventions } = await adminClient
    .from('ai_interventions')
    .select('context_fingerprint')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: false })
    .limit(10);

  const existingFingerprints = (recentInterventions ?? [])
    .map((r: { context_fingerprint: string }) => r.context_fingerprint)
    .filter(Boolean);

  const triggerDecision = evaluateLightweightTrigger({
    settings: settings as AISettingsRow,
    recentMessages,
    totalMessageCount: conv.message_count ?? recentMessages.length,
    lastMessageAt: conv.last_message_at,
    triggerSource,
    requestedMode: params.requestedMode,
    existingFingerprints,
  });

  if (!triggerDecision.shouldAnalyze || !triggerDecision.candidateMode) {
    await logConversationEvent(adminClient, {
      conversationId,
      actorUserId,
      eventType: 'rule_evaluated',
      reasonCode: triggerDecision.reasonCode,
      metadata: { trigger_source: triggerSource },
    });
    return { ok: true, intervened: false, reasonCode: triggerDecision.reasonCode };
  }

  // Rate-limit checks
  if (actorUserId) {
    const userQuota = await checkUsageLimit(adminClient, 'user', actorUserId, 40, 25);
    if (!userQuota.allowed) {
      await logConversationEvent(adminClient, {
        conversationId,
        actorUserId,
        eventType: 'rate_limited',
        mode: triggerDecision.candidateMode,
        reasonCode: 'user_daily_limit_exceeded',
      });
      return { ok: false, intervened: false, reasonCode: 'user_daily_limit_exceeded', error: userQuota.reason, status: 429 };
    }
  }

  const convQuota = await checkUsageLimit(adminClient, 'conversation', conversationId, 60, 20);
  if (!convQuota.allowed) {
    await logConversationEvent(adminClient, {
      conversationId,
      actorUserId,
      eventType: 'rate_limited',
      mode: triggerDecision.candidateMode,
      reasonCode: 'conversation_daily_limit_exceeded',
    });
    return { ok: false, intervened: false, reasonCode: 'conversation_daily_limit_exceeded', error: convQuota.reason, status: 429 };
  }

  // Acquire atomic lock to prevent simultaneous interventions
  const { data: lockAcquired } = await adminClient.rpc('acquire_ai_intervention_lock', {
    p_conversation_id: conversationId,
    p_lock_seconds: 30,
  });

  if (!lockAcquired) {
    await logConversationEvent(adminClient, {
      conversationId,
      actorUserId,
      eventType: 'intervention_skipped',
      mode: triggerDecision.candidateMode,
      reasonCode: 'concurrent_lock_active',
    });
    return { ok: true, intervened: false, reasonCode: 'concurrent_lock_active' };
  }

  try {
    let retrievedEvidence: RetrievedEvidenceItem[] = [];
    if (triggerDecision.candidateMode === 'fact_explorer') {
      const searchSeed =
        params.userPromptFocus?.trim() ||
        recentMessages
          .slice(-2)
          .map((m) => m.content)
          .join(' ');
      retrievedEvidence = await fetchTrustedEvidenceForFactExplorer(searchSeed);
    }

    const aiResult = await callOpenAIResponsesCompanion({
      mode: triggerDecision.candidateMode,
      triggerSource,
      messages: recentMessages,
      participantOneId: conv.participant_one_id,
      userPromptFocus: params.userPromptFocus,
      retrievedEvidence,
    });

    const latestMsgId = recentMessages[recentMessages.length - 1]?.id ?? null;

    if (!aiResult.ok) {
      await logConversationEvent(adminClient, {
        conversationId,
        actorUserId,
        eventType: 'api_error',
        mode: triggerDecision.candidateMode,
        reasonCode: aiResult.errorCode,
      });
      return { ok: false, intervened: false, reasonCode: aiResult.errorCode, error: aiResult.message, status: 502 };
    }

    const structured = aiResult.data;
    const isExplicit =
      triggerSource === 'explicit_request' ||
      triggerSource === 'another_perspective' ||
      triggerSource === 'clarification' ||
      triggerSource === 'fact_check';

    if (!isExplicit && (!structured.should_intervene || structured.confidence < 0.45)) {
      if (actorUserId) await incrementUsageLimit(adminClient, 'user', actorUserId, aiResult.tokensUsed, false);
      await incrementUsageLimit(adminClient, 'conversation', conversationId, aiResult.tokensUsed, false);
      await adminClient
        .from('ai_conversation_settings')
        .update({ last_analyzed_message_id: latestMsgId })
        .eq('conversation_id', conversationId);
      await logConversationEvent(adminClient, {
        conversationId,
        actorUserId,
        eventType: 'intervention_skipped',
        mode: structured.mode,
        reasonCode: 'model_declined_intervention',
        metadata: { confidence: structured.confidence },
      });
      return { ok: true, intervened: false, reasonCode: 'model_declined_intervention' };
    }

    const retentionDays = Math.min(365, Math.max(1, Number(settings.retention_days ?? 30)));
    const expiresAt = new Date(Date.now() + retentionDays * 86_400_000).toISOString();

    const structuredPayload = {
      ...(structured.mode_details ?? {}),
      ...(retrievedEvidence.length > 0 ? { retrieved_evidence: retrievedEvidence } : {}),
    };

    const { data: inserted, error: insErr } = await adminClient
      .from('ai_interventions')
      .insert({
        conversation_id: conversationId,
        triggered_by_user_id: actorUserId,
        trigger_source: triggerSource,
        mode: structured.mode,
        confidence: structured.confidence,
        topic: structured.topic,
        summary: structured.summary,
        perspectives: structured.perspectives,
        message: structured.message,
        suggested_question: structured.suggested_question,
        sources_needed: structured.sources_needed,
        structured_payload: structuredPayload,
        context_fingerprint: triggerDecision.contextFingerprint,
        last_message_id: latestMsgId,
        expires_at: expiresAt,
      })
      .select('*')
      .single();

    if (insErr || !inserted) {
      return { ok: false, intervened: false, reasonCode: 'db_insert_failed', error: insErr?.message ?? 'Failed to save intervention.', status: 500 };
    }

    await adminClient
      .from('ai_conversation_settings')
      .update({
        last_intervention_at: new Date().toISOString(),
        last_analyzed_message_id: latestMsgId,
      })
      .eq('conversation_id', conversationId);

    if (actorUserId) await incrementUsageLimit(adminClient, 'user', actorUserId, aiResult.tokensUsed, true);
    await incrementUsageLimit(adminClient, 'conversation', conversationId, aiResult.tokensUsed, true);

    await logConversationEvent(adminClient, {
      conversationId,
      actorUserId,
      eventType: 'intervention_triggered',
      mode: structured.mode,
      reasonCode: triggerDecision.reasonCode,
      metadata: {
        intervention_id: inserted.id,
        confidence: structured.confidence,
        tokens_used: aiResult.tokensUsed,
      },
    });

    return { ok: true, intervened: true, intervention: inserted };
  } finally {
    await adminClient
      .from('ai_conversation_settings')
      .update({ active_lock_until: null })
      .eq('conversation_id', conversationId);
  }
}

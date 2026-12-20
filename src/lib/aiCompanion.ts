import { z } from 'zod';
import type {
  AIConversationSettings,
  AIMode,
  AITriggerSource,
  ChatMessage,
  ClaimClassification,
} from '../types/database';

export const AI_MODES = [
  'conversation_revival',
  'perspective_bridge',
  'devils_advocate',
  'knowledge_connector',
  'fact_explorer',
] as const;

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

export const aiModeDetailsSchema = z
  .object({
    main_disagreement: z.string().max(400).optional(),
    participant_a_reasoning: z.string().max(500).optional(),
    participant_b_reasoning: z.string().max(500).optional(),
    underlying_assumptions: z.array(z.string().max(240)).max(5).optional(),
    points_of_agreement: z.array(z.string().max(240)).max(5).optional(),
    points_requiring_clarification: z.array(z.string().max(240)).max(5).optional(),
    original_claim: z.string().max(400).optional(),
    alternative_perspective: z.string().max(500).optional(),
    supporting_reasoning: z.string().max(600).optional(),
    evidence_or_uncertainty: z.string().max(500).optional(),
    disciplines: z.array(z.string().max(80)).max(4).optional(),
    intellectual_connection: z.string().max(600).optional(),
    claim_classification: z.enum(CLAIM_CLASSIFICATIONS).optional(),
    model_interpretation: z.string().max(600).optional(),
  })
  .optional();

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
  mode_details: aiModeDetailsSchema,
});

export type AICompanionStructuredResponse = z.infer<typeof aiCompanionResponseSchema>;

export const AI_MODE_META: Record<
  AIMode,
  {
    label: string;
    shortLabel: string;
    description: string;
    settingKey: keyof Pick<
      AIConversationSettings,
      | 'revival_enabled'
      | 'perspective_bridge_enabled'
      | 'devils_advocate_enabled'
      | 'knowledge_connector_enabled'
      | 'fact_explorer_enabled'
    >;
  }
> = {
  conversation_revival: {
    label: 'Conversation Revival',
    shortLabel: 'Revival',
    description: 'Suggests a thoughtful follow-up when an active chat goes quiet.',
    settingKey: 'revival_enabled',
  },
  perspective_bridge: {
    label: 'Perspective Bridge',
    shortLabel: 'Bridge',
    description: 'Maps disagreements, assumptions, and shared ground calmly.',
    settingKey: 'perspective_bridge_enabled',
  },
  devils_advocate: {
    label: "Devil's Advocate",
    shortLabel: "Devil's Advocate",
    description: 'Offers a constructive counter-perspective to strong claims.',
    settingKey: 'devils_advocate_enabled',
  },
  knowledge_connector: {
    label: 'Knowledge Connector',
    shortLabel: 'Connector',
    description: 'Links ideas across unexpected disciplines and domains.',
    settingKey: 'knowledge_connector_enabled',
  },
  fact_explorer: {
    label: 'Fact Explorer',
    shortLabel: 'Fact Explorer',
    description: 'Classifies factual claims and separates evidence from interpretation.',
    settingKey: 'fact_explorer_enabled',
  },
};

export const CLAIM_CLASSIFICATION_LABELS: Record<ClaimClassification, string> = {
  established_evidence: 'Established evidence',
  supported_interpretation: 'Supported interpretation',
  emerging_research: 'Emerging research',
  unverified_claim: 'Unverified claim',
  personal_opinion: 'Personal opinion',
  philosophical_proposition: 'Philosophical proposition',
};

export const DEFAULT_AI_THRESHOLDS = {
  revival_inactivity_minutes: 4,
  revival_min_messages: 6,
  cooldown_seconds: 180,
  history_window_size: 12,
  retention_days: 30,
  daily_user_request_limit: 40,
  daily_conversation_intervention_limit: 20,
} as const;

export interface AICompanionStatusSummary {
  active: boolean;
  statusCode: 'active' | 'awaiting_consent' | 'disabled' | 'paused';
  label: string;
  myConsent: boolean;
  partnerConsent: boolean;
  myEnabled: boolean;
  partnerEnabled: boolean;
  isPaused: boolean;
}

export type AIBotEmotion = 'happy' | 'thoughtful' | 'curious' | 'concerned';

export const BOT_EMOTION_IMAGES: Record<AIBotEmotion, string> = {
  happy: '/images/ai-bot/happy.png',
  thoughtful: '/images/ai-bot/thoughtful.png',
  curious: '/images/ai-bot/curious.png',
  concerned: '/images/ai-bot/concerned.png',
};

export const BOT_EMOTION_LABELS: Record<AIBotEmotion, string> = {
  happy: 'Happy & Ready',
  thoughtful: 'Listening & Reflective',
  curious: 'Curious & Exploring',
  concerned: 'Paused / Needs Attention',
};

export function getBotEmotionForStatus(
  statusCode: AICompanionStatusSummary['statusCode'],
  isBusy = false,
  hasError = false
): AIBotEmotion {
  if (hasError) return 'concerned';
  if (isBusy) return 'curious';
  switch (statusCode) {
    case 'active':
      return 'happy';
    case 'awaiting_consent':
      return 'thoughtful';
    case 'paused':
    case 'disabled':
      return 'concerned';
  }
}

export function getBotEmotionForMode(mode: AIMode): AIBotEmotion {
  switch (mode) {
    case 'conversation_revival':
    case 'knowledge_connector':
      return 'happy';
    case 'perspective_bridge':
      return 'thoughtful';
    case 'devils_advocate':
    case 'fact_explorer':
      return 'curious';
  }
}

export function evaluateAICompanionStatus(
  settings: AIConversationSettings | null | undefined,
  currentUserId: string | undefined,
  nowMs = Date.now()
): AICompanionStatusSummary {
  if (!settings || !currentUserId) {
    return {
      active: false,
      statusCode: 'awaiting_consent',
      label: 'Awaiting both consents',
      myConsent: false,
      partnerConsent: false,
      myEnabled: true,
      partnerEnabled: true,
      isPaused: false,
    };
  }

  const isParticipantOne = settings.participant_one_id === currentUserId;
  const myConsent = isParticipantOne
    ? settings.participant_one_consent
    : settings.participant_two_consent;
  const partnerConsent = isParticipantOne
    ? settings.participant_two_consent
    : settings.participant_one_consent;
  const myEnabled = isParticipantOne
    ? settings.participant_one_enabled
    : settings.participant_two_enabled;
  const partnerEnabled = isParticipantOne
    ? settings.participant_two_enabled
    : settings.participant_one_enabled;

  const isPaused = Boolean(
    settings.paused_until && new Date(settings.paused_until).getTime() > nowMs
  );

  if (!myEnabled || !partnerEnabled) {
    return {
      active: false,
      statusCode: 'disabled',
      label: !myEnabled ? 'Disabled by you' : 'Disabled by participant',
      myConsent,
      partnerConsent,
      myEnabled,
      partnerEnabled,
      isPaused,
    };
  }

  if (!myConsent || !partnerConsent) {
    return {
      active: false,
      statusCode: 'awaiting_consent',
      label: !myConsent
        ? 'Your consent needed'
        : 'Waiting for partner consent',
      myConsent,
      partnerConsent,
      myEnabled,
      partnerEnabled,
      isPaused,
    };
  }

  if (isPaused) {
    return {
      active: false,
      statusCode: 'paused',
      label: 'Paused temporarily',
      myConsent,
      partnerConsent,
      myEnabled,
      partnerEnabled,
      isPaused: true,
    };
  }

  return {
    active: true,
    statusCode: 'active',
    label: 'Active · Both consented',
    myConsent,
    partnerConsent,
    myEnabled,
    partnerEnabled,
    isPaused: false,
  };
}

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

export function detectConversationSafetyBlock(messages: Array<Pick<ChatMessage, 'content'>>): {
  blocked: boolean;
  category: 'crisis' | 'harassment_or_threat' | 'personal_dispute' | null;
  reason: string;
} {
  const combined = messages
    .slice(-6)
    .map((m) => m.content)
    .join('\n');

  if (CRISIS_PATTERNS.some((rx) => rx.test(combined))) {
    return {
      blocked: true,
      category: 'crisis',
      reason: 'Safety guard: AI does not intervene in potential crisis situations.',
    };
  }

  if (HARASSMENT_THREAT_PATTERNS.some((rx) => rx.test(combined))) {
    return {
      blocked: true,
      category: 'harassment_or_threat',
      reason: 'Safety guard: AI does not intervene in threats or harassment.',
    };
  }

  if (PERSONAL_DISPUTE_PATTERNS.some((rx) => rx.test(combined))) {
    return {
      blocked: true,
      category: 'personal_dispute',
      reason: 'Safety guard: AI avoids intervening in heated personal disputes.',
    };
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

export function detectDisciplinesInMessages(messages: Array<Pick<ChatMessage, 'content'>>): string[] {
  const combined = messages.map((m) => m.content).join(' ');
  const found: string[] = [];
  for (const [domain, rx] of Object.entries(DOMAIN_KEYWORDS)) {
    if (rx.test(combined)) {
      found.push(domain);
    }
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

export interface LightweightTriggerInput {
  settings: AIConversationSettings;
  recentMessages: ChatMessage[];
  totalMessageCount: number;
  lastMessageAt: string | null;
  triggerSource: AITriggerSource;
  requestedMode?: AIMode;
  existingFingerprints?: string[];
  nowMs?: number;
}

export interface LightweightTriggerDecision {
  shouldAnalyze: boolean;
  candidateMode: AIMode | null;
  reasonCode: string;
  contextFingerprint: string;
  detectedDisciplines: string[];
}

export function buildContextFingerprint(messages: Array<Pick<ChatMessage, 'id'>>, mode: AIMode): string {
  const ids = messages
    .slice(-4)
    .map((m) => m.id)
    .join(':');
  return `${mode}:${ids}`;
}

export function evaluateLightweightTrigger(
  input: LightweightTriggerInput
): LightweightTriggerDecision {
  const nowMs = input.nowMs ?? Date.now();
  const { settings, recentMessages, triggerSource } = input;
  const latestMsg = recentMessages[recentMessages.length - 1];

  // 1. Both participants must have consented and enabled AI, and not paused
  const allConsented = settings.participant_one_consent && settings.participant_two_consent;
  const allEnabled = settings.participant_one_enabled && settings.participant_two_enabled;
  const isPaused = Boolean(settings.paused_until && new Date(settings.paused_until).getTime() > nowMs);

  if (!allEnabled) {
    return {
      shouldAnalyze: false,
      candidateMode: null,
      reasonCode: 'ai_disabled_by_participant',
      contextFingerprint: '',
      detectedDisciplines: [],
    };
  }
  if (!allConsented) {
    return {
      shouldAnalyze: false,
      candidateMode: null,
      reasonCode: 'consent_missing',
      contextFingerprint: '',
      detectedDisciplines: [],
    };
  }
  if (isPaused) {
    return {
      shouldAnalyze: false,
      candidateMode: null,
      reasonCode: 'ai_paused',
      contextFingerprint: '',
      detectedDisciplines: [],
    };
  }

  // 2. Safety check (never intervene in crisis, threats, harassment, or personal disputes)
  const safety = detectConversationSafetyBlock(recentMessages);
  if (safety.blocked) {
    return {
      shouldAnalyze: false,
      candidateMode: null,
      reasonCode: `safety_blocked_${safety.category}`,
      contextFingerprint: '',
      detectedDisciplines: [],
    };
  }

  const isExplicit =
    triggerSource === 'explicit_request' ||
    triggerSource === 'another_perspective' ||
    triggerSource === 'clarification' ||
    triggerSource === 'fact_check';

  // 3. Cooldown check for automatic triggers
  if (!isExplicit && settings.last_intervention_at) {
    const elapsedSec = (nowMs - new Date(settings.last_intervention_at).getTime()) / 1000;
    if (elapsedSec < settings.cooldown_seconds) {
      return {
        shouldAnalyze: false,
        candidateMode: null,
        reasonCode: 'cooldown_active',
        contextFingerprint: '',
        detectedDisciplines: [],
      };
    }
  }

  // 4. Explicit user invocation (respecting mode toggles when specified)
  if (isExplicit) {
    const explicitMode: AIMode =
      input.requestedMode ??
      (triggerSource === 'fact_check'
        ? 'fact_explorer'
        : triggerSource === 'another_perspective'
        ? 'devils_advocate'
        : 'perspective_bridge');

    if (!settings[AI_MODE_META[explicitMode].settingKey]) {
      return {
        shouldAnalyze: false,
        candidateMode: null,
        reasonCode: 'requested_mode_disabled',
        contextFingerprint: '',
        detectedDisciplines: [],
      };
    }

    const fp = latestMsg ? buildContextFingerprint(recentMessages, explicitMode) : `${explicitMode}:empty`;
    return {
      shouldAnalyze: true,
      candidateMode: explicitMode,
      reasonCode: 'explicit_user_request',
      contextFingerprint: `${fp}:${triggerSource}`,
      detectedDisciplines: detectDisciplinesInMessages(recentMessages),
    };
  }

  if (!latestMsg) {
    return {
      shouldAnalyze: false,
      candidateMode: null,
      reasonCode: 'no_messages',
      contextFingerprint: '',
      detectedDisciplines: [],
    };
  }

  // 5. Scheduled Conversation Revival rule
  if (triggerSource === 'inactivity_cron') {
    if (!settings.revival_enabled) {
      return {
        shouldAnalyze: false,
        candidateMode: null,
        reasonCode: 'revival_disabled',
        contextFingerprint: '',
        detectedDisciplines: [],
      };
    }
    if (input.totalMessageCount < settings.revival_min_messages) {
      return {
        shouldAnalyze: false,
        candidateMode: null,
        reasonCode: 'revival_insufficient_messages',
        contextFingerprint: '',
        detectedDisciplines: [],
      };
    }
    const lastAtMs = input.lastMessageAt
      ? new Date(input.lastMessageAt).getTime()
      : new Date(latestMsg.created_at).getTime();
    const inactiveMinutes = (nowMs - lastAtMs) / 60_000;
    if (inactiveMinutes < settings.revival_inactivity_minutes) {
      return {
        shouldAnalyze: false,
        candidateMode: null,
        reasonCode: 'revival_not_inactive_enough',
        contextFingerprint: '',
        detectedDisciplines: [],
      };
    }
    if (
      settings.last_intervention_at &&
      new Date(settings.last_intervention_at).getTime() >= lastAtMs
    ) {
      return {
        shouldAnalyze: false,
        candidateMode: null,
        reasonCode: 'revival_already_intervened_since_last_message',
        contextFingerprint: '',
        detectedDisciplines: [],
      };
    }

    const fp = buildContextFingerprint(recentMessages, 'conversation_revival');
    if (input.existingFingerprints?.includes(fp)) {
      return {
        shouldAnalyze: false,
        candidateMode: null,
        reasonCode: 'duplicate_intervention_prevented',
        contextFingerprint: fp,
        detectedDisciplines: [],
      };
    }

    return {
      shouldAnalyze: true,
      candidateMode: 'conversation_revival',
      reasonCode: 'revival_inactivity_threshold_met',
      contextFingerprint: fp,
      detectedDisciplines: detectDisciplinesInMessages(recentMessages),
    };
  }

  // 6. Lightweight message-event rules (avoid calling OpenAI on ordinary messages)
  if (settings.last_analyzed_message_id === latestMsg.id) {
    return {
      shouldAnalyze: false,
      candidateMode: null,
      reasonCode: 'message_already_analyzed',
      contextFingerprint: '',
      detectedDisciplines: [],
    };
  }

  const latestText = latestMsg.content.trim();
  const distinctSpeakers = new Set(recentMessages.slice(-6).map((m) => m.sender_id)).size;
  const disciplines = detectDisciplinesInMessages(recentMessages.slice(-6));

  let candidateMode: AIMode | null = null;
  let reasonCode = 'no_rule_triggered';

  // Priority A: Fact Explorer (explicit factual question or verification cue)
  if (
    settings.fact_explorer_enabled &&
    FACT_QUESTION_PATTERNS.some((rx) => rx.test(latestText)) &&
    latestText.length >= 12
  ) {
    candidateMode = 'fact_explorer';
    reasonCode = 'fact_verification_cue';
  }
  // Priority B: Perspective Bridge (meaningful disagreement between two speakers with context)
  else if (
    settings.perspective_bridge_enabled &&
    recentMessages.length >= 4 &&
    distinctSpeakers >= 2 &&
    latestText.length >= 20 &&
    !TRIVIAL_PREFERENCE_PATTERN.test(latestText) &&
    DISAGREEMENT_PATTERNS.some((rx) => rx.test(latestText))
  ) {
    candidateMode = 'perspective_bridge';
    reasonCode = 'meaningful_disagreement_cue';
  }
  // Priority C: Devil's Advocate (strong factual or interpretive claim with context)
  else if (
    settings.devils_advocate_enabled &&
    recentMessages.length >= 3 &&
    latestText.length >= 28 &&
    !TRIVIAL_PREFERENCE_PATTERN.test(latestText) &&
    STRONG_CLAIM_PATTERNS.some((rx) => rx.test(latestText))
  ) {
    candidateMode = 'devils_advocate';
    reasonCode = 'strong_claim_cue';
  }
  // Priority D: Knowledge Connector (cross-disciplinary bridge across >= 2 domains)
  else if (
    settings.knowledge_connector_enabled &&
    recentMessages.length >= 3 &&
    disciplines.length >= 2 &&
    latestText.length >= 24
  ) {
    candidateMode = 'knowledge_connector';
    reasonCode = 'cross_disciplinary_cue';
  }

  if (!candidateMode) {
    return {
      shouldAnalyze: false,
      candidateMode: null,
      reasonCode,
      contextFingerprint: '',
      detectedDisciplines: disciplines,
    };
  }

  const fp = buildContextFingerprint(recentMessages, candidateMode);
  if (input.existingFingerprints?.includes(fp)) {
    return {
      shouldAnalyze: false,
      candidateMode: null,
      reasonCode: 'duplicate_intervention_prevented',
      contextFingerprint: fp,
      detectedDisciplines: disciplines,
    };
  }

  return {
    shouldAnalyze: true,
    candidateMode,
    reasonCode,
    contextFingerprint: fp,
    detectedDisciplines: disciplines,
  };
}

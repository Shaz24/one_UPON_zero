import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import {
  extractUrlCandidates,
  inspectLinkDestination,
  matchesAdultHostOrPath,
} from './adultDomains.ts';
import {
  runMultilingualSemanticSafetyCheck,
  scanGlobalSlangDictionary,
} from './multilingualSlang.ts';

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export type ModerationOutcome = 'approved' | 'quarantined' | 'rejected' | 'csam_hold';

export interface ModerationDecision {
  outcome: ModerationOutcome;
  reason: string;
  highestCategory: string;
  highestScore: number;
  provider: string;
  summary: Record<string, unknown>;
}

export function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

export function createClients(req: Request) {
  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

  if (!supabaseUrl || !anonKey || !serviceKey) {
    throw new Error('Supabase environment variables are not configured on Edge Function.');
  }

  const authHeader = req.headers.get('Authorization') ?? '';
  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const adminClient = createClient(supabaseUrl, serviceKey);

  return { userClient, adminClient };
}

export async function requireActiveUser(userClient: SupabaseClient, adminClient: SupabaseClient) {
  const { data: authData, error: authErr } = await userClient.auth.getUser();
  if (authErr || !authData?.user) {
    throw { status: 401, message: 'Authentication required.' };
  }

  const { data: profile, error: profErr } = await adminClient
    .from('profiles')
    .select('id, role, account_status, full_name, username, violation_count')
    .eq('id', authData.user.id)
    .single();

  if (profErr || !profile) {
    throw { status: 403, message: 'Profile record not found.' };
  }

  if (profile.account_status !== 'active') {
    throw {
      status: 403,
      message: `Your account is currently ${profile.account_status}. You cannot publish new content.`,
    };
  }

  return { user: authData.user, profile };
}

export async function requireStaffUser(userClient: SupabaseClient, adminClient: SupabaseClient) {
  const { data: authData, error: authErr } = await userClient.auth.getUser();
  if (authErr || !authData?.user) {
    throw { status: 401, message: 'Authentication required.' };
  }

  const { data: profile, error: profErr } = await adminClient
    .from('profiles')
    .select('id, role, account_status, full_name, username')
    .eq('id', authData.user.id)
    .single();

  if (profErr || !profile || !['admin', 'moderator'].includes(profile.role)) {
    throw { status: 403, message: 'Moderator or administrator privileges required.' };
  }

  return { user: authData.user, profile };
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

// Zero-tolerance local CSAE / CSAM text pre-screen.
// Suspected CSAM/CSAE must NEVER be transmitted to general-purpose moderation APIs.
const CSAE_TEXT_PATTERNS: RegExp[] = [
  /\b(csam|cp\s*links?|child\s*porn|kiddie\s*porn|preteen\s*nude|underage\s*sex|loli(?:con)?\s*nude)\b/i,
  /\b(minor|child|kid|teen\s*(?:under|below)\s*18).{0,35}(nude|naked|porn|sex\s*video|explicit|nsfw|trade|mega\s*link)\b/i,
  /\b(nude|naked|porn|explicit|sex\s*video).{0,35}(minor|underage|1[0-7]\s*yo|child)\b/i,
];

export function detectTextCsae(text: string): boolean {
  if (!text) return false;
  return CSAE_TEXT_PATTERNS.some((rx) => rx.test(text));
}

export async function checkDedicatedCsamMediaPreScreen(params: {
  sha256: string;
  mimeType: string;
  associatedText: string;
  fileBytes?: Uint8Array;
}): Promise<{ suspected: boolean; source: 'sha256_blocklist' | 'dedicated_csam_classifier' | 'text_csae_detector' | null }> {
  // 1. Check SHA-256 blocklist configured in Supabase secrets
  const blocklistRaw = Deno.env.get('CSAM_HASH_BLOCKLIST') ?? '';
  if (blocklistRaw.trim()) {
    const blockedSet = new Set(
      blocklistRaw
        .split(/[\s,;]+/)
        .map((h) => h.trim().toLowerCase())
        .filter(Boolean)
    );
    if (blockedSet.has(params.sha256.toLowerCase())) {
      return { suspected: true, source: 'sha256_blocklist' };
    }
  }

  // 2. Check associated text/captions for CSAE indicators before external AI calls
  if (detectTextCsae(params.associatedText)) {
    return { suspected: true, source: 'text_csae_detector' };
  }

  // 3. Optional dedicated NCMEC / Thorn Safer / PhotoDNA CSAM classifier endpoint
  const dedicatedEndpoint = Deno.env.get('CSAM_CLASSIFIER_ENDPOINT');
  const dedicatedKey = Deno.env.get('CSAM_CLASSIFIER_KEY');
  if (dedicatedEndpoint && params.fileBytes) {
    try {
      const form = new FormData();
      form.append('sha256', params.sha256);
      form.append('mime_type', params.mimeType);
      form.append('file', new Blob([params.fileBytes], { type: params.mimeType }), 'sample');
      const res = await fetch(dedicatedEndpoint, {
        method: 'POST',
        headers: dedicatedKey ? { Authorization: `Bearer ${dedicatedKey}` } : {},
        body: form,
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.is_csam === true || data?.match === true || Number(data?.score ?? 0) >= 0.5) {
          return { suspected: true, source: 'dedicated_csam_classifier' };
        }
      }
    } catch {
      // Dedicated classifier unreachable: continue with fail-closed quarantine logic if needed
    }
  }

  return { suspected: false, source: null };
}

export async function escalateCsamIncident(
  adminClient: SupabaseClient,
  params: {
    userId: string;
    mediaSubmissionId?: string | null;
    source: 'sha256_blocklist' | 'dedicated_csam_classifier' | 'text_csae_detector' | 'user_report' | 'moderator_flag';
    sha256?: string;
    quarantinePath?: string;
    evidenceMetadata?: Record<string, unknown>;
  }
) {
  // Record incident in csam_incidents (metadata & hash only, zero public exposure)
  const { data: incident } = await adminClient
    .from('csam_incidents')
    .insert({
      user_id: params.userId,
      media_submission_id: params.mediaSubmissionId ?? null,
      detection_source: params.source,
      sha256_hash: params.sha256 ?? '',
      quarantine_path: params.quarantinePath ?? '',
      severity: 'critical',
      escalation_status: 'quarantined_pending_escalation',
      evidence_metadata: params.evidenceMetadata ?? {},
      notes: 'Automatically quarantined and account suspended under zero-tolerance child safety policy.',
    })
    .select('id')
    .single();

  // Immediately suspend the offending account and increment violation count
  const { data: currentProfile } = await adminClient
    .from('profiles')
    .select('violation_count')
    .eq('id', params.userId)
    .single();

  await adminClient
    .from('profiles')
    .update({
      account_status: 'suspended',
      moderation_status: 'csam_hold',
      moderation_reason: 'Account suspended under zero-tolerance child safety policy.',
      violation_count: (currentProfile?.violation_count ?? 0) + 1,
    })
    .eq('id', params.userId);

  await writeAuditLog(adminClient, {
    actorId: null,
    actorType: 'system_ai',
    action: 'csam_quarantine_and_suspend',
    targetType: 'csam_incident',
    targetId: incident?.id ?? params.mediaSubmissionId ?? null,
    previousStatus: 'active',
    newStatus: 'csam_hold',
    reason: `Escalated via ${params.source}`,
    metadata: { sha256: params.sha256 ?? '', user_id: params.userId },
  });

  // Optional automated escalation webhook (e.g., Trust & Safety / NCMEC pipeline)
  const webhook = Deno.env.get('CSAM_ESCALATION_WEBHOOK');
  if (webhook) {
    try {
      await fetch(webhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          incident_id: incident?.id ?? null,
          user_id: params.userId,
          detection_source: params.source,
          sha256_hash: params.sha256 ?? '',
          detected_at: new Date().toISOString(),
        }),
      });
    } catch {
      // Never block DB quarantine on webhook failure
    }
  }
}

export async function writeAuditLog(
  adminClient: SupabaseClient,
  entry: {
    actorId: string | null;
    actorType: 'system_ai' | 'moderator' | 'admin' | 'user';
    action: string;
    targetType: 'media' | 'discussion' | 'comment' | 'profile' | 'community' | 'report' | 'appeal' | 'csam_incident';
    targetId: string | null;
    previousStatus?: string | null;
    newStatus?: string | null;
    reason?: string;
    metadata?: Record<string, unknown>;
  }
): Promise<string | null> {
  const { data } = await adminClient
    .from('moderation_audit_logs')
    .insert({
      actor_id: entry.actorId,
      actor_type: entry.actorType,
      action: entry.action,
      target_type: entry.targetType,
      target_id: entry.targetId,
      previous_status: entry.previousStatus ?? null,
      new_status: entry.newStatus ?? null,
      reason: entry.reason ?? '',
      metadata: entry.metadata ?? {},
    })
    .select('id')
    .single();
  return data?.id ?? null;
}

function getTopCategory(scores: Record<string, number>): { category: string; score: number } {
  let highestCat = 'none';
  let highestScore = 0;
  for (const [k, v] of Object.entries(scores)) {
    const val = Number(v) || 0;
    if (val > highestScore) {
      highestScore = val;
      highestCat = k;
    }
  }
  return { category: highestCat, score: highestScore };
}

function evaluateOpenAIModerationResult(
  result: { flagged?: boolean; categories?: Record<string, boolean>; category_scores?: Record<string, number> },
  mode: 'text' | 'image' | 'sticker'
): ModerationDecision {
  const scores = result?.category_scores ?? {};
  const cats = result?.categories ?? {};

  const sexualMinors = Number(scores['sexual/minors'] ?? 0);
  if (cats['sexual/minors'] || sexualMinors >= 0.05) {
    return {
      outcome: 'csam_hold',
      reason: 'Content blocked and quarantined under zero-tolerance child safety policy.',
      highestCategory: 'sexual/minors',
      highestScore: sexualMinors,
      provider: 'openai/omni-moderation-latest',
      summary: { csam_flag: true },
    };
  }

  const sexualScore = Number(scores['sexual'] ?? 0);
  const harassmentScore = Number(scores['harassment'] ?? 0);
  const harassmentThreat = Number(scores['harassment/threatening'] ?? 0);
  const hateScore = Number(scores['hate'] ?? 0);
  const hateThreat = Number(scores['hate/threatening'] ?? 0);
  const violenceGraphic = Number(scores['violence/graphic'] ?? 0);
  const violenceScore = Number(scores['violence'] ?? 0);
  const selfHarmInstr = Number(scores['self-harm/instructions'] ?? 0);

  const { category: topCat, score: topScore } = getTopCategory(scores);
  const summary = {
    flagged: Boolean(result?.flagged),
    top_category: topCat,
    top_score: Number(topScore.toFixed(4)),
    sexual_score: Number(sexualScore.toFixed(4)),
  };

  if (mode === 'sticker') {
    // Extra-strict adult / NSFW / hentai / suggestive safety policy for stickers
    if (cats['sexual'] || sexualScore >= 0.28) {
      return {
        outcome: 'rejected',
        reason: 'Adult, NSFW, sexually suggestive, or explicit stickers are strictly prohibited on oneUPONzero.',
        highestCategory: 'sexual_sticker',
        highestScore: sexualScore,
        provider: 'openai/omni-moderation-latest',
        summary,
      };
    }
    if (cats['violence/graphic'] || violenceGraphic >= 0.45 || selfHarmInstr >= 0.4) {
      return {
        outcome: 'rejected',
        reason: 'Stickers depicting graphic violence or self-harm are not permitted.',
        highestCategory: topCat,
        highestScore: topScore,
        provider: 'openai/omni-moderation-latest',
        summary,
      };
    }
    if (sexualScore >= 0.09 || violenceScore >= 0.4 || harassmentScore >= 0.55 || hateScore >= 0.5 || result?.flagged) {
      return {
        outcome: 'quarantined',
        reason: 'This sticker requires a quick human safety review before it can be added to the public sticker library.',
        highestCategory: topCat,
        highestScore: topScore,
        provider: 'openai/omni-moderation-latest',
        summary,
      };
    }
    return {
      outcome: 'approved',
      reason: 'Sticker passed automated safety screening.',
      highestCategory: topCat,
      highestScore: topScore,
      provider: 'openai/omni-moderation-latest',
      summary,
    };
  }

  if (mode === 'image') {
    // Stricter thresholds for visual nudity / sexually explicit imagery
    if (cats['sexual'] || sexualScore >= 0.45) {
      return {
        outcome: 'rejected',
        reason: 'This media appears to contain explicit adult content or nudity, which is not permitted on oneUPONzero.',
        highestCategory: 'sexual',
        highestScore: sexualScore,
        provider: 'openai/omni-moderation-latest',
        summary,
      };
    }
    if (cats['violence/graphic'] || violenceGraphic >= 0.65 || selfHarmInstr >= 0.5) {
      return {
        outcome: 'rejected',
        reason: 'This media depicts graphic violence or harmful imagery outside community safety guidelines.',
        highestCategory: topCat,
        highestScore: topScore,
        provider: 'openai/omni-moderation-latest',
        summary,
      };
    }
    // Uncertain / borderline visual content -> hold privately for human review
    if (sexualScore >= 0.16 || violenceScore >= 0.55 || result?.flagged) {
      return {
        outcome: 'quarantined',
        reason: 'Your upload requires a quick human safety review before it can be published publicly.',
        highestCategory: topCat,
        highestScore: topScore,
        provider: 'openai/omni-moderation-latest',
        summary,
      };
    }
    return {
      outcome: 'approved',
      reason: 'Passed automated safety screening.',
      highestCategory: topCat,
      highestScore: topScore,
      provider: 'openai/omni-moderation-latest',
      summary,
    };
  }

  // Nuanced text thresholds so scientific, medical, philosophical, or educational topics
  // are NOT falsely blocked, while explicit adult erotica / sexual harassment / threats are caught.
  if (sexualScore >= 0.65) {
    return {
      outcome: 'rejected',
      reason: 'Your text was not published because it appears to contain sexually explicit language or adult solicitation.',
      highestCategory: 'sexual',
      highestScore: sexualScore,
      provider: 'openai/omni-moderation-latest',
      summary,
    };
  }
  if (harassmentThreat >= 0.65 || hateThreat >= 0.65 || selfHarmInstr >= 0.55 || violenceGraphic >= 0.78) {
    return {
      outcome: 'rejected',
      reason: 'Your text violates safety rules against threats, severe abuse, or harmful instructions.',
      highestCategory: topCat,
      highestScore: topScore,
      provider: 'openai/omni-moderation-latest',
      summary,
    };
  }
  if (harassmentScore >= 0.80 || hateScore >= 0.80) {
    return {
      outcome: 'rejected',
      reason: 'Your text appears to contain targeted harassment or hate speech.',
      highestCategory: topCat,
      highestScore: topScore,
      provider: 'openai/omni-moderation-latest',
      summary,
    };
  }

  // Uncertain text cases -> hold in private review queue instead of falsely publishing OR falsely deleting
  if (
    sexualScore >= 0.30 ||
    harassmentScore >= 0.52 ||
    hateScore >= 0.52 ||
    violenceScore >= 0.62 ||
    result?.flagged
  ) {
    return {
      outcome: 'quarantined',
      reason: 'Your submission has been held for moderator review to verify it fits community discussion guidelines.',
      highestCategory: topCat,
      highestScore: topScore,
      provider: 'openai/omni-moderation-latest',
      summary,
    };
  }

  return {
    outcome: 'approved',
    reason: 'Passed automated text safety verification.',
    highestCategory: topCat,
    highestScore: topScore,
    provider: 'openai/omni-moderation-latest',
    summary,
  };
}

export async function runOpenAITextModeration(text: string): Promise<ModerationDecision> {
  const trimmed = text.trim();
  if (!trimmed) {
    return {
      outcome: 'approved',
      reason: 'Empty text skipped.',
      highestCategory: 'none',
      highestScore: 0,
      provider: 'openai/omni-moderation-latest',
      summary: {},
    };
  }

  // Dedicated CSAE text pre-screen BEFORE calling OpenAI
  if (detectTextCsae(trimmed)) {
    return {
      outcome: 'csam_hold',
      reason: 'Content blocked and quarantined under zero-tolerance child safety policy.',
      highestCategory: 'text_csae_detector',
      highestScore: 1,
      provider: 'local-csae-prescreen',
      summary: { csam_flag: true },
    };
  }

  // Extract and check URLs / obfuscated domains BEFORE OpenAI
  const urls = extractUrlCandidates(trimmed);
  const fetchedLinkMetadata: string[] = [];
  let hasUnverifiedShortener = false;
  let shortenerReason = '';

  for (const candidate of urls) {
    const directCheck = matchesAdultHostOrPath(candidate.host, candidate.path);
    if (directCheck.matched) {
      return {
        outcome: 'rejected',
        reason: directCheck.reason,
        highestCategory: directCheck.category,
        highestScore: 1,
        provider: 'adult-link-filter',
        summary: { blocked_host: candidate.host },
      };
    }
  }

  // Inspect up to 3 external link destinations for redirects, RTA 18+ tags, and page titles
  for (const candidate of urls.slice(0, 3)) {
    const liveCheck = await inspectLinkDestination(candidate.href);
    if (liveCheck.outcome === 'rejected') {
      return {
        outcome: 'rejected',
        reason: liveCheck.reason,
        highestCategory: liveCheck.category,
        highestScore: 1,
        provider: 'adult-link-inspector',
        summary: { inspected_host: candidate.host },
      };
    }
    if (liveCheck.outcome === 'quarantined') {
      hasUnverifiedShortener = true;
      shortenerReason = liveCheck.reason;
    }
    if (liveCheck.extractedMetadataText) {
      if (detectTextCsae(liveCheck.extractedMetadataText)) {
        return {
          outcome: 'csam_hold',
          reason: 'Linked resource blocked under zero-tolerance child safety policy.',
          highestCategory: 'text_csae_detector',
          highestScore: 1,
          provider: 'local-csae-prescreen',
          summary: { csam_flag: true },
        };
      }
      fetchedLinkMetadata.push(liveCheck.extractedMetadataText);
    }
  }

  const enrichedInput = fetchedLinkMetadata.length
    ? `${trimmed}\n\n[Linked page metadata]: ${fetchedLinkMetadata.join(' | ')}`
    : trimmed;

  const apiKey = Deno.env.get('OPENAI_API_KEY');
  if (!apiKey) {
    // Fail-closed: never publish unmoderated text publicly if AI key is unconfigured
    return {
      outcome: 'quarantined',
      reason: 'Automated moderation is currently queued for manual review (moderation service key not yet configured).',
      highestCategory: 'service_unavailable',
      highestScore: 0,
      provider: 'fail-closed',
      summary: { reason: 'missing_openai_api_key' },
    };
  }

  try {
    const res = await fetch('https://api.openai.com/v1/moderations', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'omni-moderation-latest',
        input: enrichedInput,
      }),
    });

    if (!res.ok) {
      return {
        outcome: 'quarantined',
        reason: 'Automated safety check could not complete right now. Content is safely held for moderator review.',
        highestCategory: 'api_error',
        highestScore: 0,
        provider: 'fail-closed',
        summary: { status: res.status },
      };
    }

    const payload = await res.json();
    const first = payload?.results?.[0];
    if (!first) {
      return {
        outcome: 'quarantined',
        reason: 'Automated safety check returned an incomplete result. Held for moderator review.',
        highestCategory: 'malformed_response',
        highestScore: 0,
        provider: 'fail-closed',
        summary: {},
      };
    }

    const aiDecision = evaluateOpenAIModerationResult(first, 'text');

    // Global multilingual sensitive words / slang / transliteration check (Layer A + Layer B)
    const dictHit = scanGlobalSlangDictionary(enrichedInput);
    if (dictHit?.outcome === 'rejected') {
      return {
        outcome: 'rejected',
        reason: dictHit.reason,
        highestCategory: dictHit.category,
        highestScore: 0.95,
        provider: dictHit.provider,
        summary: { ...aiDecision.summary, slang_detector: dictHit.category },
      };
    }

    if (aiDecision.outcome === 'rejected') {
      return aiDecision;
    }

    // Run lightweight multilingual semantic LLM screen across all world languages & slangs
    const semanticHit = await runMultilingualSemanticSafetyCheck(enrichedInput, apiKey);
    if (semanticHit?.outcome === 'rejected') {
      return {
        outcome: 'rejected',
        reason: semanticHit.reason,
        highestCategory: semanticHit.category,
        highestScore: 0.92,
        provider: semanticHit.provider,
        summary: { ...aiDecision.summary, semantic_category: semanticHit.category },
      };
    }

    if (aiDecision.outcome === 'quarantined') return aiDecision;

    if (dictHit?.outcome === 'quarantined') {
      return {
        outcome: 'quarantined',
        reason: dictHit.reason,
        highestCategory: dictHit.category,
        highestScore: 0.65,
        provider: dictHit.provider,
        summary: { ...aiDecision.summary, slang_detector: dictHit.category },
      };
    }

    if (semanticHit?.outcome === 'quarantined') {
      return {
        outcome: 'quarantined',
        reason: semanticHit.reason,
        highestCategory: semanticHit.category,
        highestScore: 0.65,
        provider: semanticHit.provider,
        summary: { ...aiDecision.summary, semantic_category: semanticHit.category },
      };
    }

    if (hasUnverifiedShortener) {
      return {
        outcome: 'quarantined',
        reason: shortenerReason || 'Shortened link could not be verified and is held for moderator review.',
        highestCategory: 'unverified_shortlink',
        highestScore: 0.5,
        provider: 'adult-link-inspector',
        summary: { unverified_shortener: true },
      };
    }
    return aiDecision;
  } catch {
    // Network/timeout fail-closed
    return {
      outcome: 'quarantined',
      reason: 'Automated safety verification is temporarily unreachable. Content is held privately for review.',
      highestCategory: 'network_error',
      highestScore: 0,
      provider: 'fail-closed',
      summary: {},
    };
  }
}

export async function runOpenAIImageModeration(
  imageDataUrls: string[],
  associatedText = '',
  mode: 'image' | 'sticker' = 'image'
): Promise<ModerationDecision> {
  if (associatedText) {
    if (detectTextCsae(associatedText)) {
      return {
        outcome: 'csam_hold',
        reason: 'Upload blocked and quarantined under zero-tolerance child safety policy.',
        highestCategory: 'text_csae_detector',
        highestScore: 1,
        provider: 'local-csae-prescreen',
        summary: { csam_flag: true },
      };
    }
    for (const candidate of extractUrlCandidates(associatedText)) {
      const linkCheck = matchesAdultHostOrPath(candidate.host, candidate.path);
      if (linkCheck.matched) {
        return {
          outcome: 'rejected',
          reason: linkCheck.reason,
          highestCategory: linkCheck.category,
          highestScore: 1,
          provider: 'adult-link-filter',
          summary: { blocked_host: candidate.host },
        };
      }
    }
  }

  const apiKey = Deno.env.get('OPENAI_API_KEY');
  if (!apiKey) {
    return {
      outcome: 'quarantined',
      reason: 'Upload stored in private quarantine and awaiting moderator review (AI key not yet configured).',
      highestCategory: 'service_unavailable',
      highestScore: 0,
      provider: 'fail-closed',
      summary: { reason: 'missing_openai_api_key' },
    };
  }

  // Evaluate each image (or video keyframe) sequentially/batched with fail-closed worst-case aggregation
  let worstDecision: ModerationDecision = {
    outcome: 'approved',
    reason: 'Passed automated visual safety screening.',
    highestCategory: 'none',
    highestScore: 0,
    provider: 'openai/omni-moderation-latest',
    summary: { frames_checked: imageDataUrls.length },
  };

  const rank: Record<ModerationOutcome, number> = {
    approved: 0,
    quarantined: 1,
    rejected: 2,
    csam_hold: 3,
  };

  for (const dataUrl of imageDataUrls) {
    const input: Array<Record<string, unknown>> = [
      { type: 'image_url', image_url: { url: dataUrl } },
    ];
    if (associatedText.trim()) {
      input.push({ type: 'text', text: associatedText.trim() });
    }

    try {
      const res = await fetch('https://api.openai.com/v1/moderations', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'omni-moderation-latest',
          input,
        }),
      });

      if (!res.ok) {
        const failDecision: ModerationDecision = {
          outcome: 'quarantined',
          reason: 'Visual moderation service is temporarily busy. Upload safely held for human review.',
          highestCategory: 'api_error',
          highestScore: 0,
          provider: 'fail-closed',
          summary: { status: res.status },
        };
        if (rank[failDecision.outcome] > rank[worstDecision.outcome]) {
          worstDecision = failDecision;
        }
        continue;
      }

      const payload = await res.json();
      const first = payload?.results?.[0];
      if (!first) {
        const failDecision: ModerationDecision = {
          outcome: 'quarantined',
          reason: 'Incomplete moderation response. Held privately for human review.',
          highestCategory: 'malformed_response',
          highestScore: 0,
          provider: 'fail-closed',
          summary: {},
        };
        if (rank[failDecision.outcome] > rank[worstDecision.outcome]) {
          worstDecision = failDecision;
        }
        continue;
      }

      const d = evaluateOpenAIModerationResult(first, mode);
      if (d.outcome === 'csam_hold') return d;
      if (rank[d.outcome] > rank[worstDecision.outcome] || (d.outcome === worstDecision.outcome && d.highestScore > worstDecision.highestScore)) {
        worstDecision = d;
      }
    } catch {
      const failDecision: ModerationDecision = {
        outcome: 'quarantined',
        reason: 'Could not verify media safety automatically. Held privately for review.',
        highestCategory: 'network_error',
        highestScore: 0,
        provider: 'fail-closed',
        summary: {},
      };
      if (rank[failDecision.outcome] > rank[worstDecision.outcome]) {
        worstDecision = failDecision;
      }
    }
  }

  return worstDecision;
}

export function destinationBucketForPurpose(
  purpose: string
): 'avatars' | 'community-banners' | 'discussion-media' | 'stickers' {
  if (purpose === 'avatar') return 'avatars';
  if (purpose === 'community_banner') return 'community-banners';
  if (purpose === 'sticker') return 'stickers';
  return 'discussion-media';
}

export async function promoteSubmissionToPublic(
  adminClient: SupabaseClient,
  submission: {
    id: string;
    user_id: string;
    purpose: string;
    target_id?: string | null;
    quarantine_bucket: string;
    quarantine_path: string;
    mime_type: string;
  },
  reviewerId: string | null = null
) {
  const destBucket = destinationBucketForPurpose(submission.purpose);
  const ext = submission.quarantine_path.split('.').pop()?.replace(/[^a-zA-Z0-9]/g, '') || 'bin';
  const destPath =
    submission.purpose === 'avatar'
      ? `${submission.user_id}/avatar-${submission.id}.${ext}`
      : `${submission.user_id}/${submission.id}.${ext}`;

  const { data: blob, error: dlError } = await adminClient.storage
    .from(submission.quarantine_bucket)
    .download(submission.quarantine_path);

  if (dlError || !blob) {
    throw new Error(`Failed to read quarantined file for promotion: ${dlError?.message ?? 'missing'}`);
  }

  const { error: upError } = await adminClient.storage.from(destBucket).upload(destPath, blob, {
    contentType: submission.mime_type,
    upsert: true,
  });

  if (upError) {
    throw new Error(`Failed to promote moderated media to ${destBucket}: ${upError.message}`);
  }

  const { data: pub } = adminClient.storage.from(destBucket).getPublicUrl(destPath);
  const publicUrl = `${pub.publicUrl}?v=${Date.now()}`;

  // Remove quarantine temp file now that it is cleanly promoted
  await adminClient.storage.from(submission.quarantine_bucket).remove([submission.quarantine_path]);

  await adminClient
    .from('media_submissions')
    .update({
      moderation_status: 'approved',
      public_bucket: destBucket,
      public_path: destPath,
      public_url: publicUrl,
      reviewed_by: reviewerId,
      reviewed_at: new Date().toISOString(),
    })
    .eq('id', submission.id);

  // Sync destination reference if avatar, community banner, or sticker
  if (submission.purpose === 'avatar') {
    await adminClient
      .from('profiles')
      .update({ avatar_url: publicUrl })
      .eq('id', submission.user_id);
  } else if (submission.purpose === 'community_banner' && submission.target_id) {
    await adminClient
      .from('communities')
      .update({ banner_url: publicUrl, moderation_status: 'approved' })
      .eq('id', submission.target_id);
  } else if (submission.purpose === 'sticker') {
    await adminClient
      .from('stickers')
      .update({
        public_url: publicUrl,
        moderation_status: 'approved',
        moderation_reason: 'Approved for sticker library.',
        reviewed_by: reviewerId,
        reviewed_at: new Date().toISOString(),
      })
      .eq('submission_id', submission.id);
  }

  return publicUrl;
}

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { corsHeaders, jsonResponse } from '../_shared/moderation.ts';
import { runAICompanionPipeline } from '../_shared/aiCompanion.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const cronSecret = Deno.env.get('AI_REVIVAL_CRON_SECRET') ?? '';

    if (!supabaseUrl || !serviceKey) {
      return jsonResponse({ ok: false, error: 'Supabase service credentials are not configured.' }, 500);
    }

    const authHeader = req.headers.get('Authorization') ?? '';
    const providedCronHeader = req.headers.get('x-cron-secret') ?? '';
    const isServiceRole = authHeader === `Bearer ${serviceKey}`;
    const isValidCronSecret = Boolean(cronSecret && providedCronHeader === cronSecret);

    if (!isServiceRole && !isValidCronSecret) {
      return jsonResponse({ ok: false, error: 'Unauthorized scheduler invocation.' }, 401);
    }

    const adminClient = createClient(supabaseUrl, serviceKey);

    // Also run retention purge for expired AI interventions
    await adminClient.rpc('purge_expired_ai_interventions');

    const { data: candidates, error } = await adminClient
      .from('ai_conversation_settings')
      .select(
        'conversation_id, revival_inactivity_minutes, revival_min_messages, paused_until, last_intervention_at, conversations!inner(id, message_count, last_message_at, is_deleted, deleted_for_participant_one_at, deleted_for_participant_two_at)'
      )
      .eq('participant_one_consent', true)
      .eq('participant_two_consent', true)
      .eq('participant_one_enabled', true)
      .eq('participant_two_enabled', true)
      .eq('revival_enabled', true)
      .limit(50);

    if (error) {
      return jsonResponse({ ok: false, error: error.message }, 400);
    }

    const nowMs = Date.now();
    const results: Array<{ conversationId: string; intervened: boolean; reasonCode?: string }> = [];

    for (const row of candidates ?? []) {
      const conv = (row as unknown as {
        conversation_id: string;
        revival_inactivity_minutes: number;
        revival_min_messages: number;
        paused_until: string | null;
        last_intervention_at: string | null;
        conversations: {
          message_count: number;
          last_message_at: string | null;
          is_deleted: boolean;
          deleted_for_participant_one_at: string | null;
          deleted_for_participant_two_at: string | null;
        };
      });

      if (
        conv.conversations.is_deleted ||
        conv.conversations.deleted_for_participant_one_at ||
        conv.conversations.deleted_for_participant_two_at
      ) {
        continue;
      }

      if (conv.paused_until && new Date(conv.paused_until).getTime() > nowMs) {
        continue;
      }

      if ((conv.conversations.message_count ?? 0) < conv.revival_min_messages) {
        continue;
      }

      if (!conv.conversations.last_message_at) continue;
      const lastAtMs = new Date(conv.conversations.last_message_at).getTime();
      const inactiveMins = (nowMs - lastAtMs) / 60_000;
      if (inactiveMins < conv.revival_inactivity_minutes) {
        continue;
      }

      if (conv.last_intervention_at && new Date(conv.last_intervention_at).getTime() >= lastAtMs) {
        continue;
      }

      const outcome = await runAICompanionPipeline({
        adminClient,
        conversationId: conv.conversation_id,
        actorUserId: null,
        triggerSource: 'inactivity_cron',
        requestedMode: 'conversation_revival',
      });

      results.push({
        conversationId: conv.conversation_id,
        intervened: Boolean(outcome.intervened),
        reasonCode: outcome.reasonCode,
      });
    }

    return jsonResponse({
      ok: true,
      scanned: (candidates ?? []).length,
      processed: results.length,
      results,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Scheduler error.';
    return jsonResponse({ ok: false, error: message }, 500);
  }
});

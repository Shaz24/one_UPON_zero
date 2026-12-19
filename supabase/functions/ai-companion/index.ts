import {
  corsHeaders,
  createClients,
  jsonResponse,
  requireActiveUser,
} from '../_shared/moderation.ts';
import {
  AI_MODES,
  type AIMode,
  type AITriggerSource,
  runAICompanionPipeline,
} from '../_shared/aiCompanion.ts';

function isValidMode(mode: unknown): mode is AIMode {
  return typeof mode === 'string' && (AI_MODES as readonly string[]).includes(mode);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { userClient, adminClient } = createClients(req);
    const { user } = await requireActiveUser(userClient, adminClient);
    const body = await req.json();
    const action = String(body?.action ?? '');
    const conversationId = String(body?.conversation_id ?? '');

    if (!conversationId) {
      return jsonResponse({ ok: false, error: 'conversation_id is required.' }, 400);
    }

    // Verify caller is an active, unblocked participant in this conversation
    const { data: conv } = await adminClient
      .from('conversations')
      .select('*')
      .eq('id', conversationId)
      .maybeSingle();

    if (
      !conv ||
      conv.is_deleted ||
      (conv.participant_one_id !== user.id && conv.participant_two_id !== user.id)
    ) {
      return jsonResponse({ ok: false, error: 'Conversation access denied.' }, 403);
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
      return jsonResponse({ ok: false, error: 'Conversation unavailable due to user block.' }, 403);
    }

    const isParticipantOne = conv.participant_one_id === user.id;

    if (
      action === 'evaluate_message' ||
      action === 'check_revival' ||
      action === 'ask_ai' ||
      action === 'another_perspective' ||
      action === 'clarify' ||
      action === 'fact_check'
    ) {
      const triggerMap: Record<string, AITriggerSource> = {
        evaluate_message: 'message_rule',
        check_revival: 'inactivity_cron',
        ask_ai: 'explicit_request',
        another_perspective: 'another_perspective',
        clarify: 'clarification',
        fact_check: 'fact_check',
      };

      const requestedMode = isValidMode(body?.mode) ? body.mode : undefined;
      const userPromptFocus = typeof body?.prompt_focus === 'string' ? body.prompt_focus : undefined;

      const result = await runAICompanionPipeline({
        adminClient,
        conversationId,
        actorUserId: user.id,
        triggerSource: triggerMap[action],
        requestedMode,
        userPromptFocus,
      });

      return jsonResponse(result, result.status ?? 200);
    }

    if (action === 'update_settings') {
      const updates: Record<string, unknown> = {};
      const nowIso = new Date().toISOString();

      if (typeof body?.consent === 'boolean') {
        if (isParticipantOne) {
          updates.participant_one_consent = body.consent;
          updates.participant_one_consent_at = body.consent ? nowIso : null;
        } else {
          updates.participant_two_consent = body.consent;
          updates.participant_two_consent_at = body.consent ? nowIso : null;
        }
      }

      if (typeof body?.enabled === 'boolean') {
        if (isParticipantOne) updates.participant_one_enabled = body.enabled;
        else updates.participant_two_enabled = body.enabled;
      }

      if (body?.pause_minutes !== undefined) {
        const mins = Number(body.pause_minutes);
        if (mins > 0) {
          updates.paused_until = new Date(Date.now() + Math.min(mins, 10080) * 60_000).toISOString();
          updates.paused_by = user.id;
        } else {
          updates.paused_until = null;
          updates.paused_by = null;
        }
      }

      const booleanKeys = [
        'revival_enabled',
        'perspective_bridge_enabled',
        'devils_advocate_enabled',
        'knowledge_connector_enabled',
        'fact_explorer_enabled',
      ] as const;
      for (const k of booleanKeys) {
        if (typeof body?.[k] === 'boolean') {
          updates[k] = body[k];
        }
      }

      if (typeof body?.revival_inactivity_minutes === 'number') {
        updates.revival_inactivity_minutes = Math.min(1440, Math.max(1, Math.round(body.revival_inactivity_minutes)));
      }
      if (typeof body?.revival_min_messages === 'number') {
        updates.revival_min_messages = Math.min(100, Math.max(2, Math.round(body.revival_min_messages)));
      }
      if (typeof body?.cooldown_seconds === 'number') {
        updates.cooldown_seconds = Math.min(3600, Math.max(30, Math.round(body.cooldown_seconds)));
      }
      if (typeof body?.retention_days === 'number') {
        updates.retention_days = Math.min(365, Math.max(1, Math.round(body.retention_days)));
      }

      const { data: updated, error } = await adminClient
        .from('ai_conversation_settings')
        .update(updates)
        .eq('conversation_id', conversationId)
        .select('*')
        .single();

      if (error) {
        return jsonResponse({ ok: false, error: error.message }, 400);
      }

      if (typeof body?.consent === 'boolean') {
        await adminClient.from('ai_conversation_events').insert({
          conversation_id: conversationId,
          actor_user_id: user.id,
          event_type: body.consent ? 'consent_granted' : 'consent_withdrawn',
          reason_code: body.consent ? 'participant_consented' : 'participant_withdrew_consent',
        });
      }
      if (typeof body?.enabled === 'boolean') {
        await adminClient.from('ai_conversation_events').insert({
          conversation_id: conversationId,
          actor_user_id: user.id,
          event_type: 'ai_toggled',
          reason_code: body.enabled ? 'participant_enabled_ai' : 'participant_disabled_ai',
        });
      }
      if (body?.pause_minutes !== undefined) {
        await adminClient.from('ai_conversation_events').insert({
          conversation_id: conversationId,
          actor_user_id: user.id,
          event_type: 'ai_paused',
          reason_code: Number(body.pause_minutes) > 0 ? 'participant_paused_ai' : 'participant_resumed_ai',
        });
      }

      return jsonResponse({ ok: true, settings: updated });
    }

    if (action === 'submit_feedback') {
      const interventionId = String(body?.intervention_id ?? '');
      const rating = body?.rating === 'helpful' || body?.rating === 'not_helpful' ? body.rating : null;
      const reason = String(body?.reason ?? '').trim().slice(0, 500);
      if (!interventionId || !rating) {
        return jsonResponse({ ok: false, error: 'intervention_id and valid rating are required.' }, 400);
      }

      const { data: fb, error } = await adminClient
        .from('ai_feedback')
        .upsert(
          {
            intervention_id: interventionId,
            conversation_id: conversationId,
            user_id: user.id,
            rating,
            reason,
          },
          { onConflict: 'intervention_id,user_id' }
        )
        .select('*')
        .single();

      if (error) return jsonResponse({ ok: false, error: error.message }, 400);
      return jsonResponse({ ok: true, feedback: fb });
    }

    if (action === 'dismiss_intervention') {
      const interventionId = String(body?.intervention_id ?? '');
      if (!interventionId) return jsonResponse({ ok: false, error: 'intervention_id is required.' }, 400);

      const { error } = await adminClient
        .from('ai_interventions')
        .update({
          is_dismissed: true,
          dismissed_by: user.id,
          dismissed_at: new Date().toISOString(),
        })
        .eq('id', interventionId)
        .eq('conversation_id', conversationId);

      if (error) return jsonResponse({ ok: false, error: error.message }, 400);

      await adminClient.from('ai_conversation_events').insert({
        conversation_id: conversationId,
        actor_user_id: user.id,
        event_type: 'intervention_dismissed',
        reason_code: 'participant_dismissed',
        metadata: { intervention_id: interventionId },
      });

      return jsonResponse({ ok: true });
    }

    if (action === 'report_intervention') {
      const interventionId = String(body?.intervention_id ?? '');
      const reason = String(body?.reason ?? '').trim().slice(0, 1000) || 'Reported unhelpful or inappropriate AI intervention.';
      if (!interventionId) return jsonResponse({ ok: false, error: 'intervention_id is required.' }, 400);

      await adminClient
        .from('ai_interventions')
        .update({ is_reported: true })
        .eq('id', interventionId)
        .eq('conversation_id', conversationId);

      await adminClient.from('reports').insert({
        reporter_id: user.id,
        target_type: 'ai_intervention',
        target_id: interventionId,
        category: 'other',
        reason,
      });

      await adminClient.from('ai_conversation_events').insert({
        conversation_id: conversationId,
        actor_user_id: user.id,
        event_type: 'intervention_reported',
        reason_code: 'participant_reported_intervention',
        metadata: { intervention_id: interventionId },
      });

      return jsonResponse({ ok: true });
    }

    if (action === 'delete_ai_history') {
      await adminClient.from('ai_feedback').delete().eq('conversation_id', conversationId);
      await adminClient.from('ai_interventions').delete().eq('conversation_id', conversationId);
      await adminClient
        .from('ai_conversation_events')
        .update({ metadata: {} })
        .eq('conversation_id', conversationId);
      await adminClient
        .from('ai_conversation_settings')
        .update({
          last_intervention_at: null,
          last_analyzed_message_id: null,
          active_lock_until: null,
        })
        .eq('conversation_id', conversationId);
      await adminClient.from('ai_conversation_events').insert({
        conversation_id: conversationId,
        actor_user_id: user.id,
        event_type: 'history_deleted',
        reason_code: 'participant_deleted_ai_history',
      });

      return jsonResponse({ ok: true });
    }

    return jsonResponse({ ok: false, error: 'Unsupported action.' }, 400);
  } catch (err) {
    const status = typeof (err as { status?: number })?.status === 'number' ? (err as { status: number }).status : 500;
    const message =
      err && typeof err === 'object' && 'message' in err
        ? String((err as { message: unknown }).message)
        : 'Unexpected AI companion error.';
    return jsonResponse({ ok: false, error: message }, status);
  }
});

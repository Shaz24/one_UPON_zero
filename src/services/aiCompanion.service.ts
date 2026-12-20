import { getSupabaseClient } from '../integrations/supabase/client';
import {
  AIConversationSettings,
  AIFeedback,
  AIIntervention,
  AIMode,
  AIUsageLimit,
} from '../types/database';

export async function getAISettings(conversationId: string): Promise<AIConversationSettings | null> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('ai_conversation_settings')
    .select('*')
    .eq('conversation_id', conversationId)
    .maybeSingle();

  if (error) throw error;
  return (data as AIConversationSettings | null) ?? null;
}

export async function listAISettingsByConversations(
  conversationIds: string[]
): Promise<Record<string, AIConversationSettings>> {
  if (conversationIds.length === 0) return {};
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('ai_conversation_settings')
    .select('*')
    .in('conversation_id', conversationIds);

  if (error || !data) return {};
  const map: Record<string, AIConversationSettings> = {};
  for (const row of data as AIConversationSettings[]) {
    map[row.conversation_id] = row;
  }
  return map;
}

export async function listAIInterventions(conversationId: string): Promise<AIIntervention[]> {
  const supabase = getSupabaseClient();
  const [interventionsRes, feedbackRes] = await Promise.all([
    supabase
      .from('ai_interventions')
      .select('*')
      .eq('conversation_id', conversationId)
      .eq('is_dismissed', false)
      .order('created_at', { ascending: true }),
    supabase
      .from('ai_feedback')
      .select('*')
      .eq('conversation_id', conversationId),
  ]);

  if (interventionsRes.error) throw interventionsRes.error;
  const feedbackList = (feedbackRes.data ?? []) as AIFeedback[];
  const byIntervention = new Map<string, AIFeedback[]>();
  for (const fb of feedbackList) {
    const arr = byIntervention.get(fb.intervention_id) ?? [];
    arr.push(fb);
    byIntervention.set(fb.intervention_id, arr);
  }

  return ((interventionsRes.data ?? []) as AIIntervention[]).map((item) => ({
    ...item,
    feedback: byIntervention.get(item.id) ?? [],
  }));
}

export async function getConversationUsageToday(
  conversationId: string
): Promise<AIUsageLimit | null> {
  const supabase = getSupabaseClient();
  const today = new Date().toISOString().slice(0, 10);
  const { data, error } = await supabase
    .from('ai_usage_limits')
    .select('*')
    .eq('scope_type', 'conversation')
    .eq('scope_id', conversationId)
    .eq('window_date', today)
    .maybeSingle();

  if (error) return null;
  return (data as AIUsageLimit | null) ?? null;
}

export interface InvokeAICompanionResult {
  ok: boolean;
  intervened?: boolean;
  reasonCode?: string;
  error?: string;
  intervention?: AIIntervention;
  settings?: AIConversationSettings;
}

async function invokeEdgeCompanion(body: Record<string, unknown>): Promise<InvokeAICompanionResult> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.functions.invoke('ai-companion', { body });
  if (error) {
    throw new Error(error.message || 'Could not reach oneUPONzero AI service.');
  }
  const result = (data ?? { ok: false }) as InvokeAICompanionResult;
  if (!result.ok && result.error) {
    throw new Error(result.error);
  }
  return result;
}

export async function evaluateMessageForAI(conversationId: string): Promise<InvokeAICompanionResult> {
  try {
    return await invokeEdgeCompanion({
      action: 'evaluate_message',
      conversation_id: conversationId,
    });
  } catch (err) {
    return {
      ok: false,
      intervened: false,
      error: err instanceof Error ? err.message : 'AI evaluation skipped.',
    };
  }
}

export async function checkConversationRevival(
  conversationId: string
): Promise<InvokeAICompanionResult> {
  try {
    return await invokeEdgeCompanion({
      action: 'check_revival',
      conversation_id: conversationId,
    });
  } catch (err) {
    return {
      ok: false,
      intervened: false,
      error: err instanceof Error ? err.message : 'Revival check skipped.',
    };
  }
}

export async function requestAIIntervention(params: {
  conversationId: string;
  action: 'ask_ai' | 'another_perspective' | 'clarify' | 'fact_check';
  mode?: AIMode;
  promptFocus?: string;
}): Promise<InvokeAICompanionResult> {
  return invokeEdgeCompanion({
    action: params.action,
    conversation_id: params.conversationId,
    ...(params.mode ? { mode: params.mode } : {}),
    ...(params.promptFocus ? { prompt_focus: params.promptFocus } : {}),
  });
}

export async function updateAIConversationSettings(
  conversationId: string,
  userId: string,
  currentSettings: AIConversationSettings | null,
  updates: {
    consent?: boolean;
    enabled?: boolean;
    pause_minutes?: number;
    revival_enabled?: boolean;
    perspective_bridge_enabled?: boolean;
    devils_advocate_enabled?: boolean;
    knowledge_connector_enabled?: boolean;
    fact_explorer_enabled?: boolean;
    revival_inactivity_minutes?: number;
    revival_min_messages?: number;
    cooldown_seconds?: number;
    retention_days?: number;
  }
): Promise<AIConversationSettings> {
  try {
    const res = await invokeEdgeCompanion({
      action: 'update_settings',
      conversation_id: conversationId,
      ...updates,
    });
    if (res.settings) return res.settings;
  } catch {
    // Fallback to RLS-guarded direct table update when Edge Function is unreachable locally
  }

  const supabase = getSupabaseClient();
  const isParticipantOne = currentSettings?.participant_one_id === userId;
  const payload: Record<string, unknown> = {};
  const nowIso = new Date().toISOString();

  if (typeof updates.consent === 'boolean') {
    if (isParticipantOne) {
      payload.participant_one_consent = updates.consent;
      payload.participant_one_consent_at = updates.consent ? nowIso : null;
    } else {
      payload.participant_two_consent = updates.consent;
      payload.participant_two_consent_at = updates.consent ? nowIso : null;
    }
  }
  if (typeof updates.enabled === 'boolean') {
    if (isParticipantOne) payload.participant_one_enabled = updates.enabled;
    else payload.participant_two_enabled = updates.enabled;
  }
  if (typeof updates.pause_minutes === 'number') {
    payload.paused_until =
      updates.pause_minutes > 0
        ? new Date(Date.now() + updates.pause_minutes * 60_000).toISOString()
        : null;
    payload.paused_by = updates.pause_minutes > 0 ? userId : null;
  }

  const directKeys = [
    'revival_enabled',
    'perspective_bridge_enabled',
    'devils_advocate_enabled',
    'knowledge_connector_enabled',
    'fact_explorer_enabled',
    'revival_inactivity_minutes',
    'revival_min_messages',
    'cooldown_seconds',
    'retention_days',
  ] as const;

  for (const key of directKeys) {
    if (updates[key] !== undefined) {
      payload[key] = updates[key];
    }
  }

  const { data, error } = await supabase
    .from('ai_conversation_settings')
    .update(payload)
    .eq('conversation_id', conversationId)
    .select('*')
    .single();

  if (error) throw error;
  return data as AIConversationSettings;
}

export async function submitAIFeedback(params: {
  conversationId: string;
  interventionId: string;
  userId: string;
  rating: 'helpful' | 'not_helpful';
  reason?: string;
}): Promise<void> {
  try {
    await invokeEdgeCompanion({
      action: 'submit_feedback',
      conversation_id: params.conversationId,
      intervention_id: params.interventionId,
      rating: params.rating,
      reason: params.reason ?? '',
    });
    return;
  } catch {
    const supabase = getSupabaseClient();
    const { error } = await supabase.from('ai_feedback').upsert(
      {
        intervention_id: params.interventionId,
        conversation_id: params.conversationId,
        user_id: params.userId,
        rating: params.rating,
        reason: params.reason ?? '',
      },
      { onConflict: 'intervention_id,user_id' }
    );
    if (error) throw error;
  }
}

export async function dismissAIIntervention(
  conversationId: string,
  interventionId: string,
  userId: string
): Promise<void> {
  try {
    await invokeEdgeCompanion({
      action: 'dismiss_intervention',
      conversation_id: conversationId,
      intervention_id: interventionId,
    });
    return;
  } catch {
    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from('ai_interventions')
      .update({
        is_dismissed: true,
        dismissed_by: userId,
        dismissed_at: new Date().toISOString(),
      })
      .eq('id', interventionId)
      .eq('conversation_id', conversationId);
    if (error) throw error;
  }
}

export async function reportAIIntervention(
  conversationId: string,
  interventionId: string,
  userId: string,
  reason: string
): Promise<void> {
  try {
    await invokeEdgeCompanion({
      action: 'report_intervention',
      conversation_id: conversationId,
      intervention_id: interventionId,
      reason,
    });
    return;
  } catch {
    const supabase = getSupabaseClient();
    await supabase
      .from('ai_interventions')
      .update({ is_reported: true })
      .eq('id', interventionId)
      .eq('conversation_id', conversationId);

    const { error } = await supabase.from('reports').insert({
      reporter_id: userId,
      target_type: 'ai_intervention',
      target_id: interventionId,
      category: 'other',
      reason: reason.trim() || 'Reported AI intervention.',
    });
    if (error) throw error;
  }
}

export async function deleteAIHistory(conversationId: string): Promise<void> {
  try {
    await invokeEdgeCompanion({
      action: 'delete_ai_history',
      conversation_id: conversationId,
    });
    return;
  } catch {
    const supabase = getSupabaseClient();
    const { error } = await supabase.rpc('delete_ai_history_for_conversation', {
      p_conversation_id: conversationId,
    });
    if (error) throw error;
  }
}

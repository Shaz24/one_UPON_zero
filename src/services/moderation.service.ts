import { getSupabaseClient } from '../integrations/supabase/client';
import {
  AccountStatus,
  BlockedUserEntry,
  CsamIncident,
  MediaSubmission,
  ModerationAppeal,
  ModerationAuditLog,
  Profile,
  ReportCategory,
  ReportItem,
  ReportStatus,
  ReportTargetType,
} from '../types/database';
import { sanitizeUserText } from '../lib/utils';

export async function submitReport(payload: {
  reporter_id: string;
  target_type: ReportTargetType;
  target_id: string;
  category: ReportCategory;
  reason: string;
}) {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('reports')
    .insert({
      ...payload,
      reason: sanitizeUserText(payload.reason),
    })
    .select('*')
    .single();
  if (error) throw error;
  return data as ReportItem;
}

export async function listMyReports(userId: string): Promise<ReportItem[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('reports')
    .select('*')
    .eq('reporter_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as ReportItem[];
}

export async function listAllReports(): Promise<ReportItem[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('reports')
    .select('*, reporter:profiles!reports_reporter_id_fkey(id, username, full_name)')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as ReportItem[];
}

export async function updateReportStatus(params: {
  reportId: string;
  status: ReportStatus;
  reviewedBy: string;
  resolutionNote?: string;
  removeTarget?: { type: ReportTargetType; id: string };
}) {
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from('reports')
    .update({
      status: params.status,
      reviewed_by: params.reviewedBy,
      resolution_note: sanitizeUserText(params.resolutionNote ?? ''),
    })
    .eq('id', params.reportId);

  if (error) throw error;

  if (params.removeTarget?.type === 'discussion') {
    await supabase
      .from('discussions')
      .update({ is_removed: true, moderation_status: 'rejected' })
      .eq('id', params.removeTarget.id);
  } else if (params.removeTarget?.type === 'comment') {
    await supabase
      .from('discussion_comments')
      .update({ is_removed: true, moderation_status: 'rejected' })
      .eq('id', params.removeTarget.id);
  } else if (params.removeTarget?.type === 'community') {
    await supabase
      .from('communities')
      .update({ moderation_status: 'rejected', moderation_reason: params.resolutionNote || 'Removed by moderation.' })
      .eq('id', params.removeTarget.id);
  }
}

export async function listBlockedUsers(userId: string): Promise<BlockedUserEntry[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('blocked_users')
    .select('*, blocked_profile:profiles!blocked_users_blocked_id_fkey(id, username, full_name, avatar_url, city)')
    .eq('blocker_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as BlockedUserEntry[];
}

export async function blockUser(blockerId: string, blockedId: string) {
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from('blocked_users')
    .insert({ blocker_id: blockerId, blocked_id: blockedId });
  if (error) throw error;
}

export async function unblockUser(blockerId: string, blockedId: string) {
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from('blocked_users')
    .delete()
    .eq('blocker_id', blockerId)
    .eq('blocked_id', blockedId);
  if (error) throw error;
}

export async function listUsersForAdmin(): Promise<Profile[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw error;
  return (data ?? []) as Profile[];
}

export async function updateUserModerationStatus(
  userId: string,
  accountStatus: AccountStatus,
  reason = '',
  resetViolations = false
) {
  const supabase = getSupabaseClient();
  const { data, error: fnErr } = await supabase.functions.invoke('admin-moderate', {
    body: {
      action: 'update_user_account',
      user_id: userId,
      account_status: accountStatus,
      reason,
      reset_violations: resetViolations,
    },
  });
  if (fnErr || data?.ok === false) {
    // Fallback to RLS-protected direct admin update if Edge Function is not yet deployed
    const { error } = await supabase
      .from('profiles')
      .update({ account_status: accountStatus, ...(resetViolations ? { violation_count: 0 } : {}) })
      .eq('id', userId);
    if (error) throw error;
  }
}

export async function listMediaSubmissions(statusFilter?: string): Promise<MediaSubmission[]> {
  const supabase = getSupabaseClient();
  let query = supabase
    .from('media_submissions')
    .select(
      '*, uploader:profiles!media_submissions_user_id_fkey(id, username, full_name, avatar_url, violation_count, account_status)'
    )
    .order('created_at', { ascending: false })
    .limit(120);

  if (statusFilter && statusFilter !== 'all') {
    query = query.eq('moderation_status', statusFilter);
  }
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as MediaSubmission[];
}

export async function listMyMediaSubmissions(userId: string): Promise<MediaSubmission[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('media_submissions')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(30);
  if (error) throw error;
  return (data ?? []) as MediaSubmission[];
}

export async function listQuarantinedTextContent() {
  const supabase = getSupabaseClient();
  const [{ data: discussions }, { data: comments }, { data: profiles }] = await Promise.all([
    supabase
      .from('discussions')
      .select('*, author:profiles!discussions_author_id_fkey(id, username, full_name, avatar_url)')
      .in('moderation_status', ['pending', 'quarantined', 'rejected'])
      .order('created_at', { ascending: false })
      .limit(40),
    supabase
      .from('discussion_comments')
      .select('*, author:profiles!discussion_comments_author_id_fkey(id, username, full_name, avatar_url)')
      .in('moderation_status', ['pending', 'quarantined', 'rejected'])
      .order('created_at', { ascending: false })
      .limit(40),
    supabase
      .from('profiles')
      .select('id, username, full_name, bio, conversation_topics, moderation_status, moderation_reason, violation_count, account_status')
      .in('moderation_status', ['pending', 'quarantined', 'rejected', 'csam_hold'])
      .order('updated_at', { ascending: false })
      .limit(40),
  ]);

  return {
    discussions: discussions ?? [],
    comments: comments ?? [],
    profiles: profiles ?? [],
  };
}

export async function getQuarantineSignedUrl(submissionId: string): Promise<string> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.functions.invoke('admin-moderate', {
    body: { action: 'get_quarantine_signed_url', submission_id: submissionId },
  });
  if (error || !data?.signedUrl) {
    throw new Error(data?.error || error?.message || 'Unable to generate quarantine preview link.');
  }
  return data.signedUrl as string;
}

export async function reviewMediaSubmission(params: {
  submissionId: string;
  decision: 'approve' | 'reject' | 'csam_escalate';
  notes?: string;
}) {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.functions.invoke('admin-moderate', {
    body: {
      action: 'review_media',
      submission_id: params.submissionId,
      decision: params.decision,
      notes: params.notes ?? '',
    },
  });
  if (error || data?.ok === false) {
    throw new Error(data?.error || error?.message || 'Failed to apply moderation decision.');
  }
  return data;
}

export async function reviewTextContent(params: {
  targetType: 'discussion' | 'comment' | 'community' | 'profile';
  targetId: string;
  decision: 'approve' | 'reject' | 'remove';
  reason?: string;
}) {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.functions.invoke('admin-moderate', {
    body: {
      action: 'review_content',
      target_type: params.targetType,
      target_id: params.targetId,
      decision: params.decision,
      reason: params.reason ?? '',
    },
  });
  if (error || data?.ok === false) {
    throw new Error(data?.error || error?.message || 'Failed to review content.');
  }
  return data;
}

export async function submitModerationAppeal(payload: {
  userId: string;
  targetType: 'media' | 'discussion' | 'comment' | 'profile' | 'community';
  targetId: string;
  originalReason: string;
  appealMessage: string;
}): Promise<ModerationAppeal> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('moderation_appeals')
    .insert({
      user_id: payload.userId,
      target_type: payload.targetType,
      target_id: payload.targetId,
      original_reason: sanitizeUserText(payload.originalReason),
      appeal_message: sanitizeUserText(payload.appealMessage),
      status: 'pending',
    })
    .select('*')
    .single();
  if (error) throw error;
  return data as ModerationAppeal;
}

export async function listAppealsForAdmin(): Promise<ModerationAppeal[]> {
  const supabase = getSupabaseClient();
  // Prefer staff-verified Edge Function (service_role) so appeals are never hidden by client FK/RLS issues
  const { data: fnData, error: fnErr } = await supabase.functions.invoke('admin-moderate', {
    body: { action: 'list_appeals' },
  });
  if (!fnErr && fnData?.ok && Array.isArray(fnData.appeals)) {
    return fnData.appeals as ModerationAppeal[];
  }

  const { data, error } = await supabase
    .from('moderation_appeals')
    .select('*, appellant:profiles!moderation_appeals_user_id_fkey(id, username, full_name, avatar_url)')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) {
    // Retry without FK join if schema cache doesn't recognize relationship name yet
    const { data: rawData, error: rawErr } = await supabase
      .from('moderation_appeals')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);
    if (rawErr) throw rawErr;
    return (rawData ?? []) as ModerationAppeal[];
  }
  return (data ?? []) as ModerationAppeal[];
}

export async function listMyAppeals(userId: string): Promise<ModerationAppeal[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('moderation_appeals')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(30);
  if (error) throw error;
  return (data ?? []) as ModerationAppeal[];
}

export async function reviewAppealDecision(params: {
  appealId: string;
  decision: 'approved' | 'denied';
  reviewerNotes: string;
}) {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.functions.invoke('admin-moderate', {
    body: {
      action: 'review_appeal',
      appeal_id: params.appealId,
      decision: params.decision,
      reviewer_notes: params.reviewerNotes,
    },
  });
  if (error || data?.ok === false) {
    throw new Error(data?.error || error?.message || 'Failed to review appeal.');
  }
  return data;
}

export async function listModerationAuditLogs(): Promise<ModerationAuditLog[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('moderation_audit_logs')
    .select('*, actor:profiles!moderation_audit_logs_actor_id_fkey(id, username, full_name)')
    .order('created_at', { ascending: false })
    .limit(150);
  if (error) throw error;
  return (data ?? []) as ModerationAuditLog[];
}

export async function listCsamIncidents(): Promise<CsamIncident[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('csam_incidents')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw error;
  return (data ?? []) as CsamIncident[];
}

export async function updateCsamIncidentStatus(params: {
  incidentId: string;
  escalationStatus: 'quarantined_pending_escalation' | 'escalated_ncmec' | 'cleared_false_positive';
  notes: string;
}) {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.functions.invoke('admin-moderate', {
    body: {
      action: 'update_csam_incident',
      incident_id: params.incidentId,
      escalation_status: params.escalationStatus,
      notes: params.notes,
    },
  });
  if (error || data?.ok === false) {
    throw new Error(data?.error || error?.message || 'Failed to update CSAM escalation status.');
  }
  return data;
}

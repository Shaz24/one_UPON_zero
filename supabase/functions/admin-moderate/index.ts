import {
  corsHeaders,
  createClients,
  escalateCsamIncident,
  jsonResponse,
  promoteSubmissionToPublic,
  requireStaffUser,
  writeAuditLog,
} from '../_shared/moderation.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { userClient, adminClient } = createClients(req);
    const { profile: staff } = await requireStaffUser(userClient, adminClient);
    const body = await req.json();
    const action = String(body?.action ?? '');

    if (action === 'list_appeals') {
      const { data: appealRows, error: aErr } = await adminClient
        .from('moderation_appeals')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100);

      if (aErr) {
        return jsonResponse({ ok: false, error: aErr.message }, 400);
      }

      const rows = appealRows ?? [];
      const userIds = Array.from(new Set(rows.map((r) => String(r.user_id)).filter(Boolean)));
      const profileMap = new Map<string, { id: string; username: string; full_name: string; avatar_url: string | null }>();

      if (userIds.length > 0) {
        const { data: profiles } = await adminClient
          .from('profiles')
          .select('id, username, full_name, avatar_url')
          .in('id', userIds);
        for (const p of profiles ?? []) {
          profileMap.set(p.id, p);
        }
      }

      const enriched = rows.map((r) => ({
        ...r,
        appellant: profileMap.get(r.user_id) ?? null,
      }));
      return jsonResponse({ ok: true, appeals: enriched });
    }

    if (action === 'get_quarantine_signed_url') {
      const submissionId = String(body?.submission_id ?? '');
      const { data: sub, error } = await adminClient
        .from('media_submissions')
        .select('id, quarantine_bucket, quarantine_path, moderation_status')
        .eq('id', submissionId)
        .single();

      if (error || !sub) {
        return jsonResponse({ ok: false, error: 'Media submission not found.' }, 404);
      }
      if (sub.moderation_status === 'csam_hold') {
        return jsonResponse(
          { ok: false, error: 'Suspected CSAM items cannot be previewed inside the moderation console.' },
          403
        );
      }

      const { data: signed, error: signErr } = await adminClient.storage
        .from(sub.quarantine_bucket)
        .createSignedUrl(sub.quarantine_path, 120);

      if (signErr || !signed?.signedUrl) {
        return jsonResponse({ ok: false, error: signErr?.message ?? 'Quarantine preview unavailable.' }, 400);
      }

      return jsonResponse({ ok: true, signedUrl: signed.signedUrl });
    }

    if (action === 'review_media') {
      const submissionId = String(body?.submission_id ?? '');
      const decision = String(body?.decision ?? '');
      const notes = String(body?.notes ?? '').trim();

      const { data: sub, error } = await adminClient
        .from('media_submissions')
        .select('*')
        .eq('id', submissionId)
        .single();

      if (error || !sub) {
        return jsonResponse({ ok: false, error: 'Media submission not found.' }, 404);
      }

      if (decision === 'approve') {
        const publicUrl = await promoteSubmissionToPublic(adminClient, sub, staff.id);

        // If this media was attached to a held discussion, attach & release it if no other held media remains
        if (sub.purpose === 'discussion_media' && sub.target_id) {
          const { data: siblings } = await adminClient
            .from('media_submissions')
            .select('id, media_type, public_url, mime_type, moderation_status')
            .eq('target_id', sub.target_id);

          const approvedItems = (siblings ?? [])
            .filter((s) => s.moderation_status === 'approved' && s.public_url)
            .map((s) => ({
              id: s.id,
              media_type: s.media_type,
              public_url: s.public_url,
              mime_type: s.mime_type,
              moderation_status: 'approved',
            }));
          const stillHeld = (siblings ?? []).some((s) => s.moderation_status === 'quarantined' || s.moderation_status === 'pending');

          await adminClient
            .from('discussions')
            .update({
              media_items: approvedItems,
              ...(stillHeld
                ? {}
                : {
                    moderation_status: 'approved',
                    moderation_reason: 'Approved by moderator review.',
                    reviewed_by: staff.id,
                    reviewed_at: new Date().toISOString(),
                  }),
            })
            .eq('id', sub.target_id);
        }

        await adminClient.from('notifications').insert({
          user_id: sub.user_id,
          actor_id: staff.id,
          type: 'community_announcement',
          title: 'Media upload approved',
          body: 'Your quarantined upload passed safety review and is now live.',
          link_path: sub.target_id ? `/discussions/${sub.target_id}` : '/settings',
        });

        await writeAuditLog(adminClient, {
          actorId: staff.id,
          actorType: staff.role === 'admin' ? 'admin' : 'moderator',
          action: 'media_manually_approved',
          targetType: 'media',
          targetId: sub.id,
          previousStatus: sub.moderation_status,
          newStatus: 'approved',
          reason: notes || 'Manually approved by moderator.',
        });

        return jsonResponse({ ok: true, status: 'approved', publicUrl });
      }

      if (decision === 'reject') {
        await adminClient.storage.from(sub.quarantine_bucket).remove([sub.quarantine_path]);
        await adminClient
          .from('media_submissions')
          .update({
            moderation_status: 'rejected',
            moderation_reason: notes || 'Rejected by moderator for violating safety guidelines.',
            reviewed_by: staff.id,
            reviewed_at: new Date().toISOString(),
          })
          .eq('id', sub.id);

        if (sub.purpose === 'sticker') {
          await adminClient
            .from('stickers')
            .update({
              moderation_status: 'rejected',
              moderation_reason: notes || 'Sticker rejected by moderator.',
              reviewed_by: staff.id,
              reviewed_at: new Date().toISOString(),
            })
            .eq('submission_id', sub.id);
        }

        const { data: uploader } = await adminClient
          .from('profiles')
          .select('violation_count')
          .eq('id', sub.user_id)
          .single();

        await adminClient
          .from('profiles')
          .update({ violation_count: (uploader?.violation_count ?? 0) + 1 })
          .eq('id', sub.user_id);

        await adminClient.from('notifications').insert({
          user_id: sub.user_id,
          actor_id: staff.id,
          type: 'community_announcement',
          title: 'Upload removed after safety review',
          body: notes || 'Your media upload did not meet community safety guidelines.',
          link_path: '/settings',
        });

        await writeAuditLog(adminClient, {
          actorId: staff.id,
          actorType: staff.role === 'admin' ? 'admin' : 'moderator',
          action: 'media_manually_rejected',
          targetType: 'media',
          targetId: sub.id,
          previousStatus: sub.moderation_status,
          newStatus: 'rejected',
          reason: notes || 'Manually rejected by moderator.',
        });

        return jsonResponse({ ok: true, status: 'rejected' });
      }

      if (decision === 'csam_escalate') {
        await adminClient
          .from('media_submissions')
          .update({
            moderation_status: 'csam_hold',
            moderation_reason: notes || 'Flagged by moderator for zero-tolerance child safety escalation.',
            reviewed_by: staff.id,
            reviewed_at: new Date().toISOString(),
          })
          .eq('id', sub.id);

        if (sub.purpose === 'sticker') {
          await adminClient
            .from('stickers')
            .update({
              moderation_status: 'csam_hold',
              moderation_reason: notes || 'Flagged for child safety escalation.',
              reviewed_by: staff.id,
              reviewed_at: new Date().toISOString(),
            })
            .eq('submission_id', sub.id);
        }

        await escalateCsamIncident(adminClient, {
          userId: sub.user_id,
          mediaSubmissionId: sub.id,
          source: 'moderator_flag',
          sha256: sub.sha256_hash,
          quarantinePath: sub.quarantine_path,
          evidenceMetadata: { flagged_by: staff.id, notes },
        });

        return jsonResponse({ ok: true, status: 'csam_hold' });
      }

      return jsonResponse({ ok: false, error: 'Invalid media decision.' }, 400);
    }

    if (action === 'review_content') {
      const targetType = String(body?.target_type ?? '') as 'discussion' | 'comment' | 'community' | 'profile';
      const targetId = String(body?.target_id ?? '');
      const decision = String(body?.decision ?? '') as 'approve' | 'reject' | 'remove';
      const reason = String(body?.reason ?? '').trim();

      const tableMap: Record<string, string> = {
        discussion: 'discussions',
        comment: 'discussion_comments',
        community: 'communities',
        profile: 'profiles',
      };
      const table = tableMap[targetType];
      if (!table || !targetId) {
        return jsonResponse({ ok: false, error: 'Valid target_type and target_id required.' }, 400);
      }

      const newStatus = decision === 'approve' ? 'approved' : 'rejected';
      const patch: Record<string, unknown> = {
        moderation_status: newStatus,
        moderation_reason: reason || (decision === 'approve' ? 'Approved by moderator.' : 'Removed by moderator.'),
        reviewed_by: staff.id,
        reviewed_at: new Date().toISOString(),
      };
      if ((targetType === 'discussion' || targetType === 'comment') && (decision === 'reject' || decision === 'remove')) {
        patch.is_removed = true;
      } else if ((targetType === 'discussion' || targetType === 'comment') && decision === 'approve') {
        patch.is_removed = false;
      }

      const { error: updErr } = await adminClient.from(table).update(patch).eq('id', targetId);
      if (updErr) {
        return jsonResponse({ ok: false, error: updErr.message }, 400);
      }

      await writeAuditLog(adminClient, {
        actorId: staff.id,
        actorType: staff.role === 'admin' ? 'admin' : 'moderator',
        action: `${targetType}_${decision}`,
        targetType,
        targetId,
        newStatus,
        reason: String(patch.moderation_reason),
      });

      return jsonResponse({ ok: true, status: newStatus });
    }

    if (action === 'review_appeal') {
      const appealId = String(body?.appeal_id ?? '');
      const decision = String(body?.decision ?? '') as 'approved' | 'denied';
      const reviewerNotes = String(body?.reviewer_notes ?? '').trim();

      const { data: appeal, error: aErr } = await adminClient
        .from('moderation_appeals')
        .select('*')
        .eq('id', appealId)
        .single();

      if (aErr || !appeal) {
        return jsonResponse({ ok: false, error: 'Appeal not found.' }, 404);
      }

      await adminClient
        .from('moderation_appeals')
        .update({
          status: decision,
          reviewer_notes: reviewerNotes,
          reviewed_by: staff.id,
          reviewed_at: new Date().toISOString(),
        })
        .eq('id', appealId);

      if (decision === 'approved') {
        if (appeal.target_type === 'media') {
          const { data: sub } = await adminClient
            .from('media_submissions')
            .select('*')
            .eq('id', appeal.target_id)
            .single();
          if (sub && sub.moderation_status === 'quarantined') {
            await promoteSubmissionToPublic(adminClient, sub, staff.id);
          }
        } else {
          const tableMap: Record<string, string> = {
            discussion: 'discussions',
            comment: 'discussion_comments',
            community: 'communities',
            profile: 'profiles',
          };
          const tbl = tableMap[appeal.target_type];
          if (tbl) {
            await adminClient
              .from(tbl)
              .update({
                moderation_status: 'approved',
                moderation_reason: reviewerNotes || 'Approved on appeal.',
                reviewed_by: staff.id,
                reviewed_at: new Date().toISOString(),
                ...(appeal.target_type === 'discussion' || appeal.target_type === 'comment'
                  ? { is_removed: false }
                  : {}),
              })
              .eq('id', appeal.target_id);
          }
        }
      }

      await adminClient.from('notifications').insert({
        user_id: appeal.user_id,
        actor_id: staff.id,
        type: 'community_announcement',
        title: decision === 'approved' ? 'Moderation appeal approved' : 'Moderation appeal denied',
        body:
          reviewerNotes ||
          (decision === 'approved'
            ? 'Your content has been restored after appeal review.'
            : 'Your appeal was reviewed and the original safety decision stands.'),
        link_path: '/settings',
      });

      await writeAuditLog(adminClient, {
        actorId: staff.id,
        actorType: staff.role === 'admin' ? 'admin' : 'moderator',
        action: `appeal_${decision}`,
        targetType: 'appeal',
        targetId: appealId,
        previousStatus: 'pending',
        newStatus: decision,
        reason: reviewerNotes,
      });

      return jsonResponse({ ok: true, status: decision });
    }

    if (action === 'update_user_account') {
      const targetUserId = String(body?.user_id ?? '');
      const accountStatus = String(body?.account_status ?? '') as 'active' | 'suspended' | 'banned';
      const reason = String(body?.reason ?? '').trim();

      if (!targetUserId || !['active', 'suspended', 'banned'].includes(accountStatus)) {
        return jsonResponse({ ok: false, error: 'Valid user_id and account_status required.' }, 400);
      }

      const patch: Record<string, unknown> = { account_status: accountStatus };
      if (body?.reset_violations === true) patch.violation_count = 0;

      const { error } = await adminClient.from('profiles').update(patch).eq('id', targetUserId);
      if (error) {
        return jsonResponse({ ok: false, error: error.message }, 400);
      }

      await writeAuditLog(adminClient, {
        actorId: staff.id,
        actorType: staff.role === 'admin' ? 'admin' : 'moderator',
        action: `user_account_${accountStatus}`,
        targetType: 'profile',
        targetId: targetUserId,
        newStatus: accountStatus,
        reason: reason || `Account status updated to ${accountStatus}`,
      });

      return jsonResponse({ ok: true, account_status: accountStatus });
    }

    if (action === 'update_csam_incident') {
      if (staff.role !== 'admin') {
        return jsonResponse({ ok: false, error: 'Admin role required for CSAM incident escalation updates.' }, 403);
      }
      const incidentId = String(body?.incident_id ?? '');
      const escalationStatus = String(body?.escalation_status ?? '');
      const notes = String(body?.notes ?? '').trim();

      const { error } = await adminClient
        .from('csam_incidents')
        .update({
          escalation_status: escalationStatus,
          notes,
          handled_by: staff.id,
          escalated_at: escalationStatus === 'escalated_ncmec' ? new Date().toISOString() : null,
        })
        .eq('id', incidentId);

      if (error) {
        return jsonResponse({ ok: false, error: error.message }, 400);
      }

      await writeAuditLog(adminClient, {
        actorId: staff.id,
        actorType: 'admin',
        action: `csam_incident_${escalationStatus}`,
        targetType: 'csam_incident',
        targetId: incidentId,
        newStatus: escalationStatus,
        reason: notes,
      });

      return jsonResponse({ ok: true });
    }

    return jsonResponse({ ok: false, error: `Unknown admin action: ${action}` }, 400);
  } catch (err: unknown) {
    const typed = err as { status?: number; message?: string };
    return jsonResponse(
      { ok: false, error: typed?.message ?? 'Admin moderation action failed.' },
      typed?.status ?? 500
    );
  }
});

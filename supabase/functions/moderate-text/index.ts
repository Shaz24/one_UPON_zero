import {
  corsHeaders,
  createClients,
  escalateCsamIncident,
  jsonResponse,
  requireActiveUser,
  requireStaffUser,
  runOpenAITextModeration,
  writeAuditLog,
} from '../_shared/moderation.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { userClient, adminClient } = createClients(req);
    const body = await req.json();
    const action = String(body?.action ?? '');

    if (action === 'upsert_community') {
      const { profile } = await requireStaffUser(userClient, adminClient);
      const name = String(body?.name ?? '').trim();
      const slug = String(body?.slug ?? '').trim() || name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      const description = String(body?.description ?? '').trim();
      const category = String(body?.category ?? '').trim();
      const languages = String(body?.languages ?? 'English').trim();
      const channels = Array.isArray(body?.channels) ? body.channels.map(String) : ['general'];
      const rules = Array.isArray(body?.rules) ? body.rules.map(String) : [];
      const isPrivate = Boolean(body?.is_private);
      const communityId = body?.community_id ? String(body.community_id) : null;
      const bannerSubmissionId = body?.banner_submission_id ? String(body.banner_submission_id) : null;

      if (!name || !description || !category) {
        return jsonResponse({ ok: false, error: 'Name, description, and category are required.' }, 400);
      }

      const decision = await runOpenAITextModeration([name, description, ...rules].join('\n'));
      if (decision.outcome === 'csam_hold') {
        await escalateCsamIncident(adminClient, {
          userId: profile.id,
          source: 'text_csae_detector',
          evidenceMetadata: { action: 'upsert_community', category: decision.highestCategory },
        });
        return jsonResponse({ ok: false, status: 'csam_hold', reason: decision.reason });
      }
      if (decision.outcome === 'rejected') {
        await writeAuditLog(adminClient, {
          actorId: profile.id,
          actorType: 'system_ai',
          action: 'community_text_rejected',
          targetType: 'community',
          targetId: communityId,
          newStatus: 'rejected',
          reason: decision.reason,
          metadata: decision.summary,
        });
        return jsonResponse({ ok: false, status: 'rejected', reason: decision.reason });
      }

      let bannerUrl: string | null | undefined = body?.banner_url ?? undefined;
      if (bannerSubmissionId) {
        const { data: sub } = await adminClient
          .from('media_submissions')
          .select('public_url, moderation_status')
          .eq('id', bannerSubmissionId)
          .single();
        if (sub?.moderation_status === 'approved' && sub.public_url) {
          bannerUrl = sub.public_url;
        }
      }

      const payload: Record<string, unknown> = {
        name,
        slug,
        description,
        category,
        languages,
        channels,
        rules,
        is_private: isPrivate,
        moderation_status: decision.outcome,
        moderation_reason: decision.reason,
        reviewed_at: decision.outcome === 'approved' ? new Date().toISOString() : null,
      };
      if (bannerUrl !== undefined) payload.banner_url = bannerUrl;

      const query = communityId
        ? adminClient.from('communities').update(payload).eq('id', communityId).select('*').single()
        : adminClient.from('communities').insert({ ...payload, created_by: profile.id }).select('*').single();

      const { data: community, error } = await query;
      if (error) {
        return jsonResponse({ ok: false, error: error.message }, 400);
      }

      await writeAuditLog(adminClient, {
        actorId: profile.id,
        actorType: 'system_ai',
        action: communityId ? 'community_updated' : 'community_created',
        targetType: 'community',
        targetId: community.id,
        newStatus: decision.outcome,
        reason: decision.reason,
        metadata: decision.summary,
      });

      return jsonResponse({ ok: true, status: decision.outcome, reason: decision.reason, community });
    }

    const { user, profile } = await requireActiveUser(userClient, adminClient);

    if (action === 'create_discussion') {
      const communityId = String(body?.community_id ?? '');
      const channel = String(body?.channel ?? 'general').trim() || 'general';
      const title = String(body?.title ?? '').trim();
      const content = String(body?.content ?? '').trim();
      const tags = Array.isArray(body?.tags) ? body.tags.map((t: unknown) => String(t).trim()).filter(Boolean) : [];
      const mediaSubmissionIds = Array.isArray(body?.media_submission_ids)
        ? body.media_submission_ids.map(String)
        : [];
      const requestedStickerId = body?.sticker_id ? String(body.sticker_id) : null;

      if (!communityId || title.length < 3 || content.length < 5) {
        return jsonResponse({ ok: false, error: 'Community, title, and content are required.' }, 400);
      }

      let verifiedSticker: { id: string; public_url: string } | null = null;
      if (requestedStickerId) {
        const { data: st } = await adminClient
          .from('stickers')
          .select('id, public_url, moderation_status')
          .eq('id', requestedStickerId)
          .single();
        if (!st || st.moderation_status !== 'approved' || !st.public_url) {
          return jsonResponse({
            ok: false,
            status: 'rejected',
            reason: 'Only safety-approved stickers may be attached to discussions.',
          });
        }
        verifiedSticker = { id: st.id, public_url: st.public_url };
      }

      const combinedText = [title, content, tags.join(', ')].filter(Boolean).join('\n\n');
      const decision = await runOpenAITextModeration(combinedText);

      if (decision.outcome === 'csam_hold') {
        await escalateCsamIncident(adminClient, {
          userId: user.id,
          source: 'text_csae_detector',
          evidenceMetadata: { action: 'create_discussion', community_id: communityId },
        });
        return jsonResponse({ ok: false, status: 'csam_hold', reason: decision.reason });
      }

      if (decision.outcome === 'rejected') {
        await adminClient
          .from('profiles')
          .update({ violation_count: (profile.violation_count ?? 0) + 1 })
          .eq('id', user.id);

        const auditId = await writeAuditLog(adminClient, {
          actorId: user.id,
          actorType: 'system_ai',
          action: 'discussion_rejected',
          targetType: 'discussion',
          targetId: null,
          newStatus: 'rejected',
          reason: decision.reason,
          metadata: decision.summary,
        });

        return jsonResponse({ ok: false, status: 'rejected', targetId: auditId, reason: decision.reason });
      }

      // Inspect linked media submissions (owned by author)
      const mediaItems: Array<{ id: string; media_type: string; public_url: string; mime_type: string; moderation_status: string }> = [];
      let hasQuarantinedMedia = false;

      if (mediaSubmissionIds.length > 0) {
        const { data: subs, error: subErr } = await adminClient
          .from('media_submissions')
          .select('id, user_id, media_type, public_url, mime_type, moderation_status')
          .in('id', mediaSubmissionIds)
          .eq('user_id', user.id);

        if (subErr) {
          return jsonResponse({ ok: false, error: subErr.message }, 400);
        }

        for (const sub of subs ?? []) {
          if (sub.moderation_status === 'rejected' || sub.moderation_status === 'csam_hold') {
            return jsonResponse({
              ok: false,
              status: 'rejected',
              reason: 'One or more attached media items violated safety guidelines and cannot be published.',
            });
          }
          if (sub.moderation_status !== 'approved') {
            hasQuarantinedMedia = true;
          }
          if (sub.public_url || sub.moderation_status === 'quarantined') {
            mediaItems.push({
              id: sub.id,
              media_type: sub.media_type,
              public_url: sub.public_url ?? '',
              mime_type: sub.mime_type,
              moderation_status: sub.moderation_status,
            });
          }
        }
      }

      const finalStatus =
        decision.outcome === 'approved' && !hasQuarantinedMedia ? 'approved' : 'quarantined';
      const finalReason = hasQuarantinedMedia
        ? 'Your discussion includes media queued for human safety review before public release.'
        : decision.reason;

      const { data: discussion, error: insErr } = await adminClient
        .from('discussions')
        .insert({
          community_id: communityId,
          author_id: user.id,
          channel,
          title,
          content,
          tags,
          media_items: mediaItems.filter((m) => m.moderation_status === 'approved'),
          sticker_id: verifiedSticker?.id ?? null,
          sticker_url: verifiedSticker?.public_url ?? null,
          moderation_status: finalStatus,
          moderation_reason: finalReason,
          reviewed_at: finalStatus === 'approved' ? new Date().toISOString() : null,
        })
        .select('*, author:profiles!discussions_author_id_fkey(*), community:communities(*)')
        .single();

      if (insErr || !discussion) {
        return jsonResponse({ ok: false, error: insErr?.message ?? 'Failed to save discussion.' }, 400);
      }

      if (mediaSubmissionIds.length > 0) {
        await adminClient
          .from('media_submissions')
          .update({ target_id: discussion.id })
          .in('id', mediaSubmissionIds)
          .eq('user_id', user.id);
      }

      await writeAuditLog(adminClient, {
        actorId: user.id,
        actorType: 'system_ai',
        action: finalStatus === 'approved' ? 'discussion_approved' : 'discussion_quarantined',
        targetType: 'discussion',
        targetId: discussion.id,
        newStatus: finalStatus,
        reason: finalReason,
        metadata: decision.summary,
      });

      return jsonResponse({ ok: true, status: finalStatus, reason: finalReason, discussion });
    }

    if (action === 'update_discussion') {
      const discussionId = String(body?.discussion_id ?? '');
      const title = String(body?.title ?? '').trim();
      const content = String(body?.content ?? '').trim();

      const { data: existing } = await adminClient
        .from('discussions')
        .select('id, author_id, moderation_status')
        .eq('id', discussionId)
        .single();

      if (!existing || existing.author_id !== user.id) {
        return jsonResponse({ ok: false, error: 'You can only edit your own discussions.' }, 403);
      }

      const decision = await runOpenAITextModeration(`${title}\n\n${content}`);
      if (decision.outcome === 'csam_hold') {
        await escalateCsamIncident(adminClient, {
          userId: user.id,
          source: 'text_csae_detector',
          evidenceMetadata: { action: 'update_discussion', discussion_id: discussionId },
        });
        await adminClient.from('discussions').update({ is_removed: true, moderation_status: 'csam_hold' }).eq('id', discussionId);
        return jsonResponse({ ok: false, status: 'csam_hold', reason: decision.reason });
      }
      if (decision.outcome === 'rejected') {
        await adminClient
          .from('profiles')
          .update({ violation_count: (profile.violation_count ?? 0) + 1 })
          .eq('id', user.id);

        await writeAuditLog(adminClient, {
          actorId: user.id,
          actorType: 'system_ai',
          action: 'discussion_edit_rejected',
          targetType: 'discussion',
          targetId: discussionId,
          previousStatus: existing.moderation_status,
          newStatus: 'rejected',
          reason: decision.reason,
          metadata: decision.summary,
        });

        return jsonResponse({ ok: false, status: 'rejected', reason: decision.reason });
      }

      const { data: updated, error: updErr } = await adminClient
        .from('discussions')
        .update({
          title,
          content,
          moderation_status: decision.outcome,
          moderation_reason: decision.reason,
          reviewed_at: decision.outcome === 'approved' ? new Date().toISOString() : null,
        })
        .eq('id', discussionId)
        .select('*, author:profiles!discussions_author_id_fkey(*), community:communities(*)')
        .single();

      if (updErr) {
        return jsonResponse({ ok: false, error: updErr.message }, 400);
      }

      await writeAuditLog(adminClient, {
        actorId: user.id,
        actorType: 'system_ai',
        action: 'discussion_edit_moderated',
        targetType: 'discussion',
        targetId: discussionId,
        previousStatus: existing.moderation_status,
        newStatus: decision.outcome,
        reason: decision.reason,
        metadata: decision.summary,
      });

      return jsonResponse({ ok: true, status: decision.outcome, reason: decision.reason, discussion: updated });
    }

    if (action === 'create_comment') {
      const discussionId = String(body?.discussion_id ?? '');
      const parentId = body?.parent_id ? String(body.parent_id) : null;
      const depth = Number(body?.depth ?? 0);
      const content = String(body?.content ?? '').trim();
      const requestedStickerId = body?.sticker_id ? String(body.sticker_id) : null;

      if (!discussionId || (!content && !requestedStickerId)) {
        return jsonResponse({ ok: false, error: 'Discussion ID and reply text or sticker are required.' }, 400);
      }

      let verifiedSticker: { id: string; public_url: string } | null = null;
      if (requestedStickerId) {
        const { data: st } = await adminClient
          .from('stickers')
          .select('id, public_url, moderation_status')
          .eq('id', requestedStickerId)
          .single();
        if (!st || st.moderation_status !== 'approved' || !st.public_url) {
          return jsonResponse({
            ok: false,
            status: 'rejected',
            reason: 'Only safety-approved stickers may be used in replies.',
          });
        }
        verifiedSticker = { id: st.id, public_url: st.public_url };
      }

      const decision = content
        ? await runOpenAITextModeration(content)
        : {
            outcome: 'approved' as const,
            reason: 'Approved sticker reply.',
            highestCategory: 'none',
            highestScore: 0,
            provider: 'sticker-gate',
            summary: {},
          };
      if (decision.outcome === 'csam_hold') {
        await escalateCsamIncident(adminClient, {
          userId: user.id,
          source: 'text_csae_detector',
          evidenceMetadata: { action: 'create_comment', discussion_id: discussionId },
        });
        return jsonResponse({ ok: false, status: 'csam_hold', reason: decision.reason });
      }
      if (decision.outcome === 'rejected') {
        await adminClient
          .from('profiles')
          .update({ violation_count: (profile.violation_count ?? 0) + 1 })
          .eq('id', user.id);

        const auditId = await writeAuditLog(adminClient, {
          actorId: user.id,
          actorType: 'system_ai',
          action: 'comment_rejected',
          targetType: 'comment',
          targetId: null,
          newStatus: 'rejected',
          reason: decision.reason,
          metadata: decision.summary,
        });

        return jsonResponse({ ok: false, status: 'rejected', targetId: auditId, reason: decision.reason });
      }

      const { data: comment, error: cErr } = await adminClient
        .from('discussion_comments')
        .insert({
          discussion_id: discussionId,
          author_id: user.id,
          parent_id: parentId,
          depth,
          content,
          sticker_id: verifiedSticker?.id ?? null,
          sticker_url: verifiedSticker?.public_url ?? null,
          moderation_status: decision.outcome,
          moderation_reason: decision.reason,
          reviewed_at: decision.outcome === 'approved' ? new Date().toISOString() : null,
        })
        .select('*, author:profiles!discussion_comments_author_id_fkey(*)')
        .single();

      if (cErr || !comment) {
        return jsonResponse({ ok: false, error: cErr?.message ?? 'Failed to post comment.' }, 400);
      }

      // Send reply notification only when approved publicly
      if (decision.outcome === 'approved') {
        try {
          const { data: disc } = await adminClient
            .from('discussions')
            .select('author_id, title')
            .eq('id', discussionId)
            .single();
          if (disc && disc.author_id !== user.id) {
            await adminClient.from('notifications').insert({
              user_id: disc.author_id,
              actor_id: user.id,
              type: parentId ? 'comment_reply' : 'discussion_reply',
              title: parentId ? 'New reply in discussion' : 'New comment on your discussion',
              body: `Someone replied on "${disc.title}"`,
              link_path: `/discussions/${discussionId}`,
            });
          }
        } catch {
          // Non-fatal
        }
      }

      await writeAuditLog(adminClient, {
        actorId: user.id,
        actorType: 'system_ai',
        action: decision.outcome === 'approved' ? 'comment_approved' : 'comment_quarantined',
        targetType: 'comment',
        targetId: comment.id,
        newStatus: decision.outcome,
        reason: decision.reason,
        metadata: decision.summary,
      });

      return jsonResponse({ ok: true, status: decision.outcome, reason: decision.reason, comment });
    }

    if (action === 'update_profile') {
      const fullName = body?.full_name !== undefined ? String(body.full_name).trim() : undefined;
      const bio = body?.bio !== undefined ? String(body.bio).trim() : undefined;
      const topics = body?.conversation_topics !== undefined ? String(body.conversation_topics).trim() : undefined;

      const textToModerate = [fullName ?? '', bio ?? '', topics ?? ''].filter(Boolean).join('\n');
      const decision = textToModerate
        ? await runOpenAITextModeration(textToModerate)
        : {
            outcome: 'approved' as const,
            reason: 'No text changes to moderate.',
            highestCategory: 'none',
            highestScore: 0,
            provider: 'none',
            summary: {},
          };

      if (decision.outcome === 'csam_hold') {
        await escalateCsamIncident(adminClient, {
          userId: user.id,
          source: 'text_csae_detector',
          evidenceMetadata: { action: 'update_profile' },
        });
        return jsonResponse({ ok: false, status: 'csam_hold', reason: decision.reason });
      }
      if (decision.outcome === 'rejected') {
        await adminClient
          .from('profiles')
          .update({ violation_count: (profile.violation_count ?? 0) + 1 })
          .eq('id', user.id);

        await writeAuditLog(adminClient, {
          actorId: user.id,
          actorType: 'system_ai',
          action: 'profile_bio_rejected',
          targetType: 'profile',
          targetId: user.id,
          newStatus: 'rejected',
          reason: decision.reason,
          metadata: decision.summary,
        });

        return jsonResponse({ ok: false, status: 'rejected', reason: decision.reason });
      }

      const patch: Record<string, unknown> = {};
      if (fullName !== undefined) patch.full_name = fullName;
      if (body?.username !== undefined) {
        const nextUsername = String(body.username).trim().toLowerCase();
        if (nextUsername && nextUsername !== String(profile.username ?? '').toLowerCase()) {
          patch.username = nextUsername;
        }
      }
      if (bio !== undefined) patch.bio = bio;
      if (topics !== undefined) patch.conversation_topics = topics;
      if (body?.city !== undefined) patch.city = String(body.city).trim();
      if (body?.state !== undefined) patch.state = String(body.state).trim();
      if (body?.country !== undefined) patch.country = String(body.country).trim();
      if (body?.onboarding_completed !== undefined) patch.onboarding_completed = Boolean(body.onboarding_completed);
      if (body?.is_discoverable !== undefined) patch.is_discoverable = Boolean(body.is_discoverable);
      if (body?.email_digest !== undefined) patch.email_digest = Boolean(body.email_digest);

      // If held for human review, redact bio from immediate public view via moderation_status
      patch.moderation_status = decision.outcome;
      patch.moderation_reason = decision.reason;
      patch.reviewed_at = decision.outcome === 'approved' ? new Date().toISOString() : null;

      const { data: updatedProfile, error: pErr } = await adminClient
        .from('profiles')
        .update(patch)
        .eq('id', user.id)
        .select('*')
        .single();

      if (pErr) {
        return jsonResponse({ ok: false, error: pErr.message }, 400);
      }

      await writeAuditLog(adminClient, {
        actorId: user.id,
        actorType: 'system_ai',
        action: 'profile_updated',
        targetType: 'profile',
        targetId: user.id,
        newStatus: decision.outcome,
        reason: decision.reason,
        metadata: decision.summary,
      });

      return jsonResponse({ ok: true, status: decision.outcome, reason: decision.reason, profile: updatedProfile });
    }

    return jsonResponse({ ok: false, error: `Unknown moderation action: ${action}` }, 400);
  } catch (err: unknown) {
    const typed = err as { status?: number; message?: string };
    return jsonResponse(
      { ok: false, error: typed?.message ?? 'Moderation request failed.' },
      typed?.status ?? 500
    );
  }
});

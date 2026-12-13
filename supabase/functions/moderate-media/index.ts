import {
  checkDedicatedCsamMediaPreScreen,
  corsHeaders,
  createClients,
  escalateCsamIncident,
  jsonResponse,
  promoteSubmissionToPublic,
  requireActiveUser,
  runOpenAIImageModeration,
  runOpenAITextModeration,
  sha256Hex,
  writeAuditLog,
} from '../_shared/moderation.ts';

function uint8ArrayToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { userClient, adminClient } = createClients(req);
    const { user, profile } = await requireActiveUser(userClient, adminClient);

    const body = await req.json();
    const purpose = String(body?.purpose ?? 'discussion_media');
    const mediaType = String(body?.media_type ?? 'image') as 'image' | 'video';
    const quarantinePath = String(body?.quarantine_path ?? '').trim();
    const mimeType = String(body?.mime_type ?? 'application/octet-stream').trim();
    const targetId = body?.target_id ? String(body.target_id) : null;
    const associatedText = String(body?.associated_text ?? '').trim();
    const stickerName = String(body?.sticker_name ?? '').trim();
    const stickerTags = Array.isArray(body?.sticker_tags)
      ? body.sticker_tags.map((t: unknown) => String(t).trim()).filter(Boolean)
      : [];
    const frames = Array.isArray(body?.frames)
      ? body.frames.filter((f: unknown): f is string => typeof f === 'string' && f.startsWith('data:image/')).slice(0, 6)
      : [];

    if (!['avatar', 'community_banner', 'discussion_media', 'sticker'].includes(purpose)) {
      return jsonResponse({ ok: false, error: 'Invalid upload purpose.' }, 400);
    }
    if (purpose === 'sticker' && (mediaType !== 'image' || stickerName.length < 2)) {
      return jsonResponse({ ok: false, error: 'Stickers must be image files with a short name (2+ chars).' }, 400);
    }
    if (!['image', 'video'].includes(mediaType)) {
      return jsonResponse({ ok: false, error: 'Unsupported media type.' }, 400);
    }
    // Enforce quarantine path belongs to authenticated uploader
    if (!quarantinePath || !quarantinePath.startsWith(`${user.id}/`)) {
      return jsonResponse({ ok: false, error: 'Invalid quarantine storage path.' }, 403);
    }

    // Download quarantined bytes via service_role
    const { data: blob, error: dlErr } = await adminClient.storage
      .from('quarantine-uploads')
      .download(quarantinePath);

    if (dlErr || !blob) {
      return jsonResponse(
        { ok: false, error: `Uploaded file was not found in quarantine storage: ${dlErr?.message ?? 'missing'}` },
        404
      );
    }

    const bytes = new Uint8Array(await blob.arrayBuffer());
    const fileSizeBytes = bytes.byteLength;
    const sha256 = await sha256Hex(bytes);

    // Create submission tracking row in pending state
    const { data: submission, error: subErr } = await adminClient
      .from('media_submissions')
      .insert({
        user_id: user.id,
        purpose,
        media_type: mediaType,
        target_id: targetId,
        quarantine_bucket: 'quarantine-uploads',
        quarantine_path: quarantinePath,
        mime_type: mimeType,
        file_size_bytes: fileSizeBytes,
        sha256_hash: sha256,
        associated_text: associatedText,
        frame_count: mediaType === 'video' ? frames.length : 1,
        moderation_status: 'pending',
      })
      .select('*')
      .single();

    if (subErr || !submission) {
      return jsonResponse({ ok: false, error: subErr?.message ?? 'Could not initialize media audit record.' }, 400);
    }

    // Create pending sticker record if purpose is sticker
    if (purpose === 'sticker') {
      await adminClient.from('stickers').insert({
        creator_id: user.id,
        name: stickerName.slice(0, 60),
        tags: stickerTags.slice(0, 8),
        submission_id: submission.id,
        mime_type: mimeType,
        moderation_status: 'pending',
        moderation_reason: 'Awaiting adult-content safety check.',
      });

      // Check sticker name + tags for adult/NSFW slang or CSAE text before processing image
      const stickerMetaDecision = await runOpenAITextModeration([stickerName, ...stickerTags].join(' '));
      if (stickerMetaDecision.outcome === 'csam_hold') {
        await adminClient.from('media_submissions').update({ moderation_status: 'csam_hold', moderation_reason: stickerMetaDecision.reason }).eq('id', submission.id);
        await adminClient.from('stickers').update({ moderation_status: 'csam_hold', moderation_reason: stickerMetaDecision.reason }).eq('submission_id', submission.id);
        await escalateCsamIncident(adminClient, {
          userId: user.id,
          mediaSubmissionId: submission.id,
          source: 'text_csae_detector',
          sha256,
          quarantinePath,
          evidenceMetadata: { purpose: 'sticker', sticker_name: stickerName },
        });
        return jsonResponse({ ok: false, status: 'csam_hold', submissionId: submission.id, reason: stickerMetaDecision.reason });
      }
      if (stickerMetaDecision.outcome === 'rejected') {
        await adminClient.storage.from('quarantine-uploads').remove([quarantinePath]);
        await adminClient.from('media_submissions').update({ moderation_status: 'rejected', moderation_reason: stickerMetaDecision.reason }).eq('id', submission.id);
        await adminClient.from('stickers').update({ moderation_status: 'rejected', moderation_reason: stickerMetaDecision.reason }).eq('submission_id', submission.id);
        await adminClient.from('profiles').update({ violation_count: (profile.violation_count ?? 0) + 1 }).eq('id', user.id);
        return jsonResponse({ ok: false, status: 'rejected', submissionId: submission.id, reason: stickerMetaDecision.reason });
      }
    }

    // STEP 1: Dedicated CSAM / CSAE pre-screen BEFORE any general-purpose AI API call
    const csamCheck = await checkDedicatedCsamMediaPreScreen({
      sha256,
      mimeType,
      associatedText,
      fileBytes: bytes,
    });

    if (csamCheck.suspected) {
      await adminClient
        .from('media_submissions')
        .update({
          moderation_status: 'csam_hold',
          moderation_reason: 'Blocked and escalated under zero-tolerance child safety policy.',
          highest_risk_category: csamCheck.source ?? 'csam_prescreen',
          highest_risk_score: 1,
          ai_provider: csamCheck.source ?? 'local-csam-prescreen',
        })
        .eq('id', submission.id);

      await escalateCsamIncident(adminClient, {
        userId: user.id,
        mediaSubmissionId: submission.id,
        source: csamCheck.source ?? 'dedicated_csam_classifier',
        sha256,
        quarantinePath,
        evidenceMetadata: { purpose, media_type: mediaType, mime_type: mimeType, size: fileSizeBytes },
      });

      return jsonResponse({
        ok: false,
        status: 'csam_hold',
        submissionId: submission.id,
        reason: 'This upload violates our zero-tolerance child safety policy and has been quarantined for escalation.',
      });
    }

    // STEP 2: General Adult / Nudity / Safety Classification
    let decision;
    if (mediaType === 'image') {
      // Encode quarantined image to base64 data URL (limit ~12MB raw)
      if (fileSizeBytes > 12 * 1024 * 1024) {
        decision = {
          outcome: 'quarantined' as const,
          reason: 'Large image upload held safely for moderator review.',
          highestCategory: 'oversized_media',
          highestScore: 0,
          provider: 'size-gate',
          summary: { size: fileSizeBytes },
        };
      } else {
        const b64 = uint8ArrayToBase64(bytes);
        const dataUrl = `data:${mimeType};base64,${b64}`;
        decision = await runOpenAIImageModeration(
          [dataUrl],
          purpose === 'sticker' ? `${stickerName} ${stickerTags.join(' ')}`.trim() : associatedText,
          purpose === 'sticker' ? 'sticker' : 'image'
        );
      }
    } else {
      // Video workflow: optional dedicated video classifier endpoint OR extracted keyframes + text
      const videoClassifierUrl = Deno.env.get('VIDEO_CLASSIFIER_ENDPOINT');
      let externalVideoBlocked = false;
      let externalVideoReason = '';

      if (videoClassifierUrl) {
        try {
          const { data: signed } = await adminClient.storage
            .from('quarantine-uploads')
            .createSignedUrl(quarantinePath, 120);
          if (signed?.signedUrl) {
            const vRes = await fetch(videoClassifierUrl, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                ...(Deno.env.get('VIDEO_CLASSIFIER_KEY')
                  ? { Authorization: `Bearer ${Deno.env.get('VIDEO_CLASSIFIER_KEY')}` }
                  : {}),
              },
              body: JSON.stringify({
                video_url: signed.signedUrl,
                mime_type: mimeType,
                associated_text: associatedText,
              }),
            });
            if (vRes.ok) {
              const vData = await vRes.json();
              if (vData?.csam === true) {
                await escalateCsamIncident(adminClient, {
                  userId: user.id,
                  mediaSubmissionId: submission.id,
                  source: 'dedicated_csam_classifier',
                  sha256,
                  quarantinePath,
                });
                return jsonResponse({
                  ok: false,
                  status: 'csam_hold',
                  submissionId: submission.id,
                  reason: 'Upload blocked under zero-tolerance child safety policy.',
                });
              }
              if (vData?.rejected === true) {
                externalVideoBlocked = true;
                externalVideoReason = String(vData?.reason ?? 'Video failed automated adult/safety screening.');
              }
            }
          }
        } catch {
          // Continue with frame-based moderation + fail-closed fallback
        }
      }

      if (externalVideoBlocked) {
        decision = {
          outcome: 'rejected' as const,
          reason: externalVideoReason,
          highestCategory: 'video_classifier',
          highestScore: 1,
          provider: 'video-classifier',
          summary: {},
        };
      } else if (frames.length === 0) {
        // Fail-closed: never publish an uninspected video publicly
        decision = {
          outcome: 'quarantined' as const,
          reason: 'Video frames could not be automatically sampled. Your video is held securely in quarantine for human moderator review.',
          highestCategory: 'unscanned_video',
          highestScore: 0,
          provider: 'fail-closed-video',
          summary: { frame_count: 0 },
        };
      } else {
        decision = await runOpenAIImageModeration(frames, associatedText);
      }
    }

    // STEP 3: Enforce outcome
    if (decision.outcome === 'csam_hold') {
      await adminClient
        .from('media_submissions')
        .update({
          moderation_status: 'csam_hold',
          moderation_reason: decision.reason,
          highest_risk_category: decision.highestCategory,
          highest_risk_score: decision.highestScore,
          ai_provider: decision.provider,
          ai_response_summary: decision.summary,
        })
        .eq('id', submission.id);

      await escalateCsamIncident(adminClient, {
        userId: user.id,
        mediaSubmissionId: submission.id,
        source: 'dedicated_csam_classifier',
        sha256,
        quarantinePath,
        evidenceMetadata: { highest_category: decision.highestCategory },
      });

      return jsonResponse({
        ok: false,
        status: 'csam_hold',
        submissionId: submission.id,
        reason: decision.reason,
      });
    }

    if (decision.outcome === 'rejected') {
      // Delete rejected adult/violating file from storage immediately
      await adminClient.storage.from('quarantine-uploads').remove([quarantinePath]);

      await adminClient
        .from('media_submissions')
        .update({
          moderation_status: 'rejected',
          moderation_reason: decision.reason,
          highest_risk_category: decision.highestCategory,
          highest_risk_score: decision.highestScore,
          ai_provider: decision.provider,
          ai_response_summary: decision.summary,
          reviewed_at: new Date().toISOString(),
        })
        .eq('id', submission.id);

      if (purpose === 'sticker') {
        await adminClient
          .from('stickers')
          .update({
            moderation_status: 'rejected',
            moderation_reason: decision.reason,
            reviewed_at: new Date().toISOString(),
          })
          .eq('submission_id', submission.id);
      }

      await adminClient
        .from('profiles')
        .update({ violation_count: (profile.violation_count ?? 0) + 1 })
        .eq('id', user.id);

      await writeAuditLog(adminClient, {
        actorId: user.id,
        actorType: 'system_ai',
        action: `${mediaType}_rejected`,
        targetType: 'media',
        targetId: submission.id,
        previousStatus: 'pending',
        newStatus: 'rejected',
        reason: decision.reason,
        metadata: { ...decision.summary, purpose },
      });

      return jsonResponse({
        ok: false,
        status: 'rejected',
        submissionId: submission.id,
        reason: decision.reason,
      });
    }

    if (decision.outcome === 'quarantined') {
      await adminClient
        .from('media_submissions')
        .update({
          moderation_status: 'quarantined',
          moderation_reason: decision.reason,
          highest_risk_category: decision.highestCategory,
          highest_risk_score: decision.highestScore,
          ai_provider: decision.provider,
          ai_response_summary: decision.summary,
        })
        .eq('id', submission.id);

      if (purpose === 'sticker') {
        await adminClient
          .from('stickers')
          .update({
            moderation_status: 'quarantined',
            moderation_reason: decision.reason,
          })
          .eq('submission_id', submission.id);
      }

      await writeAuditLog(adminClient, {
        actorId: user.id,
        actorType: 'system_ai',
        action: `${mediaType}_quarantined`,
        targetType: 'media',
        targetId: submission.id,
        previousStatus: 'pending',
        newStatus: 'quarantined',
        reason: decision.reason,
        metadata: { ...decision.summary, purpose },
      });

      return jsonResponse({
        ok: true,
        status: 'quarantined',
        submissionId: submission.id,
        reason: decision.reason,
      });
    }

    // Approved -> promote from private quarantine to public moderated bucket & clean up temp file
    await adminClient
      .from('media_submissions')
      .update({
        moderation_reason: decision.reason,
        highest_risk_category: decision.highestCategory,
        highest_risk_score: decision.highestScore,
        ai_provider: decision.provider,
        ai_response_summary: decision.summary,
      })
      .eq('id', submission.id);

    const publicUrl = await promoteSubmissionToPublic(adminClient, submission, null);

    await writeAuditLog(adminClient, {
      actorId: user.id,
      actorType: 'system_ai',
      action: `${mediaType}_approved_and_published`,
      targetType: 'media',
      targetId: submission.id,
      previousStatus: 'pending',
      newStatus: 'approved',
      reason: decision.reason,
      metadata: { ...decision.summary, purpose, public_url: publicUrl },
    });

    return jsonResponse({
      ok: true,
      status: 'approved',
      submissionId: submission.id,
      publicUrl,
      mediaType,
      mimeType,
      reason: decision.reason,
    });
  } catch (err: unknown) {
    const typed = err as { status?: number; message?: string };
    return jsonResponse(
      { ok: false, error: typed?.message ?? 'Media moderation pipeline error.' },
      typed?.status ?? 500
    );
  }
});

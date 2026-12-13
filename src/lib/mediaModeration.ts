import { getSupabaseClient } from '../integrations/supabase/client';

export type ContentModerationStatus = 'pending' | 'approved' | 'quarantined' | 'rejected' | 'csam_hold';

export type UploadStage =
  | 'idle'
  | 'validating'
  | 'extracting_frames'
  | 'uploading_quarantine'
  | 'scanning_ai'
  | 'approved'
  | 'quarantined'
  | 'rejected';

export function stageLabel(stage: UploadStage): string {
  switch (stage) {
    case 'validating':
      return 'Validating media format & size...';
    case 'extracting_frames':
      return 'Extracting representative video frames...';
    case 'uploading_quarantine':
      return 'Uploading securely to private quarantine...';
    case 'scanning_ai':
      return 'Running AI safety & adult-content check...';
    case 'approved':
      return 'Passed safety screening';
    case 'quarantined':
      return 'Held privately for moderator review';
    case 'rejected':
      return 'Upload blocked by safety policy';
    default:
      return '';
  }
}

export class ModerationOutcomeError extends Error {
  status: 'quarantined' | 'rejected' | 'csam_hold';
  submissionId?: string | null;
  targetType: 'media' | 'discussion' | 'comment' | 'profile' | 'community';
  targetId?: string | null;
  reason: string;

  constructor(params: {
    status: 'quarantined' | 'rejected' | 'csam_hold';
    reason: string;
    submissionId?: string | null;
    targetType?: 'media' | 'discussion' | 'comment' | 'profile' | 'community';
    targetId?: string | null;
  }) {
    super(params.reason);
    this.name = 'ModerationOutcomeError';
    this.status = params.status;
    this.reason = params.reason;
    this.submissionId = params.submissionId ?? null;
    this.targetType = params.targetType ?? 'media';
    this.targetId = params.targetId ?? null;
  }
}

export interface UploadedMediaResult {
  status: ContentModerationStatus;
  submissionId: string;
  publicUrl?: string;
  mediaType: 'image' | 'video';
  mimeType: string;
  reason: string;
}

const IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const VIDEO_MIMES = new Set(['video/mp4', 'video/webm', 'video/quicktime']);

export async function extractVideoKeyframes(file: File, maxFrames = 6): Promise<string[]> {
  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = objectUrl;

  const frames: string[] = [];

  try {
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error('Video metadata timeout')), 8000);
      video.onloadedmetadata = () => {
        window.clearTimeout(timer);
        resolve();
      };
      video.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error('Video decoding error'));
      };
    });

    const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1;
    const width = Math.min(640, Math.max(160, video.videoWidth || 480));
    const aspect = video.videoHeight && video.videoWidth ? video.videoHeight / video.videoWidth : 9 / 16;
    const height = Math.max(90, Math.round(width * aspect));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return frames;

    const fractions = duration < 1.5 ? [0.1, 0.5] : [0.08, 0.24, 0.42, 0.6, 0.78, 0.92].slice(0, maxFrames);

    for (const frac of fractions) {
      const targetTime = Math.min(duration - 0.05, Math.max(0, duration * frac));
      await new Promise<void>((resolve) => {
        const timer = window.setTimeout(() => resolve(), 2500);
        video.onseeked = () => {
          window.clearTimeout(timer);
          try {
            ctx.drawImage(video, 0, 0, width, height);
            const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
            if (dataUrl.startsWith('data:image/jpeg;base64,')) {
              frames.push(dataUrl);
            }
          } catch {
            // Skip frame if canvas read fails
          }
          resolve();
        };
        try {
          video.currentTime = targetTime;
        } catch {
          window.clearTimeout(timer);
          resolve();
        }
      });
    }
  } catch {
    // Return empty so server edge function safely fails closed to quarantine
  } finally {
    URL.revokeObjectURL(objectUrl);
  }

  return frames;
}

export async function uploadAndModerateMedia(params: {
  userId: string;
  file: File;
  purpose: 'avatar' | 'community_banner' | 'discussion_media' | 'sticker';
  targetId?: string | null;
  associatedText?: string;
  stickerName?: string;
  stickerTags?: string[];
  onStageChange?: (stage: UploadStage) => void;
}): Promise<UploadedMediaResult> {
  const {
    userId,
    file,
    purpose,
    targetId = null,
    associatedText = '',
    stickerName = '',
    stickerTags = [],
    onStageChange,
  } = params;
  onStageChange?.('validating');

  const isImage = IMAGE_MIMES.has(file.type);
  const isVideo = VIDEO_MIMES.has(file.type);

  if (!isImage && !isVideo) {
    throw new Error('Unsupported file format. Allowed: JPG, PNG, WebP, GIF, MP4, WebM, MOV.');
  }
  if (purpose !== 'discussion_media' && isVideo) {
    throw new Error('Only image files are supported for avatars, banners, and stickers.');
  }
  if (purpose === 'sticker' && stickerName.trim().length < 2) {
    throw new Error('Please provide a short name (at least 2 characters) for your sticker.');
  }

  const maxBytes = purpose === 'sticker' ? 5 * 1024 * 1024 : isVideo ? 50 * 1024 * 1024 : 12 * 1024 * 1024;
  if (file.size > maxBytes) {
    throw new Error(`File exceeds maximum size (${purpose === 'sticker' ? '5MB' : isVideo ? '50MB' : '12MB'}).`);
  }

  const mediaType: 'image' | 'video' = isVideo ? 'video' : 'image';
  let frames: string[] = [];

  if (mediaType === 'video') {
    onStageChange?.('extracting_frames');
    frames = await extractVideoKeyframes(file, 6);
  }

  const supabase = getSupabaseClient();
  onStageChange?.('uploading_quarantine');
  const ext = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || (isVideo ? 'mp4' : 'png');
  const uniqueId = typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const quarantinePath = `${userId}/${purpose}-${uniqueId}.${ext}`;

  const { error: uploadErr } = await supabase.storage
    .from('quarantine-uploads')
    .upload(quarantinePath, file, {
      contentType: file.type,
      upsert: false,
    });

  if (uploadErr) {
    throw new Error(`Private quarantine upload failed: ${uploadErr.message}`);
  }

  onStageChange?.('scanning_ai');
  const { data, error: fnErr } = await supabase.functions.invoke('moderate-media', {
    body: {
      purpose,
      media_type: mediaType,
      quarantine_path: quarantinePath,
      mime_type: file.type,
      file_size_bytes: file.size,
      target_id: targetId,
      associated_text: associatedText,
      sticker_name: stickerName,
      sticker_tags: stickerTags,
      frames,
    },
  });

  // Fail closed: if Edge Function isn't reachable / not deployed, keep file in quarantine and do NOT return public URL
  if (fnErr || !data) {
    onStageChange?.('quarantined');
    throw new ModerationOutcomeError({
      status: 'quarantined',
      targetType: 'media',
      reason:
        'Your file was uploaded to private quarantine storage, but the server moderation service is not reachable yet. Media stays private until safety screening completes.',
    });
  }

  if (data.status === 'csam_hold' || data.status === 'rejected') {
    onStageChange?.('rejected');
    throw new ModerationOutcomeError({
      status: data.status,
      submissionId: data.submissionId,
      targetType: 'media',
      targetId: data.submissionId,
      reason: data.reason || 'This upload could not be published because it violates community safety guidelines.',
    });
  }

  if (data.status === 'quarantined') {
    onStageChange?.('quarantined');
    return {
      status: 'quarantined',
      submissionId: data.submissionId,
      mediaType,
      mimeType: file.type,
      reason: data.reason || 'Held privately for human moderator review before publication.',
    };
  }

  onStageChange?.('approved');
  return {
    status: 'approved',
    submissionId: data.submissionId,
    publicUrl: data.publicUrl,
    mediaType,
    mimeType: file.type,
    reason: data.reason || 'Passed safety screening.',
  };
}

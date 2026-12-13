import { getSupabaseClient } from '../integrations/supabase/client';
import { uploadAndModerateMedia, UploadedMediaResult, UploadStage } from '../lib/mediaModeration';
import { StickerItem } from '../types/database';

export async function listApprovedStickers(): Promise<StickerItem[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('stickers')
    .select('*')
    .eq('moderation_status', 'approved')
    .order('created_at', { ascending: false })
    .limit(60);
  if (error) throw error;
  return (data ?? []) as StickerItem[];
}

export async function listMyStickers(userId: string): Promise<StickerItem[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('stickers')
    .select('*')
    .eq('creator_id', userId)
    .order('created_at', { ascending: false })
    .limit(20);
  if (error) throw error;
  return (data ?? []) as StickerItem[];
}

export async function uploadModeratedSticker(params: {
  userId: string;
  file: File;
  name: string;
  tags: string[];
  onStageChange?: (stage: UploadStage) => void;
}): Promise<UploadedMediaResult> {
  return uploadAndModerateMedia({
    userId: params.userId,
    file: params.file,
    purpose: 'sticker',
    stickerName: params.name,
    stickerTags: params.tags,
    associatedText: `${params.name} ${params.tags.join(' ')}`.trim(),
    onStageChange: params.onStageChange,
  });
}

export async function deleteSticker(stickerId: string) {
  const supabase = getSupabaseClient();
  const { error } = await supabase.from('stickers').delete().eq('id', stickerId);
  if (error) throw error;
}

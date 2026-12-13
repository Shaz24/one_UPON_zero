import { getSupabaseClient } from '../integrations/supabase/client';
import { Discussion, DiscussionComment } from '../types/database';
import { sanitizeUserText } from '../lib/utils';
import { ModerationOutcomeError } from '../lib/mediaModeration';
import { detectAdultLinkInText } from '../lib/adultLinks';

export async function listDiscussions(params: {
  communityId?: string;
  channel?: string;
  sort?: 'latest' | 'popular';
  search?: string;
  userId?: string;
  limit?: number;
  offset?: number;
}): Promise<Discussion[]> {
  const supabase = getSupabaseClient();
  let query = supabase
    .from('discussions')
    .select(
      '*, author:profiles!discussions_author_id_fkey(id, username, full_name, avatar_url, city), community:communities(id, slug, name, category)'
    )
    .eq('is_removed', false);

  if (params.communityId) {
    query = query.eq('community_id', params.communityId);
  }
  if (params.channel && params.channel !== 'all') {
    query = query.eq('channel', params.channel);
  }
  if (params.search?.trim()) {
    query = query.textSearch('search_vector', params.search.trim(), { type: 'websearch' });
  }

  if (params.sort === 'popular') {
    query = query
      .order('reaction_count', { ascending: false })
      .order('comment_count', { ascending: false })
      .order('created_at', { ascending: false });
  } else {
    query = query.order('created_at', { ascending: false });
  }

  const limit = params.limit ?? 20;
  const offset = params.offset ?? 0;
  query = query.range(offset, offset + limit - 1);

  const { data, error } = await query;
  if (error) throw error;
  const items = (data ?? []) as Discussion[];

  if (!params.userId || items.length === 0) return items;

  const { data: reactions } = await supabase
    .from('discussion_reactions')
    .select('discussion_id')
    .eq('user_id', params.userId)
    .in(
      'discussion_id',
      items.map((d) => d.id)
    );

  const reactedIds = new Set((reactions ?? []).map((r) => r.discussion_id));
  return items.map((d) => ({ ...d, has_reacted: reactedIds.has(d.id) }));
}

export async function getDiscussionById(
  discussionId: string,
  userId?: string
): Promise<Discussion | null> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('discussions')
    .select(
      '*, author:profiles!discussions_author_id_fkey(id, username, full_name, avatar_url, city), community:communities(id, slug, name, category)'
    )
    .eq('id', discussionId)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;

  let has_reacted = false;
  if (userId) {
    const { data: reaction } = await supabase
      .from('discussion_reactions')
      .select('discussion_id')
      .eq('discussion_id', discussionId)
      .eq('user_id', userId)
      .maybeSingle();
    has_reacted = Boolean(reaction);
  }

  return { ...(data as Discussion), has_reacted };
}

export async function createDiscussion(payload: {
  community_id: string;
  author_id: string;
  channel: string;
  title: string;
  content: string;
  tags: string[];
  media_submission_ids?: string[];
  sticker_id?: string | null;
}): Promise<Discussion> {
  const supabase = getSupabaseClient();
  const cleanTitle = sanitizeUserText(payload.title);
  const cleanContent = sanitizeUserText(payload.content);

  const { data, error: fnErr } = await supabase.functions.invoke('moderate-text', {
    body: {
      action: 'create_discussion',
      community_id: payload.community_id,
      channel: payload.channel,
      title: cleanTitle,
      content: cleanContent,
      tags: payload.tags,
      media_submission_ids: payload.media_submission_ids ?? [],
      sticker_id: payload.sticker_id ?? null,
    },
  });

  if (fnErr || !data) {
    const adultCheck = detectAdultLinkInText(`${cleanTitle}\n${cleanContent}`);
    if (adultCheck.blocked) {
      throw new ModerationOutcomeError({
        status: 'rejected',
        targetType: 'discussion',
        reason: adultCheck.reason,
      });
    }
    // Fail closed: do NOT publish publicly. Persist strictly in pending/quarantined state via DB trigger.
    const { data: pendingRow, error: insErr } = await supabase
      .from('discussions')
      .insert({
        community_id: payload.community_id,
        author_id: payload.author_id,
        channel: payload.channel,
        title: cleanTitle,
        content: cleanContent,
        tags: payload.tags,
      })
      .select('*, author:profiles!discussions_author_id_fkey(*), community:communities(*)')
      .single();
    if (insErr) throw insErr;
    return pendingRow as Discussion;
  }

  if (!data.ok) {
    throw new ModerationOutcomeError({
      status: data.status || 'rejected',
      targetType: 'discussion',
      targetId: data.targetId ?? null,
      reason: data.reason || data.error || 'Discussion could not be published due to safety guidelines.',
    });
  }

  return data.discussion as Discussion;
}

export async function updateDiscussion(
  discussionId: string,
  payload: { title: string; content: string }
): Promise<Discussion> {
  const supabase = getSupabaseClient();
  const cleanTitle = sanitizeUserText(payload.title);
  const cleanContent = sanitizeUserText(payload.content);

  const { data, error: fnErr } = await supabase.functions.invoke('moderate-text', {
    body: {
      action: 'update_discussion',
      discussion_id: discussionId,
      title: cleanTitle,
      content: cleanContent,
    },
  });

  if (fnErr || !data) {
    const adultCheck = detectAdultLinkInText(`${cleanTitle}\n${cleanContent}`);
    if (adultCheck.blocked) {
      throw new ModerationOutcomeError({
        status: 'rejected',
        targetType: 'discussion',
        targetId: discussionId,
        reason: adultCheck.reason,
      });
    }
    // Fail closed via DB trigger -> resets moderation_status = 'pending' until scanned
    const { data: row, error } = await supabase
      .from('discussions')
      .update({ title: cleanTitle, content: cleanContent })
      .eq('id', discussionId)
      .select('*')
      .single();
    if (error) throw error;
    return row as Discussion;
  }

  if (!data.ok) {
    throw new ModerationOutcomeError({
      status: data.status || 'rejected',
      targetType: 'discussion',
      targetId: discussionId,
      reason: data.reason || data.error || 'Edited text could not be published.',
    });
  }

  return data.discussion as Discussion;
}

export async function deleteDiscussion(discussionId: string) {
  const supabase = getSupabaseClient();
  const { error } = await supabase.from('discussions').delete().eq('id', discussionId);
  if (error) throw error;
}

export async function toggleDiscussionReaction(
  discussionId: string,
  userId: string,
  currentlyReacted: boolean
) {
  const supabase = getSupabaseClient();
  if (currentlyReacted) {
    const { error } = await supabase
      .from('discussion_reactions')
      .delete()
      .eq('discussion_id', discussionId)
      .eq('user_id', userId);
    if (error) throw error;
  } else {
    const { error } = await supabase
      .from('discussion_reactions')
      .insert({ discussion_id: discussionId, user_id: userId });
    if (error) throw error;
  }
}

export async function listComments(
  discussionId: string,
  userId?: string
): Promise<DiscussionComment[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('discussion_comments')
    .select('*, author:profiles!discussion_comments_author_id_fkey(id, username, full_name, avatar_url)')
    .eq('discussion_id', discussionId)
    .eq('is_removed', false)
    .order('created_at', { ascending: true });

  if (error) throw error;
  const comments = (data ?? []) as DiscussionComment[];

  if (!userId || comments.length === 0) return comments;

  const { data: reactions } = await supabase
    .from('comment_reactions')
    .select('comment_id')
    .eq('user_id', userId)
    .in(
      'comment_id',
      comments.map((c) => c.id)
    );

  const reactedIds = new Set((reactions ?? []).map((r) => r.comment_id));
  return comments.map((c) => ({ ...c, has_reacted: reactedIds.has(c.id) }));
}

export async function createComment(payload: {
  discussion_id: string;
  author_id: string;
  parent_id: string | null;
  depth: number;
  content: string;
  sticker_id?: string | null;
}): Promise<DiscussionComment> {
  const supabase = getSupabaseClient();
  const clampedDepth = Math.min(3, Math.max(0, payload.depth));
  const cleanContent = sanitizeUserText(payload.content);

  const { data, error: fnErr } = await supabase.functions.invoke('moderate-text', {
    body: {
      action: 'create_comment',
      discussion_id: payload.discussion_id,
      parent_id: payload.parent_id,
      depth: clampedDepth,
      content: cleanContent,
      sticker_id: payload.sticker_id ?? null,
    },
  });

  if (fnErr || !data) {
    const adultCheck = detectAdultLinkInText(cleanContent);
    if (adultCheck.blocked) {
      throw new ModerationOutcomeError({
        status: 'rejected',
        targetType: 'comment',
        reason: adultCheck.reason,
      });
    }
    const { data: row, error } = await supabase
      .from('discussion_comments')
      .insert({
        discussion_id: payload.discussion_id,
        author_id: payload.author_id,
        parent_id: payload.parent_id,
        depth: clampedDepth,
        content: cleanContent,
      })
      .select('*, author:profiles!discussion_comments_author_id_fkey(*)')
      .single();
    if (error) throw error;
    return row as DiscussionComment;
  }

  if (!data.ok) {
    throw new ModerationOutcomeError({
      status: data.status || 'rejected',
      targetType: 'comment',
      targetId: data.targetId ?? null,
      reason: data.reason || data.error || 'Comment could not be posted due to community safety guidelines.',
    });
  }

  return data.comment as DiscussionComment;
}

export async function deleteComment(commentId: string) {
  const supabase = getSupabaseClient();
  const { error } = await supabase.from('discussion_comments').delete().eq('id', commentId);
  if (error) throw error;
}

export async function toggleCommentReaction(
  commentId: string,
  userId: string,
  currentlyReacted: boolean
) {
  const supabase = getSupabaseClient();
  if (currentlyReacted) {
    const { error } = await supabase
      .from('comment_reactions')
      .delete()
      .eq('comment_id', commentId)
      .eq('user_id', userId);
    if (error) throw error;
  } else {
    const { error } = await supabase
      .from('comment_reactions')
      .insert({ comment_id: commentId, user_id: userId });
    if (error) throw error;
  }
}

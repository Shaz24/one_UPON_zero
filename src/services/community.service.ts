import { getSupabaseClient } from '../integrations/supabase/client';
import { Community, Profile } from '../types/database';

export async function listCommunities(userId?: string): Promise<Community[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('communities')
    .select('*')
    .order('member_count', { ascending: false })
    .order('name', { ascending: true });

  if (error) throw error;
  const communities = (data ?? []) as Community[];

  if (!userId) return communities;

  const { data: memberships } = await supabase
    .from('community_members')
    .select('community_id')
    .eq('user_id', userId);

  const memberSet = new Set((memberships ?? []).map((m) => m.community_id));
  return communities.map((c) => ({ ...c, is_member: memberSet.has(c.id) }));
}

export async function getCommunityById(idOrSlug: string, userId?: string): Promise<Community | null> {
  const supabase = getSupabaseClient();
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idOrSlug);
  const query = supabase.from('communities').select('*');
  const { data, error } = await (isUuid ? query.eq('id', idOrSlug) : query.eq('slug', idOrSlug)).maybeSingle();

  if (error) throw error;
  if (!data) return null;

  let is_member = false;
  if (userId) {
    const { data: member } = await supabase
      .from('community_members')
      .select('community_id')
      .eq('community_id', data.id)
      .eq('user_id', userId)
      .maybeSingle();
    is_member = Boolean(member);
  }

  return { ...(data as Community), is_member };
}

export async function joinCommunity(communityId: string, userId: string) {
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from('community_members')
    .insert({ community_id: communityId, user_id: userId });
  if (error) throw error;
}

export async function leaveCommunity(communityId: string, userId: string) {
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from('community_members')
    .delete()
    .eq('community_id', communityId)
    .eq('user_id', userId);
  if (error) throw error;
}

export async function listCommunityMembers(communityId: string): Promise<Profile[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('community_members')
    .select('profile:profiles(*)')
    .eq('community_id', communityId)
    .limit(50);

  if (error) throw error;
  return (data ?? [])
    .map((row) => (row as unknown as { profile: Profile | null }).profile)
    .filter((p): p is Profile => Boolean(p));
}

import { ModerationOutcomeError } from '../lib/mediaModeration';

export async function createCommunity(payload: {
  name: string;
  slug: string;
  category: string;
  description: string;
  languages: string;
  channels: string[];
  rules: string[];
  is_private: boolean;
  created_by: string;
  banner_submission_id?: string | null;
}): Promise<Community> {
  const supabase = getSupabaseClient();
  const { data: fnData, error: fnErr } = await supabase.functions.invoke('moderate-text', {
    body: {
      action: 'upsert_community',
      ...payload,
    },
  });

  if (!fnErr && fnData) {
    if (!fnData.ok) {
      throw new ModerationOutcomeError({
        status: fnData.status || 'rejected',
        targetType: 'community',
        reason: fnData.reason || fnData.error || 'Community details could not be published due to safety rules.',
      });
    }
    return fnData.community as Community;
  }

  const { data, error } = await supabase
    .from('communities')
    .insert({
      name: payload.name,
      slug: payload.slug,
      category: payload.category,
      description: payload.description,
      languages: payload.languages,
      channels: payload.channels,
      rules: payload.rules,
      is_private: payload.is_private,
      created_by: payload.created_by,
    })
    .select('*')
    .single();
  if (error) throw error;
  return data as Community;
}

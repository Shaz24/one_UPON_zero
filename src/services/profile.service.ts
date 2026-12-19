import { getSupabaseClient } from '../integrations/supabase/client';
import { Community, Discussion, Interest, PreferredLanguage, Profile } from '../types/database';
import { sanitizeUserText } from '../lib/utils';
import { ModerationOutcomeError, uploadAndModerateMedia, UploadStage } from '../lib/mediaModeration';
import { detectAdultLinkInText } from '../lib/adultLinks';

export async function getProfileById(userId: string): Promise<Profile | null> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;

  const [{ data: uiRows }, { data: langRows }] = await Promise.all([
    supabase.from('user_interests').select('interest:interests(*)').eq('user_id', userId),
    supabase.from('user_languages').select('language').eq('user_id', userId),
  ]);

  const interests = (uiRows ?? [])
    .map((row) => (row as unknown as { interest: Interest | null }).interest)
    .filter((i): i is Interest => Boolean(i));

  const languages = (langRows ?? []).map((row) => row.language as PreferredLanguage);

  return { ...(data as Profile), interests, languages };
}

export async function getProfileByUsername(username: string): Promise<Profile | null> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('username', username)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;
  return getProfileById(data.id);
}

export async function listAllInterests(): Promise<Interest[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('interests')
    .select('*')
    .order('category', { ascending: true })
    .order('name', { ascending: true });

  if (error) throw error;
  return (data ?? []) as Interest[];
}

export async function createCustomInterest(
  name: string,
  userId: string,
  category = 'Community Proposed'
): Promise<Interest> {
  const supabase = getSupabaseClient();
  const cleanName = sanitizeUserText(name).slice(0, 50).trim();
  if (cleanName.length < 2) {
    throw new Error('Topic name must be at least 2 characters.');
  }

  const { data: existing } = await supabase
    .from('interests')
    .select('*')
    .ilike('name', cleanName)
    .maybeSingle();

  if (existing) {
    return existing as Interest;
  }

  const cleanCategory = sanitizeUserText(category).slice(0, 50).trim() || 'Community Proposed';
  const { data, error } = await supabase
    .from('interests')
    .insert({
      name: cleanName,
      category: cleanCategory,
      is_custom: true,
      created_by: userId,
    })
    .select('*')
    .single();

  if (error) throw error;
  return data as Interest;
}

export async function updateUserInterestsAndLanguages(
  userId: string,
  interestIds: string[],
  languages: PreferredLanguage[]
) {
  const supabase = getSupabaseClient();

  const uniqueInterestIds = Array.from(new Set(interestIds.filter(Boolean)));
  const uniqueLanguages = Array.from(new Set(languages.filter(Boolean)));

  const { error: delIntErr } = await supabase.from('user_interests').delete().eq('user_id', userId);
  if (delIntErr) throw delIntErr;
  if (uniqueInterestIds.length > 0) {
    const { error: intErr } = await supabase.from('user_interests').insert(
      uniqueInterestIds.map((interest_id) => ({ user_id: userId, interest_id }))
    );
    if (intErr) throw intErr;
  }

  const { error: delLangErr } = await supabase.from('user_languages').delete().eq('user_id', userId);
  if (delLangErr) throw delLangErr;
  if (uniqueLanguages.length > 0) {
    const { error: langErr } = await supabase.from('user_languages').insert(
      uniqueLanguages.map((language) => ({ user_id: userId, language }))
    );
    if (langErr) throw langErr;
  }
}

export async function updateProfile(
  userId: string,
  patch: Partial<
    Pick<
      Profile,
      | 'full_name'
      | 'username'
      | 'avatar_url'
      | 'bio'
      | 'conversation_topics'
      | 'city'
      | 'state'
      | 'country'
      | 'is_discoverable'
      | 'email_digest'
      | 'onboarding_completed'
      | 'account_status'
    >
  >
): Promise<Profile> {
  const supabase = getSupabaseClient();
  const sanitizedPatch = { ...patch };
  if (sanitizedPatch.full_name !== undefined) {
    sanitizedPatch.full_name = sanitizeUserText(sanitizedPatch.full_name);
  }
  if (sanitizedPatch.bio !== undefined) {
    sanitizedPatch.bio = sanitizeUserText(sanitizedPatch.bio);
  }
  if (sanitizedPatch.conversation_topics !== undefined) {
    sanitizedPatch.conversation_topics = sanitizeUserText(sanitizedPatch.conversation_topics);
  }

  const hasModeratedText =
    sanitizedPatch.full_name !== undefined ||
    sanitizedPatch.bio !== undefined ||
    sanitizedPatch.conversation_topics !== undefined;

  if (hasModeratedText) {
    const { data: fnData, error: fnErr } = await supabase.functions.invoke('moderate-text', {
      body: {
        action: 'update_profile',
        ...sanitizedPatch,
      },
    });
    if (!fnErr && fnData) {
      if (!fnData.ok) {
        throw new ModerationOutcomeError({
          status: fnData.status || 'rejected',
          targetType: 'profile',
          targetId: userId,
          reason: fnData.reason || fnData.error || 'Profile update blocked by safety moderation.',
        });
      }
      return fnData.profile as Profile;
    }

    const adultCheck = detectAdultLinkInText(
      [sanitizedPatch.full_name ?? '', sanitizedPatch.bio ?? '', sanitizedPatch.conversation_topics ?? ''].join('\n')
    );
    if (adultCheck.blocked) {
      throw new ModerationOutcomeError({
        status: 'rejected',
        targetType: 'profile',
        targetId: userId,
        reason: adultCheck.reason,
      });
    }
  }

  const { data, error } = await supabase
    .from('profiles')
    .update(sanitizedPatch)
    .eq('id', userId)
    .select('*')
    .single();

  if (error) throw error;
  return data as Profile;
}

export async function uploadAvatar(
  userId: string,
  file: File,
  onStageChange?: (stage: UploadStage) => void
): Promise<string> {
  const result = await uploadAndModerateMedia({
    userId,
    file,
    purpose: 'avatar',
    targetId: userId,
    onStageChange,
  });

  if (result.status === 'quarantined') {
    throw new ModerationOutcomeError({
      status: 'quarantined',
      submissionId: result.submissionId,
      targetType: 'media',
      targetId: result.submissionId,
      reason: result.reason,
    });
  }

  if (!result.publicUrl) {
    throw new Error('Avatar URL was not returned after safety approval.');
  }

  return result.publicUrl;
}

export async function listUserJoinedCommunities(userId: string): Promise<Community[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('community_members')
    .select('community:communities(*)')
    .eq('user_id', userId)
    .order('joined_at', { ascending: false });

  if (error) throw error;
  const rows = (data ?? []) as unknown as Array<{ community: Community | null }>;
  return rows
    .map((row) => row.community)
    .filter((c): c is Community => Boolean(c))
    .map((c) => ({ ...c, is_member: true }));
}

export async function listUserDiscussions(userId: string): Promise<Discussion[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('discussions')
    .select(
      '*, author:profiles!discussions_author_id_fkey(id, username, full_name, avatar_url), community:communities!discussions_community_id_fkey(id, name, slug, category)'
    )
    .eq('author_id', userId)
    .eq('is_removed', false)
    .order('created_at', { ascending: false })
    .limit(20);

  if (error) throw error;
  return ((data ?? []) as Discussion[]).map((d) => ({ ...d, has_reacted: false }));
}

export type MentionCandidate = Pick<Profile, 'id' | 'username' | 'full_name' | 'avatar_url'>;

export async function searchMentionCandidates(
  query: string,
  excludeUserId?: string,
  limit = 6
): Promise<MentionCandidate[]> {
  const supabase = getSupabaseClient();
  const clean = query.replace(/[^a-zA-Z0-9_\s]/g, '').trim();

  let req = supabase
    .from('profiles')
    .select('id, username, full_name, avatar_url')
    .eq('account_status', 'active')
    .order('username', { ascending: true })
    .limit(limit);

  if (excludeUserId) {
    req = req.neq('id', excludeUserId);
  }

  if (clean) {
    const pattern = `%${clean}%`;
    req = req.or(`username.ilike.${pattern},full_name.ilike.${pattern}`);
  }

  const { data, error } = await req;
  if (error) throw error;
  return (data ?? []) as MentionCandidate[];
}

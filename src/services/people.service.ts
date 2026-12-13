import { getSupabaseClient } from '../integrations/supabase/client';
import { Connection, PersonRecommendation } from '../types/database';

function extractTopicTokens(text: string): Set<string> {
  const cleaned = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .trim();
  if (!cleaned) return new Set();
  return new Set(cleaned.split(/\s+/).filter((token) => token.length >= 2));
}

function computeTopicSimilarity(a: string, b: string): number {
  const tokensA = extractTopicTokens(a);
  const tokensB = extractTopicTokens(b);
  if (tokensA.size === 0 || tokensB.size === 0) return 0;

  let overlap = 0;
  for (const token of tokensA) {
    if (tokensB.has(token)) overlap += 1;
  }
  const wordDice = (2 * overlap) / (tokensA.size + tokensB.size);

  // Also include character 3-gram Dice similarity for fuzzy phrasing matches.
  const trigrams = (input: string) => {
    const s = `  ${input.toLowerCase().trim()} `;
    const out = new Set<string>();
    for (let i = 0; i <= s.length - 3; i += 1) {
      out.add(s.slice(i, i + 3));
    }
    return out;
  };
  const triA = trigrams(a);
  const triB = trigrams(b);
  let triOverlap = 0;
  for (const t of triA) {
    if (triB.has(t)) triOverlap += 1;
  }
  const triDice = triA.size + triB.size > 0 ? (2 * triOverlap) / (triA.size + triB.size) : 0;

  return Math.max(wordDice, triDice);
}

export async function getPeopleRecommendations(
  userId: string,
  limit = 24
): Promise<PersonRecommendation[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('get_people_recommendations', {
    p_user_id: userId,
    p_limit: Math.max(limit, 50),
  });

  if (error) throw error;
  const candidates = (data ?? []) as PersonRecommendation[];
  if (candidates.length === 0) return [];

  const allUserIds = [userId, ...candidates.map((c) => c.id)];
  const [myProfileRes, interestRowsRes, myLangRowsRes] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, city, state, conversation_topics')
      .eq('id', userId)
      .maybeSingle(),
    supabase.from('user_interests').select('user_id').in('user_id', allUserIds),
    supabase.from('user_languages').select('language').eq('user_id', userId),
  ]);

  if (myProfileRes.error || interestRowsRes.error || myLangRowsRes.error) {
    return candidates.slice(0, limit);
  }

  const myProfile = myProfileRes.data;
  const myCity = (myProfile?.city ?? '').trim().toLowerCase();
  const myState = (myProfile?.state ?? '').trim().toLowerCase();
  const myTopics = (myProfile?.conversation_topics ?? '').trim();

  const interestCounts = new Map<string, number>();
  for (const row of interestRowsRes.data ?? []) {
    interestCounts.set(row.user_id, (interestCounts.get(row.user_id) ?? 0) + 1);
  }
  const myInterestCount = interestCounts.get(userId) ?? 0;
  const myLangSet = new Set((myLangRowsRes.data ?? []).map((r) => r.language));

  const rescored = candidates.map((person) => {
    const theirInterestCount = interestCounts.get(person.id) ?? 0;
    const theirTopics = (person.conversation_topics ?? '').trim();
    const theirCity = (person.city ?? '').trim().toLowerCase();
    const theirState = (person.state ?? '').trim().toLowerCase();
    const theirLangs = person.languages ?? [];

    let activeWeight = 0;
    let earnedScore = 0;

    // 60% shared interests (symmetric Dice overlap)
    if (myInterestCount > 0 || theirInterestCount > 0) {
      activeWeight += 60;
      if (myInterestCount > 0 && theirInterestCount > 0) {
        const dice = (2 * person.shared_interests_count) / (myInterestCount + theirInterestCount);
        earnedScore += dice * 60;
      }
    }

    // 25% conversation topics (active when both users provided topics)
    if (myTopics && theirTopics) {
      activeWeight += 25;
      earnedScore += computeTopicSimilarity(myTopics, theirTopics) * 25;
    }

    // 10% language compatibility (active when both users chose at least one language)
    if (myLangSet.size > 0 && theirLangs.length > 0) {
      activeWeight += 10;
      if (theirLangs.some((lang) => myLangSet.has(lang))) {
        earnedScore += 10;
      }
    }

    // 5% location relevance (active when both users provided city or state)
    if ((myCity || myState) && (theirCity || theirState)) {
      activeWeight += 5;
      if (myCity && theirCity && myCity === theirCity) {
        earnedScore += 5;
      } else if (myState && theirState && myState === theirState) {
        earnedScore += 3;
      }
    }

    const normalized =
      activeWeight > 0 ? Math.min(100, Math.max(0, Math.round((earnedScore / activeWeight) * 100))) : 0;

    return {
      ...person,
      match_percentage: normalized,
    };
  });

  rescored.sort((a, b) => {
    if (b.match_percentage !== a.match_percentage) return b.match_percentage - a.match_percentage;
    if (b.shared_interests_count !== a.shared_interests_count) {
      return b.shared_interests_count - a.shared_interests_count;
    }
    return a.full_name.localeCompare(b.full_name);
  });

  return rescored.slice(0, limit);
}

export async function listConnections(userId: string): Promise<Connection[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('connections')
    .select(
      '*, requester:profiles!connections_requester_id_fkey(*), addressee:profiles!connections_addressee_id_fkey(*)'
    )
    .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`)
    .order('updated_at', { ascending: false });

  if (error) throw error;
  return (data ?? []) as Connection[];
}

export type ConnectionRelationState =
  | 'none'
  | 'outgoing_pending'
  | 'incoming_pending'
  | 'accepted'
  | 'rejected';

export function getConnectionRelation(
  connections: Connection[],
  currentUserId: string | undefined,
  targetUserId: string
): { row: Connection | undefined; state: ConnectionRelationState } {
  if (!currentUserId || !targetUserId) {
    return { row: undefined, state: 'none' };
  }

  const matching = connections.filter(
    (c) =>
      (c.requester_id === currentUserId && c.addressee_id === targetUserId) ||
      (c.requester_id === targetUserId && c.addressee_id === currentUserId)
  );

  if (matching.length === 0) {
    return { row: undefined, state: 'none' };
  }

  const accepted = matching.find((c) => c.status === 'accepted');
  if (accepted) return { row: accepted, state: 'accepted' };

  const incoming = matching.find(
    (c) => c.status === 'pending' && c.addressee_id === currentUserId
  );
  if (incoming) return { row: incoming, state: 'incoming_pending' };

  const outgoing = matching.find(
    (c) => c.status === 'pending' && c.requester_id === currentUserId
  );
  if (outgoing) return { row: outgoing, state: 'outgoing_pending' };

  return { row: matching[0], state: 'rejected' };
}

export function formatConnectionError(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  if (err && typeof err === 'object' && 'message' in err && typeof err.message === 'string') {
    return err.message;
  }
  return 'Could not update connection right now. Please try again.';
}

export async function sendConnectionRequest(requesterId: string, addresseeId: string) {
  if (!requesterId || !addresseeId || requesterId === addresseeId) {
    throw new Error('Cannot send a connection request to yourself.');
  }

  const supabase = getSupabaseClient();
  const { data: existingRows, error: lookupError } = await supabase
    .from('connections')
    .select('*')
    .or(
      `and(requester_id.eq.${requesterId},addressee_id.eq.${addresseeId}),and(requester_id.eq.${addresseeId},addressee_id.eq.${requesterId})`
    );

  if (lookupError) throw lookupError;

  const rows = (existingRows ?? []) as Connection[];
  const accepted = rows.find((r) => r.status === 'accepted');
  if (accepted) return accepted;

  const outgoingPending = rows.find(
    (r) => r.requester_id === requesterId && r.status === 'pending'
  );
  if (outgoingPending) return outgoingPending;

  // If the other person already requested us, accept their request immediately.
  const incomingPending = rows.find(
    (r) => r.requester_id === addresseeId && r.addressee_id === requesterId && r.status === 'pending'
  );
  if (incomingPending) {
    return respondConnectionRequest(incomingPending.id, 'accepted');
  }

  // Clear previously declined rows before inserting a fresh pending request so notifications trigger.
  const rejectedRows = rows.filter((r) => r.status === 'rejected');
  if (rejectedRows.length > 0) {
    const { error: deleteError } = await supabase
      .from('connections')
      .delete()
      .in(
        'id',
        rejectedRows.map((r) => r.id)
      );
    if (deleteError) throw deleteError;
  }

  const { data, error } = await supabase
    .from('connections')
    .insert({ requester_id: requesterId, addressee_id: addresseeId, status: 'pending' })
    .select('*')
    .single();
  if (error) throw error;
  return data as Connection;
}

export async function respondConnectionRequest(
  connectionId: string,
  status: 'accepted' | 'rejected'
) {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('connections')
    .update({ status })
    .eq('id', connectionId)
    .select('*')
    .single();
  if (error) throw error;
  return data as Connection;
}

export async function removeConnection(connectionId: string) {
  const supabase = getSupabaseClient();
  const { error } = await supabase.from('connections').delete().eq('id', connectionId);
  if (error) throw error;
}

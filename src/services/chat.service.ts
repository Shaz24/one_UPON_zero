import { getSupabaseClient } from '../integrations/supabase/client';
import { detectAdultLinkInText } from '../lib/adultLinks';
import { sanitizeUserText } from '../lib/utils';
import { ChatMessage, Conversation } from '../types/database';

export async function listConversations(userId: string): Promise<Conversation[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('conversations')
    .select(
      '*, participant_one:profiles!conversations_participant_one_id_fkey(id, username, full_name, avatar_url, city, account_status), participant_two:profiles!conversations_participant_two_id_fkey(id, username, full_name, avatar_url, city, account_status)'
    )
    .or(`participant_one_id.eq.${userId},participant_two_id.eq.${userId}`)
    .eq('is_deleted', false)
    .order('last_message_at', { ascending: false, nullsFirst: false })
    .order('updated_at', { ascending: false });

  if (error) throw error;
  return (data ?? []) as Conversation[];
}

export async function getConversationById(conversationId: string): Promise<Conversation | null> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('conversations')
    .select(
      '*, participant_one:profiles!conversations_participant_one_id_fkey(id, username, full_name, avatar_url, city, account_status), participant_two:profiles!conversations_participant_two_id_fkey(id, username, full_name, avatar_url, city, account_status)'
    )
    .eq('id', conversationId)
    .maybeSingle();

  if (error) throw error;
  return (data as Conversation | null) ?? null;
}

export async function getOrCreateConversation(otherUserId: string): Promise<Conversation> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('get_or_create_conversation', {
    p_other_user_id: otherUserId,
  });

  if (error) throw error;
  return data as Conversation;
}

export async function listMessages(conversationId: string, limit = 80): Promise<ChatMessage[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('messages')
    .select(
      '*, sender:profiles!messages_sender_id_fkey(id, username, full_name, avatar_url)'
    )
    .eq('conversation_id', conversationId)
    .eq('is_deleted', false)
    .order('created_at', { ascending: true })
    .limit(limit);

  if (error) throw error;
  return (data ?? []) as ChatMessage[];
}

export async function sendMessage(params: {
  conversationId: string;
  senderId: string;
  content: string;
  replyToMessageId?: string | null;
}): Promise<ChatMessage> {
  const cleanContent = sanitizeUserText(params.content);
  if (!cleanContent) {
    throw new Error('Message cannot be empty.');
  }

  const adultLinkCheck = detectAdultLinkInText(cleanContent);
  if (adultLinkCheck.blocked) {
    throw new Error(adultLinkCheck.reason);
  }

  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('messages')
    .insert({
      conversation_id: params.conversationId,
      sender_id: params.senderId,
      content: cleanContent,
      reply_to_message_id: params.replyToMessageId ?? null,
    })
    .select('*, sender:profiles!messages_sender_id_fkey(id, username, full_name, avatar_url)')
    .single();

  if (error) throw error;
  return data as ChatMessage;
}

export async function softDeleteConversation(conversationId: string): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.rpc('soft_delete_conversation', {
    p_conversation_id: conversationId,
  });
  if (error) throw error;
}

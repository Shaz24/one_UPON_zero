import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { isSupabaseConfigured, supabase } from '../integrations/supabase/client';

export function useRealtimeSubscriptions(
  userId?: string,
  activeDiscussionId?: string,
  activeConversationId?: string
) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase || !userId) return;

    const channel = supabase
      .channel(`oneuponzero-realtime-${userId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'discussions' },
        () => {
          queryClient.invalidateQueries({ queryKey: ['discussions'] });
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'discussion_comments',
          ...(activeDiscussionId ? { filter: `discussion_id=eq.${activeDiscussionId}` } : {}),
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ['comments'] });
          queryClient.invalidateQueries({ queryKey: ['discussions'] });
          if (activeDiscussionId) {
            queryClient.invalidateQueries({ queryKey: ['discussion', activeDiscussionId] });
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${userId}`,
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ['notifications', userId] });
          queryClient.invalidateQueries({ queryKey: ['connections', userId] });
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'connections',
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ['connections', userId] });
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'conversations',
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ['conversations', userId] });
          if (activeConversationId) {
            queryClient.invalidateQueries({ queryKey: ['conversation', activeConversationId] });
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'messages',
          ...(activeConversationId ? { filter: `conversation_id=eq.${activeConversationId}` } : {}),
        },
        (payload) => {
          if (payload.eventType === 'INSERT' && activeConversationId) {
            const insertedId = (payload.new as { id?: string } | null)?.id;
            const cached = queryClient.getQueryData<Array<{ id: string }>>([
              'messages',
              activeConversationId,
            ]);
            if (insertedId && cached?.some((m) => m.id === insertedId)) {
              return;
            }
          }
          queryClient.invalidateQueries({ queryKey: ['conversations', userId] });
          if (activeConversationId) {
            queryClient.invalidateQueries({ queryKey: ['messages', activeConversationId] });
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'ai_conversation_settings',
          ...(activeConversationId ? { filter: `conversation_id=eq.${activeConversationId}` } : {}),
        },
        () => {
          if (activeConversationId) {
            queryClient.invalidateQueries({ queryKey: ['ai-settings', activeConversationId] });
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'ai_interventions',
          ...(activeConversationId ? { filter: `conversation_id=eq.${activeConversationId}` } : {}),
        },
        () => {
          if (activeConversationId) {
            queryClient.invalidateQueries({ queryKey: ['ai-interventions', activeConversationId] });
            queryClient.invalidateQueries({ queryKey: ['ai-usage', activeConversationId] });
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'ai_feedback',
          ...(activeConversationId ? { filter: `conversation_id=eq.${activeConversationId}` } : {}),
        },
        () => {
          if (activeConversationId) {
            queryClient.invalidateQueries({ queryKey: ['ai-interventions', activeConversationId] });
          }
        }
      )
      .subscribe();

    return () => {
      supabase?.removeChannel(channel);
    };
  }, [userId, activeDiscussionId, activeConversationId, queryClient]);
}

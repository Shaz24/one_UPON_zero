import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowLeft,
  MessageCircle,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { getSupabaseClient, isSupabaseConfigured } from '../../integrations/supabase/client';
import { useAuth } from '../../contexts/AuthContext';
import { useNotificationPopup } from '../../contexts/NotificationPopupContext';
import { AppShell } from '../../components/layout/AppShell';
import { AIBotAvatar } from '../../components/ai/AIBotAvatar';
import {
  AICompanionPanel,
  AICompanionTriggerButton,
} from '../../components/ai/AICompanionPanel';
import { AIInterventionCard } from '../../components/ai/AIInterventionCard';
import { BOT_EMOTION_LABELS, evaluateAICompanionStatus } from '../../lib/aiCompanion';
import { formatRelativeTime } from '../../lib/utils';
import {
  checkConversationRevival,
  deleteAIHistory,
  dismissAIIntervention,
  evaluateMessageForAI,
  getAISettings,
  getConversationUsageToday,
  listAIInterventions,
  listAISettingsByConversations,
  reportAIIntervention,
  requestAIIntervention,
  submitAIFeedback,
  updateAIConversationSettings,
} from '../../services/aiCompanion.service';
import {
  getConversationById,
  getOrCreateConversation,
  listConversations,
  listMessages,
  sendMessage,
  softDeleteConversation,
} from '../../services/chat.service';
import { listConnections } from '../../services/people.service';
import {
  Badge,
  Button,
  Card,
  Modal,
  PageHero,
  UserAvatar,
} from '../../components/ui/primitives';
import { LinkedText } from '../../components/ui/LinkedText';
import { MentionTextarea } from '../../components/ui/MentionTextarea';
import SlingButton from '../../components/ui/SlingButton';
import { AIIntervention, ChatMessage, Conversation } from '../../types/database';

type TimelineEntry =
  | { kind: 'message'; createdAt: string; item: ChatMessage }
  | { kind: 'ai'; createdAt: string; item: AIIntervention };

function formatDayLabel(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfTarget = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const diffDays = Math.round((startOfToday - startOfTarget) / 86_400_000);
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined });
}

const CHAT_STARTERS = [
  "What's something you changed your mind about recently?",
  'Any idea or book you could talk about for hours?',
  'What question has been on your mind this week?',
];

export function MessagesPage() {
  const { conversationId } = useParams<{ conversationId?: string }>();
  const { user, profile } = useAuth();
  const { pushPopup } = useNotificationPopup();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [aiPanelOpen, setAiPanelOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [sendError, setSendError] = useState<string | null>(null);
  const [aiBusyAction, setAiBusyAction] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [partnerTyping, setPartnerTyping] = useState(false);
  const [showJumpToLatest, setShowJumpToLatest] = useState(false);
  const [confirmDeleteConvOpen, setConfirmDeleteConvOpen] = useState(false);
  const timelineEndRef = useRef<HTMLDivElement | null>(null);
  const timelineScrollRef = useRef<HTMLDivElement | null>(null);
  const typingChannelRef = useRef<ReturnType<ReturnType<typeof getSupabaseClient>['channel']> | null>(null);
  const lastTypingEmitRef = useRef(0);
  const typingHideTimerRef = useRef<number | null>(null);
  const revivalCheckedForMsgRef = useRef<string | null>(null);

  const { data: conversations = [], isLoading: convsLoading } = useQuery({
    queryKey: ['conversations', user?.id],
    queryFn: () => listConversations(user!.id),
    enabled: Boolean(user?.id),
  });

  const { data: connections = [] } = useQuery({
    queryKey: ['connections', user?.id],
    queryFn: () => listConnections(user!.id),
    enabled: Boolean(user?.id),
  });

  const activeConversationId = conversationId;

  const { data: activeConversation } = useQuery({
    queryKey: ['conversation', activeConversationId],
    queryFn: () => getConversationById(activeConversationId!),
    enabled: Boolean(activeConversationId),
  });

  const { data: messages = [], isLoading: msgsLoading } = useQuery({
    queryKey: ['messages', activeConversationId],
    queryFn: () => listMessages(activeConversationId!),
    enabled: Boolean(activeConversationId),
  });

  const { data: aiSettings } = useQuery({
    queryKey: ['ai-settings', activeConversationId],
    queryFn: () => getAISettings(activeConversationId!),
    enabled: Boolean(activeConversationId),
  });

  const { data: aiInterventions = [] } = useQuery({
    queryKey: ['ai-interventions', activeConversationId],
    queryFn: () => listAIInterventions(activeConversationId!),
    enabled: Boolean(activeConversationId),
  });

  const conversationIds = useMemo(() => conversations.map((c) => c.id), [conversations]);

  const { data: aiSettingsMap = {} } = useQuery({
    queryKey: ['ai-settings-map', conversationIds.join(',')],
    queryFn: () => listAISettingsByConversations(conversationIds),
    enabled: Boolean(conversationIds.length > 0),
  });

  const { data: aiUsage } = useQuery({
    queryKey: ['ai-usage', activeConversationId],
    queryFn: () => getConversationUsageToday(activeConversationId!),
    enabled: Boolean(activeConversationId),
  });

  const activeStatus = useMemo(
    () => evaluateAICompanionStatus(aiSettings, user?.id),
    [aiSettings, user?.id]
  );

  const timeline = useMemo<TimelineEntry[]>(() => {
    const combined: TimelineEntry[] = [
      ...messages.map((m) => ({ kind: 'message' as const, createdAt: m.created_at, item: m })),
      ...aiInterventions.map((a) => ({ kind: 'ai' as const, createdAt: a.created_at, item: a })),
    ];
    combined.sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
    return combined;
  }, [messages, aiInterventions]);

  useEffect(() => {
    if (!showJumpToLatest) {
      timelineEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [timeline.length, showJumpToLatest]);

  // Realtime typing indicator via Supabase broadcast channel
  useEffect(() => {
    setPartnerTyping(false);
    if (!activeConversationId || !user?.id || !isSupabaseConfigured) {
      typingChannelRef.current = null;
      return undefined;
    }

    const supabase = getSupabaseClient();
    const channel = supabase
      .channel(`typing:${activeConversationId}`)
      .on('broadcast', { event: 'typing' }, ({ payload }) => {
        if (!payload || payload.userId === user.id) return;
        setPartnerTyping(true);
        if (typingHideTimerRef.current) window.clearTimeout(typingHideTimerRef.current);
        typingHideTimerRef.current = window.setTimeout(() => {
          setPartnerTyping(false);
        }, 2800);
      })
      .on('broadcast', { event: 'new_message' }, ({ payload }) => {
        const incoming = payload?.message as ChatMessage | undefined;
        if (!incoming || incoming.sender_id === user.id) return;
        setPartnerTyping(false);
        queryClient.setQueryData<ChatMessage[]>(['messages', activeConversationId], (current = []) => {
          if (current.some((m) => m.id === incoming.id)) return current;
          return [...current, incoming];
        });
        queryClient.setQueryData<Conversation[]>(['conversations', user.id], (current) => {
          if (!current) return current;
          return current.map((c) =>
            c.id === activeConversationId
              ? {
                  ...c,
                  last_message_at: incoming.created_at,
                  last_message_preview: incoming.content,
                  last_message_sender_id: incoming.sender_id,
                  message_count: (c.message_count ?? 0) + 1,
                }
              : c
          );
        });
      })
      .subscribe();

    typingChannelRef.current = channel;

    return () => {
      if (typingHideTimerRef.current) window.clearTimeout(typingHideTimerRef.current);
      typingChannelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [activeConversationId, user?.id, queryClient]);

  const emitTyping = () => {
    const channel = typingChannelRef.current;
    if (!channel || !user?.id) return;
    const now = Date.now();
    if (now - lastTypingEmitRef.current < 1400) return;
    lastTypingEmitRef.current = now;
    void channel.send({
      type: 'broadcast',
      event: 'typing',
      payload: { userId: user.id },
    });
  };

  const handleTimelineScroll = () => {
    const el = timelineScrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowJumpToLatest(distanceFromBottom > 120);
  };

  // Passive idle watcher for Conversation Revival (backend enforces all thresholds)
  useEffect(() => {
    if (!activeConversationId || !activeStatus.active || !aiSettings?.revival_enabled) return;
    const totalCount = activeConversation?.message_count ?? messages.length;
    if (totalCount < (aiSettings.revival_min_messages ?? 6)) return;
    const lastMessage = messages[messages.length - 1];
    const lastAt = activeConversation?.last_message_at ?? lastMessage?.created_at;
    if (!lastAt || !lastMessage) return;

    if (revivalCheckedForMsgRef.current === lastMessage.id) return;

    const idleThresholdMs = (aiSettings.revival_inactivity_minutes ?? 4) * 60_000;
    const elapsedMs = Date.now() - new Date(lastAt).getTime();
    const waitMs = Math.max(1500, idleThresholdMs - elapsedMs);

    const timer = window.setTimeout(async () => {
      revivalCheckedForMsgRef.current = lastMessage.id;
      const res = await checkConversationRevival(activeConversationId);
      if (res.intervened) {
        queryClient.invalidateQueries({ queryKey: ['ai-interventions', activeConversationId] });
        queryClient.invalidateQueries({ queryKey: ['ai-settings', activeConversationId] });
      }
    }, waitMs);

    return () => window.clearTimeout(timer);
  }, [
    activeConversationId,
    activeConversation?.last_message_at,
    activeConversation?.message_count,
    activeStatus.active,
    aiSettings?.revival_enabled,
    aiSettings?.revival_inactivity_minutes,
    aiSettings?.revival_min_messages,
    messages,
    queryClient,
  ]);

  const startConversationMutation = useMutation({
    mutationFn: (otherUserId: string) => getOrCreateConversation(otherUserId),
    onSuccess: (conv) => {
      queryClient.invalidateQueries({ queryKey: ['conversations', user?.id] });
      navigate(`/messages/${conv.id}`);
    },
    onError: (err) => {
      setSendError(err instanceof Error ? err.message : 'Unable to start conversation.');
    },
  });

  const sendMessageMutation = useMutation({
    mutationFn: async (text: string) => {
      if (!activeConversationId || !user?.id) throw new Error('Select a conversation first.');
      return sendMessage({
        conversationId: activeConversationId,
        senderId: user.id,
        content: text,
      });
    },
    onMutate: (text) => {
      setSendError(null);
      const targetConvId = activeConversationId;
      if (!targetConvId || !user?.id) return null;

      const tempId = `temp-${Date.now()}`;
      const nowIso = new Date().toISOString();
      const trimmed = text.trim();

      setDraft('');
      setShowJumpToLatest(false);

      const previousMessages =
        queryClient.getQueryData<ChatMessage[]>(['messages', targetConvId]) ?? [];
      const previousConversations = queryClient.getQueryData<Conversation[]>([
        'conversations',
        user.id,
      ]);

      const optimisticMessage: ChatMessage = {
        id: tempId,
        conversation_id: targetConvId,
        sender_id: user.id,
        content: trimmed,
        reply_to_message_id: null,
        is_deleted: false,
        created_at: nowIso,
        updated_at: nowIso,
        sender: profile
          ? {
              id: profile.id,
              username: profile.username,
              full_name: profile.full_name,
              avatar_url: profile.avatar_url,
            }
          : undefined,
      };

      // Update cache synchronously in the same frame so the message appears instantaneously
      queryClient.setQueryData<ChatMessage[]>(['messages', targetConvId], [
        ...previousMessages,
        optimisticMessage,
      ]);
      void queryClient.cancelQueries({ queryKey: ['messages', targetConvId] });

      if (previousConversations) {
        queryClient.setQueryData<Conversation[]>(
          ['conversations', user.id],
          previousConversations.map((c) =>
            c.id === targetConvId
              ? {
                  ...c,
                  last_message_at: nowIso,
                  last_message_preview: trimmed,
                  last_message_sender_id: user.id,
                  message_count: (c.message_count ?? 0) + 1,
                }
              : c
          )
        );
      }

      return { targetConvId, tempId, previousMessages, previousConversations };
    },
    onSuccess: (savedMessage, _text, context) => {
      const targetConvId = context?.targetConvId ?? savedMessage.conversation_id;
      queryClient.setQueryData<ChatMessage[]>(['messages', targetConvId], (current = []) => {
        const withoutTemp = current.filter((m) => m.id !== context?.tempId);
        if (withoutTemp.some((m) => m.id === savedMessage.id)) return withoutTemp;
        return [...withoutTemp, savedMessage];
      });

      // Broadcast saved message immediately so the receiver sees it in ~50-150ms without refetching
      const channel = typingChannelRef.current;
      if (channel && targetConvId === activeConversationId) {
        void channel.send({
          type: 'broadcast',
          event: 'new_message',
          payload: { message: savedMessage },
        });
      }

      // Run AI companion evaluation in the background so it never blocks message sending
      void evaluateMessageForAI(targetConvId)
        .then((evalRes) => {
          if (evalRes.intervened) {
            void queryClient.invalidateQueries({ queryKey: ['ai-interventions', targetConvId] });
            void queryClient.invalidateQueries({ queryKey: ['ai-settings', targetConvId] });
            void queryClient.invalidateQueries({ queryKey: ['ai-usage', targetConvId] });
          }
        })
        .catch(() => {
          // Non-fatal background check
        });
    },
    onError: (err, text, context) => {
      if (context?.targetConvId) {
        queryClient.setQueryData(['messages', context.targetConvId], context.previousMessages);
      }
      if (context?.previousConversations && user?.id) {
        queryClient.setQueryData(['conversations', user.id], context.previousConversations);
      }
      setDraft(text);
      setSendError(err instanceof Error ? err.message : 'Failed to send message.');
    },
  });

  const deleteConversationMutation = useMutation({
    mutationFn: (convId: string) => softDeleteConversation(convId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['conversations', user?.id] });
      navigate('/messages');
      pushPopup({
        label: 'CONVERSATION',
        title: 'Conversation removed from your inbox',
        tone: 'info',
      });
    },
  });

  const getPartner = (conv: Conversation) =>
    conv.participant_one_id === user?.id ? conv.participant_two : conv.participant_one;

  const activePartner = activeConversation ? getPartner(activeConversation) : undefined;

  const existingPartnerIds = useMemo(
    () =>
      new Set(
        conversations.map((c) =>
          c.participant_one_id === user?.id ? c.participant_two_id : c.participant_one_id
        )
      ),
    [conversations, user?.id]
  );

  const connectedWithoutChat = useMemo(() => {
    const byId = new Map<string, NonNullable<Conversation['participant_one']>>();
    for (const c of connections) {
      if (c.status !== 'accepted') continue;
      const other = c.requester_id === user?.id ? c.addressee : c.requester;
      if (!other || existingPartnerIds.has(other.id) || byId.has(other.id)) continue;
      byId.set(other.id, other);
    }
    return Array.from(byId.values());
  }, [connections, existingPartnerIds, user?.id]);

  const handleUpdateAISettings = async (updates: Parameters<typeof updateAIConversationSettings>[3]) => {
    if (!activeConversationId || !user?.id) return;
    setAiBusyAction('settings');
    setAiError(null);
    try {
      await updateAIConversationSettings(activeConversationId, user.id, aiSettings ?? null, updates);
      await queryClient.invalidateQueries({ queryKey: ['ai-settings', activeConversationId] });
      if (updates.consent === true) {
        pushPopup({ label: 'CONSENT', title: 'AI consent enabled for this chat', tone: 'success' });
      } else if (updates.consent === false) {
        pushPopup({ label: 'CONSENT', title: 'AI consent withdrawn', tone: 'info' });
      } else if (typeof updates.pause_minutes === 'number') {
        pushPopup({
          label: 'oneUPONzero AI',
          title: updates.pause_minutes > 0 ? 'AI paused for 30 minutes' : 'AI resumed',
          tone: 'info',
        });
      } else if (typeof updates.enabled === 'boolean') {
        pushPopup({
          label: 'oneUPONzero AI',
          title: updates.enabled ? 'AI companion enabled' : 'AI companion disabled',
          tone: 'info',
        });
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Could not update AI settings.');
    } finally {
      setAiBusyAction(null);
    }
  };

  const handleAskAI = async (params: {
    action: 'ask_ai' | 'another_perspective' | 'clarify' | 'fact_check';
    mode?: Parameters<typeof requestAIIntervention>[0]['mode'];
    promptFocus?: string;
  }) => {
    if (!activeConversationId) return;
    setAiBusyAction(params.action);
    setAiError(null);
    try {
      await requestAIIntervention({
        conversationId: activeConversationId,
        action: params.action,
        mode: params.mode,
        promptFocus: params.promptFocus,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['ai-interventions', activeConversationId] }),
        queryClient.invalidateQueries({ queryKey: ['ai-settings', activeConversationId] }),
        queryClient.invalidateQueries({ queryKey: ['ai-usage', activeConversationId] }),
      ]);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'oneUPONzero AI could not respond right now.');
    } finally {
      setAiBusyAction(null);
    }
  };

  const handleDeleteAIHistory = async () => {
    if (!activeConversationId) return;
    setAiBusyAction('delete');
    setAiError(null);
    try {
      await deleteAIHistory(activeConversationId);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['ai-interventions', activeConversationId] }),
        queryClient.invalidateQueries({ queryKey: ['ai-settings', activeConversationId] }),
      ]);
      pushPopup({
        label: 'PRIVACY',
        title: 'AI intervention history deleted',
        tone: 'info',
      });
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Could not delete AI history.');
    } finally {
      setAiBusyAction(null);
    }
  };

  return (
    <AppShell activeConversationId={activeConversationId}>
      <div className={activeConversationId && activeConversation ? 'hidden lg:block' : 'block'}>
        <PageHero
          eyebrow="PRIVATE CONVERSATIONS"
          icon={<MessageCircle className="w-3.5 h-3.5" />}
          title="Messages"
          description="Thoughtful 1-on-1 conversations with your connections, optionally joined by oneUPONzero AI when both participants consent."
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[290px_minmax(0,1fr)] gap-4 items-start">
        {/* Conversation List (hidden on mobile when an active chat is open) */}
        <Card
          className={`p-3.5 flex-col gap-3 ${
            activeConversationId && activeConversation ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <div className="flex items-center justify-between px-1">
            <h2 className="font-mono text-[10.5px] uppercase tracking-widest text-[var(--accent)]">
              Conversations ({conversations.length})
            </h2>
            <Link to="/people?tab=connected" className="text-[11.5px] text-[var(--ink-muted)] hover:text-[var(--accent)]">
              Connections
            </Link>
          </div>

          {convsLoading ? (
            <div className="flex flex-col gap-2 py-1" aria-label="Loading conversations">
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex items-center gap-2.5 p-2.5 rounded-xl bg-[var(--bg-elevated)]/60 animate-pulse">
                  <div className="w-8 h-8 rounded-full bg-[var(--bg-subtle)] shrink-0" />
                  <div className="flex-1 flex flex-col gap-1.5">
                    <div className="h-3 w-2/3 rounded bg-[var(--bg-subtle)]" />
                    <div className="h-2.5 w-4/5 rounded bg-[var(--bg-subtle)]" />
                  </div>
                </div>
              ))}
            </div>
          ) : conversations.length === 0 ? (
            <p className="text-[12.5px] text-[var(--ink-muted)] px-1 py-2">
              No active conversations yet. Start one with a connection below.
            </p>
          ) : (
            <div className="flex flex-col gap-1.5">
              {conversations.map((conv) => {
                const partner = getPartner(conv);
                const selected = conv.id === activeConversationId;
                const convAIStatus = evaluateAICompanionStatus(aiSettingsMap[conv.id], user?.id);
                const aiDotClass = convAIStatus.active
                  ? 'bg-emerald-500'
                  : convAIStatus.statusCode === 'awaiting_consent'
                  ? 'bg-amber-500'
                  : '';
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => navigate(`/messages/${conv.id}`)}
                    className={`w-full text-left p-2.5 rounded-xl border transition-all flex items-center gap-2.5 ${
                      selected
                        ? 'bg-[var(--accent-soft)] border-[var(--accent-border)]'
                        : 'bg-transparent border-transparent hover:bg-[var(--bg-elevated)]'
                    }`}
                  >
                    <UserAvatar
                      src={partner?.avatar_url}
                      name={partner?.full_name ?? 'Member'}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[13px] font-semibold text-[var(--ink-primary)] truncate inline-flex items-center gap-1.5">
                          <span className="truncate">{partner?.full_name ?? 'Curious Peer'}</span>
                          {aiDotClass && (
                            <span
                              title={`oneUPONzero AI: ${convAIStatus.label}`}
                              aria-label={`AI status: ${convAIStatus.label}`}
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${aiDotClass}`}
                            />
                          )}
                        </p>
                        {conv.last_message_at && (
                          <span className="font-mono text-[10px] text-[var(--ink-muted)] shrink-0">
                            {formatRelativeTime(conv.last_message_at)}
                          </span>
                        )}
                      </div>
                      <p className="text-[11.5px] text-[var(--ink-muted)] truncate">
                        {conv.last_message_preview || 'Start a conversation...'}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {connectedWithoutChat.length > 0 && (
            <div className="pt-2 border-t border-[var(--border-hairline)] flex flex-col gap-1.5">
              <p className="px-1 font-mono text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">
                Start chat with connection
              </p>
              {connectedWithoutChat.slice(0, 6).map((person) => (
                <button
                  key={person.id}
                  type="button"
                  disabled={startConversationMutation.isPending}
                  onClick={() => startConversationMutation.mutate(person.id)}
                  className="w-full text-left p-2 rounded-xl hover:bg-[var(--bg-elevated)] flex items-center justify-between gap-2 transition-colors"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <UserAvatar src={person.avatar_url} name={person.full_name} size="sm" />
                    <span className="text-[12.5px] font-medium text-[var(--ink-primary)] truncate">
                      {person.full_name}
                    </span>
                  </span>
                  <Badge variant="muted">Chat</Badge>
                </button>
              ))}
            </div>
          )}
        </Card>

        {/* Active Conversation Thread + oneUPONzero AI Companion */}
        {!activeConversationId || !activeConversation ? (
          <Card className="overflow-hidden hidden lg:block">
            <div
              aria-hidden="true"
              className="h-[2px] w-full bg-gradient-to-r from-[#FB7185] via-[#EF4444] to-[#991B1B]"
            />
            <div className="p-6 sm:p-8 flex flex-col items-center text-center gap-5">
              <AIBotAvatar emotion="happy" size="xl" />
              <div className="flex flex-col gap-1.5 max-w-lg">
                <span className="font-mono text-[10.5px] uppercase tracking-widest text-[var(--accent)]">
                  oneUPONzero AI · Your third perspective
                </span>
                <h3 className="font-display text-[20px] font-semibold text-[var(--ink-primary)]">
                  Select or start a conversation
                </h3>
                <p className="text-[13.5px] text-[var(--ink-muted)] leading-relaxed">
                  Connect with curious peers in People, then open a 1-on-1 chat. When both of you
                  give consent, oneUPONzero AI joins with live emotional states across 5 thoughtful modes.
                </p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 max-w-lg w-full">
                {(['happy', 'thoughtful', 'curious', 'concerned'] as const).map((em) => (
                  <div
                    key={em}
                    className="rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] p-2.5 flex flex-col items-center gap-1.5"
                  >
                    <AIBotAvatar emotion={em} size="sm" />
                    <span className="font-mono text-[10px] capitalize text-[var(--accent)] font-semibold">
                      {em}
                    </span>
                    <span className="text-[10.5px] text-[var(--ink-muted)] leading-tight">
                      {BOT_EMOTION_LABELS[em]}
                    </span>
                  </div>
                ))}
              </div>
              <Link to="/people">
                <Button size="sm">Discover people</Button>
              </Link>
            </div>
          </Card>
        ) : (
          <div className="flex flex-col gap-3">
            <Card className="overflow-visible flex flex-col">
              {/* Conversation Header with small AI icon beside header */}
              <header className="px-4 sm:px-5 py-3.5 border-b border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Link
                    to="/messages"
                    className="lg:hidden shrink-0 w-8 h-8 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-hairline)] flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink-primary)] transition-colors"
                    aria-label="All conversations"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </Link>
                  <Link
                    to={`/profile/${activePartner?.username ?? ''}`}
                    className="flex items-center gap-3 min-w-0 group"
                  >
                    <UserAvatar
                      src={activePartner?.avatar_url}
                      name={activePartner?.full_name ?? 'Member'}
                      size="md"
                    />
                    <div className="min-w-0">
                      <h2 className="font-display text-[15.5px] font-semibold text-[var(--ink-primary)] group-hover:text-[var(--accent)] truncate">
                        {activePartner?.full_name ?? 'Curious Peer'}
                      </h2>
                      <p className="font-mono text-[11px] text-[var(--ink-muted)] truncate">
                        @{activePartner?.username ?? 'member'}
                      </p>
                    </div>
                  </Link>
                </div>

                <div className="flex items-center gap-2">
                  <AICompanionTriggerButton
                    settings={aiSettings}
                    currentUserId={user?.id}
                    open={aiPanelOpen}
                    isBusy={aiBusyAction !== null && aiBusyAction !== 'settings'}
                    hasError={Boolean(aiError)}
                    onToggle={() => setAiPanelOpen((prev) => !prev)}
                  />
                  <button
                    type="button"
                    aria-label="Delete conversation"
                    title="Delete conversation"
                    onClick={() => setConfirmDeleteConvOpen(true)}
                    className="w-9 h-9 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-[var(--ink-muted)] hover:text-red-400 hover:border-red-400/40 flex items-center justify-center transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <Modal
                    open={confirmDeleteConvOpen}
                    onClose={() => setConfirmDeleteConvOpen(false)}
                    title="Delete conversation?"
                    subtitle={`This removes your chat thread with ${activePartner?.full_name ?? 'this peer'} from your inbox.`}
                  >
                    <div className="flex items-center justify-end gap-2.5">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setConfirmDeleteConvOpen(false)}
                      >
                        Cancel
                      </Button>
                      <Button
                        size="sm"
                        disabled={deleteConversationMutation.isPending}
                        onClick={() => {
                          setConfirmDeleteConvOpen(false);
                          deleteConversationMutation.mutate(activeConversation.id);
                        }}
                      >
                        {deleteConversationMutation.isPending ? 'Deleting...' : 'Delete chat'}
                      </Button>
                    </div>
                  </Modal>
                </div>
              </header>

              {/* Visible AI Participation Indicator Banner */}
              {activeStatus.active ? (
                <div className="px-4 py-2 bg-[var(--accent-soft)] border-b border-[var(--accent-border)] flex flex-wrap items-center justify-between gap-2 text-[12px] text-[var(--ink-primary)]">
                  <span className="inline-flex items-center gap-2">
                    <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
                    <span>
                      <strong>oneUPONzero AI</strong> is active as a third perspective · Both
                      participants consented
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setAiPanelOpen(true)}
                    className="font-mono text-[11px] text-[var(--accent)] hover:underline font-medium"
                  >
                    Manage AI controls
                  </button>
                </div>
              ) : activeStatus.partnerConsent && !activeStatus.myConsent ? (
                <div className="px-4 py-2 bg-amber-500/10 border-b border-amber-500/25 flex flex-wrap items-center justify-between gap-2 text-[12px] text-amber-700 dark:text-amber-200">
                  <span className="inline-flex items-center gap-2">
                    <AIBotAvatar emotion="thoughtful" size="xs" className="w-6 h-6 rounded-lg" />
                    <span>
                      {activePartner?.full_name ?? 'Your partner'} consented to{' '}
                      <strong>oneUPONzero AI</strong>. Open AI controls to consent or keep AI off.
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setAiPanelOpen(true)}
                    className="font-mono text-[11px] text-[var(--accent)] hover:underline font-medium"
                  >
                    Review consent
                  </button>
                </div>
              ) : !aiPanelOpen ? (
                <div className="px-4 py-2 bg-[var(--bg-elevated)]/70 border-b border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-2 text-[12px] text-[var(--ink-secondary)]">
                  <span className="inline-flex items-center gap-2">
                    <AIBotAvatar
                      emotion={
                        activeStatus.statusCode === 'paused' ||
                        activeStatus.statusCode === 'disabled'
                          ? 'concerned'
                          : 'thoughtful'
                      }
                      size="xs"
                      className="w-6 h-6 rounded-lg"
                    />
                    <span>
                      <strong className="text-[var(--ink-primary)]">oneUPONzero AI</strong> ·{' '}
                      {activeStatus.label}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setAiPanelOpen(true)}
                    className="font-mono text-[11px] text-[var(--accent)] hover:underline font-medium"
                  >
                    Open AI controls
                  </button>
                </div>
              ) : null}

              {/* Expandable AI Companion Settings & Controls Panel */}
              {aiPanelOpen && user?.id && (
                <div className="p-3 sm:p-4 border-b border-[var(--border-hairline)] bg-[var(--bg-elevated)]/40">
                  <AICompanionPanel
                    open={aiPanelOpen}
                    onClose={() => setAiPanelOpen(false)}
                    settings={aiSettings}
                    usage={aiUsage}
                    currentUserId={user.id}
                    partnerName={activePartner?.full_name ?? 'your partner'}
                    busyAction={aiBusyAction}
                    errorMessage={aiError}
                    onUpdateSettings={handleUpdateAISettings}
                    onAskAI={handleAskAI}
                    onDeleteHistory={handleDeleteAIHistory}
                  />
                </div>
              )}

              {/* Chat + AI Intervention Timeline */}
              <div className="relative">
                <div
                  ref={timelineScrollRef}
                  onScroll={handleTimelineScroll}
                  className="p-3.5 sm:p-5 flex flex-col gap-3.5 min-h-[280px] sm:min-h-[360px] max-h-[55dvh] sm:max-h-[60vh] overflow-y-auto overscroll-contain"
                >
                  {msgsLoading ? (
                    <div className="flex flex-col gap-3 py-2" aria-label="Loading messages">
                      {[false, true, false].map((mine, i) => (
                        <div
                          key={i}
                          className={`flex ${mine ? 'justify-end' : 'justify-start'}`}
                        >
                          <div
                            className={`h-12 rounded-2xl bg-[var(--bg-elevated)] animate-pulse ${
                              mine ? 'w-2/5' : 'w-3/5'
                            }`}
                          />
                        </div>
                      ))}
                    </div>
                  ) : timeline.length === 0 ? (
                  <div className="my-auto text-center py-8 sm:py-10 flex flex-col items-center gap-3">
                    <Sparkles className="w-6 h-6 text-[var(--accent)]" />
                    <p className="text-[14px] font-medium text-[var(--ink-primary)]">
                      Start your conversation with {activePartner?.full_name ?? 'your peer'}
                    </p>
                    <p className="text-[12.5px] text-[var(--ink-muted)] max-w-md">
                      Exchange ideas naturally. Whenever both of you opt in, oneUPONzero AI can
                      join as a transparent third perspective.
                    </p>
                    <div className="flex flex-wrap justify-center gap-2 pt-1 max-w-lg">
                      {CHAT_STARTERS.map((starter) => (
                        <button
                          key={starter}
                          type="button"
                          onClick={() => setDraft(starter)}
                          className="px-3 py-1.5 rounded-full text-[12px] bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:border-[var(--accent-border)] hover:text-[var(--ink-primary)] transition-colors"
                        >
                          {starter}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  timeline.map((entry, idx) => {
                    const currentDay = new Date(entry.createdAt).toDateString();
                    const prevDay =
                      idx > 0 ? new Date(timeline[idx - 1].createdAt).toDateString() : null;
                    const showDayDivider = currentDay !== prevDay;
                    const dayDividerNode = showDayDivider ? (
                      <div className="flex items-center gap-3 my-1">
                        <span className="h-px flex-1 bg-[var(--border-hairline)]" />
                        <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">
                          {formatDayLabel(entry.createdAt)}
                        </span>
                        <span className="h-px flex-1 bg-[var(--border-hairline)]" />
                      </div>
                    ) : null;

                    if (entry.kind === 'ai' && user?.id) {
                      return (
                        <div key={`ai-${entry.item.id}`} className="flex flex-col gap-2">
                          {dayDividerNode}
                          <AIInterventionCard
                            intervention={entry.item}
                            currentUserId={user.id}
                          onUseSuggestedQuestion={(q) => setDraft(q)}
                          onFollowUp={(action, focus) =>
                            handleAskAI({
                              action,
                              mode:
                                action === 'fact_check'
                                  ? 'fact_explorer'
                                  : action === 'another_perspective'
                                  ? 'devils_advocate'
                                  : 'perspective_bridge',
                              promptFocus: focus,
                            })
                          }
                          onFeedback={async (rating) => {
                            await submitAIFeedback({
                              conversationId: activeConversation.id,
                              interventionId: entry.item.id,
                              userId: user.id,
                              rating,
                            });
                            queryClient.invalidateQueries({
                              queryKey: ['ai-interventions', activeConversation.id],
                            });
                          }}
                          onDismiss={async () => {
                            await dismissAIIntervention(
                              activeConversation.id,
                              entry.item.id,
                              user.id
                            );
                            queryClient.invalidateQueries({
                              queryKey: ['ai-interventions', activeConversation.id],
                            });
                          }}
                          onReport={async (reason) => {
                            await reportAIIntervention(
                              activeConversation.id,
                              entry.item.id,
                              user.id,
                              reason
                            );
                            pushPopup({
                              label: 'REPORTED',
                              title: 'AI response reported for review',
                              tone: 'info',
                            });
                          }}
                        />
                        </div>
                      );
                    }

                    const msg = entry.item as ChatMessage;
                    const isMine = msg.sender_id === user?.id;
                    return (
                      <div key={`msg-${msg.id}`} className="flex flex-col gap-2">
                        {dayDividerNode}
                        <div
                          className={`flex items-end gap-2.5 ${
                            isMine ? 'justify-end' : 'justify-start'
                          }`}
                        >
                        {!isMine && (
                          <UserAvatar
                            src={msg.sender?.avatar_url ?? activePartner?.avatar_url}
                            name={msg.sender?.full_name ?? activePartner?.full_name ?? 'Member'}
                            size="sm"
                          />
                        )}
                        <div
                          className={`max-w-[85%] sm:max-w-[78%] rounded-2xl px-3.5 sm:px-4 py-2 sm:py-2.5 border ${
                            isMine
                              ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--ink-primary)]'
                              : 'bg-[var(--bg-elevated)] border-[var(--border-hairline)] text-[var(--ink-primary)]'
                          }`}
                        >
                          <p className="text-[13.5px] leading-relaxed whitespace-pre-wrap break-words">
                            <LinkedText text={msg.content} />
                          </p>
                          <p className="font-mono text-[10px] text-[var(--ink-muted)] mt-1">
                            {isMine ? 'You' : msg.sender?.full_name ?? activePartner?.full_name} ·{' '}
                            {msg.id.startsWith('temp-')
                              ? 'Sending...'
                              : formatRelativeTime(msg.created_at)}
                          </p>
                        </div>
                        </div>
                      </div>
                    );
                  })
                )}
                {partnerTyping && (
                  <div className="flex items-center gap-2 text-[12px] text-[var(--ink-muted)] px-1">
                    <span className="inline-flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-bounce" />
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-bounce [animation-delay:120ms]" />
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] animate-bounce [animation-delay:240ms]" />
                    </span>
                    <span>{activePartner?.full_name ?? 'Partner'} is typing...</span>
                  </div>
                )}
                <div ref={timelineEndRef} />
                </div>

                {showJumpToLatest && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowJumpToLatest(false);
                      timelineEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
                    }}
                    aria-label="Jump to latest messages"
                    className="absolute bottom-3 left-1/2 -translate-x-1/2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--bg-card)] border border-[var(--accent-border)] text-[var(--ink-primary)] text-[11.5px] font-medium shadow-md hover:border-[var(--accent)] transition-colors"
                  >
                    <ArrowDown className="w-3.5 h-3.5 text-[var(--accent)]" />
                    <span>Latest</span>
                  </button>
                )}
              </div>

              {/* Message Composer */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!draft.trim() || sendMessageMutation.isPending) return;
                  sendMessageMutation.mutate(draft);
                }}
                className="p-3.5 sm:p-4 border-t border-[var(--border-hairline)] bg-[var(--bg-elevated)]/60 flex flex-col gap-2"
              >
                {sendError && (
                  <p className="text-[12px] text-red-400 px-1">{sendError}</p>
                )}
                <div className="flex items-end gap-2.5">
                  <MentionTextarea
                    rows={2}
                    value={draft}
                    onValueChange={(next) => {
                      setDraft(next);
                      if (next.trim()) emitTyping();
                    }}
                    priorityUsers={[activePartner]}
                    menuPlacement="top"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        if (draft.trim() && !sendMessageMutation.isPending) {
                          sendMessageMutation.mutate(draft);
                        }
                      }
                    }}
                    placeholder="Write a thoughtful message... (type @ to mention, Enter to send)"
                    className="editorial-input flex-1 p-3 text-[13.5px] resize-none"
                    wrapperClassName="flex-1"
                  />
                  <SlingButton
                    size={46}
                    armAt={40}
                    maxPull={130}
                    disabled={!draft.trim() || sendMessageMutation.isPending}
                    ariaLabel={sendMessageMutation.isPending ? 'Sending message' : 'Send message'}
                    onSend={() => {
                      if (draft.trim() && !sendMessageMutation.isPending) {
                        sendMessageMutation.mutate(draft);
                      }
                    }}
                  />
                </div>
              </form>
            </Card>
          </div>
        )}
      </div>
    </AppShell>
  );
}

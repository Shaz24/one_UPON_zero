-- ============================================================================
-- oneUPONzero: Direct Conversations & oneUPONzero AI Conversation Companion
-- ============================================================================

-- 1. Direct 1-on-1 Conversations (canonical pair per two active unblocked users)
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  participant_one_id uuid not null references public.profiles(id) on delete cascade,
  participant_two_id uuid not null references public.profiles(id) on delete cascade,
  created_by uuid not null references public.profiles(id) on delete cascade,
  message_count integer not null default 0,
  last_message_at timestamptz,
  last_message_sender_id uuid references public.profiles(id) on delete set null,
  last_message_preview text not null default '',
  deleted_for_participant_one_at timestamptz,
  deleted_for_participant_two_at timestamptz,
  is_deleted boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint conversations_no_self check (participant_one_id <> participant_two_id)
);

create unique index if not exists idx_conversations_canonical_pair
  on public.conversations (
    least(participant_one_id, participant_two_id),
    greatest(participant_one_id, participant_two_id)
  );

create index if not exists idx_conversations_p1 on public.conversations(participant_one_id, last_message_at desc nulls last);
create index if not exists idx_conversations_p2 on public.conversations(participant_two_id, last_message_at desc nulls last);
create index if not exists idx_conversations_activity on public.conversations(is_deleted, last_message_at desc) where is_deleted = false;

drop trigger if exists trg_conversations_updated_at on public.conversations;
create trigger trg_conversations_updated_at
  before update on public.conversations
  for each row execute function public.set_updated_at();

-- 2. Direct Messages (strictly human-authored messages; AI never writes here)
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  content text not null check (char_length(trim(content)) between 1 and 4000),
  reply_to_message_id uuid references public.messages(id) on delete set null,
  is_deleted boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_messages_conversation_created
  on public.messages(conversation_id, created_at asc);

drop trigger if exists trg_messages_updated_at on public.messages;
create trigger trg_messages_updated_at
  before update on public.messages
  for each row execute function public.set_updated_at();

-- 3. AI Conversation Settings (per-conversation, individual consent & mode controls)
create table if not exists public.ai_conversation_settings (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid unique not null references public.conversations(id) on delete cascade,
  participant_one_id uuid not null references public.profiles(id) on delete cascade,
  participant_two_id uuid not null references public.profiles(id) on delete cascade,
  participant_one_consent boolean not null default false,
  participant_one_consent_at timestamptz,
  participant_two_consent boolean not null default false,
  participant_two_consent_at timestamptz,
  participant_one_enabled boolean not null default true,
  participant_two_enabled boolean not null default true,
  paused_until timestamptz,
  paused_by uuid references public.profiles(id) on delete set null,
  revival_enabled boolean not null default true,
  perspective_bridge_enabled boolean not null default true,
  devils_advocate_enabled boolean not null default true,
  knowledge_connector_enabled boolean not null default true,
  fact_explorer_enabled boolean not null default true,
  revival_inactivity_minutes integer not null default 4 check (revival_inactivity_minutes between 1 and 1440),
  revival_min_messages integer not null default 6 check (revival_min_messages between 2 and 100),
  cooldown_seconds integer not null default 180 check (cooldown_seconds between 30 and 3600),
  history_window_size integer not null default 12 check (history_window_size between 4 and 30),
  retention_days integer not null default 30 check (retention_days between 1 and 365),
  active_lock_until timestamptz,
  last_intervention_at timestamptz,
  last_analyzed_message_id uuid references public.messages(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_ai_settings_conv on public.ai_conversation_settings(conversation_id);

drop trigger if exists trg_ai_settings_updated_at on public.ai_conversation_settings;
create trigger trg_ai_settings_updated_at
  before update on public.ai_conversation_settings
  for each row execute function public.set_updated_at();

-- 4. AI Interventions (explicitly separated from human messages)
create table if not exists public.ai_interventions (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  triggered_by_user_id uuid references public.profiles(id) on delete set null,
  trigger_source text not null check (
    trigger_source in (
      'message_rule',
      'inactivity_cron',
      'explicit_request',
      'another_perspective',
      'clarification',
      'fact_check'
    )
  ),
  mode text not null check (
    mode in (
      'conversation_revival',
      'perspective_bridge',
      'devils_advocate',
      'knowledge_connector',
      'fact_explorer'
    )
  ),
  confidence double precision not null check (confidence >= 0 and confidence <= 1),
  topic text not null default '',
  summary text not null default '',
  perspectives jsonb not null default '[]'::jsonb,
  message text not null check (char_length(trim(message)) >= 1),
  suggested_question text not null default '',
  sources_needed boolean not null default false,
  structured_payload jsonb not null default '{}'::jsonb,
  context_fingerprint text not null default '',
  last_message_id uuid references public.messages(id) on delete set null,
  is_dismissed boolean not null default false,
  dismissed_by uuid references public.profiles(id) on delete set null,
  dismissed_at timestamptz,
  is_reported boolean not null default false,
  expires_at timestamptz not null default (timezone('utc', now()) + interval '30 days'),
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_ai_interventions_conv_created
  on public.ai_interventions(conversation_id, created_at asc);
create index if not exists idx_ai_interventions_fingerprint
  on public.ai_interventions(conversation_id, context_fingerprint, created_at desc);
create index if not exists idx_ai_interventions_expires
  on public.ai_interventions(expires_at);

-- 5. AI Conversation Events (non-sensitive activity & audit telemetry)
create table if not exists public.ai_conversation_events (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  actor_user_id uuid references public.profiles(id) on delete set null,
  event_type text not null check (
    event_type in (
      'message_activity',
      'rule_evaluated',
      'consent_granted',
      'consent_withdrawn',
      'ai_toggled',
      'ai_paused',
      'intervention_triggered',
      'intervention_skipped',
      'intervention_dismissed',
      'intervention_reported',
      'history_deleted',
      'api_error',
      'rate_limited'
    )
  ),
  mode text,
  reason_code text not null default '',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_ai_events_conv_created
  on public.ai_conversation_events(conversation_id, created_at desc);

-- 6. AI Feedback
create table if not exists public.ai_feedback (
  id uuid primary key default gen_random_uuid(),
  intervention_id uuid not null references public.ai_interventions(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  rating text not null check (rating in ('helpful', 'not_helpful')),
  reason text not null default '' check (char_length(reason) <= 500),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint ai_feedback_unique_user_intervention unique (intervention_id, user_id)
);

create index if not exists idx_ai_feedback_conv on public.ai_feedback(conversation_id, created_at desc);

drop trigger if exists trg_ai_feedback_updated_at on public.ai_feedback;
create trigger trg_ai_feedback_updated_at
  before update on public.ai_feedback
  for each row execute function public.set_updated_at();

-- 7. AI Usage Limits (daily user & conversation quotas + cooldown tracking)
create table if not exists public.ai_usage_limits (
  id uuid primary key default gen_random_uuid(),
  scope_type text not null check (scope_type in ('user', 'conversation')),
  scope_id uuid not null,
  window_date date not null default (timezone('utc', now())::date),
  requests_count integer not null default 0 check (requests_count >= 0),
  interventions_count integer not null default 0 check (interventions_count >= 0),
  tokens_used integer not null default 0 check (tokens_used >= 0),
  last_request_at timestamptz,
  cooldown_until timestamptz,
  updated_at timestamptz not null default timezone('utc', now()),
  constraint ai_usage_limits_unique_scope_day unique (scope_type, scope_id, window_date)
);

create index if not exists idx_ai_usage_limits_lookup
  on public.ai_usage_limits(scope_type, scope_id, window_date);

-- Extend reports & notifications constraints cleanly
alter table public.reports drop constraint if exists reports_target_type_check;
alter table public.reports
  add constraint reports_target_type_check
  check (target_type in ('user', 'discussion', 'comment', 'community', 'ai_intervention'));

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications
  add constraint notifications_type_check
  check (
    type in (
      'connection_request',
      'connection_accepted',
      'discussion_reply',
      'comment_reply',
      'mention',
      'community_announcement',
      'direct_message',
      'ai_intervention'
    )
  );

-- ============================================================================
-- Helper Security Functions
-- ============================================================================

create or replace function public.is_conversation_participant(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.conversations c
    where c.id = p_conversation_id
      and c.is_deleted = false
      and (c.participant_one_id = auth.uid() or c.participant_two_id = auth.uid())
      and not (
        (c.participant_one_id = auth.uid() and c.deleted_for_participant_one_at is not null)
        or (c.participant_two_id = auth.uid() and c.deleted_for_participant_two_at is not null)
      )
      and not public.is_blocked_between(c.participant_one_id, c.participant_two_id)
  );
$$;

create or replace function public.is_ai_companion_active(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.conversations c
    join public.ai_conversation_settings s on s.conversation_id = c.id
    join public.profiles p1 on p1.id = c.participant_one_id
    join public.profiles p2 on p2.id = c.participant_two_id
    where c.id = p_conversation_id
      and c.is_deleted = false
      and c.deleted_for_participant_one_at is null
      and c.deleted_for_participant_two_at is null
      and p1.account_status = 'active'
      and p2.account_status = 'active'
      and not public.is_blocked_between(c.participant_one_id, c.participant_two_id)
      and s.participant_one_consent = true
      and s.participant_two_consent = true
      and s.participant_one_enabled = true
      and s.participant_two_enabled = true
      and (s.paused_until is null or s.paused_until <= timezone('utc', now()))
  );
$$;

-- Guard human message inserts against blocked users, deleted threads, or non-participants
create or replace function public.guard_message_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  conv public.conversations%rowtype;
  sender_status text;
begin
  select * into conv from public.conversations where id = new.conversation_id;
  if not found or conv.is_deleted then
    raise exception 'Conversation does not exist or has been deleted.';
  end if;

  if new.sender_id <> conv.participant_one_id and new.sender_id <> conv.participant_two_id then
    raise exception 'Only conversation participants can send messages.';
  end if;

  select account_status into sender_status from public.profiles where id = new.sender_id;
  if coalesce(sender_status, '') <> 'active' then
    raise exception 'Inactive accounts cannot send messages.';
  end if;

  if public.is_blocked_between(conv.participant_one_id, conv.participant_two_id) then
    raise exception 'Messaging is unavailable because a block exists between participants.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_message_insert on public.messages;
create trigger trg_guard_message_insert
  before insert on public.messages
  for each row execute function public.guard_message_insert();

-- Update conversation activity and log lightweight non-sensitive activity event
create or replace function public.sync_conversation_on_message()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.conversations
  set
    message_count = message_count + 1,
    last_message_at = new.created_at,
    last_message_sender_id = new.sender_id,
    last_message_preview = left(trim(new.content), 140),
    deleted_for_participant_one_at = null,
    deleted_for_participant_two_at = null,
    updated_at = timezone('utc', now())
  where id = new.conversation_id;

  insert into public.ai_conversation_events (
    conversation_id,
    actor_user_id,
    event_type,
    reason_code,
    metadata
  )
  values (
    new.conversation_id,
    new.sender_id,
    'message_activity',
    'human_message_saved',
    jsonb_build_object(
      'message_id', new.id,
      'char_length', char_length(new.content)
    )
  );

  return new;
end;
$$;

drop trigger if exists trg_sync_conversation_on_message on public.messages;
create trigger trg_sync_conversation_on_message
  after insert on public.messages
  for each row execute function public.sync_conversation_on_message();

-- RPC: Get or create canonical 1:1 conversation (requires accepted connection & no blocks)
create or replace function public.get_or_create_conversation(p_other_user_id uuid)
returns public.conversations
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_p1 uuid;
  v_p2 uuid;
  v_conv public.conversations%rowtype;
  v_other_status text;
  v_my_status text;
  v_connected boolean;
begin
  if v_me is null then
    raise exception 'Authentication required.';
  end if;

  if p_other_user_id is null or p_other_user_id = v_me then
    raise exception 'Cannot start a conversation with yourself.';
  end if;

  select account_status into v_my_status from public.profiles where id = v_me;
  select account_status into v_other_status from public.profiles where id = p_other_user_id;

  if coalesce(v_my_status, '') <> 'active' or coalesce(v_other_status, '') <> 'active' then
    raise exception 'Both participants must have active accounts.';
  end if;

  if public.is_blocked_between(v_me, p_other_user_id) then
    raise exception 'Cannot start a conversation with a blocked user.';
  end if;

  select exists (
    select 1 from public.connections c
    where c.status = 'accepted'
      and (
        (c.requester_id = v_me and c.addressee_id = p_other_user_id)
        or (c.requester_id = p_other_user_id and c.addressee_id = v_me)
      )
  ) into v_connected;

  if not v_connected then
    raise exception 'Connect with this person first before starting a private conversation.';
  end if;

  v_p1 := least(v_me, p_other_user_id);
  v_p2 := greatest(v_me, p_other_user_id);

  select * into v_conv
  from public.conversations
  where least(participant_one_id, participant_two_id) = v_p1
    and greatest(participant_one_id, participant_two_id) = v_p2
  limit 1;

  if not found then
    insert into public.conversations (participant_one_id, participant_two_id, created_by)
    values (v_p1, v_p2, v_me)
    returning * into v_conv;
  elsif v_conv.is_deleted then
    update public.conversations
    set
      is_deleted = false,
      deleted_for_participant_one_at = null,
      deleted_for_participant_two_at = null,
      updated_at = timezone('utc', now())
    where id = v_conv.id
    returning * into v_conv;
  else
    -- Restore visibility for the participant reopening the thread
    update public.conversations
    set
      deleted_for_participant_one_at = case when participant_one_id = v_me then null else deleted_for_participant_one_at end,
      deleted_for_participant_two_at = case when participant_two_id = v_me then null else deleted_for_participant_two_at end
    where id = v_conv.id
    returning * into v_conv;
  end if;

  insert into public.ai_conversation_settings (
    conversation_id,
    participant_one_id,
    participant_two_id
  )
  values (v_conv.id, v_p1, v_p2)
  on conflict (conversation_id) do nothing;

  return v_conv;
end;
$$;

-- RPC: Atomic concurrency lock to prevent simultaneous interventions
create or replace function public.acquire_ai_intervention_lock(
  p_conversation_id uuid,
  p_lock_seconds integer default 30
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := timezone('utc', now());
  v_updated uuid;
begin
  update public.ai_conversation_settings
  set active_lock_until = v_now + make_interval(secs => greatest(5, least(p_lock_seconds, 120)))
  where conversation_id = p_conversation_id
    and (active_lock_until is null or active_lock_until <= v_now)
  returning id into v_updated;

  return v_updated is not null;
end;
$$;

-- RPC: Delete AI interventions and scrub event metadata for privacy/retention
create or replace function public.delete_ai_history_for_conversation(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
begin
  if v_me is null or not public.is_conversation_participant(p_conversation_id) then
    raise exception 'Only active conversation participants can delete AI history.';
  end if;

  delete from public.ai_feedback where conversation_id = p_conversation_id;
  delete from public.ai_interventions where conversation_id = p_conversation_id;

  update public.ai_conversation_events
  set metadata = '{}'::jsonb
  where conversation_id = p_conversation_id;

  update public.ai_conversation_settings
  set
    last_intervention_at = null,
    last_analyzed_message_id = null,
    active_lock_until = null
  where conversation_id = p_conversation_id;

  insert into public.ai_conversation_events (
    conversation_id,
    actor_user_id,
    event_type,
    reason_code
  )
  values (
    p_conversation_id,
    v_me,
    'history_deleted',
    'participant_deleted_ai_history'
  );
end;
$$;

-- RPC: Soft-delete conversation (and wipe AI interventions if both participants delete)
create or replace function public.soft_delete_conversation(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_conv public.conversations%rowtype;
  v_now timestamptz := timezone('utc', now());
begin
  if v_me is null then
    raise exception 'Authentication required.';
  end if;

  select * into v_conv from public.conversations where id = p_conversation_id;
  if not found or (v_conv.participant_one_id <> v_me and v_conv.participant_two_id <> v_me) then
    raise exception 'Conversation access denied.';
  end if;

  update public.conversations
  set
    deleted_for_participant_one_at = case when participant_one_id = v_me then v_now else deleted_for_participant_one_at end,
    deleted_for_participant_two_at = case when participant_two_id = v_me then v_now else deleted_for_participant_two_at end
  where id = p_conversation_id
  returning * into v_conv;

  -- Withdraw caller AI consent automatically when deleting conversation
  update public.ai_conversation_settings
  set
    participant_one_consent = case when participant_one_id = v_me then false else participant_one_consent end,
    participant_two_consent = case when participant_two_id = v_me then false else participant_two_consent end
  where conversation_id = p_conversation_id;

  if v_conv.deleted_for_participant_one_at is not null
     and v_conv.deleted_for_participant_two_at is not null then
    update public.conversations set is_deleted = true where id = p_conversation_id;
    delete from public.ai_interventions where conversation_id = p_conversation_id;
  end if;
end;
$$;

-- Retention cleanup helper
create or replace function public.purge_expired_ai_interventions()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  delete from public.ai_interventions
  where expires_at < timezone('utc', now());
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- Guard AI settings updates so neither participant can spoof partner consent or locks
create or replace function public.guard_ai_settings_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
begin
  -- service_role / Edge Functions (auth.uid() is null) can perform system updates
  if v_me is null then
    return new;
  end if;

  if v_me <> old.participant_one_id and v_me <> old.participant_two_id then
    raise exception 'Only conversation participants can update AI settings.';
  end if;

  if new.conversation_id <> old.conversation_id
     or new.participant_one_id <> old.participant_one_id
     or new.participant_two_id <> old.participant_two_id then
    raise exception 'Conversation participants cannot be reassigned.';
  end if;

  -- Prevent tampering with internal lock/intervention metadata from client
  new.active_lock_until := old.active_lock_until;
  new.last_intervention_at := old.last_intervention_at;
  new.last_analyzed_message_id := old.last_analyzed_message_id;

  if v_me = old.participant_one_id then
    if new.participant_two_consent is distinct from old.participant_two_consent
       or new.participant_two_enabled is distinct from old.participant_two_enabled then
      raise exception 'You cannot modify the other participant''s consent or AI toggle.';
    end if;
    new.participant_two_consent_at := old.participant_two_consent_at;
  elsif v_me = old.participant_two_id then
    if new.participant_one_consent is distinct from old.participant_one_consent
       or new.participant_one_enabled is distinct from old.participant_one_enabled then
      raise exception 'You cannot modify the other participant''s consent or AI toggle.';
    end if;
    new.participant_one_consent_at := old.participant_one_consent_at;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_ai_settings_update on public.ai_conversation_settings;
create trigger trg_guard_ai_settings_update
  before update on public.ai_conversation_settings
  for each row execute function public.guard_ai_settings_update();

-- Guard AI intervention client updates so only dismiss/report flags can change
create or replace function public.guard_ai_intervention_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return new;
  end if;

  if not public.is_conversation_participant(old.conversation_id) then
    raise exception 'Only conversation participants can update AI interventions.';
  end if;

  -- Immutable AI fields
  new.conversation_id := old.conversation_id;
  new.triggered_by_user_id := old.triggered_by_user_id;
  new.trigger_source := old.trigger_source;
  new.mode := old.mode;
  new.confidence := old.confidence;
  new.topic := old.topic;
  new.summary := old.summary;
  new.perspectives := old.perspectives;
  new.message := old.message;
  new.suggested_question := old.suggested_question;
  new.sources_needed := old.sources_needed;
  new.structured_payload := old.structured_payload;
  new.context_fingerprint := old.context_fingerprint;
  new.last_message_id := old.last_message_id;
  new.expires_at := old.expires_at;

  return new;
end;
$$;

drop trigger if exists trg_guard_ai_intervention_update on public.ai_interventions;
create trigger trg_guard_ai_intervention_update
  before update on public.ai_interventions
  for each row execute function public.guard_ai_intervention_update();

-- ============================================================================
-- Row Level Security (RLS)
-- ============================================================================

alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.ai_conversation_settings enable row level security;
alter table public.ai_interventions enable row level security;
alter table public.ai_conversation_events enable row level security;
alter table public.ai_feedback enable row level security;
alter table public.ai_usage_limits enable row level security;

-- CONVERSATIONS
drop policy if exists "Participants view own active conversations" on public.conversations;
create policy "Participants view own active conversations"
  on public.conversations for select
  to authenticated
  using (
    is_deleted = false
    and (participant_one_id = auth.uid() or participant_two_id = auth.uid())
    and not (
      (participant_one_id = auth.uid() and deleted_for_participant_one_at is not null)
      or (participant_two_id = auth.uid() and deleted_for_participant_two_at is not null)
    )
    and not public.is_blocked_between(participant_one_id, participant_two_id)
  );

drop policy if exists "Participants create unblocked conversations" on public.conversations;
create policy "Participants create unblocked conversations"
  on public.conversations for insert
  to authenticated
  with check (
    auth.uid() = created_by
    and (auth.uid() = participant_one_id or auth.uid() = participant_two_id)
    and not public.is_blocked_between(participant_one_id, participant_two_id)
  );

drop policy if exists "Participants update own conversations" on public.conversations;
create policy "Participants update own conversations"
  on public.conversations for update
  to authenticated
  using (participant_one_id = auth.uid() or participant_two_id = auth.uid())
  with check (participant_one_id = auth.uid() or participant_two_id = auth.uid());

-- MESSAGES
drop policy if exists "Participants read messages in own conversations" on public.messages;
create policy "Participants read messages in own conversations"
  on public.messages for select
  to authenticated
  using (
    is_deleted = false
    and public.is_conversation_participant(conversation_id)
  );

drop policy if exists "Participants send human messages" on public.messages;
create policy "Participants send human messages"
  on public.messages for insert
  to authenticated
  with check (
    auth.uid() = sender_id
    and public.is_conversation_participant(conversation_id)
  );

drop policy if exists "Senders can soft-delete own messages" on public.messages;
create policy "Senders can soft-delete own messages"
  on public.messages for update
  to authenticated
  using (auth.uid() = sender_id and public.is_conversation_participant(conversation_id))
  with check (auth.uid() = sender_id);

-- AI CONVERSATION SETTINGS
drop policy if exists "Participants read own AI conversation settings" on public.ai_conversation_settings;
create policy "Participants read own AI conversation settings"
  on public.ai_conversation_settings for select
  to authenticated
  using (public.is_conversation_participant(conversation_id));

drop policy if exists "Participants insert initial AI settings" on public.ai_conversation_settings;
create policy "Participants insert initial AI settings"
  on public.ai_conversation_settings for insert
  to authenticated
  with check (public.is_conversation_participant(conversation_id));

drop policy if exists "Participants update AI conversation settings" on public.ai_conversation_settings;
create policy "Participants update AI conversation settings"
  on public.ai_conversation_settings for update
  to authenticated
  using (public.is_conversation_participant(conversation_id))
  with check (public.is_conversation_participant(conversation_id));

-- AI INTERVENTIONS
drop policy if exists "Participants view AI interventions in own conversations" on public.ai_interventions;
create policy "Participants view AI interventions in own conversations"
  on public.ai_interventions for select
  to authenticated
  using (public.is_conversation_participant(conversation_id));

drop policy if exists "Participants update dismiss/report on own AI interventions" on public.ai_interventions;
create policy "Participants update dismiss/report on own AI interventions"
  on public.ai_interventions for update
  to authenticated
  using (public.is_conversation_participant(conversation_id))
  with check (public.is_conversation_participant(conversation_id));

-- AI CONVERSATION EVENTS
drop policy if exists "Participants read AI events in own conversations" on public.ai_conversation_events;
create policy "Participants read AI events in own conversations"
  on public.ai_conversation_events for select
  to authenticated
  using (public.is_conversation_participant(conversation_id));

-- AI FEEDBACK
drop policy if exists "Participants view feedback in own conversations" on public.ai_feedback;
create policy "Participants view feedback in own conversations"
  on public.ai_feedback for select
  to authenticated
  using (public.is_conversation_participant(conversation_id));

drop policy if exists "Participants submit own AI feedback" on public.ai_feedback;
create policy "Participants submit own AI feedback"
  on public.ai_feedback for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and public.is_conversation_participant(conversation_id)
  );

drop policy if exists "Participants update own AI feedback" on public.ai_feedback;
create policy "Participants update own AI feedback"
  on public.ai_feedback for update
  to authenticated
  using (auth.uid() = user_id and public.is_conversation_participant(conversation_id))
  with check (auth.uid() = user_id);

-- AI USAGE LIMITS
drop policy if exists "Users view own AI usage limits and conversation quotas" on public.ai_usage_limits;
create policy "Users view own AI usage limits and conversation quotas"
  on public.ai_usage_limits for select
  to authenticated
  using (
    (scope_type = 'user' and scope_id = auth.uid())
    or (scope_type = 'conversation' and public.is_conversation_participant(scope_id))
  );

-- ============================================================================
-- Realtime Publication
-- ============================================================================
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'conversations'
  ) then
    alter publication supabase_realtime add table public.conversations;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages'
  ) then
    alter publication supabase_realtime add table public.messages;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'ai_conversation_settings'
  ) then
    alter publication supabase_realtime add table public.ai_conversation_settings;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'ai_interventions'
  ) then
    alter publication supabase_realtime add table public.ai_interventions;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'ai_feedback'
  ) then
    alter publication supabase_realtime add table public.ai_feedback;
  end if;
end $$;

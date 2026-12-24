-- ============================================================================
-- User Mentions (@username) Notifications for Discussions, Comments, & Chats
-- ============================================================================
create or replace function public.notify_on_mentions()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_id uuid;
  v_actor_name text;
  v_text text;
  v_link_path text;
  v_title text;
  v_preview text;
  v_conv public.conversations%rowtype;
  v_username text;
  v_target_id uuid;
  v_seen_ids uuid[] := array[]::uuid[];
begin
  if tg_table_name = 'discussions' then
    if new.is_removed or coalesce(new.moderation_status, 'approved') <> 'approved' then
      return new;
    end if;
    -- On update, only notify if moderation_status just transitioned to 'approved'
    if tg_op = 'UPDATE' and coalesce(old.moderation_status, '') = 'approved' then
      return new;
    end if;
    v_actor_id := new.author_id;
    v_text := coalesce(new.title, '') || E'\n' || coalesce(new.content, '');
    v_link_path := '/discussions/' || new.id::text;
    v_preview := left(trim(coalesce(new.content, '')), 120);
  elsif tg_table_name = 'discussion_comments' then
    if new.is_removed or coalesce(new.moderation_status, 'approved') <> 'approved' then
      return new;
    end if;
    if tg_op = 'UPDATE' and coalesce(old.moderation_status, '') = 'approved' then
      return new;
    end if;
    v_actor_id := new.author_id;
    v_text := coalesce(new.content, '');
    v_link_path := '/discussions/' || new.discussion_id::text;
    v_preview := left(trim(coalesce(new.content, '')), 120);
  elsif tg_table_name = 'messages' then
    if new.is_deleted then
      return new;
    end if;
    v_actor_id := new.sender_id;
    v_text := coalesce(new.content, '');
    v_link_path := '/messages/' || new.conversation_id::text;
    v_preview := left(trim(coalesce(new.content, '')), 120);
    select * into v_conv from public.conversations where id = new.conversation_id;
  else
    return new;
  end if;

  if v_actor_id is null or v_text = '' or position('@' in v_text) = 0 then
    return new;
  end if;

  select full_name into v_actor_name from public.profiles where id = v_actor_id;

  if tg_table_name = 'messages' then
    v_title := coalesce(v_actor_name, 'Someone') || ' mentioned you in a message.';
  elsif tg_table_name = 'discussions' then
    v_title := coalesce(v_actor_name, 'Someone') || ' mentioned you in a discussion.';
  else
    v_title := coalesce(v_actor_name, 'Someone') || ' mentioned you in a reply.';
  end if;

  for v_username in
    select distinct m[1]
    from regexp_matches(v_text, '(?:^|[^a-zA-Z0-9_.+-])@([a-zA-Z0-9_]{3,30})\y', 'g') as m
    limit 10
  loop
    select p.id into v_target_id
    from public.profiles p
    where lower(p.username) = lower(v_username)
      and p.account_status = 'active'
    limit 1;

    if v_target_id is null or v_target_id = v_actor_id then
      continue;
    end if;

    if v_target_id = any(v_seen_ids) then
      continue;
    end if;

    if public.is_blocked_between(v_actor_id, v_target_id) then
      continue;
    end if;

    -- For private chats, strictly restrict mention notifications to the other participant
    if tg_table_name = 'messages' then
      if v_conv.id is null or (v_target_id <> v_conv.participant_one_id and v_target_id <> v_conv.participant_two_id) then
        continue;
      end if;
    end if;

    v_seen_ids := array_append(v_seen_ids, v_target_id);

    insert into public.notifications (user_id, actor_id, type, title, body, link_path)
    values (
      v_target_id,
      v_actor_id,
      'mention',
      v_title,
      v_preview,
      v_link_path
    );
  end loop;

  return new;
end;
$$;

drop trigger if exists trg_notify_discussion_mentions on public.discussions;
create trigger trg_notify_discussion_mentions
  after insert or update of moderation_status on public.discussions
  for each row execute function public.notify_on_mentions();

drop trigger if exists trg_notify_comment_mentions on public.discussion_comments;
create trigger trg_notify_comment_mentions
  after insert or update of moderation_status on public.discussion_comments
  for each row execute function public.notify_on_mentions();

drop trigger if exists trg_notify_message_mentions on public.messages;
create trigger trg_notify_message_mentions
  after insert on public.messages
  for each row execute function public.notify_on_mentions();

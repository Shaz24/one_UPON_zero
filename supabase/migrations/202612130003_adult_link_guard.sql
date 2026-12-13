-- ============================================================================
-- Database-Level Adult Domain / Link Guard (Defense-in-Depth)
-- Ensures adult site URLs cannot be published even if client bypasses Edge Functions.
-- ============================================================================

create or replace function public.contains_blocked_adult_link(p_text text)
returns boolean
language plpgsql
immutable
as $$
declare
  normalized text;
begin
  if p_text is null or char_length(trim(p_text)) = 0 then
    return false;
  end if;

  normalized := lower(
    regexp_replace(p_text, '\s*(\[\.\]|\(dot\)|\{dot\}|\[dot\])\s*', '.', 'gi')
  );

  -- Check adult TLDs and major explicit adult domain names
  return normalized ~* '(^|[^a-z0-9-])([a-z0-9-]+\.)+(xxx|porn|adult|sex|sexy|webcam)([^a-z0-9-]|$)'
    or normalized ~* '(pornhub|xvideos|xnxx|xhamster|redtube|youporn|tube8|spankbang|eporner|hqporner|brazzers|bangbros|realitykings|naughtyamerica|onlyfans|fansly|chaturbate|stripchat|camsoda|bongacams|livejasmin|myfreecams|manyvids|clips4sale|nhentai|hanime|hentaihaven|rule34|e621|fapello|erome|redgifs|motherless|youjizz|literotica)\.(com|net|org|tv|es|to|la|su|party|si|sk|is|desi|link|cc|eu|xxx)';
end;
$$;

create or replace function public.enforce_moderation_gate()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  jwt_role text := coalesce(auth.jwt()->>'role', '');
  is_trusted boolean := (
    current_user in ('postgres', 'supabase_admin')
    or jwt_role = 'service_role'
    or public.is_moderator_or_admin()
  );
begin
  -- Always block known explicit adult links at DB layer unless explicitly cleared by admin
  if tg_table_name = 'discussions' then
    if (tg_op = 'INSERT' or new.title is distinct from old.title or new.content is distinct from old.content)
       and not public.is_admin()
       and (public.contains_blocked_adult_link(new.title) or public.contains_blocked_adult_link(new.content)) then
      new.moderation_status := 'rejected';
      new.moderation_reason := 'Links to explicit adult websites are not permitted on oneUPONzero.';
      new.is_removed := true;
      return new;
    end if;
  elsif tg_table_name = 'discussion_comments' then
    if (tg_op = 'INSERT' or new.content is distinct from old.content)
       and not public.is_admin()
       and public.contains_blocked_adult_link(new.content) then
      new.moderation_status := 'rejected';
      new.moderation_reason := 'Links to explicit adult websites are not permitted on oneUPONzero.';
      new.is_removed := true;
      return new;
    end if;
  elsif tg_table_name = 'profiles' then
    if (tg_op = 'UPDATE' and (new.bio is distinct from old.bio or new.conversation_topics is distinct from old.conversation_topics))
       and not public.is_admin()
       and (public.contains_blocked_adult_link(new.bio) or public.contains_blocked_adult_link(new.conversation_topics)) then
      raise exception 'Links to explicit adult websites are not permitted in profiles.';
    end if;
  elsif tg_table_name = 'communities' then
    if (tg_op = 'INSERT' or new.description is distinct from old.description)
       and not public.is_admin()
       and public.contains_blocked_adult_link(new.description) then
      raise exception 'Links to explicit adult websites are not permitted in communities.';
    end if;
  end if;

  if is_trusted then
    return new;
  end if;

  if tg_table_name = 'discussions' then
    if tg_op = 'INSERT' then
      new.moderation_status := 'pending';
      new.moderation_reason := 'Awaiting automated safety verification.';
      new.reviewed_at := null;
      new.reviewed_by := null;
    elsif tg_op = 'UPDATE' and (new.title is distinct from old.title or new.content is distinct from old.content or new.media_items is distinct from old.media_items) then
      new.moderation_status := 'pending';
      new.moderation_reason := 'Edited content awaiting safety verification.';
      new.reviewed_at := null;
      new.reviewed_by := null;
    end if;
  elsif tg_table_name = 'discussion_comments' then
    if tg_op = 'INSERT' then
      new.moderation_status := 'pending';
      new.moderation_reason := 'Awaiting automated safety verification.';
      new.reviewed_at := null;
      new.reviewed_by := null;
    elsif tg_op = 'UPDATE' and (new.content is distinct from old.content) then
      new.moderation_status := 'pending';
      new.moderation_reason := 'Edited comment awaiting safety verification.';
      new.reviewed_at := null;
      new.reviewed_by := null;
    end if;
  elsif tg_table_name = 'communities' then
    if tg_op = 'INSERT' then
      new.moderation_status := 'pending';
      new.moderation_reason := 'Awaiting community safety verification.';
      new.reviewed_at := null;
      new.reviewed_by := null;
    elsif tg_op = 'UPDATE' and (new.name is distinct from old.name or new.description is distinct from old.description or new.rules is distinct from old.rules or new.banner_url is distinct from old.banner_url) then
      new.moderation_status := 'pending';
      new.moderation_reason := 'Community changes awaiting safety verification.';
      new.reviewed_at := null;
      new.reviewed_by := null;
    end if;
  elsif tg_table_name = 'profiles' then
    if tg_op = 'UPDATE' and (
      new.bio is distinct from old.bio
      or new.conversation_topics is distinct from old.conversation_topics
      or new.avatar_url is distinct from old.avatar_url
    ) then
      if new.avatar_url is distinct from old.avatar_url and coalesce(new.avatar_url, '') <> '' then
        raise exception 'Avatar URLs can only be published after server-side moderation';
      end if;
      if new.bio is distinct from old.bio or new.conversation_topics is distinct from old.conversation_topics then
        new.moderation_status := 'pending';
        new.moderation_reason := 'Profile bio changes awaiting safety verification.';
        new.reviewed_at := null;
        new.reviewed_by := null;
      end if;
    end if;
  end if;

  return new;
end;
$$;

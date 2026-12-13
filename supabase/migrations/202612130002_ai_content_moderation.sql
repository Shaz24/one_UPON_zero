-- ============================================================================
-- oneUPONzero AI Content Moderation, Media Quarantine, & Child Safety Schema
-- ============================================================================

-- 1. Extend profiles with moderation tracking & violation history
alter table public.profiles
  add column if not exists moderation_status text not null default 'approved'
    check (moderation_status in ('pending', 'approved', 'quarantined', 'rejected', 'csam_hold')),
  add column if not exists moderation_reason text not null default '',
  add column if not exists reviewed_at timestamptz,
  add column if not exists reviewed_by uuid references public.profiles(id) on delete set null,
  add column if not exists violation_count integer not null default 0;

create index if not exists idx_profiles_moderation_status on public.profiles(moderation_status);

-- 2. Extend communities with moderation fields & optional moderated banner
alter table public.communities
  add column if not exists banner_url text,
  add column if not exists moderation_status text not null default 'approved'
    check (moderation_status in ('pending', 'approved', 'quarantined', 'rejected', 'csam_hold')),
  add column if not exists moderation_reason text not null default '',
  add column if not exists reviewed_at timestamptz,
  add column if not exists reviewed_by uuid references public.profiles(id) on delete set null;

create index if not exists idx_communities_moderation_status on public.communities(moderation_status);

-- 3. Extend discussions with moderation fields & moderated media attachments
alter table public.discussions
  add column if not exists media_items jsonb not null default '[]'::jsonb,
  add column if not exists moderation_status text not null default 'approved'
    check (moderation_status in ('pending', 'approved', 'quarantined', 'rejected', 'csam_hold')),
  add column if not exists moderation_reason text not null default '',
  add column if not exists reviewed_at timestamptz,
  add column if not exists reviewed_by uuid references public.profiles(id) on delete set null;

create index if not exists idx_discussions_moderation_status on public.discussions(moderation_status);

-- 4. Extend discussion_comments with moderation fields
alter table public.discussion_comments
  add column if not exists moderation_status text not null default 'approved'
    check (moderation_status in ('pending', 'approved', 'quarantined', 'rejected', 'csam_hold')),
  add column if not exists moderation_reason text not null default '',
  add column if not exists reviewed_at timestamptz,
  add column if not exists reviewed_by uuid references public.profiles(id) on delete set null;

create index if not exists idx_comments_moderation_status on public.discussion_comments(moderation_status);

-- 5. Expand reports constraints to include communities & adult/child-safety categories
alter table public.reports drop constraint if exists reports_target_type_check;
alter table public.reports
  add constraint reports_target_type_check
  check (target_type in ('user', 'discussion', 'comment', 'community'));

alter table public.reports drop constraint if exists reports_category_check;
alter table public.reports
  add constraint reports_category_check
  check (
    category in (
      'harassment',
      'hate_speech',
      'spam',
      'misinformation',
      'inappropriate_content',
      'sexual_content',
      'nudity_adult',
      'child_safety',
      'threats',
      'other'
    )
  );

-- 6. Media quarantine & moderation submissions table
create table if not exists public.media_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  purpose text not null check (purpose in ('avatar', 'community_banner', 'discussion_media')),
  media_type text not null check (media_type in ('image', 'video')),
  target_id uuid,
  quarantine_bucket text not null default 'quarantine-uploads',
  quarantine_path text not null,
  public_bucket text,
  public_path text,
  public_url text,
  mime_type text not null,
  file_size_bytes bigint not null check (file_size_bytes > 0),
  sha256_hash text not null default '',
  associated_text text not null default '',
  frame_count integer not null default 0,
  moderation_status text not null default 'pending'
    check (moderation_status in ('pending', 'approved', 'quarantined', 'rejected', 'csam_hold')),
  moderation_reason text not null default '',
  highest_risk_category text not null default '',
  highest_risk_score double precision not null default 0,
  ai_provider text not null default 'openai',
  ai_response_summary jsonb not null default '{}'::jsonb,
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_media_submissions_user on public.media_submissions(user_id, created_at desc);
create index if not exists idx_media_submissions_status on public.media_submissions(moderation_status, created_at desc);
create index if not exists idx_media_submissions_hash on public.media_submissions(sha256_hash) where sha256_hash <> '';

drop trigger if exists trg_media_submissions_updated_at on public.media_submissions;
create trigger trg_media_submissions_updated_at
  before update on public.media_submissions
  for each row execute procedure public.set_updated_at();

-- 7. Moderation appeals table
create table if not exists public.moderation_appeals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  target_type text not null check (target_type in ('media', 'discussion', 'comment', 'profile', 'community')),
  target_id uuid not null,
  original_reason text not null default '',
  appeal_message text not null check (char_length(trim(appeal_message)) between 10 and 1000),
  status text not null default 'pending' check (status in ('pending', 'approved', 'denied')),
  reviewer_notes text not null default '',
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_moderation_appeals_status on public.moderation_appeals(status, created_at desc);
create index if not exists idx_moderation_appeals_user on public.moderation_appeals(user_id, created_at desc);

drop trigger if exists trg_moderation_appeals_updated_at on public.moderation_appeals;
create trigger trg_moderation_appeals_updated_at
  before update on public.moderation_appeals
  for each row execute procedure public.set_updated_at();

-- 8. Immutable moderation audit logs
create table if not exists public.moderation_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  actor_type text not null check (actor_type in ('system_ai', 'moderator', 'admin', 'user')),
  action text not null,
  target_type text not null check (target_type in ('media', 'discussion', 'comment', 'profile', 'community', 'report', 'appeal', 'csam_incident')),
  target_id uuid,
  previous_status text,
  new_status text,
  reason text not null default '',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_moderation_audit_logs_created on public.moderation_audit_logs(created_at desc);
create index if not exists idx_moderation_audit_logs_target on public.moderation_audit_logs(target_type, target_id);

-- 9. Dedicated CSAM / CSAE incident quarantine & NCMEC/legal retention table
-- Note: Suspected CSAM is NEVER forwarded to general-purpose moderation APIs.
create table if not exists public.csam_incidents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  media_submission_id uuid references public.media_submissions(id) on delete set null,
  detection_source text not null check (detection_source in ('sha256_blocklist', 'dedicated_csam_classifier', 'text_csae_detector', 'user_report', 'moderator_flag')),
  sha256_hash text not null default '',
  quarantine_path text not null default '',
  severity text not null default 'critical' check (severity in ('critical', 'suspected')),
  escalation_status text not null default 'quarantined_pending_escalation'
    check (escalation_status in ('quarantined_pending_escalation', 'escalated_ncmec', 'cleared_false_positive')),
  evidence_metadata jsonb not null default '{}'::jsonb,
  notes text not null default '',
  escalated_at timestamptz,
  handled_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_csam_incidents_status on public.csam_incidents(escalation_status, created_at desc);

drop trigger if exists trg_csam_incidents_updated_at on public.csam_incidents;
create trigger trg_csam_incidents_updated_at
  before update on public.csam_incidents
  for each row execute procedure public.set_updated_at();

-- 10. Server-side fail-closed DB triggers:
-- Direct client writes outside Edge Functions (service_role) or staff moderation
-- cannot self-mark UGC as 'approved'. They are forced to 'pending' so nothing
-- unmoderated ever becomes publicly visible.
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
      -- Clients may clear their own avatar_url (null or ''), otherwise avatar/text requires service_role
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

drop trigger if exists trg_discussions_moderation_gate on public.discussions;
create trigger trg_discussions_moderation_gate
  before insert or update on public.discussions
  for each row execute procedure public.enforce_moderation_gate();

drop trigger if exists trg_comments_moderation_gate on public.discussion_comments;
create trigger trg_comments_moderation_gate
  before insert or update on public.discussion_comments
  for each row execute procedure public.enforce_moderation_gate();

drop trigger if exists trg_communities_moderation_gate on public.communities;
create trigger trg_communities_moderation_gate
  before insert or update on public.communities
  for each row execute procedure public.enforce_moderation_gate();

drop trigger if exists trg_profiles_moderation_gate on public.profiles;
create trigger trg_profiles_moderation_gate
  before update on public.profiles
  for each row execute procedure public.enforce_moderation_gate();

-- 11. RLS updates so unmoderated / quarantined / rejected UGC is NEVER public

alter table public.media_submissions enable row level security;
alter table public.moderation_appeals enable row level security;
alter table public.moderation_audit_logs enable row level security;
alter table public.csam_incidents enable row level security;

-- Media submissions RLS
drop policy if exists "Users read own media submissions; staff read non-CSAM or admins read all" on public.media_submissions;
create policy "Users read own media submissions; staff read non-CSAM or admins read all"
  on public.media_submissions for select
  using (
    auth.uid() = user_id
    or (public.is_moderator_or_admin() and moderation_status <> 'csam_hold')
    or public.is_admin()
  );

drop policy if exists "Users insert own pending media submissions" on public.media_submissions;
create policy "Users insert own pending media submissions"
  on public.media_submissions for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and moderation_status = 'pending'
  );

-- Appeals RLS
drop policy if exists "Users read own appeals; staff read all" on public.moderation_appeals;
create policy "Users read own appeals; staff read all"
  on public.moderation_appeals for select
  using (auth.uid() = user_id or public.is_moderator_or_admin());

drop policy if exists "Active users create own appeals" on public.moderation_appeals;
create policy "Active users create own appeals"
  on public.moderation_appeals for insert
  to authenticated
  with check (auth.uid() = user_id and status = 'pending');

drop policy if exists "Staff update appeals" on public.moderation_appeals;
create policy "Staff update appeals"
  on public.moderation_appeals for update
  to authenticated
  using (public.is_moderator_or_admin())
  with check (public.is_moderator_or_admin());

-- Audit logs RLS (moderators/admins read only; inserts happen via service_role / security definer)
drop policy if exists "Moderators and admins read audit logs" on public.moderation_audit_logs;
create policy "Moderators and admins read audit logs"
  on public.moderation_audit_logs for select
  using (public.is_moderator_or_admin());

-- CSAM incidents RLS (strictly admin-only read; zero public/regular moderator media leak)
drop policy if exists "Admins only read csam incidents" on public.csam_incidents;
create policy "Admins only read csam incidents"
  on public.csam_incidents for select
  using (public.is_admin());

drop policy if exists "Admins only update csam incidents" on public.csam_incidents;
create policy "Admins only update csam incidents"
  on public.csam_incidents for update
  using (public.is_admin())
  with check (public.is_admin());

-- Update Discussions SELECT policy to require moderation_status = 'approved' for non-authors
drop policy if exists "Discussions readable unless removed, blocked, or private non-member" on public.discussions;
create policy "Discussions readable unless removed, blocked, or private non-member"
  on public.discussions for select
  using (
    (
      not is_removed
      and (
        moderation_status = 'approved'
        or auth.uid() = author_id
      )
      and not public.is_blocked_between(auth.uid(), author_id)
      and (
        not exists (
          select 1 from public.communities c
          where c.id = discussions.community_id and c.is_private = true
        )
        or exists (
          select 1 from public.community_members cm
          where cm.community_id = discussions.community_id and cm.user_id = auth.uid()
        )
      )
    )
    or public.is_moderator_or_admin(community_id)
  );

-- Update Comments SELECT policy to require moderation_status = 'approved' for non-authors
drop policy if exists "Comments readable unless removed or blocked" on public.discussion_comments;
create policy "Comments readable unless removed or blocked"
  on public.discussion_comments for select
  using (
    (
      not is_removed
      and (
        moderation_status = 'approved'
        or auth.uid() = author_id
      )
      and not public.is_blocked_between(auth.uid(), author_id)
    )
    or public.is_moderator_or_admin()
  );

-- Restrict communities visibility to approved communities (or staff)
do $$
declare r record;
begin
  for r in
    select policyname from pg_policies
    where schemaname = 'public' and tablename = 'communities' and cmd = 'SELECT'
  loop
    execute format('drop policy if exists %I on public.communities', r.policyname);
  end loop;
end $$;

create policy "Approved communities readable unless private non-member"
  on public.communities for select
  using (
    (
      moderation_status = 'approved'
      and (
        not is_private
        or exists (
          select 1 from public.community_members cm
          where cm.community_id = communities.id and cm.user_id = auth.uid()
        )
      )
    )
    or public.is_moderator_or_admin(id)
  );

-- 12. Secure Storage Buckets & Policies
-- Quarantine bucket: PRIVATE (public = false). Authenticated users may ONLY upload
-- into their own userId prefix (<uid>/...) and may NEVER overwrite approved public buckets directly.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'quarantine-uploads',
  'quarantine-uploads',
  false,
  52428800, -- 50 MB max (covers profile images, banners, and discussion media/video)
  array[
    'image/jpeg', 'image/png', 'image/webp', 'image/gif',
    'video/mp4', 'video/webm', 'video/quicktime'
  ]
)
on conflict (id) do update
set public = false,
    file_size_limit = 52428800,
    allowed_mime_types = array[
      'image/jpeg', 'image/png', 'image/webp', 'image/gif',
      'video/mp4', 'video/webm', 'video/quicktime'
    ];

-- Public-read buckets for already-moderated assets ONLY (no direct client writes)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('avatars', 'avatars', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/gif']),
  ('community-banners', 'community-banners', true, 10485760, array['image/jpeg', 'image/png', 'image/webp']),
  ('discussion-media', 'discussion-media', true, 52428800, array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/webm', 'video/quicktime'])
on conflict (id) do update
set public = true;

-- Remove old permissive client upload/update policies on avatars so users CANNOT bypass moderation
drop policy if exists "Users upload own avatar" on storage.objects;
drop policy if exists "Users update own avatar" on storage.objects;
drop policy if exists "Users delete own avatar" on storage.objects;
drop policy if exists "Avatar images are publicly accessible" on storage.objects;

-- Public read access ONLY on moderated public buckets
drop policy if exists "Moderated public media readable" on storage.objects;
create policy "Moderated public media readable"
  on storage.objects for select
  using (bucket_id in ('avatars', 'community-banners', 'discussion-media'));

-- Quarantine storage policies: upload to own folder only; read own pending items or via staff (excluding csam_hold)
drop policy if exists "Authenticated users upload to own quarantine prefix" on storage.objects;
create policy "Authenticated users upload to own quarantine prefix"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'quarantine-uploads'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Owners read own quarantine uploads; admins read all" on storage.objects;
create policy "Owners read own quarantine uploads; admins read all"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'quarantine-uploads'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_admin()
    )
  );

drop policy if exists "Users delete own pending quarantine uploads" on storage.objects;
create policy "Users delete own pending quarantine uploads"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'quarantine-uploads'
    and (storage.foldername(name))[1] = auth.uid()::text
    and not exists (
      select 1 from public.media_submissions ms
      where ms.quarantine_path = name
        and ms.moderation_status = 'csam_hold'
    )
  );

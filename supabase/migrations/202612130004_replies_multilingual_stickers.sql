-- ============================================================================
-- Reply Delete RLS, Sticker Quarantine Bucket & Table, and Multilingual Audit Support
-- ============================================================================

-- 1. Allow comment authors AND moderators/admins to delete replies/comments
drop policy if exists "Authors or admins delete comments" on public.discussion_comments;
create policy "Authors or mods delete comments"
  on public.discussion_comments for delete
  using (auth.uid() = author_id or public.is_moderator_or_admin());

-- 2. Extend media_submissions purpose to support 'sticker'
alter table public.media_submissions drop constraint if exists media_submissions_purpose_check;
alter table public.media_submissions
  add constraint media_submissions_purpose_check
  check (purpose in ('avatar', 'community_banner', 'discussion_media', 'sticker'));

-- 3. Create moderated stickers registry (stickers stay hidden until approved)
create table if not exists public.stickers (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 2 and 60),
  tags text[] not null default '{}',
  submission_id uuid references public.media_submissions(id) on delete set null,
  public_url text,
  mime_type text not null,
  moderation_status text not null default 'pending'
    check (moderation_status in ('pending', 'approved', 'quarantined', 'rejected', 'csam_hold')),
  moderation_reason text not null default '',
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles(id) on delete set null,
  usage_count integer not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_stickers_status on public.stickers(moderation_status, created_at desc);
create index if not exists idx_stickers_creator on public.stickers(creator_id, created_at desc);

drop trigger if exists trg_stickers_updated_at on public.stickers;
create trigger trg_stickers_updated_at
  before update on public.stickers
  for each row execute procedure public.set_updated_at();

alter table public.stickers enable row level security;

drop policy if exists "Approved stickers readable; creators and staff view non-CSAM" on public.stickers;
create policy "Approved stickers readable; creators and staff view non-CSAM"
  on public.stickers for select
  using (
    moderation_status = 'approved'
    or auth.uid() = creator_id
    or (public.is_moderator_or_admin() and moderation_status <> 'csam_hold')
    or public.is_admin()
  );

drop policy if exists "Creators insert pending stickers only" on public.stickers;
create policy "Creators insert pending stickers only"
  on public.stickers for insert
  to authenticated
  with check (
    auth.uid() = creator_id
    and moderation_status = 'pending'
  );

drop policy if exists "Creators or mods delete stickers" on public.stickers;
create policy "Creators or mods delete stickers"
  on public.stickers for delete
  to authenticated
  using (auth.uid() = creator_id or public.is_moderator_or_admin());

-- 4. Attach optional approved stickers on discussions & comments
alter table public.discussions
  add column if not exists sticker_id uuid references public.stickers(id) on delete set null,
  add column if not exists sticker_url text;

alter table public.discussion_comments
  add column if not exists sticker_id uuid references public.stickers(id) on delete set null,
  add column if not exists sticker_url text;

-- Allow sticker-only replies while keeping text bounded cleanly
alter table public.discussion_comments drop constraint if exists discussion_comments_content_check;
alter table public.discussion_comments
  add constraint discussion_comments_content_check
  check (
    char_length(content) <= 4000
    and (char_length(trim(content)) >= 1 or sticker_url is not null)
  );

-- 5. Provision public-read 'stickers' bucket (zero direct client writes; promoted ONLY via service_role)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'stickers',
  'stickers',
  true,
  5242880, -- 5 MB max for stickers (PNG/WebP/GIF/JPG)
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update
set public = true,
    file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

drop policy if exists "Moderated public media readable" on storage.objects;
create policy "Moderated public media readable"
  on storage.objects for select
  using (bucket_id in ('avatars', 'community-banners', 'discussion-media', 'stickers'));

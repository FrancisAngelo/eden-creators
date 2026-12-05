-- Eden Creators: database schema for Supabase (Postgres)
-- Run this once in Supabase: SQL Editor > New query > paste > Run.
-- Safe to re-run: it only creates what is missing and replaces functions/views/policies.


-- ---------------------------------------------------------------------------
-- Admins (by email). Add your team here:
--   insert into public.admins (email) values ('you@edenholdingsinc.com');
-- ---------------------------------------------------------------------------
create table if not exists public.admins (
  email text primary key check (email = lower(email)),
  added_at timestamptz not null default now()
);

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where email = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;

-- ---------------------------------------------------------------------------
-- Creators (one row per signed-in user)
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,                                -- copied from the sign-in email; only the creator and admins can read it
  display_name text not null default '' check (char_length(display_name) <= 60),
  handle text check (handle ~ '^[a-z0-9_.]{2,30}$'),
  tiktok text, instagram text, facebook text, youtube text, threads text, x text,
  city text check (char_length(city) <= 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.profiles add column if not exists email text;
create unique index if not exists profiles_handle_key on public.profiles (handle) where handle is not null;

-- create a profile automatically on first sign-in
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, display_name) values (new.id, lower(new.email), split_part(new.email, '@', 1))
  on conflict (id) do update set email = excluded.email;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Brands (Eden products) and quests (campaigns)
-- ---------------------------------------------------------------------------
create table if not exists public.brands (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,40}$'),
  name text not null,
  tagline text not null default '',
  url text,
  logo_url text,
  color text not null default '#141B2D' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  active boolean not null default true,
  sort int not null default 100,
  created_at timestamptz not null default now()
);

create table if not exists public.quests (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,60}$'),
  brand_id uuid not null references public.brands (id) on delete restrict,
  title text not null,
  summary text not null default '',
  brief text not null default '',            -- what to make (plain text, line breaks kept)
  rules text not null default '',            -- one rule per line
  cover_url text,
  hashtags text[] not null default '{}',
  platforms text[] not null default '{tiktok,instagram,facebook}',
  brief_url text,                            -- optional link to a Canva/Docs brief
  start_at timestamptz not null,
  end_at timestamptz not null,
  published boolean not null default false,
  max_videos_per_creator int not null default 10 check (max_videos_per_creator between 1 and 100),
  created_at timestamptz not null default now(),
  check (end_at > start_at)
);
create index if not exists quests_brand_idx on public.quests (brand_id);

-- Rewards: any mix per quest
--   fixed_prize : amount for rank_from..rank_to (e.g. 1st place 5,000)
--   pool_share  : amount is the pool, split by each creator's share of engagement
--   bounty      : amount per approved video, quantity = max videos paid in total (null = no cap)
--   commission  : amount = percent of payments from the creator's referral link
--   physical    : a product (phone, speaker...) for rank_from..rank_to; amount = estimated value
create table if not exists public.quest_rewards (
  id uuid primary key default gen_random_uuid(),
  quest_id uuid not null references public.quests (id) on delete cascade,
  type text not null check (type in ('fixed_prize', 'pool_share', 'bounty', 'commission', 'physical')),
  title text not null default '',
  description text not null default '',
  amount numeric(12, 2),
  currency text not null default 'PHP',
  rank_from int, rank_to int,
  quantity int,
  image_url text,
  sort int not null default 100,
  check (rank_to is null or rank_from is null or rank_to >= rank_from)
);
create index if not exists quest_rewards_quest_idx on public.quest_rewards (quest_id);

-- ---------------------------------------------------------------------------
-- Joining, submissions, engagement
-- ---------------------------------------------------------------------------
create table if not exists public.quest_joins (
  quest_id uuid not null references public.quests (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  referral_link text check (char_length(referral_link) <= 200),
  joined_at timestamptz not null default now(),
  primary key (quest_id, user_id)
);

create table if not exists public.submissions (
  id uuid primary key default gen_random_uuid(),
  quest_id uuid not null references public.quests (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  title text not null check (char_length(title) between 1 and 120),
  posted_on date not null,
  tiktok text, instagram text, facebook text, threads text, youtube text, x text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'featured', 'rejected')),
  admin_note text not null default '',
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create index if not exists submissions_quest_idx on public.submissions (quest_id, status);
create index if not exists submissions_user_idx on public.submissions (user_id);

-- one row per platform link per check (keeps history)
create table if not exists public.engagement (
  id bigint generated always as identity primary key,
  submission_id uuid not null references public.submissions (id) on delete cascade,
  platform text not null check (platform in ('tiktok', 'instagram', 'facebook', 'threads', 'youtube', 'x')),
  views bigint check (views >= 0), likes bigint check (likes >= 0), comments bigint check (comments >= 0),
  shares bigint check (shares >= 0), saves bigint check (saves >= 0),
  note text not null default '',
  source text not null default 'manual',
  checked_at timestamptz not null default now()
);
create index if not exists engagement_sub_idx on public.engagement (submission_id, platform, checked_at desc);

-- ---------------------------------------------------------------------------
-- Submission rules (run on the server, so they can't be skipped)
-- ---------------------------------------------------------------------------
create or replace function public.norm_link(u text) returns text language sql immutable as $$
  select nullif(regexp_replace(regexp_replace(regexp_replace(regexp_replace(lower(btrim(coalesce(u, ''))),
    '^https?://', ''), '^(www|m|vm|vt)\.', ''), '[?#].*$', ''), '/+$', ''), '');
$$;

create or replace function public.check_submission() returns trigger
language plpgsql security definer set search_path = public as $$
declare q public.quests; n int; links text[];
begin
  if public.is_admin() then return new; end if;            -- admins can fix anything
  if tg_op = 'UPDATE' then
    raise exception 'Submissions can''t be edited after sending. Message the team if something is wrong.';
  end if;
  select * into q from public.quests where id = new.quest_id;
  if not found or not q.published then raise exception 'This campaign isn''t open.'; end if;
  if now() < q.start_at or now() > q.end_at then raise exception 'This campaign isn''t accepting videos right now.'; end if;
  if not exists (select 1 from public.quest_joins where quest_id = new.quest_id and user_id = auth.uid()) then
    raise exception 'Join the campaign before submitting.';
  end if;
  new.user_id := auth.uid();
  new.status := 'pending'; new.admin_note := ''; new.reviewed_at := null;
  if new.posted_on < (q.start_at at time zone 'Asia/Manila')::date or new.posted_on > (q.end_at at time zone 'Asia/Manila')::date then
    raise exception 'The post date must be within the campaign dates.';
  end if;
  -- links must be real platform links
  if coalesce(new.tiktok, new.instagram, new.facebook, new.threads, new.youtube, new.x) is null then
    raise exception 'Add at least one post link.';
  end if;
  if new.tiktok is not null and new.tiktok !~* '^https?://([a-z0-9-]+\.)*tiktok\.com(/|$)' then raise exception 'That TikTok link doesn''t look right.'; end if;
  if new.instagram is not null and new.instagram !~* '^https?://([a-z0-9-]+\.)*instagram\.com(/|$)' then raise exception 'That Instagram link doesn''t look right.'; end if;
  if new.facebook is not null and new.facebook !~* '^https?://([a-z0-9-]+\.)*(facebook\.com|fb\.watch|fb\.com)(/|$)' then raise exception 'That Facebook link doesn''t look right.'; end if;
  if new.threads is not null and new.threads !~* '^https?://([a-z0-9-]+\.)*threads\.(net|com)(/|$)' then raise exception 'That Threads link doesn''t look right.'; end if;
  if new.youtube is not null and new.youtube !~* '^https?://([a-z0-9-]+\.)*(youtube\.com|youtu\.be)(/|$)' then raise exception 'That YouTube link doesn''t look right.'; end if;
  if new.x is not null and new.x !~* '^https?://([a-z0-9-]+\.)*(x\.com|twitter\.com)(/|$)' then raise exception 'That X link doesn''t look right.'; end if;
  -- limits
  select count(*) into n from public.submissions where quest_id = new.quest_id and user_id = auth.uid();
  if n >= q.max_videos_per_creator then raise exception 'You''ve reached the video limit for this campaign.'; end if;
  select count(*) into n from public.submissions where user_id = auth.uid() and created_at > now() - interval '1 day';
  if n >= 20 then raise exception 'You''ve submitted a lot today. Try again tomorrow.'; end if;
  -- no duplicate links anywhere
  links := array_remove(array[public.norm_link(new.tiktok), public.norm_link(new.instagram), public.norm_link(new.facebook),
    public.norm_link(new.threads), public.norm_link(new.youtube), public.norm_link(new.x)], null);
  if exists (select 1 from public.submissions s where array_remove(array[public.norm_link(s.tiktok), public.norm_link(s.instagram),
      public.norm_link(s.facebook), public.norm_link(s.threads), public.norm_link(s.youtube), public.norm_link(s.x)], null) && links) then
    raise exception 'This video was already submitted.';
  end if;
  return new;
end $$;
drop trigger if exists submissions_check on public.submissions;
create trigger submissions_check before insert or update on public.submissions
  for each row execute function public.check_submission();

create or replace function public.stamp_review() returns trigger language plpgsql as $$
begin
  if new.status is distinct from old.status then new.reviewed_at := now(); end if;
  return new;
end $$;
drop trigger if exists submissions_review on public.submissions;
create trigger submissions_review before update on public.submissions
  for each row execute function public.stamp_review();

create or replace function public.check_join() returns trigger
language plpgsql security definer set search_path = public as $$
declare q public.quests;
begin
  select * into q from public.quests where id = new.quest_id;
  if not found or not q.published or now() > q.end_at then raise exception 'This campaign isn''t open.'; end if;
  new.user_id := auth.uid();
  return new;
end $$;
drop trigger if exists joins_check on public.quest_joins;
create trigger joins_check before insert on public.quest_joins
  for each row execute function public.check_join();

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
alter table public.admins enable row level security;
alter table public.profiles enable row level security;
alter table public.brands enable row level security;
alter table public.quests enable row level security;
alter table public.quest_rewards enable row level security;
alter table public.quest_joins enable row level security;
alter table public.submissions enable row level security;
alter table public.engagement enable row level security;

drop policy if exists admins_read on public.admins;
create policy admins_read on public.admins for select using (public.is_admin());
drop policy if exists admins_write on public.admins;
create policy admins_write on public.admins for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists profiles_own on public.profiles;
create policy profiles_own on public.profiles for select using (id = auth.uid() or public.is_admin());
create or replace function public.keep_profile_email() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then new.email := old.email; new.id := old.id; end if;
  return new;
end $$;
drop trigger if exists profiles_keep_email on public.profiles;
create trigger profiles_keep_email before update on public.profiles for each row execute function public.keep_profile_email();

drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update using (id = auth.uid() or public.is_admin()) with check (id = auth.uid() or public.is_admin());

drop policy if exists brands_read on public.brands;
create policy brands_read on public.brands for select using (active or public.is_admin());
drop policy if exists brands_write on public.brands;
create policy brands_write on public.brands for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists quests_read on public.quests;
create policy quests_read on public.quests for select using (published or public.is_admin());
drop policy if exists quests_write on public.quests;
create policy quests_write on public.quests for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists rewards_read on public.quest_rewards;
create policy rewards_read on public.quest_rewards for select using (
  public.is_admin() or exists (select 1 from public.quests q where q.id = quest_id and q.published));
drop policy if exists rewards_write on public.quest_rewards;
create policy rewards_write on public.quest_rewards for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists joins_own on public.quest_joins;
create policy joins_own on public.quest_joins for select using (user_id = auth.uid() or public.is_admin());
drop policy if exists joins_insert on public.quest_joins;
create policy joins_insert on public.quest_joins for insert with check (auth.uid() is not null);
drop policy if exists joins_admin on public.quest_joins;
create policy joins_admin on public.quest_joins for delete using (public.is_admin());

drop policy if exists subs_own on public.submissions;
create policy subs_own on public.submissions for select using (user_id = auth.uid() or public.is_admin());
drop policy if exists subs_insert on public.submissions;
create policy subs_insert on public.submissions for insert with check (auth.uid() is not null);
drop policy if exists subs_admin on public.submissions;
create policy subs_admin on public.submissions for update using (public.is_admin()) with check (public.is_admin());
drop policy if exists subs_admin_delete on public.submissions;
create policy subs_admin_delete on public.submissions for delete using (public.is_admin());

drop policy if exists eng_read on public.engagement;
create policy eng_read on public.engagement for select using (
  public.is_admin() or exists (select 1 from public.submissions s where s.id = submission_id and s.user_id = auth.uid()));
drop policy if exists eng_write on public.engagement;
create policy eng_write on public.engagement for all using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Public read-only views (only safe fields: display name, titles, links, totals)
-- ---------------------------------------------------------------------------
create or replace view public.latest_engagement as
  select distinct on (e.submission_id, e.platform) e.*
  from public.engagement e
  order by e.submission_id, e.platform, e.checked_at desc, e.id desc;

create or replace view public.public_submissions as
  select s.id, s.quest_id, s.title, s.posted_on, s.tiktok, s.instagram, s.facebook, s.threads, s.youtube, s.x,
         s.status = 'featured' as featured, s.created_at,
         coalesce(nullif(p.display_name, ''), 'Creator') as creator, p.handle
  from public.submissions s
  join public.quests q on q.id = s.quest_id and q.published
  left join public.profiles p on p.id = s.user_id
  where s.status in ('approved', 'featured');

create or replace view public.quest_leaderboard as
  with le as (
    select distinct on (e.submission_id, e.platform) e.*
    from public.engagement e
    order by e.submission_id, e.platform, e.checked_at desc, e.id desc
  ), totals as (
    select s.quest_id, s.user_id, count(distinct s.id) as videos,
           coalesce(sum(coalesce(le.views,0) + coalesce(le.likes,0) + coalesce(le.comments,0) + coalesce(le.shares,0) + coalesce(le.saves,0)), 0) as engagement,
           coalesce(sum(le.views), 0) as views,
           max(le.checked_at) as checked_at
    from public.submissions s
    join public.quests q on q.id = s.quest_id and q.published
    left join le on le.submission_id = s.id
    where s.status in ('approved', 'featured')
    group by s.quest_id, s.user_id
  )
  select t.quest_id, coalesce(nullif(p.display_name, ''), 'Creator') as creator, p.handle,
         t.videos, t.engagement, t.views, t.checked_at,
         rank() over (partition by t.quest_id order by t.engagement desc) as rank,
         case when sum(t.engagement) over (partition by t.quest_id) > 0
              then round(t.engagement::numeric / sum(t.engagement) over (partition by t.quest_id), 6) else 0 end as share
  from totals t left join public.profiles p on p.id = t.user_id;

create or replace view public.quest_stats as
  select q.id as quest_id,
         (select count(*) from public.quest_joins j where j.quest_id = q.id) as creators,
         (select count(*) from public.submissions s where s.quest_id = q.id and s.status in ('approved', 'featured')) as videos
  from public.quests q where q.published;

-- views run with the owner's rights so visitors can read these totals without seeing private rows
grant select on public.public_submissions, public.quest_leaderboard, public.quest_stats to anon, authenticated;
revoke all on public.latest_engagement from anon, authenticated;
grant select on public.latest_engagement to authenticated;
alter view public.latest_engagement set (security_invoker = true);

-- table grants (RLS above decides which rows)
grant select on public.brands, public.quests, public.quest_rewards to anon, authenticated;
grant select, update on public.profiles to authenticated;
grant select, insert on public.quest_joins to authenticated;
grant select, insert on public.submissions to authenticated;
grant select on public.engagement to authenticated;
grant all on public.brands, public.quests, public.quest_rewards, public.admins, public.engagement to authenticated;
grant update, delete on public.submissions, public.quest_joins to authenticated;
grant usage on all sequences in schema public to authenticated;

-- Visitors who aren't signed in never touch private tables (Supabase can grant these to anon by default)
revoke all on public.submissions, public.quest_joins, public.engagement, public.profiles, public.admins from anon;
revoke all on public.latest_engagement from anon;
revoke insert, update, delete, truncate on public.brands, public.quests, public.quest_rewards from anon;

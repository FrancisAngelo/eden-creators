-- Eden Creators: creator links, sign-up tracking, ad permission.
-- Safe to run more than once. Run after schema.sql.

-- Where a campaign's creator links send people, and what the leaderboard ranks by
alter table public.quests add column if not exists destination_url text;
alter table public.quests add column if not exists rank_by text not null default 'engagement';
alter table public.quests drop constraint if exists quests_rank_by_check;
alter table public.quests add constraint quests_rank_by_check check (rank_by in ('engagement', 'signups'));

-- Every creator gets their own short link code when they join a campaign
alter table public.quest_joins add column if not exists ref_code text;
update public.quest_joins set ref_code = substr(md5(random()::text || clock_timestamp()::text || user_id::text), 1, 8) where ref_code is null;
alter table public.quest_joins alter column ref_code set default substr(md5(random()::text || clock_timestamp()::text), 1, 8);
alter table public.quest_joins alter column ref_code set not null;
create unique index if not exists quest_joins_ref_code on public.quest_joins (ref_code);

-- Creators can let the brand run their video as a partnership ad
alter table public.submissions add column if not exists ad_permission boolean not null default false;

-- New reward type: paid per sign-up through the creator's link
alter table public.quest_rewards drop constraint if exists quest_rewards_type_check;
alter table public.quest_rewards add constraint quest_rewards_type_check
  check (type in ('fixed_prize', 'pool_share', 'bounty', 'commission', 'physical', 'signup_bounty'));

-- Secret key per brand, used by the product to report sign-ups
create table if not exists public.brand_keys (
  brand_id uuid primary key references public.brands (id) on delete cascade,
  postback_key text not null default encode(extensions.gen_random_bytes(16), 'hex'),
  created_at timestamptz not null default now()
);
insert into public.brand_keys (brand_id) select id from public.brands on conflict do nothing;
create or replace function public.make_brand_key() returns trigger language plpgsql security definer set search_path = public as $$
begin insert into public.brand_keys (brand_id) values (new.id) on conflict do nothing; return new; end $$;
drop trigger if exists brands_make_key on public.brands;
create trigger brands_make_key after insert on public.brands for each row execute function public.make_brand_key();

create table if not exists public.link_clicks (
  id bigint generated always as identity primary key,
  ref_code text not null references public.quest_joins (ref_code) on delete cascade,
  visitor text not null default '',
  clicked_at timestamptz not null default now()
);
create index if not exists link_clicks_code on public.link_clicks (ref_code, clicked_at);

create table if not exists public.conversions (
  id bigint generated always as identity primary key,
  brand_id uuid references public.brands (id) on delete cascade,
  ref_code text not null references public.quest_joins (ref_code) on delete cascade,
  event text not null default 'signup' check (event in ('signup', 'purchase')),
  external_id text check (char_length(external_id) <= 120),
  amount numeric(12, 2),
  source text not null default 'manual',
  created_at timestamptz not null default now()
);
create index if not exists conversions_code on public.conversions (ref_code);
-- the same user can't be counted twice for the same brand
create unique index if not exists conversions_once on public.conversions (brand_id, event, external_id) where external_id is not null;

alter table public.brand_keys enable row level security;
alter table public.link_clicks enable row level security;
alter table public.conversions enable row level security;
drop policy if exists keys_admin on public.brand_keys;
create policy keys_admin on public.brand_keys for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists clicks_admin on public.link_clicks;
create policy clicks_admin on public.link_clicks for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists conv_admin on public.conversions;
create policy conv_admin on public.conversions for all using (public.is_admin()) with check (public.is_admin());
revoke all on public.brand_keys, public.link_clicks, public.conversions from anon;
grant select, insert, update, delete on public.brand_keys, public.link_clicks, public.conversions to authenticated;

-- Someone opened a creator link: count the click (once per visitor per day) and return where to send them
create or replace function public.track_click(p_code text, p_visitor text default '') returns text
language plpgsql security definer set search_path = public as $$
declare j record; v text := left(coalesce(p_visitor, ''), 64);
begin
  select qj.ref_code, q.slug, coalesce(nullif(q.destination_url, ''), b.url) as url into j
  from public.quest_joins qj join public.quests q on q.id = qj.quest_id join public.brands b on b.id = q.brand_id
  where qj.ref_code = lower(btrim(p_code)) and q.published;
  if not found then return null; end if;
  if v <> '' and not exists (select 1 from public.link_clicks where ref_code = j.ref_code and visitor = v and clicked_at > now() - interval '1 day') then
    insert into public.link_clicks (ref_code, visitor) values (j.ref_code, v);
  end if;
  if j.url is null then return null; end if;
  return j.url || case when position('?' in j.url) > 0 then '&' else '?' end
    || 'ref=' || j.ref_code || '&utm_source=edencreators&utm_medium=creator&utm_campaign=' || j.slug;
end $$;

-- The product reports a sign-up (or purchase) that came through a creator link
create or replace function public.record_conversion(p_key text, p_ref text, p_event text default 'signup', p_external_id text default null, p_amount numeric default null) returns boolean
language plpgsql security definer set search_path = public as $$
declare bid uuid; code text;
begin
  select q.brand_id, qj.ref_code into bid, code from public.quest_joins qj join public.quests q on q.id = qj.quest_id where qj.ref_code = lower(btrim(p_ref));
  if not found then return false; end if;
  if not exists (select 1 from public.brand_keys where brand_id = bid and postback_key = p_key) then raise exception 'Invalid key'; end if;
  insert into public.conversions (brand_id, ref_code, event, external_id, amount, source)
  values (bid, code, coalesce(nullif(p_event, ''), 'signup'), nullif(btrim(coalesce(p_external_id, '')), ''), p_amount, 'postback')
  on conflict do nothing;
  return true;
end $$;

-- A creator's own link numbers
create or replace function public.my_link_stats() returns table (quest_id uuid, ref_code text, clicks bigint, signups bigint)
language sql security definer set search_path = public stable as $$
  select j.quest_id, j.ref_code,
    (select count(*) from public.link_clicks c where c.ref_code = j.ref_code),
    (select count(*) from public.conversions v where v.ref_code = j.ref_code and v.event = 'signup')
  from public.quest_joins j where j.user_id = auth.uid();
$$;

-- Admin: link numbers for everyone
create or replace function public.admin_link_stats() returns table (quest_id uuid, user_id uuid, ref_code text, clicks bigint, signups bigint, purchases bigint)
language plpgsql security definer set search_path = public stable as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  return query select j.quest_id, j.user_id, j.ref_code,
    (select count(*) from public.link_clicks c where c.ref_code = j.ref_code),
    (select count(*) from public.conversions v where v.ref_code = j.ref_code and v.event = 'signup'),
    (select count(*) from public.conversions v where v.ref_code = j.ref_code and v.event = 'purchase')
  from public.quest_joins j;
end $$;

revoke all on function public.track_click(text, text), public.record_conversion(text, text, text, text, numeric), public.my_link_stats(), public.admin_link_stats() from public;
grant execute on function public.track_click(text, text), public.record_conversion(text, text, text, text, numeric) to anon, authenticated;
grant execute on function public.my_link_stats(), public.admin_link_stats() to authenticated;

-- Leaderboard now includes sign-ups, and can rank by them
drop view if exists public.quest_leaderboard;
create view public.quest_leaderboard as
  with le as (
    select distinct on (e.submission_id, e.platform) e.*
    from public.engagement e
    order by e.submission_id, e.platform, e.checked_at desc, e.id desc
  ), vids as (
    select s.quest_id, s.user_id, count(distinct s.id) as videos,
           coalesce(sum(coalesce(le.views,0) + coalesce(le.likes,0) + coalesce(le.comments,0) + coalesce(le.shares,0) + coalesce(le.saves,0)), 0) as engagement,
           coalesce(sum(le.views), 0) as views, max(le.checked_at) as checked_at
    from public.submissions s
    join public.quests q on q.id = s.quest_id and q.published
    left join le on le.submission_id = s.id
    where s.status in ('approved', 'featured')
    group by s.quest_id, s.user_id
  ), sg as (
    select j.quest_id, j.user_id, count(c.id) as signups
    from public.quest_joins j join public.quests q on q.id = j.quest_id and q.published
    join public.conversions c on c.ref_code = j.ref_code and c.event = 'signup'
    group by j.quest_id, j.user_id
  ), t as (
    select coalesce(v.quest_id, sg.quest_id) as quest_id, coalesce(v.user_id, sg.user_id) as user_id,
           coalesce(v.videos, 0) as videos, coalesce(v.engagement, 0) as engagement, coalesce(v.views, 0) as views,
           v.checked_at, coalesce(sg.signups, 0) as signups
    from vids v full join sg on sg.quest_id = v.quest_id and sg.user_id = v.user_id
  )
  select t.quest_id, coalesce(nullif(p.display_name, ''), 'Creator') as creator, p.handle,
         t.videos, t.engagement, t.views, t.checked_at,
         rank() over (partition by t.quest_id order by case when q.rank_by = 'signups' then t.signups else t.engagement end desc) as rank,
         case when sum(t.engagement) over (partition by t.quest_id) > 0
              then round(t.engagement::numeric / sum(t.engagement) over (partition by t.quest_id), 6) else 0 end as share,
         t.signups
  from t join public.quests q on q.id = t.quest_id
  left join public.profiles p on p.id = t.user_id;
grant select on public.quest_leaderboard to anon, authenticated;
-- Placeholder link opens, sign-ups, and ad permissions for the team presentation.
-- Run after tracking.sql. Removed automatically by remove-placeholders.sql (it deletes the placeholder creators).
do $$
declare j record; n int; s int;
begin
  for j in select qj.ref_code, q.brand_id, q.end_at from public.quest_joins qj join public.quests q on q.id = qj.quest_id
           join auth.users u on u.id = qj.user_id where u.email like '%@placeholder.example' loop
    n := 15 + floor(random() * random() * 420)::int;
    insert into public.link_clicks (ref_code, visitor, clicked_at)
      select j.ref_code, md5(random()::text), least(now(), j.end_at) - random() * interval '6 days' from generate_series(1, n);
    s := floor(n * (0.03 + random() * 0.09))::int;
    insert into public.conversions (brand_id, ref_code, event, external_id, source, created_at)
      select j.brand_id, j.ref_code, 'signup', 'demo-' || md5(random()::text), 'postback', least(now(), j.end_at) - random() * interval '6 days' from generate_series(1, s);
    insert into public.conversions (brand_id, ref_code, event, external_id, amount, source, created_at)
      select j.brand_id, j.ref_code, 'purchase', 'demo-' || md5(random()::text), 299, 'postback', least(now(), j.end_at) - random() * interval '5 days' from generate_series(1, floor(s * random() * 0.3)::int);
  end loop;
end $$;

-- about 40% of placeholder videos allow ad use
alter table public.submissions disable trigger submissions_check;
alter table public.submissions disable trigger submissions_review;
update public.submissions s set ad_permission = random() < 0.4
from auth.users u where u.id = s.user_id and u.email like '%@placeholder.example';
alter table public.submissions enable trigger submissions_check;
alter table public.submissions enable trigger submissions_review;

-- sign-up rewards on a few campaigns, and one campaign ranked by sign-ups
insert into public.quest_rewards (quest_id, type, title, description, amount, quantity, sort)
select q.id, 'signup_bounty', 'Per sign-up', '', x.amount, x.cap, 5
from (values ('easier-day', 25, 400), ('first-internship', 20, 500), ('one-ask-done', 30, 300), ('pamilya-abroad', 25, 300), ('holiday-prep', 25, 400)) as x(slug, amount, cap)
join public.quests q on q.slug = x.slug
where not exists (select 1 from public.quest_rewards r where r.quest_id = q.id and r.type = 'signup_bounty');
update public.quests set rank_by = 'signups' where slug = 'first-internship';

select (select count(*) from public.link_clicks) as link_opens, (select count(*) from public.conversions where event = 'signup') as signups,
       (select count(*) from public.submissions where ad_permission) as ad_ready;

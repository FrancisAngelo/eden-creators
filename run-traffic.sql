-- Traffic from UTM links: who clicked, who signed up. Safe to run more than once.

-- 1. One row per visitor per UTM link per day (anonymous random visitor code, no personal data)
create table if not exists public.site_visits (
  id bigint generated always as identity primary key,
  source text not null,
  medium text not null default '',
  campaign text not null default '',
  visitor text not null,
  page text not null default '',
  visited_at timestamptz not null default now()
);
create index if not exists site_visits_src on public.site_visits (source, medium, campaign);
create unique index if not exists site_visits_daily on public.site_visits (source, medium, campaign, visitor, ((visited_at at time zone 'Asia/Manila')::date));
alter table public.site_visits enable row level security;
revoke all on public.site_visits from anon, authenticated;
drop policy if exists visits_admin on public.site_visits;
create policy visits_admin on public.site_visits for select using (public.is_admin());
grant select on public.site_visits to authenticated;

create or replace function public.track_visit(p_source text, p_medium text default '', p_campaign text default '', p_visitor text default '', p_page text default '')
returns void language plpgsql security definer set search_path = public as $$
declare s text := lower(left(btrim(coalesce(p_source, '')), 60)); v text := left(btrim(coalesce(p_visitor, '')), 64);
begin
  if s = '' or v = '' or s !~ '^[a-z0-9._ -]+$' then return; end if;
  insert into public.site_visits (source, medium, campaign, visitor, page)
  values (s, lower(left(btrim(coalesce(p_medium, '')), 60)), lower(left(btrim(coalesce(p_campaign, '')), 80)), v, left(coalesce(p_page, ''), 120))
  on conflict do nothing;
end $$;
grant execute on function public.track_visit(text, text, text, text, text) to anon, authenticated;

-- 2. Remember where each new account came from (first UTM link they used, sent with sign-up)
alter table public.profiles add column if not exists utm_source text;
alter table public.profiles add column if not exists utm_medium text;
alter table public.profiles add column if not exists utm_campaign text;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  insert into public.profiles (id, email, display_name, utm_source, utm_medium, utm_campaign)
  values (new.id, lower(new.email), split_part(new.email, '@', 1),
    nullif(lower(left(m ->> 'utm_source', 60)), ''), nullif(lower(left(m ->> 'utm_medium', 60)), ''), nullif(lower(left(m ->> 'utm_campaign', 80)), ''))
  on conflict (id) do update set email = excluded.email;
  return new;
end $$;

-- creators can't rewrite their own source later
create or replace function public.keep_signup_source() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    new.utm_source := old.utm_source; new.utm_medium := old.utm_medium; new.utm_campaign := old.utm_campaign;
  end if;
  return new;
end $$;
drop trigger if exists profiles_keep_source on public.profiles;
create trigger profiles_keep_source before update on public.profiles for each row execute function public.keep_signup_source();

-- 3. Admin report: clicks (unique visitors), sign-ups, joined a campaign, submitted a video
create or replace function public.admin_traffic() returns table (source text, medium text, campaign text, visitors bigint, signups bigint, joined bigint, submitted bigint, last_visit timestamptz)
language plpgsql security definer set search_path = public stable as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  return query
  with v as (select s.source, s.medium, s.campaign, count(distinct s.visitor) as visitors, max(s.visited_at) as last_visit from public.site_visits s group by 1, 2, 3),
  p as (
    select coalesce(pr.utm_source, '') as source, coalesce(pr.utm_medium, '') as medium, coalesce(pr.utm_campaign, '') as campaign,
      count(*) as signups,
      count(*) filter (where exists (select 1 from public.quest_joins j where j.user_id = pr.id)) as joined,
      count(*) filter (where exists (select 1 from public.submissions x where x.user_id = pr.id)) as submitted
    from public.profiles pr where pr.utm_source is not null group by 1, 2, 3)
  select coalesce(v.source, p.source), coalesce(v.medium, p.medium), coalesce(v.campaign, p.campaign),
    coalesce(v.visitors, 0), coalesce(p.signups, 0), coalesce(p.joined, 0), coalesce(p.submitted, 0), v.last_visit
  from v full join p on p.source = v.source and p.medium = v.medium and p.campaign = v.campaign
  order by 4 desc, 5 desc;
end $$;
revoke all on function public.admin_traffic() from anon;

select 'ok' as done;

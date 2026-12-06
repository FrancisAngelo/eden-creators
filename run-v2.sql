-- Eden Creators: per-platform creator links and full UTM tags.
-- Run after tracking.sql. Safe to run more than once.

alter table public.link_clicks add column if not exists platform text not null default '';
alter table public.conversions add column if not exists platform text not null default '';

-- Creator link opened: count it (once per visitor per day per platform) and return the destination with UTM tags
drop function if exists public.track_click(text, text);
create or replace function public.track_click(p_code text, p_visitor text default '', p_platform text default '') returns text
language plpgsql security definer set search_path = public as $$
declare j record; v text := left(coalesce(p_visitor, ''), 64);
  pf text := case when lower(coalesce(p_platform, '')) in ('tiktok', 'instagram', 'facebook', 'youtube', 'threads', 'x') then lower(p_platform) else '' end;
begin
  select qj.ref_code, q.slug, coalesce(nullif(q.destination_url, ''), b.url) as url into j
  from public.quest_joins qj join public.quests q on q.id = qj.quest_id join public.brands b on b.id = q.brand_id
  where qj.ref_code = lower(btrim(p_code)) and q.published;
  if not found then return null; end if;
  if v <> '' and not exists (select 1 from public.link_clicks where ref_code = j.ref_code and visitor = v and platform = pf and clicked_at > now() - interval '1 day') then
    insert into public.link_clicks (ref_code, visitor, platform) values (j.ref_code, v, pf);
  end if;
  if j.url is null then return null; end if;
  return j.url || case when position('?' in j.url) > 0 then '&' else '?' end
    || 'ref=' || j.ref_code
    || '&utm_source=' || coalesce(nullif(pf, ''), 'edencreators')
    || '&utm_medium=creator&utm_campaign=' || j.slug
    || '&utm_content=' || j.ref_code;
end $$;

-- The product reports a sign-up or purchase; p_platform is the utm_source it saw, if any
drop function if exists public.record_conversion(text, text, text, text, numeric);
create or replace function public.record_conversion(p_key text, p_ref text, p_event text default 'signup', p_external_id text default null, p_amount numeric default null, p_platform text default null) returns boolean
language plpgsql security definer set search_path = public as $$
declare bid uuid; code text;
  pf text := case when lower(coalesce(p_platform, '')) in ('tiktok', 'instagram', 'facebook', 'youtube', 'threads', 'x') then lower(p_platform) else '' end;
begin
  select q.brand_id, qj.ref_code into bid, code from public.quest_joins qj join public.quests q on q.id = qj.quest_id where qj.ref_code = lower(btrim(p_ref));
  if not found then return false; end if;
  if not exists (select 1 from public.brand_keys where brand_id = bid and postback_key = p_key) then raise exception 'Invalid key'; end if;
  insert into public.conversions (brand_id, ref_code, event, external_id, amount, source, platform)
  values (bid, code, coalesce(nullif(p_event, ''), 'signup'), nullif(btrim(coalesce(p_external_id, '')), ''), p_amount, 'postback', pf)
  on conflict do nothing;
  return true;
end $$;

-- A creator's own opens and sign-ups per campaign and platform: [[quest_id, platform, opens, signups], …]
create or replace function public.my_link_platforms() returns jsonb
language sql security definer set search_path = public stable as $$
  select coalesce(jsonb_agg(jsonb_build_array(quest_id, platform, opens, signups)), '[]'::jsonb) from (
    select j.quest_id, x.platform, sum(x.o) as opens, sum(x.s) as signups
    from public.quest_joins j
    join (select ref_code, platform, 1 as o, 0 as s from public.link_clicks
          union all select ref_code, platform, 0, 1 from public.conversions where event = 'signup') x on x.ref_code = j.ref_code
    where j.user_id = auth.uid()
    group by j.quest_id, x.platform
  ) t;
$$;

-- Admin charts: opens and conversions per hour, campaign and platform, as one JSON value
-- [[epochSeconds, quest_id, platform, opens, signups, purchases], …]
create or replace function public.admin_link_events(p_since timestamptz default null) returns jsonb
language plpgsql security definer set search_path = public stable as $$
declare out jsonb;
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  with ev as (
    select date_trunc('hour', c.clicked_at) as h, j.quest_id, c.platform, 1 as o, 0 as s, 0 as p
    from public.link_clicks c join public.quest_joins j on j.ref_code = c.ref_code
    where p_since is null or c.clicked_at >= p_since
    union all
    select date_trunc('hour', v.created_at), j.quest_id, v.platform, 0, (v.event = 'signup')::int, (v.event = 'purchase')::int
    from public.conversions v join public.quest_joins j on j.ref_code = v.ref_code
    where p_since is null or v.created_at >= p_since
  )
  select coalesce(jsonb_agg(jsonb_build_array(extract(epoch from h)::bigint, quest_id, platform, o, s, p) order by h), '[]'::jsonb) into out
  from (select h, quest_id, platform, sum(o) o, sum(s) s, sum(p) p from ev group by h, quest_id, platform) t;
  return out;
end $$;

revoke all on function public.track_click(text, text, text), public.record_conversion(text, text, text, text, numeric, text), public.my_link_platforms(), public.admin_link_events(timestamptz) from public;
grant execute on function public.track_click(text, text, text), public.record_conversion(text, text, text, text, numeric, text) to anon, authenticated;
grant execute on function public.my_link_platforms(), public.admin_link_events(timestamptz) to authenticated;
-- Placeholder only: give the placeholder link opens and sign-ups a platform, so the platform charts have data.
with pc as (select c.id, random() r from public.link_clicks c join public.quest_joins j on j.ref_code = c.ref_code join auth.users u on u.id = j.user_id where u.email like '%@placeholder.example' and c.platform = '')
update public.link_clicks c set platform = case when pc.r < 0.5 then 'tiktok' when pc.r < 0.75 then 'instagram' when pc.r < 0.87 then 'facebook' when pc.r < 0.92 then 'threads' when pc.r < 0.95 then 'youtube' else '' end
from pc where pc.id = c.id;
with pv as (select v.id, random() r from public.conversions v join public.quest_joins j on j.ref_code = v.ref_code join auth.users u on u.id = j.user_id where u.email like '%@placeholder.example' and v.platform = '')
update public.conversions v set platform = case when pv.r < 0.45 then 'tiktok' when pv.r < 0.75 then 'instagram' when pv.r < 0.88 then 'facebook' when pv.r < 0.93 then 'threads' when pv.r < 0.96 then 'youtube' else '' end
from pv where pv.id = v.id;
select platform, count(*) from public.link_clicks group by 1 order by 2 desc;

-- Traffic tab: also return the page each UTM link points to, so the admin table shows the exact link.
-- Optional: without it, the admin page rebuilds the link from the campaign name. Safe to run more than once.
drop function if exists public.admin_traffic();
create function public.admin_traffic() returns table (source text, medium text, campaign text, page text, visitors bigint, signups bigint, joined bigint, submitted bigint, last_visit timestamptz)
language plpgsql security definer set search_path = public stable as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  return query
  with v as (select s.source, s.medium, s.campaign, mode() within group (order by s.page) as page, count(distinct s.visitor) as visitors, max(s.visited_at) as last_visit from public.site_visits s group by 1, 2, 3),
  p as (
    select coalesce(pr.utm_source, '') as source, coalesce(pr.utm_medium, '') as medium, coalesce(pr.utm_campaign, '') as campaign,
      count(*) as signups,
      count(*) filter (where exists (select 1 from public.quest_joins j where j.user_id = pr.id)) as joined,
      count(*) filter (where exists (select 1 from public.submissions x where x.user_id = pr.id)) as submitted
    from public.profiles pr where pr.utm_source is not null group by 1, 2, 3)
  select coalesce(v.source, p.source), coalesce(v.medium, p.medium), coalesce(v.campaign, p.campaign), nullif(v.page, ''),
    coalesce(v.visitors, 0), coalesce(p.signups, 0), coalesce(p.joined, 0), coalesce(p.submitted, 0), v.last_visit
  from v full join p on p.source = v.source and p.medium = v.medium and p.campaign = v.campaign
  order by 5 desc, 6 desc;
end $$;
revoke all on function public.admin_traffic() from anon;

select 'ok' as done;

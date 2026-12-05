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

-- Grove: campaign page details, team-pick prizes, and removing the placeholder data.
-- Safe to run more than once.
alter table public.quests add column if not exists details jsonb not null default '{}'::jsonb;

alter table public.quest_rewards drop constraint if exists quest_rewards_type_check;
alter table public.quest_rewards add constraint quest_rewards_type_check
  check (type in ('fixed_prize', 'pool_share', 'bounty', 'commission', 'physical', 'signup_bounty', 'picked'));

-- Remove the placeholder campaigns, creators, videos, link opens and sign-ups.
delete from public.quests where slug in ('easier-day','made-in-60','one-ask-done','first-internship','taglish-hacks','week-one-build','deck-speedrun','interview-tips','edit-glow-up','pamilya-abroad','holiday-prep','plan-2027','campus-week','pilot-creators','my-1111','dream-internship');
delete from auth.users where email like '%@placeholder.example';

select (select count(*) from public.quests) as campaigns_left,
       (select count(*) from public.submissions) as videos_left,
       (select count(*) from public.link_clicks) as link_opens_left,
       (select count(*) from auth.users where email like '%@placeholder.example') as placeholder_users_left;

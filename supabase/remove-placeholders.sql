-- Removes the placeholder creators, their videos, and the placeholder campaigns.
begin;
delete from public.quests where slug in ('easier-day','made-in-60','one-ask-done','first-internship','taglish-hacks','week-one-build','deck-speedrun','interview-tips','edit-glow-up','pamilya-abroad','holiday-prep','plan-2027','campus-week','pilot-creators','my-1111','dream-internship');
delete from auth.users where email like '%@placeholder.example';
commit;

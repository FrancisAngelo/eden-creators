-- Onnit December draft: swap the raffle for ₱100 per approved video, first 50 videos.
do $do$
declare qid uuid;
begin
  select id into qid from public.quests where slug = 'onnit-december-2026';
  update public.quests set summary = 'Make short videos about how you use Onnit, your AI helper on Telegram and WhatsApp. Get ₱100 for each approved video (first 50), and the top 3 creators win cash prizes.' where id = qid;
  delete from public.quest_rewards where quest_id = qid and type in ('picked', 'bounty');
  insert into public.quest_rewards (quest_id, type, title, description, amount, quantity, sort) values (qid, 'bounty', 'Per approved video', '', 100, 50, 0);
end $do$;
select r.type, r.title, r.amount, r.rank_from, r.quantity from public.quest_rewards r join public.quests q on q.id = r.quest_id where q.slug = 'onnit-december-2026' order by r.sort;

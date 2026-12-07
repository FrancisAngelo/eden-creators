-- Go live: publish the Onnit December campaign.
update public.quests set published = true where slug = 'onnit-december-2026';
select slug, title, published, start_at, end_at from public.quests;

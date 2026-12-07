-- Cap paid videos at 5 per creator for the Onnit December campaign
update public.quests
set details = coalesce(details, '{}'::jsonb) || '{"paid_per_creator": 5}'::jsonb
where slug = 'onnit-december-2026';
select slug, details->>'paid_per_creator' as paid_per_creator from public.quests where slug = 'onnit-december-2026';

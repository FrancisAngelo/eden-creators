-- Onnit December: creators submit their post links; rewards shown as one prize pool
update public.quests
set details = coalesce(details, '{}'::jsonb) || '{"mode": "link", "hide_breakdown": true}'::jsonb,
    summary = 'Make short videos about how you use Onnit, your AI helper on Telegram and WhatsApp. Post them, submit the links, and compete for up to ₱10,000 in cash prizes.'
where slug = 'onnit-december-2026';
update public.quests set brief = replace(brief, 'so we can find your video', 'so the team can verify it') where slug = 'onnit-december-2026';
select slug, details ->> 'mode' as mode, details ->> 'hide_breakdown' as pool, summary from public.quests where slug = 'onnit-december-2026';

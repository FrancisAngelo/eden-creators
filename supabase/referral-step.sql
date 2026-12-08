-- Onnit December: show the /ugc referral link step in How to join
update public.quests
set details = coalesce(details, '{}'::jsonb) || jsonb_build_object(
  'referral_step', 'Get your Onnit referral link: type /ugc in your Onnit chat, then put the link in your bio.',
  'referral_info', 'You only earn the 10% commission on top-ups from people who sign up through your own referral link. No link in your bio, no commission.')
where slug = 'onnit-december-2026';
select details ->> 'referral_step' as step from public.quests where slug = 'onnit-december-2026';

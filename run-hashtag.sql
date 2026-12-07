-- Hashtag-only entries for Onnit December, and a finished profile before joining any campaign.
create or replace function public.check_join() returns trigger
language plpgsql security definer set search_path = public as $$
declare q public.quests;
begin
  select * into q from public.quests where id = new.quest_id;
  if not found or not q.published or now() > q.end_at then raise exception 'This campaign isn''t open.'; end if;
  if not exists (select 1 from public.profiles p where p.id = auth.uid() and coalesce(trim(p.display_name), '') <> ''
      and coalesce(nullif(trim(p.tiktok), ''), nullif(trim(p.instagram), ''), nullif(trim(p.facebook), ''), nullif(trim(p.threads), ''), nullif(trim(p.youtube), ''), nullif(trim(p.x), '')) is not null) then
    raise exception 'Set up your profile first: your name and at least one social account.';
  end if;
  new.user_id := auth.uid();
  return new;
end $$;

update public.quests set hashtags = '{#ADayWithOnnit}', brief = 'Make a short video about how Onnit helps in your real life: a busy day, a price check, a trip, a gift, a reminder that saved you.

Show your real Onnit chat on screen, keep it kwento-style, and end with "Try Onnit for free. Link in bio."

Put #ADayWithOnnit in your caption so we can find your video.

Open the full UGC Content Brief for hooks, ideas, and examples.', rules = 'Caption includes #ADayWithOnnit and tags @onnit.ai
Your Onnit referral link is in your bio',
  details = details || '{"mode": "hashtag", "tag_account": "@onnit.ai", "steps": ["Activate your Onnit: Open onnit.ai/r/3BJQFMZW7C and start a chat on Telegram or WhatsApp", "Get your referral link: Type /ugc in your Onnit chat, then add your referral link to your bio", "Set up your Grove profile: Sign in with your email and add the accounts you''ll post from", "Join this campaign: Tap Join. That''s all the sign-up there is", "Post with #ADayWithOnnit: Post on Facebook, Instagram, Threads, or TikTok, tag @onnit.ai, and add #ADayWithOnnit. We''ll find it"], "faq": ["How do I get my referral link?\nStart Onnit at onnit.ai/r/3BJQFMZW7C, then type /ugc in your Onnit chat on Telegram or WhatsApp. Put that link in your bio before you post.", "How does the 10% commission work?\nYou earn 10% on eligible payments from people who joined through your referral link, for 1 year. Type /refer in Onnit to see your sign-ups and top-ups, and /cashout to check your balance. You can withdraw once you reach ₱500.", "What can I say Onnit does?\nAnything on the What Onnit can do tab, as long as you try it yourself first and show it working in your real Onnit chat. Onnit always asks before it sends or spends anything, so if your video shows one of those, include the approval step. Don''t claim features that aren''t on that list, like buying things for you, posting to your socials, making videos, or managing your calendar.", "Can I use trending music?\nYes, as long as it''s from the platform''s own sound library. Unlicensed music can get your video muted or removed."]}'::jsonb
where slug = 'onnit-december-2026';
select slug, hashtags, details->>'mode' as mode, published from public.quests;

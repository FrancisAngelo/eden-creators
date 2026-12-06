-- Placeholder only: give the placeholder link opens and sign-ups a platform, so the platform charts have data.
with pc as (select c.id, random() r from public.link_clicks c join public.quest_joins j on j.ref_code = c.ref_code join auth.users u on u.id = j.user_id where u.email like '%@placeholder.example' and c.platform = '')
update public.link_clicks c set platform = case when pc.r < 0.5 then 'tiktok' when pc.r < 0.75 then 'instagram' when pc.r < 0.87 then 'facebook' when pc.r < 0.92 then 'threads' when pc.r < 0.95 then 'youtube' else '' end
from pc where pc.id = c.id;
with pv as (select v.id, random() r from public.conversions v join public.quest_joins j on j.ref_code = v.ref_code join auth.users u on u.id = j.user_id where u.email like '%@placeholder.example' and v.platform = '')
update public.conversions v set platform = case when pv.r < 0.45 then 'tiktok' when pv.r < 0.75 then 'instagram' when pv.r < 0.88 then 'facebook' when pv.r < 0.93 then 'threads' when pv.r < 0.96 then 'youtube' else '' end
from pv where pv.id = v.id;
select platform, count(*) from public.link_clicks group by 1 order by 2 desc;

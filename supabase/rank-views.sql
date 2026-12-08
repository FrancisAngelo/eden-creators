-- Leaderboards can rank by total views. Onnit December ranks by views.
alter table public.quests drop constraint if exists quests_rank_by_check;
alter table public.quests add constraint quests_rank_by_check check (rank_by in ('engagement', 'signups', 'views'));

create or replace view public.quest_leaderboard as
WITH le AS (
  SELECT DISTINCT ON (e.submission_id, e.platform) e.id, e.submission_id, e.platform, e.views, e.likes, e.comments, e.shares, e.saves, e.note, e.source, e.checked_at
  FROM engagement e ORDER BY e.submission_id, e.platform, e.checked_at DESC, e.id DESC
), vids AS (
  SELECT s.quest_id, s.user_id, count(DISTINCT s.id) AS videos,
    COALESCE(sum(COALESCE(le.views, 0::bigint) + COALESCE(le.likes, 0::bigint) + COALESCE(le.comments, 0::bigint) + COALESCE(le.shares, 0::bigint) + COALESCE(le.saves, 0::bigint)), 0::numeric) AS engagement,
    COALESCE(sum(le.views), 0::numeric) AS views, max(le.checked_at) AS checked_at
  FROM submissions s JOIN quests q_1 ON q_1.id = s.quest_id AND q_1.published LEFT JOIN le ON le.submission_id = s.id
  WHERE s.status = ANY (ARRAY['approved'::text, 'featured'::text]) GROUP BY s.quest_id, s.user_id
), sg AS (
  SELECT j.quest_id, j.user_id, count(c.id) AS signups
  FROM quest_joins j JOIN quests q_1 ON q_1.id = j.quest_id AND q_1.published JOIN conversions c ON c.ref_code = j.ref_code AND c.event = 'signup'::text
  GROUP BY j.quest_id, j.user_id
), t AS (
  SELECT COALESCE(v.quest_id, sg.quest_id) AS quest_id, COALESCE(v.user_id, sg.user_id) AS user_id, COALESCE(v.videos, 0::bigint) AS videos,
    COALESCE(v.engagement, 0::numeric) AS engagement, COALESCE(v.views, 0::numeric) AS views, v.checked_at, COALESCE(sg.signups, 0::bigint) AS signups
  FROM vids v FULL JOIN sg ON sg.quest_id = v.quest_id AND sg.user_id = v.user_id
)
SELECT t.quest_id, COALESCE(NULLIF(p.display_name, ''::text), 'Creator'::text) AS creator, p.handle, t.videos, t.engagement, t.views, t.checked_at,
  rank() OVER (PARTITION BY t.quest_id ORDER BY (CASE WHEN q.rank_by = 'signups'::text THEN t.signups::numeric WHEN q.rank_by = 'views'::text THEN t.views ELSE t.engagement END) DESC,
    (CASE WHEN q.rank_by = 'views'::text THEN t.engagement ELSE 0::numeric END) DESC) AS rank,
  CASE WHEN sum(t.engagement) OVER (PARTITION BY t.quest_id) > 0::numeric THEN round(t.engagement / sum(t.engagement) OVER (PARTITION BY t.quest_id), 6) ELSE 0::numeric END AS share,
  t.signups
FROM t JOIN quests q ON q.id = t.quest_id LEFT JOIN profiles p ON p.id = t.user_id;

update public.quests set rank_by = 'views' where slug = 'onnit-december-2026';
select slug, rank_by from public.quests where slug = 'onnit-december-2026';

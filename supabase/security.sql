-- Grove security hardening (QA, Dec 2026). Safe to run more than once.

-- 1. Admin rights belong to an account ID, not to an email in the sign-in token.
--    (With "Confirm email" off, anyone could sign up with an unused admin email.)
alter table public.admins add column if not exists user_id uuid unique references auth.users (id) on delete cascade;
update public.admins a set user_id = u.id from auth.users u where a.user_id is null and lower(u.email) = a.email;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- Adding a teammate: they must already have a Grove account; we bind the row to that account.
create or replace function public.bind_admin() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.email := lower(btrim(new.email));
  select id into new.user_id from auth.users where lower(email) = new.email;
  if new.user_id is null then raise exception 'No Grove account uses %. Ask them to create one first, then add them.', new.email; end if;
  return new;
end $$;
drop trigger if exists admins_bind on public.admins;
create trigger admins_bind before insert or update on public.admins for each row execute function public.bind_admin();

-- 2. Brand postback keys: store only a hash. Nobody can read a key back, admins included.
alter table public.brand_keys add column if not exists key_hash text;
update public.brand_keys set key_hash = encode(extensions.digest(postback_key, 'sha256'), 'hex')
  where key_hash is null and postback_key is not null;
alter table public.brand_keys alter column postback_key drop not null;
alter table public.brand_keys alter column postback_key drop default;
update public.brand_keys set postback_key = null;

drop policy if exists keys_admin on public.brand_keys;
revoke all on public.brand_keys from anon, authenticated;

create or replace function public.make_brand_key() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.brand_keys (brand_id, key_hash)
  values (new.id, encode(extensions.digest(encode(extensions.gen_random_bytes(16), 'hex'), 'sha256'), 'hex'))
  on conflict do nothing;
  return new;
end $$;

-- Admin makes a new key for a brand. It is shown once; the old key stops working.
create or replace function public.admin_new_brand_key(p_brand uuid) returns text
language plpgsql security definer set search_path = public as $$
declare k text := encode(extensions.gen_random_bytes(20), 'hex');
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  insert into public.brand_keys (brand_id, key_hash, created_at) values (p_brand, encode(extensions.digest(k, 'sha256'), 'hex'), now())
  on conflict (brand_id) do update set key_hash = excluded.key_hash, postback_key = null, created_at = now();
  return k;
end $$;

-- Which brands have a key, and since when (no key material)
create or replace function public.admin_brand_key_dates() returns table (brand_id uuid, created_at timestamptz)
language plpgsql security definer set search_path = public stable as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  return query select k.brand_id, k.created_at from public.brand_keys k where k.key_hash is not null;
end $$;
revoke all on function public.admin_new_brand_key(uuid) from anon;
revoke all on function public.admin_brand_key_dates() from anon;

create or replace function public.record_conversion(p_key text, p_ref text, p_event text default 'signup', p_external_id text default null, p_amount numeric default null, p_platform text default null) returns boolean
language plpgsql security definer set search_path = public as $$
declare bid uuid; code text;
  pf text := case when lower(coalesce(p_platform, '')) in ('tiktok', 'instagram', 'facebook', 'youtube', 'threads', 'x') then lower(p_platform) else '' end;
begin
  select q.brand_id, qj.ref_code into bid, code from public.quest_joins qj join public.quests q on q.id = qj.quest_id where qj.ref_code = lower(btrim(p_ref));
  if not found then return false; end if;
  if coalesce(p_key, '') = '' or not exists (select 1 from public.brand_keys where brand_id = bid and key_hash = encode(extensions.digest(p_key, 'sha256'), 'hex')) then
    raise exception 'Invalid key';
  end if;
  insert into public.conversions (brand_id, ref_code, event, external_id, amount, source, platform)
  values (bid, code, coalesce(nullif(p_event, ''), 'signup'), nullif(btrim(coalesce(p_external_id, '')), ''), p_amount, 'postback', pf)
  on conflict do nothing;
  return true;
end $$;

-- 3. Creator links may only send people to http(s) addresses.
alter table public.quests drop constraint if exists quests_destination_http;
alter table public.quests add constraint quests_destination_http check (destination_url is null or destination_url = '' or destination_url ~* '^https?://') not valid;
alter table public.brands drop constraint if exists brands_url_http;
alter table public.brands add constraint brands_url_http check (url is null or url = '' or url ~* '^https?://') not valid;

-- 4. Group chat invite links are only for creators who joined (and admins). They live in their own table.
create table if not exists public.quest_chat (
  quest_id uuid primary key references public.quests (id) on delete cascade,
  telegram_url text check (telegram_url is null or telegram_url ~* '^https://'),
  whatsapp_url text check (whatsapp_url is null or whatsapp_url ~* '^https://'),
  updated_at timestamptz not null default now()
);
alter table public.quest_chat enable row level security;
drop policy if exists chat_read on public.quest_chat;
create policy chat_read on public.quest_chat for select using (
  public.is_admin() or exists (select 1 from public.quest_joins j where j.quest_id = quest_chat.quest_id and j.user_id = auth.uid()));
drop policy if exists chat_write on public.quest_chat;
create policy chat_write on public.quest_chat for all using (public.is_admin()) with check (public.is_admin());
revoke all on public.quest_chat from anon;
grant select, insert, update, delete on public.quest_chat to authenticated;

insert into public.quest_chat (quest_id, telegram_url, whatsapp_url)
select id, nullif(details ->> 'telegram_url', ''), nullif(details ->> 'whatsapp_url', '') from public.quests
where coalesce(details ->> 'telegram_url', details ->> 'whatsapp_url', '') <> ''
on conflict (quest_id) do update set telegram_url = excluded.telegram_url, whatsapp_url = excluded.whatsapp_url, updated_at = now();
update public.quests set details = details - 'telegram_url' - 'whatsapp_url' where details ? 'telegram_url' or details ? 'whatsapp_url';
drop function if exists public.quest_chat_links(uuid);

-- 5. Creator link redirect: only ever return an http(s) address; tag traffic as grove, not the old name.
create or replace function public.track_click(p_code text, p_visitor text default '', p_platform text default '') returns text
language plpgsql security definer set search_path = public as $$
declare j record; v text := left(coalesce(p_visitor, ''), 64);
  pf text := case when lower(coalesce(p_platform, '')) in ('tiktok', 'instagram', 'facebook', 'youtube', 'threads', 'x') then lower(p_platform) else '' end;
begin
  select qj.ref_code, q.slug, coalesce(nullif(q.destination_url, ''), b.url) as url into j
  from public.quest_joins qj join public.quests q on q.id = qj.quest_id join public.brands b on b.id = q.brand_id
  where qj.ref_code = lower(btrim(p_code)) and q.published;
  if not found then return null; end if;
  if v <> '' and not exists (select 1 from public.link_clicks where ref_code = j.ref_code and visitor = v and platform = pf and clicked_at > now() - interval '1 day') then
    insert into public.link_clicks (ref_code, visitor, platform) values (j.ref_code, v, pf);
  end if;
  if j.url is null or j.url !~* '^https?://[^/\s]+' then return null; end if;
  return j.url || case when position('?' in j.url) > 0 then '&' else '?' end
    || 'ref=' || j.ref_code
    || '&utm_source=' || coalesce(nullif(pf, ''), 'grove')
    || '&utm_medium=creator&utm_campaign=' || j.slug
    || '&utm_content=' || j.ref_code;
end $$;

-- Campaigns that have group chats say so publicly (without the links)
update public.quests q set details = coalesce(q.details, '{}'::jsonb) || '{"has_chat": true}'::jsonb
  where exists (select 1 from public.quest_chat c where c.quest_id = q.id and coalesce(c.telegram_url, c.whatsapp_url) is not null);

-- Checks
select (select count(*) from public.admins where user_id is null) as admins_unbound,
       (select count(*) from public.brand_keys where key_hash is null) as keys_without_hash,
       (select count(*) from public.brand_keys where postback_key is not null) as plaintext_keys_left,
       (select count(*) from public.quest_chat) as chat_rows,
       (select count(*) from public.quests where details ? 'telegram_url' or details ? 'whatsapp_url') as public_chat_links_left;

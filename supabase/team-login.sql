-- Eden Creators: shared team login for the admin page (username "admin").
-- Run once in Supabase SQL Editor. The database generates a random password and shows it in the results.
-- Save it somewhere safe. To make a new password later, run reset-team-login at the bottom.

with p as (
  select translate(encode(extensions.gen_random_bytes(15), 'base64'), '+/=', 'kQz') as pw, gen_random_uuid() as id
), u as (
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token)
  select '00000000-0000-0000-0000-000000000000', p.id, 'authenticated', 'authenticated', 'admin@edencreators.team',
    extensions.crypt(p.pw, extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"name":"Eden team"}'::jsonb,
    now(), now(), '', '', '', ''
  from p returning id
), i as (
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  select gen_random_uuid(), p.id, p.id::text, jsonb_build_object('sub', p.id::text, 'email', 'admin@edencreators.team', 'email_verified', true), 'email', now(), now(), now()
  from p returning id
), a as (
  insert into public.admins (email) values ('admin@edencreators.team') on conflict (email) do nothing returning email
)
select 'admin' as username, pw as password from p;

-- reset-team-login (run on its own to replace the password):
-- with p as (select translate(encode(extensions.gen_random_bytes(15), 'base64'), '+/=', 'kQz') as pw)
-- update auth.users set encrypted_password = extensions.crypt((select pw from p), extensions.gen_salt('bf')), updated_at = now()
-- where email = 'admin@edencreators.team' returning 'admin' as username, (select pw from p) as password;

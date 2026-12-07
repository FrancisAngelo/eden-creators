-- Admins must finish two-step login (authenticator code) before admin powers apply.
create or replace function public.admin_listed() returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and exists (select 1 from public.admins where user_id = auth.uid());
$$;
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null
    and coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
    and exists (select 1 from public.admins where user_id = auth.uid());
$$;
select 'ok' as done;

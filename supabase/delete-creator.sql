-- Admin > Creators: delete a creator's account. Safe to run more than once.
-- Removes their sign-in account; their profile, campaign joins, creator links, clicks, sign-ups and videos are removed with it.
-- Admin accounts can't be deleted this way (remove them from Team first).
create or replace function public.admin_delete_creator(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  if p_user is null then raise exception 'No creator given'; end if;
  if p_user = auth.uid() then raise exception 'You can''t delete your own account here'; end if;
  if exists (select 1 from public.admins a where a.user_id = p_user) then raise exception 'This person is an admin. Remove them from Team first.'; end if;
  delete from auth.users where id = p_user;
  if not found then raise exception 'Creator not found'; end if;
end $$;
revoke all on function public.admin_delete_creator(uuid) from public, anon;
grant execute on function public.admin_delete_creator(uuid) to authenticated;

select 'ok' as done;

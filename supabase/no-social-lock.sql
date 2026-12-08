-- Creators can edit their social accounts any time (no 7-day lock). Changes are still timestamped for review.
create or replace function public.socials_cooldown() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.tiktok is distinct from old.tiktok or new.instagram is distinct from old.instagram or new.facebook is distinct from old.facebook
     or new.youtube is distinct from old.youtube or new.threads is distinct from old.threads or new.x is distinct from old.x then
    new.socials_updated_at := now();
  else
    new.socials_updated_at := old.socials_updated_at;
  end if;
  return new;
end $$;
select 'ok' as done;

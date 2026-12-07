-- Social accounts can change once every 7 days (admins exempt)
alter table public.profiles add column if not exists socials_updated_at timestamptz;

create or replace function public.socials_cooldown() returns trigger language plpgsql security definer set search_path = public as $$
declare changed bool; had bool;
begin
  if auth.uid() is null or public.is_admin() then return new; end if;
  changed := new.tiktok is distinct from old.tiktok or new.instagram is distinct from old.instagram
          or new.facebook is distinct from old.facebook or new.youtube is distinct from old.youtube
          or new.threads is distinct from old.threads or new.x is distinct from old.x;
  had := coalesce(old.tiktok, old.instagram, old.facebook, old.youtube, old.threads, old.x) is not null;
  if not changed then new.socials_updated_at := old.socials_updated_at; return new; end if;
  if had and old.socials_updated_at is not null and old.socials_updated_at > now() - interval '7 days' then
    raise exception 'socials_cooldown until %', to_char(old.socials_updated_at + interval '7 days', 'YYYY-MM-DD');
  end if;
  new.socials_updated_at := now();
  return new;
end $$;

drop trigger if exists profiles_socials_cooldown on public.profiles;
create trigger profiles_socials_cooldown before update on public.profiles for each row execute function public.socials_cooldown();

select column_name from information_schema.columns where table_name = 'profiles' and column_name = 'socials_updated_at';

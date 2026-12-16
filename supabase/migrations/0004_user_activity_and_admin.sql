-- SYNTH accounts: user activity tracking + admin idle-account management
-- Run this in the Supabase SQL editor after 0003_account_deletion.sql.

alter table public.profiles
  add column if not exists last_active_at timestamptz,
  add column if not exists chat_count integer not null default 0,
  add column if not exists build_count integer not null default 0,
  add column if not exists interactions_count integer not null default 0,
  add column if not exists last_mode text,
  add column if not exists warned_at timestamptz,
  add column if not exists scheduled_deletion_at timestamptz;

create index if not exists profiles_last_active_idx on public.profiles (last_active_at);

-- Touch the signed-in user's profile on activity. Uses auth.uid(), so it only ever
-- updates the caller's own row. Granted to authenticated users.
create or replace function public.touch_profile(p_mode text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return;
  end if;
  insert into public.profiles (id, email, last_active_at, chat_count, build_count, interactions_count, last_mode)
  values (
    auth.uid(),
    null,
    now(),
    case when p_mode = 'chat' then 1 else 0 end,
    case when p_mode = 'build' then 1 else 0 end,
    1,
    p_mode
  )
  on conflict (id) do update set
    last_active_at = now(),
    chat_count = public.profiles.chat_count + case when p_mode = 'chat' then 1 else 0 end,
    build_count = public.profiles.build_count + case when p_mode = 'build' then 1 else 0 end,
    interactions_count = public.profiles.interactions_count + 1,
    last_mode = p_mode,
    updated_at = now();
  -- A user who is active again is no longer pending deletion.
  update public.profiles
  set warned_at = null, scheduled_deletion_at = null, updated_at = now()
  where id = auth.uid() and warned_at is not null;
end;
$$;

revoke all on function public.touch_profile(text) from public;
grant execute on function public.touch_profile(text) to authenticated;

-- Admin read of all profiles (bypasses RLS). Gated by the app's admin check.
create or replace function public.admin_list_profiles()
returns setof public.profiles
language sql
security definer
set search_path = public
as $$
  select * from public.profiles order by last_active_at desc nulls last, created_at desc;
$$;

revoke all on function public.admin_list_profiles() from public;
grant execute on function public.admin_list_profiles() to anon;
grant execute on function public.admin_list_profiles() to authenticated;

-- Admin delete of an auth user (cascades to profile/chats/projects).
create or replace function public.admin_delete_user(target uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if target is null then
    raise exception 'missing target';
  end if;
  delete from auth.users where id = target;
end;
$$;

revoke all on function public.admin_delete_user(uuid) from public;
grant execute on function public.admin_delete_user(uuid) to anon;
grant execute on function public.admin_delete_user(uuid) to authenticated;

-- Admin update of warning/deletion schedule fields for a profile.
create or replace function public.admin_set_profile_schedule(target uuid, p_warned_at timestamptz, p_scheduled timestamptz)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if target is null then
    raise exception 'missing target';
  end if;
  update public.profiles
  set warned_at = p_warned_at,
      scheduled_deletion_at = p_scheduled,
      updated_at = now()
  where id = target;
end;
$$;

revoke all on function public.admin_set_profile_schedule(uuid, timestamptz, timestamptz) from public;
grant execute on function public.admin_set_profile_schedule(uuid, timestamptz, timestamptz) to anon;
grant execute on function public.admin_set_profile_schedule(uuid, timestamptz, timestamptz) to authenticated;

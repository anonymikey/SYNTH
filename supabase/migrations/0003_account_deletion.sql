-- SYNTH accounts: account deletion
-- Run this in the Supabase SQL editor after 0002_chats_projects.sql.
-- A signed-in user can delete their own auth account. The cascade removes their
-- profile, chats and projects. No service-role key is needed on the server.

create or replace function public.delete_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

create or replace function public.delete_user()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.delete_account() from public;
revoke all on function public.delete_user() from public;
grant execute on function public.delete_account() to authenticated;
grant execute on function public.delete_user() to authenticated;

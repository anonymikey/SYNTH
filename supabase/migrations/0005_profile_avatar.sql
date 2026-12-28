-- SYNTH accounts: profile picture and display name
-- Run this in the Supabase SQL editor after 0004_user_activity_and_admin.sql.

alter table public.profiles
  add column if not exists display_name text,
  add column if not exists avatar_url text;

-- Keep avatar payloads bounded at the database level as well.
alter table public.profiles
  drop constraint if exists profiles_avatar_url_length,
  add constraint profiles_avatar_url_length check (avatar_url is null or char_length(avatar_url) <= 300000);

-- Allow users to update their own profile fields (already covered by profiles_update_own).
-- No new policies needed.
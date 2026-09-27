-- ─────────────────────────────────────────────────────────────
-- PROFILE SETTINGS + ADMIN DELETES
--
--  1. A person controls how they appear on their dot card:
--       custom_avatar_url  a photo they uploaded instead of the Google one
--       photo_removed      they deleted their photo (header + dot card show a letter)
--       hide_photo         keep the photo for themselves, hide it on the public dot card
--       hide_note          hide their note on the public dot card
--     avatar_url (Google) is refreshed on every sign-in, which is why "removed" is a
--     separate flag rather than clearing avatar_url.
--
--  2. The admin can delete a dot (the person keeps their account and can light a new
--     one) or a whole account (everything they ever put on the site goes).
--     Both are one SQL function each, so a delete can never half-happen.
--
--  3. admin_actions keeps a record of every delete: who, what, and the reason given.
-- ─────────────────────────────────────────────────────────────

alter table public.users add column if not exists custom_avatar_url text;
alter table public.users add column if not exists photo_removed    boolean not null default false;
alter table public.users add column if not exists hide_photo       boolean not null default false;
alter table public.users add column if not exists hide_note        boolean not null default false;

-- dots.note had no length rule of its own (only orders.note did); editing needs one.
alter table public.dots drop constraint if exists dots_note_len;
alter table public.dots add  constraint dots_note_len check (note is null or char_length(note) <= 140);

-- ── state_counts must go DOWN when a dot is deleted (it only ever went up) ──────
create or replace function public.drop_state_count() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.state_counts set dots = greatest(dots - 1, 0) where state = old.state;
  return old;
end $$;

drop trigger if exists dots_drop_state on public.dots;
create trigger dots_drop_state after delete on public.dots
  for each row execute function public.drop_state_count();

-- ── audit log ──────────────────────────────────────────────────────────────────
create table if not exists public.admin_actions (
  id          bigint generated always as identity primary key,
  admin_id    uuid,
  kind        text not null check (kind in ('delete_user', 'delete_dot')),
  target      text not null,          -- user id or dot number
  email       text,                   -- who was told (kept after the user row is gone)
  name        text,
  reason      text not null check (char_length(reason) between 1 and 500),
  created_at  timestamptz not null default now()
);
alter table public.admin_actions enable row level security;
revoke all on public.admin_actions from public, anon, authenticated;

-- ── delete one dot ─────────────────────────────────────────────────────────────
-- The account stays. With no dot, the person can light a fresh one next time.
create or replace function public.admin_delete_dot(p_dot bigint)
returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.dots where id = p_dot) then
    return false;
  end if;
  delete from public.reports where dot_id = p_dot;
  update public.dots set referred_by = null where referred_by = p_dot;
  delete from public.dots where id = p_dot;
  return true;
end $$;

-- ── delete a whole account ─────────────────────────────────────────────────────
-- Order matters: everything that points AT the user (or at their dots/messages)
-- goes first, then the user row itself. Admin accounts can never be deleted here.
create or replace function public.admin_delete_user(p_user uuid)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  d bigint;
begin
  if not exists (select 1 from public.users where id = p_user) then
    return false;
  end if;
  if exists (select 1 from public.users where id = p_user and is_admin) then
    raise exception 'ADMIN_PROTECTED';
  end if;

  -- their dots (and anything that points at them)
  for d in select id from public.dots where user_id = p_user loop
    perform public.admin_delete_dot(d);
  end loop;

  -- their conversations: reports on those messages first, then the threads
  -- (messages go with them via ON DELETE CASCADE)
  delete from public.reports
   where message_id in (
     select m.id from public.messages m
       join public.conversations c on c.id = m.conversation_id
      where c.user_a = p_user or c.user_b = p_user);
  delete from public.conversations where user_a = p_user or user_b = p_user;

  delete from public.reports      where reporter_id = p_user;
  delete from public.user_blocks  where blocker_id = p_user or blocked_id = p_user;
  update public.tips set user_id = null where user_id = p_user;
  delete from public.orders       where user_id = p_user;
  delete from public.users        where id = p_user;
  return true;
end $$;

revoke execute on function public.admin_delete_dot(bigint)  from public, anon, authenticated;
revoke execute on function public.admin_delete_user(uuid)   from public, anon, authenticated;
revoke execute on function public.drop_state_count()        from public, anon, authenticated;
grant  execute on function public.admin_delete_dot(bigint)  to service_role;
grant  execute on function public.admin_delete_user(uuid)   to service_role;

-- ── public bucket for uploaded profile photos ─────────────────────────────────
-- Only our server writes to it (secret key). Small images only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 300000, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = true, file_size_limit = 300000,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

-- Chismisan Hub guest backend setup
-- Safe to re-run: paste the whole file into the Supabase SQL editor and run it.
-- If you ran an older version of this file, running this one upgrades it.

create extension if not exists pgcrypto;

create table if not exists public.room_messages (
  id uuid primary key default gen_random_uuid(),
  room_id text not null,
  guest_id uuid not null,
  nickname text not null check (char_length(nickname) between 1 and 14),
  body text not null check (char_length(body) between 1 and 300),
  created_at timestamptz not null default now()
);
create index if not exists room_messages_room_created_idx on public.room_messages(room_id, created_at desc);

create table if not exists public.room_reports (
  id uuid primary key default gen_random_uuid(),
  room_id text not null,
  reporter_guest_id uuid not null,
  reported_nickname text not null,
  reason text not null default 'User report',
  created_at timestamptz not null default now()
);
-- Extra context so reports can actually be acted on.
alter table public.room_reports add column if not exists reported_guest_id uuid;
alter table public.room_reports add column if not exists message_body text;

-- Only the real rooms are allowed: "general" and "h0".."h18".
-- NOT VALID keeps any old rows from blocking this script; new rows are still checked.
alter table public.room_messages drop constraint if exists room_messages_room_id_valid;
alter table public.room_messages add constraint room_messages_room_id_valid
  check (room_id ~ '^(general|h(1[0-8]|[0-9]))$') not valid;
alter table public.room_reports drop constraint if exists room_reports_room_id_valid;
alter table public.room_reports add constraint room_reports_room_id_valid
  check (room_id ~ '^(general|h(1[0-8]|[0-9]))$') not valid;

alter table public.room_messages enable row level security;
alter table public.room_reports enable row level security;

drop policy if exists "Guests can read room messages" on public.room_messages;
create policy "Guests can read room messages" on public.room_messages
  for select to anon using (true);

drop policy if exists "Guests can post room messages" on public.room_messages;
create policy "Guests can post room messages" on public.room_messages
  for insert to anon with check (
    room_id ~ '^(general|h(1[0-8]|[0-9]))$'
    and char_length(nickname) between 1 and 14
    and char_length(body) between 1 and 300
  );

-- Reports are write-only for guests; read them in the Supabase dashboard.
drop policy if exists "Guests can submit reports" on public.room_reports;
create policy "Guests can submit reports" on public.room_reports
  for insert to anon with check (
    room_id ~ '^(general|h(1[0-8]|[0-9]))$'
    and char_length(reported_nickname) between 1 and 40
    and char_length(reason) between 1 and 200
    and (message_body is null or char_length(message_body) <= 300)
  );

-- Live database events for messages
do $$ begin
  alter publication supabase_realtime add table public.room_messages;
exception when duplicate_object then null;
end $$;

-- Keep storage under control: delete messages older than 7 days.
create or replace function public.prune_room_messages() returns void
language sql security definer set search_path = public as $$
  delete from public.room_messages where created_at < now() - interval '7 days';
$$;
revoke all on function public.prune_room_messages() from public, anon, authenticated;

-- To run it automatically, enable the pg_cron extension in the Supabase dashboard
-- (Database > Extensions), then run this once:
--   select cron.schedule('prune-room-messages', '17 3 * * *', 'select public.prune_room_messages()');

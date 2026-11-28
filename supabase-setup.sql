-- Chismisan Hub guest backend setup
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

alter table public.room_messages enable row level security;
alter table public.room_reports enable row level security;

drop policy if exists "Guests can read room messages" on public.room_messages;
create policy "Guests can read room messages" on public.room_messages for select to anon using (true);

drop policy if exists "Guests can post room messages" on public.room_messages;
create policy "Guests can post room messages" on public.room_messages for insert to anon with check (
  char_length(nickname) between 1 and 14 and char_length(body) between 1 and 300
);

drop policy if exists "Guests can submit reports" on public.room_reports;
create policy "Guests can submit reports" on public.room_reports for insert to anon with check (true);

-- Enable live database events for messages
do $$ begin
  alter publication supabase_realtime add table public.room_messages;
exception when duplicate_object then null;
end $$;

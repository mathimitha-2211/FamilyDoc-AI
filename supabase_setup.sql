create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  user_code text unique not null,
  full_name text not null default '',
  created_at timestamptz not null default now()
);

create or replace function public.create_family_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles(id, user_code, full_name)
  values (
    new.id,
    'FDA-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
    coalesce(new.raw_user_meta_data ->> 'full_name', '')
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_familydoc on auth.users;
create trigger on_auth_user_created_familydoc
after insert on auth.users
for each row execute function public.create_family_profile();

create table if not exists public.connection_requests (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles(id) on delete cascade,
  receiver_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending','accepted','denied')),
  created_at timestamptz not null default now(),
  unique(sender_id, receiver_id),
  check (sender_id <> receiver_id)
);

alter table public.profiles enable row level security;
alter table public.connection_requests enable row level security;

drop policy if exists "profile owner read and update" on public.profiles;
create policy "profile owner read and update"
on public.profiles for select to authenticated
using (auth.uid() = id);

drop policy if exists "profile owner update" on public.profiles;
create policy "profile owner update"
on public.profiles for update to authenticated
using (auth.uid() = id)
with check (auth.uid() = id);

drop policy if exists "authenticated users can find user codes" on public.profiles;
create policy "authenticated users can find user codes"
on public.profiles for select to authenticated
using (true);

drop policy if exists "connection participants read" on public.connection_requests;
create policy "connection participants read"
on public.connection_requests for select to authenticated
using (auth.uid() = sender_id or auth.uid() = receiver_id);

drop policy if exists "send own connection request" on public.connection_requests;
create policy "send own connection request"
on public.connection_requests for insert to authenticated
with check (auth.uid() = sender_id and status = 'pending');

drop policy if exists "receiver responds to request" on public.connection_requests;
create policy "receiver responds to request"
on public.connection_requests for update to authenticated
using (auth.uid() = receiver_id and status = 'pending')
with check (auth.uid() = receiver_id and status in ('accepted','denied'));

grant select, update on public.profiles to authenticated;
grant select, insert, update on public.connection_requests to authenticated;

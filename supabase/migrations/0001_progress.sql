-- Theoguit Stage 2: per-user synced progress.
create table public.progress (
  user_id uuid primary key references auth.users (id) on delete cascade,
  state jsonb not null check (pg_column_size(state) < 1000000),
  version int not null check (version = 1),
  updated_at timestamptz not null default now()
);

alter table public.progress enable row level security;

revoke all on public.progress from public, anon, authenticated;
grant select, insert, update on public.progress to authenticated;

create policy progress_select_own on public.progress
  for select to authenticated
  using (auth.uid() = user_id);

create policy progress_insert_own on public.progress
  for insert to authenticated
  with check (auth.uid() = user_id);

create policy progress_update_own on public.progress
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create function public.progress_touch_updated_at() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger progress_touch_updated_at
  before update on public.progress
  for each row execute function public.progress_touch_updated_at();

-- No delete policy: account deletion goes through the delete-account function.

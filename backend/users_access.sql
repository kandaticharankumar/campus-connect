-- Only populate public_name for users who want to appear on the homepage.
begin;
alter table public.users add column if not exists public_name text;
alter table public.users enable row level security;
grant select (public_name) on public.users to anon;
drop policy if exists "Homepage public names" on public.users;
create policy "Homepage public names" on public.users
for select to anon using (public_name is not null);
set local role anon;
select public_name from public.users limit 1;
commit;

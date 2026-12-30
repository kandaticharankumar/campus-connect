-- Run in the Supabase SQL Editor. Returns counts only.
begin;
select count(*) as total_users,
       count(*) filter (where public_name ~ '[^[:space:]]') as populated_names
from public.users;

set local role anon;
select count(public_name) as homepage_names
from public.users
where public_name ~ '[^[:space:]]';
rollback;

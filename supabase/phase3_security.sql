-- SCENTIFY: production hardening after Supabase advisor review.
begin;
-- Mapping is already protected by an own-row policy, so no elevated privileges are needed.
create or replace function public.is_admin() returns boolean language sql stable security invoker set search_path='' as $$
 select exists (select 1 from public.admin_users where user_id=(select auth.uid()))
$$;
revoke all on function public.is_admin() from public,anon;
grant execute on function public.is_admin() to authenticated;
-- Quota mutations require elevation but the elevated function is not in an exposed API schema.
create or replace function scentify_private.claim_ai_request() returns boolean language plpgsql security definer set search_path='' as $$
declare n integer; u uuid:=auth.uid();
begin
 if u is null then return false; end if;
 insert into public.ai_quota(user_id,day,requests) values(u,current_date,1)
 on conflict(user_id,day) do update set requests=public.ai_quota.requests+1
 where public.ai_quota.requests<10 returning requests into n;
 return n is not null;
end
$$;
revoke all on function scentify_private.claim_ai_request() from public,anon,authenticated;
grant usage on schema scentify_private to authenticated;
grant execute on function scentify_private.claim_ai_request() to authenticated;
create or replace function public.claim_ai_request() returns boolean language sql security invoker set search_path='' as $$
 select scentify_private.claim_ai_request()
$$;
revoke all on function public.claim_ai_request() from public,anon;
grant execute on function public.claim_ai_request() to authenticated;
create policy "deny direct quota access" on public.ai_quota for all to anon,authenticated using(false) with check(false);
-- Avoid redundant permissive policies and keep catalog writes/admin moderation narrow.
drop policy "admin writes catalog" on public.perfumes;
create policy "admin inserts catalog" on public.perfumes for insert to authenticated with check((select public.is_admin()));
create policy "admin updates catalog" on public.perfumes for update to authenticated using((select public.is_admin())) with check((select public.is_admin()));
create policy "admin deletes catalog" on public.perfumes for delete to authenticated using((select public.is_admin()));
drop policy "public approved reviews" on public.reviews;
drop policy "own reviews" on public.reviews;
drop policy "admin moderates" on public.reviews;
create policy "anonymous approved reviews" on public.reviews for select to anon using(approved);
create policy "signed-in visible reviews" on public.reviews for select to authenticated using(approved or user_id=(select auth.uid()) or (select public.is_admin()));
create policy "admin updates reviews" on public.reviews for update to authenticated using((select public.is_admin())) with check((select public.is_admin()));
create policy "admin deletes reviews" on public.reviews for delete to authenticated using((select public.is_admin()));
-- Cover foreign keys identified by the production advisor.
create index if not exists favorites_perfume_fk_idx on public.favorites(perfume_id);
create index if not exists import_jobs_created_by_fk_idx on public.import_jobs(created_by);
create index if not exists recommendations_user_fk_idx on public.recommendations(user_id);
create index if not exists reviews_perfume_fk_idx on public.reviews(perfume_id);
commit;

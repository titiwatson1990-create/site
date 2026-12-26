-- SCENTIFY v0.1. Run in a new Supabase project's SQL Editor. Do not expose service-role keys.
begin;
create table if not exists public.perfumes (
 id text primary key check(id ~ '^[a-z0-9][a-z0-9-]{1,149}$'), name text not null, name_fa text not null,
 brand text not null, brand_fa text not null, concentration text not null,
 family text[] not null default '{}', gender text, year integer check(year between 1700 and 2100), perfumer text,
 top text[] not null default '{}', heart text[] not null default '{}', base text[] not null default '{}', notes text[] not null default '{}', accords text[] not null default '{}',
 seasons text[] not null default '{}', occasions text[] not null default '{}', longevity text, sillage text, description text, image_url text,
 source_url text not null check(source_url like 'https://%'), check(image_url is null or image_url like 'https://%'),
 unique(brand,name,concentration)
);
create index if not exists perfume_brand_idx on public.perfumes(brand);
create index if not exists perfume_family_idx on public.perfumes using gin(family);
create index if not exists perfume_notes_idx on public.perfumes using gin(notes);
create index if not exists perfume_year_idx on public.perfumes(year);
create index if not exists perfume_seasons_idx on public.perfumes using gin(seasons);
create table if not exists public.profiles(id uuid primary key references auth.users(id) on delete cascade,display_name text check(char_length(display_name)<=80));
create table if not exists public.admin_users(user_id uuid primary key references auth.users(id) on delete cascade);
create table if not exists public.favorites(user_id uuid references auth.users(id) on delete cascade,perfume_id text references public.perfumes(id) on delete cascade,created_at timestamptz not null default now(),primary key(user_id,perfume_id));
create table if not exists public.reviews(id bigint generated always as identity primary key,user_id uuid not null references auth.users(id) on delete cascade,perfume_id text not null references public.perfumes(id) on delete cascade,rating integer not null check(rating between 1 and 5),body text not null check(char_length(body) between 1 and 1500),approved boolean not null default false,created_at timestamptz not null default now(),unique(user_id,perfume_id));
create table if not exists public.recommendations(id bigint generated always as identity primary key,user_id uuid not null references auth.users(id) on delete cascade,preferences jsonb not null,perfume_ids text[] not null,created_at timestamptz not null default now());
create table if not exists public.contact_messages(id bigint generated always as identity primary key,name text not null check(char_length(name) between 1 and 100),email text not null check(char_length(email) between 3 and 254),body text not null check(char_length(body) between 1 and 2000),created_at timestamptz not null default now());
create table if not exists public.ai_quota(user_id uuid references auth.users(id) on delete cascade,day date not null,requests integer not null default 0,primary key(user_id,day));
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path='' as $$select exists(select 1 from public.admin_users where user_id=(select auth.uid()))$$;
revoke all on function public.is_admin() from public;grant execute on function public.is_admin() to authenticated;
alter table public.perfumes enable row level security;alter table public.profiles enable row level security;alter table public.admin_users enable row level security;alter table public.favorites enable row level security;alter table public.reviews enable row level security;alter table public.recommendations enable row level security;alter table public.contact_messages enable row level security;alter table public.ai_quota enable row level security;
create policy "catalog is public" on public.perfumes for select to anon,authenticated using(true);
create policy "admin writes catalog" on public.perfumes for all to authenticated using(public.is_admin()) with check(public.is_admin());
create policy "own profile" on public.profiles for all to authenticated using((select auth.uid())=id) with check((select auth.uid())=id);
create policy "own admin mapping" on public.admin_users for select to authenticated using((select auth.uid())=user_id);
create policy "own favorites" on public.favorites for all to authenticated using((select auth.uid())=user_id) with check((select auth.uid())=user_id);
create policy "public approved reviews" on public.reviews for select to anon,authenticated using(approved);
create policy "own reviews" on public.reviews for select to authenticated using((select auth.uid())=user_id);
create policy "submit pending reviews" on public.reviews for insert to authenticated with check((select auth.uid())=user_id and approved=false);
create policy "admin moderates" on public.reviews for all to authenticated using(public.is_admin()) with check(public.is_admin());
create policy "own history read" on public.recommendations for select to authenticated using((select auth.uid())=user_id);
create policy "own history insert" on public.recommendations for insert to authenticated with check((select auth.uid())=user_id);
create policy "submit contact" on public.contact_messages for insert to authenticated with check(true);
create policy "admins read contact" on public.contact_messages for select to authenticated using(public.is_admin());
-- Expose only necessary privileges (RLS remains the second boundary).
revoke all on public.admin_users,public.ai_quota from anon,authenticated;
grant select on public.admin_users to authenticated;
grant select on public.perfumes,public.reviews to anon,authenticated;
grant insert,update,delete on public.perfumes to authenticated;
grant select,insert,update on public.profiles to authenticated;
grant select,insert,delete on public.favorites to authenticated;
grant insert,update,delete on public.reviews to authenticated;
grant select,insert on public.recommendations to authenticated;
grant select,insert on public.contact_messages to authenticated;
create or replace function public.scentify_normalize(v text) returns text language sql immutable set search_path='' as $$select trim(regexp_replace(regexp_replace(lower(translate(coalesce(v,''),'يىك۰۱۲۳۴۵۶۷۸۹‌ـ','ییک0123456789  ')),'[^[:alnum:]آ-ی ]',' ','g'),'[[:space:]]+',' ','g'))$$;
create or replace function public.search_perfumes(f jsonb default '{}'::jsonb) returns setof public.perfumes language sql stable security invoker set search_path='' as $$
 select p.* from public.perfumes p where
 not exists(select 1 from regexp_split_to_table(public.scentify_normalize(f->>'q'),' ') w where position(w in public.scentify_normalize(concat_ws(' ',p.name,p.name_fa,p.brand,p.brand_fa,p.concentration,array_to_string(p.notes,' '),array_to_string(p.family,' '),array_to_string(p.accords,' '))))=0)
 and (coalesce(f->>'brand','')='' or p.brand=f->>'brand')
 and (coalesce(f->>'family','')='' or f->>'family'=any(p.family))
 and (coalesce(f->>'gender','')='' or p.gender=f->>'gender')
 and (coalesce(f->>'concentration','')='' or p.concentration=f->>'concentration')
 and (coalesce(f->>'note','')='' or f->>'note'=any(p.notes))
 and (coalesce(f->>'year','')='' or p.year::text=f->>'year')
 and (coalesce(f->>'season','')='' or f->>'season'=any(p.seasons))
 and (coalesce(f->>'longevity','')='' or p.longevity=f->>'longevity')
 and (coalesce(f->>'sillage','')='' or p.sillage=f->>'sillage') order by p.id
$$;
grant execute on function public.search_perfumes(jsonb) to anon,authenticated;
-- Rate limit per signed-in user before contacting the paid AI API.
create or replace function public.claim_ai_request() returns boolean language plpgsql security definer set search_path='' as $$
declare n integer; u uuid:=auth.uid();begin if u is null then return false;end if;
 insert into public.ai_quota(user_id,day,requests) values(u,current_date,1) on conflict(user_id,day) do update set requests=public.ai_quota.requests+1 where public.ai_quota.requests<10 returning requests into n;return n is not null;end$$;
revoke all on function public.claim_ai_request() from public;grant execute on function public.claim_ai_request() to authenticated;
commit;
-- After creating your real administrator through signup, verify the UUID in Authentication > Users, then as SQL editor owner run:
-- insert into public.admin_users(user_id) values ('ADMIN_USER_UUID');

-- SCENTIFY v0.2 — normalized catalog projections, provenance and atomic import.
-- Apply after schema.sql, before or after seed.sql. Transaction: no partial migration.
begin;
create schema if not exists scentify_private;
revoke all on schema scentify_private from public, anon, authenticated;

-- Keep the existing public perfume contract while adding relational reference tables.
create table public.brands (
  key text primary key, name text not null, name_fa text not null,
  check(char_length(key) between 1 and 200));
create table public.notes (
  key text primary key, name text, name_fa text, label text not null,
  check(char_length(key) between 1 and 300));
create table public.perfume_brands (
  perfume_id text primary key references public.perfumes(id) on delete cascade,
  brand_key text not null references public.brands(key));
create index perfume_brands_brand_idx on public.perfume_brands(brand_key);
create table public.perfume_notes (
  perfume_id text not null references public.perfumes(id) on delete cascade,
  note_key text not null references public.notes(key),
  stage text not null check(stage in ('top','heart','base','general')),
  position integer not null check(position>=1),
  primary key(perfume_id,note_key,stage));
create index perfume_notes_note_idx on public.perfume_notes(note_key,stage);
create table public.perfume_search_documents (
  perfume_id text primary key references public.perfumes(id) on delete cascade,
  search_text text not null);
create table public.data_sources (
  perfume_id text not null references public.perfumes(id) on delete cascade,
  source_url text not null check(source_url like 'https://%'),
  recorded_at timestamptz not null default now(),
  primary key(perfume_id,source_url));
create table public.import_jobs (
  id bigint generated always as identity primary key,
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  file_label text not null check(char_length(file_label) between 1 and 200),
  permission_note text not null check(char_length(permission_note) between 3 and 1000),
  record_count integer not null check(record_count between 1 and 5000),
  inserted_count integer not null default 0 check(inserted_count>=0),
  updated_count integer not null default 0 check(updated_count>=0),
  skipped_count integer not null default 0 check(skipped_count>=0),
  created_at timestamptz not null default now(),
  check(inserted_count+updated_count+skipped_count=record_count));

alter table public.brands enable row level security;
alter table public.notes enable row level security;
alter table public.perfume_brands enable row level security;
alter table public.perfume_notes enable row level security;
alter table public.data_sources enable row level security;
alter table public.perfume_search_documents enable row level security;
alter table public.import_jobs enable row level security;
revoke all on public.brands,public.notes,public.perfume_brands,public.perfume_notes,public.data_sources,public.perfume_search_documents,public.import_jobs from public,anon,authenticated;
grant select on public.brands,public.notes,public.perfume_brands,public.perfume_notes,public.data_sources,public.perfume_search_documents to anon,authenticated;
grant select,insert on public.import_jobs to authenticated;
grant usage,select on sequence public.import_jobs_id_seq to authenticated;
create policy "public brands" on public.brands for select to anon,authenticated using(true);
create policy "public notes" on public.notes for select to anon,authenticated using(true);
create policy "public perfume brands" on public.perfume_brands for select to anon,authenticated using(true);
create policy "public perfume notes" on public.perfume_notes for select to anon,authenticated using(true);
create policy "public search documents" on public.perfume_search_documents for select to anon,authenticated using(true);
create policy "public provenance" on public.data_sources for select to anon,authenticated using(true);
create policy "admin import jobs read" on public.import_jobs for select to authenticated using((select public.is_admin()));
create policy "admin import jobs insert" on public.import_jobs for insert to authenticated with check((select public.is_admin()) and created_by=(select auth.uid()));

-- Explicit grants and revokes protect against hosted default privileges.
revoke all on public.profiles,public.favorites,public.recommendations,public.contact_messages from anon;
revoke all on public.perfumes,public.reviews from anon;
grant select on public.perfumes,public.reviews to anon;
revoke all on public.admin_users,public.ai_quota from public,anon,authenticated;
grant select on public.admin_users to authenticated;
revoke all on function public.is_admin() from public,anon;
grant execute on function public.is_admin() to authenticated;
revoke all on function public.claim_ai_request() from public,anon;
grant execute on function public.claim_ai_request() to authenticated;
-- Identity sequences are required for REST insertion; grant only relevant ones.
grant usage,select on sequence public.reviews_id_seq,public.recommendations_id_seq,public.contact_messages_id_seq to authenticated;

-- Search aliases: Arabic/Persian characters, numerals, common Latin accents, spacing.
create or replace function public.scentify_normalize(v text) returns text language sql immutable set search_path='' as $$
select trim(regexp_replace(regexp_replace(regexp_replace(lower(translate(coalesce(v,''),
 'يىك۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩‌ـÀÁÂÄÃÅàáâäãåÈÉÊËèéêëÌÍÎÏìíîïÒÓÔÖÕòóôöõÙÚÛÜùúûüÇçÑñ',
 'ییک01234567890123456789  AAAAAAaaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCcNn')),'[ًٌٍَُِّْ]','','g'),'[^[:alnum:]آ-ی ]',' ','g'),'[[:space:]]+',' ','g'))
$$;
create unique index perfume_identity_folded_idx on public.perfumes (
 public.scentify_normalize(brand),public.scentify_normalize(name),public.scentify_normalize(concentration));
-- Prevent invalid blank records even when API is called directly.
alter table public.perfumes add constraint perfume_core_names_nonempty check (
 char_length(trim(name)) between 1 and 200 and char_length(trim(name_fa)) between 1 and 200 and
 char_length(trim(brand)) between 1 and 200 and char_length(trim(brand_fa)) between 1 and 200 and
 char_length(trim(concentration)) between 0 and 80 and source_url ~ '^https://[^[:space:]/]+\.[^[:space:]/]+' and char_length(source_url)<=2048 and
 (image_url is null or (image_url ~ '^https://[^[:space:]/]+\.[^[:space:]/]+' and char_length(image_url)<=2048)));
alter table public.perfumes add constraint perfume_text_limits check (char_length(coalesce(description,''))<=5000 and char_length(coalesce(perfumer,''))<=200);

-- Private trigger synchronizes reference tables in the same transaction, including admin edits.
create or replace function scentify_private.sync_perfume() returns trigger
language plpgsql security definer set search_path='' as $$
declare bkey text; nkey text; english text; persian text; r record; label text;
begin
  bkey:=public.scentify_normalize(new.brand);
  insert into public.brands(key,name,name_fa) values(bkey,trim(new.brand),trim(new.brand_fa))
    on conflict(key) do update set name=excluded.name,name_fa=excluded.name_fa;
  insert into public.perfume_brands(perfume_id,brand_key) values(new.id,bkey)
    on conflict(perfume_id) do update set brand_key=excluded.brand_key;
  delete from public.perfume_notes where perfume_id=new.id;
  for r in select a.stage,a.label,a.n from (
    select 'general'::text stage,x label,n from unnest(new.notes) with ordinality t(x,n)
    union all select 'top',x,n from unnest(new.top) with ordinality t(x,n)
    union all select 'heart',x,n from unnest(new.heart) with ordinality t(x,n)
    union all select 'base',x,n from unnest(new.base) with ordinality t(x,n)
  ) a where trim(coalesce(a.label,''))<>'' loop
    label:=trim(r.label); nkey:=public.scentify_normalize(label);
    if nkey='' or char_length(nkey)>300 then raise exception 'Invalid note label';end if;
    if position('|' in label)>0 then
      english:=nullif(trim(split_part(label,'|',1)),'');persian:=nullif(trim(split_part(label,'|',2)),'');
    elsif label ~ '[آ-ی]' then english:=null;persian:=label;
    else english:=label;persian:=null;end if;
    insert into public.notes(key,name,name_fa,label) values(nkey,english,persian,label) on conflict(key) do nothing;
    insert into public.perfume_notes(perfume_id,note_key,stage,position) values(new.id,nkey,r.stage,r.n) on conflict do nothing;
  end loop;
  insert into public.perfume_search_documents(perfume_id,search_text) values(new.id,public.scentify_normalize(concat_ws(' ',new.name,new.name_fa,new.brand,new.brand_fa,new.concentration,array_to_string(new.notes,' '),array_to_string(new.family,' '),array_to_string(new.accords,' ')))) on conflict(perfume_id) do update set search_text=excluded.search_text;
  insert into public.data_sources(perfume_id,source_url) values(new.id,new.source_url) on conflict do nothing;
  return new;
end$$;
revoke all on function scentify_private.sync_perfume() from public,anon,authenticated;
create trigger perfume_reference_sync after insert or update on public.perfumes for each row execute function scentify_private.sync_perfume();
-- Backfill existing catalog without changing its factual fields.
update public.perfumes set source_url=source_url;

-- Reuse the precomputed document rather than normalizing the entire catalog on each request.
create or replace function public.search_perfumes(f jsonb default '{}'::jsonb) returns setof public.perfumes language sql stable security invoker set search_path='' as $$
 select p.* from public.perfumes p join public.perfume_search_documents d on d.perfume_id=p.id where
 not exists(select 1 from regexp_split_to_table(public.scentify_normalize(f->>'q'),' ') w where position(w in d.search_text)=0)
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
-- Atomic CSV RPC. Security INVOKER: all row access still flows through RLS.
-- New records are inserted. Existing IDs are skipped by default; optional updates never clear missing factual attributes.
create or replace function public.import_perfumes(rows jsonb,file_label text,permission_note text,allow_updates boolean default false)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare item jsonb; p public.perfumes%rowtype; old public.perfumes%rowtype; count_all integer; n_insert integer:=0; n_update integer:=0; n_skip integer:=0; job_id bigint; other_id text;
begin
 if not coalesce(public.is_admin(),false) then raise exception 'Admin access required' using errcode='42501';end if;
 if jsonb_typeof(rows) is distinct from 'array' then raise exception 'Rows must be a JSON array';end if;
 count_all:=jsonb_array_length(rows);
 if count_all<1 or count_all>5000 or octet_length(rows::text)>9000000 then raise exception 'Import size exceeds limit';end if;
 if length(trim(coalesce(file_label,''))) not between 1 and 200 or length(trim(coalesce(permission_note,''))) not between 3 and 1000 then raise exception 'File label and permission note are required';end if;
 if exists(select 1 from jsonb_array_elements(rows) x group by x->>'id' having count(*)>1) then raise exception 'Duplicate ID in file';end if;
 if exists(select 1 from jsonb_array_elements(rows) x group by public.scentify_normalize(x->>'brand'),public.scentify_normalize(x->>'name'),public.scentify_normalize(x->>'concentration') having count(*)>1) then raise exception 'Duplicate product variant in file';end if;
 for item in select value from jsonb_array_elements(rows) loop
   if jsonb_typeof(item)<>'object' then raise exception 'Invalid row';end if;
   p:=jsonb_populate_record(null::public.perfumes,item);
   p.concentration:=coalesce(p.concentration,'');
   if p.id is null or p.id !~ '^[a-z0-9][a-z0-9-]{1,149}$' or length(trim(coalesce(p.name,'')))=0 or length(trim(coalesce(p.name_fa,'')))=0 or length(trim(coalesce(p.brand,'')))=0 or length(trim(coalesce(p.brand_fa,'')))=0 or coalesce(p.source_url,'') !~ '^https://[^[:space:]/]+\.[^[:space:]/]+' then raise exception 'Invalid required fields for row %',coalesce(p.id,'(missing id)');end if;
   if (p.year is not null and (p.year<1700 or p.year>extract(year from current_date))) or (p.image_url is not null and p.image_url !~ '^https://[^[:space:]/]+\.[^[:space:]/]+') then raise exception 'Invalid year or image URL for row %',p.id;end if;
   -- Stable IDs cannot silently switch to a different fragrance variant.
   select * into old from public.perfumes where id=p.id;
   if found then
      if public.scentify_normalize(old.brand)<>public.scentify_normalize(p.brand) or public.scentify_normalize(old.name)<>public.scentify_normalize(p.name) or public.scentify_normalize(old.concentration)<>public.scentify_normalize(p.concentration) then raise exception 'ID conflicts with existing variant: %',p.id;end if;
      if not coalesce(allow_updates,false) then n_skip:=n_skip+1;continue;end if;
      update public.perfumes set
        name_fa=p.name_fa,brand_fa=p.brand_fa,
        family=case when cardinality(p.family)>0 then p.family else old.family end,
        gender=coalesce(p.gender,old.gender),year=coalesce(p.year,old.year),perfumer=coalesce(p.perfumer,old.perfumer),
        top=case when cardinality(p.top)>0 then p.top else old.top end,
        heart=case when cardinality(p.heart)>0 then p.heart else old.heart end,
        base=case when cardinality(p.base)>0 then p.base else old.base end,
        notes=case when cardinality(p.notes)>0 then p.notes else old.notes end,
        accords=case when cardinality(p.accords)>0 then p.accords else old.accords end,
        seasons=case when cardinality(p.seasons)>0 then p.seasons else old.seasons end,
        occasions=case when cardinality(p.occasions)>0 then p.occasions else old.occasions end,
        longevity=coalesce(p.longevity,old.longevity),sillage=coalesce(p.sillage,old.sillage),description=coalesce(p.description,old.description),image_url=coalesce(p.image_url,old.image_url),source_url=p.source_url where id=p.id;
      n_update:=n_update+1;
   else
      select id into other_id from public.perfumes where public.scentify_normalize(brand)=public.scentify_normalize(p.brand) and public.scentify_normalize(name)=public.scentify_normalize(p.name) and public.scentify_normalize(concentration)=public.scentify_normalize(p.concentration);
      if found then raise exception 'Duplicate variant already exists under ID %',other_id;end if;
      insert into public.perfumes(id,name,name_fa,brand,brand_fa,concentration,family,gender,year,perfumer,top,heart,base,notes,accords,seasons,occasions,longevity,sillage,description,image_url,source_url)
        values(p.id,p.name,p.name_fa,p.brand,p.brand_fa,p.concentration,coalesce(p.family,'{}'),p.gender,p.year,p.perfumer,coalesce(p.top,'{}'),coalesce(p.heart,'{}'),coalesce(p.base,'{}'),coalesce(p.notes,'{}'),coalesce(p.accords,'{}'),coalesce(p.seasons,'{}'),coalesce(p.occasions,'{}'),p.longevity,p.sillage,p.description,p.image_url,p.source_url);
      n_insert:=n_insert+1;
   end if;
 end loop;
 insert into public.import_jobs(file_label,permission_note,record_count,inserted_count,updated_count,skipped_count)
   values(trim(file_label),trim(permission_note),count_all,n_insert,n_update,n_skip) returning id into job_id;
 return jsonb_build_object('job_id',job_id,'inserted',n_insert,'updated',n_update,'skipped',n_skip,'total',count_all);
end$$;
revoke all on function public.import_perfumes(jsonb,text,text,boolean) from public,anon;
grant execute on function public.import_perfumes(jsonb,text,text,boolean) to authenticated;
commit;

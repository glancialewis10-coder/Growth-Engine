-- Paste into Supabase > SQL Editor > Run. Safe to run once on a new project.
create type stage as enum ('Found','Researched','Approved','Contacted','In conversation','Qualified','Tasting booked','Won','Not now');
create table companies (
  id uuid primary key default gen_random_uuid(), city text not null, key text not null, name text not null, website text,
  score int not null default 0, list text, signals text[] not null default '{}', facts jsonb not null default '{}',
  stage stage not null default 'Found', interest_evidence text, notes text, do_not_contact boolean not null default false,
  checked_at timestamptz, created_at timestamptz not null default now(), unique (city, key),
  -- the brief's three conditions for a qualified lead
  constraint qualified_needs_proof check (stage not in ('Qualified','Tasting booked','Won') or
    (coalesce((facts->'staff'->>'on_site')::int,0) >= 50 and facts->'contact'->>'name' is not null and length(coalesce(interest_evidence,'')) > 0)));
create table inbound_leads (
  id uuid primary key default gen_random_uuid(), name text not null, company text not null, email text not null, headcount int not null check (headcount > 0),
  postcode text, answers jsonb not null default '{}', email_consent boolean not null default false, call_consent boolean not null default false,
  consent_text text, confirmed_at timestamptz, confirm_token uuid not null default gen_random_uuid(), route text, follow_up_status text not null default 'pending', created_at timestamptz not null default now());
create table messages (
  id uuid primary key default gen_random_uuid(), company_id uuid not null references companies on delete cascade, step text not null, day int not null, channel text not null,
  subject text, body_de text not null, body_en text, facts_used jsonb not null default '[]', legal_basis text not null,
  status text not null default 'draft' check (status in ('draft','approved','rejected','ready')), approved_by text, approved_at timestamptz,
  constraint approval_is_human check (status not in ('approved','ready') or (approved_by is not null and approved_at is not null)));
create table calls (
  id uuid primary key default gen_random_uuid(), company_id uuid references companies on delete cascade, external_id text unique, simulated boolean not null default true,
  transcript jsonb, summary text, objections text[] not null default '{}', outcome text, next_step text, recording_url text, created_at timestamptz not null default now());
create table tasks (
  id uuid primary key default gen_random_uuid(), company_id uuid references companies on delete cascade, inbound_id uuid references inbound_leads on delete cascade,
  title text not null, due date not null default current_date, done boolean not null default false, created_at timestamptz not null default now());
create table creatives (
  id uuid primary key default gen_random_uuid(), batch int not null, angle text not null, persona text not null, hook text not null, format text not null, platform text not null,
  brief jsonb not null default '{}', files text[] not null default '{}', quality jsonb not null default '{}', status text not null default 'draft', results jsonb not null default '{}');
create table activity (id bigint generated always as identity primary key, at timestamptz not null default now(), who text not null, what text not null, company_id uuid references companies on delete cascade);
-- Row security: only people listed in "team" can see or change anything, even if someone else manages to sign up.
-- The public can read nothing; the calculator writes through the server.
create table team (email text primary key, name text);
alter table team enable row level security;
create or replace function is_team() returns boolean language sql stable security definer set search_path = '' as
  $$ select exists (select 1 from public.team where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))) $$;
revoke execute on function is_team() from public, anon; grant execute on function is_team() to authenticated;
do $$ declare t text; begin
  foreach t in array array['companies','inbound_leads','messages','calls','tasks','creatives','activity'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy team on %I for all to authenticated using ((select is_team())) with check ((select is_team()))', t);
  end loop; end $$;
create policy see_self on team for select to authenticated using (lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));
revoke all on all tables in schema public from anon;
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
revoke insert, update, delete on team from authenticated;
grant usage on all sequences in schema public to authenticated, service_role;
create index on inbound_leads (created_at desc); create index on messages (company_id); create index on calls (company_id); create index on tasks (company_id); create index on tasks (inbound_id); create index on activity (company_id);

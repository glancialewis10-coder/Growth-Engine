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

-- Lets the public calculator add a lead without the secret key. It can only add, never read.
create or replace function public.submit_lead(p_name text, p_company text, p_email text, p_headcount int, p_postcode text, p_answers jsonb, p_consent_text text, p_route text, p_task text, p_due_days int)
returns uuid language plpgsql security definer set search_path = '' as $$
declare lead uuid;
begin
  if length(trim(coalesce(p_name,''))) not between 1 and 100 or length(trim(coalesce(p_company,''))) not between 1 and 150
     or length(coalesce(p_email,'')) > 200 or coalesce(p_email,'') !~ '^[^[:space:]@<>,;]+@[^[:space:]@<>,;]+\.[^[:space:]@<>,;]{2,}$'
     or coalesce(p_headcount,0) not between 1 and 20000 or coalesce(p_postcode,'') !~ '^[0-9]{5}$'
     or length(coalesce(p_answers,'{}')::text) > 2000 or length(coalesce(p_consent_text,'')) > 500
     or coalesce(p_route,'') not in ('hot','nurture','catering','other city') or length(coalesce(p_task,'')) not between 1 and 60 or coalesce(p_due_days,-1) not between 0 and 14
  then raise exception 'invalid lead' using errcode = '22023'; end if;
  if (select count(*) from public.inbound_leads where created_at > now() - interval '1 hour') >= 100 then raise exception 'too many leads' using errcode = '54000'; end if;
  insert into public.inbound_leads (name, company, email, headcount, postcode, answers, consent_text, route, follow_up_status)
    values (trim(p_name), trim(p_company), lower(p_email), p_headcount, p_postcode, coalesce(p_answers,'{}'), p_consent_text, p_route, 'not sent') returning id into lead;
  insert into public.tasks (inbound_id, title, due) values (lead, p_task || ': ' || trim(p_company), current_date + p_due_days);
  insert into public.activity (who, what) values ('Calculator', 'New lead: ' || trim(p_company) || ' (' || p_route || ')');
  return lead;
end $$;
revoke execute on function public.submit_lead from public; grant execute on function public.submit_lead to anon, authenticated;
-- Only flips a fresh lead from "not sent" to "sent".
create function public.mark_follow_up_sent(p_lead uuid) returns void language sql security definer set search_path = '' as
$$ update public.inbound_leads set follow_up_status = 'sent' where id = p_lead and follow_up_status = 'not sent' and created_at > now() - interval '10 minutes' $$;
revoke execute on function public.mark_follow_up_sent from public; grant execute on function public.mark_follow_up_sent to anon, authenticated;

-- =====================================================================
-- Civic Lens live prototype: database setup
-- Paste this whole file into Supabase > SQL Editor > New query > Run.
-- STEP 1: change PUT-YOUR-PASSCODE-HERE (line below) to a team passcode.
--         Do not share it with testers. Do not paste it into chat.
-- Safe to run again: your data and passcode are kept. (To change the passcode later:
--   update priv.config set value = 'new-passcode' where key = 'team_passcode';)
-- =====================================================================

create schema if not exists priv;   -- private: NOT exposed to the browser

create table if not exists priv.config(key text primary key, value text not null);
insert into priv.config values ('team_passcode','PUT-YOUR-PASSCODE-HERE')
  on conflict (key) do nothing;

-- ---------------------------------------------------------------- tables
create table if not exists public.sessions(
  code text primary key,
  status text not null default 'lobby' check (status in ('lobby','live','ended')),
  rep_count int, group_size int,
  created_at timestamptz not null default now());

create table if not exists public.participants(
  id uuid primary key,                       -- public id (safe to show)
  session text not null references public.sessions(code) on delete cascade,
  name text not null, college text not null, year text not null, major text not null default '',
  kind text not null default 'student' check (kind in ('student','team','seed')),
  team_label text,                           -- label for team/seed authors, e.g. "College council chair"
  path text check (path in ('rep','know','new')),
  persona text, group_n int, is_rep boolean not null default false,
  joined_at timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  is_bot boolean not null default false);
alter table public.participants add column if not exists is_bot boolean not null default false;
create index if not exists participants_session on public.participants(session);

-- the secret token each phone keeps in localStorage (never readable by the browser)
create table if not exists priv.tokens(
  participant_id uuid primary key references public.participants(id) on delete cascade,
  token uuid not null unique);

create table if not exists public.decision_stages(
  session text not null references public.sessions(code) on delete cascade,
  decision_id text not null check (decision_id in ('d1','d2')),
  stage text not null default 'draft' check (stage in ('draft','open','closed','vote','result')),
  outcome_note text not null default '',
  updated_at timestamptz not null default now(),
  primary key (session, decision_id));

create table if not exists public.posts(
  id uuid primary key default gen_random_uuid(),
  session text not null references public.sessions(code) on delete cascade,
  decision_id text not null,
  author_id uuid not null references public.participants(id) on delete cascade,
  kind text not null check (kind in ('off','q','op','ex')),
  body text not null, source_url text,
  parent_id uuid references public.posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  report_back boolean not null default false);
alter table public.posts add column if not exists report_back boolean not null default false;
create index if not exists posts_session on public.posts(session, decision_id);

create table if not exists public.votes(
  session text not null references public.sessions(code) on delete cascade,
  decision_id text not null,
  participant_id uuid not null references public.participants(id) on delete cascade,
  choice text not null check (choice in ('A','B','N')),
  updated_at timestamptz not null default now(),
  primary key (session, decision_id, participant_id));

create table if not exists public.stars(
  session text not null references public.sessions(code) on delete cascade,
  decision_id text not null,
  participant_id uuid not null references public.participants(id) on delete cascade,
  post_id uuid not null references public.posts(id) on delete cascade,
  primary key (session, decision_id, participant_id));

create table if not exists public.rep_votes(
  session text not null references public.sessions(code) on delete cascade,
  decision_id text not null,
  rep_id uuid not null references public.participants(id) on delete cascade,
  choice text not null check (choice in ('A','B')),
  updated_at timestamptz not null default now(),
  primary key (session, decision_id, rep_id));

create table if not exists public.summaries(
  session text not null references public.sessions(code) on delete cascade,
  decision_id text not null,
  lines jsonb not null default '[]',
  published boolean not null default false,
  checked boolean not null default false,
  primary key (session, decision_id));

create table if not exists public.reports(
  id uuid primary key default gen_random_uuid(),
  session text not null references public.sessions(code) on delete cascade,
  decision_id text not null,
  participant_id uuid not null references public.participants(id) on delete cascade,
  body text not null, caught boolean not null default false,
  created_at timestamptz not null default now());

-- when each phone was last seen (kept out of live updates; only the team console reads it)
create table if not exists public.presence(
  participant_id uuid primary key references public.participants(id) on delete cascade,
  session text not null references public.sessions(code) on delete cascade,
  last_seen timestamptz not null default now());

-- a counter that changes whenever someone votes, so phones know to refetch the totals
-- (the votes themselves are never readable by the browser)
create table if not exists public.vote_ticks(
  session text not null references public.sessions(code) on delete cascade,
  decision_id text not null, n int not null default 0,
  primary key (session, decision_id));

-- ---------------------------------------------------------------- security
-- Browsers use the anon key. They can READ only: sessions, participants,
-- decision_stages, posts, published summaries, vote_ticks.
-- Votes, stars, rep votes and reports have NO read access at all.
-- Every write goes through the functions below.
alter table public.sessions        enable row level security;
alter table public.participants    enable row level security;
alter table public.decision_stages enable row level security;
alter table public.posts           enable row level security;
alter table public.votes           enable row level security;
alter table public.stars           enable row level security;
alter table public.rep_votes       enable row level security;
alter table public.summaries       enable row level security;
alter table public.reports         enable row level security;
alter table public.vote_ticks      enable row level security;
alter table public.presence        enable row level security;

revoke all on all tables in schema public from anon, authenticated;
grant usage on schema public to anon, authenticated;
grant select on public.sessions, public.participants, public.decision_stages,
                public.posts, public.summaries, public.vote_ticks to anon, authenticated;

drop policy if exists read_all on public.sessions;
drop policy if exists read_all on public.participants;
drop policy if exists read_all on public.decision_stages;
drop policy if exists read_all on public.posts;
drop policy if exists read_all on public.vote_ticks;
drop policy if exists read_published on public.summaries;
create policy read_all on public.sessions        for select to anon, authenticated using (true);
create policy read_all on public.participants    for select to anon, authenticated using (true);
create policy read_all on public.decision_stages for select to anon, authenticated using (true);
create policy read_all on public.posts           for select to anon, authenticated using (true);
create policy read_all on public.vote_ticks      for select to anon, authenticated using (true);
create policy read_published on public.summaries for select to anon, authenticated using (published);

-- ---------------------------------------------------------------- private helpers
create or replace function priv.team_ok(p text) returns boolean
language sql stable security definer set search_path = public, priv as $$
  select exists(select 1 from priv.config
                where key = 'team_passcode' and value = p and value <> ('PUT-YOUR-' || 'PASSCODE-HERE'))
$$;

create or replace function priv.me(p_token uuid) returns public.participants
language sql stable security definer set search_path = public, priv as $$
  select x.* from public.participants x join priv.tokens t on t.participant_id = x.id
  where t.token = p_token
$$;

create or replace function priv.late_assign(p_session text, p_rep_count int,
  out o_path text, out o_per text, out o_gn int)
language plpgsql security definer set search_path = public, priv as $$
declare v_nk int; v_nn int;
begin
  select count(*) filter (where path = 'know'), count(*) filter (where path = 'new')
    into v_nk, v_nn from participants where session = p_session and kind = 'student';
  o_path := case when v_nk <= v_nn then 'know' else 'new' end;
  o_per := case o_path
    when 'know' then (array['asfinance','nightshift','senior'])[1 + floor(random()*3)::int]
    else (array['firstyear','transfer','intl'])[1 + floor(random()*3)::int] end;
  o_gn := 1 + floor(random() * greatest(coalesce(p_rep_count,1),1))::int;
end $$;

create or replace function priv.seed_person(p_session text, o jsonb) returns uuid
language plpgsql security definer set search_path = public, priv as $$
declare v_id uuid;
begin
  select id into v_id from participants
   where session = p_session and kind = 'seed' and name = o->>'name';
  if v_id is null then
    v_id := gen_random_uuid();
    insert into participants(id, session, name, college, year, kind, team_label, is_rep)
    values (v_id, p_session, o->>'name', o->>'college', o->>'year', 'seed',
            o->>'label', coalesce((o->>'rep')::boolean, false));
  end if;
  return v_id;
end $$;

-- ---------------------------------------------------------------- tester functions
create or replace function public.ping() returns timestamptz
language sql as $$ select now() $$;

create or replace function public.join_session(
  p_id uuid, p_token uuid, p_session text, p_name text, p_college text, p_year text,
  p_major text default '', p_team_label text default null, p_team_pass text default null)
returns jsonb language plpgsql security definer set search_path = public, priv as $$
declare v_s sessions; v_p participants; v_kind text := 'student'; v_path text; v_per text;
        v_gn int;
begin
  select * into v_s from sessions where code = p_session;
  if v_s.code is null then raise exception 'That session code does not exist'; end if;
  select * into v_p from participants where id = p_id;
  if v_p.id is not null then                       -- already joined: rejoin
    if not exists (select 1 from priv.tokens where participant_id = p_id and token = p_token) then
      raise exception 'Bad token'; end if;
    return to_jsonb(v_p);
  end if;
  if length(trim(coalesce(p_name,''))) = 0 or length(p_name) > 30 then raise exception 'Bad name'; end if;
  if p_team_label is not null then
    if not priv.team_ok(p_team_pass) then raise exception 'Wrong team passcode'; end if;
    v_kind := 'team';
  end if;
  if v_kind = 'student' and v_s.status = 'live' then   -- late joiner: random group, balance B and C
    select o_path, o_per, o_gn into v_path, v_per, v_gn from priv.late_assign(p_session, v_s.rep_count);
  end if;
  insert into participants(id, session, name, college, year, major, kind, team_label, path, persona, group_n)
  values (p_id, p_session, trim(p_name), p_college, p_year, coalesce(trim(p_major),''), v_kind,
          p_team_label, v_path, v_per, v_gn);
  insert into priv.tokens values (p_id, p_token);
  insert into presence(participant_id, session) values (p_id, p_session) on conflict do nothing;
  select * into v_p from participants where id = p_id;
  return to_jsonb(v_p);
end $$;

create or replace function public.get_me(p_token uuid) returns jsonb
language plpgsql security definer set search_path = public, priv as $$
declare v_p participants;
begin
  v_p := priv.me(p_token);
  if v_p.id is null then return null; end if;
  update participants set last_seen = now() where id = v_p.id;
  return to_jsonb(v_p);
end $$;

create or replace function public.heartbeat(p_token uuid) returns void
language plpgsql security definer set search_path = public, priv as $$
declare v_p participants;
begin
  v_p := priv.me(p_token);
  if v_p.id is null then return; end if;
  insert into presence(participant_id, session, last_seen) values (v_p.id, v_p.session, now())
  on conflict (participant_id) do update set last_seen = now();
end $$;

create or replace function public.post_create(
  p_token uuid, p_decision text, p_kind text, p_body text, p_src text default null,
  p_parent uuid default null, p_report_back boolean default false)
returns uuid language plpgsql security definer set search_path = public, priv as $$
declare v_p participants; v_stage text; v_body text := trim(coalesce(p_body,'')); v_id uuid;
begin
  v_p := priv.me(p_token);
  if v_p.id is null then raise exception 'Not joined'; end if;
  select stage into v_stage from decision_stages where session = v_p.session and decision_id = p_decision;
  if v_stage is null then raise exception 'Unknown decision'; end if;
  if p_kind not in ('off','q','op','ex') then raise exception 'Bad post type'; end if;
  if length(v_body) = 0 or length(v_body) > 1000 then raise exception 'Write something (under 1000 characters)'; end if;
  if p_report_back then
    if not (v_p.is_rep and v_stage = 'result' and p_kind = 'off') then raise exception 'Not allowed'; end if;
    p_parent := null;
  elsif v_stage <> 'open' then
    raise exception 'Posting is closed for this decision';
  end if;
  if p_kind = 'off' and not (v_p.is_rep or v_p.kind = 'team') then raise exception 'Only reps can post official updates'; end if;
  if p_kind = 'ex' and (p_src is null or p_src !~* '^https?://\S+\.\S+') then
    raise exception 'Explanations need a source link that starts with https://'; end if;
  if p_parent is not null and not exists (
      select 1 from posts where id = p_parent and session = v_p.session
         and decision_id = p_decision and parent_id is null) then
    raise exception 'Cannot reply to that post'; end if;
  insert into posts(session, decision_id, author_id, kind, body, source_url, parent_id, report_back)
  values (v_p.session, p_decision, v_p.id, p_kind, v_body,
          case when p_kind = 'ex' then p_src end, p_parent, coalesce(p_report_back, false))
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.cast_vote(p_token uuid, p_decision text, p_choice text) returns void
language plpgsql security definer set search_path = public, priv as $$
declare v_p participants; v_stage text;
begin
  v_p := priv.me(p_token);
  if v_p.id is null or v_p.kind <> 'student' or v_p.is_rep or v_p.path is null then raise exception 'Not allowed'; end if;
  if p_choice not in ('A','B','N') then raise exception 'Bad choice'; end if;
  select stage into v_stage from decision_stages where session = v_p.session and decision_id = p_decision;
  if v_stage is distinct from 'vote' then raise exception 'Voting is not open'; end if;
  insert into votes(session, decision_id, participant_id, choice)
  values (v_p.session, p_decision, v_p.id, p_choice)
  on conflict (session, decision_id, participant_id) do update set choice = excluded.choice, updated_at = now();
  insert into vote_ticks(session, decision_id, n) values (v_p.session, p_decision, 1)
  on conflict (session, decision_id) do update set n = vote_ticks.n + 1;
end $$;

-- p_post = null removes your star
create or replace function public.cast_star(p_token uuid, p_decision text, p_post uuid) returns void
language plpgsql security definer set search_path = public, priv as $$
declare v_p participants; v_stage text;
begin
  v_p := priv.me(p_token);
  if v_p.id is null or v_p.kind <> 'student' or v_p.is_rep or v_p.path is null then raise exception 'Not allowed'; end if;
  select stage into v_stage from decision_stages where session = v_p.session and decision_id = p_decision;
  if v_stage is distinct from 'vote' then raise exception 'Voting is not open'; end if;
  if p_post is null then
    delete from stars where session = v_p.session and decision_id = p_decision and participant_id = v_p.id;
  else
    if not exists (select 1 from posts where id = p_post and session = v_p.session and decision_id = p_decision) then
      raise exception 'Unknown post'; end if;
    insert into stars(session, decision_id, participant_id, post_id)
    values (v_p.session, p_decision, v_p.id, p_post)
    on conflict (session, decision_id, participant_id) do update set post_id = excluded.post_id;
  end if;
end $$;

create or replace function public.cast_rep_vote(p_token uuid, p_decision text, p_choice text) returns void
language plpgsql security definer set search_path = public, priv as $$
declare v_p participants; v_stage text;
begin
  v_p := priv.me(p_token);
  if v_p.id is null or not v_p.is_rep or v_p.kind <> 'student' then raise exception 'Only reps can do this'; end if;
  if p_choice not in ('A','B') then raise exception 'Bad choice'; end if;
  select stage into v_stage from decision_stages where session = v_p.session and decision_id = p_decision;
  if v_stage is distinct from 'vote' then raise exception 'Voting is not open'; end if;
  insert into rep_votes(session, decision_id, rep_id, choice)
  values (v_p.session, p_decision, v_p.id, p_choice)
  on conflict (session, decision_id, rep_id) do update set choice = excluded.choice, updated_at = now();
end $$;

create or replace function public.send_report(p_token uuid, p_decision text, p_body text) returns void
language plpgsql security definer set search_path = public, priv as $$
declare v_p participants; v_stage text; v_body text := trim(coalesce(p_body,''));
begin
  v_p := priv.me(p_token);
  if v_p.id is null then raise exception 'Not joined'; end if;
  select stage into v_stage from decision_stages where session = v_p.session and decision_id = p_decision;
  if v_stage is distinct from 'closed' then raise exception 'Reports are only open while the decision is closed'; end if;
  if length(v_body) = 0 or length(v_body) > 1000 then raise exception 'Write something'; end if;
  if exists (select 1 from reports where session = v_p.session and decision_id = p_decision and participant_id = v_p.id) then
    raise exception 'You already sent a report'; end if;
  insert into reports(session, decision_id, participant_id, body, caught)
  values (v_p.session, p_decision, v_p.id, v_body, v_body ~* '[0-9]|wrong|error|not|actually');
end $$;

-- my own votes, stars, rep votes and reports (only mine)
create or replace function public.my_actions(p_token uuid) returns jsonb
language plpgsql security definer set search_path = public, priv as $$
declare v_p participants;
begin
  v_p := priv.me(p_token);
  if v_p.id is null then return null; end if;
  return jsonb_build_object(
    'votes',     (select coalesce(jsonb_object_agg(decision_id, choice), '{}') from votes where participant_id = v_p.id),
    'stars',     (select coalesce(jsonb_object_agg(decision_id, post_id), '{}') from stars where participant_id = v_p.id),
    'rep_votes', (select coalesce(jsonb_object_agg(decision_id, choice), '{}') from rep_votes where rep_id = v_p.id),
    'reports',   (select coalesce(jsonb_agg(decision_id), '[]') from reports where participant_id = v_p.id));
end $$;

-- live totals during the vote: whole room + my own group. Counts only, never who.
create or replace function public.get_vote_agg(p_token uuid, p_decision text) returns jsonb
language plpgsql security definer set search_path = public, priv as $$
declare v_p participants; v_stage text; v_room jsonb; v_grp jsonb; v_rs int; v_gs int;
begin
  v_p := priv.me(p_token);
  if v_p.id is null then raise exception 'Not joined'; end if;
  select stage into v_stage from decision_stages where session = v_p.session and decision_id = p_decision;
  if v_stage not in ('vote','result') then raise exception 'Not available yet'; end if;
  select jsonb_build_object('A', count(*) filter (where choice='A'), 'B', count(*) filter (where choice='B'),
                            'N', count(*) filter (where choice='N'))
    into v_room from votes where session = v_p.session and decision_id = p_decision;
  select count(*) into v_rs from participants
   where session = v_p.session and kind = 'student' and not is_rep and path is not null;
  if v_p.group_n is not null then
    select jsonb_build_object('A', count(*) filter (where vt.choice='A'), 'B', count(*) filter (where vt.choice='B'),
                              'N', count(*) filter (where vt.choice='N'))
      into v_grp from votes vt join participants x on x.id = vt.participant_id
     where vt.session = v_p.session and vt.decision_id = p_decision and x.group_n = v_p.group_n;
    select count(*) into v_gs from participants
     where session = v_p.session and kind = 'student' and not is_rep and path is not null and group_n = v_p.group_n;
  end if;
  return jsonb_build_object('room', v_room, 'group', v_grp, 'room_size', v_rs, 'group_size', v_gs,
    'top', case when v_p.is_rep then (select coalesce(jsonb_agg(t order by t.stars desc, t.created_at), '[]') from (
        select po.id, po.body, po.kind, po.created_at, po.author_id,
               (select count(*) from stars st where st.post_id = po.id) as stars
          from posts po
         where po.session = v_p.session and po.decision_id = p_decision and po.parent_id is null
           and exists (select 1 from stars st where st.post_id = po.id)
         order by 6 desc, po.created_at limit 2) t) else '[]'::jsonb end);
end $$;

-- result screen: only works once the decision is at "result"
create or replace function public.get_results(p_token uuid, p_decision text) returns jsonb
language plpgsql security definer set search_path = public, priv as $$
declare v_p participants; v_stage text;
begin
  v_p := priv.me(p_token);
  if v_p.id is null then raise exception 'Not joined'; end if;
  select stage into v_stage from decision_stages where session = v_p.session and decision_id = p_decision;
  if v_stage is distinct from 'result' then raise exception 'Result is not out yet'; end if;
  return jsonb_build_object(
    'groups', (select coalesce(jsonb_agg(jsonb_build_object(
        'n', r.group_n, 'rep_id', r.id, 'rep_name', r.name,
        'size', (select count(*) from participants s where s.session = r.session and s.kind = 'student'
                   and not s.is_rep and s.path is not null and s.group_n = r.group_n),
        'A', (select count(*) from votes vt join participants s on s.id = vt.participant_id
               where vt.session = r.session and vt.decision_id = p_decision and s.group_n = r.group_n and vt.choice = 'A'),
        'B', (select count(*) from votes vt join participants s on s.id = vt.participant_id
               where vt.session = r.session and vt.decision_id = p_decision and s.group_n = r.group_n and vt.choice = 'B'),
        'N', (select count(*) from votes vt join participants s on s.id = vt.participant_id
               where vt.session = r.session and vt.decision_id = p_decision and s.group_n = r.group_n and vt.choice = 'N'),
        'rep_vote', (select rv.choice from rep_votes rv where rv.session = r.session
                      and rv.decision_id = p_decision and rv.rep_id = r.id)
      ) order by r.group_n), '[]')
      from participants r where r.session = v_p.session and r.is_rep and r.kind = 'student'),
    'top', (select coalesce(jsonb_agg(t order by t.stars desc, t.created_at), '[]') from (
        select po.id, po.body, po.kind, po.created_at, po.author_id,
               (select count(*) from stars st where st.post_id = po.id) as stars
          from posts po
         where po.session = v_p.session and po.decision_id = p_decision and po.parent_id is null
           and exists (select 1 from stars st where st.post_id = po.id)
         order by 6 desc, po.created_at limit 3) t));
end $$;

-- ---------------------------------------------------------------- team functions (passcode)
create or replace function public.team_init(p_pass text, p_code text, p_summaries jsonb default '{}')
returns void language plpgsql security definer set search_path = public, priv as $$
begin
  if not priv.team_ok(p_pass) then raise exception 'Wrong passcode'; end if;
  insert into sessions(code) values (p_code) on conflict do nothing;
  insert into decision_stages(session, decision_id) values (p_code,'d1'),(p_code,'d2') on conflict do nothing;
  insert into summaries(session, decision_id, lines)
  values (p_code,'d1', coalesce(p_summaries->'d1','[]')), (p_code,'d2', coalesce(p_summaries->'d2','[]'))
  on conflict do nothing;
end $$;

create or replace function public.team_check(p_pass text) returns boolean
language sql security definer set search_path = public, priv as $$ select priv.team_ok(p_pass) $$;

create or replace function public.team_start(p_pass text, p_code text, p_reps int default null)
returns jsonb language plpgsql security definer set search_path = public, priv as $$
declare v_s sessions; v_ids uuid[]; v_n int; v_r int; v_g numeric; v_best numeric := 1e9; v_sc numeric;
        v_i int; v_pth text; v_per text;
begin
  if not priv.team_ok(p_pass) then raise exception 'Wrong passcode'; end if;
  select * into v_s from sessions where code = p_code for update;
  if v_s.code is null then raise exception 'No such session'; end if;
  if v_s.status <> 'lobby' then raise exception 'Already started'; end if;
  select array_agg(id order by random()) into v_ids from participants where session = p_code and kind = 'student';
  v_n := coalesce(array_length(v_ids, 1), 0);
  if v_n < 2 then raise exception 'Need at least 2 participants to start'; end if;
  if p_reps is not null then
    v_r := p_reps;
  else   -- aim for groups of about 4 students, equal when possible
    for v_i in 1..5 loop
      continue when v_i >= v_n;
      v_g := (v_n - v_i)::numeric / v_i;
      v_sc := abs(v_g - 4) + case when (v_n - v_i) % v_i = 0 then 0 else 0.5 end;
      if v_sc <= v_best then v_best := v_sc; v_r := v_i; end if;
    end loop;
  end if;
  v_r := greatest(1, least(v_r, v_n - 1, 5));
  for v_i in 1..v_n loop
    if v_i <= v_r then
      update participants set path = 'rep', is_rep = true, group_n = v_i,
             persona = (array['senator','council'])[1 + floor(random()*2)::int]
       where id = v_ids[v_i];
    else
      v_pth := case when (((v_i - v_r - 1) / v_r) % 2) = 0 then 'know' else 'new' end;
      v_per := case v_pth
        when 'know' then (array['asfinance','nightshift','senior'])[1 + floor(random()*3)::int]
        else (array['firstyear','transfer','intl'])[1 + floor(random()*3)::int] end;
      update participants set path = v_pth, persona = v_per, group_n = ((v_i - v_r - 1) % v_r) + 1
       where id = v_ids[v_i];
    end if;
  end loop;
  update sessions set status = 'live', rep_count = v_r, group_size = (v_n - v_r) / v_r where code = p_code;
  return jsonb_build_object('participants', v_n, 'reps', v_r, 'students', v_n - v_r);
end $$;

create or replace function public.team_set_stage(p_pass text, p_code text, p_decision text, p_stage text)
returns void language plpgsql security definer set search_path = public, priv as $$
begin
  if not priv.team_ok(p_pass) then raise exception 'Wrong passcode'; end if;
  if p_stage not in ('draft','open','closed','vote','result') then raise exception 'Bad stage'; end if;
  update decision_stages set stage = p_stage, updated_at = now()
   where session = p_code and decision_id = p_decision;
end $$;

create or replace function public.team_save_summary(
  p_pass text, p_code text, p_decision text, p_lines jsonb, p_published boolean, p_checked boolean)
returns void language plpgsql security definer set search_path = public, priv as $$
begin
  if not priv.team_ok(p_pass) then raise exception 'Wrong passcode'; end if;
  update summaries set lines = p_lines, published = p_published, checked = p_checked
   where session = p_code and decision_id = p_decision;
end $$;

create or replace function public.team_set_note(p_pass text, p_code text, p_decision text, p_note text)
returns void language plpgsql security definer set search_path = public, priv as $$
begin
  if not priv.team_ok(p_pass) then raise exception 'Wrong passcode'; end if;
  update decision_stages set outcome_note = coalesce(p_note,'')
   where session = p_code and decision_id = p_decision;
end $$;

-- items: [{decision, kind, body, src, mins_ago, who:{name,college,year,label,rep}, replies:[{body, mins_ago, who:{...}}]}]
create or replace function public.team_seed(p_pass text, p_code text, p_items jsonb)
returns int language plpgsql security definer set search_path = public, priv as $$
declare it jsonb; rp jsonb; v_id uuid; v_n int := 0;
begin
  if not priv.team_ok(p_pass) then raise exception 'Wrong passcode'; end if;
  for it in select * from jsonb_array_elements(p_items) loop
    insert into posts(session, decision_id, author_id, kind, body, source_url, created_at)
    values (p_code, it->>'decision', priv.seed_person(p_code, it->'who'), it->>'kind', it->>'body',
            nullif(it->>'src',''), now() - make_interval(mins => coalesce((it->>'mins_ago')::int, 20)))
    returning id into v_id;
    v_n := v_n + 1;
    for rp in select * from jsonb_array_elements(coalesce(it->'replies','[]')) loop
      insert into posts(session, decision_id, author_id, kind, body, parent_id, created_at)
      values (p_code, it->>'decision', priv.seed_person(p_code, rp->'who'), 'op', rp->>'body', v_id,
              now() - make_interval(mins => coalesce((rp->>'mins_ago')::int, 10)));
      v_n := v_n + 1;
    end loop;
  end loop;
  return v_n;
end $$;

-- everything, for the team console and CSV export
create or replace function public.team_dump(p_pass text, p_code text) returns jsonb
language plpgsql security definer set search_path = public, priv as $$
begin
  if not priv.team_ok(p_pass) then raise exception 'Wrong passcode'; end if;
  return jsonb_build_object(
    'session',      (select to_jsonb(s) from sessions s where code = p_code),
    'participants', (select coalesce(jsonb_agg(to_jsonb(x) order by x.joined_at), '[]') from participants x where session = p_code),
    'stages',       (select coalesce(jsonb_agg(to_jsonb(x) order by x.decision_id), '[]') from decision_stages x where session = p_code),
    'posts',        (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at), '[]') from posts x where session = p_code),
    'votes',        (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from votes x where session = p_code),
    'stars',        (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from stars x where session = p_code),
    'rep_votes',    (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from rep_votes x where session = p_code),
    'summaries',    (select coalesce(jsonb_agg(to_jsonb(x) order by x.decision_id), '[]') from summaries x where session = p_code),
    'reports',      (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at), '[]') from reports x where session = p_code),
    'presence',     (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from presence x where session = p_code));
end $$;

create or replace function public.team_reset(p_pass text, p_code text, p_confirm text)
returns void language plpgsql security definer set search_path = public, priv as $$
begin
  if not priv.team_ok(p_pass) then raise exception 'Wrong passcode'; end if;
  if p_confirm <> 'RESET' then raise exception 'Type RESET to confirm'; end if;
  delete from sessions where code = p_code;
end $$;

-- test bots: fake students for dry runs (flagged is_bot = true in the data)
create or replace function public.team_add_bots(p_pass text, p_code text, p_n int)
returns int language plpgsql security definer set search_path = public, priv as $$
declare v_s sessions; v_i int; v_path text; v_per text; v_gn int;
  v_names text[] := array['Ana','Ben','Cleo','Dev','Eli','Fay','Gus','Hana','Ira','Jun','Kit','Lux','Mo','Nia','Oz','Pam','Quin','Rae','Sol','Tess'];
  v_cols text[] := array['Revelle','Muir','Marshall','Warren','Roosevelt','Sixth','Seventh','Eighth'];
  v_yrs text[] := array['1st year','2nd year','3rd year','4th year+','Transfer'];
begin
  if not priv.team_ok(p_pass) then raise exception 'Wrong passcode'; end if;
  select * into v_s from sessions where code = p_code;
  if v_s.code is null then raise exception 'No such session'; end if;
  for v_i in 1..least(greatest(p_n,1),30) loop
    v_path := null; v_per := null; v_gn := null;
    if v_s.status = 'live' then
      select o_path, o_per, o_gn into v_path, v_per, v_gn from priv.late_assign(p_code, v_s.rep_count);
    end if;
    insert into participants(id, session, name, college, year, kind, path, persona, group_n, is_bot)
    values (gen_random_uuid(), p_code,
            'Bot ' || v_names[1 + floor(random()*20)::int] || ' ' || (10 + floor(random()*90))::int,
            v_cols[1 + floor(random()*8)::int], v_yrs[1 + floor(random()*5)::int],
            'student', v_path, v_per, v_gn, true);
  end loop;
  return p_n;
end $$;

-- makes the bots do what fits the current stage: post (open), report (closed), vote (vote)
create or replace function public.team_bot_act(p_pass text, p_code text) returns jsonb
language plpgsql security definer set search_path = public, priv as $$
declare d record; r record; v_posts int := 0; v_votes int := 0; v_reports int := 0;
  v_texts text[] := array['I think this matters more than people realize.','Does anyone know when the money has to be spent?',
    'Honestly I would rather see the shuttles.','The bigger headliner would get me out there.',
    'Can someone explain who actually decides this?','I commute, so the late shuttles would help me.'];
begin
  if not priv.team_ok(p_pass) then raise exception 'Wrong passcode'; end if;
  for d in select decision_id, stage from decision_stages where session = p_code loop
    for r in select * from participants where session = p_code and is_bot and kind = 'student' and path is not null loop
      if d.stage = 'open' then
        if random() < 0.6 and not exists (select 1 from posts where session = p_code
             and decision_id = d.decision_id and author_id = r.id) then
          insert into posts(session, decision_id, author_id, kind, body)
          values (p_code, d.decision_id, r.id,
                  case when r.is_rep then 'off' when random() < 0.5 then 'q' else 'op' end,
                  v_texts[1 + floor(random()*6)::int]);
          v_posts := v_posts + 1;
        end if;
      elsif d.stage = 'closed' then
        if random() < 0.3 and not r.is_rep and not exists (select 1 from reports where session = p_code
             and decision_id = d.decision_id and participant_id = r.id) then
          insert into reports(session, decision_id, participant_id, body, caught)
          values (p_code, d.decision_id, r.id, 'The last bullet has a wrong number in it.', true);
          v_reports := v_reports + 1;
        end if;
      elsif d.stage = 'vote' then
        if r.is_rep then
          insert into rep_votes(session, decision_id, rep_id, choice)
          values (p_code, d.decision_id, r.id, (array['A','B'])[1 + floor(random()*2)::int])
          on conflict (session, decision_id, rep_id) do nothing;
        else
          insert into votes(session, decision_id, participant_id, choice)
          values (p_code, d.decision_id, r.id, (array['A','B','B','N'])[1 + floor(random()*4)::int])
          on conflict (session, decision_id, participant_id) do nothing;
          v_votes := v_votes + 1;
        end if;
      end if;
    end loop;
    if d.stage = 'vote' then
      insert into vote_ticks(session, decision_id, n) values (p_code, d.decision_id, 1)
      on conflict (session, decision_id) do update set n = vote_ticks.n + 1;
    end if;
  end loop;
  return jsonb_build_object('posts', v_posts, 'votes', v_votes, 'reports', v_reports);
end $$;

-- ---------------------------------------------------------------- live updates
-- phones and the console listen to changes on these tables
do $$
declare t text;
begin
  foreach t in array array['sessions','participants','decision_stages','posts','summaries','vote_ticks'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;

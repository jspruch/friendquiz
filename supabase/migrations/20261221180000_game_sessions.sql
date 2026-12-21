create schema private;

grant usage on schema private to anon, authenticated;

create table public.game_sessions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes (id) on delete cascade,
  owner_id uuid not null references public.profiles (id) on delete cascade,
  code text not null unique check (char_length(code) = 6),
  current_slide text not null default 'lobby' check (char_length(current_slide) between 1 and 40),
  screen jsonb not null check (jsonb_typeof(screen) = 'object' and octet_length(screen::text) <= 1000000),
  clip jsonb not null default '{"playing": false, "restarts": 0, "volume": 80}'::jsonb
    check (jsonb_typeof(clip) = 'object' and octet_length(clip::text) <= 1000),
  blackout boolean not null default false,
  show_teams boolean not null default true,
  revision bigint not null default 1,
  status text not null default 'live' check (status in ('live', 'finished')),
  created_at timestamptz not null default now(),
  finished_at timestamptz
);

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.game_sessions (id) on delete cascade,
  name text not null check (
    char_length(name) between 1 and 60
    and btrim(name, E' \t\n\r\u00a0\u3000\u200b\ufeff') <> ''
  ),
  position int not null check (position >= 1),
  unique (session_id, position)
);

create table public.scores (
  team_id uuid not null references public.teams (id) on delete cascade,
  category_position int not null check (category_position between 1 and 9),
  points int not null check (points between 0 and 5),
  primary key (team_id, category_position)
);

create table public.tiebreak_guesses (
  team_id uuid not null references public.teams (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete cascade,
  guess numeric not null check (guess not in ('NaN', 'Infinity', '-Infinity')),
  primary key (team_id, question_id)
);

create index game_sessions_owner_id_idx on public.game_sessions (owner_id);
create index game_sessions_quiz_id_created_at_idx on public.game_sessions (quiz_id, created_at desc);
create unique index game_sessions_one_live_per_quiz_idx on public.game_sessions (quiz_id) where status = 'live';
create index tiebreak_guesses_question_id_idx on public.tiebreak_guesses (question_id);

alter table public.game_sessions enable row level security;
alter table public.teams enable row level security;
alter table public.scores enable row level security;
alter table public.tiebreak_guesses enable row level security;

create policy "Users read their own games" on public.game_sessions
  for select to authenticated using ((select auth.uid()) = owner_id);

create policy "Users update their own games" on public.game_sessions
  for update to authenticated
  using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);

create policy "Users read teams of their own games" on public.teams
  for select to authenticated using (
    exists (select 1 from public.game_sessions g where g.id = session_id and g.owner_id = (select auth.uid()))
  );

create policy "Users rename teams of their own games" on public.teams
  for update to authenticated
  using (
    exists (select 1 from public.game_sessions g where g.id = session_id and g.owner_id = (select auth.uid()))
  )
  with check (
    exists (select 1 from public.game_sessions g where g.id = session_id and g.owner_id = (select auth.uid()))
  );

create policy "Users manage scores of their own games" on public.scores
  for all to authenticated
  using (
    exists (
      select 1 from public.teams t
      join public.game_sessions g on g.id = t.session_id
      where t.id = team_id and g.owner_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.teams t
      join public.game_sessions g on g.id = t.session_id
      where t.id = team_id and g.owner_id = (select auth.uid())
    )
  );

create policy "Users manage guesses of their own games" on public.tiebreak_guesses
  for all to authenticated
  using (
    exists (
      select 1 from public.teams t
      join public.game_sessions g on g.id = t.session_id
      where t.id = team_id and g.owner_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.teams t
      join public.game_sessions g on g.id = t.session_id
      join public.questions q on q.quiz_id = g.quiz_id
      where t.id = team_id
        and g.owner_id = (select auth.uid())
        and q.id = question_id
        and q.category_id is null
    )
  );

create function private.game_sessions_before_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.status = 'finished' and new.status <> 'finished' then
    raise exception 'A finished game cannot be reopened' using errcode = '55000';
  end if;

  if old.status = 'finished' and (
    new.screen is distinct from old.screen
    or new.clip is distinct from old.clip
    or new.blackout is distinct from old.blackout
    or new.current_slide is distinct from old.current_slide
  ) then
    raise exception 'A finished game cannot be changed' using errcode = '55000';
  end if;

  new.finished_at := case
    when new.status = 'finished' then coalesce(old.finished_at, pg_catalog.now())
    else null
  end;

  if new.screen is distinct from old.screen
    or new.clip is distinct from old.clip
    or new.blackout is distinct from old.blackout
    or new.status is distinct from old.status
  then
    new.revision := old.revision + 1;
  else
    new.revision := old.revision;
  end if;

  return new;
end $$;

create function private.game_sessions_broadcast() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  begin
    perform realtime.send(
      pg_catalog.jsonb_build_object(
        'payload', new.screen,
        'blackout', new.blackout,
        'clip', new.clip,
        'revision', new.revision,
        'status', new.status
      ),
      'screen',
      'screen:' || new.code,
      true
    );
  exception when others then
    raise warning 'Screen broadcast failed: %', sqlerrm;
  end;
  return null;
end $$;

create trigger game_sessions_before_update before update on public.game_sessions
  for each row execute function private.game_sessions_before_update();

create trigger game_sessions_broadcast after update on public.game_sessions
  for each row when (old.revision is distinct from new.revision)
  execute function private.game_sessions_broadcast();

create function public.create_game(quiz uuid, team_names text[], teams_on_screen boolean)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  quiz_title text;
  quiz_done boolean;
  cleaned text[];
  team_count int;
  team_ids uuid[];
  lobby jsonb;
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  candidate text;
  new_session uuid;
begin
  if caller is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;

  select o.name, o.is_finished into quiz_title, quiz_done
  from public.quiz_overview o
  where o.id = quiz and o.owner_id = caller;

  if not found then
    raise exception 'Quiz not found' using errcode = '42501';
  end if;

  if not quiz_done then
    raise exception 'The quiz is not finished' using errcode = '55000';
  end if;

  if team_names is null
    or pg_catalog.array_ndims(team_names) is distinct from 1
    or pg_catalog.cardinality(team_names) not between 1 and 100
  then
    raise exception 'A game needs 1 to 100 teams' using errcode = '22023';
  end if;

  cleaned := array(
    select pg_catalog.btrim(t.n, E' \t\n\r\u00a0\u3000\u200b\ufeff')
    from pg_catalog.unnest(team_names) with ordinality as t(n, i)
    order by t.i
  );
  team_count := pg_catalog.cardinality(cleaned);

  if exists (
    select 1 from pg_catalog.unnest(cleaned) as c(n)
    where c.n is null or c.n = '' or pg_catalog.char_length(c.n) > 60
  ) then
    raise exception 'Team names must have 1 to 60 characters' using errcode = '22023';
  end if;

  team_ids := array(select pg_catalog.gen_random_uuid() from pg_catalog.generate_series(1, team_count));

  lobby := pg_catalog.jsonb_build_object(
    'kind', 'lobby',
    'quizName', quiz_title,
    'teams', case
      when teams_on_screen then (
        select pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object('id', t.id, 'name', t.n, 'color', (t.i - 1) % 6)
          order by t.i
        )
        from rows from (pg_catalog.unnest(team_ids), pg_catalog.unnest(cleaned)) with ordinality as t(id, n, i)
      )
      else null
    end
  );

  for attempt in 1..20 loop
    candidate := (
      select pg_catalog.string_agg(
        pg_catalog.substr(alphabet, (pg_catalog.get_byte(s.b, p.i) % 32) + 1, 1), '' order by p.i
      )
      from (select pg_catalog.uuid_send(pg_catalog.gen_random_uuid()) as b) s
      cross join pg_catalog.generate_series(0, 5) as p(i)
    );

    insert into public.game_sessions (quiz_id, owner_id, code, screen, show_teams)
    values (quiz, caller, candidate, lobby, coalesce(teams_on_screen, false))
    on conflict (code) do nothing
    returning id into new_session;

    exit when new_session is not null;
  end loop;

  if new_session is null then
    raise exception 'Could not create a game code' using errcode = '55000';
  end if;

  insert into public.teams (id, session_id, name, position)
  select t.id, new_session, t.n, t.i::int
  from rows from (pg_catalog.unnest(team_ids), pg_catalog.unnest(cleaned)) with ordinality as t(id, n, i);

  return new_session;
end $$;

create function public.get_screen(game_code text)
returns table (payload jsonb, blackout boolean, clip jsonb, revision bigint, status text)
language sql stable security definer set search_path = '' as $$
  select g.screen, g.blackout, g.clip, g.revision, g.status
  from public.game_sessions g
  where g.code = pg_catalog.upper(game_code)
$$;

create function private.can_receive_screen(topic text) returns boolean
language sql stable security definer set search_path = '' as $$
  select topic is not null
    and pg_catalog.char_length(topic) = 13
    and pg_catalog.starts_with(topic, 'screen:')
    and exists (
      select 1 from public.game_sessions g where g.code = pg_catalog.substr(topic, 8)
    )
$$;

create function private.can_use_remote(topic text) returns boolean
language sql stable security definer set search_path = '' as $$
  select topic is not null
    and pg_catalog.char_length(topic) = 13
    and pg_catalog.starts_with(topic, 'remote:')
    and exists (
      select 1 from public.game_sessions g
      where g.code = pg_catalog.substr(topic, 8) and g.status = 'live'
    )
$$;

create policy "Screens receive the game whose code they know" on realtime.messages
  for select to anon, authenticated
  using (
    realtime.messages.extension = 'broadcast'
    and (select private.can_receive_screen((select realtime.topic())))
  );

create policy "Screens and presenters receive reports of a live game" on realtime.messages
  for select to anon, authenticated
  using (
    realtime.messages.extension in ('broadcast', 'presence')
    and (select private.can_use_remote((select realtime.topic())))
  );

create policy "Screens and presenters send reports of a live game" on realtime.messages
  for insert to anon, authenticated
  with check (
    realtime.messages.extension in ('broadcast', 'presence')
    and (select private.can_use_remote((select realtime.topic())))
  );

revoke all on public.game_sessions, public.teams, public.scores, public.tiebreak_guesses
  from public, anon, authenticated;

revoke execute on function private.game_sessions_before_update() from public, anon, authenticated;
revoke execute on function private.game_sessions_broadcast() from public, anon, authenticated;
revoke execute on function private.can_receive_screen(text) from public, anon, authenticated;
revoke execute on function private.can_use_remote(text) from public, anon, authenticated;
revoke execute on function public.create_game(uuid, text[], boolean) from public, anon, authenticated;
revoke execute on function public.get_screen(text) from public, anon, authenticated;

grant select on public.game_sessions to authenticated;
grant update (current_slide, screen, clip, blackout, status, finished_at)
  on public.game_sessions to authenticated;

grant select on public.teams to authenticated;
grant update (name) on public.teams to authenticated;

grant select, insert, update, delete on public.scores to authenticated;
grant select, insert, update, delete on public.tiebreak_guesses to authenticated;

grant execute on function private.can_receive_screen(text) to anon, authenticated;
grant execute on function private.can_use_remote(text) to anon, authenticated;
grant execute on function public.create_game(uuid, text[], boolean) to authenticated;
grant execute on function public.get_screen(text) to anon, authenticated;

create table public.quizzes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (btrim(name) <> '' and char_length(name) <= 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes (id) on delete cascade,
  position int not null check (position between 1 and 9),
  name text not null default '' check (char_length(name) <= 100),
  unique (quiz_id, position),
  unique (id, quiz_id)
);

create table public.questions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes (id) on delete cascade,
  category_id uuid,
  position int not null,
  text text not null default '',
  answer text not null default '',
  answer_number numeric check (answer_number not in ('NaN', 'Infinity', '-Infinity')),
  media_type text not null default 'none' check (media_type in ('none', 'image', 'youtube')),
  image_path text,
  youtube_url text,
  yt_start int check (yt_start >= 0),
  yt_end int check (yt_end >= 0),
  yt_sound boolean not null default true,
  yt_autoplay boolean not null default false,
  yt_hide_title boolean not null default true,
  is_complete boolean generated always as (
    btrim(text, E' \t\n\r\u00a0\u3000\u200b\ufeff') <> ''
    and case
      when category_id is null then answer_number is not null
      else btrim(answer, E' \t\n\r\u00a0\u3000\u200b\ufeff') <> ''
    end
    and case media_type
      when 'image' then btrim(coalesce(image_path, ''), E' \t\n\r\u00a0\u3000\u200b\ufeff') <> ''
      when 'youtube' then btrim(coalesce(youtube_url, ''), E' \t\n\r\u00a0\u3000\u200b\ufeff') <> ''
      else true
    end
  ) stored not null,
  check (yt_end > yt_start),
  check (
    (category_id is null and position between 1 and 3)
    or (category_id is not null and position between 1 and 5)
  ),
  foreign key (category_id, quiz_id) references public.categories (id, quiz_id) on delete cascade,
  unique nulls not distinct (quiz_id, category_id, position) deferrable initially immediate
);

create index quizzes_owner_id_idx on public.quizzes (owner_id);
create index questions_category_id_idx on public.questions (category_id);

create view public.quiz_overview with (security_invoker = true) as
select
  q.id,
  q.owner_id,
  q.name,
  q.created_at,
  q.updated_at,
  (select count(*) from public.questions x where x.quiz_id = q.id and x.is_complete)::int as completed_questions,
  (
    (select count(*) from public.questions x where x.quiz_id = q.id and x.is_complete) = 48
    and (select count(*) from public.categories c where c.quiz_id = q.id and btrim(c.name, E' \t\n\r\u00a0\u3000\u200b\ufeff') <> '') = 9
  ) as is_finished
from public.quizzes q;

create function public.touch_quiz_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end $$;

create function public.touch_quiz_from_child() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.quizzes set updated_at = now() where id = new.quiz_id;
  return null;
end $$;

create trigger quizzes_touch_updated_at before update on public.quizzes
  for each row when (old is distinct from new) execute function public.touch_quiz_updated_at();

create trigger categories_touch_quiz after update on public.categories
  for each row when (old is distinct from new) execute function public.touch_quiz_from_child();

create trigger questions_touch_quiz after update on public.questions
  for each row when (old is distinct from new) execute function public.touch_quiz_from_child();

create function public.create_quiz(quiz_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  new_quiz uuid;
begin
  if caller is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;

  insert into public.quizzes (owner_id, name)
  values (caller, btrim(quiz_name))
  returning id into new_quiz;

  insert into public.categories (quiz_id, position)
  select new_quiz, p from generate_series(1, 9) as p;

  insert into public.questions (quiz_id, category_id, position)
  select new_quiz, c.id, q
  from public.categories c cross join generate_series(1, 5) as q
  where c.quiz_id = new_quiz;

  insert into public.questions (quiz_id, position)
  select new_quiz, t from generate_series(1, 3) as t;

  return new_quiz;
end $$;

alter table public.quizzes enable row level security;
alter table public.categories enable row level security;
alter table public.questions enable row level security;

create policy "Users read their own quizzes" on public.quizzes
  for select to authenticated using ((select auth.uid()) = owner_id);

create policy "Users rename their own quizzes" on public.quizzes
  for update to authenticated
  using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);

create policy "Users delete their own quizzes" on public.quizzes
  for delete to authenticated using ((select auth.uid()) = owner_id);

create policy "Users read categories of their own quizzes" on public.categories
  for select to authenticated using (
    exists (select 1 from public.quizzes q where q.id = quiz_id and q.owner_id = (select auth.uid()))
  );

create policy "Users rename categories of their own quizzes" on public.categories
  for update to authenticated
  using (
    exists (select 1 from public.quizzes q where q.id = quiz_id and q.owner_id = (select auth.uid()))
  )
  with check (
    exists (select 1 from public.quizzes q where q.id = quiz_id and q.owner_id = (select auth.uid()))
  );

create policy "Users read questions of their own quizzes" on public.questions
  for select to authenticated using (
    exists (select 1 from public.quizzes q where q.id = quiz_id and q.owner_id = (select auth.uid()))
  );

create policy "Users edit questions of their own quizzes" on public.questions
  for update to authenticated
  using (
    exists (select 1 from public.quizzes q where q.id = quiz_id and q.owner_id = (select auth.uid()))
  )
  with check (
    exists (select 1 from public.quizzes q where q.id = quiz_id and q.owner_id = (select auth.uid()))
  );

revoke all on public.quizzes, public.categories, public.questions, public.quiz_overview
  from public, anon, authenticated;

revoke execute on function public.touch_quiz_updated_at() from public, anon, authenticated;
revoke execute on function public.touch_quiz_from_child() from public, anon, authenticated;
revoke execute on function public.create_quiz(text) from public, anon, authenticated;

grant select, delete on public.quizzes to authenticated;
grant update (name) on public.quizzes to authenticated;

grant select on public.categories to authenticated;
grant update (name) on public.categories to authenticated;

grant select on public.questions to authenticated;
grant update (
  position, text, answer, answer_number, media_type, image_path, youtube_url,
  yt_start, yt_end, yt_sound, yt_autoplay, yt_hide_title
) on public.questions to authenticated;

grant select on public.quiz_overview to authenticated;

grant execute on function public.create_quiz(text) to authenticated;

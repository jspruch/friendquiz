delete from public.questions where category_id is null and position > 1;

do $$
declare
  old_check text;
begin
  select conname into strict old_check
  from pg_constraint
  where conrelid = 'public.questions'::regclass
    and contype = 'c'
    and pg_get_constraintdef(oid) like '%category_id IS NULL%';
  execute format('alter table public.questions drop constraint %I', old_check);
end $$;

alter table public.questions add constraint questions_position_range check (
  (category_id is null and position = 1)
  or (category_id is not null and position between 1 and 5)
);

create or replace view public.quiz_overview with (security_invoker = true) as
select
  q.id,
  q.owner_id,
  q.name,
  q.created_at,
  q.updated_at,
  (select count(*) from public.questions x where x.quiz_id = q.id and x.is_complete)::int as completed_questions,
  (
    (select count(*) from public.questions x where x.quiz_id = q.id and x.is_complete) = 46
    and (select count(*) from public.categories c where c.quiz_id = q.id and btrim(c.name, E' \t\n\r\u00a0\u3000\u200b\ufeff') <> '') = 9
  ) as is_finished
from public.quizzes q;

create or replace function public.create_quiz(quiz_name text) returns uuid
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

  insert into public.questions (quiz_id, position) values (new_quiz, 1);

  return new_quiz;
end $$;

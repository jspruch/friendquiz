begin;

alter table public.questions
  add column question_type text not null default 'open' check (question_type in ('open', 'choice')),
  add column option_a text not null default '' check (char_length(option_a) <= 200),
  add column option_b text not null default '' check (char_length(option_b) <= 200),
  add column option_c text not null default '' check (char_length(option_c) <= 200),
  add column correct_option text check (correct_option in ('a', 'b', 'c')),
  add constraint questions_choice_in_category check (category_id is not null or question_type = 'open');

drop view public.quiz_overview;

alter table public.questions drop column is_complete;

alter table public.questions add column is_complete boolean generated always as (
  (
    btrim(text, E' \t\n\r\u00a0\u3000\u200b\ufeff') <> ''
    or media_type in ('image', 'youtube')
  )
  and case
    when category_id is null then answer_number is not null
    when question_type = 'choice' then
      btrim(option_a, E' \t\n\r\u00a0\u3000\u200b\ufeff') <> ''
      and btrim(option_b, E' \t\n\r\u00a0\u3000\u200b\ufeff') <> ''
      and btrim(option_c, E' \t\n\r\u00a0\u3000\u200b\ufeff') <> ''
      and correct_option is not null
    else btrim(answer, E' \t\n\r\u00a0\u3000\u200b\ufeff') <> ''
  end
  and case media_type
    when 'image' then btrim(coalesce(image_path, ''), E' \t\n\r\u00a0\u3000\u200b\ufeff') <> ''
    when 'youtube' then btrim(coalesce(youtube_url, ''), E' \t\n\r\u00a0\u3000\u200b\ufeff') <> ''
    else true
  end
) stored not null;

create view public.quiz_overview with (security_invoker = true) as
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

revoke all on public.quiz_overview from public, anon, authenticated;
grant select on public.quiz_overview to authenticated;

grant update (question_type, option_a, option_b, option_c, correct_option) on public.questions to authenticated;

commit;

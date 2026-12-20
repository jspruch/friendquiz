alter table public.questions
  add column image_name text check (char_length(image_name) <= 200),
  add constraint questions_text_length check (char_length(text) <= 500),
  add constraint questions_answer_length check (char_length(answer) <= 200),
  add constraint questions_youtube_url_length check (char_length(youtube_url) <= 200),
  add constraint questions_image_path_format check (
    image_path is null
    or image_path ~ (
      '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/'
      || quiz_id::text || '/' || id::text || '\.(jpg|jpeg|png|gif|webp)$'
    )
  );

grant update (image_name) on public.questions to authenticated;

create function public.swap_questions(a uuid, b uuid) returns void
language sql security invoker set search_path = '' as $$
  update public.questions q set position = o.position
  from public.questions o
  where (q.id, o.id) in ((a, b), (b, a))
    and q.quiz_id = o.quiz_id
    and q.category_id is not distinct from o.category_id
$$;

revoke execute on function public.swap_questions(uuid, uuid) from public, anon, authenticated;
grant execute on function public.swap_questions(uuid, uuid) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'quiz-media', 'quiz-media', false, 10485760,
  array['image/jpeg', 'image/png', 'image/gif', 'image/webp']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "Users read images of their own quizzes" on storage.objects
  for select to authenticated using (
    objects.bucket_id = 'quiz-media'
    and split_part(objects.name, '/', 1) = (select auth.uid())::text
    and objects.name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|jpeg|png|gif|webp)$'
    and exists (
      select 1
      from public.questions qu
      join public.quizzes q on q.id = qu.quiz_id
      where q.owner_id = (select auth.uid())
        and q.id::text = split_part(objects.name, '/', 2)
        and qu.id::text = split_part(split_part(objects.name, '/', 3), '.', 1)
    )
  );

create policy "Users upload images to their own quizzes" on storage.objects
  for insert to authenticated with check (
    objects.bucket_id = 'quiz-media'
    and split_part(objects.name, '/', 1) = (select auth.uid())::text
    and objects.name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|jpeg|png|gif|webp)$'
    and exists (
      select 1
      from public.questions qu
      join public.quizzes q on q.id = qu.quiz_id
      where q.owner_id = (select auth.uid())
        and q.id::text = split_part(objects.name, '/', 2)
        and qu.id::text = split_part(split_part(objects.name, '/', 3), '.', 1)
    )
  );

create policy "Users replace images of their own quizzes" on storage.objects
  for update to authenticated
  using (
    objects.bucket_id = 'quiz-media'
    and split_part(objects.name, '/', 1) = (select auth.uid())::text
    and objects.name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|jpeg|png|gif|webp)$'
    and exists (
      select 1
      from public.questions qu
      join public.quizzes q on q.id = qu.quiz_id
      where q.owner_id = (select auth.uid())
        and q.id::text = split_part(objects.name, '/', 2)
        and qu.id::text = split_part(split_part(objects.name, '/', 3), '.', 1)
    )
  )
  with check (
    objects.bucket_id = 'quiz-media'
    and split_part(objects.name, '/', 1) = (select auth.uid())::text
    and objects.name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|jpeg|png|gif|webp)$'
    and exists (
      select 1
      from public.questions qu
      join public.quizzes q on q.id = qu.quiz_id
      where q.owner_id = (select auth.uid())
        and q.id::text = split_part(objects.name, '/', 2)
        and qu.id::text = split_part(split_part(objects.name, '/', 3), '.', 1)
    )
  );

create policy "Users delete images of their own quizzes" on storage.objects
  for delete to authenticated using (
    objects.bucket_id = 'quiz-media'
    and split_part(objects.name, '/', 1) = (select auth.uid())::text
    and objects.name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|jpeg|png|gif|webp)$'
    and exists (
      select 1
      from public.questions qu
      join public.quizzes q on q.id = qu.quiz_id
      where q.owner_id = (select auth.uid())
        and q.id::text = split_part(objects.name, '/', 2)
        and qu.id::text = split_part(split_part(objects.name, '/', 3), '.', 1)
    )
  );

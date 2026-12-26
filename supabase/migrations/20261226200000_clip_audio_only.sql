alter table public.questions add column yt_audio_only boolean not null default false;

grant update (yt_audio_only) on public.questions to authenticated;

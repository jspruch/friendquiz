import { useState, type KeyboardEvent } from 'react'
import { Input } from '@/components/ui/input'
import { sameValue, useAutosavedValue } from './autosave'
import type { Question, QuestionPatch } from './types'
import {
  canonicalYouTubeUrl,
  formatClipTime,
  formatSpan,
  formatTime,
  parseTime,
  youTubeId,
} from './youtube'
import { YouTubePreview, type YouTubeMeta } from './YouTubePreview'

const MAX_TITLE = 100

type Range = { start: number | null; end: number | null }
type Options = { sound: boolean; autoplay: boolean; hideTitle: boolean; audioOnly: boolean }
type Drafts = { start: string; end: string }

const timeInputClass =
  'h-11 rounded-[10px] border-input bg-card px-3 text-base text-foreground md:text-base xl:text-[15px] aria-invalid:border-destructive'

function draftsOf(range: Range): Drafts {
  return {
    start: range.start === null ? '' : formatClipTime(range.start),
    end: range.end === null ? '' : formatClipTime(range.end),
  }
}

function readDrafts(drafts: Drafts): {
  range: Range | null
  startInvalid: boolean
  endInvalid: boolean
  order: boolean
} {
  const start = drafts.start.trim() === '' ? null : parseTime(drafts.start)
  const end = drafts.end.trim() === '' ? null : parseTime(drafts.end)
  const startInvalid = drafts.start.trim() !== '' && start === null
  const endInvalid = drafts.end.trim() !== '' && end === null
  const order = end !== null && end <= (start ?? 0)
  const range = startInvalid || endInvalid || order ? null : { start, end }
  return { range, startInvalid, endInvalid, order }
}

function shortTitle(title: string): string {
  const letters = Array.from(title)
  return letters.length > MAX_TITLE ? `${letters.slice(0, MAX_TITLE).join('')}…` : title
}

function fragmentLabel(range: Range, duration: number | null): string | null {
  const from = range.start ?? 0
  const to = range.end ?? duration
  if (to === null || to <= from) return null
  if (range.end === null) {
    return `Podgląd fragmentu ${formatClipTime(from)}–${formatTime(to)} (${Math.round(to - from)} s)`
  }
  return `Podgląd fragmentu ${formatClipTime(from)}–${formatClipTime(to)} (${formatSpan(to - from)} s)`
}

function FieldError({ id, children }: { id: string; children: string }) {
  return (
    <span id={id} role="alert" className="text-[13px] font-normal text-destructive">
      {children}
    </span>
  )
}

export function YouTubeEditor({
  question,
  onChange,
  compact = false,
}: {
  question: Question
  onChange: (patch: QuestionPatch) => Promise<void>
  compact?: boolean
}) {
  const id = question.id
  const [expanded, setExpanded] = useState(false)
  const savedUrl = useAutosavedValue(
    `question:${id}:youtube_url`,
    question.youtube_url ?? '',
    (value) => onChange({ youtube_url: value }),
    { delayMs: 0 },
  )
  const range = useAutosavedValue<Range>(
    `question:${id}:yt_range`,
    { start: question.yt_start, end: question.yt_end },
    (value) => onChange({ yt_start: value.start, yt_end: value.end }),
  )
  const options = useAutosavedValue<Options>(
    `question:${id}:yt_options`,
    {
      sound: question.yt_sound,
      autoplay: question.yt_autoplay,
      hideTitle: question.yt_hide_title,
      audioOnly: question.yt_audio_only,
    },
    (value) =>
      onChange({
        yt_sound: value.sound,
        yt_autoplay: value.autoplay,
        yt_hide_title: value.hideTitle,
        yt_audio_only: value.audioOnly,
      }),
    { delayMs: 0 },
  )

  const [urlDraft, setUrlDraft] = useState(savedUrl.value)
  const [seenUrl, setSeenUrl] = useState(savedUrl.value)
  const [urlInvalid, setUrlInvalid] = useState(false)
  if (seenUrl !== savedUrl.value) {
    setSeenUrl(savedUrl.value)
    setUrlDraft(savedUrl.value)
    setUrlInvalid(false)
  }

  const [drafts, setDrafts] = useState(() => draftsOf(range.value))
  const [seenRange, setSeenRange] = useState(range.value)
  const [ownRange, setOwnRange] = useState(range.value)
  if (!sameValue(seenRange, range.value)) {
    setSeenRange(range.value)
    if (!sameValue(ownRange, range.value)) {
      setOwnRange(range.value)
      setDrafts(draftsOf(range.value))
    }
  }

  const [meta, setMeta] = useState<(YouTubeMeta & { videoId: string }) | null>(null)

  const videoId = youTubeId(savedUrl.value)
  const loaded = meta !== null && meta.videoId === videoId ? meta : null
  const parsed = readDrafts(drafts)
  const label = videoId === null ? null : fragmentLabel(range.value, loaded?.duration ?? null)

  function load() {
    const found = youTubeId(urlDraft)
    if (found === null) {
      setUrlInvalid(true)
      return
    }
    const canonical = canonicalYouTubeUrl(found)
    setUrlInvalid(false)
    setUrlDraft(canonical)
    savedUrl.setValue(canonical)
  }

  function onUrlKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== 'Enter') return
    event.preventDefault()
    load()
  }

  function changeTime(field: keyof Drafts, value: string) {
    const next = { ...drafts, [field]: value }
    setDrafts(next)
    const result = readDrafts(next)
    if (result.range === null) {
      setOwnRange(range.revert())
      return
    }
    setOwnRange(result.range)
    range.setValue(result.range)
  }

  function commitTime() {
    void range.flush()
  }

  function onTimeKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== 'Enter') return
    event.preventDefault()
    commitTime()
  }

  function changeOption(field: keyof Options, checked: boolean) {
    const sound = field === 'audioOnly' && checked ? { sound: true } : {}
    options.setValue({ ...options.value, [field]: checked, ...sound })
  }

  const loadedLine =
    loaded === null
      ? null
      : `✓ Film znaleziony${loaded.title === '' ? '' : ` · „${shortTitle(loaded.title)}”`}${
          loaded.duration > 0 ? ` · ${formatTime(loaded.duration)}` : ''
        }`

  const urlField = (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={`yt-url-${id}`} className="text-[13px] font-semibold text-muted-foreground">
        Link do filmu na YouTube
      </label>
      <div className="flex gap-2">
        <Input
          id={`yt-url-${id}`}
          type="url"
          value={urlDraft}
          aria-invalid={urlInvalid}
          aria-describedby={`yt-url-status-${id}`}
          onChange={(event) => {
            setUrlDraft(event.target.value)
            setUrlInvalid(false)
          }}
          onKeyDown={onUrlKeyDown}
          className="h-[46px] min-w-0 flex-1 rounded-[10px] border-input bg-card px-3.5 text-base xl:h-11 text-[#1E1B4B] md:text-base xl:text-sm"
        />
        <button
          type="button"
          onClick={load}
          className="min-h-11 cursor-pointer rounded-[10px] border-0 bg-primary px-3.5 text-sm font-semibold text-white"
        >
          Wczytaj
        </button>
      </div>
      <span id={`yt-url-status-${id}`}>
        {urlInvalid ? (
          <span role="alert" className="text-xs font-medium text-destructive">
            To nie jest link do filmu na YouTube.
          </span>
        ) : (
          loadedLine && (
            <span className="break-words text-xs font-medium text-[#166534]">{loadedLine}</span>
          )
        )}
      </span>
    </div>
  )

  if (compact && !expanded) {
    const chips = [
      `Od ${formatClipTime(range.value.start ?? 0)}`,
      range.value.end === null ? 'Do końca' : `Do ${formatClipTime(range.value.end)}`,
      `Dźwięk: ${options.value.sound ? 'wł.' : 'wył.'}`,
      ...(options.value.audioOnly ? ['Tylko dźwięk'] : []),
    ]
    return (
      <div className="flex flex-col gap-2.5">
        {urlField}
        <div className="flex flex-wrap gap-2">
          {chips.map((chip) => (
            <button
              key={chip}
              type="button"
              aria-expanded={false}
              onClick={() => setExpanded(true)}
              className="min-h-11 cursor-pointer rounded-[8px] border-0 bg-secondary px-2.5 text-xs text-secondary-foreground"
            >
              {chip}
            </button>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap gap-4">
        <div className="flex flex-[1_1_340px] flex-col gap-3">
          {urlField}
          <div className="flex flex-wrap gap-3">
            <div className="flex flex-[1_1_100px] flex-col gap-1.5">
              <label htmlFor={`yt-start-${id}`} className="text-[13px] font-semibold text-muted-foreground">
                Start od
              </label>
              <Input
                id={`yt-start-${id}`}
                type="text"
                value={drafts.start}
                aria-invalid={parsed.startInvalid}
                aria-describedby={parsed.startInvalid ? `yt-start-error-${id}` : undefined}
                onChange={(event) => changeTime('start', event.target.value)}
                onBlur={commitTime}
                onKeyDown={onTimeKeyDown}
                className={timeInputClass}
              />
              {parsed.startInvalid && (
                <FieldError id={`yt-start-error-${id}`}>Wpisz czas jako m:ss lub m:ss.d, np. 1:05 albo 1:05.3.</FieldError>
              )}
            </div>
            <div className="flex flex-[1_1_100px] flex-col gap-1.5">
              <label htmlFor={`yt-end-${id}`} className="text-[13px] font-semibold text-muted-foreground">
                Koniec na
              </label>
              <Input
                id={`yt-end-${id}`}
                type="text"
                value={drafts.end}
                aria-invalid={parsed.endInvalid || parsed.order}
                aria-describedby={
                  parsed.endInvalid || parsed.order ? `yt-end-error-${id}` : undefined
                }
                onChange={(event) => changeTime('end', event.target.value)}
                onBlur={commitTime}
                onKeyDown={onTimeKeyDown}
                className={timeInputClass}
              />
              {parsed.endInvalid && (
                <FieldError id={`yt-end-error-${id}`}>Wpisz czas jako m:ss lub m:ss.d, np. 1:05 albo 1:05.3.</FieldError>
              )}
              {parsed.order && !parsed.endInvalid && (
                <FieldError id={`yt-end-error-${id}`}>Koniec musi być po starcie.</FieldError>
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-x-4 text-sm">
            <label className="flex min-h-11 items-center gap-2">
              <input
                type="checkbox"
                checked={options.value.sound}
                onChange={(event) => changeOption('sound', event.target.checked)}
              />
              Dźwięk włączony
            </label>
            <label className="flex min-h-11 items-center gap-2">
              <input
                type="checkbox"
                checked={options.value.autoplay}
                onChange={(event) => changeOption('autoplay', event.target.checked)}
              />
              Autoodtwarzanie
            </label>
            <label className="flex min-h-11 items-center gap-2">
              <input
                type="checkbox"
                checked={options.value.hideTitle}
                onChange={(event) => changeOption('hideTitle', event.target.checked)}
              />
              Ukryj tytuł filmu
            </label>
            <label className="flex min-h-11 items-center gap-2">
              <input
                type="checkbox"
                checked={options.value.audioOnly}
                onChange={(event) => changeOption('audioOnly', event.target.checked)}
              />
              Tylko dźwięk
            </label>
          </div>
        </div>
        <div className="flex flex-[0_1_300px] flex-col gap-2">
          <YouTubePreview
            videoId={videoId}
            start={range.value.start}
            end={range.value.end}
            muted={!options.value.sound}
            onMeta={(next) => {
              if (videoId !== null) setMeta({ ...next, videoId })
            }}
          />
          {label && <span className="text-xs text-muted-foreground">{label}</span>}
        </div>
      </div>
      <p className="m-0 text-xs text-muted-foreground">
        Obsługiwane linki: youtube.com/watch?v=… oraz youtu.be/…
      </p>
    </div>
  )
}

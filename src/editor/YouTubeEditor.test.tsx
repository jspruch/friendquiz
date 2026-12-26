import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { TYPING_SAVE_DELAY_MS } from './autosave'
import { makeQuestion } from './test-helpers'
import type { Question, QuestionPatch } from './types'
import { YouTubeEditor } from './YouTubeEditor'

const preview = vi.hoisted(() => ({
  props: null as null | {
    videoId: string | null
    start: number | null
    end: number | null
    muted: boolean
    onMeta: (meta: { title: string; duration: number }) => void
  },
}))

vi.mock('./YouTubePreview', () => ({
  YouTubePreview: (props: NonNullable<typeof preview.props>) => {
    preview.props = props
    return <div data-testid="preview" />
  },
}))

const ID = 'dQw4w9WgXcQ'
const CANONICAL = `https://www.youtube.com/watch?v=${ID}`

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  preview.props = null
})

afterEach(() => {
  vi.useRealTimers()
})

function setup(overrides: Partial<Question> = {}, onChange?: (patch: QuestionPatch) => Promise<void>) {
  const handler = onChange ?? vi.fn().mockResolvedValue(undefined)
  const element = (question: Question) => <YouTubeEditor question={question} onChange={handler} />
  const view = render(
    element(makeQuestion({ media_type: 'youtube', youtube_url: CANONICAL, ...overrides })),
  )
  return { onChange: handler as ReturnType<typeof vi.fn>, rerenderWith: (q: Question) => view.rerender(element(q)), ...view }
}

const link = () => screen.getByLabelText('Link do filmu na YouTube') as HTMLInputElement
const start = () => screen.getByLabelText('Start od') as HTMLInputElement
const end = () => screen.getByLabelText('Koniec na') as HTMLInputElement
const sound = () => screen.getByLabelText('Dźwięk włączony') as HTMLInputElement
const autoplay = () => screen.getByLabelText('Autoodtwarzanie') as HTMLInputElement
const hideTitle = () => screen.getByLabelText('Ukryj tytuł filmu') as HTMLInputElement

async function settle(ms = TYPING_SAVE_DELAY_MS) {
  await act(() => vi.advanceTimersByTimeAsync(ms))
}

function type(input: HTMLInputElement, value: string) {
  fireEvent.change(input, { target: { value } })
}

test('shows the saved link, the times and the options', () => {
  setup({ yt_start: 42, yt_end: 65, yt_sound: true, yt_autoplay: false, yt_hide_title: true })
  expect(link().value).toBe(CANONICAL)
  expect(start().value).toBe('0:42')
  expect(end().value).toBe('1:05')
  expect(sound().checked).toBe(true)
  expect(autoplay().checked).toBe(false)
  expect(hideTitle().checked).toBe(true)
  expect(screen.getByText('Obsługiwane linki: youtube.com/watch?v=… oraz youtu.be/…')).toBeTruthy()
})

test('passes the video, the fragment and the sound setting to the preview', () => {
  setup({ yt_start: 42, yt_end: 65, yt_sound: false })
  expect(preview.props).toMatchObject({ videoId: ID, start: 42, end: 65, muted: true })
})

test('shows no video in the preview when there is no link', () => {
  setup({ youtube_url: null })
  expect(preview.props?.videoId).toBeNull()
})

test('saves the canonical link when Wczytaj is pressed', async () => {
  const { onChange } = setup({ youtube_url: null })
  type(link(), `https://youtu.be/${ID}?t=42`)
  fireEvent.click(screen.getByRole('button', { name: 'Wczytaj' }))
  await settle(0)
  expect(onChange).toHaveBeenCalledTimes(1)
  expect(onChange).toHaveBeenCalledWith({ youtube_url: CANONICAL })
  expect(link().value).toBe(CANONICAL)
  expect(preview.props?.videoId).toBe(ID)
})

test('loads the link when Enter is pressed in the link field', async () => {
  const { onChange } = setup({ youtube_url: null })
  type(link(), `https://m.youtube.com/watch?v=${ID}&t=42s&list=PL1`)
  fireEvent.keyDown(link(), { key: 'Enter' })
  await settle(0)
  expect(onChange).toHaveBeenCalledWith({ youtube_url: CANONICAL })
})

test('does not save the link while it is being typed', async () => {
  const { onChange } = setup({ youtube_url: null })
  type(link(), CANONICAL)
  await settle(5000)
  expect(onChange).not.toHaveBeenCalled()
})

test.each([
  'https://www.youtube.com/shorts/dQw4w9WgXcQ',
  'https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ',
  'https://www.youtube.com/watch?v=short',
  'abc',
  '',
])('refuses the link "%s" and saves nothing', async (value) => {
  const { onChange } = setup({ youtube_url: null })
  type(link(), value)
  fireEvent.click(screen.getByRole('button', { name: 'Wczytaj' }))
  await settle(5000)
  expect(screen.getByText('To nie jest link do filmu na YouTube.')).toBeTruthy()
  expect(onChange).not.toHaveBeenCalled()
  expect(preview.props?.videoId).toBeNull()
})

test('removes the link error when the person types again', () => {
  setup({ youtube_url: null })
  type(link(), 'abc')
  fireEvent.click(screen.getByRole('button', { name: 'Wczytaj' }))
  type(link(), 'abcd')
  expect(screen.queryByText('To nie jest link do filmu na YouTube.')).toBeNull()
})

test('shows the title and the length once the preview has loaded the film', () => {
  setup()
  act(() => preview.props?.onMeta({ title: 'Home Alone – Jingle Bell Rock scene', duration: 161 }))
  expect(
    screen.getByText('✓ Film znaleziony · „Home Alone – Jingle Bell Rock scene” · 2:41'),
  ).toBeTruthy()
})

test('does not show the title of the previous film for a new link', async () => {
  setup()
  act(() => preview.props?.onMeta({ title: 'Pierwszy film', duration: 161 }))
  expect(screen.getByText(/Pierwszy film/)).toBeTruthy()
  type(link(), 'https://youtu.be/aaaaaaaaaaa')
  fireEvent.click(screen.getByRole('button', { name: 'Wczytaj' }))
  await settle(0)
  expect(preview.props?.videoId).toBe('aaaaaaaaaaa')
  expect(screen.queryByText(/Pierwszy film/)).toBeNull()
  expect(screen.queryByText(/Film znaleziony/)).toBeNull()
  act(() => preview.props?.onMeta({ title: 'Drugi film', duration: 90 }))
  expect(screen.getByText('✓ Film znaleziony · „Drugi film” · 1:30')).toBeTruthy()
})

test('shows a title that looks like markup as plain text', () => {
  const { container } = setup()
  act(() => preview.props?.onMeta({ title: '<img src=x onerror=alert(1)>', duration: 10 }))
  expect(container.querySelector('img')).toBeNull()
  expect(screen.getByText(/<img src=x onerror=alert\(1\)>/)).toBeTruthy()
})

test('shortens a very long title', () => {
  setup()
  act(() => preview.props?.onMeta({ title: 'a'.repeat(300), duration: 10 }))
  const line = screen.getByText(/✓ Film znaleziony/)
  expect(line.textContent?.length).toBeLessThan(150)
  expect(line.textContent).toContain('…')
})

test('shows the length alone when the film has no title', () => {
  setup()
  act(() => preview.props?.onMeta({ title: '', duration: 161 }))
  expect(screen.getByText('✓ Film znaleziony · 2:41')).toBeTruthy()
})

test('shows the fragment label with its length', () => {
  setup({ yt_start: 42, yt_end: 65 })
  expect(screen.getByText('Podgląd fragmentu 0:42–1:05 (23 s)')).toBeTruthy()
})

test('shows the whole clip in the label when no times are set and the length is known', () => {
  setup()
  expect(screen.queryByText(/Podgląd fragmentu/)).toBeNull()
  act(() => preview.props?.onMeta({ title: 'Film', duration: 161 }))
  expect(screen.getByText('Podgląd fragmentu 0:00–2:41 (161 s)')).toBeTruthy()
})

test('uses the film length for a missing end and zero for a missing start', () => {
  setup({ yt_start: 42 })
  act(() => preview.props?.onMeta({ title: 'Film', duration: 161 }))
  expect(screen.getByText('Podgląd fragmentu 0:42–2:41 (119 s)')).toBeTruthy()
})

test('ignores the film length when the start is past it', () => {
  setup({ yt_start: 500 })
  act(() => preview.props?.onMeta({ title: 'Film', duration: 161 }))
  expect(screen.queryByText(/Podgląd fragmentu/)).toBeNull()
})

test('saves start and end together in one patch', async () => {
  const { onChange } = setup()
  type(start(), '0:42')
  type(end(), '1:05')
  await settle()
  expect(onChange).toHaveBeenCalledTimes(1)
  expect(onChange).toHaveBeenCalledWith({ yt_start: 42, yt_end: 65 })
})

test('saves a start past the film length', async () => {
  const { onChange } = setup({ yt_start: 42, yt_end: 65 })
  act(() => preview.props?.onMeta({ title: 'Film', duration: 100 }))
  type(start(), '5:00')
  type(end(), '9:00')
  await settle()
  expect(onChange).toHaveBeenLastCalledWith({ yt_start: 300, yt_end: 540 })
})

test('shows saved times with their tenths of a second', () => {
  setup({ yt_start: 42.5, yt_end: 65 })
  expect(start().value).toBe('0:42.5')
  expect(end().value).toBe('1:05')
  expect(screen.getByText('Podgląd fragmentu 0:42.5–1:05 (22.5 s)')).toBeTruthy()
})

test('saves typed tenths of a second, with a dot or a comma', async () => {
  const { onChange } = setup()
  type(start(), '0:42,5')
  type(end(), '1:05.3')
  await settle()
  expect(onChange).toHaveBeenCalledWith({ yt_start: 42.5, yt_end: 65.3 })
})

test('refuses hundredths of a second', async () => {
  const { onChange } = setup()
  type(start(), '0:42.55')
  await settle()
  expect(onChange).not.toHaveBeenCalled()
  expect(screen.getByText('Wpisz czas jako m:ss lub m:ss.d, np. 1:05 albo 1:05.3.')).toBeTruthy()
})

test('refuses an end only a tenth before the start', async () => {
  const { onChange } = setup()
  type(start(), '0:42.5')
  type(end(), '0:42.4')
  await settle()
  expect(onChange).not.toHaveBeenCalled()
  expect(screen.getByText('Koniec musi być po starcie.')).toBeTruthy()
})

test.each([
  ['1:02:03', 3723],
  ['65', 65],
])('reads the typed time %s', async (typed, seconds) => {
  const { onChange } = setup()
  type(start(), typed)
  await settle()
  expect(onChange).toHaveBeenCalledWith({ yt_start: seconds, yt_end: null })
})

test('saves an empty field as no time', async () => {
  const { onChange } = setup({ yt_start: 42, yt_end: 65 })
  type(start(), '')
  await settle()
  expect(onChange).toHaveBeenCalledWith({ yt_start: null, yt_end: 65 })
})

test.each(['1:75', 'abc', '-5', '1:5'])('refuses the time "%s" and saves nothing', async (typed) => {
  const { onChange } = setup()
  type(start(), typed)
  await settle(5000)
  expect(screen.getByText('Wpisz czas jako m:ss lub m:ss.d, np. 1:05 albo 1:05.3.')).toBeTruthy()
  expect(onChange).not.toHaveBeenCalled()
})

test('refuses an invalid end time and saves nothing', async () => {
  const { onChange } = setup({ yt_start: 42 })
  type(end(), '1:99')
  await settle(5000)
  expect(screen.getByText('Wpisz czas jako m:ss lub m:ss.d, np. 1:05 albo 1:05.3.')).toBeTruthy()
  expect(onChange).not.toHaveBeenCalled()
})

test('refuses an end that is not after the start and saves nothing', async () => {
  const { onChange } = setup({ yt_start: 65, yt_end: 100 })
  type(end(), '1:05')
  await settle(5000)
  expect(screen.getByText('Koniec musi być po starcie.')).toBeTruthy()
  expect(onChange).not.toHaveBeenCalled()
})

test('refuses a start that moves past the end and saves once the end is fixed', async () => {
  const { onChange } = setup({ yt_start: 42, yt_end: 65 })
  type(start(), '2:00')
  await settle(5000)
  expect(screen.getByText('Koniec musi być po starcie.')).toBeTruthy()
  expect(onChange).not.toHaveBeenCalled()
  type(end(), '3:00')
  await settle()
  expect(screen.queryByText('Koniec musi być po starcie.')).toBeNull()
  expect(onChange).toHaveBeenCalledTimes(1)
  expect(onChange).toHaveBeenCalledWith({ yt_start: 120, yt_end: 180 })
})

function typist() {
  return userEvent.setup({ delay: null })
}

test('saves nothing while a start is typed key by key towards an end that is not after it', async () => {
  const { onChange } = setup({ yt_start: 42, yt_end: 65 })
  const person = typist()
  await person.clear(start())
  await person.type(start(), '1:30')
  await settle(5000)
  expect(screen.getByText('Koniec musi być po starcie.')).toBeTruthy()
  expect(onChange).not.toHaveBeenCalled()
})

test('drops a valid time that was waiting when the next key makes the text invalid', async () => {
  const { onChange } = setup()
  const person = typist()
  await person.type(start(), '1')
  await person.type(start(), ':')
  await settle(5000)
  expect(onChange).not.toHaveBeenCalled()
})

test('saves the time that is complete after typing key by key', async () => {
  const { onChange } = setup()
  await typist().type(end(), '1:05')
  await settle()
  expect(onChange).toHaveBeenCalledTimes(1)
  expect(onChange).toHaveBeenCalledWith({ yt_start: null, yt_end: 65 })
})

test('saves the time as it is when the person leaves the field', async () => {
  const { onChange } = setup()
  const person = typist()
  await person.type(start(), '1:05')
  expect(onChange).not.toHaveBeenCalled()
  await act(async () => {
    start().blur()
  })
  expect(onChange).toHaveBeenCalledTimes(1)
  expect(onChange).toHaveBeenCalledWith({ yt_start: 65, yt_end: null })
})

test('saves the time when Enter is pressed in the field', async () => {
  const { onChange } = setup()
  await typist().type(end(), '1:05{Enter}')
  expect(onChange).toHaveBeenCalledTimes(1)
  expect(onChange).toHaveBeenCalledWith({ yt_start: null, yt_end: 65 })
})

test('saves nothing when the person leaves the field with an invalid time', async () => {
  const { onChange } = setup()
  const person = typist()
  await person.type(start(), '1:75')
  await act(async () => {
    start().blur()
  })
  await settle(5000)
  expect(screen.getByText('Wpisz czas jako m:ss lub m:ss.d, np. 1:05 albo 1:05.3.')).toBeTruthy()
  expect(onChange).not.toHaveBeenCalled()
})

test('refuses an end of 0:00 when there is no start', async () => {
  const { onChange } = setup()
  await typist().type(end(), '0:00')
  await settle(5000)
  expect(screen.getByText('Koniec musi być po starcie.')).toBeTruthy()
  expect(onChange).not.toHaveBeenCalled()
})

test('saves a start when leaving it and refuses an end typed next that is not after it', async () => {
  const { onChange } = setup()
  const person = typist()
  await person.type(start(), '1:00')
  await person.type(end(), '0:30')
  await settle(5000)
  expect(onChange).toHaveBeenCalledTimes(1)
  expect(onChange).toHaveBeenCalledWith({ yt_start: 60, yt_end: null })
  expect(screen.getByText('Koniec musi być po starcie.')).toBeTruthy()
  await person.clear(end())
  await person.type(end(), '2:00')
  await settle()
  expect(onChange).toHaveBeenCalledTimes(2)
  expect(onChange).toHaveBeenLastCalledWith({ yt_start: 60, yt_end: 120 })
})

test('keeps the typed text in the field after an earlier value was dropped', async () => {
  setup({ yt_start: 42, yt_end: 65 })
  await typist().type(start(), '9')
  expect(start().value).toBe('0:429')
})

test('shows whole seconds in the fragment label', () => {
  setup({ yt_start: 5 })
  act(() => preview.props?.onMeta({ title: 'Film', duration: 1343.661 }))
  expect(screen.getByText('Podgląd fragmentu 0:05–22:23 (1339 s)')).toBeTruthy()
})

test('does not reformat what the person is typing', async () => {
  setup()
  type(start(), '65')
  await settle()
  expect(start().value).toBe('65')
})

test('does not change the preview fragment while a time is invalid', () => {
  setup({ yt_start: 42, yt_end: 65 })
  type(start(), 'abc')
  expect(preview.props).toMatchObject({ start: 42, end: 65 })
})

test('shows the times that arrive from outside, for example after clearing the question', () => {
  const { rerenderWith } = setup({ yt_start: 42, yt_end: 65 })
  rerenderWith(makeQuestion({ media_type: 'youtube', youtube_url: CANONICAL, yt_start: null, yt_end: null }))
  expect(start().value).toBe('')
  expect(end().value).toBe('')
})

test('saves the sound checkbox with the other options', async () => {
  const { onChange } = setup({ yt_sound: true, yt_autoplay: false, yt_hide_title: true })
  fireEvent.click(sound())
  await settle(0)
  expect(onChange).toHaveBeenCalledTimes(1)
  expect(onChange).toHaveBeenCalledWith({
    yt_sound: false,
    yt_autoplay: false,
    yt_hide_title: true,
    yt_audio_only: false,
  })
  expect(preview.props?.muted).toBe(true)
})

test('saves the autoplay checkbox', async () => {
  const { onChange } = setup({ yt_sound: true, yt_autoplay: false, yt_hide_title: true })
  fireEvent.click(autoplay())
  await settle(0)
  expect(onChange).toHaveBeenCalledWith({
    yt_sound: true,
    yt_autoplay: true,
    yt_hide_title: true,
    yt_audio_only: false,
  })
})

test('saves the hide title checkbox', async () => {
  const { onChange } = setup({ yt_sound: true, yt_autoplay: false, yt_hide_title: true })
  fireEvent.click(hideTitle())
  await settle(0)
  expect(onChange).toHaveBeenCalledWith({
    yt_sound: true,
    yt_autoplay: false,
    yt_hide_title: false,
    yt_audio_only: false,
  })
})

const audioOnly = () => screen.getByLabelText('Tylko dźwięk') as HTMLInputElement

test('saves the sound only checkbox and turns the sound on with it', async () => {
  const { onChange } = setup({ yt_sound: false, yt_autoplay: false, yt_hide_title: true })
  fireEvent.click(audioOnly())
  await settle(0)
  expect(onChange).toHaveBeenCalledWith({
    yt_sound: true,
    yt_autoplay: false,
    yt_hide_title: true,
    yt_audio_only: true,
  })
  expect(sound().checked).toBe(true)
})

test('shows a saved sound only clip as such', () => {
  setup({ yt_audio_only: true })
  expect(audioOnly().checked).toBe(true)
})

test('leaves the sound as it is when sound only is turned off', async () => {
  const { onChange } = setup({ yt_sound: true, yt_audio_only: true })
  fireEvent.click(audioOnly())
  await settle(0)
  expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ yt_sound: true, yt_audio_only: false }))
})

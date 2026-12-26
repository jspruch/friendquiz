import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { FakePlayer } from '@/youtube/fake-player'
import type { Clip } from '../slide-types'
import { QuestionSlide } from './QuestionSlide'

const fragment = { videoId: 'dQw4w9WgXcQ', startSeconds: 42, endSeconds: 65 }

const clip: Clip = {
  videoId: 'dQw4w9WgXcQ',
  start: 42,
  end: 65,
  sound: true,
  autoplay: false,
  hideTitle: true,
}

function videoQuestion(overrides: Partial<Clip> = {}, text = 'Jaka piosenka leci w tej scenie?') {
  return textQuestion({
    number: 2,
    text,
    media: { type: 'youtube', clip: { ...clip, ...overrides } },
  })
}

async function mountVideo(overrides: Partial<Clip> = {}, text?: string) {
  render(videoQuestion(overrides, text))
  await act(async () => {})
  const player = FakePlayer.instances.at(-1)!
  await act(async () => player.events.onReady())
  return player
}

async function settle(player: FakePlayer) {
  await act(async () => player.settle())
}

beforeEach(() => {
  FakePlayer.install()
})

afterEach(() => {
  cleanup()
  FakePlayer.uninstall()
})

function textQuestion(overrides: Partial<Parameters<typeof QuestionSlide>[0]> = {}) {
  return (
    <QuestionSlide
      categoryPosition={3}
      categoryName="Filmy świąteczne"
      number={3}
      text="Jak nazywa się wieżowiec w „Szklanej pułapce”?"
      media={null}
      {...overrides}
    />
  )
}

function imageQuestion(overrides: Partial<Parameters<typeof QuestionSlide>[0]> = {}) {
  return textQuestion({
    number: 1,
    text: 'Z jakiego filmu pochodzi ten kadr?',
    media: { type: 'image', url: 'https://example.test/kadr.png' },
    ...overrides,
  })
}

test('shows the header with the category and the question number', () => {
  render(textQuestion())
  expect(screen.getByText('Kategoria 3 / 9')).toBeTruthy()
  expect(screen.getByText('Filmy świąteczne')).toBeTruthy()
  const current = screen.getByText('3', { selector: 'strong span' })
  expect(current.closest('strong')?.parentElement?.textContent).toBe('Pytanie 3 / 5')
})

test('names an unnamed category by its position', () => {
  render(textQuestion({ categoryName: '' }))
  expect(screen.getByText('Kategoria 3')).toBeTruthy()
})

test('shows five dots for the questions of the category', () => {
  render(textQuestion())
  const dots = screen.getByLabelText('Postęp pytań')
  expect(dots.children.length).toBe(5)
  const colors = Array.from(dots.children).map((dot) => (dot as HTMLElement).style.backgroundColor)
  expect(colors).toEqual([
    'rgb(165, 180, 252)',
    'rgb(165, 180, 252)',
    'rgb(251, 191, 36)',
    'rgb(55, 48, 163)',
    'rgb(55, 48, 163)',
  ])
})

test('shows a big number and the question without media', () => {
  render(textQuestion())
  expect(screen.getAllByText('3').length).toBe(2)
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
    'Jak nazywa się wieżowiec w „Szklanej pułapce”?',
  )
})

const options: [string, string, string] = ['Nakatomi Plaza', 'Empire State', 'Chrysler']

function optionTiles() {
  const list = screen.getByRole('list', { name: 'Odpowiedzi' })
  return Array.from(list.querySelectorAll('li')).map((item) => item.textContent)
}

test('shows the three options of an A/B/C question under the question, lettered A to C', () => {
  render(textQuestion({ options }))
  expect(optionTiles()).toEqual(['ANakatomi Plaza', 'BEmpire State', 'CChrysler'])
})

test('shows no options for an open question', () => {
  render(textQuestion())
  expect(screen.queryByRole('list', { name: 'Odpowiedzi' })).toBeNull()
})

test('shrinks the image to make room for the options', () => {
  render(imageQuestion({ options }))
  const frame = (document.querySelector('img') as HTMLImageElement).parentElement as HTMLElement
  expect(frame.style.width).toBe('720px')
  expect(frame.style.height).toBe('405px')
  expect(optionTiles()).toHaveLength(3)
})

test('keeps the image full size without options', () => {
  render(imageQuestion())
  const frame = (document.querySelector('img') as HTMLImageElement).parentElement as HTMLElement
  expect(frame.style.width).toBe('960px')
})

test('ends the text layout with a bar in the colour of the category', () => {
  const { container } = render(textQuestion())
  const body = (container.firstElementChild as HTMLElement).lastElementChild as HTMLElement
  const bar = body.lastElementChild as HTMLElement
  expect(bar.style.backgroundColor).toContain('category-3')
})

test('shows a 500-character question in full', () => {
  const long = 'słowo '.repeat(83).trim()
  render(textQuestion({ text: long }))
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(long)
})

test('shows a 100-character single word in full', () => {
  const word = 'W'.repeat(100)
  render(textQuestion({ text: word }))
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(word)
})

test('puts the number in front of the question on the image layout', () => {
  render(imageQuestion())
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
    '1. Z jakiego filmu pochodzi ten kadr?',
  )
})

test('shows only the picture, centred, when the question has no text', () => {
  render(imageQuestion({ text: ' ' }))
  expect(screen.queryByRole('heading', { level: 1 })).toBeNull()
  expect(screen.queryByText('1.')).toBeNull()
  expect(document.querySelector('img')?.closest('.justify-center')).toBeTruthy()
})

test('keeps the A/B/C tiles under a picture without text', () => {
  render(imageQuestion({ text: '', options: ['A1', 'B1', 'C1'] }))
  expect(screen.queryByRole('heading', { level: 1 })).toBeNull()
  expect(screen.getByRole('list', { name: 'Odpowiedzi' })).toBeTruthy()
})

test('contains the whole image inside the frame', () => {
  render(imageQuestion())
  const image = document.querySelector('img') as HTMLImageElement
  expect(image.getAttribute('src')).toBe('https://example.test/kadr.png')
  expect(image.className).toContain('object-contain')
})

test('has no bottom bar on the image layout', () => {
  const { container } = render(imageQuestion())
  const body = (container.firstElementChild as HTMLElement).lastElementChild as HTMLElement
  const last = body.lastElementChild as HTMLElement
  expect(last.style.backgroundColor).not.toContain('category-3')
})

test('keeps the frame empty while the image loads', () => {
  render(imageQuestion())
  const image = document.querySelector('img') as HTMLImageElement
  expect(image.className).toContain('invisible')
  expect(screen.queryByText('Nie udało się pokazać obrazu.')).toBeNull()
})

test('shows the image once it has loaded', () => {
  render(imageQuestion())
  const image = document.querySelector('img') as HTMLImageElement
  fireEvent.load(image)
  expect(image.className).not.toContain('invisible')
})

test('says so in the frame when the image fails and keeps the question readable', () => {
  render(imageQuestion())
  fireEvent.error(document.querySelector('img') as HTMLImageElement)
  expect(screen.getByText('Nie udało się pokazać obrazu.')).toBeTruthy()
  expect(document.querySelector('img')).toBeNull()
  expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('Z jakiego filmu')
})

test('starts again with an empty frame when the image changes', () => {
  const { rerender } = render(imageQuestion())
  fireEvent.error(document.querySelector('img') as HTMLImageElement)
  rerender(imageQuestion({ media: { type: 'image', url: 'https://example.test/inny.png' } }))
  expect(screen.queryByText('Nie udało się pokazać obrazu.')).toBeNull()
  expect(document.querySelector('img')).not.toBeNull()
})

test('keeps a 500-character question readable next to an image', () => {
  const long = 'słowo '.repeat(83).trim()
  render(imageQuestion({ text: long }))
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(`1. ${long}`)
})

test('puts the number in front of the question on the video layout', async () => {
  await mountVideo()
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
    '2. Jaka piosenka leci w tej scenie?',
  )
})

test('shows the cover with the play button and does not play by itself', async () => {
  const player = await mountVideo()
  await settle(player)
  expect(screen.getByRole('button', { name: 'Odtwórz film' })).toBeTruthy()
  expect(player.getPlayerState()).toBe(5)
})

test('plays the clip when the cover is clicked', async () => {
  const player = await mountVideo()
  await settle(player)
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Odtwórz film' }))
  })
  await settle(player)
  expect(player.getPlayerState()).toBe(1)
  expect(screen.queryByRole('button', { name: 'Odtwórz film' })).toBeNull()
})

test('plays by itself when the clip is set to autoplay', async () => {
  const player = await mountVideo({ autoplay: true })
  await settle(player)
  expect(player.getPlayerState()).toBe(1)
  expect(screen.queryByRole('button', { name: 'Odtwórz film' })).toBeNull()
})

test('plays when the cover is clicked after autoplay was blocked', async () => {
  const player = await mountVideo({ autoplay: true })
  await act(async () => player.emit(5))
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Odtwórz film' }))
  })
  await settle(player)
  expect(player.getPlayerState()).toBe(1)
  expect(screen.queryByRole('button', { name: 'Odtwórz film' })).toBeNull()
})

test('plays again on the first click after the clip ended', async () => {
  const player = await mountVideo({ autoplay: true })
  await settle(player)
  await act(async () => player.emit(0))
  player.pauseVideo.mockClear()
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Odtwórz film' }))
  })
  await settle(player)
  expect(player.loadVideoById).toHaveBeenLastCalledWith(fragment)
  expect(player.pauseVideo).not.toHaveBeenCalled()
  expect(player.getPlayerState()).toBe(1)
  expect(screen.queryByRole('button', { name: 'Odtwórz film' })).toBeNull()
})

test('plays again on the first click after the clip ended on its own', async () => {
  const player = await mountVideo()
  await settle(player)
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Odtwórz film' }))
  })
  await settle(player)
  await act(async () => player.emit(0))
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Odtwórz film' }))
  })
  await settle(player)
  expect(player.getPlayerState()).toBe(1)
  expect(player.pauseVideo).not.toHaveBeenCalled()
})

test('gives the next question with the same film its own player', async () => {
  const first = textQuestion({
    number: 1,
    media: { type: 'youtube', clip: { ...clip, start: 20, end: 23 } },
  })
  const second = textQuestion({
    number: 2,
    media: { type: 'youtube', clip: { ...clip, start: 60, end: 66, autoplay: true } },
  })
  const { rerender } = render(first)
  await act(async () => {})
  const firstPlayer = FakePlayer.instances.at(-1)!
  await act(async () => firstPlayer.events.onReady())
  rerender(second)
  await act(async () => {})
  expect(FakePlayer.instances).toHaveLength(2)
  expect(firstPlayer.destroy).toHaveBeenCalledOnce()
  const secondPlayer = FakePlayer.instances.at(-1)!
  await act(async () => secondPlayer.events.onReady())
  await settle(secondPlayer)
  expect(secondPlayer.loadVideoById).toHaveBeenCalledWith({
    videoId: 'dQw4w9WgXcQ',
    startSeconds: 60,
    endSeconds: 66,
  })
  expect(secondPlayer.getPlayerState()).toBe(1)
})

test('says the clip cannot be played and keeps the question readable', async () => {
  const player = await mountVideo()
  await act(async () => player.events.onError({ data: 150 }))
  expect(screen.getByText('Nie udało się odtworzyć filmu.')).toBeTruthy()
  expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('Jaka piosenka')
})

test('keeps a 500-character question readable next to a clip', async () => {
  const long = 'słowo '.repeat(83).trim()
  await mountVideo({}, long)
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(`2. ${long}`)
})

test('starts a new player when the clip changes', async () => {
  const { rerender } = render(videoQuestion())
  await act(async () => {})
  rerender(videoQuestion({ videoId: 'aqz-KE-bpKQ' }))
  await act(async () => {})
  expect(FakePlayer.instances).toHaveLength(2)
  expect(FakePlayer.instances[0].destroy).toHaveBeenCalledOnce()
})


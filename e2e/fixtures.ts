import { crc32, deflateSync } from 'node:zlib'
import { test as base, type Page } from '@playwright/test'
import { createFake, storedSession, type FakeSupabase } from './fake-supabase.ts'

export const CATEGORY_NAMES = [
  'Geografia',
  'Historia',
  'Filmy świąteczne',
  'Muzyka',
  'Nauka',
  'Sport',
  'Jedzenie',
  'Technologia',
  'Przyroda',
]

export const TIE_BREAKERS = [
  { text: 'Ile metrów ma najwyższy szczyt Polski?', number: 2499 },
  { text: 'Ile kilometrów ma równik?', number: 40075 },
  { text: 'Ile lat ma Wszechświat w milionach?', number: 13800 },
]

export const CLIP_URL = 'https://www.youtube.com/watch?v=aqz-KE-bpKQ'
export const CLIP_CATEGORY = 3
export const IMAGE_CATEGORY = 1

function chunk(type: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type), data])
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const checksum = Buffer.alloc(4)
  checksum.writeUInt32BE(crc32(body))
  return Buffer.concat([length, body, checksum])
}

function makePng(width: number, height: number): Buffer {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header.writeUInt8(8, 8)
  header.writeUInt8(2, 9)
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(width * 3, 0x7c)])
  const pixels = Buffer.concat(Array.from({ length: height }, () => row))
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(pixels)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

export const PNG = makePng(64, 36)

export const questionText = (category: number, number: number) =>
  `Pytanie ${category}.${number} z kategorii ${CATEGORY_NAMES[category - 1]}?`

export const questionAnswer = (category: number, number: number) => `Odpowiedź ${category}.${number} Zorro`

export function fillQuiz(fake: FakeSupabase, quizId: string) {
  for (let category = 1; category <= 9; category++) {
    fake.setCategoryName(quizId, category, CATEGORY_NAMES[category - 1])
    for (let number = 1; number <= 5; number++) {
      const text = questionText(category, number)
      const answer = questionAnswer(category, number)
      if (category === IMAGE_CATEGORY && number === 2) continue
      if (category === CLIP_CATEGORY && number === 1) {
        fake.setQuestion(quizId, category, number, {
          text,
          answer,
          media_type: 'youtube',
          youtube_url: CLIP_URL,
          yt_start: 20,
          yt_end: 28,
          yt_sound: true,
          yt_autoplay: false,
        })
        continue
      }
      fake.setQuestion(quizId, category, number, { text, answer })
    }
  }
  TIE_BREAKERS.forEach((tieBreaker, index) => {
    fake.setTieBreaker(quizId, index + 1, { text: tieBreaker.text, answer_number: tieBreaker.number })
  })
}

export function answerLeaks(fake: FakeSupabase, quizId: string): string[] {
  const secrets = fake.db.questions
    .filter((question) => question.quiz_id === quizId)
    .flatMap((question) => [question.answer, question.answer_number === null ? '' : String(question.answer_number)])
    .filter((secret) => secret !== '')
  const leaks: string[] = []
  for (const entry of fake.screens) {
    const kind = entry.screen.kind
    if (kind === 'answers' || kind === 'tiebreak-answer' || kind === 'final' || kind === 'scoreboard') continue
    const json = JSON.stringify(entry.screen)
    if (/"answer(Number)?"/.test(json)) leaks.push(`${entry.slide}: has an answer field`)
    for (const secret of secrets) {
      if (json.includes(secret)) leaks.push(`${entry.slide}: contains ${secret}`)
    }
  }
  return leaks
}

type Fixtures = { fake: FakeSupabase; host: Page; tv: Page }

export const test = base.extend<Fixtures>({
  fake: async ({ baseURL }, provide) => {
    await provide(createFake(baseURL!))
  },
  host: async ({ browser, baseURL, fake }, provide) => {
    const context = await browser.newContext({ baseURL, locale: 'pl-PL', viewport: { width: 1440, height: 900 } })
    await fake.install(context)
    const { key, value } = storedSession(baseURL!)
    await context.addInitScript(
      ([storageKey, session]) => {
        if (!localStorage.getItem(storageKey)) localStorage.setItem(storageKey, session)
      },
      [key, value],
    )
    await provide(await context.newPage())
    await context.close()
  },
  tv: async ({ browser, baseURL, fake }, provide) => {
    const context = await browser.newContext({ baseURL, locale: 'pl-PL', viewport: { width: 1920, height: 1080 } })
    await fake.install(context)
    await provide(await context.newPage())
    await context.close()
  },
})

export { expect } from '@playwright/test'

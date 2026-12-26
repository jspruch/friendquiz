import { describe, expect, it } from 'vitest'
import type { Category } from '@/editor/editor-data'
import type { Question } from '@/editor/types'
import {
  answersPayload,
  categoryPayload,
  clipOf,
  questionPayload,
  questionToReveal,
  tieBreakQuestionPayload,
} from './payloads'

const category: Category = { id: 'cat-3', position: 3, name: 'Filmy świąteczne' }

function question(overrides: Partial<Question> = {}): Question {
  return {
    id: 'q-1',
    category_id: 'cat-3',
    position: 2,
    text: 'Kto gra Kevina?',
    answer: 'Macaulay Culkin',
    answer_number: null,
    question_type: 'open',
    option_a: '',
    option_b: '',
    option_c: '',
    correct_option: null,
    media_type: 'none',
    image_path: null,
    image_name: null,
    youtube_url: null,
    yt_start: null,
    yt_end: null,
    yt_sound: true,
    yt_autoplay: false,
    yt_hide_title: true,
    yt_audio_only: false,
    is_complete: true,
    ...overrides,
  }
}

describe('categoryPayload', () => {
  it('carries the quiz name, position and name', () => {
    expect(categoryPayload('Quiz u Kuby', category)).toEqual({
      kind: 'category',
      quizName: 'Quiz u Kuby',
      position: 3,
      name: 'Filmy świąteczne',
    })
  })
})

describe('questionPayload', () => {
  it('builds the payload of a text question', () => {
    expect(questionPayload(category, question(), null)).toEqual({
      kind: 'question',
      categoryPosition: 3,
      categoryName: 'Filmy świąteczne',
      number: 2,
      text: 'Kto gra Kevina?',
      media: null,
    })
  })

  it('carries the three options of an A/B/C question but not which one is correct', () => {
    const payload = questionPayload(
      category,
      question({
        question_type: 'choice',
        option_a: 'Macaulay Culkin',
        option_b: 'Joe Pesci',
        option_c: 'Daniel Stern',
        correct_option: 'a',
      }),
      null,
    )
    expect(payload).toEqual({
      kind: 'question',
      categoryPosition: 3,
      categoryName: 'Filmy świąteczne',
      number: 2,
      text: 'Kto gra Kevina?',
      media: null,
      options: ['Macaulay Culkin', 'Joe Pesci', 'Daniel Stern'],
    })
    expect(JSON.stringify(payload)).not.toContain('correct')
  })

  it('leaves out the options of a question switched back to open', () => {
    const payload = questionPayload(
      category,
      question({ question_type: 'open', option_a: 'A', option_b: 'B', option_c: 'C', correct_option: 'b' }),
      null,
    )
    expect(payload).not.toHaveProperty('options')
  })

  it('builds the payload of an image question from the given url', () => {
    const payload = questionPayload(
      category,
      question({ media_type: 'image', image_path: 'u/1.png', image_name: 'kevin.png' }),
      'https://cdn.example/signed',
    )
    expect(payload).toEqual({
      kind: 'question',
      categoryPosition: 3,
      categoryName: 'Filmy świąteczne',
      number: 2,
      text: 'Kto gra Kevina?',
      media: { type: 'image', url: 'https://cdn.example/signed' },
    })
  })

  it('builds the payload of a YouTube question with its clip', () => {
    const payload = questionPayload(
      category,
      question({
        media_type: 'youtube',
        youtube_url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        yt_start: 7,
        yt_end: 30,
        yt_sound: false,
        yt_autoplay: true,
        yt_hide_title: false,
      }),
      null,
    )
    expect(payload).toEqual({
      kind: 'question',
      categoryPosition: 3,
      categoryName: 'Filmy świąteczne',
      number: 2,
      text: 'Kto gra Kevina?',
      media: {
        type: 'youtube',
        clip: {
          videoId: 'dQw4w9WgXcQ',
          start: 7,
          end: 30,
          sound: false,
          autoplay: true,
          hideTitle: false,
        },
      },
    })
  })

  it('ignores old image data when the media type is none', () => {
    const payload = questionPayload(
      category,
      question({ media_type: 'none', image_path: 'u/1.png', youtube_url: 'https://youtu.be/dQw4w9WgXcQ' }),
      'https://cdn.example/signed',
    )
    expect(payload).toMatchObject({ media: null })
  })

  it('ignores old YouTube data when the media type is image', () => {
    const payload = questionPayload(
      category,
      question({ media_type: 'image', youtube_url: 'https://youtu.be/dQw4w9WgXcQ' }),
      'https://cdn.example/signed',
    )
    expect(payload).toMatchObject({ media: { type: 'image', url: 'https://cdn.example/signed' } })
  })

  it('ignores the given url and old image data when the media type is YouTube', () => {
    const payload = questionPayload(
      category,
      question({
        media_type: 'youtube',
        youtube_url: 'https://youtu.be/dQw4w9WgXcQ',
        image_path: 'u/1.png',
      }),
      'https://cdn.example/signed',
    )
    expect(payload).toMatchObject({ media: { type: 'youtube' } })
  })

  it('gives no media to an image question without a url', () => {
    const payload = questionPayload(category, question({ media_type: 'image' }), null)
    expect(payload).toMatchObject({ media: null })
  })

  it('gives no media to a YouTube question with a missing or invalid link', () => {
    expect(questionPayload(category, question({ media_type: 'youtube' }), null)).toMatchObject({
      media: null,
    })
    expect(
      questionPayload(category, question({ media_type: 'youtube', youtube_url: 'https://example.com' }), null),
    ).toMatchObject({ media: null })
  })

  it('leaks neither the answer, the answer number nor the image name', () => {
    const secrets = question({
      answer: 'TAJNA-ODPOWIEDZ',
      answer_number: 987654321,
      image_name: 'sekretny-plik.png',
      image_path: 'u/sekretny-plik.png',
    })
    for (const media_type of ['none', 'image', 'youtube'] as const) {
      const json = JSON.stringify(
        questionPayload(
          category,
          { ...secrets, media_type, youtube_url: 'https://youtu.be/dQw4w9WgXcQ' },
          'https://cdn.example/signed',
        ),
      )
      expect(json).not.toContain('TAJNA-ODPOWIEDZ')
      expect(json).not.toContain('987654321')
      expect(json).not.toContain('sekretny-plik')
      expect(json).not.toContain('answer')
      expect(json).not.toContain('image_name')
    }
  })
})

describe('clipOf', () => {
  it('returns null for a question without YouTube media', () => {
    expect(clipOf(question())).toBeNull()
    expect(clipOf(question({ media_type: 'image', youtube_url: 'https://youtu.be/dQw4w9WgXcQ' }))).toBeNull()
  })

  it('reads the video id from any accepted link form', () => {
    const clip = clipOf(question({ media_type: 'youtube', youtube_url: 'https://youtu.be/dQw4w9WgXcQ' }))
    expect(clip).toEqual({
      videoId: 'dQw4w9WgXcQ',
      start: null,
      end: null,
      sound: true,
      autoplay: false,
      hideTitle: true,
    })
  })

  it('marks a sound only clip', () => {
    const clip = clipOf(
      question({ media_type: 'youtube', youtube_url: 'https://youtu.be/dQw4w9WgXcQ', yt_audio_only: true }),
    )
    expect(clip?.audioOnly).toBe(true)
  })

  it('returns null when the link has no valid video id', () => {
    expect(clipOf(question({ media_type: 'youtube', youtube_url: null }))).toBeNull()
    expect(clipOf(question({ media_type: 'youtube', youtube_url: 'nonsense' }))).toBeNull()
  })
})

describe('answersPayload', () => {
  const categories: Category[] = Array.from({ length: 9 }, (_, index) => ({
    id: `cat-${index + 1}`,
    position: index + 1,
    name: `Kategoria ${index + 1}`,
  }))
  const questions: Question[] = categories.flatMap((cat) =>
    [1, 2, 3, 4, 5].map((position) =>
      question({
        id: `${cat.id}-q${position}`,
        category_id: cat.id,
        position,
        text: `${cat.name} pytanie ${position}`,
        answer: `${cat.name} odpowiedź ${position}`,
      }),
    ),
  )
  const tieBreaker = question({
    id: 'tb',
    category_id: null,
    position: 1,
    text: 'Dogrywka',
    answer: 'tb-answer',
    answer_number: 5,
  })

  it('names the question whose answer comes next, column by column', () => {
    expect(questionToReveal(1, categories, questions, 0)).toEqual({
      category: 1,
      number: 1,
      text: 'Kategoria 1 pytanie 1',
    })
    expect(questionToReveal(2, categories, questions, 7)).toEqual({
      category: 5,
      number: 3,
      text: 'Kategoria 5 pytanie 3',
    })
    expect(questionToReveal(3, categories, [...questions, tieBreaker], 14)).toEqual({
      category: 9,
      number: 5,
      text: 'Kategoria 9 pytanie 5',
    })
  })

  it('names no question once every answer of the round is shown', () => {
    expect(questionToReveal(1, categories, questions, 15)).toBeNull()
  })

  it('shows the letter and the text of the correct option of an A/B/C question', () => {
    const withChoice = questions.map((item) =>
      item.id === 'cat-1-q2'
        ? {
            ...item,
            question_type: 'choice' as const,
            option_a: 'Paryż',
            option_b: 'Londyn',
            option_c: 'Rzym',
            correct_option: 'b' as const,
          }
        : item,
    )
    const payload = answersPayload('Quiz', 1, categories, withChoice, 15)
    if (payload.kind !== 'answers') throw new Error('wrong kind')
    expect(payload.categories[0].items[1]).toEqual({ question: 'Kategoria 1 pytanie 2', answer: 'B. Londyn' })
  })

  it('has three categories of five items for the round', () => {
    const payload = answersPayload('Quiz', 2, categories, questions, 15)
    if (payload.kind !== 'answers') throw new Error('wrong kind')
    expect(payload.quizName).toBe('Quiz')
    expect(payload.round).toBe(2)
    expect(payload.categories.map((c) => c.position)).toEqual([4, 5, 6])
    expect(payload.categories.map((c) => c.name)).toEqual(['Kategoria 4', 'Kategoria 5', 'Kategoria 6'])
    for (const c of payload.categories) expect(c.items).toHaveLength(5)
    expect(payload.categories[0].items[0]).toEqual({
      question: 'Kategoria 4 pytanie 1',
      answer: 'Kategoria 4 odpowiedź 1',
    })
  })

  it('picks the right categories for rounds one and three', () => {
    const first = answersPayload('Quiz', 1, categories, questions, 15)
    const third = answersPayload('Quiz', 3, categories, questions, 15)
    if (first.kind !== 'answers' || third.kind !== 'answers') throw new Error('wrong kind')
    expect(first.categories.map((c) => c.position)).toEqual([1, 2, 3])
    expect(third.categories.map((c) => c.position)).toEqual([7, 8, 9])
  })

  it('sorts categories and questions by position whatever the input order', () => {
    const shuffledCategories = [...categories].reverse()
    const shuffledQuestions = [...questions].reverse()
    const payload = answersPayload('Quiz', 1, shuffledCategories, shuffledQuestions, 15)
    expect(payload).toEqual(answersPayload('Quiz', 1, categories, questions, 15))
    if (payload.kind !== 'answers') throw new Error('wrong kind')
    expect(payload.categories[1].items.map((i) => i.question)).toEqual([
      'Kategoria 2 pytanie 1',
      'Kategoria 2 pytanie 2',
      'Kategoria 2 pytanie 3',
      'Kategoria 2 pytanie 4',
      'Kategoria 2 pytanie 5',
    ])
  })

  it('matches questions to categories by id, not by order', () => {
    const swapped = categories.map((c) =>
      c.position === 1 ? { ...c, id: 'cat-2' } : c.position === 2 ? { ...c, id: 'cat-1' } : c,
    )
    const payload = answersPayload('Quiz', 1, swapped, questions, 15)
    if (payload.kind !== 'answers') throw new Error('wrong kind')
    expect(payload.categories[0].name).toBe('Kategoria 1')
    expect(payload.categories[0].items[0].question).toBe('Kategoria 2 pytanie 1')
  })

  it('leaves out tie-breaker questions', () => {
    const payload = answersPayload('Quiz', 1, categories, [...questions, tieBreaker], 15)
    expect(JSON.stringify(payload)).not.toContain('tb-answer')
  })

  it('carries no answer before the first one is revealed, but every question', () => {
    const payload = answersPayload('Quiz', 1, categories, questions, 0)
    if (payload.kind !== 'answers') throw new Error('wrong kind')
    expect(JSON.stringify(payload)).not.toContain('odpowiedź')
    expect(payload.categories.flatMap((c) => c.items.map((i) => i.answer))).toEqual(
      Array(15).fill(null),
    )
    expect(payload.categories[2].items[4].question).toBe('Kategoria 3 pytanie 5')
  })

  it('reveals the answers column by column, the first category first', () => {
    const payload = answersPayload('Quiz', 1, categories, questions, 7)
    if (payload.kind !== 'answers') throw new Error('wrong kind')
    expect(payload.categories.map((c) => c.items.map((i) => i.answer !== null))).toEqual([
      [true, true, true, true, true],
      [true, true, false, false, false],
      [false, false, false, false, false],
    ])
    expect(payload.categories[1].items[1].answer).toBe('Kategoria 2 odpowiedź 2')
    expect(JSON.stringify(payload)).not.toContain('Kategoria 2 odpowiedź 3')
  })
})

describe('tieBreakQuestionPayload', () => {
  const tieBreaker = question({
    id: 'tb',
    category_id: null,
    position: 1,
    text: 'Ile ma wysokości Mount Everest w metrach?',
    answer: 'TAJNA-ODPOWIEDZ',
    answer_number: 8849,
    image_name: 'sekretny-plik.png',
  })

  it('builds the payload with the question only', () => {
    expect(tieBreakQuestionPayload('Quiz', tieBreaker, null)).toEqual({
      kind: 'tiebreak-question',
      quizName: 'Quiz',
      text: 'Ile ma wysokości Mount Everest w metrach?',
      media: null,
    })
  })

  it('uses the media type to decide which media is shown', () => {
    const image = tieBreakQuestionPayload(
      'Quiz',
      { ...tieBreaker, media_type: 'image' },
      'https://cdn.example/signed',
    )
    expect(image).toMatchObject({ media: { type: 'image', url: 'https://cdn.example/signed' } })
    const none = tieBreakQuestionPayload('Quiz', tieBreaker, 'https://cdn.example/signed')
    expect(none).toMatchObject({ media: null })
  })

  it('leaks neither the answer, the answer number nor the image name', () => {
    for (const media_type of ['none', 'image', 'youtube'] as const) {
      const json = JSON.stringify(
        tieBreakQuestionPayload(
          'Quiz',
          { ...tieBreaker, media_type, youtube_url: 'https://youtu.be/dQw4w9WgXcQ' },
          'https://cdn.example/signed',
        ),
      )
      expect(json).not.toContain('TAJNA-ODPOWIEDZ')
      expect(json).not.toContain('8849')
      expect(json).not.toContain('sekretny-plik')
      expect(json).not.toContain('answer')
    }
  })
})

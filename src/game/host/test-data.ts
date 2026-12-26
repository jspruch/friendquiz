import type { Question } from '@/editor/types'
import type { Session } from '@/game/session-types'
import type { GameData } from './step-payload'

export function question(overrides: Partial<Question>): Question {
  return {
    id: 'q',
    category_id: null,
    position: 1,
    text: 'Treść',
    answer: 'Odpowiedź',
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

export function completePoints(teamIds = ['t1', 't2'], value = 3): GameData['points'] {
  return new Map(
    teamIds.map((id) => [id, new Map(Array.from({ length: 9 }, (_, index) => [index + 1, value]))]),
  )
}

export function gameData(overrides: Partial<GameData> = {}): GameData {
  const categories = Array.from({ length: 9 }, (_, index) => ({
    id: `c${index + 1}`,
    position: index + 1,
    name: `Kategoria ${index + 1}`,
  }))
  const questions: Question[] = []
  for (const category of categories) {
    for (let position = 1; position <= 5; position += 1) {
      questions.push(
        question({
          id: `${category.id}-${position}`,
          category_id: category.id,
          position,
          text: `Pytanie ${category.position}.${position}`,
          answer: `Sekret ${category.position}.${position}`,
        }),
      )
    }
  }
  questions.push(question({ id: 'tb1', position: 1, text: 'Dogrywka', answer_number: 10 }))
  return {
    quizName: 'Świąteczny Quiz 2026',
    categories,
    questions,
    teams: [
      { id: 't1', name: 'Lisy', position: 1 },
      { id: 't2', name: 'Wilki', position: 2 },
    ],
    showTeams: true,
    points: new Map(),
    guesses: new Map(),
    ...overrides,
  }
}

export function sessionOf(overrides: Partial<Session> = {}): Session {
  return {
    id: 'sess-1',
    quiz_id: 'quiz-1',
    code: 'ABC234',
    current_slide: 'lobby',
    show_teams: true,
    clip: { playing: false, restarts: 0, volume: 80 },
    status: 'live',
    teams: [
      { id: 't1', name: 'Lisy', position: 1 },
      { id: 't2', name: 'Wilki', position: 2 },
    ],
    ...overrides,
  }
}

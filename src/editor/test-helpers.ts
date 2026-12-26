import type { Question } from './types'

export function makeQuestion(overrides: Partial<Question> = {}): Question {
  return {
    id: 'q1',
    category_id: 'c1',
    position: 1,
    text: 'Z jakiego filmu pochodzi ten kadr?',
    answer: 'Kevin sam w domu',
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
    yt_hide_title: false,
    yt_audio_only: false,
    is_complete: true,
    ...overrides,
  }
}

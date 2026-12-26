export type ChoiceKey = 'a' | 'b' | 'c'

export type Question = {
  id: string
  category_id: string | null
  position: number
  text: string
  answer: string
  answer_number: number | null
  question_type: 'open' | 'choice'
  option_a: string
  option_b: string
  option_c: string
  correct_option: ChoiceKey | null
  media_type: 'none' | 'image' | 'youtube'
  image_path: string | null
  image_name: string | null
  youtube_url: string | null
  yt_start: number | null
  yt_end: number | null
  yt_sound: boolean
  yt_autoplay: boolean
  yt_hide_title: boolean
  yt_audio_only: boolean
  is_complete: boolean
}

export type QuestionPatch = Partial<Omit<Question, 'id' | 'category_id' | 'position' | 'is_complete'>>

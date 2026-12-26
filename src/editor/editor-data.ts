import { queryOptions } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { UUID } from '@/quizzes/quizzes'
import type { Question, QuestionPatch } from './types'

export type Category = { id: string; position: number; name: string }

export type EditorData = {
  quiz: { id: string; name: string; is_finished: boolean }
  categories: Category[]
  questions: Question[]
}

const questionColumns =
  'id, category_id, position, text, answer, answer_number, question_type, option_a, option_b, option_c, correct_option, media_type, image_path, image_name, youtube_url, yt_start, yt_end, yt_sound, yt_autoplay, yt_hide_title, yt_audio_only, is_complete'

export function editorQuery(quizId: string) {
  return queryOptions({
    queryKey: ['editor', quizId],
    queryFn: async (): Promise<EditorData | null> => {
      if (!UUID.test(quizId)) return null
      const [quiz, categories, questions] = await Promise.all([
        supabase
          .from('quiz_overview')
          .select('id, name, is_finished')
          .eq('id', quizId)
          .maybeSingle(),
        supabase
          .from('categories')
          .select('id, position, name')
          .eq('quiz_id', quizId)
          .order('position'),
        supabase
          .from('questions')
          .select(questionColumns)
          .eq('quiz_id', quizId)
          .order('position'),
      ])
      if (quiz.error) throw quiz.error
      if (categories.error) throw categories.error
      if (questions.error) throw questions.error
      if (!quiz.data) return null
      return {
        quiz: quiz.data,
        categories: categories.data ?? [],
        questions: (questions.data ?? []) as Question[],
      }
    },
  })
}

export async function loadFinished(quizId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('quiz_overview')
    .select('is_finished')
    .eq('id', quizId)
    .maybeSingle()
  if (error) throw error
  if (!data) throw new Error('The quiz is gone')
  return data.is_finished
}

export async function renameQuiz(quizId: string, name: string): Promise<void> {
  const { error } = await supabase.from('quizzes').update({ name }).eq('id', quizId)
  if (error) throw error
}

export async function renameCategory(categoryId: string, name: string): Promise<void> {
  const { error } = await supabase.from('categories').update({ name }).eq('id', categoryId)
  if (error) throw error
}

export async function updateQuestion(
  questionId: string,
  patch: QuestionPatch,
): Promise<Question> {
  const { data, error } = await supabase
    .from('questions')
    .update(patch)
    .eq('id', questionId)
    .select(questionColumns)
    .single()
  if (error) throw error
  if (!data) throw new Error('The saved question did not come back')
  return data as Question
}

export async function swapQuestions(a: string, b: string): Promise<void> {
  const { error } = await supabase.rpc('swap_questions', { a, b })
  if (error) throw error
}

const clearedQuestion: QuestionPatch = {
  text: '',
  answer: '',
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
}

export async function clearQuestion(question: Question, ownerId: string): Promise<Question> {
  const cleared = await updateQuestion(question.id, clearedQuestion)
  const path = question.image_path
  if (path && path.startsWith(`${ownerId}/`)) {
    try {
      await supabase.storage.from('quiz-media').remove([path])
    } catch {
      return cleared
    }
  }
  return cleared
}

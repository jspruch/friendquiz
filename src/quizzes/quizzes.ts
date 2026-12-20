import { queryOptions } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'

export type QuizOverview = {
  id: string
  name: string
  updated_at: string
  completed_questions: number
  is_finished: boolean
}

export type QuizSort = 'edited' | 'name' | 'finished'

export const UUID =/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const columns ='id, name, updated_at, completed_questions, is_finished'

export function quizzesQuery(userId: string) {
  return queryOptions({
    queryKey: ['quizzes', userId],
    queryFn: async (): Promise<QuizOverview[]> => {
      const { data, error } = await supabase
        .from('quiz_overview')
        .select(columns)
        .order('updated_at', { ascending: false })
      if (error) throw error
      return data ?? []
    },
  })
}

export function quizQuery(userId: string, quizId: string) {
  return queryOptions({
    queryKey: ['quizzes', userId, quizId],
    queryFn: async (): Promise<QuizOverview | null> => {
      if (!UUID.test(quizId)) return null
      const { data, error } = await supabase
        .from('quiz_overview')
        .select(columns)
        .eq('id', quizId)
        .maybeSingle()
      if (error) throw error
      return data
    },
  })
}

export async function createQuiz(name: string): Promise<string> {
  const { data, error } = await supabase.rpc('create_quiz', {
    quiz_name: name,
  })
  if (error) throw error
  return data as string
}

export async function deleteQuiz(ownerId: string, quizId: string): Promise<void> {
  await removeQuizImages(ownerId, quizId)
  const { error } = await supabase.from('quizzes').delete().eq('id', quizId)
  if (error) throw error
}

async function removeQuizImages(ownerId: string, quizId: string): Promise<void> {
  try {
    const folder = `${ownerId}/${quizId}`
    const bucket = supabase.storage.from('quiz-media')
    const { data, error } = await bucket.list(folder, { limit: 1000 })
    if (error || !data || data.length === 0) return
    await bucket.remove(data.map((file) => `${folder}/${file.name}`))
  } catch {
    return
  }
}

function newestFirst(a: QuizOverview, b: QuizOverview) {
  return Date.parse(b.updated_at) - Date.parse(a.updated_at)
}

export function visibleQuizzes(
  quizzes: QuizOverview[],
  search: string,
  sort: QuizSort,
): QuizOverview[] {
  const needle = search.trim().toLocaleLowerCase('pl')
  const found = quizzes.filter((quiz) =>
    quiz.name.toLocaleLowerCase('pl').includes(needle),
  )
  if (sort === 'name') {
    return found.sort((a, b) => a.name.localeCompare(b.name, 'pl'))
  }
  if (sort === 'finished') {
    return found.sort(
      (a, b) => Number(b.is_finished) - Number(a.is_finished) || newestFirst(a, b),
    )
  }
  return found.sort(newestFirst)
}

import { Link } from '@tanstack/react-router'

export function QuizEditorPage({ quizName }: { quizName: string }) {
  return (
    <div className="min-h-screen bg-background">
      <header className="flex flex-wrap items-center gap-3 border-b border-border bg-card px-6 py-3">
        <Link
          to="/quizzes"
          className="inline-flex min-h-11 items-center text-sm font-medium text-[#4338CA] no-underline hover:text-[#312E81]"
        >
          ← Wszystkie quizy
        </Link>
        <h1 className="m-0 min-w-0 text-lg font-bold wrap-anywhere">{quizName}</h1>
      </header>
    </div>
  )
}

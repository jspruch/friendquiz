import type { ReactNode } from 'react'

export function SlideTopBar({
  quizName,
  right,
  bordered = true,
  children,
}: {
  quizName: string
  right: string
  bordered?: boolean
  children?: ReactNode
}) {
  return (
    <div
      className={`flex flex-none items-center justify-between gap-6 px-[48px] py-[24px] ${bordered ? 'border-b border-b-[#312E81]' : ''}`}
    >
      <span className="min-w-0 truncate text-[20px] font-bold">{quizName}</span>
      {children}
      <span className="flex-none text-[20px] text-[#C7D2FE]">{right}</span>
    </div>
  )
}

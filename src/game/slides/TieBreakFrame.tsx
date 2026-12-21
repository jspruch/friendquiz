import type { ReactNode } from 'react'

export function TieBreakFrame({ quizName, children }: { quizName: string; children: ReactNode }) {
  return (
    <div className="flex h-full w-full flex-col bg-[#FBBF24] text-[#1E1B4B]">
      <div className="flex flex-none items-center justify-between gap-6 bg-[#1E1B4B] px-[48px] py-[24px] text-white">
        <span className="min-w-0 truncate text-[20px] font-bold">{quizName}</span>
        <span className="flex-none text-[20px] font-semibold text-[#FBBF24]">Dogrywka</span>
      </div>
      {children}
    </div>
  )
}

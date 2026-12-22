import { TIE_BREAK_SECONDS, formatCountdown, useSecondsLeft } from '@/game/countdown'

export function TimerControls({
  startedAt,
  onStart,
}: {
  startedAt: number | null
  onStart: () => void
}) {
  const left = useSecondsLeft(startedAt)
  const percent = left === null ? 100 : (left / TIE_BREAK_SECONDS) * 100

  return (
    <div className="box-border flex flex-[1_1_320px] flex-col gap-2.5 rounded-[14px] border border-border bg-card p-4 leading-[normal]">
      <span className="text-[12px] font-bold tracking-[0.06em] text-muted-foreground uppercase">
        Odliczanie na ekranie · {formatCountdown(TIE_BREAK_SECONDS)}
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onStart}
          className="inline-flex min-h-11 flex-none cursor-pointer items-center gap-1.5 rounded-[10px] border-0 bg-primary px-3.5 text-[14px] font-semibold text-white"
        >
          {left === null ? '▶ Start' : '↺ Od nowa'}
        </button>
        <div aria-hidden="true" className="h-1.5 flex-1 rounded-[3px] bg-border">
          <div
            className="h-1.5 rounded-[3px] bg-primary transition-[width] duration-1000 ease-linear"
            style={{ width: `${percent}%` }}
          />
        </div>
        <span role="timer" className="min-w-[88px] text-right text-[13px] text-muted-foreground tabular-nums">
          {left === 0 ? 'Czas minął' : formatCountdown(left ?? TIE_BREAK_SECONDS)}
        </span>
      </div>
    </div>
  )
}

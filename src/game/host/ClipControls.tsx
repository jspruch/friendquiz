import { formatClipTime, formatTime } from '@/editor/youtube'
import type { AudienceReport, ClipCommand } from '@/game/session-types'
import type { Clip } from '@/game/slide-types'

function range(clip: Clip): string {
  if (clip.start === null && clip.end === null) return 'YouTube'
  const from = formatClipTime(clip.start ?? 0)
  return clip.end === null ? `YouTube ${from}–` : `YouTube ${from}–${formatClipTime(clip.end)}`
}

function fragment(clip: Clip): string {
  return clip.audioOnly ? `${range(clip)} · tylko dźwięk` : range(clip)
}

export function ClipControls({
  clip,
  command,
  report,
  onPlaying,
  onRestart,
  onVolume,
}: {
  clip: Clip
  command: ClipCommand
  report: AudienceReport | null
  onPlaying: (playing: boolean) => void
  onRestart: () => void
  onVolume: (volume: number) => void
}) {
  const status = report?.clipStatus ?? 'none'
  const playing =
    command.playing &&
    (status === 'none' || status === 'playing' || status === 'loading' || status === 'ready')
  const elapsed = report?.elapsed ?? 0
  const length = report?.length ?? null
  const percent = length ? Math.min(100, Math.max(0, (elapsed / length) * 100)) : 0

  return (
    <div className="box-border flex flex-[1_1_320px] flex-col gap-2.5 rounded-[14px] border border-border bg-card p-4 leading-[normal]">
      <span className="text-[12px] font-bold tracking-[0.06em] text-muted-foreground uppercase">
        Sterowanie wideo · {fragment(clip)}
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label={playing ? 'Wstrzymaj' : 'Odtwórz'}
          onClick={() => {
            if (playing) onPlaying(false)
            else if (command.playing) onRestart()
            else onPlaying(true)
          }}
          className="size-11 flex-none rounded-[10px] border-0 bg-primary text-white"
        >
          {playing ? '❚❚' : '▶'}
        </button>
        <button
          type="button"
          aria-label="Od początku"
          onClick={onRestart}
          className="size-11 flex-none rounded-[10px] border border-input bg-card text-secondary-foreground"
        >
          ↺
        </button>
        <div aria-hidden="true" className="h-1.5 flex-1 rounded-[3px] bg-border">
          <div className="h-1.5 rounded-[3px] bg-primary" style={{ width: `${percent}%` }} />
        </div>
        <span className="text-[13px] text-muted-foreground">
          {formatTime(elapsed)} / {length === null ? '–' : formatTime(length)}
        </span>
      </div>
      <label className="flex items-center gap-2.5 text-[13px] text-[#374151]">
        Głośność
        <input
          type="range"
          min={0}
          max={100}
          value={command.volume}
          onChange={(event) => onVolume(Number(event.target.value))}
          className="m-0.5 flex-1 accent-primary max-xl:h-11"
        />
      </label>
      {report && !report.soundUnlocked && (
        <p className="m-0 text-[13px] text-[#92400E]">
          Kliknij raz na ekranie graczy, aby włączyć dźwięk.
        </p>
      )}
    </div>
  )
}

import { TIE_BREAK_SECONDS, formatCountdown, useSecondsLeft } from '../countdown'
import type { SlideMedia } from '../slide-types'
import { FitText } from './FitText'
import { chromeOf } from './chrome'
import { ImageFrame, VideoFrame, type ClipControl } from './MediaFrames'
import { SlideShell } from './SlideShell'

type TieBreakQuestionProps = {
  text: string
  media: SlideMedia
  clip?: ClipControl
  still?: boolean
}

export function TieBreakQuestionSlide(props: TieBreakQuestionProps & { quizName: string }) {
  const { quizName, text, media } = props
  return (
    <SlideShell chrome={chromeOf({ kind: 'tiebreak-question', quizName, text, media })}>
      <TieBreakQuestionBody {...props} />
    </SlideShell>
  )
}

export function TieBreakQuestionBody({ text, media, clip, still }: TieBreakQuestionProps) {
  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-[32px] px-[120px] py-[48px] text-center">
        <div className="inline-flex flex-none items-center gap-[12px] rounded-full bg-[#1E1B4B] px-[28px] py-[12px] text-[28px] font-extrabold tracking-[0.14em] text-[#FBBF24]">
          <svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 2l3 7h7l-5.5 4.5 2 7.5-6.5-4.5-6.5 4.5 2-7.5L2 9h7z" fill="#FBBF24" />
          </svg>
          DOGRYWKA
        </div>
        <FitText
          as="h1"
          text={text}
          max={media ? 48 : 64}
          min={12}
          className="min-h-0 w-full font-extrabold leading-[1.15]"
        />
        {media?.type === 'image' && <ImageFrame key={media.url} url={media.url} size="small" />}
        {media?.type === 'youtube' && (
          <VideoFrame
            key={`${text}-${media.clip.videoId}-${media.clip.start}-${media.clip.end}`}
            clip={media.clip}
            size="small"
            control={clip}
            still={still}
          />
        )}
        {clip && <Countdown startedAt={clip.command.timer ?? null} compact={media !== null} />}
      </div>
    </>
  )
}

function Countdown({ startedAt, compact }: { startedAt: number | null; compact: boolean }) {
  const left = useSecondsLeft(startedAt) ?? TIE_BREAK_SECONDS
  if (startedAt === null) {
    return (
      <div aria-hidden="true" className="invisible flex flex-none flex-col items-center gap-[12px]">
        <span className={`font-extrabold leading-none ${compact ? 'text-[56px]' : 'text-[88px]'}`}>
          {formatCountdown(TIE_BREAK_SECONDS)}
        </span>
        <div className="h-[10px] w-[480px]" />
      </div>
    )
  }
  return (
    <div
      data-countdown=""
      role="timer"
      className="flex flex-none animate-in flex-col items-center gap-[12px] fade-in duration-350 motion-reduce:animate-none"
    >
      <span
        className={`font-extrabold leading-none tabular-nums ${compact ? 'text-[56px]' : 'text-[88px]'}`}
      >
        {left === 0 ? 'Czas minął!' : formatCountdown(left)}
      </span>
      <div className="h-[10px] w-[480px] overflow-hidden rounded-full bg-[#1E1B4B]/15">
        <div
          className="h-full rounded-full bg-[#1E1B4B] transition-[width] duration-1000 ease-linear motion-reduce:transition-none"
          style={{ width: `${(left / TIE_BREAK_SECONDS) * 100}%` }}
        />
      </div>
    </div>
  )
}

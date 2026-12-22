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
        <p className="flex-none text-[24px] font-medium text-[#422006]">
          Wpiszcie odpowiedź na odwrocie karty.
        </p>
      </div>
    </>
  )
}

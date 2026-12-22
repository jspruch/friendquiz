import type { SlideMedia } from '../slide-types'
import { chromeOf } from './chrome'
import { FitText } from './FitText'
import { ImageFrame, VideoFrame, type ClipControl } from './MediaFrames'
import { SlideShell } from './SlideShell'
import { categoryColor } from './slide-utils'

type QuestionSlideProps = {
  categoryPosition: number
  categoryName: string
  number: number
  text: string
  media: SlideMedia
  clip?: ClipControl
  still?: boolean
}

export function QuestionBody({
  categoryPosition,
  number,
  text,
  media,
  clip,
  still,
}: Omit<QuestionSlideProps, 'categoryName'>) {
  if (media !== null) {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center gap-[24px] px-[48px] py-[32px]">
        <FitText
          as="h1"
          text={text}
          prefix={
            <>
              <span className="text-[#FBBF24]">{number}.</span>{' '}
            </>
          }
          max={48}
          min={12}
          className="min-h-0 w-full text-center font-bold"
        />
        {media.type === 'image' ? (
          <ImageFrame key={media.url} url={media.url} size="large" />
        ) : (
          <VideoFrame
            key={`${categoryPosition}-${number}-${media.clip.videoId}-${media.clip.start}-${media.clip.end}`}
            clip={media.clip}
            size="large"
            control={clip}
            still={still}
          />
        )}
      </div>
    )
  }

  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col justify-center gap-[32px] px-[120px] py-[64px]">
        <span className="flex-none text-[120px] leading-none font-extrabold text-[#FBBF24]">
          {number}
        </span>
        <FitText as="h1" text={text} max={72} min={12} className="min-h-0 font-bold leading-[1.15]" />
      </div>
      <div className="h-[10px] flex-none" style={{ backgroundColor: categoryColor(categoryPosition) }} />
    </>
  )
}

export function QuestionSlide(props: QuestionSlideProps) {
  const { categoryPosition, categoryName, number, text, media } = props
  return (
    <SlideShell
      chrome={chromeOf({ kind: 'question', categoryPosition, categoryName, number, text, media })}
    >
      <QuestionBody {...props} />
    </SlideShell>
  )
}

import { isBlank } from '@/editor/blank'
import { CHOICE_KEYS, choiceLetter } from '@/editor/choice'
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
  options?: [string, string, string]
  clip?: ClipControl
  still?: boolean
}

function Options({ options, compact }: { options: [string, string, string]; compact: boolean }) {
  return (
    <ol aria-label="Odpowiedzi" className="m-0 grid w-full flex-none list-none grid-cols-3 gap-[24px] p-0">
      {options.map((option, index) => (
        <li
          key={CHOICE_KEYS[index]}
          className={`flex min-w-0 items-center gap-[16px] rounded-[14px] bg-[#312E81] px-[24px] py-[12px] ${compact ? 'h-[96px]' : 'h-[128px]'}`}
        >
          <span
            className={`flex-none leading-none font-extrabold text-[#FBBF24] ${compact ? 'text-[36px]' : 'text-[44px]'}`}
          >
            {choiceLetter(CHOICE_KEYS[index])}
          </span>
          <FitText
            text={option}
            max={compact ? 28 : 36}
            min={12}
            className="flex min-w-0 flex-1 items-center self-stretch text-left font-bold leading-[1.15]"
          />
        </li>
      ))}
    </ol>
  )
}

export function QuestionBody({
  categoryPosition,
  number,
  text,
  media,
  options,
  clip,
  still,
}: Omit<QuestionSlideProps, 'categoryName'>) {
  if (media !== null) {
    const frame = options ? 'medium' : 'large'
    const untitled = isBlank(text)
    return (
      <div
        className={`flex min-h-0 flex-1 flex-col items-center gap-[24px] px-[48px] py-[32px] ${untitled ? 'justify-center' : ''}`}
      >
        {!untitled && (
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
        )}
        {media.type === 'image' ? (
          <ImageFrame key={media.url} url={media.url} size={frame} />
        ) : (
          <VideoFrame
            key={`${categoryPosition}-${number}-${media.clip.videoId}-${media.clip.start}-${media.clip.end}`}
            clip={media.clip}
            size={frame}
            control={clip}
            still={still}
          />
        )}
        {options && <Options options={options} compact />}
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
        {options && <Options options={options} compact={false} />}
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

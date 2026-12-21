import type { SlideMedia } from '../slide-types'
import { FitText } from './FitText'
import { ImageFrame, VideoFrame, type ClipControl } from './MediaFrames'
import { categoryColor, categoryTitle } from './slide-utils'

type QuestionSlideProps = {
  categoryPosition: number
  categoryName: string
  number: number
  text: string
  media: SlideMedia
  clip?: ClipControl
  still?: boolean
}

function dotColor(index: number, number: number) {
  if (index + 1 < number) return '#A5B4FC'
  if (index + 1 === number) return '#FBBF24'
  return '#3730A3'
}

export function QuestionSlide({
  categoryPosition,
  categoryName,
  number,
  text,
  media,
  clip,
  still,
}: QuestionSlideProps) {
  const color = categoryColor(categoryPosition)
  const withMedia = media !== null

  return (
    <div className="flex h-full w-full flex-col">
      <div className="flex flex-none items-center justify-between gap-[16px] border-b border-b-[#312E81] px-[48px] py-[24px]">
        <div className="flex min-w-0 flex-1 items-center gap-[16px]">
          <span
            className="flex-none rounded-full px-[14px] py-[6px] text-[16px] font-bold"
            style={{ backgroundColor: color }}
          >
            Kategoria {categoryPosition} / 9
          </span>
          <FitText
            as="span"
            text={categoryTitle(categoryPosition, categoryName)}
            max={26}
            min={10}
            className="min-w-0 flex-1 whitespace-nowrap font-bold"
          />
        </div>
        <div className="flex flex-none items-center gap-[16px]">
          <span className="text-[22px] text-[#C7D2FE]">
            Pytanie <strong className="text-[#FBBF24]">{number}</strong> / 5
          </span>
          <div aria-label="Postęp pytań" role="group" className="flex gap-[6px]">
            {Array.from({ length: 5 }, (_, index) => (
              <span
                key={index}
                className="h-[14px] w-[14px] rounded-full"
                style={{ backgroundColor: dotColor(index, number) }}
              />
            ))}
          </div>
        </div>
      </div>
      {withMedia ? (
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
      ) : (
        <>
          <div className="flex min-h-0 flex-1 flex-col justify-center gap-[32px] px-[120px] py-[64px]">
            <span className="flex-none text-[120px] leading-none font-extrabold text-[#FBBF24]">
              {number}
            </span>
            <FitText
              as="h1"
              text={text}
              max={72}
              min={12}
              className="min-h-0 font-bold leading-[1.15]"
            />
          </div>
          <div className="h-[10px] flex-none" style={{ backgroundColor: color }} />
        </>
      )}
    </div>
  )
}

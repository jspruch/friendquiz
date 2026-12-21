import { useState } from 'react'
import type { Clip, SlideMedia } from '../slide-types'
import { ClipStage, type ClipState } from './ClipStage'
import { FitText } from './FitText'
import { categoryColor, categoryTitle } from './slide-utils'

type QuestionSlideProps = {
  categoryPosition: number
  categoryName: string
  number: number
  text: string
  media: SlideMedia
}

function dotColor(index: number, number: number) {
  if (index + 1 < number) return '#A5B4FC'
  if (index + 1 === number) return '#FBBF24'
  return '#3730A3'
}

function ImageFrame({ url }: { url: string }) {
  const [state, setState] = useState<'loading' | 'loaded' | 'failed'>('loading')
  return (
    <div className="relative h-[540px] w-[960px] flex-none overflow-hidden rounded-[16px] border-4 border-[#FBBF24] bg-[#312E81]">
      {state === 'failed' ? (
        <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-[8px] bg-[#1E1B4B] px-[16px] py-[8px] text-[18px] text-[#C7D2FE]">
          Nie udało się pokazać obrazu.
        </span>
      ) : (
        <img
          src={url}
          alt=""
          className={`absolute inset-0 h-full w-full object-contain ${state === 'loaded' ? '' : 'invisible'}`}
          onLoad={() => setState('loaded')}
          onError={() => setState('failed')}
        />
      )}
    </div>
  )
}

function VideoFrame({ clip }: { clip: Clip }) {
  const [playing, setPlaying] = useState(clip.autoplay)
  const [restarts, setRestarts] = useState(0)
  const [status, setStatus] = useState<ClipState['status']>('loading')

  function handleState(state: ClipState) {
    setStatus(state.status)
    if (state.status === 'ended') setPlaying(false)
  }

  function handleClick() {
    if (status !== 'ready' && status !== 'ended') return
    if (playing) setRestarts((value) => value + 1)
    else setPlaying(true)
  }

  const clickable = status === 'ready' || status === 'ended'

  return (
    <div onClick={handleClick} className={clickable ? 'cursor-pointer' : undefined}>
      <ClipStage
        clip={clip}
        playing={playing}
        volume={100}
        restarts={restarts}
        onState={handleState}
      />
    </div>
  )
}

export function QuestionSlide({
  categoryPosition,
  categoryName,
  number,
  text,
  media,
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
            <ImageFrame key={media.url} url={media.url} />
          ) : (
            <VideoFrame
              key={`${categoryPosition}-${number}-${media.clip.videoId}-${media.clip.start}-${media.clip.end}`}
              clip={media.clip}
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

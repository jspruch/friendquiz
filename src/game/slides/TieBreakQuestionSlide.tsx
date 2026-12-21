import { useState } from 'react'
import type { Clip, SlideMedia, Team } from '../slide-types'
import { ClipStage, type ClipState } from './ClipStage'
import { FitText } from './FitText'
import { TieBreakFrame } from './TieBreakFrame'

const SCALE = 0.6

function ImageFrame({ url }: { url: string }) {
  const [state, setState] = useState<'loading' | 'loaded' | 'failed'>('loading')
  return (
    <div className="relative h-[324px] w-[576px] flex-none overflow-hidden rounded-[16px] border-4 border-[#1E1B4B] bg-[#312E81]">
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
    <div
      onClick={handleClick}
      className={`flex-none overflow-hidden ${clickable ? 'cursor-pointer' : ''}`}
      style={{ width: 960 * SCALE, height: 540 * SCALE }}
    >
      <div style={{ width: 960, height: 540, transform: `scale(${SCALE})`, transformOrigin: 'top left' }}>
        <ClipStage clip={clip} playing={playing} volume={100} restarts={restarts} onState={handleState} />
      </div>
    </div>
  )
}

export function TieBreakQuestionSlide({
  quizName,
  text,
  media,
  teams,
}: {
  quizName: string
  text: string
  media: SlideMedia
  teams: Team[]
}) {
  return (
    <TieBreakFrame quizName={quizName}>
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
        {media?.type === 'image' && <ImageFrame key={media.url} url={media.url} />}
        {media?.type === 'youtube' && (
          <VideoFrame
            key={`${text}-${media.clip.videoId}-${media.clip.start}-${media.clip.end}`}
            clip={media.clip}
          />
        )}
        <p className="flex-none text-[24px] font-medium text-[#422006]">
          Wpiszcie odpowiedź na odwrocie karty.
        </p>
        {teams.length > 0 && (
          <FitText
            as="p"
            text={`Grają: ${teams.map((team) => team.name).join(', ')}`}
            max={24}
            min={12}
            className="min-h-0 w-full font-semibold"
          />
        )}
      </div>
    </TieBreakFrame>
  )
}

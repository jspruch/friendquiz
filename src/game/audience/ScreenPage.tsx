import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { SlideFrame } from '../slides/SlideFrame'
import { SlideView } from '../slides/SlideView'
import type { ClipState } from '../slides/ClipStage'
import { useClipCommand } from './clip-command'
import { buildReport } from './report'
import { useReportSender } from './use-audience'
import { useScreen } from './use-screen'

const POINTER_HIDE_MS = 3000
const ELAPSED_STEP = 0.5
const PLAY_TIMEOUT_MS = 3000

function usePointerHidden() {
  const [hidden, setHidden] = useState(false)
  const [moves, setMoves] = useState(0)

  useEffect(() => {
    const timer = setTimeout(() => setHidden(true), POINTER_HIDE_MS)
    return () => clearTimeout(timer)
  }, [moves])

  const moved = useCallback(() => {
    setHidden(false)
    setMoves((value) => value + 1)
  }, [])

  return { hidden, moved }
}

function Missing() {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-6 bg-brand-dark px-8 text-center text-white">
      <p className="text-3xl font-bold">Nie ma takiej gry. Sprawdź kod.</p>
      <Link to="/screen" className="text-xl text-[#FBBF24] underline">
        Wpisz kod jeszcze raz
      </Link>
    </div>
  )
}

function askForFullScreen() {
  try {
    const request = document.documentElement.requestFullscreen?.()
    if (request) request.catch(() => {})
  } catch {
    return
  }
}

export function ScreenPage({ code }: { code: string }) {
  const screen = useScreen(code)
  if (screen.status === 'missing') {
    return (
      <div className="fixed inset-0 bg-brand-dark">
        <Missing />
      </div>
    )
  }
  return <LiveScreen code={code} screen={screen} />
}

function LiveScreen({
  code,
  screen,
}: {
  code: string
  screen: ReturnType<typeof useScreen>
}) {
  const { state, channelWorks } = screen
  const [started, setStarted] = useState(false)
  const [clipState, setClipState] = useState<ClipState | null>(null)
  const command = useClipCommand(state)
  const pointer = usePointerHidden()

  const onClipState = useCallback((next: ClipState) => {
    setClipState((previous) =>
      previous &&
      previous.status === next.status &&
      previous.length === next.length &&
      Math.abs(previous.elapsed - next.elapsed) < ELAPSED_STEP
        ? previous
        : next,
    )
  }, [])

  const blackoutNow = state?.blackout ?? false
  const waitingToPlay =
    state !== null &&
    command.playing &&
    !blackoutNow &&
    (clipState?.status === 'loading' || clipState?.status === 'ready' || clipState === null)
  const [refusal, setRefusal] = useState<string | null>(null)
  const commandKey = `${state?.revision ?? 0}:${command.restarts}`

  useEffect(() => {
    if (!waitingToPlay) return
    const timer = setTimeout(() => setRefusal(commandKey), PLAY_TIMEOUT_MS)
    return () => clearTimeout(timer)
  }, [waitingToPlay, commandKey])

  const refused = waitingToPlay && refusal === commandKey
  const [clicked, setClicked] = useState<string | null>(null)
  const heardAfterRefusal = refused && clicked === commandKey

  const report = useMemo(
    () =>
      buildReport({
        payload: state?.payload ?? null,
        clip: clipState,
        soundUnlocked: started,
        channelWorks,
        refused,
        refusalHeard: heardAfterRefusal,
      }),
    [state?.payload, clipState, started, channelWorks, refused, heardAfterRefusal],
  )
  useReportSender(code, report)

  function start() {
    setStarted(true)
    askForFullScreen()
  }

  const finished = state?.status === 'finished'
  const blackout = state?.blackout ?? false

  return (
    <div
      data-testid="screen-root"
      onMouseMove={pointer.moved}
      onClick={() => setClicked(commandKey)}
      className={`fixed inset-0 overflow-hidden bg-black ${pointer.hidden ? 'cursor-none' : ''}`}
    >
      {state === null ? (
        <div className="flex h-full w-full items-center justify-center bg-brand-dark text-3xl text-white">
          Łączenie…
        </div>
      ) : finished && state.payload.kind !== 'final' ? (
        <div className="flex h-full w-full items-center justify-center bg-brand-dark px-8 text-center text-6xl font-bold text-white">
          Dziękujemy za grę!
        </div>
      ) : (
        <SlideFrame>
          <SlideView
            payload={state.payload}
            clip={{
              command: { ...command, playing: command.playing && !blackout },
              onState: onClipState,
            }}
          />
        </SlideFrame>
      )}
      {blackout && !finished && (
        <div data-testid="blackout" className="absolute inset-0 bg-black" />
      )}
      {!started && (
        <button
          type="button"
          onClick={start}
          className="absolute inset-0 flex cursor-[inherit] items-center justify-center bg-brand-dark text-4xl font-bold text-white"
        >
          Kliknij, aby rozpocząć
        </button>
      )}
    </div>
  )
}

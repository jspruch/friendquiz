import { act, fireEvent, render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import type { Clip } from '../slide-types'
import type { ClipState } from './ClipStage'
import { VideoFrame } from './MediaFrames'

type StageProps = {
  playing: boolean
  restarts: number
  onState: (state: ClipState) => void
}

const seen = vi.hoisted(() => ({ props: null as unknown as StageProps }))

vi.mock('./ClipStage', () => ({
  ClipStage: (props: StageProps) => {
    seen.props = props
    return <div data-testid="stage" />
  },
}))

const clip: Clip = {
  videoId: 'dQw4w9WgXcQ',
  start: 42,
  end: 65,
  sound: true,
  autoplay: true,
  hideTitle: true,
}

const state = (status: ClipState['status']): ClipState => ({ status, elapsed: 0, length: 23 })

for (const size of ['large', 'small'] as const) {
  test(`stops asking the ${size} clip to play once it has ended`, () => {
    render(<VideoFrame clip={clip} size={size} />)
    expect(seen.props.playing).toBe(true)
    act(() => seen.props.onState(state('playing')))
    expect(seen.props.playing).toBe(true)
    act(() => seen.props.onState(state('ended')))
    expect(seen.props.playing).toBe(false)
  })

  test(`asks the ${size} clip to play again when it is clicked after the end`, () => {
    render(<VideoFrame clip={clip} size={size} />)
    act(() => seen.props.onState(state('ended')))
    fireEvent.click(screen.getByTestId('stage'))
    expect(seen.props.playing).toBe(true)
  })

  test(`asks the ${size} clip to start over when it is clicked while it waits to play`, () => {
    render(<VideoFrame clip={clip} size={size} />)
    act(() => seen.props.onState(state('ready')))
    expect(seen.props.restarts).toBe(0)
    fireEvent.click(screen.getByTestId('stage'))
    expect(seen.props.restarts).toBe(1)
  })

  test(`ignores clicks on the ${size} clip while it plays`, () => {
    render(<VideoFrame clip={clip} size={size} />)
    act(() => seen.props.onState(state('playing')))
    fireEvent.click(screen.getByTestId('stage'))
    expect(seen.props.restarts).toBe(0)
  })
}

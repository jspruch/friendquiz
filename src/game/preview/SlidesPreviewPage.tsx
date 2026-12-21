import { useEffect, useState } from 'react'
import { SlideFrame } from '../slides/SlideFrame'
import { SlideView } from '../slides/SlideView'
import { samples } from './samples'

export function SlidesPreviewPage() {
  const [index, setIndex] = useState(0)
  const [controls, setControls] = useState(true)

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.target instanceof HTMLSelectElement) return
      if (event.key === 'ArrowRight') setIndex((i) => Math.min(samples.length - 1, i + 1))
      else if (event.key === 'ArrowLeft') setIndex((i) => Math.max(0, i - 1))
      else if (event.key === 'h') setControls((shown) => !shown)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="fixed inset-0 overflow-hidden bg-brand-dark">
      <SlideFrame>
        <SlideView key={index} payload={samples[index].payload} />
      </SlideFrame>
      {controls && (
        <div className="fixed top-2 left-2 z-10 flex items-center gap-2 rounded-md bg-black/70 p-2 text-sm text-white">
          <select
            aria-label="Slajd"
            value={index}
            onChange={(event) => {
              setIndex(Number(event.target.value))
              event.target.blur()
            }}
            className="max-w-[28rem] rounded bg-white px-2 py-1 text-black"
          >
            {samples.map((sample, position) => (
              <option key={sample.label} value={position}>
                {position + 1}. {sample.label}
              </option>
            ))}
          </select>
          <span>
            {index + 1} / {samples.length}
          </span>
        </div>
      )}
    </div>
  )
}

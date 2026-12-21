import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'

const WIDTH = 1440
const HEIGHT = 810

export function SlideFrame({ children }: { children: ReactNode }) {
  const frame = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)

  function measure() {
    const element = frame.current
    if (!element || !element.clientWidth || !element.clientHeight) return
    setScale(Math.min(element.clientWidth / WIDTH, element.clientHeight / HEIGHT))
  }

  useLayoutEffect(measure, [])

  useEffect(() => {
    if (typeof ResizeObserver === 'undefined' || !frame.current) return
    const observer = new ResizeObserver(measure)
    observer.observe(frame.current)
    return () => observer.disconnect()
  }, [])

  return (
    <div ref={frame} className="relative h-full w-full overflow-hidden bg-brand-dark">
      <div
        className="absolute font-sans leading-[normal] text-white"
        style={{
          width: WIDTH,
          height: HEIGHT,
          left: '50%',
          top: '50%',
          transform: `translate(-50%, -50%) scale(${scale})`,
        }}
      >
        {children}
      </div>
    </div>
  )
}

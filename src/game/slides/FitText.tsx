import { createElement, type CSSProperties, type ReactNode } from 'react'
import { useFit } from './use-fit'

type FitTextProps = {
  text: string
  max: number
  min: number
  className?: string
  style?: CSSProperties
  prefix?: ReactNode
  as?: 'h1' | 'h2' | 'div' | 'span' | 'p'
}

export function FitText({
  text,
  max,
  min,
  className,
  style,
  prefix,
  as = 'div',
}: FitTextProps) {
  const { ref, size } = useFit<HTMLElement>(max, min)
  return createElement(
    as,
    { ref, className, style: { ...style, fontSize: `${size}px` } },
    prefix,
    text,
  )
}

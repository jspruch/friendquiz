import { useCallback, useEffect, useLayoutEffect, useRef, type ComponentProps } from 'react'

export function GrowingTextarea({ className = '', ...props }: ComponentProps<'textarea'>) {
  const ref = useRef<HTMLTextAreaElement>(null)

  const fit = useCallback(() => {
    const field = ref.current
    if (!field) return
    field.style.height = 'auto'
    const border = field.offsetHeight - field.clientHeight
    field.style.height = `${field.scrollHeight + border}px`
  }, [])

  useLayoutEffect(fit, [props.value, fit])

  useEffect(() => {
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [fit])

  return <textarea ref={ref} {...props} className={`resize-none overflow-hidden ${className}`} />
}

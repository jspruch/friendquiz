const pulse = 'animate-pulse rounded-md bg-border'

export function Skeleton({ className = '' }: { className?: string }) {
  return <div aria-hidden="true" data-skeleton="" className={`${pulse} ${className}`} />
}

export function TextSkeleton({ children }: { children: string }) {
  return (
    <span
      aria-hidden="true"
      data-skeleton=""
      className={`${pulse} box-decoration-clone text-transparent select-none`}
    >
      {children}
    </span>
  )
}

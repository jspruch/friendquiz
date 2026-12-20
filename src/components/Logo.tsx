const sizes = {
  sm: { mark: 'size-9 rounded-[10px] text-[18px]', name: 'text-[18px]' },
  lg: { mark: 'size-11 rounded-[12px] text-[22px]', name: 'text-[22px]' },
}

export function Logo({ size }: { size: 'sm' | 'lg' }) {
  const s = sizes[size]
  return (
    <div className="flex items-center gap-3">
      <div
        aria-hidden="true"
        className={`flex items-center justify-center bg-primary font-extrabold text-brand-yellow ${s.mark}`}
      >
        ?
      </div>
      <span className={`font-extrabold ${s.name}`}>Friendquiz</span>
    </div>
  )
}

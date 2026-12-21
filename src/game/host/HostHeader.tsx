import { Button } from '@/components/ui/button'

const headerButton =
  'h-auto min-h-11 rounded-[10px] border border-[#6366F1] bg-[#312E81] px-3.5 text-[14px] leading-[normal] font-normal text-white hover:bg-[#3730A3] hover:text-white'

export function HostHeader({
  quizName,
  slideNumber,
  slideCount,
  code,
  screens,
  blackout,
  copied,
  onToggleBlackout,
  onOpenScreen,
  onCopyLink,
  onTeams,
  onEnd,
}: {
  quizName: string
  slideNumber: number
  slideCount: number
  code: string
  screens: number
  blackout: boolean
  copied: boolean
  onToggleBlackout: () => void
  onOpenScreen: () => void
  onCopyLink: () => void
  onTeams: () => void
  onEnd: () => void
}) {
  const connected =
    screens === 0
      ? '○ Ekran graczy niepołączony'
      : screens === 1
        ? '● Ekran graczy połączony'
        : `● Ekrany graczy połączone: ${screens}`

  return (
    <header className="flex flex-wrap items-center justify-between gap-3 bg-[#1E1B4B] px-6 py-3 leading-[normal] text-white">
      <div className="flex min-w-0 flex-wrap items-center gap-3">
        <span className="min-w-0 text-[18px] font-extrabold wrap-anywhere">{quizName}</span>
        <span className="rounded-full bg-[#DC2626] px-2.5 py-1 text-[13px] font-bold">
          ● NA ŻYWO · slajd {slideNumber} z {slideCount}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className={`text-[13px] ${screens === 0 ? 'text-[#FCA5A5]' : 'text-[#86EFAC]'}`}>
          {connected}
        </span>
        <span className="text-[13px] text-[#C7D2FE]">Kod ekranu: {code}</span>
        <Button type="button" variant="outline" onClick={onCopyLink} className={headerButton}>
          {copied ? 'Skopiowano' : 'Kopiuj link'}
        </Button>
        <Button type="button" variant="outline" onClick={onOpenScreen} className={headerButton}>
          Otwórz okno dla graczy
        </Button>
        <Button type="button" variant="outline" onClick={onToggleBlackout} className={headerButton}>
          {blackout ? 'Pokaż ekran' : 'Wygaś ekran'}
        </Button>
        <Button type="button" variant="outline" onClick={onTeams} className={headerButton}>
          Drużyny
        </Button>
        <Button
          type="button"
          onClick={onEnd}
          className="h-auto min-h-11 rounded-[10px] border-0 bg-white px-3.5 text-[14px] leading-[normal] font-semibold text-[#B91C1C] hover:bg-[#FEF2F2]"
        >
          Zakończ grę
        </Button>
      </div>
    </header>
  )
}

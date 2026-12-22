import { Check, Copy, ExternalLink } from 'lucide-react'
import { Button } from '@/components/ui/button'

const headerFrame =
  'rounded-[10px] border border-[#6366F1] bg-[#312E81] text-[14px] leading-[normal] font-normal text-white hover:bg-[#3730A3] hover:text-white'
const headerButton = `h-auto min-h-11 px-3.5 ${headerFrame}`
const iconButton = `size-11 p-0 ${headerFrame}`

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
        <button
          type="button"
          onClick={onCopyLink}
          title="Kopiuj link do ekranu graczy"
          aria-label={`Kopiuj link do ekranu graczy, kod ${code}`}
          className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-[10px] border-0 bg-transparent px-2 text-[13px] text-[#C7D2FE] hover:bg-[#312E81] hover:text-white"
        >
          <span>Kod ekranu: {code}</span>
          {copied ? (
            <Check aria-hidden="true" className="size-4 text-[#86EFAC]" />
          ) : (
            <Copy aria-hidden="true" className="size-4" />
          )}
        </button>
        <span aria-live="polite" data-copy-message="" className="sr-only">
          {copied ? 'Skopiowano link' : ''}
        </span>
        <Button
          type="button"
          variant="outline"
          onClick={onOpenScreen}
          aria-label="Otwórz okno dla graczy"
          title="Otwórz okno dla graczy"
          className={iconButton}
        >
          <ExternalLink aria-hidden="true" className="size-[18px]" />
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

import type { ReactNode } from 'react'
import type { Chrome } from './chrome'
import { SlideHeader } from './SlideHeader'

export function SlideShell({ chrome, children }: { chrome: Chrome; children: ReactNode }) {
  return (
    <div
      data-slide-shell=""
      className="flex h-full w-full flex-col"
      style={{ backgroundColor: chrome.background, color: chrome.text }}
    >
      {chrome.header && (
        <div className="flex-none text-white" style={{ backgroundColor: chrome.band }}>
          <SlideHeader spec={chrome.header} />
        </div>
      )}
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
    </div>
  )
}

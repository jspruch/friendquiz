import type { ReactNode } from 'react'
import { Logo } from '@/components/Logo'

export function AuthLayout({
  eyebrow,
  title,
  extra,
  footer,
  children,
}: {
  eyebrow: string
  title: string
  extra: ReactNode
  footer?: string
  children: ReactNode
}) {
  return (
    <div className="flex min-h-screen flex-wrap bg-background">
      <section className="box-border flex min-h-[360px] flex-[1_1_480px] max-[959px]:order-2 flex-col justify-between gap-10 bg-brand-dark p-14 text-white">
        <Logo size="lg" />
        <div className="flex max-w-[520px] flex-col gap-5">
          <p className="m-0 text-base font-bold tracking-[0.14em] text-brand-yellow uppercase">
            {eyebrow}
          </p>
          <h2 className="m-0 text-[52px] leading-[1.1] font-extrabold max-sm:wrap-anywhere max-sm:hyphens-auto max-sm:[hyphenate-limit-chars:9]">{title}</h2>
          {extra}
        </div>
        {footer ? <p className="m-0 text-sm text-[#C7D2FE]">{footer}</p> : <div />}
      </section>
      <main className="box-border flex flex-[1_1_480px] items-center justify-center px-6 py-12 max-[959px]:flex-col max-[959px]:gap-8">
        <div data-phone-logo="" aria-hidden="true" className="min-[960px]:hidden">
          <Logo size="sm" />
        </div>
        {children}
      </main>
    </div>
  )
}

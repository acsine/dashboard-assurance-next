'use client'

import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

const NAVY = '#1b365d'

type ExpertPortalShellProps = {
  children: ReactNode
  className?: string
  /** Bandeau titre sous le logo (états chargement / erreur). */
  title?: string
  subtitle?: string
  icon?: LucideIcon
}

export function ExpertPortalShell({
  children,
  className,
  title,
  subtitle,
  icon: Icon,
}: ExpertPortalShellProps) {
  return (
    <div className="min-h-screen bg-[#eef1f4] text-slate-900 antialiased">
      <div className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-lg items-center justify-center gap-3 px-4 py-4">
          <img
            src="/bethel-logo.png"
            alt="Bethel Comprehensive Insurance"
            className="h-10 w-auto object-contain"
          />
          <HeaderDivider />
          <div className="text-left">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Expertise</p>
            <p className="text-sm font-semibold text-slate-900">Portail mandaté CIMA</p>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-center p-4 sm:p-8">
        <div
          className={cn(
            'w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-sm',
            className,
          )}
        >
          {(title || Icon) && (
            <div className="border-b border-slate-100 px-6 py-5 text-center">
              {Icon ? (
                <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600">
                  <Icon className="h-6 w-6" strokeWidth={1.5} style={{ color: NAVY }} />
                </span>
              ) : null}
              {title ? (
                <h1 className="text-lg font-semibold tracking-tight text-slate-900">{title}</h1>
              ) : null}
              {subtitle ? (
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{subtitle}</p>
              ) : null}
            </div>
          )}
          <div className="px-6 py-6">{children}</div>
        </div>
      </div>
    </div>
  )
}

function HeaderDivider() {
  return <div className="hidden h-8 w-px bg-slate-200 sm:block" aria-hidden />
}

export function ExpertPortalNotice({ children }: { children: ReactNode }) {
  return (
    <aside className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-left text-sm leading-relaxed text-slate-700">
      <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
        Instruction réglementaire
      </p>
      {children}
    </aside>
  )
}
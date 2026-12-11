'use client'

import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Plus, X } from 'lucide-react'

export function ConfigSection({
  eyebrow,
  title,
  description,
  actions,
  children,
}: {
  eyebrow?: string
  title: string
  description: string
  actions?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-200/90 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0 max-w-2xl">
          {eyebrow ? (
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">
              {eyebrow}
            </p>
          ) : null}
          <h2 className="mt-1 text-xl font-bold tracking-tight text-slate-900 md:text-2xl">
            {title}
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-500">{description}</p>
        </div>
        {actions ? (
          <div className="flex flex-wrap items-center gap-2">{actions}</div>
        ) : null}
      </div>
      <div className="space-y-6">{children}</div>
    </div>
  )
}

export function ConfigSurface({
  children,
  className = '',
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <div
      className={`rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs md:p-6 ${className}`}
    >
      {children}
    </div>
  )
}

export function ConfigListHeader({
  countLabel,
  onAdd,
  addLabel = 'Ajouter',
  addDisabled,
  extra,
}: {
  countLabel: string
  onAdd?: () => void
  addLabel?: string
  addDisabled?: boolean
  extra?: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-xs text-slate-500">{countLabel}</p>
      <div className="flex flex-wrap items-center gap-2">
        {extra}
        {onAdd ? (
          <Button
            type="button"
            size="sm"
            className="gap-1.5 text-xs font-bold"
            disabled={addDisabled}
            onClick={onAdd}
          >
            <Plus className="h-3.5 w-3.5" />
            {addLabel}
          </Button>
        ) : null}
      </div>
    </div>
  )
}

export function ConfigFormModal({
  title,
  description,
  onClose,
  children,
  wide,
}: {
  title: string
  description?: string
  onClose: () => void
  children: ReactNode
  wide?: boolean
}) {
  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`flex max-h-[90vh] w-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl ${
          wide ? 'max-w-3xl' : 'max-w-lg'
        }`}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">{title}</h3>
            {description ? (
              <p className="mt-0.5 text-xs text-slate-500">{description}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Fermer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  )
}

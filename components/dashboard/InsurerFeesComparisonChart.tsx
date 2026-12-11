'use client'

import { useMemo, useState } from 'react'
import type { InsurerWithFees } from '@/lib/api/mobi-assur'
import { BarChart3 } from 'lucide-react'

const SERIES = [
  { key: 'acc' as const, label: 'Accessoires', short: 'ACC', color: '#2563eb' },
  { key: 'fc' as const, label: 'FC / ASAC', short: 'FC', color: '#059669' },
  { key: 'cr' as const, label: 'Carte rose', short: 'CR', color: '#d97706' },
]

function formatFcfa(n: number) {
  if (!Number.isFinite(n)) return '—'
  return n.toLocaleString('fr-FR', { maximumFractionDigits: 0 })
}

type ChartRow = {
  id: string
  label: string
  fullName: string
  acc: number
  fc: number
  cr: number
}

export function InsurerFeesComparisonChart({ items }: { items: InsurerWithFees[] }) {
  const [hover, setHover] = useState<{
    insurerId: string
    series: (typeof SERIES)[number]['key']
  } | null>(null)

  const rows = useMemo(() => {
    return items
      .filter((i) => i.is_active && i.fees)
      .map<ChartRow>((ins) => {
        const name = ins.name.trim()
        const short =
          name.length > 14 ? `${name.slice(0, 13).trim()}…` : name
        return {
          id: ins.id,
          label: short,
          fullName: name,
          acc: Number(ins.fees?.acc_amount ?? 0),
          fc: Number(ins.fees?.fc_amount ?? 0),
          cr: Number(ins.fees?.cr_amount ?? 0),
        }
      })
  }, [items])

  const maxY = useMemo(() => {
    if (rows.length === 0) return 1
    return Math.max(
      1,
      ...rows.flatMap((r) => [r.acc, r.fc, r.cr]),
    )
  }, [rows])

  const tickValues = useMemo(() => {
    const steps = 4
    return Array.from({ length: steps + 1 }, (_, i) => (maxY / steps) * i)
  }, [maxY])

  if (rows.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 px-6 py-10 text-center">
        <BarChart3 className="h-8 w-8 text-slate-300" strokeWidth={1.5} />
        <p className="text-sm font-semibold text-slate-600">Aucune grille à visualiser</p>
        <p className="max-w-xs text-xs text-slate-500">
          Importez un fichier Excel ou renseignez les frais pour au moins un assureur actif.
        </p>
      </div>
    )
  }

  const vbW = 720
  const vbH = 300
  const padL = 52
  const padR = 16
  const padT = 20
  const padB = 76
  const chartW = vbW - padL - padR
  const chartH = vbH - padT - padB
  const groupW = chartW / rows.length
  const barGap = 4
  const barW = Math.min(16, Math.max(8, (groupW - 16) / 3 - barGap))

  const hoverData =
    hover &&
    (() => {
      const row = rows.find((r) => r.id === hover.insurerId)
      if (!row) return null
      const s = SERIES.find((x) => x.key === hover.series)
      if (!s) return null
      return {
        title: row.fullName,
        metric: s.label,
        value: row[hover.series],
      }
    })()

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-bold text-slate-900">Comparatif des montants fixes</p>
          <p className="text-xs text-slate-500">
            {rows.length} assureur{rows.length > 1 ? 's' : ''} — ACC, FC/ASAC et carte rose (FCFA)
          </p>
        </div>
        <div className="flex flex-wrap gap-3 text-[11px] font-medium text-slate-600">
          {SERIES.map((s) => (
            <span key={s.key} className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-sm"
                style={{ backgroundColor: s.color }}
              />
              {s.label}
            </span>
          ))}
        </div>
      </div>

      <div className="relative rounded-2xl border border-slate-200/80 bg-gradient-to-b from-white to-slate-50/80 p-4">
        {hoverData ? (
          <div className="pointer-events-none absolute right-4 top-4 z-10 rounded-xl border border-slate-200 bg-white/95 px-3 py-2 text-right shadow-sm backdrop-blur-sm">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {hoverData.metric}
            </p>
            <p className="text-xs font-semibold text-slate-800">{hoverData.title}</p>
            <p className="font-mono text-sm font-bold tabular-nums text-slate-900">
              {formatFcfa(hoverData.value)}{' '}
              <span className="text-[10px] font-normal text-slate-500">FCFA</span>
            </p>
          </div>
        ) : null}

        <svg
          viewBox={`0 0 ${vbW} ${vbH}`}
          className="h-auto w-full"
          role="img"
          aria-label="Graphique en barres groupées des frais par assureur"
        >
          {tickValues.map((tv) => {
            const y = padT + chartH - (tv / maxY) * chartH
            return (
              <g key={tv}>
                <line
                  x1={padL}
                  y1={y}
                  x2={vbW - padR}
                  y2={y}
                  stroke="#e2e8f0"
                  strokeDasharray={tv === 0 ? undefined : '4 4'}
                />
                <text
                  x={padL - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-400 text-[10px]"
                >
                  {formatFcfa(tv)}
                </text>
              </g>
            )
          })}

          {rows.map((row, gi) => {
            const centerX = padL + gi * groupW + groupW / 2
            const totalBarsW = barW * 3 + barGap * 2
            const startX = centerX - totalBarsW / 2

            return (
              <g key={row.id}>
                {SERIES.map((s, bi) => {
                  const val = row[s.key]
                  const h = (val / maxY) * chartH
                  const x = startX + bi * (barW + barGap)
                  const y = padT + chartH - h
                  const isHover =
                    hover?.insurerId === row.id && hover.series === s.key
                  return (
                    <rect
                      key={s.key}
                      x={x}
                      y={y}
                      width={barW}
                      height={Math.max(val > 0 ? 2 : 0, h)}
                      rx={3}
                      fill={s.color}
                      opacity={isHover ? 1 : hover ? 0.45 : 0.88}
                      className="cursor-pointer transition-opacity"
                      onMouseEnter={() =>
                        setHover({ insurerId: row.id, series: s.key })
                      }
                      onMouseLeave={() => setHover(null)}
                    >
                      <title>
                        {row.fullName} — {s.label}: {formatFcfa(val)} FCFA
                      </title>
                    </rect>
                  )
                })}
                <text
                  x={centerX}
                  y={vbH - padB + 36}
                  textAnchor="middle"
                  className="fill-slate-600 text-[10px] font-semibold"
                >
                  {row.label}
                </text>
              </g>
            )
          })}
        </svg>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-100">
        <table className="w-full min-w-[320px] text-left text-[11px]">
          <caption className="sr-only">
            Tableau détaillé des montants ACC, FC et carte rose par assureur
          </caption>
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              <th className="px-3 py-2.5">Assureur</th>
              {SERIES.map((s) => (
                <th key={s.key} className="px-3 py-2.5 text-right">
                  {s.short}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50 bg-white">
            {rows.map((row) => (
              <tr key={row.id} className="hover:bg-slate-50/80">
                <td className="px-3 py-2 font-semibold text-slate-800">{row.fullName}</td>
                {SERIES.map((s) => (
                  <td
                    key={s.key}
                    className="px-3 py-2 text-right font-mono tabular-nums text-slate-700"
                  >
                    {formatFcfa(row[s.key])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
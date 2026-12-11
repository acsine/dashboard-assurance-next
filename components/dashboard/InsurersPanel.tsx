'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  insurersApi,
  tariffApi,
  insurerProductLines,
  insurerSupportsLine,
  type FeeSchedule,
  type Insurer,
  type InsurerPolicy,
  type InsurerWithFees,
  type ProductLineCode,
} from '@/lib/api/mobi-assur'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { toast } from 'sonner'
import {
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  Download,
  Check,
  Building2,
  Shield,
  Users,
  HelpCircle,
  BarChart3,
  Table2,
  FileSpreadsheet,
  Eye,
  X,
} from 'lucide-react'
import { generateInsurerTariffExcelTemplate } from '@/lib/excel/import-engine'
import { Link } from '@/i18n/navigation'
import { InsurerFeesComparisonChart } from '@/components/dashboard/InsurerFeesComparisonChart'

const ALL_PRODUCT_LINES: { code: ProductLineCode; label: string }[] = [
  { code: 'AUTO', label: 'Automobile' },
  { code: 'SANTE', label: 'Santé' },
  { code: 'VOYAGE', label: 'Voyage' },
  { code: 'AUTRE', label: 'Autre' },
]

const LINE_BADGE: Record<
  ProductLineCode,
  { label: string; className: string }
> = {
  AUTO: { label: 'Auto', className: 'bg-slate-800 text-white border-slate-800' },
  SANTE: { label: 'Santé', className: 'bg-rose-50 text-rose-800 border-rose-200' },
  VOYAGE: { label: 'Voyage', className: 'bg-sky-50 text-sky-800 border-sky-200' },
  AUTRE: { label: 'Autre', className: 'bg-violet-50 text-violet-800 border-violet-200' },
}

export function InsurerAvatar({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' }) {
  const letter = (name.trim()[0] || '?').toUpperCase()
  const box = size === 'sm' ? 'h-8 w-8 rounded-lg text-xs' : 'h-10 w-10 rounded-xl text-sm'
  return (
    <div
      className={`flex shrink-0 items-center justify-center bg-gradient-to-br from-slate-800 to-slate-600 font-bold text-white shadow-sm ${box}`}
      aria-hidden
    >
      {letter}
    </div>
  )
}

export function LineBadges({ lines }: { lines: ProductLineCode[] }) {
  return (
    <div className="flex flex-wrap gap-1">
      {lines.map((line) => {
        const badge = LINE_BADGE[line]
        return (
          <span
            key={line}
            className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${badge.className}`}
          >
            {badge.label}
          </span>
        )
      })}
    </div>
  )
}

type InsurersModal =
  | 'policy-help'
  | 'manual-pick'
  | 'compliance'
  | 'add-insurer'
  | 'fees-table'
  | 'fees-chart'

function PageModal({
  title,
  description,
  onClose,
  children,
  wide,
  className = '',
}: {
  title: string
  description?: string
  onClose: () => void
  children: React.ReactNode
  wide?: boolean
  className?: string
}) {
  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`flex max-h-[90vh] w-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl ${
          className || (wide ? 'max-w-4xl' : 'max-w-lg')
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
        <div className="custom-scrollbar overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  )
}

function ExcelTariffBar({
  insurers,
  selectedId,
  onSelect,
  onDownload,
  onImport,
  busy,
  picking,
}: {
  insurers: InsurerWithFees[]
  selectedId: string
  onSelect: (id: string) => void
  onDownload: () => void
  onImport: () => void
  busy: boolean
  picking: boolean
}) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
      <div className="flex flex-col gap-4 p-4 md:p-5 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex min-w-0 items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white">
            <FileSpreadsheet className="h-5 w-5" strokeWidth={1.75} />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900">Import des tarifs Excel</h3>
            <p className="mt-0.5 max-w-xl text-xs leading-relaxed text-slate-500">
              Téléchargez le modèle, saisissez les barèmes, puis importez le fichier{' '}
              <span className="font-semibold text-slate-700">.xlsx</span> sur un assureur AUTO.
            </p>
          </div>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <select
            value={selectedId}
            onChange={(e) => onSelect(e.target.value)}
            disabled={insurers.length === 0}
            aria-label="Assureur cible de l’import Excel"
            className="h-10 min-w-[210px] rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 outline-none focus:ring-2 focus:ring-blue-500/30 disabled:bg-slate-50 disabled:text-slate-400"
          >
            {insurers.length === 0 ? (
              <option value="">Aucun assureur AUTO</option>
            ) : (
              insurers.map((ins) => (
                <option key={ins.id} value={ins.id}>
                  {ins.name} ({ins.code})
                </option>
              ))
            )}
          </select>
          <Button
            type="button"
            variant="outline"
            className="h-10 gap-1.5"
            onClick={onDownload}
          >
            <Download className="h-4 w-4" />
            Télécharger le modèle
          </Button>
          <Button
            type="button"
            variant="default"
            className="h-10 gap-1.5"
            disabled={!selectedId || busy}
            isLoading={busy || picking}
            onClick={onImport}
          >
            <Upload className="h-4 w-4" />
            {picking ? 'Sélecteur…' : busy ? 'Import…' : 'Importer Excel'}
          </Button>
        </div>
      </div>
    </div>
  )
}

function InsurersKpiStrip({
  total,
  active,
  withFees,
  agentsMode,
  agentsQuoteReady,
  onOpenCompliance,
}: {
  total: number
  active: number
  withFees: number
  agentsMode: string
  agentsQuoteReady: boolean
  onOpenCompliance: () => void
}) {
  const cards = [
    {
      label: 'Assureurs',
      value: String(total),
      hint: `${active} actif${active !== 1 ? 's' : ''}`,
    },
    {
      label: 'Grilles AUTO',
      value: String(withFees),
      hint: 'frais importés',
    },
    {
      label: 'Devis agents',
      value: agentsMode,
      hint: 'politique tarifaire',
    },
  ]

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {cards.map((card) => (
        <div
          key={card.label}
          className="rounded-2xl border border-slate-200 bg-white px-4 py-3.5 shadow-xs"
        >
          <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
            {card.label}
          </p>
          <p className="mt-1 text-2xl font-bold tabular-nums tracking-tight text-slate-900">
            {card.value}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">{card.hint}</p>
        </div>
      ))}
      <button
        type="button"
        onClick={onOpenCompliance}
        className={`rounded-2xl border px-4 py-3.5 text-left shadow-xs transition-colors ${
          agentsQuoteReady
            ? 'border-emerald-200 bg-emerald-50/90 hover:bg-emerald-50'
            : 'border-amber-200 bg-amber-50/90 hover:bg-amber-50'
        }`}
      >
        <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500">
          Conformité
        </p>
        <div className="mt-1 flex items-center gap-2">
          <Shield
            className={`h-4 w-4 shrink-0 ${
              agentsQuoteReady ? 'text-emerald-600' : 'text-amber-600'
            }`}
          />
          <p className="text-sm font-bold text-slate-900">
            {agentsQuoteReady ? 'Prêt pour les devis' : 'À compléter'}
          </p>
        </div>
        <p className="mt-0.5 text-[11px] text-slate-500">Voir le détail</p>
      </button>
    </div>
  )
}

export function ProductLinesCheckboxes({
  value,
  onChange,
}: {
  value: ProductLineCode[]
  onChange: (next: ProductLineCode[]) => void
}) {
  const toggle = (code: ProductLineCode) => {
    if (value.includes(code)) {
      const next = value.filter((c) => c !== code)
      if (next.length === 0) {
        toast.error('Sélectionnez au moins une branche')
        return
      }
      onChange(next)
    } else {
      onChange([...value, code])
    }
  }
  return (
    <div
      className="grid grid-cols-2 gap-2 sm:grid-cols-4"
      role="group"
      aria-label="Branches d'assurance"
    >
      {ALL_PRODUCT_LINES.map((line) => {
        const checked = value.includes(line.code)
        return (
          <button
            key={line.code}
            type="button"
            aria-pressed={checked}
            onClick={() => toggle(line.code)}
            className={`flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border-2 px-2 text-[11px] font-semibold transition-colors ${
              checked
                ? 'border-blue-600 bg-blue-600 text-white shadow-xs'
                : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
            }`}
          >
            {checked ? <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={2.5} /> : null}
            <span className="truncate">{line.label}</span>
          </button>
        )
      })}
    </div>
  )
}

function generateInsurerCode(name: string): string {
  const slug = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 10)
  const rand = Math.random().toString(16).slice(2, 6).toUpperCase()
  const ts = Date.now().toString(36).toUpperCase().slice(-6)
  const base = slug || 'INS'
  return `${base}_${rand}_${ts}`.slice(0, 30)
}

export function formatMoney(n?: number | null) {
  if (n == null || Number.isNaN(Number(n))) return '—'
  return Number(n).toLocaleString('fr-FR')
}

export function formatPct(n?: number | null) {
  if (n == null || Number.isNaN(Number(n))) return '—'
  return `${(Number(n) * 100).toFixed(2)} %`
}

export const FEE_FIELDS: Array<{ key: keyof FeeSchedule; label: string; pct?: boolean }> = [
  { key: 'dr_rate', label: 'Taux DR (%)', pct: true },
  { key: 'dr_amount', label: 'DR fixe (FCFA)' },
  { key: 'ipt_amount', label: 'IPT (FCFA)' },
  { key: 'acc_amount', label: 'Accessoires (FCFA)' },
  { key: 'fc_amount', label: 'FC / ASAC (FCFA)' },
  { key: 'cr_amount', label: 'Carte rose (FCFA)' },
  { key: 'tva_rate', label: 'TVA (%)', pct: true },
  { key: 'remise_max_pct', label: 'Remise max (%)' },
  { key: 'coeff_2m', label: 'Coeff. 2 mois (%)', pct: true },
  { key: 'coeff_4m', label: 'Coeff. 4 mois (%)', pct: true },
  { key: 'coeff_6m', label: 'Coeff. 6 mois (%)', pct: true },
  { key: 'coeff_12m', label: 'Coeff. 12 mois (%)', pct: true },
]

export function InsurerFeesEditModal({
  insurer,
  fees,
  onClose,
}: {
  insurer: Insurer
  fees: FeeSchedule | null | undefined
  onClose: () => void
}) {
  const qc = useQueryClient()
  const [form, setForm] = useState<Partial<FeeSchedule>>({})

  useEffect(() => {
    setForm({})
  }, [insurer.id, fees])

  const current = { ...(fees || {}), ...form }

  const setNum = (key: keyof FeeSchedule, value: string, pct = false) => {
    const n = Number(value)
    setForm((prev) => ({
      ...prev,
      [key]: pct ? n / 100 : n,
    }))
  }

  const saveMutation = useMutation({
    mutationFn: () =>
      tariffApi.setFeeSchedule({
        ...fees,
        ...form,
        insurer_id: insurer.id,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['insurers-with-fees'] })
      qc.invalidateQueries({ queryKey: ['fee-schedule'] })
      toast.success('Frais enregistrés')
      onClose()
    },
    onError: (e: Error) => toast.error(e.message),
  })

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto scrollbar-hide rounded-2xl bg-white shadow-2xl border border-gray-100 relative z-[120]">
        <div className="p-5 border-b border-gray-50">
          <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wider">
            Modifier les tarifs — {insurer.name}
          </h3>
          <p className="text-xs text-slate-500 mt-1">{insurer.code}</p>
        </div>
        <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {FEE_FIELDS.map(({ key, label, pct }) => {
            const raw = current[key]
            const display =
              raw == null
                ? ''
                : pct
                  ? String(Number(raw) * 100)
                  : String(raw)
            return (
              <div key={String(key)} className="space-y-1">
                <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                  {label}
                </label>
                <Input
                  type="number"
                  step={pct ? '0.01' : '1'}
                  value={display}
                  onChange={(e) => setNum(key, e.target.value, pct)}
                  className="h-10 text-xs"
                />
              </div>
            )
          })}
        </div>
        <div className="p-5 pt-0 flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Annuler
          </Button>
          <Button
            type="button"
            variant="primary"
            className="text-white"
            disabled={saveMutation.isPending}
            isLoading={saveMutation.isPending}
            onClick={() => saveMutation.mutate()}
          >
            Enregistrer
          </Button>
        </div>
      </div>
    </div>
  )
}

export function InsurersPanelContent() {
  const [newInsurerCode, setNewInsurerCode] = useState('')
  const [newInsurerName, setNewInsurerName] = useState('')
  const [newInsurerLines, setNewInsurerLines] = useState<ProductLineCode[]>(['AUTO'])
  const [pickingInsurerId, setPickingInsurerId] = useState<string | null>(null)
  const [importingInsurerId, setImportingInsurerId] = useState<string | null>(null)
  const [lastImportSummary, setLastImportSummary] = useState<string | null>(null)
  const [lastImportedInsurerId, setLastImportedInsurerId] = useState<string | null>(null)
  const [editingInsurer, setEditingInsurer] = useState<InsurerWithFees | null>(null)
  const [openModal, setOpenModal] = useState<InsurersModal | null>(null)
  const [excelTargetId, setExcelTargetId] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)
  const pendingInsurerIdRef = useRef<string | null>(null)
  const queryClient = useQueryClient()

  const { data, isLoading } = useQuery({
    queryKey: ['insurers-with-fees'],
    queryFn: () => insurersApi.listWithFees(),
  })

  const insurers = useMemo(() => {
    if (data?.items && Array.isArray(data.items)) return data.items
    return [] as InsurerWithFees[]
  }, [data])

  const policy: InsurerPolicy = data?.policy || { mode: 'AUTO', selected_insurer_id: null }

  useEffect(() => {
    const autos = insurers.filter((i) => i.is_active && insurerSupportsLine(i, 'AUTO'))
    if (autos.length === 0) {
      setExcelTargetId('')
      return
    }
    setExcelTargetId((current) =>
      autos.some((i) => i.id === current) ? current : autos[0].id,
    )
  }, [insurers])

  useEffect(() => {
    const onFocus = () => {
      window.setTimeout(() => setPickingInsurerId(null), 250)
    }
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [])

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['insurers-with-fees'] })
    queryClient.invalidateQueries({ queryKey: ['insurers'] })
    queryClient.invalidateQueries({ queryKey: ['fee-schedule'] })
  }

  const createInsurerMutation = useMutation({
    mutationFn: ({
      code,
      name,
      product_lines,
    }: {
      code: string
      name: string
      product_lines: ProductLineCode[]
    }) => insurersApi.create({ code, name, product_lines, is_active: true }),
    onSuccess: () => {
      setNewInsurerCode('')
      setNewInsurerName('')
      setNewInsurerLines(['AUTO'])
      refresh()
      toast.success('Assureur créé avec succès')
    },
    onError: (err: Error) => toast.error(err.message || 'Erreur lors de la création'),
  })

  const toggleInsurerMutation = useMutation({
    mutationFn: (ins: InsurerWithFees) =>
      insurersApi.update(ins.id, {
        code: ins.code,
        name: ins.name,
        product_lines: insurerProductLines(ins),
        is_active: !ins.is_active,
      }),
    onSuccess: () => {
      refresh()
      toast.success("Statut de l'assureur mis à jour")
    },
    onError: (err: Error) => toast.error(err.message || 'Erreur lors de la mise à jour'),
  })

  const policyMutation = useMutation({
    mutationFn: (payload: InsurerPolicy) => insurersApi.setPolicy(payload),
    onSuccess: () => {
      refresh()
      toast.success('Politique tarifaire mise à jour (utilisée par les agents)')
    },
    onError: (err: Error) => toast.error(err.message || 'Erreur politique'),
  })

  const deleteInsurerMutation = useMutation({
    mutationFn: (ins: InsurerWithFees) => insurersApi.delete(ins.id),
    onSuccess: (result, ins) => {
      if (editingInsurer?.id === ins.id) setEditingInsurer(null)
      refresh()
      const d = result?.deleted
      const parts = d
        ? [
            d.fee_schedules != null ? `frais=${d.fee_schedules}` : null,
            d.rc_rates != null ? `RC=${d.rc_rates}` : null,
            d.product_line_tariffs != null ? `tarifs=${d.product_line_tariffs}` : null,
            d.policy_reset_to_auto ? 'politique → AUTO' : null,
          ].filter(Boolean)
        : []
      toast.success(
        parts.length
          ? `Assureur « ${ins.name} » supprimé (${parts.join(' · ')})`
          : `Assureur « ${ins.name} » supprimé`,
      )
    },
    onError: (err: Error) => toast.error(err.message || 'Erreur lors de la suppression'),
  })

  const confirmDeleteInsurer = (ins: InsurerWithFees) => {
    const ok = window.confirm(
      `Supprimer définitivement « ${ins.name} » (${ins.code}) ?\n\n` +
        `Effet cascade : frais, barème RC, tarifs branches, détachement des devis / prospects / contrats. ` +
        `Si c’était l’assureur agents (mode MANUEL), la politique repasse en AUTO.`,
    )
    if (ok) deleteInsurerMutation.mutate(ins)
  }

  const importTariffMutation = useMutation({
    mutationFn: ({ insurerId, file }: { insurerId: string; file: File }) =>
      insurersApi.importTariff(insurerId, file),
    onSuccess: (result, variables) => {
      const payload = (result && typeof result === 'object' ? result : {}) as Record<string, unknown>
      const created = payload.created ?? 0
      const updated = payload.updated ?? 0
      const applied = payload.applied_as_defaults === true
      const warnings = Array.isArray(payload.warnings) ? payload.warnings : []
      const sheets = Array.isArray(payload.sheets_parsed) ? payload.sheets_parsed : []
      setLastImportedInsurerId(variables.insurerId)
      setLastImportSummary(
        [
          `créées=${created}`,
          `mises à jour=${updated}`,
          sheets.length ? `feuilles=${sheets.join(',')}` : null,
          applied ? 'appliqué comme défauts agence' : null,
          warnings.length ? `alertes=${warnings.length}` : null,
        ]
          .filter(Boolean)
          .join(' · ') || 'Tarif importé',
      )
      queryClient.invalidateQueries({ queryKey: ['tariff-lines'] })
      queryClient.invalidateQueries({ queryKey: ['tariff-categories'] })
      queryClient.invalidateQueries({ queryKey: ['tariff-zones'] })
      queryClient.invalidateQueries({ queryKey: ['pricing-settings'] })
      refresh()
      toast.success(
        applied
          ? 'Tarif importé et appliqué comme paramètres par défaut'
          : 'Tarif Excel importé avec succès',
      )
      if (warnings.length > 0) toast.message(String(warnings[0]))
    },
    onError: (err: Error, variables) => {
      setLastImportedInsurerId(variables.insurerId)
      toast.error(err.message || "Erreur lors de l'import du tarif")
      setLastImportSummary(`Échec : ${err.message}`)
    },
    onSettled: () => {
      setImportingInsurerId(null)
      pendingInsurerIdRef.current = null
      if (fileInputRef.current) fileInputRef.current.value = ''
    },
  })

  const openFilePicker = async (insurerId: string) => {
    if (importTariffMutation.isPending || pickingInsurerId) return
    pendingInsurerIdRef.current = insurerId
    setPickingInsurerId(insurerId)
    setLastImportSummary(null)
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
    })
    await new Promise((r) => setTimeout(r, 80))
    fileInputRef.current?.click()
  }

  const handleFileSelected = (file: File | null) => {
    const insurerId = pendingInsurerIdRef.current
    setPickingInsurerId(null)
    if (!file || !insurerId) {
      pendingInsurerIdRef.current = null
      return
    }
    setImportingInsurerId(insurerId)
    importTariffMutation.mutate({ insurerId, file })
  }

  const handleGenerateCode = () => {
    if (!newInsurerName.trim()) {
      toast.error("Saisissez d'abord le nom")
      return
    }
    setNewInsurerCode(generateInsurerCode(newInsurerName.trim()))
  }

  const autoInsurers = insurers.filter(
    (i) => i.is_active && insurerSupportsLine(i, 'AUTO'),
  )
  const autoWithFees = autoInsurers.filter((i) => i.fees != null)
  let agentsBlockReason: string | null = null
  if (autoInsurers.length === 0) {
    agentsBlockReason =
      'créez au moins un assureur AUTO actif et importez son tarif Excel'
  } else if (policy.mode === 'MANUAL' && !policy.selected_insurer_id) {
    agentsBlockReason = 'sélectionnez l’assureur agents en mode MANUEL'
  } else if (autoWithFees.length === 0) {
    agentsBlockReason =
      'importez une grille de frais (FeeSchedule) pour au moins un assureur AUTO'
  } else if (
    policy.mode === 'MANUAL' &&
    policy.selected_insurer_id &&
    !autoWithFees.some((i) => i.id === policy.selected_insurer_id)
  ) {
    agentsBlockReason =
      'l’assureur agents n’a pas de grille de frais — importez son tarif'
  }
  const agentsQuoteReady = agentsBlockReason == null
  const activeInsurerCount = insurers.filter((i) => i.is_active).length
  const withFeesCount = insurers.filter((i) => i.is_active && i.fees).length
  const agentsModeLabel = policy.mode === 'AUTO' ? 'AUTO' : 'MANUEL'

  return (
    <div className="space-y-8">
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        className="hidden"
        onChange={(e) => handleFileSelected(e.target.files?.[0] ?? null)}
      />

      {importingInsurerId && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-900/35 backdrop-blur-sm">
          <div className="flex flex-col items-center gap-3 rounded-2xl bg-white px-8 py-6 shadow-xl">
            <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
            <p className="text-sm font-semibold text-slate-700">Import du tarif Excel…</p>
          </div>
        </div>
      )}

      {editingInsurer && (
        <InsurerFeesEditModal
          insurer={editingInsurer}
          fees={editingInsurer.fees}
          onClose={() => setEditingInsurer(null)}
        />
      )}

      {isLoading ? (
        <div className="py-8 text-center text-gray-400">
          <Loader2 className="h-6 w-6 animate-spin mx-auto text-blue-500 mb-2" />
          Chargement des assureurs...
        </div>
      ) : (
        <>
          <ExcelTariffBar
            insurers={autoInsurers}
            selectedId={excelTargetId}
            onSelect={setExcelTargetId}
            onDownload={() => {
              const target = autoInsurers.find((i) => i.id === excelTargetId)
              generateInsurerTariffExcelTemplate(
                target ? { code: target.code, name: target.name } : undefined,
              )
            }}
            onImport={() => {
              if (!excelTargetId) {
                toast.error('Choisissez d’abord un assureur AUTO')
                return
              }
              void openFilePicker(excelTargetId)
            }}
            busy={!!importingInsurerId && importingInsurerId === excelTargetId}
            picking={pickingInsurerId === excelTargetId}
          />

          {lastImportSummary ? (
            <div
              className={`rounded-xl border px-4 py-2.5 text-xs ${
                lastImportSummary.startsWith('Échec')
                  ? 'border-red-200 bg-red-50 text-red-800'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-900'
              }`}
            >
              Dernier import
              {lastImportedInsurerId
                ? ` · ${insurers.find((i) => i.id === lastImportedInsurerId)?.name ?? ''}`
                : ''}
              {' — '}
              {lastImportSummary}
            </div>
          ) : null}

          <InsurersKpiStrip
            total={insurers.length}
            active={activeInsurerCount}
            withFees={withFeesCount}
            agentsMode={agentsModeLabel}
            agentsQuoteReady={agentsQuoteReady}
            onOpenCompliance={() => setOpenModal('compliance')}
          />

          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-xs sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-slate-600">
              {policy.mode === 'MANUAL' && policy.selected_insurer ? (
                <>
                  Mode <span className="font-semibold text-slate-900">MANUEL</span> —{' '}
                  <span className="font-semibold text-blue-700">
                    {policy.selected_insurer.name}
                  </span>
                  <span className="font-mono text-xs text-slate-400">
                    {' '}
                    ({policy.selected_insurer.code})
                  </span>
                </>
              ) : (
                <>
                  Mode <span className="font-semibold text-slate-900">AUTO</span> — meilleur PTTC
                  parmi les assureurs actifs
                </>
              )}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5">
                <Button
                  type="button"
                  size="sm"
                  variant={policy.mode === 'AUTO' ? 'default' : 'ghost'}
                  className="rounded-lg text-xs font-bold"
                  onClick={() =>
                    policyMutation.mutate({ mode: 'AUTO', selected_insurer_id: null })
                  }
                >
                  AUTO
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={policy.mode === 'MANUAL' ? 'default' : 'ghost'}
                  className="rounded-lg text-xs font-bold"
                  onClick={() => {
                    const first = autoInsurers[0]
                    if (!first) {
                      toast.error('Créez d’abord un assureur AUTO actif')
                      return
                    }
                    policyMutation.mutate({
                      mode: 'MANUAL',
                      selected_insurer_id: first.id,
                    })
                  }}
                >
                  MANUEL
                </Button>
              </div>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="gap-1.5 text-xs"
                onClick={() => setOpenModal('policy-help')}
              >
                <HelpCircle className="h-3.5 w-3.5" />
                Guide
              </Button>
              {policy.mode === 'MANUAL' ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="gap-1.5 text-xs font-bold"
                  onClick={() => setOpenModal('manual-pick')}
                >
                  <Users className="h-3.5 w-3.5" />
                  Assureur agents
                </Button>
              ) : null}
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="gap-1.5 text-xs"
                onClick={() => setOpenModal('fees-chart')}
              >
                <BarChart3 className="h-3.5 w-3.5" />
                Comparatif
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="gap-1.5 text-xs"
                onClick={() => setOpenModal('fees-table')}
              >
                <Table2 className="h-3.5 w-3.5" />
                Grille frais
              </Button>
            </div>
          </div>

          {!agentsQuoteReady ? (
            <p className="text-xs font-medium text-amber-800">
              Devis agents limités —{' '}
              <button
                type="button"
                className="font-bold underline underline-offset-2"
                onClick={() => setOpenModal('compliance')}
              >
                voir la conformité
              </button>
            </p>
          ) : null}

          <section className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Compagnies partenaires</h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Frais, branches et import Excel par assureur.
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                className="w-fit gap-1.5 text-xs font-bold"
                onClick={() => setOpenModal('add-insurer')}
              >
                <Plus className="h-3.5 w-3.5" />
                Nouvel assureur
              </Button>
            </div>

          {insurers.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-white py-12 text-center">
              <Building2 className="mx-auto mb-2 h-8 w-8 text-slate-300" />
              <p className="text-sm font-semibold text-slate-600">Aucun assureur</p>
              <p className="text-xs text-slate-500">
                Utilisez le bouton « Nouvel assureur » pour commencer.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500">
                    <th className="px-4 py-3">Assureur</th>
                    <th className="px-4 py-3">Branches</th>
                    <th className="px-4 py-3">Grille AUTO</th>
                    <th className="px-4 py-3">Statut</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {insurers.map((insurer) => {
                    const lines = insurerProductLines(insurer)
                    const hasAuto = insurerSupportsLine(insurer, 'AUTO')
                    return (
                      <tr key={insurer.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <div className="flex min-w-0 items-center gap-3">
                            <InsurerAvatar name={insurer.name} size="sm" />
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-slate-900">
                                {insurer.name}
                              </p>
                              <p className="font-mono text-[11px] text-slate-400">{insurer.code}</p>
                              {insurer.is_selected_for_agents ? (
                                <span className="mt-1 inline-flex rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700">
                                  Devis agents
                                </span>
                              ) : null}
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <LineBadges lines={lines} />
                        </td>
                        <td className="px-4 py-3">
                          {insurer.fees ? (
                            <span className="inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                              Importée
                            </span>
                          ) : hasAuto ? (
                            <span className="inline-flex rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                              À importer
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                              insurer.is_active
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                : 'border-slate-200 bg-slate-50 text-slate-500'
                            }`}
                          >
                            {insurer.is_active ? 'Actif' : 'Inactif'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Button
                            asChild
                            size="sm"
                            variant="outline"
                            className="gap-1.5 text-xs font-semibold"
                          >
                            <Link href={`/dashboard/settings/insurers/${insurer.id}`}>
                              <Eye className="h-3.5 w-3.5" />
                              Détail
                            </Link>
                          </Button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}

          </section>

          {openModal === 'policy-help' ? (
            <PageModal
              title="Politique devis agents"
              description="Choisissez comment les agents calculent et proposent les primes AUTO."
              onClose={() => setOpenModal(null)}
            >
              <div className="space-y-4 text-sm leading-relaxed text-slate-600">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <p className="font-bold text-slate-900">Mode AUTO</p>
                  <p className="mt-1 text-xs">
                    Le système compare le PTTC de tous les assureurs AUTO actifs et retient
                    automatiquement la meilleure offre pour chaque devis agent.
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <p className="font-bold text-slate-900">Mode MANUEL</p>
                  <p className="mt-1 text-xs">
                    Tous les devis agents utilisent la même compagnie : ses frais, son barème RC et
                    sa grille Excel importée. Utile pour un partenariat exclusif ou une campagne
                    ciblée.
                  </p>
                </div>
              </div>
            </PageModal>
          ) : null}

          {openModal === 'manual-pick' ? (
            <PageModal
              title="Assureur des devis agents"
              description="Compagnie utilisée pour tous les devis en mode MANUEL."
              onClose={() => setOpenModal(null)}
            >
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {autoInsurers.map((ins) => (
                  <button
                    key={ins.id}
                    type="button"
                    onClick={() => {
                      policyMutation.mutate({
                        mode: 'MANUAL',
                        selected_insurer_id: ins.id,
                      })
                      setOpenModal(null)
                    }}
                    className={`rounded-xl border p-4 text-left text-xs transition-colors ${
                      policy.selected_insurer_id === ins.id
                        ? 'border-blue-500 bg-blue-50 ring-1 ring-blue-200'
                        : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <p className="font-bold text-slate-900">{ins.name}</p>
                    <p className="font-mono text-[10px] text-slate-400">{ins.code}</p>
                    {policy.selected_insurer_id === ins.id ? (
                      <span className="mt-2 inline-block text-[10px] font-bold uppercase text-blue-600">
                        Sélectionné
                      </span>
                    ) : null}
                  </button>
                ))}
              </div>
              {autoInsurers.length === 0 ? (
                <p className="text-xs text-slate-500">Aucun assureur AUTO actif.</p>
              ) : null}
            </PageModal>
          ) : null}

          {openModal === 'compliance' ? (
            <PageModal
              title="Conformité des devis agents"
              onClose={() => setOpenModal(null)}
            >
              <div className="space-y-3 text-sm">
                <p
                  className={`rounded-xl border px-4 py-3 text-xs font-semibold ${
                    agentsQuoteReady
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      : 'border-amber-200 bg-amber-50 text-amber-900'
                  }`}
                >
                  {agentsQuoteReady
                    ? 'Les agents peuvent émettre des devis AUTO avec les grilles actuelles.'
                    : `Blocage : ${agentsBlockReason}`}
                </p>
                <ul className="list-inside list-disc space-y-2 text-xs text-slate-600">
                  <li>Au moins un assureur AUTO actif</li>
                  <li>Grille de frais (FeeSchedule) importée pour cet assureur</li>
                  <li>En mode MANUEL : assureur agents explicitement sélectionné</li>
                  <li>Tarif Excel RC / catégories importé pour le barème agent</li>
                </ul>
              </div>
            </PageModal>
          ) : null}

          {openModal === 'add-insurer' ? (
            <PageModal
              title="Nouvel assureur"
              description="Créez une compagnie et définissez ses branches."
              onClose={() => setOpenModal(null)}
            >
              <form
                className="space-y-4"
                onSubmit={(e) => {
                  e.preventDefault()
                  if (!newInsurerCode.trim() || !newInsurerName.trim()) {
                    toast.error('Veuillez remplir tous les champs')
                    return
                  }
                  if (newInsurerLines.length === 0) {
                    toast.error('Sélectionnez au moins une branche')
                    return
                  }
                  createInsurerMutation.mutate(
                    {
                      code: newInsurerCode,
                      name: newInsurerName,
                      product_lines: newInsurerLines,
                    },
                    {
                      onSuccess: () => setOpenModal(null),
                    },
                  )
                }}
              >
                <Input
                  placeholder="Nom commercial"
                  value={newInsurerName}
                  onChange={(e) => setNewInsurerName(e.target.value)}
                  className="h-10 text-xs"
                />
                <div className="flex gap-1.5">
                  <Input
                    placeholder="Code interne"
                    value={newInsurerCode}
                    onChange={(e) => setNewInsurerCode(e.target.value)}
                    className="h-10 flex-1 font-mono text-xs"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-10 shrink-0 px-2"
                    onClick={handleGenerateCode}
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </Button>
                </div>
                <ProductLinesCheckboxes
                  value={newInsurerLines}
                  onChange={setNewInsurerLines}
                />
                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="ghost" onClick={() => setOpenModal(null)}>
                    Annuler
                  </Button>
                  <Button
                    type="submit"
                    disabled={createInsurerMutation.isPending}
                    isLoading={createInsurerMutation.isPending}
                  >
                    Créer
                  </Button>
                </div>
              </form>
            </PageModal>
          ) : null}

          {openModal === 'fees-chart' ? (
            <PageModal
              title="Comparatif des montants fixes"
              description="ACC, FC/ASAC et carte rose par assureur actif."
              onClose={() => setOpenModal(null)}
              wide
            >
              <InsurerFeesComparisonChart items={insurers} />
            </PageModal>
          ) : null}

          {openModal === 'fees-table' ? (
            <PageModal
              title="Grille complète des frais"
              description="Édition rapide des montants et taux par assureur."
              onClose={() => setOpenModal(null)}
              wide
            >
              <div className="overflow-x-auto rounded-xl border border-slate-100">
                <table className="w-full min-w-[640px] text-left text-[11px]">
                  <thead className="bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="py-2.5 px-3">Assureur</th>
                      <th className="py-2.5 px-2">ACC</th>
                      <th className="py-2.5 px-2">FC</th>
                      <th className="py-2.5 px-2">CR</th>
                      <th className="py-2.5 px-2">IPT</th>
                      <th className="py-2.5 px-2">DR %</th>
                      <th className="py-2.5 px-2">TVA %</th>
                      <th className="py-2.5 px-2" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {insurers.map((ins) => (
                      <tr key={ins.id} className="hover:bg-slate-50/80">
                        <td className="py-2.5 px-3">
                          <p className="font-semibold text-slate-800">{ins.name}</p>
                          <p className="font-mono text-[10px] text-slate-400">{ins.code}</p>
                        </td>
                        <td className="py-2.5 px-2 font-mono tabular-nums">
                          {formatMoney(ins.fees?.acc_amount)}
                        </td>
                        <td className="py-2.5 px-2 font-mono tabular-nums">
                          {formatMoney(ins.fees?.fc_amount)}
                        </td>
                        <td className="py-2.5 px-2 font-mono tabular-nums">
                          {formatMoney(ins.fees?.cr_amount)}
                        </td>
                        <td className="py-2.5 px-2 font-mono tabular-nums">
                          {formatMoney(ins.fees?.ipt_amount)}
                        </td>
                        <td className="py-2.5 px-2 font-mono tabular-nums">
                          {formatPct(ins.fees?.dr_rate)}
                        </td>
                        <td className="py-2.5 px-2 font-mono tabular-nums">
                          {formatPct(ins.fees?.tva_rate)}
                        </td>
                        <td className="py-2.5 px-2 text-right">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setEditingInsurer(ins)
                              setOpenModal(null)
                            }}
                          >
                            <Pencil className="h-3.5 w-3.5 text-blue-600" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </PageModal>
          ) : null}
        </>
      )}
    </div>
  )
}

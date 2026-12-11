'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import {
  insurersApi,
  insurerProductLines,
  insurerSupportsLine,
  type InsurerWithFees,
  type ProductLineCode,
} from '@/lib/api/mobi-assur'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'
import {
  ArrowLeft,
  Download,
  Loader2,
  Pencil,
  Trash2,
  Upload,
} from 'lucide-react'
import { generateInsurerTariffExcelTemplate } from '@/lib/excel/import-engine'
import Header from '@/components/dashboard/Header'
import { ConfigSection, ConfigSurface } from '@/components/dashboard/ConfigSection'
import { Breadcrumb } from '@/components/ui/breadcrumb'
import { Link, useRouter } from '@/i18n/navigation'
import {
  FEE_FIELDS,
  InsurerAvatar,
  InsurerFeesEditModal,
  LineBadges,
  ProductLinesCheckboxes,
  formatMoney,
  formatPct,
} from '@/components/dashboard/InsurersPanel'

const LIST_HREF = '/dashboard/settings?tab=insurers'

export function InsurerDetailPanel({ insurerId }: { insurerId: string }) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [editingFees, setEditingFees] = useState(false)
  const [editingLines, setEditingLines] = useState(false)
  const [linesDraft, setLinesDraft] = useState<ProductLineCode[]>(['AUTO'])
  const [pickingFile, setPickingFile] = useState(false)
  const [importing, setImporting] = useState(false)
  const [lastImportSummary, setLastImportSummary] = useState<string | null>(null)

  const { data, isLoading } = useQuery({
    queryKey: ['insurers-with-fees'],
    queryFn: () => insurersApi.listWithFees(),
  })

  const insurer: InsurerWithFees | undefined = (data?.items ?? []).find((i) => i.id === insurerId)

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['insurers-with-fees'] })
    queryClient.invalidateQueries({ queryKey: ['insurers'] })
    queryClient.invalidateQueries({ queryKey: ['fee-schedule'] })
  }

  const toggleMutation = useMutation({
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

  const updateLinesMutation = useMutation({
    mutationFn: (product_lines: ProductLineCode[]) => {
      if (!insurer) throw new Error('Assureur introuvable')
      return insurersApi.update(insurer.id, {
        code: insurer.code,
        name: insurer.name,
        product_lines,
        is_active: insurer.is_active,
      })
    },
    onSuccess: () => {
      setEditingLines(false)
      refresh()
      toast.success('Branches mises à jour')
    },
    onError: (err: Error) => toast.error(err.message || 'Erreur branches'),
  })

  const deleteMutation = useMutation({
    mutationFn: (ins: InsurerWithFees) => insurersApi.delete(ins.id),
    onSuccess: (_result, ins) => {
      refresh()
      toast.success(`Assureur « ${ins.name} » supprimé`)
      router.push(LIST_HREF)
    },
    onError: (err: Error) => toast.error(err.message || 'Erreur lors de la suppression'),
  })

  const importTariffMutation = useMutation({
    mutationFn: (file: File) => insurersApi.importTariff(insurerId, file),
    onSuccess: (result) => {
      const payload = (result && typeof result === 'object' ? result : {}) as Record<string, unknown>
      const created = payload.created ?? 0
      const updated = payload.updated ?? 0
      const applied = payload.applied_as_defaults === true
      const warnings = Array.isArray(payload.warnings) ? payload.warnings : []
      const sheets = Array.isArray(payload.sheets_parsed) ? payload.sheets_parsed : []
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
    onError: (err: Error) => {
      toast.error(err.message || "Erreur lors de l'import du tarif")
      setLastImportSummary(`Échec : ${err.message}`)
    },
    onSettled: () => {
      setImporting(false)
      setPickingFile(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    },
  })

  const openFilePicker = async () => {
    if (importTariffMutation.isPending || pickingFile) return
    setPickingFile(true)
    setLastImportSummary(null)
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
    })
    await new Promise((r) => setTimeout(r, 80))
    fileInputRef.current?.click()
  }

  const handleFileSelected = (file: File | null) => {
    setPickingFile(false)
    if (!file) return
    setImporting(true)
    importTariffMutation.mutate(file)
  }

  const confirmDelete = (ins: InsurerWithFees) => {
    const ok = window.confirm(
      `Supprimer définitivement « ${ins.name} » (${ins.code}) ?\n\n` +
        `Effet cascade : frais, barème RC, tarifs branches, détachement des devis / prospects / contrats.`,
    )
    if (ok) deleteMutation.mutate(ins)
  }

  if (isLoading) {
    return (
      <div className="flex min-h-0 h-full flex-col bg-slate-50/70">
        <Header title="Assureur" subtitle="Chargement…" />
        <div className="flex flex-1 items-center justify-center p-16">
          <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
        </div>
      </div>
    )
  }

  if (!insurer) {
    return (
      <div className="flex min-h-0 h-full flex-col bg-slate-50/70">
        <Header title="Assureur" subtitle="Introuvable" />
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-16 text-center">
          <p className="text-sm font-semibold text-slate-700">Cet assureur n’existe pas.</p>
          <Button asChild variant="outline" size="sm">
            <Link href={LIST_HREF}>Retour à la liste</Link>
          </Button>
        </div>
      </div>
    )
  }

  const lines = insurerProductLines(insurer)
  const hasAuto = insurerSupportsLine(insurer, 'AUTO')
  const hasOtherBranches = lines.some((l) => l !== 'AUTO')
  const displayedLines = editingLines ? linesDraft : lines

  return (
    <div className="flex min-h-0 h-full flex-col bg-slate-50/70">
      <Header title={insurer.name} subtitle={insurer.code} />

      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        className="hidden"
        onChange={(e) => handleFileSelected(e.target.files?.[0] ?? null)}
      />

      {importing ? (
        <div className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-900/35 backdrop-blur-sm">
          <div className="flex flex-col items-center gap-3 rounded-2xl bg-white px-8 py-6 shadow-xl">
            <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
            <p className="text-sm font-semibold text-slate-700">Import du tarif Excel…</p>
          </div>
        </div>
      ) : null}

      {editingFees ? (
        <InsurerFeesEditModal
          insurer={insurer}
          fees={insurer.fees}
          onClose={() => setEditingFees(false)}
        />
      ) : null}

      <div className="flex-1 overflow-y-auto px-5 py-6 md:px-8 md:py-8">
        <ConfigSection
          eyebrow="Configuration"
          title={insurer.name}
          description={`Fiche compagnie ${insurer.code} — branches, grille AUTO et actions.`}
          actions={
            <Button asChild variant="outline" size="sm" className="gap-1.5">
              <Link href={LIST_HREF}>
                <ArrowLeft className="h-3.5 w-3.5" />
                Retour à la liste
              </Link>
            </Button>
          }
        >
          <Breadcrumb
            className="mb-1"
            items={[
              { label: 'Configuration', href: LIST_HREF },
              { label: 'Assureurs', href: LIST_HREF },
              { label: insurer.name },
            ]}
          />

          <ConfigSurface>
            <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex min-w-0 gap-3">
                <InsurerAvatar name={insurer.name} />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900">{insurer.name}</h3>
                    {insurer.is_selected_for_agents ? (
                      <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700">
                        Devis agents
                      </span>
                    ) : null}
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                        insurer.is_active
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'border-slate-200 bg-slate-50 text-slate-500'
                      }`}
                    >
                      {insurer.is_active ? 'Actif' : 'Inactif'}
                    </span>
                  </div>
                  <p className="mt-0.5 font-mono text-[11px] text-slate-400">{insurer.code}</p>
                  <div className="mt-2">
                    <LineBadges lines={displayedLines} />
                  </div>
                </div>
              </div>
            </div>
          </ConfigSurface>

          <ConfigSurface>
            <h3 className="mb-4 text-sm font-bold text-slate-900">Grille de frais AUTO</h3>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2.5">
                <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Statut grille
                </dt>
                <dd className="mt-1 text-sm font-semibold text-slate-800">
                  {insurer.fees ? 'Importée' : hasAuto ? 'À importer' : 'AUTO non couverte'}
                </dd>
              </div>
              {FEE_FIELDS.map(({ key, label, pct }) => (
                <div
                  key={String(key)}
                  className="rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2.5"
                >
                  <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {label}
                  </dt>
                  <dd className="mt-1 font-mono text-sm tabular-nums text-slate-800">
                    {pct
                      ? formatPct(insurer.fees ? Number(insurer.fees[key]) : null)
                      : formatMoney(insurer.fees ? Number(insurer.fees[key]) : null)}
                  </dd>
                </div>
              ))}
            </dl>
          </ConfigSurface>

          {hasOtherBranches && !editingLines ? (
            <p className="text-xs text-slate-500">
              Tarifs hors automobile : configurez les grilles dans{' '}
              <span className="font-semibold text-slate-700">Santé / Voyage</span>.
            </p>
          ) : null}

          {lastImportSummary ? (
            <div
              className={`rounded-xl border px-4 py-2.5 text-xs ${
                lastImportSummary.startsWith('Échec')
                  ? 'border-red-200 bg-red-50 text-red-800'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-900'
              }`}
            >
              Dernier import — {lastImportSummary}
            </div>
          ) : null}

          {editingLines ? (
            <ConfigSurface className="border-blue-200 bg-blue-50/30">
              <p className="mb-3 text-[10px] font-bold uppercase tracking-wider text-blue-800">
                Branches couvertes par cet assureur
              </p>
              <ProductLinesCheckboxes value={linesDraft} onChange={setLinesDraft} />
              <div className="mt-4 flex flex-wrap gap-2 border-t border-blue-200/60 pt-3">
                <Button
                  type="button"
                  size="sm"
                  disabled={updateLinesMutation.isPending}
                  isLoading={updateLinesMutation.isPending}
                  onClick={() => updateLinesMutation.mutate(linesDraft)}
                >
                  Enregistrer les branches
                </Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => setEditingLines(false)}>
                  Annuler
                </Button>
              </div>
            </ConfigSurface>
          ) : null}

          <div className="flex flex-wrap items-center gap-2">
            {hasAuto ? (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="default"
                  isLoading={pickingFile || importing}
                  disabled={pickingFile || importing || importTariffMutation.isPending}
                  onClick={() => void openFilePicker()}
                >
                  <Upload className="mr-1 h-3.5 w-3.5" />
                  {pickingFile ? 'Sélecteur…' : importing ? 'Import…' : 'Importer Excel'}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    generateInsurerTariffExcelTemplate({
                      code: insurer.code,
                      name: insurer.name,
                    })
                  }
                >
                  <Download className="mr-1 h-3.5 w-3.5" /> Modèle
                </Button>
              </>
            ) : null}
            <Button type="button" size="sm" variant="outline" onClick={() => setEditingFees(true)}>
              <Pencil className="mr-1 h-3.5 w-3.5" /> Frais
            </Button>
            <Button
              type="button"
              size="sm"
              variant={editingLines ? 'default' : 'outline'}
              onClick={() => {
                if (editingLines) {
                  setEditingLines(false)
                  return
                }
                setLinesDraft(lines)
                setEditingLines(true)
              }}
            >
              Branches
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => toggleMutation.mutate(insurer)}
            >
              {insurer.is_active ? 'Désactiver' : 'Activer'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="ml-auto text-red-600 hover:bg-red-50 hover:text-red-700"
              disabled={deleteMutation.isPending}
              isLoading={deleteMutation.isPending}
              onClick={() => confirmDelete(insurer)}
            >
              <Trash2 className="mr-1 h-3.5 w-3.5" /> Supprimer
            </Button>
          </div>
        </ConfigSection>
      </div>
    </div>
  )
}

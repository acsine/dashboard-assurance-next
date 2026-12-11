'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import {
  insurersApi,
  tariffApi,
  insurerSupportsLine,
  type CirculationZone,
  type ContractDuration,
  type FeeSchedule,
  type Insurer,
  type RcRate,
  type VehicleCategory,
  type VignetteDimension,
  type VignetteRate,
} from '@/lib/api/mobi-assur'
import { useAuthStore } from '@/lib/stores/auth-store'
import { Button } from '@/components/ui/button'
import SearchableSelect from '@/components/ui/searchable-select'
import { Input } from '@/components/ui/input'
import { toast } from 'sonner'
import { Loader2, Plus, Save, Trash2, RefreshCw, Pencil, Download, FileSpreadsheet, PowerOff, RotateCcw } from 'lucide-react'
import ExcelImportModal from '@/components/excel/ExcelImportModal'
import { generateExcelTemplate, generateInsurerTariffExcelTemplate } from '@/lib/excel/import-engine'
import { ConfigFormModal, ConfigListHeader } from '@/components/dashboard/ConfigSection'

const FUEL_OPTIONS = ['ESSENCE', 'DIESEL', 'ELECTRIQUE', 'HYBRIDE']

const VIGNETTE_DIMENSION_OPTIONS: { key: VignetteDimension; label: string }[] = [
  { key: 'category', label: 'Catégorie véhicule' },
  { key: 'zone', label: 'Zone de circulation' },
  { key: 'fuel', label: 'Énergie / carburant' },
  { key: 'power', label: 'Puissance (intervalle CV)' },
  { key: 'trailer', label: 'Remorque' },
  { key: 'duration', label: 'Durée du contrat' },
]

/** Zones CIMA standards — codes canoniques alignés backend (ZONE_A|B|C). */
const CIMA_ZONES = [
  {
    code: 'ZONE_A',
    short: 'A',
    name: 'ZONE_A',
    description: 'Zone urbaine / tarif de référence CIMA',
  },
  {
    code: 'ZONE_B',
    short: 'B',
    name: 'ZONE_B',
    description: 'Zone intermédiaire CIMA',
  },
  {
    code: 'ZONE_C',
    short: 'C',
    name: 'ZONE_C',
    description: 'Zone périphérique / intérieure CIMA',
  },
] as const

function zoneMatchesCode(zoneName: string, code: string) {
  const n = (zoneName || '').trim().toUpperCase()
  const short = code.replace('ZONE_', '')
  return (
    n === code ||
    n === `ZONE ${short}` ||
    n === `ZONE-${short}` ||
    n === short ||
    n.startsWith(`ZONE ${short} `) ||
    n.startsWith(`${code} `)
  )
}

function FieldLabel({ children }: { children: React.ReactNode }) {
  return (
    <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
      {children}
    </label>
  )
}

function ActiveBadge({ active }: { active: boolean }) {
  return (
    <span
      className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold ${
        active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
      }`}
    >
      {active ? 'Actif' : 'Inactif'}
    </span>
  )
}

export function CategoriesPanel() {
  const qc = useQueryClient()
  const [addOpen, setAddOpen] = useState(false)
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editCode, setEditCode] = useState('')
  const [editName, setEditName] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [editActive, setEditActive] = useState(true)

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ['tariff-categories'],
    queryFn: () => tariffApi.listCategories(),
  })

  const createMutation = useMutation({
    mutationFn: () =>
      tariffApi.createCategory({
        code: code.trim().toUpperCase(),
        name: name.trim(),
        description: description.trim() || undefined,
        is_active: true,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tariff-categories'] })
      setCode('')
      setName('')
      setDescription('')
      setAddOpen(false)
      toast.success('Catégorie créée')
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const updateMutation = useMutation({
    mutationFn: () =>
      tariffApi.updateCategory(editingId!, {
        code: editCode.trim().toUpperCase(),
        name: editName.trim(),
        description: editDescription.trim() || null,
        is_active: editActive,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tariff-categories'] })
      setEditingId(null)
      toast.success('Catégorie mise à jour')
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => tariffApi.deleteCategory(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tariff-categories'] })
      toast.success('Catégorie désactivée')
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const startEdit = (c: VehicleCategory) => {
    setEditingId(c.id)
    setEditCode(c.code)
    setEditName(c.name)
    setEditDescription(c.description || '')
    setEditActive(c.is_active)
  }

  const list = Array.isArray(rows) ? rows : []
  const editingCategory = editingId ? list.find((c) => c.id === editingId) : undefined

  const closeAdd = () => {
    setAddOpen(false)
    setCode('')
    setName('')
    setDescription('')
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-slate-500">
          {list.length} catégorie{list.length !== 1 ? 's' : ''} CIMA
        </p>
        <Button
          type="button"
          size="sm"
          className="gap-1.5 text-xs font-bold"
          onClick={() => setAddOpen(true)}
        >
          <Plus className="h-3.5 w-3.5" />
          Ajouter
        </Button>
      </div>

      {isLoading ? (
        <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
      ) : list.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center">
          <p className="text-sm font-semibold text-slate-600">Aucune catégorie</p>
          <p className="mt-1 text-xs text-slate-500">Cliquez sur Ajouter pour en créer une.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {list.map((c: VehicleCategory) => (
            <div
              key={c.id}
              className="flex items-start gap-3 rounded-xl border border-slate-100 px-3 py-2.5"
            >
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-slate-900">
                  {c.code} — {c.name}
                </p>
                {c.description ? (
                  <p className="mt-0.5 text-[11px] text-slate-500">{c.description}</p>
                ) : null}
              </div>
              <ActiveBadge active={c.is_active} />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => startEdit(c)}
                title="Modifier"
              >
                <Pencil className="h-3.5 w-3.5 text-blue-600" />
              </Button>
              {c.is_active ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => deleteMutation.mutate(c.id)}
                  disabled={deleteMutation.isPending}
                  title="Désactiver"
                >
                  <Trash2 className="h-3.5 w-3.5 text-red-500" />
                </Button>
              ) : null}
            </div>
          ))}
        </div>
      )}

      {addOpen ? (
        <ConfigFormModal
          title="Nouvelle catégorie"
          description="Code CIMA, nom commercial et description optionnelle."
          onClose={closeAdd}
        >
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault()
              if (!code.trim() || !name.trim()) {
                toast.error('Code et nom requis')
                return
              }
              createMutation.mutate()
            }}
          >
            <div className="space-y-1.5">
              <FieldLabel>Code</FieldLabel>
              <Input
                placeholder="ex: CAT1"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="h-10 text-sm"
                autoFocus
              />
            </div>
            <div className="space-y-1.5">
              <FieldLabel>Nom</FieldLabel>
              <Input
                placeholder="ex: Promenade et affaires"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="h-10 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <FieldLabel>Description</FieldLabel>
              <Input
                placeholder="Optionnel"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="h-10 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="ghost" onClick={closeAdd}>
                Annuler
              </Button>
              <Button type="submit" disabled={createMutation.isPending} isLoading={createMutation.isPending}>
                Créer
              </Button>
            </div>
          </form>
        </ConfigFormModal>
      ) : null}

      {editingCategory ? (
        <ConfigFormModal
          title={`Modifier ${editingCategory.code}`}
          description={editingCategory.name}
          onClose={() => setEditingId(null)}
        >
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault()
              if (!editCode.trim() || !editName.trim()) {
                toast.error('Code et nom requis')
                return
              }
              updateMutation.mutate()
            }}
          >
            <div className="space-y-1.5">
              <FieldLabel>Code</FieldLabel>
              <Input
                value={editCode}
                onChange={(e) => setEditCode(e.target.value)}
                className="h-10 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <FieldLabel>Nom</FieldLabel>
              <Input
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="h-10 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <FieldLabel>Description</FieldLabel>
              <Input
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                className="h-10 text-sm"
              />
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={editActive}
                onChange={(e) => setEditActive(e.target.checked)}
              />
              Catégorie active
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="ghost" onClick={() => setEditingId(null)}>
                Annuler
              </Button>
              <Button type="submit" disabled={updateMutation.isPending} isLoading={updateMutation.isPending}>
                Enregistrer
              </Button>
            </div>
          </form>
        </ConfigFormModal>
      ) : null}
    </div>
  )
}

export function ZonesPanel() {
  const qc = useQueryClient()
  const [addOpen, setAddOpen] = useState(false)
  const [customName, setCustomName] = useState('')

  const { data: zones = [], isLoading } = useQuery({
    queryKey: ['tariff-zones'],
    queryFn: () => tariffApi.listZones(),
  })

  const list = Array.isArray(zones) ? zones : []

  const findZone = (code: string) => list.find((z) => zoneMatchesCode(z.name, code))

  const createMutation = useMutation({
    mutationFn: (payload: { name: string; cities: string[] }) =>
      tariffApi.createZone({
        name: payload.name,
        cities: payload.cities,
        is_active: true,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tariff-zones'] })
      setCustomName('')
      setAddOpen(false)
      toast.success('Zone créée')
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => tariffApi.deleteZone(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tariff-zones'] })
      toast.success('Zone désactivée')
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const ensureAllMutation = useMutation({
    mutationFn: async () => {
      const current = await tariffApi.listZones()
      const currentList = Array.isArray(current) ? current : []
      const hasCode = (code: string) => currentList.some((z) => zoneMatchesCode(z.name, code))
      const created: string[] = []
      for (const z of CIMA_ZONES) {
        if (!hasCode(z.code)) {
          await tariffApi.createZone({
            name: z.name,
            cities: [],
            is_active: true,
          })
          created.push(z.short)
        }
      }
      return created
    },
    onSuccess: (created) => {
      qc.invalidateQueries({ queryKey: ['tariff-zones'] })
      setAddOpen(false)
      if (created.length === 0) toast.success('Les zones A, B et C sont déjà présentes')
      else toast.success(`Zones créées : ${created.join(', ')}`)
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const missingCima = CIMA_ZONES.filter((def) => !findZone(def.code))
  const otherZones = list.filter((z) => {
    const n = (z.name || '').toUpperCase()
    return !['A', 'B', 'C', 'ZONE A', 'ZONE B', 'ZONE C', 'ZONE-A', 'ZONE-B', 'ZONE-C', 'ZONE_A', 'ZONE_B', 'ZONE_C'].some(
      (k) => n === k || n.startsWith(`${k} `),
    )
  })

  const closeAdd = () => {
    setAddOpen(false)
    setCustomName('')
  }

  return (
    <div className="space-y-4">
      <ConfigListHeader
        countLabel={`${list.filter((z) => z.is_active).length} zone${list.filter((z) => z.is_active).length !== 1 ? 's' : ''} active${list.filter((z) => z.is_active).length !== 1 ? 's' : ''}`}
        onAdd={() => setAddOpen(true)}
      />

      <p className="text-xs leading-relaxed text-slate-500">
        Le barème automobile utilise uniquement <strong>3 zones</strong> : A, B et C. La tarification
        vient des fichiers Excel assureurs.
      </p>

      {isLoading ? (
        <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {CIMA_ZONES.map((def) => {
            const existing = findZone(def.code)
            return (
              <div
                key={def.code}
                className="space-y-3 rounded-xl border border-slate-100 bg-white p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-lg font-extrabold text-slate-900">Zone {def.short}</p>
                    <p className="mt-1 text-[11px] leading-snug text-slate-500">{def.description}</p>
                  </div>
                  {existing ? (
                    <ActiveBadge active={existing.is_active} />
                  ) : (
                    <span className="inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                      Absente
                    </span>
                  )}
                </div>
                {existing?.is_active ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="w-full"
                    onClick={() => deleteMutation.mutate(existing.id)}
                    disabled={deleteMutation.isPending}
                  >
                    <Trash2 className="mr-1 h-3.5 w-3.5 text-red-500" />
                    Désactiver
                  </Button>
                ) : null}
              </div>
            )
          })}
        </div>
      )}

      {otherZones.length > 0 ? (
        <div className="space-y-2 border-t border-slate-100 pt-4">
          <p className="text-[10px] font-bold uppercase text-slate-400">Autres zones (héritées)</p>
          {otherZones.map((z: CirculationZone) => (
            <div
              key={z.id}
              className="flex items-center gap-2 rounded-xl border border-slate-100 px-3 py-2"
            >
              <p className="flex-1 text-xs font-semibold">{z.name}</p>
              <ActiveBadge active={z.is_active} />
              {z.is_active ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => deleteMutation.mutate(z.id)}
                >
                  <Trash2 className="h-3.5 w-3.5 text-red-500" />
                </Button>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}

      {addOpen ? (
        <ConfigFormModal
          title="Ajouter une zone"
          description="Créez les zones CIMA manquantes ou une zone personnalisée."
          onClose={closeAdd}
        >
          <div className="space-y-4">
            {missingCima.length > 0 ? (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-700">
                  Zones CIMA absentes : {missingCima.map((z) => z.short).join(', ')}
                </p>
                <div className="flex flex-wrap gap-2">
                  {missingCima.map((def) => (
                    <Button
                      key={def.code}
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={createMutation.isPending}
                      onClick={() => createMutation.mutate({ name: def.name, cities: [] })}
                    >
                      Zone {def.short}
                    </Button>
                  ))}
                </div>
                <Button
                  type="button"
                  size="sm"
                  disabled={ensureAllMutation.isPending}
                  isLoading={ensureAllMutation.isPending}
                  onClick={() => ensureAllMutation.mutate()}
                >
                  Créer toutes les manquantes
                </Button>
              </div>
            ) : (
              <p className="rounded-xl border border-emerald-100 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                Les zones A, B et C sont déjà présentes.
              </p>
            )}

            <form
              className="space-y-3 border-t border-slate-100 pt-4"
              onSubmit={(e) => {
                e.preventDefault()
                if (!customName.trim()) {
                  toast.error('Saisissez un nom de zone')
                  return
                }
                createMutation.mutate({ name: customName.trim(), cities: [] })
              }}
            >
              <FieldLabel>Zone personnalisée</FieldLabel>
              <Input
                placeholder="Nom de la zone"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                className="h-10 text-sm"
              />
              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={closeAdd}>
                  Fermer
                </Button>
                <Button type="submit" disabled={createMutation.isPending} isLoading={createMutation.isPending}>
                  Créer
                </Button>
              </div>
            </form>
          </div>
        </ConfigFormModal>
      ) : null}
    </div>
  )
}

export function DurationsPanel() {
  const qc = useQueryClient()
  const [addOpen, setAddOpen] = useState(false)
  const [label, setLabel] = useState('')
  const [months, setMonths] = useState('12')

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ['tariff-durations'],
    queryFn: () => tariffApi.listDurations(),
  })

  const createMutation = useMutation({
    mutationFn: () =>
      tariffApi.createDuration({
        label: label.trim(),
        months: Number(months),
        is_active: true,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tariff-durations'] })
      setLabel('')
      setMonths('12')
      setAddOpen(false)
      toast.success('Durée créée')
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => tariffApi.deleteDuration(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tariff-durations'] })
      toast.success('Durée désactivée')
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const list = Array.isArray(rows) ? rows : []

  const closeAdd = () => {
    setAddOpen(false)
    setLabel('')
    setMonths('12')
  }

  return (
    <div className="space-y-4">
      <ConfigListHeader
        countLabel={`${list.length} durée${list.length !== 1 ? 's' : ''} de contrat`}
        onAdd={() => setAddOpen(true)}
      />

      {isLoading ? (
        <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
      ) : list.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center">
          <p className="text-sm font-semibold text-slate-600">Aucune durée</p>
          <p className="mt-1 text-xs text-slate-500">Cliquez sur Ajouter pour en créer une.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {list.map((d: ContractDuration) => (
            <div
              key={d.id}
              className="flex items-center gap-2 rounded-xl border border-slate-100 px-3 py-2.5"
            >
              <span className="flex-1 text-xs font-semibold text-slate-900">
                {d.label} ({d.months} mois)
              </span>
              <ActiveBadge active={d.is_active} />
              {d.is_active ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => deleteMutation.mutate(d.id)}
                >
                  <Trash2 className="h-3.5 w-3.5 text-red-500" />
                </Button>
              ) : null}
            </div>
          ))}
        </div>
      )}

      {addOpen ? (
        <ConfigFormModal
          title="Nouvelle durée"
          description="Libellé affiché aux agents et nombre de mois."
          onClose={closeAdd}
        >
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault()
              if (!label.trim() || !months) {
                toast.error('Libellé et durée requis')
                return
              }
              createMutation.mutate()
            }}
          >
            <div className="space-y-1.5">
              <FieldLabel>Libellé</FieldLabel>
              <Input
                placeholder="ex: 12 mois"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                className="h-10 text-sm"
                autoFocus
              />
            </div>
            <div className="space-y-1.5">
              <FieldLabel>Nombre de mois</FieldLabel>
              <Input
                type="number"
                min="1"
                placeholder="12"
                value={months}
                onChange={(e) => setMonths(e.target.value)}
                className="h-10 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="ghost" onClick={closeAdd}>
                Annuler
              </Button>
              <Button type="submit" disabled={createMutation.isPending} isLoading={createMutation.isPending}>
                Créer
              </Button>
            </div>
          </form>
        </ConfigFormModal>
      ) : null}
    </div>
  )
}

export function RcTariffPanel() {
  const qc = useQueryClient()
  const [insurerId, setInsurerId] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [zoneId, setZoneId] = useState('')
  const [fuel, setFuel] = useState('ESSENCE')
  const [powerMin, setPowerMin] = useState('1')
  const [powerMax, setPowerMax] = useState('99')
  const [trailer, setTrailer] = useState(false)
  const [rcAmount, setRcAmount] = useState('')
  const [isImportModalOpen, setIsImportModalOpen] = useState(false)
  const [addOpen, setAddOpen] = useState(false)

  const { data: insurers = [] } = useQuery({
    queryKey: ['insurers'],
    queryFn: () => insurersApi.list(),
  })
  const autoInsurers = (Array.isArray(insurers) ? insurers : []).filter(
    (i) => i.is_active && insurerSupportsLine(i, 'AUTO'),
  )

  const { data: lines = [], isLoading } = useQuery({
    queryKey: ['tariff-lines', insurerId],
    queryFn: () => tariffApi.listTariffLines(insurerId),
    enabled: !!insurerId,
  })

  const { data: categories = [] } = useQuery({
    queryKey: ['tariff-categories'],
    queryFn: () => tariffApi.listCategories(),
  })

  const { data: zones = [] } = useQuery({
    queryKey: ['tariff-zones'],
    queryFn: () => tariffApi.listZones(),
  })

  const catList = Array.isArray(categories) ? categories : []
  const zoneList = Array.isArray(zones) ? zones : []

  const resolveCategory = (id: string) => {
    const cat = catList.find((c) => c.id === id)
    if (!cat) return { code: id.slice(0, 8), name: 'Catégorie inconnue' }
    return { code: cat.code, name: cat.name }
  }

  const resolveZone = (id?: string | null) => {
    if (!id) return { name: 'Toutes zones', regions: 'Toutes les régions' }
    const zone = zoneList.find((z) => z.id === id)
    if (!zone) return { name: id.slice(0, 8), regions: '—' }
    const regions = (zone.cities || []).length > 0 ? zone.cities.join(', ') : 'Aucune région'
    return { name: zone.name, regions }
  }

  const createMutation = useMutation({
    mutationFn: () =>
      tariffApi.createTariffLine({
        insurer_id: insurerId,
        category_id: categoryId,
        zone_id: zoneId || undefined,
        fuel,
        power_min: Number(powerMin),
        power_max: Number(powerMax),
        trailer,
        rc_amount: Number(rcAmount),
        is_active: true,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tariff-lines', insurerId] })
      setRcAmount('')
      setAddOpen(false)
      toast.success('Ligne RC créée')
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => tariffApi.deleteTariffLine(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tariff-lines', insurerId] })
      toast.success('Ligne RC désactivée')
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const list = Array.isArray(lines) ? lines : []
  const selectedCategory = categoryId ? resolveCategory(categoryId) : null
  const selectedZone = resolveZone(zoneId || null)
  const selectedInsurer = autoInsurers.find((i) => i.id === insurerId)

  return (
    <>
      <div className="space-y-5 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs md:p-6">
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => generateInsurerTariffExcelTemplate(selectedInsurer ? { code: selectedInsurer.code, name: selectedInsurer.name } : undefined)}
              className="gap-1.5 text-xs font-semibold"
            >
              <Download className="h-3.5 w-3.5" />
              {selectedInsurer ? `Modèle ${selectedInsurer.code}` : 'Modèle Excel'}
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => setIsImportModalOpen(true)}
              className="gap-1.5 text-xs font-semibold"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Importer
            </Button>
          </div>
          <div className="rounded-xl border border-blue-100 bg-blue-50/50 p-4 space-y-2">
            <FieldLabel>Assureur (obligatoire)</FieldLabel>
            <div className="max-w-md">
              <SearchableSelect
                value={insurerId}
                onChange={(val) => setInsurerId(val)}
                placeholder="Choisir un assureur auto..."
                options={autoInsurers.map((i) => ({
                  value: i.id,
                  label: `${i.code} — ${i.name}`,
                }))}
              />
            </div>
            <p className="text-[11px] text-slate-500">
              Les tarifs RC sont stockés par assureur. Importez un Excel ou saisissez manuellement.
            </p>
          </div>

          {!insurerId ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-400">
              Sélectionnez un assureur pour voir et modifier son barème RC.
            </div>
          ) : (
            <div className="space-y-4">
              <ConfigListHeader
                countLabel={`${list.length} ligne${list.length !== 1 ? 's' : ''} RC`}
                onAdd={() => setAddOpen(true)}
                addLabel="Ajouter une ligne"
              />
              {isLoading ? (
                <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
              ) : list.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-400">
                  Aucune ligne tarifaire. Importez un Excel ou cliquez sur Ajouter.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-100">
                  <table className="w-full text-left text-[11px]">
                    <thead className="bg-slate-50">
                      <tr className="text-slate-500 uppercase">
                        <th className="py-3 px-3">Catégorie (nom)</th>
                        <th className="py-3 px-3">Zone / région</th>
                        <th className="py-3 px-3">Carburant</th>
                        <th className="py-3 px-3">Puissance CV</th>
                        <th className="py-3 px-3">Remorque</th>
                        <th className="py-3 px-3">RC annuel</th>
                        <th className="py-3 px-3" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                      {list.map((r: RcRate) => {
                        const cat = resolveCategory(r.category_id)
                        const zone = resolveZone(r.zone_id)
                        return (
                          <tr key={r.id} className="align-top">
                            <td className="py-3 px-3">
                              <p className="font-bold text-slate-900">{cat.name}</p>
                              <p className="mt-0.5 text-[10px] text-slate-400">{cat.code}</p>
                            </td>
                            <td className="py-3 px-3">
                              <p className="font-semibold text-slate-800">{zone.name}</p>
                              <p className="mt-0.5 max-w-[180px] text-[10px] text-slate-500">
                                {zone.regions}
                              </p>
                            </td>
                            <td className="py-3 px-3 font-medium">{r.fuel}</td>
                            <td className="py-3 px-3">
                              {r.power_min} – {r.power_max} CV
                            </td>
                            <td className="py-3 px-3">{r.trailer ? 'Oui' : 'Non'}</td>
                            <td className="py-3 px-3 font-mono font-semibold text-blue-700">
                              {Number(r.rc_amount).toLocaleString('fr-FR')} F
                            </td>
                            <td className="py-3 px-3 text-right">
                              {r.is_active ? (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => deleteMutation.mutate(r.id)}
                                >
                                  <Trash2 className="h-3.5 w-3.5 text-red-500" />
                                </Button>
                              ) : null}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
    </div>

    {addOpen && insurerId ? (
      <ConfigFormModal
        wide
        title="Nouvelle ligne RC"
        description={`${selectedInsurer?.name ?? 'Assureur'} — catégorie, zone et prime annuelle.`}
        onClose={() => setAddOpen(false)}
      >
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault()
            if (!categoryId) {
              toast.error('Choisissez une catégorie (nom)')
              return
            }
            if (!rcAmount || Number(rcAmount) <= 0) {
              toast.error('Saisissez la prime RC annuelle en FCFA (ex. 58473)')
              return
            }
            if (!powerMin || !powerMax) {
              toast.error('Indiquez la puissance min et max en CV')
              return
            }
            if (Number(powerMin) > Number(powerMax)) {
              toast.error('La puissance min ne peut pas dépasser la puissance max')
              return
            }
            createMutation.mutate()
          }}
        >
          <p className="text-[11px] leading-relaxed text-slate-500">
            Puissance min/max en CV (ex. 1 à 7). Prime RC annuelle en FCFA pour 12 mois. Cochez
            remorque seulement si la ligne s’y applique.
          </p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <FieldLabel>Catégorie véhicule</FieldLabel>
              <SearchableSelect
                value={categoryId}
                onChange={(val) => setCategoryId(val)}
                placeholder="Choisir une catégorie..."
                options={catList.filter((c) => c.is_active).map((c) => ({
                  value: c.id,
                  label: `${c.code} — ${c.name}`,
                }))}
              />
            </div>
            <div className="space-y-1.5">
              <FieldLabel>Zone / région</FieldLabel>
              <SearchableSelect
                value={zoneId}
                onChange={(val) => setZoneId(val)}
                placeholder="Toutes zones"
                options={[
                  { value: '', label: 'Toutes zones' },
                  ...zoneList.filter((z) => z.is_active).map((z) => ({
                    value: z.id,
                    label: `${z.name}${(z.cities || []).length > 0 ? ` — ${(z.cities || []).join(', ')}` : ''}`,
                  })),
                ]}
              />
            </div>
            <div className="space-y-1.5">
              <FieldLabel>Carburant</FieldLabel>
              <SearchableSelect
                value={fuel}
                onChange={(val) => setFuel(val)}
                options={FUEL_OPTIONS.map((f) => ({ value: f, label: f }))}
              />
            </div>
            <div className="space-y-1.5">
              <FieldLabel>Prime RC annuelle (FCFA)</FieldLabel>
              <Input
                type="number"
                min="0"
                step="1"
                placeholder="58473"
                value={rcAmount}
                onChange={(e) => setRcAmount(e.target.value)}
                className="h-10 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <FieldLabel>Puissance min (CV)</FieldLabel>
              <Input
                type="number"
                min="1"
                max="99"
                value={powerMin}
                onChange={(e) => setPowerMin(e.target.value)}
                className="h-10 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <FieldLabel>Puissance max (CV)</FieldLabel>
              <Input
                type="number"
                min="1"
                max="99"
                value={powerMax}
                onChange={(e) => setPowerMax(e.target.value)}
                className="h-10 text-sm"
              />
            </div>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-slate-700">
            <input type="checkbox" checked={trailer} onChange={(e) => setTrailer(e.target.checked)} />
            Avec remorque
          </label>
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <Button type="button" variant="ghost" onClick={() => setAddOpen(false)}>
              Annuler
            </Button>
            <Button type="submit" disabled={createMutation.isPending} isLoading={createMutation.isPending}>
              Créer
            </Button>
          </div>
        </form>
      </ConfigFormModal>
    ) : null}

    <ExcelImportModal
      entityType="tariffs"
      isOpen={isImportModalOpen}
      onClose={() => setIsImportModalOpen(false)}
      onSuccess={() => qc.invalidateQueries({ queryKey: ['tariff-lines', insurerId] })}
    />
    </>
  )
}

export function VignetteTariffPanel() {
  const qc = useQueryClient()
  const [dimensions, setDimensions] = useState<VignetteDimension[]>(
    VIGNETTE_DIMENSION_OPTIONS.map((d) => d.key),
  )
  const [categoryId, setCategoryId] = useState('')
  const [zoneId, setZoneId] = useState('')
  const [fuel, setFuel] = useState('ESSENCE')
  const [powerMin, setPowerMin] = useState('1')
  const [powerMax, setPowerMax] = useState('99')
  const [trailer, setTrailer] = useState(false)
  const [durationId, setDurationId] = useState('')
  const [amount, setAmount] = useState('')
  const [addOpen, setAddOpen] = useState(false)

  const { data: policy, isLoading: policyLoading } = useQuery({
    queryKey: ['vignette-policy'],
    queryFn: () => tariffApi.getVignettePolicy(),
  })

  const { data: categories = [] } = useQuery({
    queryKey: ['vehicle-categories'],
    queryFn: () => tariffApi.listCategories(),
  })

  const { data: zones = [] } = useQuery({
    queryKey: ['zones'],
    queryFn: () => tariffApi.listZones(),
  })

  const { data: durations = [] } = useQuery({
    queryKey: ['contract-durations'],
    queryFn: () => tariffApi.listDurations(),
  })

  const { data: lines = [], isLoading: linesLoading } = useQuery({
    queryKey: ['vignette-rates'],
    queryFn: () => tariffApi.listVignetteRates(),
  })

  useEffect(() => {
    if (policy?.dimensions?.length) {
      setDimensions(policy.dimensions)
    }
  }, [policy])

  const savePolicyMutation = useMutation({
    mutationFn: () => tariffApi.setVignettePolicy({ dimensions }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['vignette-policy'] })
      toast.success('Critères vignette enregistrés')
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const createMutation = useMutation({
    mutationFn: () =>
      tariffApi.createVignetteRate({
        category_id: dimensions.includes('category') && categoryId ? categoryId : undefined,
        zone_id: dimensions.includes('zone') && zoneId ? zoneId : undefined,
        fuel: dimensions.includes('fuel') ? fuel : undefined,
        power_min: dimensions.includes('power') ? Number(powerMin) : undefined,
        power_max: dimensions.includes('power') ? Number(powerMax) : undefined,
        trailer: dimensions.includes('trailer') ? trailer : undefined,
        duration_id: dimensions.includes('duration') && durationId ? durationId : undefined,
        vignette_amount: Number(amount),
        is_active: true,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['vignette-rates'] })
      setAmount('')
      setAddOpen(false)
      toast.success('Ligne vignette créée')
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const toggleMutation = useMutation({
    mutationFn: ({ id, is_active }: { id: string; is_active: boolean }) =>
      tariffApi.updateVignetteRate(id, { is_active }),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ['vignette-rates'] })
      toast.success(vars.is_active ? 'Ligne vignette réactivée' : 'Ligne vignette désactivée')
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => tariffApi.deleteVignetteRate(id, true),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['vignette-rates'] })
      toast.success('Ligne vignette supprimée définitivement')
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const catList = Array.isArray(categories) ? categories : []
  const zoneList = Array.isArray(zones) ? zones : []
  const durList = Array.isArray(durations) ? durations : []
  const list = Array.isArray(lines) ? lines : []

  const toggleDimension = (key: VignetteDimension) => {
    setDimensions((prev) =>
      prev.includes(key) ? prev.filter((d) => d !== key) : [...prev, key],
    )
  }

  const resolveCategory = (id?: string | null) =>
    catList.find((c) => c.id === id)?.name ?? (id ? id.slice(0, 8) : 'Toutes')

  const resolveZone = (id?: string | null) =>
    zoneList.find((z) => z.id === id)?.name ?? (id ? id.slice(0, 8) : 'Toutes')

  const resolveDuration = (id?: string | null) =>
    durList.find((d) => d.id === id)?.label ?? (id ? id.slice(0, 8) : 'Toutes')

  return (
    <div className="space-y-6">
        <div className="rounded-xl border border-amber-100 bg-amber-50/60 p-4 space-y-3">
          <p className="text-xs font-bold text-amber-900">
            Paramètres du devis utilisés pour calculer la vignette
          </p>
          <div className="flex flex-wrap gap-2">
            {VIGNETTE_DIMENSION_OPTIONS.map((opt) => (
              <label
                key={opt.key}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-amber-200 bg-white text-xs font-semibold cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={dimensions.includes(opt.key)}
                  onChange={() => toggleDimension(opt.key)}
                />
                {opt.label}
              </label>
            ))}
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={savePolicyMutation.isPending || policyLoading}
            onClick={() => savePolicyMutation.mutate()}
          >
            {savePolicyMutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4 mr-1" />
            )}
            Enregistrer les critères
          </Button>
        </div>

        <ConfigListHeader
          countLabel={`${list.length} ligne${list.length !== 1 ? 's' : ''} vignette`}
          onAdd={() => setAddOpen(true)}
          addLabel="Ajouter une ligne"
        />

        {linesLoading ? (
          <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
        ) : list.length === 0 ? (
          <p className="text-xs text-gray-400">Aucune ligne vignette — les devis utiliseront 0 FCFA.</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-100">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-3">Catégorie</th>
                  <th className="py-3 px-3">Zone</th>
                  <th className="py-3 px-3">Énergie</th>
                  <th className="py-3 px-3">CV</th>
                  <th className="py-3 px-3">Remorque</th>
                  <th className="py-3 px-3">Durée</th>
                  <th className="py-3 px-3">Montant</th>
                  <th className="py-3 px-3 text-center">Statut</th>
                  <th className="py-3 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {list.map((r: VignetteRate) => (
                  <tr
                    key={r.id}
                    className={r.is_active ? 'hover:bg-slate-50/50' : 'bg-slate-50/70 opacity-80'}
                  >
                    <td className="py-3 px-3">{resolveCategory(r.category_id)}</td>
                    <td className="py-3 px-3">{resolveZone(r.zone_id)}</td>
                    <td className="py-3 px-3">{r.fuel ?? '—'}</td>
                    <td className="py-3 px-3">
                      {r.power_min != null || r.power_max != null
                        ? `${r.power_min ?? 1}–${r.power_max ?? 99}`
                        : '—'}
                    </td>
                    <td className="py-3 px-3">
                      {r.trailer == null ? '—' : r.trailer ? 'Oui' : 'Non'}
                    </td>
                    <td className="py-3 px-3">{resolveDuration(r.duration_id)}</td>
                    <td className="py-3 px-3 font-mono text-amber-800 font-semibold">
                      {Number(r.vignette_amount).toLocaleString('fr-FR')} F
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          r.is_active
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-slate-200/80 text-slate-600 border border-slate-300'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            r.is_active ? 'bg-emerald-500' : 'bg-slate-400'
                          }`}
                        />
                        {r.is_active ? 'Actif' : 'Désactivé'}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            toggleMutation.mutate({
                              id: r.id,
                              is_active: !r.is_active,
                            })
                          }
                          disabled={toggleMutation.isPending}
                          title={
                            r.is_active
                              ? 'Désactiver cette ligne'
                              : 'Réactiver cette ligne'
                          }
                          className={
                            r.is_active
                              ? 'text-amber-600 hover:text-amber-700 hover:bg-amber-50 h-8 px-2'
                              : 'text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 h-8 px-2 font-semibold'
                          }
                        >
                          {r.is_active ? (
                            <PowerOff className="h-3.5 w-3.5" />
                          ) : (
                            <>
                              <RotateCcw className="h-3.5 w-3.5 mr-1" />
                              <span className="text-[11px]">Réactiver</span>
                            </>
                          )}
                        </Button>

                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            if (
                              window.confirm(
                                'Voulez-vous supprimer définitivement cette ligne du barème vignette ?',
                              )
                            ) {
                              deleteMutation.mutate(r.id)
                            }
                          }}
                          disabled={deleteMutation.isPending}
                          title="Supprimer définitivement"
                          className="text-red-500 hover:text-red-700 hover:bg-red-50 h-8 px-2"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

      {addOpen ? (
        <ConfigFormModal
          wide
          title="Nouvelle ligne vignette"
          description="Les champs affichés suivent les critères enregistrés ci-dessus."
          onClose={() => setAddOpen(false)}
        >
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              if (!amount || Number.isNaN(Number(amount))) {
                toast.error('Saisissez le montant vignette en FCFA')
                return
              }
              createMutation.mutate()
            }}
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {dimensions.includes('category') ? (
                <div className="space-y-1.5">
                  <FieldLabel>Catégorie (vide = toutes)</FieldLabel>
                  <SearchableSelect
                    value={categoryId}
                    onChange={setCategoryId}
                    placeholder="Toutes catégories"
                    options={[
                      { value: '', label: '— Toutes —' },
                      ...catList
                        .filter((c) => c.is_active)
                        .map((c) => ({ value: c.id, label: `${c.code} — ${c.name}` })),
                    ]}
                  />
                </div>
              ) : null}
              {dimensions.includes('zone') ? (
                <div className="space-y-1.5">
                  <FieldLabel>Zone (vide = toutes)</FieldLabel>
                  <SearchableSelect
                    value={zoneId}
                    onChange={setZoneId}
                    placeholder="Toutes zones"
                    options={[
                      { value: '', label: '— Toutes —' },
                      ...zoneList.filter((z) => z.is_active).map((z) => ({ value: z.id, label: z.name })),
                    ]}
                  />
                </div>
              ) : null}
              {dimensions.includes('fuel') ? (
                <div className="space-y-1.5">
                  <FieldLabel>Énergie</FieldLabel>
                  <select
                    className="h-10 w-full rounded-md border border-gray-200 px-2 text-xs"
                    value={fuel}
                    onChange={(e) => setFuel(e.target.value)}
                  >
                    {FUEL_OPTIONS.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
              {dimensions.includes('power') ? (
                <>
                  <div className="space-y-1.5">
                    <FieldLabel>Puissance min (CV)</FieldLabel>
                    <Input value={powerMin} onChange={(e) => setPowerMin(e.target.value)} type="number" className="h-10 text-sm" />
                  </div>
                  <div className="space-y-1.5">
                    <FieldLabel>Puissance max (CV)</FieldLabel>
                    <Input value={powerMax} onChange={(e) => setPowerMax(e.target.value)} type="number" className="h-10 text-sm" />
                  </div>
                </>
              ) : null}
              {dimensions.includes('trailer') ? (
                <label className="inline-flex items-end gap-2 text-xs font-semibold">
                  <input type="checkbox" checked={trailer} onChange={(e) => setTrailer(e.target.checked)} />
                  Avec remorque
                </label>
              ) : null}
              {dimensions.includes('duration') ? (
                <div className="space-y-1.5">
                  <FieldLabel>Durée (vide = toutes)</FieldLabel>
                  <SearchableSelect
                    value={durationId}
                    onChange={setDurationId}
                    placeholder="Toutes durées"
                    options={[
                      { value: '', label: '— Toutes —' },
                      ...durList.filter((d) => d.is_active).map((d) => ({
                        value: d.id,
                        label: `${d.label} (${d.months} mois)`,
                      })),
                    ]}
                  />
                </div>
              ) : null}
              <div className="space-y-1.5">
                <FieldLabel>Montant vignette (FCFA)</FieldLabel>
                <Input
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  type="number"
                  placeholder="Ex. 15000"
                  className="h-10 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
              <Button type="button" variant="ghost" onClick={() => setAddOpen(false)}>
                Annuler
              </Button>
              <Button type="submit" disabled={createMutation.isPending} isLoading={createMutation.isPending}>
                Créer
              </Button>
            </div>
          </form>
        </ConfigFormModal>
      ) : null}
    </div>
  )
}

export function FeeSchedulePanel() {
  const qc = useQueryClient()
  const [selectedInsurerId, setSelectedInsurerId] = useState('')
  const [form, setForm] = useState<Partial<FeeSchedule>>({})

  const { data: insurers = [] } = useQuery({
    queryKey: ['insurers'],
    queryFn: () => insurersApi.list(),
  })

  const activeInsurers = (insurers as Insurer[]).filter(
    (i) => i.is_active && insurerSupportsLine(i, 'AUTO'),
  )

  useEffect(() => {
    if (!selectedInsurerId && activeInsurers.length > 0) {
      setSelectedInsurerId(activeInsurers[0].id)
    }
  }, [activeInsurers, selectedInsurerId])

  const { data: fees, isLoading } = useQuery({
    queryKey: ['fee-schedule', selectedInsurerId],
    queryFn: () => tariffApi.getFeeSchedule(selectedInsurerId) as Promise<FeeSchedule>,
    enabled: !!selectedInsurerId,
  })

  const saveMutation = useMutation({
    mutationFn: () => {
      if (!selectedInsurerId) throw new Error('Sélectionnez un assureur')
      return tariffApi.setFeeSchedule({
        ...fees,
        ...form,
        insurer_id: selectedInsurerId,
      })
    },
    onSuccess: (data) => {
      setForm({})
      qc.invalidateQueries({ queryKey: ['fee-schedule', selectedInsurerId] })
      toast.success('Grille de frais enregistrée')
      void data
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const current = { ...(fees || {}), ...form }

  const setNum = (key: keyof FeeSchedule, value: string, pct = false) => {
    const n = Number(value)
    setForm((prev) => ({
      ...prev,
      [key]: pct ? n / 100 : n,
    }))
  }

  const fields: Array<{ key: keyof FeeSchedule; label: string; pct?: boolean }> = [
    { key: 'dr_rate', label: 'Taux DR (%)', pct: true },
    { key: 'dr_amount', label: 'DR fixe (FCFA) — si taux = 0' },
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

  return (
    <div className="space-y-4">
        <div className="space-y-1 max-w-sm">
          <FieldLabel>Assureur</FieldLabel>
          <select
            className="w-full h-10 text-xs border border-gray-200 rounded-md px-2"
            value={selectedInsurerId}
            onChange={(e) => {
              setSelectedInsurerId(e.target.value)
              setForm({})
            }}
          >
            <option value="">— Sélectionner —</option>
            {activeInsurers.map((ins) => (
              <option key={ins.id} value={ins.id}>
                {ins.name} ({ins.code})
              </option>
            ))}
          </select>
        </div>

        {!selectedInsurerId ? (
          <p className="text-xs text-gray-400">
            Créez et sélectionnez un assureur pour éditer ses frais.
          </p>
        ) : isLoading && !fees ? (
          <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {fields.map(({ key, label, pct }) => {
                const raw = current[key]
                const display =
                  raw === undefined || raw === null
                    ? ''
                    : pct
                      ? String(Number(raw) * 100)
                      : String(raw)
                return (
                  <div key={key} className="space-y-1">
                    <FieldLabel>{label}</FieldLabel>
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
            <Button
              type="button"
              variant="primary"
              onClick={() => saveMutation.mutate()}
              disabled={saveMutation.isPending}
              className="text-white"
            >
              {saveMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin mr-1" />
              ) : (
                <Save className="h-4 w-4 mr-1" />
              )}
              Enregistrer les frais
            </Button>
          </>
        )}
    </div>
  )
}

export function ValidationCodePanel() {
  const user = useAuthStore((s) => s.user)
  const [customCode, setCustomCode] = useState('')
  const [password, setPassword] = useState('')
  const [generatedCode, setGeneratedCode] = useState<string | null>(null)
  const [verifyCode, setVerifyCode] = useState('')

  const setMutation = useMutation({
    mutationFn: () => tariffApi.setValidationCode(user!.id, customCode, password),
    onSuccess: () => {
      toast.success('Code de validation enregistré')
      setCustomCode('')
      setPassword('')
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const generateMutation = useMutation({
    mutationFn: () => tariffApi.generateValidationCode(user!.id, password),
    onSuccess: (data) => {
      setGeneratedCode(data.code)
      setPassword('')
      toast.success('Code généré — notez-le maintenant')
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const verifyMutation = useMutation({
    mutationFn: () => tariffApi.verifyValidationCode(verifyCode),
    onSuccess: () => toast.success('Code valide'),
    onError: (e: Error) => toast.error(e.message),
  })

  if (!user?.id) {
    return (
      <p className="text-xs text-slate-500">
          Session requise pour gérer le code de validation.
        </p>
    )
  }

  return (
    <div className="space-y-6">
        <p className="text-xs text-slate-600">
          Ce code à 6 chiffres est requis pour approuver les conversions prospects.
          La génération / modification exige votre <strong>mot de passe</strong>.
        </p>

        <div className="space-y-1 max-w-sm">
          <FieldLabel>Mot de passe (obligatoire)</FieldLabel>
          <Input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Votre mot de passe"
            className="h-10 text-xs"
          />
        </div>

        <div className="space-y-2">
          <FieldLabel>Définir un code personnalisé</FieldLabel>
          <div className="flex gap-2 flex-wrap">
            <Input
              value={customCode}
              onChange={(e) => setCustomCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              maxLength={6}
              className="h-10 text-xs font-mono tracking-widest max-w-[140px]"
            />
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                if (!password) {
                  toast.error('Saisissez votre mot de passe')
                  return
                }
                if (customCode.length !== 6) {
                  toast.error('Le code doit contenir 6 chiffres')
                  return
                }
                setMutation.mutate()
              }}
              disabled={setMutation.isPending}
            >
              Enregistrer
            </Button>
          </div>
        </div>

        <div className="space-y-2">
          <FieldLabel>Générer un code aléatoire</FieldLabel>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              if (!password) {
                toast.error('Saisissez votre mot de passe')
                return
              }
              generateMutation.mutate()
            }}
            disabled={generateMutation.isPending}
          >
            {generateMutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin mr-1" />
            ) : (
              <RefreshCw className="h-4 w-4 mr-1" />
            )}
            Générer
          </Button>
          {generatedCode && (
            <p className="text-lg font-mono font-bold text-blue-600 tracking-[0.3em]">
              {generatedCode}
            </p>
          )}
        </div>

        <div className="space-y-2 pt-2 border-t border-gray-50">
          <FieldLabel>Tester le code actuel</FieldLabel>
          <div className="flex gap-2">
            <Input
              value={verifyCode}
              onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              maxLength={6}
              className="h-10 text-xs font-mono tracking-widest max-w-[140px]"
            />
            <Button
              type="button"
              variant="outline"
              onClick={() => verifyMutation.mutate()}
              disabled={verifyMutation.isPending || verifyCode.length !== 6}
            >
              Vérifier
            </Button>
          </div>
        </div>
    </div>
  )
}

export function ProductLineTariffPanel() {
  const qc = useQueryClient()
  const [productLine, setProductLine] = useState<'SANTE' | 'VOYAGE' | 'AUTRE'>('SANTE')
  const [insurerId, setInsurerId] = useState('')
  const [label, setLabel] = useState('')
  const [baseAmount, setBaseAmount] = useState('')
  const [addOpen, setAddOpen] = useState(false)

  const { data: insurers = [] } = useQuery({
    queryKey: ['insurers'],
    queryFn: () => insurersApi.list(),
  })
  const branchInsurers = (Array.isArray(insurers) ? insurers : []).filter(
    (i) => i.is_active && insurerSupportsLine(i, productLine),
  )

  const { data: tariffs = [], isLoading } = useQuery({
    queryKey: ['product-line-tariffs', productLine],
    queryFn: () => tariffApi.listProductLineTariffs({ product_line: productLine }),
  })

  const createMutation = useMutation({
    mutationFn: () =>
      tariffApi.createProductLineTariff({
        insurer_id: insurerId,
        product_line: productLine,
        label: label.trim(),
        base_amount: Number(baseAmount),
        is_active: true,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['product-line-tariffs'] })
      setLabel('')
      setBaseAmount('')
      setAddOpen(false)
      toast.success('Tarif branche créé')
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => tariffApi.deleteProductLineTariff(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['product-line-tariffs'] })
      toast.success('Tarif désactivé')
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const list = Array.isArray(tariffs) ? tariffs : []

  const closeAdd = () => {
    setAddOpen(false)
    setLabel('')
    setBaseAmount('')
  }

  return (
    <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {(['SANTE', 'VOYAGE', 'AUTRE'] as const).map((line) => (
              <Button
                key={line}
                type="button"
                size="sm"
                variant={productLine === line ? 'default' : 'outline'}
                onClick={() => {
                  setProductLine(line)
                  setInsurerId('')
                }}
              >
                {line}
              </Button>
            ))}
          </div>
          <Button
            type="button"
            size="sm"
            className="gap-1.5 text-xs font-bold"
            onClick={() => setAddOpen(true)}
          >
            <Plus className="h-3.5 w-3.5" />
            Ajouter
          </Button>
        </div>

        {isLoading ? (
          <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
        ) : list.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-400">
            Aucun tarif {productLine}. Créez d’abord un assureur de cette branche, puis un tarif.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-100">
            <table className="w-full text-left text-[11px]">
              <thead className="bg-slate-50">
                <tr className="text-slate-500 uppercase">
                  <th className="py-3 px-3">Libellé</th>
                  <th className="py-3 px-3">Assureur</th>
                  <th className="py-3 px-3">Montant</th>
                  <th className="py-3 px-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {list.map((t) => {
                  const ins = (Array.isArray(insurers) ? insurers : []).find(
                    (i) => i.id === t.insurer_id,
                  )
                  return (
                    <tr key={t.id}>
                      <td className="py-3 px-3 font-semibold">{t.label}</td>
                      <td className="py-3 px-3">
                        {ins ? `${ins.code} — ${ins.name}` : t.insurer_id.slice(0, 8)}
                      </td>
                      <td className="py-3 px-3 font-mono text-blue-700">
                        {Number(t.base_amount).toLocaleString('fr-FR')} F
                      </td>
                      <td className="py-3 px-3 text-right">
                        {t.is_active && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => deleteMutation.mutate(t.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-red-500" />
                          </Button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

      {addOpen ? (
        <ConfigFormModal
          title={`Nouveau tarif ${productLine}`}
          description="Assureur de la branche, libellé produit et montant de base."
          onClose={closeAdd}
        >
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault()
              if (!insurerId) {
                toast.error('Choisissez un assureur de cette branche')
                return
              }
              if (!label.trim()) {
                toast.error('Saisissez un libellé')
                return
              }
              if (!baseAmount || Number(baseAmount) < 0) {
                toast.error('Montant invalide')
                return
              }
              createMutation.mutate()
            }}
          >
            <div className="space-y-1.5">
              <FieldLabel>Assureur ({productLine})</FieldLabel>
              <select
                value={insurerId}
                onChange={(e) => setInsurerId(e.target.value)}
                className="h-10 w-full rounded-md border border-gray-200 bg-white px-2 text-sm"
              >
                <option value="">Choisir…</option>
                {branchInsurers.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.code} — {i.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <FieldLabel>Libellé produit</FieldLabel>
              <Input
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Ex. Santé Famille Plus"
                className="h-10 text-sm"
                autoFocus
              />
            </div>
            <div className="space-y-1.5">
              <FieldLabel>Montant de base (FCFA)</FieldLabel>
              <Input
                type="number"
                min="0"
                value={baseAmount}
                onChange={(e) => setBaseAmount(e.target.value)}
                className="h-10 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="ghost" onClick={closeAdd}>
                Annuler
              </Button>
              <Button type="submit" disabled={createMutation.isPending} isLoading={createMutation.isPending}>
                Créer
              </Button>
            </div>
          </form>
        </ConfigFormModal>
      ) : null}
    </div>
  )
}

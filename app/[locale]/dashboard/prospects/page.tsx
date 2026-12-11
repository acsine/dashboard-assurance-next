'use client'

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState, useEffect, useCallback } from 'react'
import {
  prospectsApi,
  tariffApi,
  usersApi,
  MobiAssurApiError,
  insurerSupportsLine,
  proxiedAssetUrl,
  type ConversionPayload,
  type ConversionRequest,
  type Prospect,
  type QuoteBreakdown,
  type QuoteComputeResult,
  type QuoteLineItem,
} from '@/lib/api/mobi-assur'
import Header from '@/components/dashboard/Header'
import QuoteDetailsAndGuarantees from '@/components/insurance/QuoteDetailsAndGuarantees'
import ExcelImportModal from '@/components/excel/ExcelImportModal'
import { Button } from '@/components/ui/button'
import SearchableSelect from '@/components/ui/searchable-select'
import { Input } from '@/components/ui/input'
import { Card, CardContent } from '@/components/ui/card'
import { toast } from 'sonner'
import {
  UserCheck,
  Check,
  X,
  Users,
  Clock,
  ArrowRightLeft,
  CheckCircle2,
  Loader2,
  Eye,
  BellRing,
  FileSpreadsheet,
  FileDown,
  Calendar,
  Filter,
  AlertTriangle,
  Info,
} from 'lucide-react'
import ExportProspectsModal from '@/components/dashboard/ExportProspectsModal'
import { RoleGuard } from '@/components/auth/RoleGuard'
import { PhoneField } from '@/components/ui/phone-field'
import { parseValidPhone, DEFAULT_PHONE_COUNTRY } from '@/lib/phone'
import type { CountryCode } from 'libphonenumber-js'
import { useTranslations } from 'next-intl'

type Tab = 'all' | 'pending' | 'recontact'

const BLOCKED_CONVERT_STATUSES = new Set(['CONVERTI', 'EN_ATTENTE_VALIDATION', 'REJETEE'])
const FUEL_OPTIONS = ['ESSENCE', 'DIESEL', 'ELECTRIQUE', 'HYBRIDE']
const CHASSIS_VIN_RE = /^[A-Z0-9]{17}$/

function normalizeChassis(value: string): string {
  return value.replace(/\s/g, '').toUpperCase()
}

function isValidChassis(value: string): boolean {
  return CHASSIS_VIN_RE.test(normalizeChassis(value))
}

function payloadOf(req: ConversionRequest): Record<string, unknown> {
  return (req.payload || {}) as Record<string, unknown>
}

function conversionDisplayName(req: ConversionRequest): string {
  const payload = payloadOf(req)
  const fromPayload =
    (payload.full_name as string | undefined) ||
    (payload.name as string | undefined)
  return (
    req.prospect?.full_name ||
    fromPayload ||
    `Prospect ${(req.prospect_id || req.id).substring(0, 8).toUpperCase()}`
  )
}

function conversionPhone(req: ConversionRequest): string {
  const payload = payloadOf(req)
  return req.prospect?.phone || (payload.phone as string | undefined) || 'N/A'
}

function conversionCni(req: ConversionRequest): string | undefined {
  const payload = payloadOf(req)
  return (
    req.prospect?.cni_number ||
    (payload.cni_number as string | undefined)
  )
}

function statusBadgeClass(status: string): string {
  switch (status) {
    case 'NOUVEAU':
      return 'bg-slate-100 text-slate-700'
    case 'CONTACTE':
      return 'bg-blue-50 text-blue-700'
    case 'INTERESSE':
      return 'bg-emerald-50 text-emerald-700'
    case 'EN_ATTENTE_VALIDATION':
      return 'bg-amber-50 text-amber-700'
    case 'PERDU':
      return 'bg-red-50 text-red-700'
    case 'REJETEE':
      return 'bg-rose-50 text-rose-700 border border-rose-200'
    case 'CONVERTI':
    case 'APPROUVEE':
      return 'bg-green-50 text-green-700'
    default:
      return 'bg-gray-100 text-gray-600'
  }
}

function needsRecontact(
  p: Prospect,
  daysLimit: number | null = 30,
  exactDate?: string,
): boolean {
  if (!p.has_external_insurance || !p.external_policy_expires_on) return false
  if (['CONVERTI', 'APPROUVEE', 'PERDU'].includes(p.status)) return false
  if (exactDate) {
    return p.external_policy_expires_on.startsWith(exactDate)
  }
  const expiry = new Date(p.external_policy_expires_on)
  if (Number.isNaN(expiry.getTime())) return false
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  expiry.setHours(0, 0, 0, 0)
  const days = Math.round((expiry.getTime() - today.getTime()) / 86400000)
  if (daysLimit != null) {
    return days >= 0 && days <= daysLimit
  }
  return days >= 0
}

function formatExpiry(value?: string): string {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return value
  return d.toLocaleDateString('fr-FR')
}

function formatFcfa(value?: number | null): string {
  if (value == null) return '—'
  return `${Math.round(value).toLocaleString('fr-FR')} FCFA`
}

interface TariffFormState {
  cni_number: string
  category_id: string
  zone_id: string
  duration_id: string
  fuel: string
  power_cv: string
  trailer: boolean
  include_dr: boolean
  include_ipt: boolean
  remise_pct: string
}

function emptyTariffForm(p?: Prospect): TariffFormState {
  return {
    cni_number: p?.cni_number || '',
    category_id: p?.category_id || '',
    zone_id: p?.zone_id || '',
    duration_id: p?.duration_id || '',
    fuel: p?.fuel || 'ESSENCE',
    power_cv: p?.power_cv ? String(p.power_cv) : '',
    trailer: p?.trailer ?? false,
    include_dr: p?.include_dr ?? false,
    include_ipt: p?.include_ipt ?? false,
    remise_pct: p?.remise_pct != null ? String(p.remise_pct) : '0',
  }
}

interface ConvertFormState {
  full_name: string
  phone: string
  country_code: CountryCode
  cni_number: string
  validation_code: string
  marque: string
  immatriculation: string
  chassis_num: string
  puissance_cv: string
}

function emptyConvertForm(p?: Prospect): ConvertFormState {
  return {
    full_name: p?.full_name || '',
    phone: p?.phone || '',
    country_code: DEFAULT_PHONE_COUNTRY,
    cni_number: p?.cni_number || '',
    validation_code: '',
    marque: '',
    immatriculation: '',
    chassis_num: '',
    puissance_cv: p?.power_cv ? String(p.power_cv) : '',
  }
}

function QuoteBreakdownView({
  breakdown,
  lineItems,
  insurerName,
  total,
  comparison,
  selectedInsurerId,
  onSelectInsurer,
}: {
  breakdown?: QuoteBreakdown | Record<string, unknown> | null
  lineItems?: QuoteLineItem[] | null
  insurerName?: string | null
  total?: number | null
  comparison?: any[] | null
  selectedInsurerId?: string
  onSelectInsurer?: (insurerId: string) => void
}) {
  if (!breakdown && total == null) return null
  return (
    <QuoteDetailsAndGuarantees
      breakdown={breakdown}
      lineItems={lineItems}
      insurerName={insurerName}
      total={total}
      comparison={comparison}
      selectedInsurerId={selectedInsurerId}
      onSelectInsurer={onSelectInsurer}
      showCompanyComparison={true}
    />
  )
}

function InfoRow({ label, value }: { label: string; value?: React.ReactNode }) {
  if (value == null || value === '' || value === '—') return null
  return (
    <div className="flex gap-2 text-[11px] leading-relaxed">
      <span className="text-slate-400 font-semibold shrink-0 min-w-[7.5rem]">{label}</span>
      <span className="text-slate-800 font-medium break-all">{value}</span>
    </div>
  )
}

function ConversionReviewPanel({
  req,
  agentFallbackLabel,
}: {
  req: ConversionRequest
  agentFallbackLabel: string
}) {
  const payload = payloadOf(req)
  const prospect = req.prospect
  const agent = req.agent
  const contract = req.desired_contract
  const vehicle = contract?.vehicle || (payload.vehicle as Record<string, unknown> | undefined) || {}
  const cniPhoto =
    (payload.cni_photo_url as string | undefined) || prospect?.cni_photo_url
  const permisPhoto =
    (payload.permis_photo_url as string | undefined) || prospect?.permis_photo_url

  return (
    <div className="space-y-4 max-h-[55vh] overflow-y-auto scrollbar-hide pr-1">
      <section className="rounded-xl border border-slate-100 bg-slate-50/60 p-3 space-y-2">
        <h4 className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
          Prospect
        </h4>
        <InfoRow
          label="Nom"
          value={
            (payload.full_name as string) ||
            prospect?.full_name ||
            conversionDisplayName(req)
          }
        />
        <InfoRow label="Téléphone" value={(payload.phone as string) || prospect?.phone} />
        <InfoRow label="Email" value={(payload.email as string) || undefined} />
        <InfoRow
          label="Profession"
          value={(payload.profession as string) || prospect?.profession}
        />
        <InfoRow label="Adresse" value={(payload.address as string) || undefined} />
        <InfoRow label="Ville" value={(payload.city as string) || undefined} />
        <InfoRow
          label="CNI"
          value={(payload.cni_number as string) || prospect?.cni_number}
        />
        <InfoRow label="Statut" value={prospect?.status || 'EN_ATTENTE_VALIDATION'} />
        {prospect?.client_id && (
          <div className="p-2.5 bg-blue-50 border border-blue-200/80 rounded-lg text-[11px] text-blue-900 flex items-start gap-2">
            <Info className="h-3.5 w-3.5 shrink-0 mt-0.5" strokeWidth={1.75} />
            <span>
              <span className="font-bold">Note :</span> Ce prospect est déjà identifié comme client dans le système. La validation lui rattachera son nouveau véhicule et son contrat sans doublon.
            </span>
          </div>
        )}
        {(cniPhoto || permisPhoto) && (
          <div className="flex flex-wrap gap-2 pt-1">
            {cniPhoto && (
              <a
                href={proxiedAssetUrl(cniPhoto)}
                target="_blank"
                rel="noreferrer"
                className="text-[10px] text-blue-600 underline"
              >
                Voir photo CNI
              </a>
            )}
            {permisPhoto && (
              <a
                href={proxiedAssetUrl(permisPhoto)}
                target="_blank"
                rel="noreferrer"
                className="text-[10px] text-blue-600 underline"
              >
                Voir photo permis
              </a>
            )}
          </div>
        )}
      </section>

      <section className="rounded-xl border border-blue-100 bg-blue-50/40 p-3 space-y-2">
        <h4 className="text-[10px] font-bold uppercase tracking-wider text-blue-700">
          Agent initiateur
        </h4>
        <InfoRow
          label="Nom"
          value={agent?.full_name || agentFallbackLabel}
        />
        <InfoRow label="Code agent" value={agent?.agent_code || undefined} />
        <InfoRow label="Email" value={agent?.email || undefined} />
        <InfoRow label="Téléphone" value={agent?.phone || undefined} />
        <InfoRow label="Rôle" value={agent?.role || undefined} />
        <InfoRow
          label="Actif"
          value={
            agent?.is_active == null ? undefined : agent.is_active ? 'Oui' : 'Non'
          }
        />
        <InfoRow
          label="Demandée le"
          value={
            req.requested_at
              ? new Date(req.requested_at).toLocaleString('fr-FR')
              : undefined
          }
        />
      </section>

      <section className="rounded-xl border border-emerald-100 bg-emerald-50/30 p-3 space-y-2">
        <h4 className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">
          Contrat souhaité
        </h4>
        <InfoRow label="Assureur" value={contract?.insurer_name || undefined} />
        <InfoRow label="Catégorie" value={contract?.category_label || undefined} />
        <InfoRow label="Zone" value={contract?.zone_label || undefined} />
        <InfoRow label="Durée" value={contract?.duration_label || undefined} />
        <InfoRow label="Carburant" value={contract?.fuel || undefined} />
        <InfoRow
          label="Puissance"
          value={
            contract?.power_cv != null ? `${contract.power_cv} CV` : undefined
          }
        />
        <InfoRow
          label="Options"
          value={[
            contract?.trailer ? 'Remorque' : null,
            contract?.include_dr ? 'DR' : null,
            contract?.include_ipt ? 'IPT' : null,
            contract?.remise_pct ? `Remise ${contract.remise_pct}%` : null,
          ]
            .filter(Boolean)
            .join(' · ') || undefined}
        />
        <InfoRow
          label="Véhicule"
          value={
            [vehicle.marque, vehicle.modele].filter(Boolean).join(' ') || undefined
          }
        />
        <InfoRow
          label="Immatriculation"
          value={(vehicle.immatriculation as string) || undefined}
        />
        <InfoRow
          label="Châssis / VIN"
          value={(vehicle.chassis_num as string) || undefined}
        />
        <InfoRow
          label="Puissance véhicule"
          value={
            vehicle.puissance_cv != null
              ? `${vehicle.puissance_cv} CV`
              : undefined
          }
        />
        <QuoteBreakdownView
          breakdown={contract?.quote_breakdown || prospect?.quote_breakdown}
          total={contract?.quote_total ?? prospect?.quote_total}
        />
      </section>

      <section className="rounded-xl border border-amber-100 bg-amber-50/40 p-3 space-y-2">
        <h4 className="text-[10px] font-bold uppercase tracking-wider text-amber-800">
          Paiement déclaré
        </h4>
        <InfoRow
          label="Mode"
          value={
            req.payment_mode === 'MANUAL_PAYMENT'
              ? 'Paiement manuel (agent)'
              : 'À régler en agence'
          }
        />
        {req.payment_mode === 'MANUAL_PAYMENT' && (
          <>
            <InfoRow label="Référence" value={req.payment_reference || undefined} />
            <InfoRow
              label="Montant"
              value={
                req.payment_amount != null
                  ? formatFcfa(req.payment_amount)
                  : undefined
              }
            />
            <InfoRow label="Date" value={req.payment_date || undefined} />
          </>
        )}
      </section>
    </div>
  )
}

function TariffFields({
  form,
  setForm,
  categories,
  zones,
  durations,
}: {
  form: TariffFormState
  setForm: React.Dispatch<React.SetStateAction<TariffFormState>>
  categories: Array<{ id: string; code: string; name: string; is_active: boolean }>
  zones: Array<{ id: string; name: string; is_active: boolean }>
  durations: Array<{ id: string; label: string; months: number; is_active: boolean }>
}) {
  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
          N° CNI *
        </label>
        <Input
          value={form.cni_number}
          onChange={(e) => setForm({ ...form, cni_number: e.target.value })}
          className="h-10 text-xs border-gray-200"
          required
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
            Catégorie *
          </label>
          <SearchableSelect
            value={form.category_id}
            onChange={(val) => setForm({ ...form, category_id: val })}
            placeholder="Sélectionner une catégorie..."
            options={categories.filter((c) => c.is_active).map((c) => ({
              value: c.id,
              label: `${c.code} — ${c.name}`,
            }))}
          />
        </div>
        <div className="space-y-1">
          <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
            Zone
          </label>
          <SearchableSelect
            value={form.zone_id}
            onChange={(val) => setForm({ ...form, zone_id: val })}
            placeholder="Sélectionner une zone..."
            options={zones.filter((z) => z.is_active).map((z) => ({
              value: z.id,
              label: z.name,
            }))}
          />
        </div>
        <div className="space-y-1">
          <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
            Durée *
          </label>
          <SearchableSelect
            value={form.duration_id}
            onChange={(val) => setForm({ ...form, duration_id: val })}
            placeholder="Sélectionner une durée..."
            options={durations.filter((d) => d.is_active).map((d) => ({
              value: d.id,
              label: `${d.label} (${d.months} mois)`,
            }))}
          />
        </div>
        <div className="space-y-1">
          <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
            Carburant
          </label>
          <SearchableSelect
            value={form.fuel}
            onChange={(val) => setForm({ ...form, fuel: val })}
            options={FUEL_OPTIONS.map((f) => ({ value: f, label: f }))}
          />
        </div>
        <div className="space-y-1">
          <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
            Puissance (CV) *
          </label>
          <Input
            type="number"
            value={form.power_cv}
            onChange={(e) => setForm({ ...form, power_cv: e.target.value })}
            className="h-10 text-xs border-gray-200"
            required
          />
        </div>
        <div className="space-y-1">
          <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
            Remise (%)
          </label>
          <Input
            type="number"
            value={form.remise_pct}
            onChange={(e) => setForm({ ...form, remise_pct: e.target.value })}
            className="h-10 text-xs border-gray-200"
          />
        </div>
      </div>
      <div className="flex flex-wrap gap-4 text-xs text-slate-600">
        <label className="inline-flex items-center gap-2">
          <input
            type="checkbox"
            checked={form.trailer}
            onChange={(e) => setForm({ ...form, trailer: e.target.checked })}
          />
          Remorque
        </label>
        <label className="inline-flex items-center gap-2">
          <input
            type="checkbox"
            checked={form.include_dr}
            onChange={(e) => setForm({ ...form, include_dr: e.target.checked })}
          />
          Inclure DR
        </label>
        <label className="inline-flex items-center gap-2">
          <input
            type="checkbox"
            checked={form.include_ipt}
            onChange={(e) => setForm({ ...form, include_ipt: e.target.checked })}
          />
          Inclure IPT
        </label>
      </div>
    </div>
  )
}

export default function ProspectsPage() {
  const t = useTranslations('prospects')
  const queryClient = useQueryClient()
  const [tab, setTab] = useState<Tab>('all')
  const [rejectingId, setRejectingId] = useState<string | null>(null)
  const [rejectMotif, setRejectMotif] = useState('')
  const [search, setSearch] = useState('')
  const [agentFilter, setAgentFilter] = useState('')
  const [periodFilter, setPeriodFilter] = useState<number | null>(30)
  const [expiryDateFilter, setExpiryDateFilter] = useState<string>('')
  const [isExportModalOpen, setIsExportModalOpen] = useState(false)
  const [exporting, setExporting] = useState<'pdf' | 'xlsx' | null>(null)
  const [isExcelModalOpen, setIsExcelModalOpen] = useState(false)
  const [convertingProspect, setConvertingProspect] = useState<Prospect | null>(null)
  const [convertForm, setConvertForm] = useState<ConvertFormState>(emptyConvertForm())
  const [convertFieldErrors, setConvertFieldErrors] = useState<Record<string, string>>({})
  const [interestedProspect, setInterestedProspect] = useState<Prospect | null>(null)
  const [tariffForm, setTariffForm] = useState<TariffFormState>(emptyTariffForm())
  const [liveQuote, setLiveQuote] = useState<QuoteComputeResult | null>(null)
  const [quoteError, setQuoteError] = useState<string | null>(null)
  const [approvingRequest, setApprovingRequest] = useState<ConversionRequest | null>(null)
  const [approvalCode, setApprovalCode] = useState('')
  const [approvalPaymentRef, setApprovalPaymentRef] = useState('')
  const [approvalPaymentAction, setApprovalPaymentAction] = useState<'pay_now' | 'leave_unpaid'>('pay_now')
  const [approvalPaymentMode, setApprovalPaymentMode] = useState<string>('ESPECES')
  const [approvalPaymentAmount, setApprovalPaymentAmount] = useState<string>('')

  const { data: prospects = [], isLoading: loadingProspects } = useQuery({
    queryKey: ['prospects'],
    queryFn: () => prospectsApi.list(),
  })

  const { data: backendRecontactProspects = [], isLoading: loadingRecontacts } = useQuery({
    queryKey: ['prospects', 'needs-recontact', agentFilter, periodFilter, expiryDateFilter],
    queryFn: async () => {
      try {
        return await prospectsApi.list({
          needs_recontact: true,
          agent_id: agentFilter || undefined,
          days: expiryDateFilter ? undefined : (periodFilter ?? undefined),
          expiry_date: expiryDateFilter || undefined,
        })
      } catch (error) {
        if (
          error instanceof MobiAssurApiError &&
          (error.status === 404 || error.status === 405)
        ) {
          const legacyProspects = await prospectsApi.list()
          return legacyProspects.filter(
            (prospect) =>
              needsRecontact(prospect, periodFilter, expiryDateFilter) &&
              (!agentFilter || prospect.agent_id === agentFilter),
          )
        }
        throw error
      }
    },
  })

  const { data: pendingRequests = [], isLoading: loadingPending } = useQuery({
    queryKey: ['pending-conversions'],
    queryFn: () => prospectsApi.listPendingConversions(),
  })

  const { data: agents = [] } = useQuery({
    queryKey: ['users', 'AGENT_TERRAIN'],
    queryFn: () => usersApi.list({ role: 'AGENT_TERRAIN' }),
  })

  const { data: bootstrap } = useQuery({
    queryKey: ['tariff-bootstrap'],
    queryFn: () => tariffApi.bootstrap(),
  })

  const categories = bootstrap?.categories ?? []
  const zones = bootstrap?.zones ?? []
  const durations = bootstrap?.durations ?? []
  const insurerPolicy = bootstrap?.policy
  const policyLabel =
    insurerPolicy?.mode === 'MANUAL'
      ? `MANUEL — ${insurerPolicy.selected_insurer?.name || 'assureur non configuré'}`
      : 'AUTO — meilleur PTTC'

  const quoteCatalogReady = useMemo(() => {
    const insurers = (bootstrap?.insurers ?? []).filter(
      (i) => i.is_active && insurerSupportsLine(i, 'AUTO'),
    )
    if (insurers.length === 0) {
      return {
        ok: false,
        message:
          'Aucun assureur AUTO configuré : créez un assureur et importez son tarif dans Paramètres.',
      }
    }
    if (insurerPolicy?.mode === 'MANUAL' && !insurerPolicy.selected_insurer_id) {
      return {
        ok: false,
        message: 'Mode MANUEL : sélectionnez l’assureur agents dans Paramètres > Assureurs.',
      }
    }
    const feeIds = new Set(
      (bootstrap?.fee_schedules ?? [])
        .map((f) => f.insurer_id)
        .filter(Boolean),
    )
    const rcIds = new Set(
      (bootstrap?.rc_rates ?? [])
        .map((r) => r.insurer_id)
        .filter(Boolean),
    )
    const targets =
      insurerPolicy?.mode === 'MANUAL' && insurerPolicy.selected_insurer_id
        ? insurers.filter((i) => i.id === insurerPolicy.selected_insurer_id)
        : insurers
    const usable = targets.some((i) => feeIds.has(i.id) && rcIds.has(i.id))
    if (!usable) {
      return {
        ok: false,
        message:
          'Aucun tarif utilisable (frais + barème RC) : importez un Excel assureur avant les devis.',
      }
    }
    return { ok: true, message: null as string | null }
  }, [bootstrap, insurerPolicy])

  const agentNameById = useMemo(() => {
    const map = new Map<string, string>()
    for (const a of Array.isArray(agents) ? agents : []) {
      map.set(a.id, a.full_name || a.email || a.id.substring(0, 8).toUpperCase())
    }
    return map
  }, [agents])

  const resolveAgentLabel = useCallback((agentId?: string) => {
    if (!agentId) return 'Agent inconnu'
    const name = agentNameById.get(agentId)
    const shortId = agentId.substring(0, 8).toUpperCase()
    return name ? `${name} (${shortId})` : shortId
  }, [agentNameById])

  const canComputeQuote = useCallback(
    (form: TariffFormState) =>
      Boolean(
        form.category_id &&
          form.duration_id &&
          form.power_cv &&
          Number(form.power_cv) >= 1,
      ),
    [],
  )

  const buildQuotePayload = useCallback(
    (form: TariffFormState, prospectId?: string) => ({
      category_id: form.category_id,
      zone_id: form.zone_id || undefined,
      duration_id: form.duration_id,
      fuel: form.fuel,
      power_cv: Number(form.power_cv),
      trailer: form.trailer,
      include_dr: form.include_dr,
      include_ipt: form.include_ipt,
      remise_pct: Number(form.remise_pct || 0),
      prospect_id: prospectId,
      cni_number: form.cni_number.trim() || undefined,
    }),
    [],
  )

  useEffect(() => {
    if (!interestedProspect || !canComputeQuote(tariffForm)) {
      setLiveQuote(null)
      setQuoteError(null)
      return
    }
    if (!quoteCatalogReady.ok) {
      setLiveQuote(null)
      setQuoteError(quoteCatalogReady.message)
      return
    }
    const timer = setTimeout(async () => {
      try {
        const result = await tariffApi.computeQuote(
          buildQuotePayload(tariffForm, interestedProspect.id),
        )
        setLiveQuote(result)
        setQuoteError(null)
      } catch (err) {
        setLiveQuote(null)
        const message =
          err instanceof Error
            ? err.message
            : 'Impossible de calculer le devis (politique / tarif)'
        setQuoteError(message)
      }
    }, 500)
    return () => clearTimeout(timer)
  }, [
    interestedProspect,
    tariffForm,
    canComputeQuote,
    buildQuotePayload,
    quoteCatalogReady,
  ])

  const approveMutation = useMutation({
    mutationFn: ({
      id,
      validation_code,
      received_payment_reference,
      payment_mode,
      payment_reference,
      payment_amount,
    }: {
      id: string
      validation_code: string
      received_payment_reference?: string
      payment_mode?: string
      payment_reference?: string
      payment_amount?: number
    }) =>
      prospectsApi.approveConversion(id, {
        validation_code,
        received_payment_reference,
        payment_mode,
        payment_reference,
        payment_amount,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pending-conversions'] })
      queryClient.invalidateQueries({ queryKey: ['prospects'] })
      toast.success('Demande approuvée. Client créé / rattaché et prospect converti.')
      setApprovingRequest(null)
      setApprovalCode('')
      setApprovalPaymentRef('')
      setApprovalPaymentAmount('')
      setApprovalPaymentAction('pay_now')
    },
    onError: (err: Error) => {
      toast.error(err.message || "Erreur lors de l'approbation")
    },
  })

  const rejectMutation = useMutation({
    mutationFn: ({ id, motif }: { id: string; motif: string }) =>
      prospectsApi.rejectConversion(id, motif),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pending-conversions'] })
      queryClient.invalidateQueries({ queryKey: ['prospects'] })
      toast.success('Demande rejetée.')
      setRejectingId(null)
      setRejectMotif('')
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Erreur lors du rejet')
    },
  })

  const convertMutation = useMutation({
    mutationFn: ({ id, body }: { id: string; body: ConversionPayload & { validation_code: string } }) =>
      prospectsApi.convertDirect(id, body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pending-conversions'] })
      queryClient.invalidateQueries({ queryKey: ['prospects'] })
      toast.success('Prospect converti en client. La commission ira à l’agent prospecteur.')
      setConvertingProspect(null)
      setConvertForm(emptyConvertForm())
      setConvertFieldErrors({})
    },
    onError: (err: unknown) => {
      if (err instanceof MobiAssurApiError && err.fieldErrors) {
        setConvertFieldErrors(err.fieldErrors)
        toast.error(err.message || 'Certaines valeurs saisies sont invalides')
        return
      }
      toast.error(err instanceof Error ? err.message : 'Erreur lors de la conversion')
    },
  })

  const markInterestedMutation = useMutation({
    mutationFn: ({ id, body }: { id: string; body: ReturnType<typeof buildQuotePayload> & { cni_number: string } }) =>
      prospectsApi.markInterested(id, {
        cni_number: body.cni_number,
        category_id: body.category_id,
        zone_id: body.zone_id,
        duration_id: body.duration_id,
        fuel: body.fuel,
        power_cv: body.power_cv,
        trailer: body.trailer,
        include_dr: body.include_dr,
        include_ipt: body.include_ipt,
        remise_pct: body.remise_pct,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['prospects'] })
      toast.success('Prospect marqué comme intéressé avec devis enregistré.')
      setInterestedProspect(null)
      setTariffForm(emptyTariffForm())
      setLiveQuote(null)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const handleRejectSubmit = (e: React.FormEvent, id: string) => {
    e.preventDefault()
    if (!rejectMotif.trim()) {
      toast.error('Motif de rejet requis')
      return
    }
    rejectMutation.mutate({ id, motif: rejectMotif })
  }

  const openConvertDialog = (p: Prospect) => {
    setConvertingProspect(p)
    setConvertForm(emptyConvertForm(p))
    setConvertFieldErrors({})
  }

  const openInterestedDialog = (p: Prospect) => {
    setInterestedProspect(p)
    setTariffForm(emptyTariffForm(p))
    setLiveQuote(null)
    setQuoteError(null)
  }

  const handleConvertSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!convertingProspect) return
    setConvertFieldErrors({})
    if (!convertForm.full_name.trim() || !convertForm.phone.trim()) {
      toast.error('Nom et téléphone sont requis')
      return
    }
    const parsedPhone = parseValidPhone(convertForm.phone, convertForm.country_code)
    if (!parsedPhone) {
      toast.error('Le numéro de téléphone est invalide pour ce code pays')
      return
    }
    if (!convertForm.cni_number.trim()) {
      toast.error('Numéro CNI requis')
      return
    }
    if (convertForm.validation_code.length !== 6) {
      toast.error('Code de validation à 6 chiffres requis')
      return
    }

    const body: ConversionPayload & { validation_code: string } = {
      full_name: convertForm.full_name.trim(),
      phone: parsedPhone.e164,
      country_code: parsedPhone.country,
      cni_number: convertForm.cni_number.trim(),
      validation_code: convertForm.validation_code,
    }

    const hasVehicle =
      convertForm.marque.trim() ||
      convertForm.chassis_num.trim() ||
      convertForm.immatriculation.trim()
    if (hasVehicle) {
      if (!convertForm.marque.trim() || !convertForm.chassis_num.trim()) {
        toast.error('Marque et n° de châssis sont requis pour le véhicule')
        return
      }
      const chassis = normalizeChassis(convertForm.chassis_num)
      if (!isValidChassis(chassis)) {
        const msg =
          'Numéro de châssis invalide : exactement 17 caractères alphanumériques (VIN)'
        setConvertFieldErrors({ chassis_num: msg })
        toast.error(msg)
        return
      }
      body.vehicle = {
        marque: convertForm.marque.trim(),
        chassis_num: chassis,
        immatriculation: convertForm.immatriculation.trim() || undefined,
        puissance_cv: convertForm.puissance_cv
          ? parseInt(convertForm.puissance_cv, 10)
          : undefined,
      }
    }

    convertMutation.mutate({ id: convertingProspect.id, body })
  }

  const handleMarkInterestedSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!interestedProspect) return
    if (!tariffForm.cni_number.trim()) {
      toast.error('Numéro CNI requis')
      return
    }
    if (!canComputeQuote(tariffForm)) {
      toast.error('Paramètres tarifaires incomplets')
      return
    }
    if (!liveQuote) {
      toast.error(
        quoteError ||
          'Devis obligatoire : configurez la politique assureur / le barème avant de continuer',
      )
      return
    }
    markInterestedMutation.mutate({
      id: interestedProspect.id,
      body: {
        ...buildQuotePayload(tariffForm, interestedProspect.id),
        cni_number: tariffForm.cni_number.trim(),
      },
    })
  }

  const handleApproveSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!approvingRequest) return
    if (approvingRequest.prospect?.client_id) {
      toast.error("Ce contact est déjà client de l'agence. Une conversion en client n'est pas autorisée.")
      return
    }
    if (approvalCode.length !== 6) {
      toast.error('Code de validation à 6 chiffres requis')
      return
    }
    const isManual = approvingRequest.payment_mode === 'MANUAL_PAYMENT'
    const isUnpaid = approvingRequest.payment_mode === 'UNPAID'

    if (isManual && !approvalPaymentRef.trim()) {
      toast.error('Référence de paiement requise pour valider le règlement agent')
      return
    }

    if (isUnpaid && approvalPaymentAction === 'pay_now') {
      if (!approvalPaymentRef.trim()) {
        toast.error('Référence ou N° de reçu de caisse requis')
        return
      }
      if (!approvalPaymentAmount || Number(approvalPaymentAmount) <= 0) {
        toast.error('Montant de paiement valide requis')
        return
      }
    }

    approveMutation.mutate({
      id: approvingRequest.id,
      validation_code: approvalCode,
      received_payment_reference: isManual
        ? approvalPaymentRef.trim()
        : approvalPaymentAction === 'pay_now'
        ? approvalPaymentRef.trim()
        : undefined,
      payment_mode: isUnpaid
        ? (approvalPaymentAction === 'pay_now' ? approvalPaymentMode : 'UNPAID')
        : approvingRequest.payment_mode,
      payment_reference: isManual
        ? approvalPaymentRef.trim()
        : approvalPaymentAction === 'pay_now'
        ? approvalPaymentRef.trim()
        : undefined,
      payment_amount: isUnpaid && approvalPaymentAction === 'pay_now'
        ? Number(approvalPaymentAmount)
        : approvingRequest.payment_amount != null
        ? Number(approvingRequest.payment_amount)
        : undefined,
    })
  }

  const safeProspects = useMemo(
    () => (Array.isArray(prospects) ? prospects : []),
    [prospects],
  )
  const safePendingRequests = Array.isArray(pendingRequests) ? pendingRequests : []
  const recontactProspects = useMemo(() => {
    const list = Array.isArray(backendRecontactProspects) ? backendRecontactProspects : []
    return list.filter((p) => needsRecontact(p, periodFilter, expiryDateFilter))
  }, [backendRecontactProspects, periodFilter, expiryDateFilter])

  const filteredProspects = useMemo(() => {
    const source = tab === 'recontact'
      ? recontactProspects
      : safeProspects.filter((prospect) => !agentFilter || prospect.agent_id === agentFilter)
    const q = search.trim().toLowerCase()
    if (!q) return source
    return source.filter((p: Prospect) => {
      const agentLabel = p.agent_id ? resolveAgentLabel(p.agent_id).toLowerCase() : ''
      const hay = `${p.full_name || ''} ${p.phone || ''} ${p.status || ''} ${p.cni_number || ''} ${p.agent_id || ''} ${agentLabel} ${p.external_insurer_name || ''}`.toLowerCase()
      return hay.includes(q)
    })
  }, [safeProspects, recontactProspects, search, resolveAgentLabel, agentFilter, tab])

  const handleExpiringExport = (format?: 'pdf' | 'xlsx') => {
    setIsExportModalOpen(true)
  }

  return (
    <div className="flex flex-col gap-8 p-6 md:p-8 bg-slate-50/50 min-h-0 h-full">
      <Header
        title={t('title')}
        subtitle={t('subtitle')}
      />

      <div className="space-y-6">
        <div className="flex items-center justify-between flex-wrap gap-4 bg-white/80 backdrop-blur-md p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('all')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-2xs ${
                tab === 'all'
                  ? 'bg-blue-600 text-white shadow-blue-600/20'
                  : 'bg-white text-slate-700 hover:bg-slate-50 border border-slate-200'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              Tous les prospects ({safeProspects.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('pending')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-2xs ${
                tab === 'pending'
                  ? 'bg-blue-600 text-white shadow-blue-600/20'
                  : 'bg-white text-slate-700 hover:bg-slate-50 border border-slate-200'
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              Conversions en attente ({safePendingRequests.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('recontact')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-2xs ${
                tab === 'recontact'
                  ? 'bg-amber-500 text-white shadow-amber-500/20'
                  : 'bg-white text-slate-700 hover:bg-slate-50 border border-slate-200'
              }`}
            >
              <BellRing className="h-3.5 w-3.5" />
              Relance fin contrat ({recontactProspects.length})
            </button>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto flex-wrap">
            <div className="w-full sm:w-56">
              <SearchableSelect
                value={agentFilter}
                onChange={setAgentFilter}
                placeholder="Tous les agents"
                options={[
                  { value: '', label: 'Tous les agents' },
                  ...agents.map((agent) => ({
                    value: agent.id,
                    label: agent.full_name || agent.email || agent.id,
                  })),
                ]}
              />
            </div>
            {(tab === 'all' || tab === 'recontact') && (
              <Input
                placeholder="Rechercher nom, téléphone, CNI, statut…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-9 text-xs border-slate-200 w-full sm:w-64 bg-white"
              />
            )}
            <Button
              type="button"
              onClick={() => setIsExcelModalOpen(true)}
              className="h-9 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <FileSpreadsheet className="h-4 w-4" />
              Importer Excel
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsExportModalOpen(true)}
              className="h-9 text-xs flex items-center gap-1.5 border-slate-200 hover:bg-slate-50 shrink-0 font-bold text-slate-700 cursor-pointer"
            >
              <FileDown className="h-4 w-4 text-blue-600" />
              Exporter (PDF / Excel)
            </Button>
            {tab === 'recontact' && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsExportModalOpen(true)}
                  className="h-9 text-xs text-red-700 border-red-200 hover:bg-red-50 shrink-0 font-bold cursor-pointer"
                >
                  <FileDown className="h-4 w-4 mr-1 text-red-600" />
                  PDF
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsExportModalOpen(true)}
                  className="h-9 text-xs text-emerald-700 border-emerald-200 hover:bg-emerald-50 shrink-0 font-bold cursor-pointer"
                >
                  <FileSpreadsheet className="h-4 w-4 mr-1 text-emerald-600" />
                  Excel
                </Button>
              </>
            )}
          </div>
        </div>

        {/* Sous-barre de sélection de période & date pour les échéances concurrentes */}
        {tab === 'recontact' && (
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-amber-50/70 border border-amber-200/80 rounded-2xl backdrop-blur-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-amber-950 flex items-center gap-1.5 mr-1">
                <Calendar className="h-4 w-4 text-amber-700" />
                Échéance dans l&apos;autre assurance :
              </span>

              {/* Sélecteur de période : 1 semaine, 2 semaines, 3 semaines, 1 mois, Toutes */}
              <div className="inline-flex rounded-xl p-1 bg-white border border-amber-200/80 shadow-2xs gap-1">
                {[
                  { label: '1 semaine', days: 7, desc: '≤ 7 jours' },
                  { label: '2 semaines', days: 14, desc: '≤ 14 jours' },
                  { label: '3 semaines', days: 21, desc: '≤ 21 jours' },
                  { label: '1 mois', days: 30, desc: '≤ 30 jours' },
                  { label: 'Toutes dates', days: null, desc: 'Illimité' },
                ].map((item) => {
                  const isActive = periodFilter === item.days && !expiryDateFilter
                  return (
                    <button
                      key={String(item.days)}
                      type="button"
                      onClick={() => {
                        setPeriodFilter(item.days)
                        setExpiryDateFilter('')
                      }}
                      title={item.desc}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        isActive
                          ? 'bg-amber-600 text-white shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                      }`}
                    >
                      {item.label}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Filtre sur une date précise */}
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold text-amber-950 shrink-0">
                Filtre sur une date :
              </span>
              <div className="relative flex items-center">
                <Input
                  type="date"
                  value={expiryDateFilter}
                  onChange={(e) => {
                    setExpiryDateFilter(e.target.value)
                  }}
                  className="h-8 text-xs bg-white border-amber-200 pr-7 w-38"
                />
                {expiryDateFilter && (
                  <button
                    type="button"
                    onClick={() => setExpiryDateFilter('')}
                    className="absolute right-2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    title="Effacer le filtre date"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              {(expiryDateFilter || periodFilter !== 30) && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setPeriodFilter(30)
                    setExpiryDateFilter('')
                  }}
                  className="h-8 px-2 text-xs text-amber-900 hover:bg-amber-100 font-bold"
                >
                  Réinitialiser
                </Button>
              )}
            </div>
          </div>
        )}

        {tab === 'all' || tab === 'recontact' ? (
          <div className="bg-white/95 backdrop-blur-xl rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h3 className="text-sm font-bold text-slate-900">
                {tab === 'recontact'
                  ? `À relancer : fin de contrat chez un autre prestataire (${
                      expiryDateFilter
                        ? `échéance le ${new Date(expiryDateFilter).toLocaleDateString('fr-FR')}`
                        : periodFilter
                          ? `≤ ${periodFilter} jours`
                          : 'toutes dates'
                    }) — pour en faire un client`
                  : "Prospects de l'agence"}
              </h3>
            </div>

            {loadingProspects || (tab === 'recontact' && loadingRecontacts) ? (
              <div className="py-20 text-center text-gray-400 font-medium">
                Chargement des prospects...
              </div>
            ) : filteredProspects.length === 0 ? (
              <div className="py-20 text-center text-gray-400">
                <Users className="h-12 w-12 mx-auto text-gray-300 mb-3" />
                <p className="text-sm font-semibold">
                  {tab === 'recontact'
                    ? 'Aucun prospect à recontacter dans les 30 jours'
                    : 'Aucun prospect trouvé'}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-slate-500 uppercase tracking-wider">
                      <th className="py-3 pr-4 font-bold">Nom</th>
                      <th className="py-3 pr-4 font-bold">Téléphone</th>
                      <th className="py-3 pr-4 font-bold">CNI</th>
                      <th className="py-3 pr-4 font-bold">Devis</th>
                      {tab === 'recontact' && (
                        <>
                          <th className="py-3 pr-4 font-bold">Prestataire actuel</th>
                          <th className="py-3 pr-4 font-bold">Fin de contrat</th>
                        </>
                      )}
                      <th className="py-3 pr-4 font-bold">Statut</th>
                      <th className="py-3 pr-4 font-bold">Agent</th>
                      <th className="py-3 pr-4 font-bold">Créé le</th>
                      <th className="py-3 font-bold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {filteredProspects.map((p) => {
                      const canConvert = !BLOCKED_CONVERT_STATUSES.has(p.status)
                      const canMarkInterested = !['CONVERTI', 'INTERESSE', 'EN_ATTENTE_VALIDATION'].includes(
                        p.status,
                      )
                      return (
                        <tr key={p.id} className="hover:bg-slate-50/80">
                          <td className="py-3 pr-4 font-semibold text-slate-900">
                            {p.full_name || 'Sans nom'}
                          </td>
                          <td className="py-3 pr-4 text-slate-600 font-mono">{p.phone || '—'}</td>
                          <td className="py-3 pr-4 text-slate-600 font-mono">
                            {p.cni_number || '—'}
                          </td>
                          <td className="py-3 pr-4 text-emerald-700 font-semibold">
                            {p.quote_total != null ? formatFcfa(p.quote_total) : '—'}
                          </td>
                          {tab === 'recontact' && (
                            <>
                              <td className="py-3 pr-4 text-slate-700">
                                {p.external_insurer_name || '—'}
                              </td>
                              <td className="py-3 pr-4 text-amber-700 font-semibold">
                                {formatExpiry(p.external_policy_expires_on)}
                              </td>
                            </>
                          )}
                          <td className="py-3 pr-4">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold ${statusBadgeClass(
                                p.status,
                              )}`}
                              title={p.rejection_reason ? `Motif de rejet : ${p.rejection_reason}` : undefined}
                            >
                              {p.status}
                            </span>
                            {p.status === 'REJETEE' && p.rejection_reason && (
                              <span className="block text-[10px] text-rose-600 font-medium truncate max-w-[150px]" title={p.rejection_reason}>
                                {p.rejection_reason}
                              </span>
                            )}
                          </td>
                          <td className="py-3 pr-4 text-slate-600">
                            {resolveAgentLabel(p.agent_id)}
                          </td>
                          <td className="py-3 pr-4 text-slate-500">
                            {p.created_at
                              ? new Date(p.created_at).toLocaleDateString('fr-FR')
                              : '—'}
                          </td>
                          <td className="py-3 text-right">
                            <RoleGuard permission="agency:mutate" fallback={null}>
                              <div className="flex flex-wrap justify-end gap-1.5">
                                {canMarkInterested && (
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="text-xs"
                                    onClick={() => openInterestedDialog(p)}
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5 mr-1 text-emerald-600" />
                                    Intéressé
                                  </Button>
                                )}
                                {canConvert && (
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="text-xs"
                                    onClick={() => openConvertDialog(p)}
                                  >
                                    <ArrowRightLeft className="h-3.5 w-3.5 mr-1" />
                                    Convertir
                                  </Button>
                                )}
                              </div>
                            </RoleGuard>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-gray-100 p-6">
            {loadingPending ? (
              <div className="py-20 text-center text-gray-400 font-medium">
                Chargement des demandes en cours...
              </div>
            ) : safePendingRequests.length === 0 ? (
              <div className="py-20 text-center text-gray-400">
                <UserCheck className="h-12 w-12 mx-auto text-gray-300 mb-3" />
                <p className="text-sm font-semibold">Aucune demande en attente</p>
              </div>
            ) : (
              <div className="space-y-4">
                {safePendingRequests.map((req) => {
                  const agentId = req.agent_id || req.prospect?.agent_id
                  const agentLabel =
                    req.agent?.full_name || resolveAgentLabel(agentId)
                  const cni = conversionCni(req)
                  const quoteTotal =
                    req.desired_contract?.quote_total ?? req.prospect?.quote_total
                  const insurerName = req.desired_contract?.insurer_name
                  const vehicle = req.desired_contract?.vehicle
                  return (
                    <div
                      key={req.id}
                      className="p-5 border border-gray-100 rounded-2xl bg-gray-50/20 flex flex-col md:flex-row md:items-center justify-between gap-6"
                    >
                      <div className="space-y-2">
                        <span className="text-[10px] text-gray-400 uppercase font-bold tracking-wider">
                          Demande #{req.id.substring(0, 8).toUpperCase()}
                        </span>
                        <h4 className="font-bold text-sm text-gray-900">
                          {conversionDisplayName(req)}
                        </h4>
                        <span className="text-xs text-gray-500 block">
                          Tél. {conversionPhone(req)}
                          {cni ? ` | CNI ${cni}` : ''}
                        </span>
                        {quoteTotal != null && (
                          <span className="text-xs text-emerald-700 font-semibold block">
                            Devis : {formatFcfa(quoteTotal)}
                            {insurerName ? ` · ${insurerName}` : ''}
                          </span>
                        )}
                        {(vehicle?.marque || vehicle?.immatriculation) && (
                          <span className="text-xs text-slate-600 block">
                            Véhicule :{' '}
                            {[vehicle?.marque, vehicle?.immatriculation]
                              .filter(Boolean)
                              .join(' · ')}
                          </span>
                        )}
                        <span className="text-xs text-slate-700 font-semibold block">
                          Agent : {agentLabel}
                          {req.agent?.phone ? ` · ${req.agent.phone}` : ''}
                        </span>
                        {req.payment_mode === 'MANUAL_PAYMENT' && (
                          <span className="text-[11px] text-amber-700 bg-amber-50 border border-amber-100 rounded-lg px-2 py-1 inline-block">
                            Paiement manuel — ref. attendue : {req.payment_reference || '—'}
                            {req.payment_amount != null && ` (${formatFcfa(req.payment_amount)})`}
                          </span>
                        )}
                      </div>

                      {rejectingId === req.id ? (
                        <form
                          onSubmit={(e) => handleRejectSubmit(e, req.id)}
                          className="flex items-center gap-2 w-full md:w-auto"
                        >
                          <Input
                            placeholder="Motif du rejet..."
                            value={rejectMotif}
                            onChange={(e) => setRejectMotif(e.target.value)}
                            className="h-10 text-xs border-gray-200 w-full md:w-60 bg-white"
                            required
                          />
                          <Button
                            type="submit"
                            variant="destructive"
                            size="sm"
                            disabled={rejectMutation.isPending}
                            isLoading={rejectMutation.isPending}
                          >
                            Valider rejet
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setRejectingId(null)}
                          >
                            Annuler
                          </Button>
                        </form>
                      ) : (
                        <RoleGuard permission="agency:mutate" fallback={null}>
                          <div className="flex gap-2 shrink-0">
                            <Button
                              onClick={() => {
                                setApprovingRequest(req)
                                setApprovalCode('')
                                setApprovalPaymentRef(req.payment_reference || '')
                                const defAmt =
                                  req.payment_amount ??
                                  req.desired_contract?.quote_total ??
                                  req.prospect?.quote_total ??
                                  ''
                                setApprovalPaymentAmount(defAmt ? String(defAmt) : '')
                                setApprovalPaymentMode(
                                  req.payment_mode === 'MANUAL_PAYMENT'
                                    ? 'MANUAL_PAYMENT'
                                    : 'ESPECES',
                                )
                                setApprovalPaymentAction(
                                  req.payment_mode === 'UNPAID' ? 'pay_now' : 'leave_unpaid',
                                )
                              }}
                              disabled={approveMutation.isPending}
                              variant="outline"
                              size="sm"
                            >
                              <Eye className="h-4 w-4 mr-1.5" />
                              Consulter
                            </Button>
                            <Button
                              type="button"
                              variant="destructive"
                              size="sm"
                              onClick={() => {
                                setRejectingId(req.id)
                                setRejectMotif('')
                              }}
                            >
                              <X className="h-4 w-4 mr-1.5" />
                              Rejeter
                            </Button>
                          </div>
                        </RoleGuard>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modal marquer intéressé */}
      {interestedProspect && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <Card className="w-full max-w-lg bg-white border border-gray-100 shadow-2xl rounded-2xl max-h-[90vh] overflow-y-auto scrollbar-hide">
            <CardContent className="pt-6 space-y-4">
              <div className="pb-2 border-b border-gray-50">
                <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wider">
                  Marquer intéressé — {interestedProspect.full_name}
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  CNI + paramètres tarifaires CIMA. Le devis se calcule automatiquement.
                </p>
                <p className="text-xs font-semibold text-blue-700 mt-2">
                  Politique agents : {policyLabel}
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
                  Le devis utilise les frais / barème de l’assureur sélectionné (MANUEL) ou le
                  meilleur PTTC (AUTO).
                </p>
              </div>
              <form onSubmit={handleMarkInterestedSubmit} className="space-y-4">
                <TariffFields
                  form={tariffForm}
                  setForm={setTariffForm}
                  categories={categories}
                  zones={zones}
                  durations={durations}
                />
                {canComputeQuote(tariffForm) && !liveQuote && !quoteError && (
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Calcul du devis…
                  </div>
                )}
                {quoteError && (
                  <p className="text-xs text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">
                    {quoteError}
                  </p>
                )}
                {liveQuote && (
                  <p className="text-xs font-semibold text-emerald-700">
                    Assureur du devis :{' '}
                    {liveQuote.breakdown?.insurer_name ||
                      liveQuote.comparison?.find((c) => c.insurer_id === liveQuote.insurer_id)
                        ?.insurer_name ||
                      '—'}
                  </p>
                )}
                <QuoteBreakdownView
                  breakdown={liveQuote?.breakdown}
                  lineItems={liveQuote?.line_items}
                  insurerName={liveQuote?.insurer_name || liveQuote?.best_insurer_name}
                  total={liveQuote?.total}
                  comparison={liveQuote?.comparison}
                />
                <div className="flex gap-2 justify-end pt-2">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      setInterestedProspect(null)
                      setTariffForm(emptyTariffForm())
                      setLiveQuote(null)
                      setQuoteError(null)
                    }}
                  >
                    Annuler
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    disabled={markInterestedMutation.isPending || !liveQuote}
                    isLoading={markInterestedMutation.isPending}
                  >
                    Enregistrer INTERESSE
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Modal conversion directe */}
      {convertingProspect && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <Card className="w-full max-w-lg bg-white border border-gray-100 shadow-2xl rounded-2xl max-h-[90vh] overflow-y-auto scrollbar-hide">
            <CardContent className="pt-6 space-y-4">
              <div className="pb-2 border-b border-gray-50">
                <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wider">
                  Convertir le prospect
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Agent : <strong>{resolveAgentLabel(convertingProspect.agent_id)}</strong>
                </p>
                {convertingProspect.quote_total != null && (
                  <p className="text-xs text-emerald-700 font-semibold mt-1">
                    Devis enregistré : {formatFcfa(convertingProspect.quote_total)}
                  </p>
                )}
              </div>

              <form onSubmit={handleConvertSubmit} className="space-y-3">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                    Nom complet *
                  </label>
                  <Input
                    value={convertForm.full_name}
                    onChange={(e) =>
                      setConvertForm({ ...convertForm, full_name: e.target.value })
                    }
                    className="h-10 text-xs border-gray-200"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                    Téléphone *
                  </label>
                  <PhoneField
                    value={convertForm.phone}
                    onChange={(phone) => setConvertForm({ ...convertForm, phone })}
                    country={convertForm.country_code}
                    onCountryChange={(country) =>
                      setConvertForm({ ...convertForm, country_code: country })
                    }
                    required
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                    N° CNI *
                  </label>
                  <Input
                    value={convertForm.cni_number}
                    onChange={(e) =>
                      setConvertForm({ ...convertForm, cni_number: e.target.value })
                    }
                    className="h-10 text-xs border-gray-200 font-mono"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                    Code validation admin (6 chiffres) *
                  </label>
                  <Input
                    value={convertForm.validation_code}
                    onChange={(e) =>
                      setConvertForm({
                        ...convertForm,
                        validation_code: e.target.value.replace(/\D/g, '').slice(0, 6),
                      })
                    }
                    maxLength={6}
                    className="h-10 text-xs border-gray-200 font-mono tracking-widest"
                    required
                  />
                </div>

                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider pt-1">
                  Véhicule (optionnel)
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    placeholder="Marque"
                    value={convertForm.marque}
                    onChange={(e) =>
                      setConvertForm({ ...convertForm, marque: e.target.value })
                    }
                    className="h-10 text-xs border-gray-200"
                  />
                  <Input
                    placeholder="Immatriculation"
                    value={convertForm.immatriculation}
                    onChange={(e) =>
                      setConvertForm({ ...convertForm, immatriculation: e.target.value })
                    }
                    className="h-10 text-xs border-gray-200"
                  />
                  <div className="space-y-1">
                    <Input
                      placeholder="N° châssis (17 car. VIN)"
                      value={convertForm.chassis_num}
                      onChange={(e) => {
                        const chassis_num = normalizeChassis(e.target.value).slice(0, 17)
                        setConvertForm({ ...convertForm, chassis_num })
                        setConvertFieldErrors((prev) => {
                          if (!prev.chassis_num) return prev
                          const next = { ...prev }
                          delete next.chassis_num
                          return next
                        })
                      }}
                      maxLength={17}
                      className={`h-10 text-xs border-gray-200 font-mono ${
                        convertFieldErrors.chassis_num ? 'border-red-400' : ''
                      }`}
                    />
                    <p className="text-[10px] text-slate-400">
                      Exactement 17 caractères alphanumériques (VIN)
                    </p>
                    {convertFieldErrors.chassis_num && (
                      <p className="text-[11px] text-red-600">{convertFieldErrors.chassis_num}</p>
                    )}
                  </div>
                  <Input
                    type="number"
                    placeholder="Puissance CV"
                    value={convertForm.puissance_cv}
                    onChange={(e) =>
                      setConvertForm({ ...convertForm, puissance_cv: e.target.value })
                    }
                    className="h-10 text-xs border-gray-200"
                  />
                </div>
                {Object.entries(convertFieldErrors)
                  .filter(([key]) => key !== 'chassis_num')
                  .map(([key, msg]) => (
                    <p key={key} className="text-[11px] text-red-600">
                      {key} : {msg}
                    </p>
                  ))}

                <div className="flex gap-2 justify-end pt-3">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      setConvertingProspect(null)
                      setConvertForm(emptyConvertForm())
                      setConvertFieldErrors({})
                    }}
                  >
                    Annuler
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    disabled={convertMutation.isPending}
                    isLoading={convertMutation.isPending}
                  >
                    Convertir
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Modal consultation + approbation conversion */}
      {approvingRequest && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <Card className="w-full max-w-2xl bg-white border border-gray-100 shadow-2xl rounded-2xl max-h-[92vh] overflow-hidden flex flex-col">
            <CardContent className="pt-6 space-y-4 flex flex-col min-h-0">
              <div className="pb-2 border-b border-gray-50 shrink-0">
                <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wider">
                  Revue avant validation
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Demande #{approvingRequest.id.substring(0, 8).toUpperCase()} —{' '}
                  {conversionDisplayName(approvingRequest)}
                </p>
                <p className="text-[11px] text-slate-400 mt-1">
                  Consultez le prospect, l&apos;agent et le contrat souhaité avant
                  d&apos;approuver.
                </p>
              </div>

              <ConversionReviewPanel
                req={approvingRequest}
                agentFallbackLabel={resolveAgentLabel(
                  approvingRequest.agent_id || approvingRequest.prospect?.agent_id,
                )}
              />

              {approvingRequest.prospect?.client_id && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-start gap-2.5">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-red-600 mt-0.5" />
                  <div>
                    <p className="font-semibold text-red-800">Ce contact est déjà client de l&apos;agence</p>
                    <p className="text-[11px] text-red-600 mt-0.5">
                      On ne peut pas convertir un prospect qui est déjà client. Ce prospect est déjà lié à un dossier client existant ({approvingRequest.prospect.client_id}).
                    </p>
                  </div>
                </div>
              )}

              <form
                onSubmit={handleApproveSubmit}
                className="space-y-3 border-t border-gray-100 pt-4 shrink-0"
              >
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">
                    Code validation (6 chiffres) *
                  </label>
                  <Input
                    value={approvalCode}
                    onChange={(e) =>
                      setApprovalCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                    }
                    maxLength={6}
                    className="h-10 text-xs font-mono tracking-widest"
                    required
                  />
                </div>
                {/* Gestion et vérification des paiements */}
                {approvingRequest.payment_mode === 'MANUAL_PAYMENT' ? (
                  <div className="space-y-2 p-3 bg-blue-50/60 border border-blue-200/80 rounded-xl">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-blue-900 uppercase tracking-wider">
                        Vérification paiement agent
                      </span>
                      <span className="text-[10px] font-medium bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full">
                        Paiement manuel déclaré
                      </span>
                    </div>
                    <div className="text-xs text-blue-950/80 space-y-0.5">
                      <p>
                        Montant déclaré :{' '}
                        <strong className="font-semibold">
                          {approvingRequest.payment_amount != null
                            ? formatFcfa(approvingRequest.payment_amount)
                            : approvingRequest.desired_contract?.quote_total != null
                            ? formatFcfa(approvingRequest.desired_contract.quote_total)
                            : 'Non précisé'}
                        </strong>
                      </p>
                      {approvingRequest.payment_date && (
                        <p>
                          Date déclarée : <strong>{approvingRequest.payment_date}</strong>
                        </p>
                      )}
                      {approvingRequest.payment_reference && (
                        <p>
                          Réf. déclarée :{' '}
                          <strong className="font-mono">{approvingRequest.payment_reference}</strong>
                        </p>
                      )}
                    </div>
                    <div className="space-y-1 pt-1">
                      <label className="text-[10px] font-bold text-gray-700 uppercase tracking-wider block">
                        Confirmer la référence paiement reçue *
                      </label>
                      <Input
                        value={approvalPaymentRef}
                        onChange={(e) => setApprovalPaymentRef(e.target.value)}
                        placeholder={approvingRequest.payment_reference || 'Ex: RECU-2026-001'}
                        className="h-9 text-xs font-mono"
                        required
                      />
                      <p className="text-[10px] text-slate-500">
                        Vérifiez que la référence reçue en caisse ou relevé correspond à la déclaration.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3 p-3 bg-amber-50/60 border border-amber-200/80 rounded-xl">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-amber-900 uppercase tracking-wider">
                        Statut paiement : Non payé (par l&apos;agent)
                      </span>
                      <span className="text-[10px] font-medium bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full">
                        À régler
                      </span>
                    </div>
                    <p className="text-xs text-amber-900/80">
                      L&apos;agent a coché « Non payé ». Souhaitez-vous encaisser le règlement maintenant avant de valider la conversion ?
                    </p>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setApprovalPaymentAction('pay_now')}
                        className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold border transition ${
                          approvalPaymentAction === 'pay_now'
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                            : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                        }`}
                      >
                        Encaisser le paiement maintenant
                      </button>
                      <button
                        type="button"
                        onClick={() => setApprovalPaymentAction('leave_unpaid')}
                        className={`py-1.5 px-3 rounded-lg text-xs font-semibold border transition ${
                          approvalPaymentAction === 'leave_unpaid'
                            ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                            : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                        }`}
                      >
                        Laisser en attente (non soldé)
                      </button>
                    </div>

                    {approvalPaymentAction === 'pay_now' && (
                      <div className="space-y-2 pt-2 border-t border-amber-200/60">
                        <div className="grid grid-cols-2 gap-2">
                          <div className="space-y-1">
                            <label className="text-[10px] font-bold text-gray-600 uppercase tracking-wider block">
                              Mode de règlement *
                            </label>
                            <select
                              value={approvalPaymentMode}
                              onChange={(e) => setApprovalPaymentMode(e.target.value)}
                              className="w-full h-9 rounded-md border border-gray-200 bg-white px-2 text-xs focus:ring-1 focus:ring-emerald-500"
                            >
                              <option value="ESPECES">Espèces (Caisse)</option>
                              <option value="ORANGE_MONEY">Orange Money</option>
                              <option value="MTN_MOMO">MTN Mobile Money</option>
                              <option value="VIREMENT">Virement bancaire</option>
                              <option value="CHEQUE">Chèque</option>
                            </select>
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] font-bold text-gray-600 uppercase tracking-wider block">
                              Montant réglé (FCFA) *
                            </label>
                            <Input
                              type="number"
                              value={approvalPaymentAmount}
                              onChange={(e) => setApprovalPaymentAmount(e.target.value)}
                              placeholder="Montant"
                              className="h-9 text-xs"
                              required
                            />
                          </div>
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-gray-600 uppercase tracking-wider block">
                            Référence / N° Reçu de caisse *
                          </label>
                          <Input
                            value={approvalPaymentRef}
                            onChange={(e) => setApprovalPaymentRef(e.target.value)}
                            placeholder="Ex: RECU-CAISSE-2026-0042 ou Réf transaction MM"
                            className="h-9 text-xs font-mono"
                            required
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}
                <div className="flex gap-2 justify-end pt-2">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      setApprovingRequest(null)
                      setApprovalCode('')
                      setApprovalPaymentRef('')
                    }}
                  >
                    Fermer
                  </Button>
                  <Button
                    type="submit"
                    variant="success"
                    disabled={approveMutation.isPending || Boolean(approvingRequest.prospect?.client_id)}
                    isLoading={approveMutation.isPending}
                  >
                    <Check className="h-4 w-4 mr-1.5" />
                    Approuver la conversion
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}
      {/* Excel Import Modal */}
      <ExcelImportModal
        entityType="prospects"
        isOpen={isExcelModalOpen}
        onClose={() => setIsExcelModalOpen(false)}
        onSuccess={() => queryClient.invalidateQueries({ queryKey: ['prospects'] })}
      />
      {/* Export Prospects Modal */}
      <ExportProspectsModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        agents={Array.isArray(agents) ? agents : []}
        allProspects={safeProspects}
        defaultAgentId={agentFilter}
        defaultDays={periodFilter}
        defaultExpiryDate={expiryDateFilter}
      />
    </div>
  )
}

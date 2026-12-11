'use client'

export const dynamic = 'force-dynamic'

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, use, useRef, useEffect, useMemo, type ReactNode } from 'react'
import dynamicImport from 'next/dynamic'
import {
  expertApi,
  expertDocumentBffUrl,
  ExpertClaimDetail,
  MobiAssurApiError,
  SubmitExpertReportPayload,
} from '@/lib/api/mobi-assur'
import { ExpertPortalNotice, ExpertPortalShell } from '@/components/expert/ExpertPortalShell'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { toast } from 'sonner'
import type { LucideIcon } from 'lucide-react'
import {
  Car,
  FileText,
  AlertTriangle,
  Clock,
  Calendar,
  CheckCircle2,
  Loader2,
  ShieldAlert,
  X,
  Send,
  Wrench,
  Check,
  FileSpreadsheet,
  Maximize2,
  ChevronRight,
  ChevronLeft,
  Plus,
  Trash2,
  Printer,
  ShieldCheck,
  FileCheck2,
  PenTool,
  RotateCcw,
  Info,
  ClipboardList,
  Scale,
  Camera,
  MapPin,
  Image as ImageIcon,
} from 'lucide-react'

const SinistreMapPreview = dynamicImport(
  () => import('@/components/dashboard/SinistreMapPreview'),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-44 w-full items-center justify-center rounded-lg bg-slate-50 text-xs text-slate-400">
        Chargement de la carte…
      </div>
    ),
  }
)

const SELECT_CLASS =
  'h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none transition-colors focus:border-[#1b365d] focus:ring-2 focus:ring-[#1b365d]/15'
const TEXTAREA_CLASS =
  'w-full rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-800 placeholder:text-slate-400 outline-none transition-colors focus:border-[#1b365d] focus:ring-2 focus:ring-[#1b365d]/15'

function formatFCFA(val?: number | string | null): string {
  if (val == null || val === '') return '0 FCFA'
  const num = typeof val === 'string' ? parseFloat(val.replace(/\s+/g, '')) : val
  if (isNaN(num)) return '0 FCFA'
  return `${Math.round(num).toLocaleString('fr-FR')} FCFA`
}

function formatDate(iso?: string | null): string {
  if (!iso) return 'Date non précisée'
  try {
    const d = new Date(iso)
    if (isNaN(d.getTime())) return iso
    return d.toLocaleDateString('fr-FR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return iso
  }
}

export type ChiffrageCategory = 'PIECE' | 'TOLERIE' | 'PEINTURE' | 'MECANIQUE' | 'CONTROLE'

export interface ChiffrageLineItem {
  id: string
  type: ChiffrageCategory
  designation: string
  refOem: string
  quantite: number
  prixUnitaire: number
  tempsMO: number
  tauxHoraire: number
  vetusteTaux: number
}

export interface StructuredExpertReport {
  version: '2.0_CIMA_PRO'
  expertName: string
  expertCabinet: string
  expertAgreation: string
  vin: string
  kilometrage: string
  energie: string
  genreVehicule: string
  concordance: 'CONCORDANT' | 'PARTIEL' | 'NON_CONCORDANT'
  pointChoc: string
  etatCirculation: 'ROULANT' | 'NON_ROULANT' | 'VGE_DANGER'
  concordanceNotes: string
  lineItems: ChiffrageLineItem[]
  valeurVenale: number
  valeurEpave: number
  dureeImmobilisation: number
  reparable: boolean
  isVge: boolean
  observations: string
  signatureDataUrl?: string
  signedAt?: string
}

function isExpertReportSubmitted(claim: ExpertClaimDetail): boolean {
  if (claim.report_submitted === true) return true
  if (claim.status === 'RAPPORT_DEPOSE') return true
  return claim.chiffrage_expert != null && claim.chiffrage_expert > 0
}

function applyStructuredReportToForm(
  parsed: StructuredExpertReport,
  setters: {
    setExpertName: (v: string) => void
    setExpertCabinet: (v: string) => void
    setExpertAgreation: (v: string) => void
    setVin: (v: string) => void
    setKilometrage: (v: string) => void
    setEnergie: (v: string) => void
    setGenreVehicule: (v: string) => void
    setConcordance: (v: 'CONCORDANT' | 'PARTIEL' | 'NON_CONCORDANT') => void
    setPointChoc: (v: string) => void
    setEtatCirculation: (v: 'ROULANT' | 'NON_ROULANT' | 'VGE_DANGER') => void
    setConcordanceNotes: (v: string) => void
    setLineItems: (v: ChiffrageLineItem[]) => void
    setValeurVenale: (v: string) => void
    setValeurEpave: (v: string) => void
    setDureeImmobilisation: (v: string) => void
    setIsVge: (v: boolean) => void
    setReparable: (v: boolean) => void
    setObservations: (v: string) => void
    setSignatureDataUrl: (v: string) => void
  },
): void {
  if (parsed.expertName) setters.setExpertName(parsed.expertName)
  if (parsed.expertCabinet) setters.setExpertCabinet(parsed.expertCabinet)
  if (parsed.expertAgreation) setters.setExpertAgreation(parsed.expertAgreation)
  if (parsed.vin) setters.setVin(parsed.vin)
  if (parsed.kilometrage) setters.setKilometrage(parsed.kilometrage)
  if (parsed.energie) setters.setEnergie(parsed.energie)
  if (parsed.genreVehicule) setters.setGenreVehicule(parsed.genreVehicule)
  if (parsed.concordance) setters.setConcordance(parsed.concordance)
  if (parsed.pointChoc) setters.setPointChoc(parsed.pointChoc)
  if (parsed.etatCirculation) setters.setEtatCirculation(parsed.etatCirculation)
  if (parsed.concordanceNotes) setters.setConcordanceNotes(parsed.concordanceNotes)
  if (parsed.lineItems?.length) setters.setLineItems(parsed.lineItems)
  if (parsed.valeurVenale) setters.setValeurVenale(String(parsed.valeurVenale))
  if (parsed.valeurEpave) setters.setValeurEpave(String(parsed.valeurEpave))
  if (parsed.dureeImmobilisation) setters.setDureeImmobilisation(String(parsed.dureeImmobilisation))
  if (parsed.isVge != null) setters.setIsVge(parsed.isVge)
  if (parsed.reparable != null) setters.setReparable(parsed.reparable)
  if (parsed.observations) setters.setObservations(parsed.observations)
  if (parsed.signatureDataUrl) setters.setSignatureDataUrl(parsed.signatureDataUrl)
}

const TEMPLATES_CHIFFRAGE: Record<string, { label: string; items: Omit<ChiffrageLineItem, 'id'>[] }> = {
  choc_avant: {
    label: 'Choc avant',
    items: [
      { type: 'PIECE', designation: 'Bouclier / Pare-chocs avant d\'origine', refOem: 'OEM-52119', quantite: 1, prixUnitaire: 135000, tempsMO: 1.5, tauxHoraire: 12000, vetusteTaux: 0 },
      { type: 'PIECE', designation: 'Bloc optique droit LED', refOem: 'OEM-81110', quantite: 1, prixUnitaire: 110000, tempsMO: 0.8, tauxHoraire: 12000, vetusteTaux: 0 },
      { type: 'TOLERIE', designation: 'Redressage traverse inférieure & jupe', refOem: 'MO-TOL', quantite: 1, prixUnitaire: 0, tempsMO: 3.5, tauxHoraire: 12000, vetusteTaux: 0 },
      { type: 'PEINTURE', designation: 'Peinture complète bouclier avant (vernis bicouche)', refOem: 'ING-PEINT', quantite: 1, prixUnitaire: 40000, tempsMO: 2.5, tauxHoraire: 12000, vetusteTaux: 0 },
    ],
  },
  choc_arriere: {
    label: 'Choc arrière',
    items: [
      { type: 'PIECE', designation: 'Pare-chocs arrière complet', refOem: 'OEM-52159', quantite: 1, prixUnitaire: 120000, tempsMO: 1.2, tauxHoraire: 12000, vetusteTaux: 0 },
      { type: 'PIECE', designation: 'Feu arrière gauche', refOem: 'OEM-81561', quantite: 1, prixUnitaire: 65000, tempsMO: 0.5, tauxHoraire: 12000, vetusteTaux: 0 },
      { type: 'TOLERIE', designation: 'Débosselage plancher de coffre et jupe AR', refOem: 'MO-TOL', quantite: 1, prixUnitaire: 0, tempsMO: 3.0, tauxHoraire: 12000, vetusteTaux: 0 },
      { type: 'PEINTURE', designation: 'Peinture bouclier arrière & retouche malle', refOem: 'ING-PEINT', quantite: 1, prixUnitaire: 35000, tempsMO: 2.0, tauxHoraire: 12000, vetusteTaux: 0 },
    ],
  },
  choc_lateral: {
    label: 'Choc latéral',
    items: [
      { type: 'PIECE', designation: 'Coque et miroir rétroviseur extérieur', refOem: 'OEM-87910', quantite: 1, prixUnitaire: 55000, tempsMO: 0.6, tauxHoraire: 12000, vetusteTaux: 0 },
      { type: 'TOLERIE', designation: 'Débosselage panneau portière avant et aile', refOem: 'MO-TOL', quantite: 1, prixUnitaire: 0, tempsMO: 5.0, tauxHoraire: 12000, vetusteTaux: 0 },
      { type: 'PEINTURE', designation: 'Peinture et raccord aile + portière', refOem: 'ING-PEINT', quantite: 1, prixUnitaire: 55000, tempsMO: 3.0, tauxHoraire: 12000, vetusteTaux: 0 },
    ],
  },
}

const STEPS: { n: 1 | 2 | 3 | 4; label: string; icon: LucideIcon }[] = [
  { n: 1, label: 'Identification', icon: Car },
  { n: 2, label: 'Chiffrage', icon: ClipboardList },
  { n: 3, label: 'Analyse', icon: Scale },
  { n: 4, label: 'Signature', icon: PenTool },
]

function Field({
  label,
  required,
  hint,
  children,
}: {
  label: string
  required?: boolean
  hint?: string
  children: ReactNode
}) {
  return (
    <div>
      <label className="mb-1.5 block text-sm font-medium text-slate-700">
        {label}
        {required ? <span className="ml-0.5 text-red-500">*</span> : null}
      </label>
      {children}
      {hint ? <p className="mt-1 text-xs text-slate-500">{hint}</p> : null}
    </div>
  )
}

function Panel({
  title,
  icon: Icon,
  action,
  children,
}: {
  title: string
  icon?: LucideIcon
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3">
        <h2 className="flex min-w-0 items-center gap-2 text-[15px] font-semibold text-slate-900">
          {Icon ? <Icon className="h-4 w-4 shrink-0 text-slate-500" strokeWidth={1.75} /> : null}
          <span className="truncate">{title}</span>
        </h2>
        {action}
      </div>
      <div className="p-5">{children}</div>
    </section>
  )
}

function SignatureCanvas({
  value,
  onChange,
  disabled = false,
}: {
  value?: string
  onChange: (val: string) => void
  disabled?: boolean
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const isDrawing = useRef<boolean>(false)
  const [hasStroke, setHasStroke] = useState<boolean>(Boolean(value))

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const ratio = Math.max(window.devicePixelRatio || 1, 1)
    const rect = canvas.getBoundingClientRect()
    canvas.width = rect.width * ratio
    canvas.height = rect.height * ratio
    ctx.scale(ratio, ratio)

    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, rect.width, rect.height)

    if (value) {
      const img = new Image()
      img.onload = () => {
        ctx.drawImage(img, 0, 0, rect.width, rect.height)
      }
      img.src = value
    }
  }, [])

  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (disabled) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    isDrawing.current = true
    const rect = canvas.getBoundingClientRect()
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY

    ctx.strokeStyle = '#1b365d'
    ctx.lineWidth = 2
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.beginPath()
    ctx.moveTo(clientX - rect.left, clientY - rect.top)
  }

  const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing.current || disabled) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const rect = canvas.getBoundingClientRect()
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY

    ctx.lineTo(clientX - rect.left, clientY - rect.top)
    ctx.stroke()
    setHasStroke(true)
  }

  const stopDrawing = () => {
    if (!isDrawing.current) return
    isDrawing.current = false
    const canvas = canvasRef.current
    if (!canvas) return
    onChange(canvas.toDataURL('image/png'))
  }

  const handleClear = () => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const rect = canvas.getBoundingClientRect()
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, rect.width, rect.height)
    setHasStroke(false)
    onChange('')
  }

  return (
    <div className="space-y-2">
      <div className="relative overflow-hidden rounded-lg border border-slate-200 bg-white">
        <canvas
          ref={canvasRef}
          onMouseDown={startDrawing}
          onMouseMove={draw}
          onMouseUp={stopDrawing}
          onMouseLeave={stopDrawing}
          onTouchStart={startDrawing}
          onTouchMove={draw}
          onTouchEnd={stopDrawing}
          className={`h-36 w-full touch-none ${disabled ? 'cursor-not-allowed opacity-80' : 'cursor-crosshair'}`}
        />
        {!hasStroke && !disabled && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-slate-400">
            <span className="flex items-center gap-2">
              <PenTool className="h-4 w-4" strokeWidth={1.75} />
              Signez ici
            </span>
          </div>
        )}
      </div>
      {!disabled && (
        <div className="flex items-center justify-end">
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
            Effacer
          </button>
        </div>
      )}
    </div>
  )
}

export default function ExpertClaimPortalPage({
  params,
}: {
  params: Promise<{ locale: string; token: string }>
}) {
  const { token: rawToken } = use(params)
  const token = decodeURIComponent(rawToken)
  const queryClient = useQueryClient()

  const [currentStep, setCurrentStep] = useState<1 | 2 | 3 | 4>(1)
  const [isEditingReport, setIsEditingReport] = useState<boolean>(false)
  const [zoomPhotoUrl, setZoomPhotoUrl] = useState<string | null>(null)

  const {
    data: claim,
    isLoading,
    error,
  } = useQuery<ExpertClaimDetail>({
    queryKey: ['expert-claim', token],
    queryFn: () => expertApi.getClaim(token),
    retry: 1,
  })

  const [vin, setVin] = useState<string>('')
  const [kilometrage, setKilometrage] = useState<string>('')
  const [energie, setEnergie] = useState<string>('Essence')
  const [genreVehicule, setGenreVehicule] = useState<string>('VP - Véhicule Particulier')
  const [concordance, setConcordance] = useState<'CONCORDANT' | 'PARTIEL' | 'NON_CONCORDANT'>('CONCORDANT')
  const [pointChoc, setPointChoc] = useState<string>('Face avant')
  const [etatCirculation, setEtatCirculation] = useState<'ROULANT' | 'NON_ROULANT' | 'VGE_DANGER'>('NON_ROULANT')
  const [concordanceNotes, setConcordanceNotes] = useState<string>('')

  const [lineItems, setLineItems] = useState<ChiffrageLineItem[]>([
    {
      id: '1',
      type: 'PIECE',
      designation: 'Pare-chocs / Bouclier avant',
      refOem: 'OEM-52119',
      quantite: 1,
      prixUnitaire: 140000,
      tempsMO: 1.5,
      tauxHoraire: 12000,
      vetusteTaux: 0,
    },
    {
      id: '2',
      type: 'TOLERIE',
      designation: 'Redressage traverse et fixation aile',
      refOem: 'MO-TOL',
      quantite: 1,
      prixUnitaire: 0,
      tempsMO: 3.0,
      tauxHoraire: 12000,
      vetusteTaux: 0,
    },
    {
      id: '3',
      type: 'PEINTURE',
      designation: 'Peinture vernie bouclier avant & apprêt',
      refOem: 'ING-PEINT',
      quantite: 1,
      prixUnitaire: 35000,
      tempsMO: 2.0,
      tauxHoraire: 12000,
      vetusteTaux: 0,
    },
  ])

  const [valeurVenale, setValeurVenale] = useState<string>('')
  const [valeurEpave, setValeurEpave] = useState<string>('')
  const [reparable, setReparable] = useState<boolean>(true)
  const [isVge, setIsVge] = useState<boolean>(false)
  const [dureeImmobilisation, setDureeImmobilisation] = useState<string>('5')
  const [observations, setObservations] = useState<string>('')

  const [expertName, setExpertName] = useState<string>('')
  const [expertCabinet, setExpertCabinet] = useState<string>('Cabinet Bethel Expertises Associés')
  const [expertAgreation, setExpertAgreation] = useState<string>('EXP-CIMA-2026/048')
  const [swornDeclaration, setSwornDeclaration] = useState<boolean>(true)
  const [signatureDataUrl, setSignatureDataUrl] = useState<string>('')

  useEffect(() => {
    if (!claim) return

    const submitted = isExpertReportSubmitted(claim)
    if (submitted) {
      setCurrentStep(4)
      setIsEditingReport(false)
    }

    const formSetters = {
      setExpertName,
      setExpertCabinet,
      setExpertAgreation,
      setVin,
      setKilometrage,
      setEnergie,
      setGenreVehicule,
      setConcordance,
      setPointChoc,
      setEtatCirculation,
      setConcordanceNotes,
      setLineItems,
      setValeurVenale,
      setValeurEpave,
      setDureeImmobilisation,
      setIsVge,
      setReparable,
      setObservations,
      setSignatureDataUrl,
    }

    if (claim.expert_name) {
      setExpertName(claim.expert_name)
    }

    if (claim.valeur_venale != null) {
      setValeurVenale(String(claim.valeur_venale))
    } else if (claim.vehicle?.valeur_venale != null) {
      setValeurVenale(String(claim.vehicle.valeur_venale))
    }

    if (claim.reparable != null) {
      setReparable(claim.reparable)
    }

    if (claim.summary) {
      try {
        const parsed = JSON.parse(claim.summary) as StructuredExpertReport
        if (parsed.version === '2.0_CIMA_PRO') {
          applyStructuredReportToForm(parsed, formSetters)
        } else {
          setObservations(claim.summary)
        }
      } catch {
        setObservations(claim.summary)
      }
    }
  }, [claim])

  const totals = useMemo(() => {
    let piecesBrut = 0
    let vetusteDeduite = 0
    let totalMoTolerer = 0
    let totalMoMecanique = 0
    let totalPeinture = 0

    for (const item of lineItems) {
      const qte = item.quantite || 1
      const prixPieces = (item.prixUnitaire || 0) * qte
      const moCost = (item.tempsMO || 0) * (item.tauxHoraire || 0)
      const vetusteAmount = prixPieces * ((item.vetusteTaux || 0) / 100)

      piecesBrut += prixPieces
      vetusteDeduite += vetusteAmount

      if (item.type === 'PEINTURE') {
        totalPeinture += prixPieces + moCost
      } else if (item.type === 'MECANIQUE') {
        totalMoMecanique += moCost
      } else {
        totalMoTolerer += moCost
      }
    }

    const piecesNettes = Math.max(0, piecesBrut - vetusteDeduite)
    const totalMainOeuvre = totalMoTolerer + totalMoMecanique
    const totalTtc = piecesNettes + totalMainOeuvre + totalPeinture

    return {
      piecesBrut,
      vetusteDeduite,
      piecesNettes,
      totalMoTolerer,
      totalMoMecanique,
      totalMainOeuvre,
      totalPeinture,
      totalTtc,
    }
  }, [lineItems])

  const numericValeurVenale = useMemo(() => {
    const val = parseFloat(valeurVenale.replace(/\s+/g, ''))
    return isNaN(val) ? 0 : val
  }, [valeurVenale])

  const veiRatio = useMemo(() => {
    if (numericValeurVenale <= 0) return 0
    return Math.round((totals.totalTtc / numericValeurVenale) * 1000) / 10
  }, [totals.totalTtc, numericValeurVenale])

  const isVeiDetected = veiRatio >= 75

  const handleAddLine = (type: ChiffrageCategory = 'PIECE') => {
    const newItem: ChiffrageLineItem = {
      id: String(Date.now()),
      type,
      designation: '',
      refOem: '',
      quantite: 1,
      prixUnitaire: 0,
      tempsMO: type === 'PIECE' ? 0.5 : 1.5,
      tauxHoraire: 12000,
      vetusteTaux: 0,
    }
    setLineItems((prev) => [...prev, newItem])
  }

  const handleRemoveLine = (id: string) => {
    if (lineItems.length <= 1) {
      toast.error('Le devis doit contenir au moins une ligne.')
      return
    }
    setLineItems((prev) => prev.filter((item) => item.id !== id))
  }

  const handleUpdateLine = (id: string, field: keyof ChiffrageLineItem, val: string | number) => {
    setLineItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: val } : item))
    )
  }

  const handleApplyTemplate = (key: string) => {
    const tpl = TEMPLATES_CHIFFRAGE[key]
    if (!tpl) return
    const newItems: ChiffrageLineItem[] = tpl.items.map((it, idx) => ({
      ...it,
      id: `${Date.now()}_${idx}`,
    }))
    setLineItems((prev) => [...prev, ...newItems])
    toast.success(`Gabarit ajouté : ${tpl.label}`)
  }

  const submitReportMutation = useMutation({
    mutationFn: (payload: SubmitExpertReportPayload) => expertApi.submitReport(token, payload),
    onSuccess: (updated) => {
      toast.success('Rapport d\'expertise transmis.')
      setIsEditingReport(false)
      setCurrentStep(4)
      queryClient.setQueryData(['expert-claim', token], (prev: ExpertClaimDetail | undefined) => ({
        ...prev,
        ...updated,
        report_submitted: true,
        status: 'RAPPORT_DEPOSE',
        chiffrage_expert: updated.chiffrage_expert ?? totals.totalTtc,
        valeur_venale: updated.valeur_venale ?? numericValeurVenale ?? prev?.valeur_venale,
        summary: updated.summary ?? prev?.summary,
        reparable: updated.reparable ?? prev?.reparable,
        expert_report_submitted_at:
          updated.expert_report_submitted_at ?? prev?.expert_report_submitted_at,
      }))
      void queryClient.invalidateQueries({ queryKey: ['expert-claim', token] })
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Erreur lors de la transmission du rapport')
    },
  })

  const handleFinalSubmit = () => {
    if (totals.totalTtc <= 0) {
      toast.error('Le montant total des réparations doit être supérieur à 0 FCFA.')
      setCurrentStep(2)
      return
    }

    if (!swornDeclaration) {
      toast.error('Veuillez certifier l\'exactitude de votre expertise.')
      return
    }

    if (!signatureDataUrl) {
      toast.error('Veuillez apposer votre signature.')
      return
    }

    const structuredReport: StructuredExpertReport = {
      version: '2.0_CIMA_PRO',
      expertName: expertName.trim() || 'Expert Automobile Agréé',
      expertCabinet: expertCabinet.trim() || 'Cabinet d\'expertise agréé CIMA',
      expertAgreation: expertAgreation.trim() || 'EXP-CIMA-OFFICIEL',
      vin: vin.trim() || claim?.vehicle?.immatriculation || '',
      kilometrage: kilometrage.trim(),
      energie,
      genreVehicule,
      concordance,
      pointChoc,
      etatCirculation,
      concordanceNotes: concordanceNotes.trim(),
      lineItems,
      valeurVenale: numericValeurVenale,
      valeurEpave: parseFloat(valeurEpave.replace(/\s+/g, '')) || 0,
      dureeImmobilisation: parseInt(dureeImmobilisation, 10) || 5,
      reparable,
      isVge,
      observations: observations.trim(),
      signatureDataUrl,
      signedAt: new Date().toISOString(),
    }

    const payload: SubmitExpertReportPayload = {
      chiffrage_expert: totals.totalTtc,
      valeur_venale: numericValeurVenale > 0 ? numericValeurVenale : undefined,
      reparable,
      summary: JSON.stringify(structuredReport),
    }

    submitReportMutation.mutate(payload)
  }

  if (isLoading) {
    return (
      <ExpertPortalShell
        title="Chargement du mandat"
        subtitle="Vérification du lien d'expertise sécurisé…"
      >
        <div className="flex justify-center py-2">
          <Loader2 className="h-6 w-6 animate-spin text-[#1b365d]" strokeWidth={1.75} />
        </div>
      </ExpertPortalShell>
    )
  }

  if (error || !claim) {
    const apiError = error as MobiAssurApiError | undefined
    const errorMsg = apiError?.message || (error as Error | undefined)?.message || ''
    const status = apiError?.status
    const isExpired =
      status === 410 || /expir/i.test(errorMsg)
    const isNotFound = status === 404 || /introuvable|invalide/i.test(errorMsg)

    const title = isExpired
      ? "Lien d'expertise expiré"
      : isNotFound
        ? 'Mandat introuvable'
        : 'Accès impossible'
    const subtitle = isExpired
      ? 'Ce lien a dépassé sa durée de validité (72 heures).'
      : isNotFound
        ? errorMsg || "Ce lien d'expertise est invalide ou le dossier correspondant n'existe pas."
        : errorMsg || 'Une erreur technique a empêché l’ouverture du mandat.'

    return (
      <ExpertPortalShell title={title} subtitle={subtitle} icon={isExpired ? Clock : ShieldAlert}>
        <ExpertPortalNotice>
          Veuillez contacter le département Sinistres &amp; Règlements de Bethel Comprehensive
          Insurance pour la réémission du mandat, en indiquant la référence du sinistre reçue par
          email ou SMS.
        </ExpertPortalNotice>
        {process.env.NODE_ENV === 'development' && token ? (
          <p className="mt-4 break-all font-mono text-[10px] text-slate-400">
            Jeton : {token.slice(0, 8)}…{token.slice(-4)}
          </p>
        ) : null}
      </ExpertPortalShell>
    )
  }

  const resolveExpertDocUrl = (doc: { id: string; content_url?: string; file_url?: string }) => {
    if (doc.content_url) return `/api/backend${doc.content_url}`
    return expertDocumentBffUrl(token, doc.id)
  }

  const photos = (claim.documents || []).filter((d) => {
    const url = d.file_url?.toLowerCase() || ''
    const type = d.doc_type?.toLowerCase() || ''
    return (
      type.includes('constat') ||
      type.includes('photo') ||
      type.includes('degat') ||
      url.endsWith('.png') ||
      url.endsWith('.jpg') ||
      url.endsWith('.jpeg') ||
      url.endsWith('.webp')
    )
  })

  const otherDocs = (claim.documents || []).filter((d) => !photos.includes(d))
  const isAlreadySubmitted = isExpertReportSubmitted(claim)
  const showWizard = !isAlreadySubmitted || isEditingReport
  const readOnlySummary = isAlreadySubmitted && !isEditingReport
  const hasDetailedPv = Boolean(claim.summary?.trim())
  const displayAmount = totals.totalTtc > 0 ? totals.totalTtc : claim.chiffrage_expert
  const assignedExpert = expertName || claim.expert_name || 'Expert mandaté'
  const submittedAtLabel = claim.expert_report_submitted_at
    ? formatDate(claim.expert_report_submitted_at)
    : formatDate(claim.updated_at)

  return (
    <div className="min-h-screen bg-[#f4f6f8] text-slate-900 antialiased">
      {zoomPhotoUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/85 p-4"
          onClick={() => setZoomPhotoUrl(null)}
        >
          <div className="relative max-h-[92vh] max-w-5xl" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={() => setZoomPhotoUrl(null)}
              className="absolute -top-11 right-0 flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
              aria-label="Fermer"
            >
              <X className="h-5 w-5" strokeWidth={1.75} />
            </button>
            <img
              src={zoomPhotoUrl}
              alt="Vue détaillée"
              className="max-h-[85vh] w-auto rounded-lg object-contain"
            />
          </div>
        </div>
      )}

      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white print:hidden">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <img
              src="/bethel-logo.png"
              alt="Bethel Comprehensive Insurance"
              className="h-9 w-auto object-contain"
            />
            <div className="hidden h-7 w-px bg-slate-200 sm:block" />
            <div className="hidden sm:block">
              <p className="text-sm font-semibold text-slate-900">Portail expert</p>
              <p className="text-xs text-slate-500">Expertise automobile</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isAlreadySubmitted ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#1b365d]" strokeWidth={1.75} />
                Rapport déposé
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600">
                <Clock className="h-3.5 w-3.5" strokeWidth={1.75} />
                Mandat actif
              </span>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => window.print()}
              className="h-8 gap-1.5 text-xs"
            >
              <Printer className="h-3.5 w-3.5" strokeWidth={1.75} />
              Imprimer
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6">
        <section className="rounded-xl border border-slate-200 bg-white px-5 py-5 sm:px-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0 space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span className="font-medium text-[#1b365d]">{claim.reference || 'Sinistre'}</span>
                <span className="text-slate-300">·</span>
                <span>{claim.vehicle?.immatriculation || 'Immatriculation N/A'}</span>
                {claim.policy_number ? (
                  <>
                    <span className="text-slate-300">·</span>
                    <span>Police {claim.policy_number}</span>
                  </>
                ) : null}
              </div>
              <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
                {readOnlySummary ? 'Résumé de l\u2019expertise' : 'Mission d\u2019expertise automobile'}
              </h1>
              <p className="max-w-2xl text-sm leading-relaxed text-slate-500">
                {readOnlySummary
                  ? `Procès-verbal enregistré le ${submittedAtLabel}. Consultez le détail ci-dessous ou réimprimez le document.`
                  : `Mandat délivré à ${assignedExpert}. Constat des dégâts, chiffrage des réparations et procès-verbal.`}
              </p>
            </div>

            <div className="shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 lg:min-w-[220px] lg:text-right">
              <p className="text-xs text-slate-500">Chiffrage retenu</p>
              <p className="mt-0.5 text-xl font-semibold text-[#1b365d]">{formatFCFA(displayAmount)}</p>
              <p className="mt-1 text-xs text-slate-500">
                VAVS {formatFCFA(numericValeurVenale || claim.valeur_venale)}
                {veiRatio > 0 ? ` · ${veiRatio}%` : ''}
              </p>
            </div>
          </div>
        </section>

        {readOnlySummary && (
          <div className="flex flex-col gap-4 rounded-xl border border-emerald-200 bg-emerald-50/80 px-5 py-4 sm:flex-row sm:items-center sm:justify-between print:hidden">
            <div className="flex items-start gap-3">
              <FileCheck2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" strokeWidth={1.75} />
              <div>
                <p className="text-sm font-semibold text-slate-900">Expertise transmise à Bethel Insurance</p>
                <p className="mt-0.5 text-sm text-slate-600">
                  Montant retenu : {formatFCFA(claim.chiffrage_expert || displayAmount)} · Réf. {claim.reference}
                </p>
              </div>
            </div>
            <Button
              size="lg"
              onClick={() => window.print()}
              className="h-11 gap-2 bg-[#1b365d] px-5 hover:bg-[#152a4a]"
            >
              <Printer className="h-4 w-4" strokeWidth={1.75} />
              Réimprimer le procès-verbal
            </Button>
          </div>
        )}

        {showWizard && (
        <nav className="rounded-xl border border-slate-200 bg-white px-3 py-3 print:hidden sm:px-4">
          <ol className="grid grid-cols-2 gap-1 md:grid-cols-4">
            {STEPS.map((st, idx) => {
              const isActive = currentStep === st.n
              const isPassed = currentStep > st.n
              const Icon = st.icon
              return (
                <li key={st.n}>
                  <button
                    type="button"
                    onClick={() => setCurrentStep(st.n)}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left transition-colors ${
                      isActive ? 'bg-slate-100' : 'hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                        isActive
                          ? 'bg-[#1b365d] text-white'
                          : isPassed
                            ? 'bg-slate-800 text-white'
                            : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {isPassed ? <Check className="h-4 w-4" strokeWidth={2} /> : idx + 1}
                    </span>
                    <span className="min-w-0">
                      <span className={`block truncate text-sm font-medium ${isActive ? 'text-slate-900' : 'text-slate-600'}`}>
                        {st.label}
                      </span>
                      <span className="hidden items-center gap-1 text-xs text-slate-400 sm:flex">
                        <Icon className="h-3 w-3" strokeWidth={1.75} />
                        Étape {st.n}
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ol>
        </nav>
        )}

        {showWizard && currentStep === 1 && (
          <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-7">
              <Panel
                title="Véhicule"
                icon={Car}
                action={
                  <span className="rounded-md bg-slate-100 px-2 py-1 font-mono text-xs font-medium text-slate-700">
                    {claim.vehicle?.immatriculation || 'N/A'}
                  </span>
                }
              >
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field label="Marque et modèle">
                    <Input value={claim.vehicle?.marque_modele || ''} disabled className="h-10 bg-slate-50" />
                  </Field>
                  <Field label="N° de châssis (VIN)" required>
                    <Input
                      placeholder="VF33C9HR8HS123456"
                      value={vin}
                      onChange={(e) => setVin(e.target.value.toUpperCase())}
                      className="h-10 font-mono uppercase"
                    />
                  </Field>
                  <Field label="Kilométrage" required>
                    <div className="relative">
                      <Input
                        placeholder="84500"
                        value={kilometrage}
                        onChange={(e) => setKilometrage(e.target.value)}
                        className="h-10 pr-12"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">km</span>
                    </div>
                  </Field>
                  <Field label="Énergie">
                    <select value={energie} onChange={(e) => setEnergie(e.target.value)} className={SELECT_CLASS}>
                      <option value="Essence">Essence</option>
                      <option value="Diesel">Diesel</option>
                      <option value="Hybride">Hybride</option>
                      <option value="Électrique">Électrique</option>
                    </select>
                  </Field>
                  <Field label="Genre">
                    <select value={genreVehicule} onChange={(e) => setGenreVehicule(e.target.value)} className={SELECT_CLASS}>
                      <option value="VP - Véhicule Particulier">Véhicule particulier</option>
                      <option value="VU - Véhicule Utilitaire">Véhicule utilitaire</option>
                      <option value="PL - Poids Lourd / Transport">Poids lourd</option>
                      <option value="2R - Moto / Deux-roues">Deux-roues</option>
                    </select>
                  </Field>
                </div>
              </Panel>

              <Panel title="Concordance des dégâts" icon={ClipboardList}>
                <div className="space-y-4">
                  <Field label="Concordance avec la déclaration" required>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      {(
                        [
                          { val: 'CONCORDANT' as const, label: 'Concordant', desc: 'Chocs compatibles' },
                          { val: 'PARTIEL' as const, label: 'Partielle', desc: 'Traces antérieures' },
                          { val: 'NON_CONCORDANT' as const, label: 'Non concordant', desc: 'Incompatible' },
                        ]
                      ).map((opt) => {
                        const selected = concordance === opt.val
                        return (
                          <button
                            key={opt.val}
                            type="button"
                            onClick={() => setConcordance(opt.val)}
                            className={`rounded-lg border px-3 py-2.5 text-left transition-colors ${
                              selected
                                ? 'border-[#1b365d] bg-[#1b365d] text-white'
                                : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                            }`}
                          >
                            <span className="flex items-center gap-1.5 text-sm font-medium">
                              {selected ? <Check className="h-3.5 w-3.5" strokeWidth={2} /> : null}
                              {opt.label}
                            </span>
                            <span className={`mt-0.5 block text-xs ${selected ? 'text-white/80' : 'text-slate-500'}`}>
                              {opt.desc}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  </Field>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Field label="Point d'impact">
                      <select value={pointChoc} onChange={(e) => setPointChoc(e.target.value)} className={SELECT_CLASS}>
                        <option value="Face avant">Face avant</option>
                        <option value="3/4 Avant Droit">3/4 avant droit</option>
                        <option value="3/4 Avant Gauche">3/4 avant gauche</option>
                        <option value="Flanc Droit">Flanc droit</option>
                        <option value="Flanc Gauche">Flanc gauche</option>
                        <option value="Face arrière">Face arrière</option>
                        <option value="Soubassement">Soubassement</option>
                        <option value="Chocs multiples">Chocs multiples</option>
                      </select>
                    </Field>
                    <Field label="Aptitude à circuler">
                      <select
                        value={etatCirculation}
                        onChange={(e) => setEtatCirculation(e.target.value as typeof etatCirculation)}
                        className={SELECT_CLASS}
                      >
                        <option value="ROULANT">Roulant</option>
                        <option value="NON_ROULANT">Non roulant</option>
                        <option value="VGE_DANGER">VGE — danger immédiat</option>
                      </select>
                    </Field>
                  </div>

                  <Field label="Observations">
                    <textarea
                      rows={3}
                      placeholder="Cohérence des traces, hauteur des impacts, déformations…"
                      value={concordanceNotes}
                      onChange={(e) => setConcordanceNotes(e.target.value)}
                      className={TEXTAREA_CLASS}
                    />
                  </Field>
                </div>
              </Panel>
            </div>

            <div className="space-y-5 lg:col-span-5">
              <Panel
                title="Photos"
                icon={Camera}
                action={<span className="text-xs text-slate-400">{photos.length}</span>}
              >
                {photos.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 py-10 text-sm text-slate-400">
                    <ImageIcon className="mb-2 h-5 w-5" strokeWidth={1.5} />
                    Aucune photo pour ce dossier
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5">
                    {photos.map((doc) => (
                      <button
                        key={doc.id}
                        type="button"
                        onClick={() => setZoomPhotoUrl(resolveExpertDocUrl(doc))}
                        className="group relative aspect-4/3 overflow-hidden rounded-lg border border-slate-200 bg-slate-100"
                      >
                        <img
                          src={resolveExpertDocUrl(doc)}
                          alt={doc.doc_type || 'Photo sinistre'}
                          className="h-full w-full object-cover"
                        />
                        <span className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-slate-900/55 px-2 py-1.5 text-[11px] text-white">
                          <span className="truncate">{doc.doc_type || 'Photo'}</span>
                          <Maximize2 className="h-3 w-3 shrink-0" strokeWidth={1.75} />
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {otherDocs.length > 0 && (
                  <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-4">
                    <p className="mb-2 text-xs font-medium text-slate-500">Pièces jointes</p>
                    {otherDocs.map((doc) => (
                      <a
                        key={doc.id}
                        href={resolveExpertDocUrl(doc)}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <FileSpreadsheet className="h-4 w-4 shrink-0 text-slate-400" strokeWidth={1.75} />
                          <span className="truncate">{doc.file_name || doc.doc_type}</span>
                        </span>
                        <span className="shrink-0 text-xs text-[#1b365d]">Ouvrir</span>
                      </a>
                    ))}
                  </div>
                )}
              </Panel>

              <Panel title="Déclaration" icon={FileText}>
                <div className="space-y-3 text-sm">
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-slate-500">
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5" strokeWidth={1.75} />
                      {formatDate(claim.incident_at)}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5" strokeWidth={1.75} />
                      {claim.location || 'Lieu non précisé'}
                    </span>
                  </div>
                  <p className="rounded-lg bg-slate-50 px-3 py-2.5 text-sm leading-relaxed text-slate-700">
                    {claim.description || claim.title || 'Déclaration enregistrée.'}
                  </p>
                  {claim.gps_lat != null && claim.gps_lng != null && (
                    <div className="overflow-hidden rounded-lg border border-slate-200">
                      <SinistreMapPreview
                        lat={claim.gps_lat}
                        lng={claim.gps_lng}
                        reference={claim.reference || 'Sinistre'}
                        address={claim.location || undefined}
                      />
                    </div>
                  )}
                </div>
              </Panel>

              <Button
                onClick={() => setCurrentStep(2)}
                className="h-11 w-full bg-[#1b365d] text-sm font-medium hover:bg-[#152a4a]"
              >
                Continuer
                <ChevronRight className="ml-1 h-4 w-4" strokeWidth={1.75} />
              </Button>
            </div>
          </div>
        )}

        {showWizard && currentStep === 2 && (
          <div className="space-y-5">
            <Panel title="Devis de réparation" icon={Wrench}>
              <div className="mb-4 flex flex-wrap items-center gap-2">
                <span className="text-xs text-slate-500">Gabarits</span>
                {Object.entries(TEMPLATES_CHIFFRAGE).map(([k, tpl]) => (
                  <Button
                    key={k}
                    variant="outline"
                    size="sm"
                    onClick={() => handleApplyTemplate(k)}
                    className="h-8 text-xs"
                  >
                    <Plus className="mr-1 h-3 w-3" strokeWidth={1.75} />
                    {tpl.label}
                  </Button>
                ))}
              </div>

              <div className="-mx-5 overflow-x-auto">
                <table className="w-full min-w-[820px] text-left text-sm">
                  <thead className="border-y border-slate-100 bg-slate-50 text-xs font-medium uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Poste</th>
                      <th className="px-3 py-2.5 font-medium">Désignation</th>
                      <th className="px-3 py-2.5 font-medium">Réf.</th>
                      <th className="px-2 py-2.5 text-center font-medium">Qté</th>
                      <th className="px-3 py-2.5 text-right font-medium">P.U.</th>
                      <th className="px-2 py-2.5 text-center font-medium">M.O. h</th>
                      <th className="px-2 py-2.5 text-center font-medium">Vét. %</th>
                      <th className="px-3 py-2.5 text-right font-medium">Total</th>
                      <th className="w-10 px-2 py-2.5" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {lineItems.map((item) => {
                      const qte = item.quantite || 1
                      const brutPieces = (item.prixUnitaire || 0) * qte
                      const vetuste = brutPieces * ((item.vetusteTaux || 0) / 100)
                      const netPieces = Math.max(0, brutPieces - vetuste)
                      const mo = (item.tempsMO || 0) * (item.tauxHoraire || 0)
                      const totalLigne = netPieces + mo

                      return (
                        <tr key={item.id}>
                          <td className="px-4 py-2">
                            <select
                              value={item.type}
                              onChange={(e) => handleUpdateLine(item.id, 'type', e.target.value)}
                              className="h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700"
                            >
                              <option value="PIECE">Pièce</option>
                              <option value="TOLERIE">Tôlerie</option>
                              <option value="PEINTURE">Peinture</option>
                              <option value="MECANIQUE">Mécanique</option>
                              <option value="CONTROLE">Contrôle</option>
                            </select>
                          </td>
                          <td className="px-3 py-2">
                            <Input
                              placeholder="Désignation"
                              value={item.designation}
                              onChange={(e) => handleUpdateLine(item.id, 'designation', e.target.value)}
                              className="h-9 rounded-md text-sm"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <Input
                              placeholder="OEM"
                              value={item.refOem}
                              onChange={(e) => handleUpdateLine(item.id, 'refOem', e.target.value)}
                              className="h-9 rounded-md font-mono text-xs uppercase"
                            />
                          </td>
                          <td className="px-2 py-2">
                            <Input
                              type="number"
                              min={1}
                              value={item.quantite}
                              onChange={(e) => handleUpdateLine(item.id, 'quantite', parseInt(e.target.value, 10) || 1)}
                              className="h-9 rounded-md text-center text-sm"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <Input
                              type="number"
                              min={0}
                              placeholder="0"
                              value={item.prixUnitaire || ''}
                              onChange={(e) => handleUpdateLine(item.id, 'prixUnitaire', parseFloat(e.target.value) || 0)}
                              className="h-9 rounded-md text-right text-sm"
                            />
                          </td>
                          <td className="px-2 py-2">
                            <Input
                              type="number"
                              step="0.1"
                              min={0}
                              placeholder="0"
                              value={item.tempsMO || ''}
                              onChange={(e) => handleUpdateLine(item.id, 'tempsMO', parseFloat(e.target.value) || 0)}
                              className="h-9 rounded-md text-center text-sm"
                            />
                          </td>
                          <td className="px-2 py-2">
                            <Input
                              type="number"
                              min={0}
                              max={80}
                              placeholder="0"
                              value={item.vetusteTaux || ''}
                              onChange={(e) => handleUpdateLine(item.id, 'vetusteTaux', parseFloat(e.target.value) || 0)}
                              className="h-9 rounded-md text-center text-sm"
                            />
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-right text-sm font-medium text-slate-900">
                            {formatFCFA(totalLigne)}
                          </td>
                          <td className="px-2 py-2 text-center">
                            <button
                              type="button"
                              onClick={() => handleRemoveLine(item.id)}
                              className="p-1 text-slate-400 hover:text-red-600"
                              title="Supprimer"
                            >
                              <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => handleAddLine('PIECE')}>
                    <Plus className="mr-1 h-3.5 w-3.5" strokeWidth={1.75} /> Pièce
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={() => handleAddLine('TOLERIE')}>
                    <Plus className="mr-1 h-3.5 w-3.5" strokeWidth={1.75} /> Tôlerie
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={() => handleAddLine('PEINTURE')}>
                    <Plus className="mr-1 h-3.5 w-3.5" strokeWidth={1.75} /> Peinture
                  </Button>
                </div>
                <p className="text-xs text-slate-500">Taux horaire : 12 000 FCFA</p>
              </div>
            </Panel>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { label: 'Pièces nettes', value: totals.piecesNettes, hint: totals.vetusteDeduite > 0 ? `− ${formatFCFA(totals.vetusteDeduite)} vétusté` : undefined },
                { label: 'Main-d\'œuvre', value: totals.totalMainOeuvre },
                { label: 'Peinture', value: totals.totalPeinture },
              ].map((box) => (
                <div key={box.label} className="rounded-xl border border-slate-200 bg-white px-4 py-4">
                  <p className="text-xs text-slate-500">{box.label}</p>
                  <p className="mt-1 text-lg font-semibold text-slate-900">{formatFCFA(box.value)}</p>
                  {box.hint ? <p className="mt-0.5 text-xs text-slate-500">{box.hint}</p> : null}
                </div>
              ))}
              <div className="rounded-xl border border-[#1b365d] bg-[#1b365d] px-4 py-4 text-white">
                <p className="text-xs text-white/70">Total TTC</p>
                <p className="mt-1 text-lg font-semibold">{formatFCFA(totals.totalTtc)}</p>
              </div>
            </div>

            <div className="flex items-center justify-between print:hidden">
              <Button variant="outline" onClick={() => setCurrentStep(1)} className="gap-1.5">
                <ChevronLeft className="h-4 w-4" strokeWidth={1.75} /> Retour
              </Button>
              <Button onClick={() => setCurrentStep(3)} className="gap-1.5 bg-[#1b365d] hover:bg-[#152a4a]">
                Continuer <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
              </Button>
            </div>
          </div>
        )}

        {showWizard && currentStep === 3 && (
          <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-7">
              <Panel title="Valeur vénale et ratio VEI" icon={Scale}>
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Field
                      label="Valeur vénale avant sinistre"
                      required
                      hint="Cote du véhicule au jour du sinistre"
                    >
                      <div className="relative">
                        <Input
                          type="number"
                          placeholder="3500000"
                          value={valeurVenale}
                          onChange={(e) => setValeurVenale(e.target.value)}
                          className="h-10 pr-14"
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">FCFA</span>
                      </div>
                    </Field>
                    <Field label="Immobilisation estimée">
                      <div className="relative">
                        <Input
                          type="number"
                          min={1}
                          placeholder="5"
                          value={dureeImmobilisation}
                          onChange={(e) => setDureeImmobilisation(e.target.value)}
                          className="h-10 pr-14"
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">jours</span>
                      </div>
                    </Field>
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-sm font-medium text-slate-700">Ratio de réparabilité</span>
                      <span className="text-sm font-semibold text-slate-900">
                        {veiRatio > 0 ? `${veiRatio} %` : '—'}
                      </span>
                    </div>
                    <div className="relative h-2 overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full bg-[#1b365d] transition-all"
                        style={{ width: `${Math.min(veiRatio, 100)}%` }}
                      />
                      <div className="absolute inset-y-0 left-[75%] w-px bg-slate-400" />
                    </div>
                    <div className="mt-2 flex justify-between text-[11px] text-slate-400">
                      <span>0 %</span>
                      <span>Seuil VEI 75 %</span>
                      <span>100 %</span>
                    </div>
                  </div>

                  {isVeiDetected && (
                    <div className="rounded-lg border border-slate-200 bg-white p-4">
                      <p className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                        <AlertTriangle className="h-4 w-4 text-slate-500" strokeWidth={1.75} />
                        Véhicule économiquement irréparable
                      </p>
                      <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                        Les réparations ({formatFCFA(totals.totalTtc)}) dépassent 75 % de la valeur vénale ({formatFCFA(numericValeurVenale)}). Le sinistre bascule en perte totale.
                      </p>
                      <div className="mt-3">
                        <Field label="Valeur d'épave / sauvetage">
                          <Input
                            type="number"
                            placeholder="400000"
                            value={valeurEpave}
                            onChange={(e) => setValeurEpave(e.target.value)}
                            className="h-10"
                          />
                        </Field>
                      </div>
                    </div>
                  )}
                </div>
              </Panel>

              <Panel title="Décision technique" icon={ShieldCheck}>
                <div className="space-y-4">
                  <Field label="Réparabilité">
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setReparable(true)}
                        className={`rounded-lg border px-3 py-2.5 text-left text-sm transition-colors ${
                          reparable
                            ? 'border-[#1b365d] bg-[#1b365d] text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                        }`}
                      >
                        <span className="font-medium">Réparable</span>
                        <span className={`mt-0.5 block text-xs ${reparable ? 'text-white/75' : 'text-slate-500'}`}>
                          Remise en état possible
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setReparable(false)}
                        className={`rounded-lg border px-3 py-2.5 text-left text-sm transition-colors ${
                          !reparable
                            ? 'border-slate-800 bg-slate-800 text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                        }`}
                      >
                        <span className="font-medium">Perte totale</span>
                        <span className={`mt-0.5 block text-xs ${!reparable ? 'text-white/75' : 'text-slate-500'}`}>
                          Irréparable ou épave
                        </span>
                      </button>
                    </div>
                  </Field>

                  <label className="flex cursor-pointer items-start justify-between gap-4 rounded-lg border border-slate-200 px-4 py-3">
                    <span>
                      <span className="block text-sm font-medium text-slate-900">Procédure VGE</span>
                      <span className="mt-0.5 block text-xs text-slate-500">
                        Organes de sécurité atteints, retrait conservatoire possible.
                      </span>
                    </span>
                    <input
                      type="checkbox"
                      checked={isVge}
                      onChange={(e) => setIsVge(e.target.checked)}
                      className="mt-1 h-4 w-4 rounded border-slate-300 text-[#1b365d] focus:ring-[#1b365d]"
                    />
                  </label>
                </div>
              </Panel>
            </div>

            <div className="space-y-5 lg:col-span-5">
              <Panel title="Conclusions" icon={FileText}>
                <Field label="Rapport technique" required>
                  <textarea
                    rows={8}
                    placeholder="Constatations, réserves, géométrie, pièces de réemploi…"
                    value={observations}
                    onChange={(e) => setObservations(e.target.value)}
                    className={TEXTAREA_CLASS}
                  />
                </Field>
                <div className="mt-4 flex gap-2 rounded-lg bg-slate-50 px-3 py-3 text-sm text-slate-600">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" strokeWidth={1.75} />
                  L&apos;expert mandaté opère en indépendance. Ses conclusions techniques fondent l&apos;estimation du préjudice.
                </div>
              </Panel>

              <div className="flex items-center justify-between print:hidden">
                <Button variant="outline" onClick={() => setCurrentStep(2)} className="gap-1.5">
                  <ChevronLeft className="h-4 w-4" strokeWidth={1.75} /> Retour
                </Button>
                <Button onClick={() => setCurrentStep(4)} className="gap-1.5 bg-[#1b365d] hover:bg-[#152a4a]">
                  Signer le PV <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
                </Button>
              </div>
            </div>
          </div>
        )}

        {readOnlySummary && !hasDetailedPv && (
          <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
            <h2 className="text-base font-semibold text-slate-900">Synthèse enregistrée</h2>
            <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-slate-500">Référence sinistre</dt>
                <dd className="font-medium">{claim.reference}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Véhicule</dt>
                <dd>
                  {claim.vehicle?.immatriculation || '—'} · {claim.vehicle?.marque_modele || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Expert</dt>
                <dd>{claim.expert_name || expertName || '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Chiffrage TTC retenu</dt>
                <dd className="text-lg font-semibold text-[#1b365d]">{formatFCFA(displayAmount)}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Valeur vénale</dt>
                <dd>{formatFCFA(claim.valeur_venale ?? numericValeurVenale)}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Date de dépôt</dt>
                <dd>{submittedAtLabel}</dd>
              </div>
            </dl>
            <p className="text-xs text-slate-500">
              Le décompte détaillé n&apos;est pas disponible sur ce dossier (rapport déposé avant archivage serveur).
              Les montants ci-dessus proviennent du registre sinistres Bethel Insurance.
            </p>
          </section>
        )}

        {(!showWizard || currentStep === 4) && (!readOnlySummary || hasDetailedPv) && (
          <div className="space-y-5">
            <div className="space-y-8 rounded-xl border border-slate-200 bg-white p-6 sm:p-8 print:border-0 print:p-0 print:shadow-none">
              <div className="flex flex-col items-start justify-between gap-6 border-b border-slate-200 pb-6 sm:flex-row sm:items-center">
                <div className="flex items-center gap-4">
                  <img
                    src="/bethel-logo.png"
                    alt="Bethel Comprehensive Insurance"
                    className="h-12 w-auto object-contain"
                  />
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">Bethel Comprehensive Insurance</h2>
                    <p className="text-sm text-slate-500">Sinistres &amp; Règlements</p>
                  </div>
                </div>
                <div className="sm:text-right">
                  <p className="text-sm font-semibold text-slate-900">Procès-verbal d&apos;expertise</p>
                  <p className="mt-0.5 font-mono text-xs text-slate-500">PV EXP-{claim.reference || 'SINISTRE'}</p>
                  <p className="text-xs text-slate-400">{new Date().toLocaleDateString('fr-FR')}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-lg border border-slate-200 p-4 text-sm">
                  <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Véhicule</h3>
                  <dl className="space-y-1.5 text-slate-700">
                    <div className="flex justify-between gap-4"><dt className="text-slate-500">Immatriculation</dt><dd className="font-medium">{claim.vehicle?.immatriculation || '—'}</dd></div>
                    <div className="flex justify-between gap-4"><dt className="text-slate-500">Marque</dt><dd className="font-medium">{claim.vehicle?.marque_modele || '—'}</dd></div>
                    <div className="flex justify-between gap-4"><dt className="text-slate-500">VIN</dt><dd className="font-mono text-xs">{vin || '—'}</dd></div>
                    <div className="flex justify-between gap-4"><dt className="text-slate-500">Kilométrage</dt><dd>{kilometrage ? `${kilometrage} km` : '—'}</dd></div>
                    <div className="flex justify-between gap-4"><dt className="text-slate-500">Énergie</dt><dd>{energie}</dd></div>
                  </dl>
                </div>
                <div className="rounded-lg border border-slate-200 p-4 text-sm">
                  <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Sinistre</h3>
                  <dl className="space-y-1.5 text-slate-700">
                    <div className="flex justify-between gap-4"><dt className="text-slate-500">Référence</dt><dd className="font-medium">{claim.reference}</dd></div>
                    <div className="flex justify-between gap-4"><dt className="text-slate-500">Date</dt><dd>{formatDate(claim.incident_at)}</dd></div>
                    <div className="flex justify-between gap-4"><dt className="text-slate-500">Lieu</dt><dd>{claim.location || '—'}</dd></div>
                    <div className="flex justify-between gap-4"><dt className="text-slate-500">Impact</dt><dd>{pointChoc}</dd></div>
                    <div className="flex justify-between gap-4"><dt className="text-slate-500">Concordance</dt><dd className="font-medium">{concordance}</dd></div>
                  </dl>
                </div>
              </div>

              <div>
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Décompte des réparations</h3>
                  <span className="text-xs text-slate-400">{lineItems.length} postes</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-medium uppercase tracking-wide text-slate-500">
                        <th className="py-2 pr-2 font-medium">Cat.</th>
                        <th className="py-2 pr-2 font-medium">Désignation</th>
                        <th className="py-2 pr-2 font-medium">Réf.</th>
                        <th className="py-2 pr-2 text-center font-medium">Qté</th>
                        <th className="py-2 pr-2 text-right font-medium">Fourniture</th>
                        <th className="py-2 pr-2 text-center font-medium">M.O.</th>
                        <th className="py-2 pr-2 text-center font-medium">Vét.</th>
                        <th className="py-2 text-right font-medium">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {lineItems.map((item) => {
                        const qte = item.quantite || 1
                        const brut = (item.prixUnitaire || 0) * qte
                        const vet = brut * ((item.vetusteTaux || 0) / 100)
                        const net = Math.max(0, brut - vet)
                        const mo = (item.tempsMO || 0) * (item.tauxHoraire || 0)
                        return (
                          <tr key={item.id} className="text-slate-700">
                            <td className="py-2 pr-2 text-xs text-slate-500">{item.type}</td>
                            <td className="py-2 pr-2 font-medium text-slate-900">{item.designation || '—'}</td>
                            <td className="py-2 pr-2 font-mono text-xs text-slate-500">{item.refOem || '—'}</td>
                            <td className="py-2 pr-2 text-center">{qte}</td>
                            <td className="py-2 pr-2 text-right">{formatFCFA(brut)}</td>
                            <td className="py-2 pr-2 text-center">{item.tempsMO ? `${item.tempsMO} h` : '—'}</td>
                            <td className="py-2 pr-2 text-center">{item.vetusteTaux > 0 ? `−${item.vetusteTaux}%` : '0 %'}</td>
                            <td className="py-2 text-right font-medium">{formatFCFA(net + mo)}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-slate-300">
                        <td colSpan={4} className="py-3 text-sm font-semibold text-slate-900">Total des réparations</td>
                        <td colSpan={4} className="py-3 text-right text-base font-semibold text-[#1b365d]">
                          {formatFCFA(totals.totalTtc)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 border border-slate-200 p-4 sm:grid-cols-3">
                <div>
                  <p className="text-xs text-slate-500">Valeur vénale (VAVS)</p>
                  <p className="mt-0.5 text-sm font-semibold">{formatFCFA(numericValeurVenale)}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Ratio VEI</p>
                  <p className="mt-0.5 text-sm font-semibold">
                    {veiRatio > 0 ? `${veiRatio} %` : 'Non applicable'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Verdict</p>
                  <p className="mt-0.5 text-sm font-semibold">
                    {reparable ? 'Véhicule réparable' : 'Perte totale'}
                  </p>
                </div>
              </div>

              {observations && (
                <div>
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Observations</h3>
                  <p className="rounded-lg bg-slate-50 px-4 py-3 text-sm leading-relaxed text-slate-700">{observations}</p>
                </div>
              )}

              <div className="grid grid-cols-1 gap-8 border-t border-slate-200 pt-6 md:grid-cols-2">
                <div className="space-y-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Expert mandaté</h3>
                  {readOnlySummary ? (
                    <dl className="space-y-2 text-sm text-slate-700">
                      <div>
                        <dt className="text-xs text-slate-500">Nom</dt>
                        <dd className="font-medium">{expertName || claim.expert_name || '—'}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-slate-500">Cabinet</dt>
                        <dd>{expertCabinet || '—'}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-slate-500">N° d&apos;agrément</dt>
                        <dd className="font-mono text-xs">{expertAgreation || '—'}</dd>
                      </div>
                    </dl>
                  ) : (
                    <>
                      <Field label="Nom">
                        <Input
                          placeholder="Nom de l'expert"
                          value={expertName}
                          onChange={(e) => setExpertName(e.target.value)}
                          className="h-10"
                        />
                      </Field>
                      <Field label="Cabinet">
                        <Input
                          placeholder="Cabinet d'expertise"
                          value={expertCabinet}
                          onChange={(e) => setExpertCabinet(e.target.value)}
                          className="h-10"
                        />
                      </Field>
                      <Field label="N° d'agrément">
                        <Input
                          placeholder="EXP-CIMA-…"
                          value={expertAgreation}
                          onChange={(e) => setExpertAgreation(e.target.value)}
                          className="h-10 font-mono"
                        />
                      </Field>
                    </>
                  )}
                </div>

                <div className="space-y-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Signature</h3>
                  {readOnlySummary ? (
                    signatureDataUrl ? (
                      <div className="rounded-lg border border-slate-200 bg-white p-2">
                        <img
                          src={signatureDataUrl}
                          alt="Signature de l'expert"
                          className="mx-auto max-h-28 w-auto object-contain"
                        />
                      </div>
                    ) : (
                      <p className="text-sm text-slate-500">Signature électronique enregistrée.</p>
                    )
                  ) : (
                    <>
                      <SignatureCanvas
                        value={signatureDataUrl}
                        onChange={(val) => setSignatureDataUrl(val)}
                        disabled={false}
                      />
                      <label className="flex cursor-pointer items-start gap-2.5 text-sm text-slate-600">
                        <input
                          type="checkbox"
                          checked={swornDeclaration}
                          onChange={(e) => setSwornDeclaration(e.target.checked)}
                          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#1b365d] focus:ring-[#1b365d]"
                        />
                        <span>
                          J&apos;atteste avoir procédé aux constatations et certifie sincère et exact le présent
                          procès-verbal.
                        </span>
                      </label>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
              {showWizard ? (
                <>
                  <Button variant="outline" onClick={() => setCurrentStep(3)} className="gap-1.5">
                    <ChevronLeft className="h-4 w-4" strokeWidth={1.75} /> Retour
                  </Button>
                  <div className="flex items-center gap-2">
                    <Button variant="outline" onClick={() => window.print()} className="gap-1.5">
                      <Printer className="h-4 w-4" strokeWidth={1.75} /> PDF
                    </Button>
                    <Button
                      onClick={handleFinalSubmit}
                      disabled={submitReportMutation.isPending}
                      className="h-11 gap-2 bg-[#1b365d] px-5 hover:bg-[#152a4a]"
                    >
                      {submitReportMutation.isPending ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" /> Envoi…
                        </>
                      ) : (
                        <>
                          <Send className="h-4 w-4" strokeWidth={1.75} /> Transmettre le rapport
                        </>
                      )}
                    </Button>
                  </div>
                </>
              ) : null}
            </div>
          </div>
        )}
      </main>
    </div>
  )
}

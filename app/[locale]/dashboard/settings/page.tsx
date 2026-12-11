'use client'

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Suspense, useState, useEffect } from 'react'
import { useSearchParams } from 'next/navigation'
import {
  settingsApi,
  type PricingSettings,
} from '@/lib/api/mobi-assur'
import {
  CategoriesPanel,
  DurationsPanel,
  FeeSchedulePanel,
  ProductLineTariffPanel,
  RcTariffPanel,
  VignetteTariffPanel,
  ValidationCodePanel,
  ZonesPanel,
} from '@/components/dashboard/cima-settings'
import { InsurersPanelContent } from '@/components/dashboard/InsurersPanel'
import { CommissionRatesPanel } from '@/components/dashboard/CommissionRatesPanel'
import { PaymentModePanel } from '@/components/dashboard/PaymentModePanel'
import Header from '@/components/dashboard/Header'
import {
  ConfigFormModal,
  ConfigListHeader,
  ConfigSection,
  ConfigSurface,
} from '@/components/dashboard/ConfigSection'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { toast } from 'sonner'
import { Save, Loader2, RotateCcw, Download, Pencil } from 'lucide-react'
import { generateExcelTemplate } from '@/lib/excel/import-engine'
import { RoleGuard } from '@/components/auth/RoleGuard'

type SettingsTab =
  | 'payment-mode'
  | 'pricing'
  | 'commissions'
  | 'categories'
  | 'zones'
  | 'durations'
  | 'rc'
  | 'vignette'
  | 'fees'
  | 'branches'
  | 'validation'
  | 'insurers'

const SECTIONS: Record<
  SettingsTab,
  { label: string; description: string }
> = {
  'payment-mode': {
    label: 'Comptes de paiement',
    description:
      'Définissez le mode d’encaissement et les comptes affichés aux assurés lors d’une déclaration.',
  },
  pricing: {
    label: 'Tarification agent',
    description:
      'Guide affiché dans l’application et paramètres de frais utilisés comme références agents.',
  },
  commissions: {
    label: 'Commissions',
    description: 'Règles de commission par type de dossier, produit et ligne métier.',
  },
  insurers: {
    label: 'Assureurs',
    description:
      'Compagnies partenaires, branches couvertes, politique des devis agents et grilles importées.',
  },
  categories: {
    label: 'Catégories CIMA',
    description: 'Référentiel des catégories de véhicules utilisées dans les barèmes AUTO.',
  },
  zones: {
    label: 'Zones',
    description: 'Zones de circulation CIMA (A, B, C) et villes rattachées.',
  },
  durations: {
    label: 'Durées',
    description: 'Durées de contrat proposées aux agents et aux clients.',
  },
  rc: {
    label: 'Barème RC',
    description: 'Lignes tarifaires responsabilité civile par assureur, catégorie et zone.',
  },
  vignette: {
    label: 'Barème vignette',
    description: 'Montants de vignette selon les dimensions configurées pour l’agence.',
  },
  fees: {
    label: 'Frais légaux',
    description: 'Grille des frais (accessoires, ASAC, carte rose, TVA) par assureur AUTO.',
  },
  branches: {
    label: 'Santé / Voyage',
    description: 'Tarifs hors automobile : santé, voyage et autres branches.',
  },
  validation: {
    label: 'Code validation',
    description: 'Code administrateur requis pour valider les conversions de prospects.',
  },
}

function isSettingsTab(id: string | null): id is SettingsTab {
  return Boolean(id && id in SECTIONS)
}

const DEFAULT_GUIDE =
  '1. Identifiez le type de véhicule et son usage.\n' +
  '2. Vérifiez puissance fiscale, valeur et zone de circulation.\n' +
  '3. Utilisez l’estimation officielle avant toute proposition.\n' +
  '4. Ne promettez jamais un tarif avant validation du dossier.'

function SettingsContent() {
  const t = useTranslations('settings')
  const searchParams = useSearchParams()
  const queryClient = useQueryClient()
  const tabFromUrl = searchParams.get('tab')
  const activeTab: SettingsTab = isSettingsTab(tabFromUrl) ? tabFromUrl : 'payment-mode'
  const section = SECTIONS[activeTab]

  const [accessoires, setAccessoires] = useState('2500')
  const [asac, setAsac] = useState('1000')
  const [fga, setFga] = useState('50000')
  const [cr, setCr] = useState('1000')
  const [tva, setTva] = useState('19.25')
  const [commissionRate, setCommissionRate] = useState('10')
  const [guideContent, setGuideContent] = useState(DEFAULT_GUIDE)
  const [pricingEditOpen, setPricingEditOpen] = useState(false)

  const { data: pricing, isLoading } = useQuery({
    queryKey: ['pricing-settings'],
    queryFn: () => settingsApi.getPricing(),
  })

  useEffect(() => {
    if (!pricing) return
    if (pricing.accessoires !== undefined) setAccessoires(String(pricing.accessoires))
    if (pricing.asac !== undefined) setAsac(String(pricing.asac))
    if (pricing.dta !== undefined) setFga(String(pricing.dta))
    if (pricing.carte_rose_fee !== undefined) setCr(String(pricing.carte_rose_fee))
    if (pricing.tva_rate !== undefined) setTva(String(Number(pricing.tva_rate) * 100))
    if (pricing.commission_rate !== undefined) {
      setCommissionRate(String(Number(pricing.commission_rate) * 100))
    }
    if (pricing.guide_content) setGuideContent(pricing.guide_content)
  }, [pricing])

  const buildPayload = (): Partial<PricingSettings> => ({
    accessoires: Number(accessoires),
    asac: Number(asac),
    dta: Number(fga),
    carte_rose_fee: Number(cr),
    tva_rate: Number(tva) / 100,
    commission_rate: Number(commissionRate) / 100,
    guide_content: guideContent,
  })

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = buildPayload()
      try {
        return await settingsApi.updatePricing(payload)
      } catch {
        return settingsApi.createPricing(payload)
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pricing-settings'] })
      setPricingEditOpen(false)
      toast.success('Paramètres de tarification enregistrés')
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Erreur lors de la sauvegarde')
    },
  })

  const resetMutation = useMutation({
    mutationFn: async () => {
      try {
        await settingsApi.deletePricing()
      } catch {
        // déjà sur défauts
      }
      return settingsApi.createPricing({
        accessoires: 2500,
        asac: 1000,
        dta: 50000,
        carte_rose_fee: 1000,
        tva_rate: 0.1925,
        commission_rate: 0.1,
        guide_content: DEFAULT_GUIDE,
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pricing-settings'] })
      setPricingEditOpen(false)
      toast.success('Tarification réinitialisée aux valeurs par défaut')
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Erreur lors de la réinitialisation')
    },
  })

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    saveMutation.mutate()
  }

  const excelAction = (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={() => generateExcelTemplate('tariffs')}
      className="gap-1.5 text-xs font-semibold"
    >
      <Download className="h-3.5 w-3.5" />
      Modèle Excel
    </Button>
  )

  return (
    <div className="flex min-h-0 h-full flex-col bg-slate-50/70">
      <Header title={t('title')} subtitle={section.label} />

      <div className="flex-1 overflow-y-auto px-5 py-6 md:px-8 md:py-8">
        <ConfigSection
          eyebrow="Configuration"
          title={section.label}
          description={section.description}
          actions={
            activeTab === 'pricing' || activeTab === 'rc' ? excelAction : undefined
          }
        >
          {activeTab === 'pricing' && (
            <div className="space-y-5">
              <ConfigListHeader
                countLabel="Paramètres de référence agents"
                extra={
                  <Button
                    type="button"
                    size="sm"
                    className="gap-1.5 text-xs font-bold"
                    onClick={() => setPricingEditOpen(true)}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Modifier
                  </Button>
                }
              />

              <ConfigSurface>
                <div className="mb-3 flex items-center justify-between gap-3">
                  <h3 className="text-sm font-bold text-slate-900">Guide agents</h3>
                  {isLoading ? <Loader2 className="h-4 w-4 animate-spin text-slate-400" /> : null}
                </div>
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-600">
                  {guideContent || 'Aucun guide défini.'}
                </p>
              </ConfigSurface>

              <ConfigSurface>
                <h3 className="mb-4 text-sm font-bold text-slate-900">Frais de référence</h3>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {[
                    { label: 'Accessoires', value: `${Number(accessoires).toLocaleString('fr-FR')} F` },
                    { label: 'Taxe ASAC', value: `${Number(asac).toLocaleString('fr-FR')} F` },
                    { label: 'DTA / FGA', value: `${Number(fga).toLocaleString('fr-FR')} F` },
                    { label: 'Carte rose', value: `${Number(cr).toLocaleString('fr-FR')} F` },
                    { label: 'TVA', value: `${tva} %` },
                    { label: 'Commission agent', value: `${commissionRate} %` },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2.5"
                    >
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        {item.label}
                      </p>
                      <p className="mt-1 text-sm font-bold tabular-nums text-slate-900">{item.value}</p>
                    </div>
                  ))}
                </div>
                <p className="mt-4 text-xs text-slate-500">
                  La vignette se configure dans <span className="font-semibold">Barème vignette</span>.
                  Les primes AUTO viennent des barèmes importés par assureur.
                </p>
              </ConfigSurface>

              {pricingEditOpen ? (
                <ConfigFormModal
                  wide
                  title="Modifier la tarification agent"
                  description="Guide affiché dans l’application et frais de référence."
                  onClose={() => setPricingEditOpen(false)}
                >
                  <form onSubmit={handleSubmit} className="space-y-5">
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Guide agents
                      </label>
                      <textarea
                        value={guideContent}
                        onChange={(e) => setGuideContent(e.target.value)}
                        rows={5}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm leading-relaxed text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                        placeholder={DEFAULT_GUIDE}
                      />
                    </div>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      {[
                        { label: 'Accessoires (FCFA)', value: accessoires, set: setAccessoires },
                        { label: 'Taxe ASAC (FCFA)', value: asac, set: setAsac },
                        { label: 'DTA / FGA (FCFA)', value: fga, set: setFga },
                        { label: 'Carte rose (FCFA)', value: cr, set: setCr },
                        { label: 'TVA (%)', value: tva, set: setTva, step: '0.01' },
                        { label: 'Commission agent (%)', value: commissionRate, set: setCommissionRate },
                      ].map((field) => (
                        <div key={field.label} className="space-y-1.5">
                          <label className="text-[11px] font-semibold text-slate-600">
                            {field.label}
                          </label>
                          <Input
                            type="number"
                            step={'step' in field ? field.step : undefined}
                            value={field.value}
                            onChange={(e) => field.set(e.target.value)}
                            className="h-11 text-sm"
                            required
                          />
                        </div>
                      ))}
                    </div>
                    <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => resetMutation.mutate()}
                        disabled={resetMutation.isPending || saveMutation.isPending}
                        className="gap-2"
                      >
                        {resetMutation.isPending ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <RotateCcw className="h-4 w-4" />
                        )}
                        Réinitialiser
                      </Button>
                      <Button
                        type="submit"
                        variant="primary"
                        disabled={saveMutation.isPending || resetMutation.isPending}
                        className="gap-2 text-white"
                      >
                        {saveMutation.isPending ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Save className="h-4 w-4" />
                        )}
                        Enregistrer
                      </Button>
                    </div>
                  </form>
                </ConfigFormModal>
              ) : null}
            </div>
          )}

          {activeTab === 'payment-mode' && <PaymentModePanel />}
          {activeTab === 'commissions' && (
            <ConfigSurface>
              <CommissionRatesPanel />
            </ConfigSurface>
          )}
          {activeTab === 'insurers' && <InsurersPanelContent />}
          {activeTab === 'categories' && (
            <ConfigSurface>
              <CategoriesPanel />
            </ConfigSurface>
          )}
          {activeTab === 'zones' && (
            <ConfigSurface>
              <ZonesPanel />
            </ConfigSurface>
          )}
          {activeTab === 'durations' && (
            <ConfigSurface>
              <DurationsPanel />
            </ConfigSurface>
          )}
          {activeTab === 'rc' && <RcTariffPanel />}
          {activeTab === 'vignette' && (
            <ConfigSurface>
              <VignetteTariffPanel />
            </ConfigSurface>
          )}
          {activeTab === 'fees' && (
            <ConfigSurface>
              <FeeSchedulePanel />
            </ConfigSurface>
          )}
          {activeTab === 'branches' && (
            <ConfigSurface>
              <ProductLineTariffPanel />
            </ConfigSurface>
          )}
          {activeTab === 'validation' && (
            <ConfigSurface>
              <ValidationCodePanel />
            </ConfigSurface>
          )}
        </ConfigSection>
      </div>
    </div>
  )
}

export default function SettingsPage() {
  return (
    <RoleGuard permission="settings:manage">
      <Suspense
        fallback={
          <div className="flex items-center justify-center p-16">
            <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
          </div>
        }
      >
        <SettingsContent />
      </Suspense>
    </RoleGuard>
  )
}

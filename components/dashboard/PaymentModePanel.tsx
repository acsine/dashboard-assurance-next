'use client'

import { useState, useEffect, useCallback } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  settingsApi,
  type PaymentConfig,
  type PaymentMethodItem,
} from '@/lib/api/mobi-assur'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from '@/components/ui/card'
import {
  CreditCard,
  Smartphone,
  Building2,
  FileText,
  Save,
  Loader2,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  Zap,
  Plus,
  Trash2,
  Banknote,
  Check,
  X,
  Copy,
  Info,
} from 'lucide-react'

const METHOD_TYPES = [
  {
    value: 'ORANGE_MONEY',
    label: 'Orange Money',
    short: 'OM',
    icon: Smartphone,
    color: 'text-orange-600 bg-orange-50 border-orange-200',
    ring: 'ring-orange-500',
  },
  {
    value: 'MTN_MOMO',
    label: 'MTN MoMo',
    short: 'MoMo',
    icon: Smartphone,
    color: 'text-amber-600 bg-amber-50 border-amber-200',
    ring: 'ring-amber-500',
  },
  {
    value: 'VIREMENT',
    label: 'Virement bancaire',
    short: 'Banque',
    icon: Building2,
    color: 'text-blue-600 bg-blue-50 border-blue-200',
    ring: 'ring-blue-500',
  },
  {
    value: 'ESPECES',
    label: 'Espèces (guichet)',
    short: 'Espèces',
    icon: Banknote,
    color: 'text-emerald-600 bg-emerald-50 border-emerald-200',
    ring: 'ring-emerald-500',
  },
  {
    value: 'CHEQUE',
    label: 'Chèque',
    short: 'Chèque',
    icon: FileText,
    color: 'text-purple-600 bg-purple-50 border-purple-200',
    ring: 'ring-purple-500',
  },
  {
    value: 'AUTRE',
    label: 'Autre',
    short: 'Autre',
    icon: CreditCard,
    color: 'text-slate-600 bg-slate-50 border-slate-200',
    ring: 'ring-slate-500',
  },
] as const

function typeDefFor(type: string) {
  return METHOD_TYPES.find((t) => t.value === type) ?? METHOD_TYPES[5]
}

type InlineStatus = { kind: 'success' | 'error'; message: string } | null

function ConfirmDeleteModal({
  method,
  pending,
  onCancel,
  onConfirm,
}: {
  method: PaymentMethodItem
  pending: boolean
  onCancel: () => void
  onConfirm: () => void
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-payment-method-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
          <h3
            id="delete-payment-method-title"
            className="flex items-center gap-2 text-sm font-bold text-slate-900"
          >
            <Trash2 className="h-4 w-4 text-rose-600" />
            Supprimer ce compte ?
          </h3>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Fermer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="mt-4 text-sm leading-relaxed text-slate-600">
          Le moyen{' '}
          <span className="font-semibold text-slate-900">{method.label}</span> (
          <span className="font-mono text-xs">{method.account_number}</span>) ne sera plus proposé
          aux clients ni aux agents. Cette action est irréversible.
        </p>
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            disabled={pending}
            className="rounded-xl text-xs font-bold"
          >
            Annuler
          </Button>
          <Button
            type="button"
            onClick={onConfirm}
            disabled={pending}
            className="rounded-xl bg-rose-600 text-xs font-bold text-white hover:bg-rose-700"
          >
            {pending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
            Supprimer
          </Button>
        </div>
      </div>
    </div>
  )
}

function InlineBanner({ status }: { status: InlineStatus }) {
  if (!status) return null
  const success = status.kind === 'success'
  return (
    <div
      className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium ${
        success
          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
          : 'border-rose-200 bg-rose-50 text-rose-800'
      }`}
      role="status"
    >
      {success ? (
        <CheckCircle2 className="h-4 w-4 shrink-0" />
      ) : (
        <AlertCircle className="h-4 w-4 shrink-0" />
      )}
      {status.message}
    </div>
  )
}

export function PaymentModePanel() {
  const qc = useQueryClient()

  const { data, isLoading } = useQuery<PaymentConfig>({
    queryKey: ['payment-config'],
    queryFn: () => settingsApi.getPaymentConfig(),
  })

  const [mode, setMode] = useState<'MANUAL' | 'API_DIRECT'>('MANUAL')
  const [instructions, setInstructions] = useState('')
  const [configDirty, setConfigDirty] = useState(false)
  const [configStatus, setConfigStatus] = useState<InlineStatus>(null)

  const [isAdding, setIsAdding] = useState(false)
  const [newType, setNewType] = useState('ORANGE_MONEY')
  const [newLabel, setNewLabel] = useState('')
  const [newAccountNumber, setNewAccountNumber] = useState('')
  const [newAccountName, setNewAccountName] = useState('')
  const [newMethodInstructions, setNewMethodInstructions] = useState('')
  const [formError, setFormError] = useState<string | null>(null)

  const [deleteTarget, setDeleteTarget] = useState<PaymentMethodItem | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  useEffect(() => {
    if (data) {
      setMode(data.payment_gateway_mode || 'MANUAL')
      setInstructions(
        data.manual_payment_instructions ||
          'Veuillez effectuer le dépôt sur le compte marchand indiqué puis renseigner la référence de transaction et téléverser la preuve.',
      )
      setConfigDirty(false)
    }
  }, [data])

  const flashStatus = useCallback((status: InlineStatus, ms = 4000) => {
    setConfigStatus(status)
    if (status) {
      const t = window.setTimeout(() => setConfigStatus(null), ms)
      return () => window.clearTimeout(t)
    }
    return undefined
  }, [])

  const updateConfigMutation = useMutation({
    mutationFn: () =>
      settingsApi.updatePaymentConfig({
        payment_gateway_mode: mode,
        manual_payment_instructions: instructions.trim(),
      }),
    onSuccess: () => {
      setConfigDirty(false)
      flashStatus({ kind: 'success', message: 'Configuration enregistrée.' })
      qc.invalidateQueries({ queryKey: ['payment-config'] })
      qc.invalidateQueries({ queryKey: ['pricing-settings'] })
    },
    onError: (err: Error) => {
      flashStatus({
        kind: 'error',
        message: err.message || "Impossible d'enregistrer la configuration.",
      })
    },
  })

  const addMethodMutation = useMutation({
    mutationFn: () =>
      settingsApi.addPaymentMethod({
        type: newType,
        label: newLabel.trim(),
        account_number: newAccountNumber.trim(),
        account_name: newAccountName.trim() || undefined,
        instructions: newMethodInstructions.trim() || undefined,
        is_active: true,
      }),
    onSuccess: () => {
      setIsAdding(false)
      setNewLabel('')
      setNewAccountNumber('')
      setNewAccountName('')
      setNewMethodInstructions('')
      setFormError(null)
      flashStatus({ kind: 'success', message: 'Compte de versement ajouté.' })
      qc.invalidateQueries({ queryKey: ['payment-config'] })
    },
    onError: (err: Error) => {
      setFormError(err.message || "Impossible d'ajouter ce compte.")
    },
  })

  const toggleMethodMutation = useMutation({
    mutationFn: ({ id, is_active }: { id: string; is_active: boolean }) =>
      settingsApi.updatePaymentMethod(id, { is_active }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['payment-config'] })
    },
    onError: (err: Error) => {
      flashStatus({
        kind: 'error',
        message: err.message || 'Impossible de modifier le statut.',
      })
    },
  })

  const deleteMethodMutation = useMutation({
    mutationFn: (id: string) => settingsApi.deletePaymentMethod(id),
    onSuccess: () => {
      setDeleteTarget(null)
      flashStatus({ kind: 'success', message: 'Compte supprimé.' })
      qc.invalidateQueries({ queryKey: ['payment-config'] })
    },
    onError: (err: Error) => {
      flashStatus({
        kind: 'error',
        message: err.message || 'Impossible de supprimer ce compte.',
      })
    },
  })

  const manualMethods = data?.manual_payment_methods || []
  const activeCount = manualMethods.filter((m) => m.is_active).length

  const copyAccount = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value)
      setCopiedId(id)
      window.setTimeout(() => setCopiedId(null), 2000)
    } catch {
      flashStatus({ kind: 'error', message: 'Copie impossible sur ce navigateur.' })
    }
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-12">
        <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
      </div>
    )
  }

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)
    if (!newLabel.trim()) {
      setFormError('Indiquez un nom affiché (ex. Orange Money marchand).')
      return
    }
    if (!newAccountNumber.trim()) {
      setFormError('Indiquez le numéro, le code marchand ou le RIB.')
      return
    }
    addMethodMutation.mutate()
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <InlineBanner status={configStatus} />

      {/* Mode de collecte */}
      <Card className="border-slate-200/80 shadow-xs">
        <CardHeader className="border-b border-slate-100 bg-slate-50/50 pb-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="rounded-xl border border-blue-100 bg-blue-50 p-2.5 text-blue-600">
                <Zap className="h-5 w-5" />
              </div>
              <div>
                <CardTitle className="text-base font-bold text-slate-900">
                  Comment les primes sont encaissées
                </CardTitle>
                <CardDescription className="max-w-xl text-xs text-slate-500">
                  Choix du flux côté application mobile : déclaration manuelle avec preuve, ou
                  paiement automatique via API (si activé chez l&apos;opérateur).
                </CardDescription>
              </div>
            </div>
            <Button
              onClick={() => updateConfigMutation.mutate()}
              disabled={updateConfigMutation.isPending || !configDirty}
              className="flex items-center gap-2 self-start rounded-xl bg-blue-600 text-xs font-bold text-white shadow-xs hover:bg-blue-700 disabled:opacity-50 sm:self-auto"
            >
              {updateConfigMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              {configDirty ? 'Enregistrer les modifications' : 'À jour'}
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-5 p-6">
          <div
            className="grid grid-cols-1 gap-4 md:grid-cols-2"
            role="radiogroup"
            aria-label="Mode de paiement"
          >
            <button
              type="button"
              role="radio"
              aria-checked={mode === 'MANUAL'}
              onClick={() => {
                setMode('MANUAL')
                setConfigDirty(true)
              }}
              className={`rounded-2xl border-2 p-5 text-left transition-all ${
                mode === 'MANUAL'
                  ? 'border-blue-600 bg-blue-50/40 shadow-xs'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    className={`rounded-xl p-2.5 ${
                      mode === 'MANUAL' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    <Smartphone className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">Manuel</span>
                      <span className="rounded-full border border-emerald-200 bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                        Recommandé
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Dépôt sur vos comptes configurés ci-dessous + déclaration avec référence
                    </p>
                  </div>
                </div>
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                    mode === 'MANUAL' ? 'border-blue-600 bg-blue-600' : 'border-slate-300'
                  }`}
                >
                  {mode === 'MANUAL' ? <span className="h-2 w-2 rounded-full bg-white" /> : null}
                </span>
              </div>
              <ul className="mt-4 space-y-1.5 border-t border-slate-200/60 pt-3 text-xs text-slate-600">
                <li className="flex gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  Comptes visibles dans l&apos;app client
                </li>
                <li className="flex gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  Validation des preuves dans « Paiements déclarés »
                </li>
              </ul>
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={mode === 'API_DIRECT'}
              onClick={() => {
                setMode('API_DIRECT')
                setConfigDirty(true)
              }}
              className={`rounded-2xl border-2 p-5 text-left transition-all ${
                mode === 'API_DIRECT'
                  ? 'border-blue-600 bg-blue-50/40 shadow-xs'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    className={`rounded-xl p-2.5 ${
                      mode === 'API_DIRECT'
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    <Zap className="h-5 w-5" />
                  </div>
                  <div>
                    <span className="text-sm font-bold text-slate-900">API automatique</span>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Push USSD / webhook — nécessite des clés marchandes actives
                    </p>
                  </div>
                </div>
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                    mode === 'API_DIRECT' ? 'border-blue-600 bg-blue-600' : 'border-slate-300'
                  }`}
                >
                  {mode === 'API_DIRECT' ? (
                    <span className="h-2 w-2 rounded-full bg-white" />
                  ) : null}
                </span>
              </div>
              <ul className="mt-4 space-y-1.5 border-t border-slate-200/60 pt-3 text-xs text-slate-600">
                <li className="flex gap-2">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                  Confirmation serveur sans saisie manuelle
                </li>
                <li className="flex gap-2">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                  Désactivé tant que l&apos;intégration n&apos;est pas finalisée
                </li>
              </ul>
            </button>
          </div>

          <div className="space-y-2 rounded-2xl border border-slate-200/70 bg-slate-50/70 p-4">
            <label
              htmlFor="manual-instructions"
              className="flex items-center gap-2 text-xs font-semibold text-slate-700"
            >
              <FileText className="h-3.5 w-3.5 text-slate-500" />
              Message affiché aux assurés avant la déclaration
            </label>
            <Textarea
              id="manual-instructions"
              value={instructions}
              onChange={(e) => {
                setInstructions(e.target.value)
                setConfigDirty(true)
              }}
              rows={4}
              placeholder="Instructions de paiement..."
              className="rounded-xl bg-white text-xs font-medium leading-relaxed"
            />
            <p className="flex items-start gap-1.5 text-[11px] text-slate-500">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              Ce texte apparaît sur l&apos;écran « Déclarer un règlement » de l&apos;application
              mobile.
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Comptes de versement */}
      <Card className="border-slate-200/80 shadow-xs">
        <CardHeader className="border-b border-slate-100 bg-slate-50/50 pb-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-2.5 text-emerald-600">
                <Building2 className="h-5 w-5" />
              </div>
              <div>
                <CardTitle className="text-base font-bold text-slate-900">
                  Comptes de versement
                </CardTitle>
                <CardDescription className="text-xs text-slate-500">
                  {activeCount} actif{activeCount !== 1 ? 's' : ''} sur {manualMethods.length}{' '}
                  compte{manualMethods.length !== 1 ? 's' : ''} — visibles lors du choix du moyen de
                  paiement.
                </CardDescription>
              </div>
            </div>
            <Button
              type="button"
              onClick={() => {
                setIsAdding((v) => !v)
                setFormError(null)
              }}
              className="flex items-center gap-1.5 self-start rounded-xl bg-emerald-600 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 sm:self-auto"
            >
              {isAdding ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              {isAdding ? 'Fermer' : 'Nouveau compte'}
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-5 p-6">
          {isAdding && (
            <form
              onSubmit={handleAddSubmit}
              className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50/30 p-5"
            >
              <div>
                <p className="text-xs font-bold text-slate-800">Type de moyen</p>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                  {METHOD_TYPES.map((t) => {
                    const Icon = t.icon
                    const selected = newType === t.value
                    return (
                      <button
                        key={t.value}
                        type="button"
                        onClick={() => setNewType(t.value)}
                        className={`flex flex-col items-center gap-1 rounded-xl border-2 px-2 py-2.5 text-center transition-all ${
                          selected
                            ? `border-transparent bg-white shadow-xs ring-2 ${t.ring}`
                            : 'border-slate-200/80 bg-white hover:border-slate-300'
                        }`}
                      >
                        <Icon className={`h-4 w-4 ${selected ? '' : 'text-slate-400'}`} />
                        <span className="text-[10px] font-bold leading-tight text-slate-800">
                          {t.short}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>

              {formError ? (
                <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
                  {formError}
                </p>
              ) : null}

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Nom affiché *
                  </label>
                  <Input
                    value={newLabel}
                    onChange={(e) => setNewLabel(e.target.value)}
                    placeholder={typeDefFor(newType).label}
                    className="rounded-xl bg-white text-xs font-medium"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Numéro / RIB / code marchand *
                  </label>
                  <Input
                    value={newAccountNumber}
                    onChange={(e) => setNewAccountNumber(e.target.value)}
                    placeholder="690 00 00 00 ou IBAN…"
                    className="rounded-xl bg-white font-mono text-xs font-medium"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Bénéficiaire
                  </label>
                  <Input
                    value={newAccountName}
                    onChange={(e) => setNewAccountName(e.target.value)}
                    placeholder="Raison sociale du compte"
                    className="rounded-xl bg-white text-xs font-medium"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Consigne pour ce compte
                  </label>
                  <Input
                    value={newMethodInstructions}
                    onChange={(e) => setNewMethodInstructions(e.target.value)}
                    placeholder="Optionnel — ex. sans frais marchand"
                    className="rounded-xl bg-white text-xs font-medium"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-emerald-200/60 pt-3">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setIsAdding(false)}
                  className="rounded-xl text-xs"
                >
                  Annuler
                </Button>
                <Button
                  type="submit"
                  disabled={addMethodMutation.isPending}
                  className="flex items-center gap-1.5 rounded-xl bg-emerald-600 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  {addMethodMutation.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Check className="h-3.5 w-3.5" />
                  )}
                  Ajouter
                </Button>
              </div>
            </form>
          )}

          {manualMethods.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-slate-200 p-10 text-center">
              <CreditCard className="mx-auto mb-3 h-10 w-10 text-slate-300" />
              <p className="text-sm font-semibold text-slate-700">Aucun compte configuré</p>
              <p className="mx-auto mt-1 max-w-sm text-xs text-slate-500">
                Ajoutez au moins un numéro Orange Money, MTN ou un RIB pour que les clients puissent
                déclarer un paiement.
              </p>
              {!isAdding && (
                <Button
                  type="button"
                  onClick={() => setIsAdding(true)}
                  variant="outline"
                  className="mt-4 rounded-xl border-blue-200 text-xs font-bold text-blue-600 hover:bg-blue-50"
                >
                  <Plus className="mr-1 h-3.5 w-3.5" />
                  Créer le premier compte
                </Button>
              )}
            </div>
          ) : (
            <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {manualMethods.map((m) => {
                const def = typeDefFor(m.type)
                const IconComp = def.icon
                const toggling =
                  toggleMethodMutation.isPending &&
                  toggleMethodMutation.variables?.id === m.id

                return (
                  <li
                    key={m.id}
                    className={`rounded-2xl border p-4 transition-all ${
                      m.is_active
                        ? 'border-slate-200 bg-white shadow-xs'
                        : 'border-slate-200/60 bg-slate-50/80 opacity-75'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-start gap-3">
                        <div className={`shrink-0 rounded-xl border p-2.5 ${def.color}`}>
                          <IconComp className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="truncate text-sm font-bold text-slate-900">{m.label}</h4>
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                                m.is_active
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                  : 'border-slate-200 bg-slate-100 text-slate-500'
                              }`}
                            >
                              {m.is_active ? 'Actif' : 'Masqué'}
                            </span>
                          </div>
                          <p className="mt-1 flex items-center gap-1 font-mono text-xs font-semibold text-slate-800">
                            <span className="truncate">{m.account_number}</span>
                            <button
                              type="button"
                              title="Copier le numéro"
                              onClick={() => copyAccount(m.id, m.account_number)}
                              className="shrink-0 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-blue-600"
                            >
                              {copiedId === m.id ? (
                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </p>
                          {m.account_name ? (
                            <p className="mt-0.5 text-[11px] text-slate-600">
                              {m.account_name}
                            </p>
                          ) : null}
                          {m.instructions ? (
                            <p className="mt-1 line-clamp-2 text-[11px] italic text-slate-500">
                              {m.instructions}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={toggling}
                        onClick={() =>
                          toggleMethodMutation.mutate({
                            id: m.id,
                            is_active: !m.is_active,
                          })
                        }
                        className="rounded-lg text-[11px] font-bold"
                      >
                        {toggling ? (
                          <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                        ) : null}
                        {m.is_active ? 'Masquer' : 'Réactiver'}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setDeleteTarget(m)}
                        className="rounded-lg border-rose-200 text-[11px] font-bold text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="mr-1 h-3.5 w-3.5" />
                        Supprimer
                      </Button>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      {deleteTarget ? (
        <ConfirmDeleteModal
          method={deleteTarget}
          pending={deleteMethodMutation.isPending}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={() => deleteMethodMutation.mutate(deleteTarget.id)}
        />
      ) : null}
    </div>
  )
}
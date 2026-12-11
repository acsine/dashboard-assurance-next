'use client'

import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import SearchableSelect from '@/components/ui/searchable-select'
import { Input } from '@/components/ui/input'
import { toast } from 'sonner'
import { Loader2, Trash2 } from 'lucide-react'
import { commissionRatesApi, asList, type CommissionRateRule } from '@/lib/api/mobi-assur'
import { ConfigFormModal, ConfigListHeader } from '@/components/dashboard/ConfigSection'

const labelClass = 'text-[10px] font-bold text-gray-500 uppercase tracking-wider block'

const EMPTY_FORM = {
  applies_to: 'CONTRACT',
  product_type: '*',
  product_line: '*',
  subscription_type: '',
  rate_mode: 'PERCENT',
  rate_value: '0.10',
  label: '',
}

export function CommissionRatesPanel() {
  const queryClient = useQueryClient()
  const [addOpen, setAddOpen] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)

  const { data, isLoading } = useQuery({
    queryKey: ['commission-rates'],
    queryFn: () => commissionRatesApi.list(),
  })

  const createMutation = useMutation({
    mutationFn: () => {
      let rateValue = Number(form.rate_value)
      if (form.rate_mode === 'PERCENT' && rateValue > 1) {
        rateValue = rateValue / 100
      }
      return commissionRatesApi.create({
        applies_to: form.applies_to as 'CONTRACT' | 'PROSPECT' | 'CLIENT',
        product_type: form.product_type || '*',
        product_line: form.product_line || '*',
        subscription_type: form.subscription_type || null,
        rate_mode: form.rate_mode as 'PERCENT' | 'FIXED',
        rate_value: rateValue,
        label: form.label || null,
        is_active: true,
      })
    },
    onSuccess: () => {
      toast.success('Règle de commission créée')
      setAddOpen(false)
      setForm(EMPTY_FORM)
      queryClient.invalidateQueries({ queryKey: ['commission-rates'] })
    },
    onError: (e: Error) => toast.error(e?.message || 'Erreur'),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => commissionRatesApi.delete(id),
    onSuccess: () => {
      toast.success('Règle supprimée')
      queryClient.invalidateQueries({ queryKey: ['commission-rates'] })
    },
    onError: (e: Error) => toast.error(e?.message || 'Erreur'),
  })

  const rules = asList<CommissionRateRule>(data)

  const closeAdd = () => {
    setAddOpen(false)
    setForm(EMPTY_FORM)
  }

  return (
    <div className="space-y-4">
      <ConfigListHeader
        countLabel={`${rules.length} règle${rules.length !== 1 ? 's' : ''} de commission`}
        onAdd={() => setAddOpen(true)}
      />

      {isLoading ? (
        <div className="py-12 text-center text-slate-400">
          <Loader2 className="mx-auto mb-3 h-8 w-8 animate-spin text-blue-500" />
        </div>
      ) : rules.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 py-12 text-center">
          <p className="text-sm font-semibold text-slate-600">Aucune règle de commission</p>
          <p className="mt-1 text-xs text-slate-500">Cliquez sur Ajouter pour en créer une.</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-100">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/80 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                <th className="px-3 py-3">Libellé</th>
                <th className="px-3 py-3">Appliqué à</th>
                <th className="px-3 py-3">Produit</th>
                <th className="px-3 py-3">Mode</th>
                <th className="px-3 py-3">Valeur</th>
                <th className="px-3 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rules.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/70">
                  <td className="px-3 py-3.5 text-sm font-bold text-slate-900">{r.label || '—'}</td>
                  <td className="px-3 py-3.5 text-xs font-medium text-slate-600">{r.applies_to}</td>
                  <td className="px-3 py-3.5 text-xs font-medium text-slate-600">
                    {r.product_type} / {r.product_line}
                    {r.subscription_type ? ` / ${r.subscription_type}` : ''}
                  </td>
                  <td className="px-3 py-3.5 text-xs font-semibold text-slate-700">{r.rate_mode}</td>
                  <td className="px-3 py-3.5 text-sm font-extrabold text-slate-900">
                    {r.rate_mode === 'PERCENT'
                      ? `${(Number(r.rate_value) * 100).toFixed(2)} %`
                      : `${Number(r.rate_value).toLocaleString('fr-FR')} FCFA`}
                  </td>
                  <td className="px-3 py-3.5 text-right">
                    <button
                      type="button"
                      className="inline-flex rounded-xl border-0 bg-rose-50 p-2 text-rose-600 transition-all hover:bg-rose-100"
                      onClick={() => deleteMutation.mutate(r.id)}
                      disabled={deleteMutation.isPending}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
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
          title="Nouvelle règle de commission"
          description="Définissez le périmètre, le mode et la valeur de la règle."
          onClose={closeAdd}
        >
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              createMutation.mutate()
            }}
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className={labelClass}>Appliqué à</label>
                <SearchableSelect
                  value={form.applies_to}
                  onChange={(val) => setForm({ ...form, applies_to: val })}
                  options={[
                    { value: 'CONTRACT', label: 'Contrat' },
                    { value: 'PROSPECT', label: 'Prospect' },
                    { value: 'CLIENT', label: 'Client' },
                  ]}
                />
              </div>
              <div className="space-y-1.5">
                <label className={labelClass}>Type produit</label>
                <SearchableSelect
                  value={form.product_type}
                  onChange={(val) => setForm({ ...form, product_type: val })}
                  options={[
                    { value: '*', label: 'Tous types' },
                    { value: 'CAT1', label: 'CAT1' },
                    { value: 'CAT11', label: 'CAT11' },
                    { value: 'SANTE', label: 'SANTÉ' },
                    { value: 'VOYAGE', label: 'VOYAGE' },
                    { value: 'AUTRE', label: 'AUTRE' },
                  ]}
                />
              </div>
              <div className="space-y-1.5">
                <label className={labelClass}>Ligne produit</label>
                <SearchableSelect
                  value={form.product_line}
                  onChange={(val) => setForm({ ...form, product_line: val })}
                  options={[
                    { value: '*', label: 'Toutes lignes' },
                    { value: 'AUTO', label: 'AUTO' },
                    { value: 'SANTE', label: 'SANTÉ' },
                    { value: 'VOYAGE', label: 'VOYAGE' },
                    { value: 'AUTRE', label: 'AUTRE' },
                  ]}
                />
              </div>
              <div className="space-y-1.5">
                <label className={labelClass}>Souscription</label>
                <Input
                  placeholder="Optionnel"
                  value={form.subscription_type}
                  onChange={(e) => setForm({ ...form, subscription_type: e.target.value })}
                  className="h-10 text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className={labelClass}>Mode</label>
                <SearchableSelect
                  value={form.rate_mode}
                  onChange={(val) => setForm({ ...form, rate_mode: val })}
                  options={[
                    { value: 'PERCENT', label: 'Pourcentage' },
                    { value: 'FIXED', label: 'Montant fixe FCFA' },
                  ]}
                />
              </div>
              <div className="space-y-1.5">
                <label className={labelClass}>Valeur</label>
                <Input
                  type="number"
                  step="0.01"
                  placeholder={form.rate_mode === 'PERCENT' ? '0.10 ou 10' : 'Montant FCFA'}
                  value={form.rate_value}
                  onChange={(e) => setForm({ ...form, rate_value: e.target.value })}
                  className="h-10 text-sm"
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <label className={labelClass}>Libellé</label>
                <Input
                  value={form.label}
                  onChange={(e) => setForm({ ...form, label: e.target.value })}
                  className="h-10 text-sm"
                  placeholder="ex. Commission AUTO standard"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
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

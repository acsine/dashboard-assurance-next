/**
 * Nettoie les notes d'historique sinistre (anciennes entrées avec JSON brut).
 */
export function formatSinistreTimelineNote(note: string | null | undefined): string {
  if (!note) return ''
  const text = note.trim()
  if (!text) return ''

  if (text.includes(' Synthèse:')) {
    return text.split(' Synthèse:')[0].trim()
  }

  if (text.startsWith('{') && text.includes('2.0_CIMA_PRO')) {
    try {
      const payload = JSON.parse(text) as {
        expertName?: string
        lineItems?: unknown[]
        reparable?: boolean
      }
      const expert = payload.expertName || 'Expert'
      const lineCount = Array.isArray(payload.lineItems) ? payload.lineItems.length : 0
      const verdict =
        payload.reparable === true
          ? 'réparable'
          : payload.reparable === false
            ? 'perte totale'
            : '—'
      return `Rapport structuré déposé par ${expert} (${lineCount} ligne(s) de chiffrage, véhicule ${verdict}).`
    } catch {
      return "Rapport d'expertise déposé (détail archivé en base)."
    }
  }

  return text
}
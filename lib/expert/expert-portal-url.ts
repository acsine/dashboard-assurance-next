/** Chemin public du portail expert (avec locale next-intl). */
export function expertMandatePath(locale: string, magicToken: string): string {
  const token = magicToken.trim()
  return `/${locale}/expert/${encodeURIComponent(token)}`
}

export function expertMandateUrl(origin: string, locale: string, magicToken: string): string {
  const base = origin.replace(/\/+$/, '')
  return `${base}${expertMandatePath(locale, magicToken)}`
}

/** Récupère magic_token quelle que soit l'enveloppe JSON renvoyée par le backend. */
export function pickMagicToken(source: unknown): string | null {
  if (!source || typeof source !== 'object') return null
  const record = source as Record<string, unknown>
  if (typeof record.magic_token === 'string' && record.magic_token.trim()) {
    return record.magic_token.trim()
  }
  if (record.data && typeof record.data === 'object') {
    const nested = pickMagicToken(record.data)
    if (nested) return nested
  }
  if (record.sinistre && typeof record.sinistre === 'object') {
    const nested = pickMagicToken(record.sinistre)
    if (nested) return nested
  }
  return null
}
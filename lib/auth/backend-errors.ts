/** Extrait un message lisible depuis les réponses JSON du backend Bethel. */
export function backendErrorMessage(payload: unknown, fallback = 'Erreur serveur'): string {
  if (!payload || typeof payload !== 'object') return fallback
  const record = payload as Record<string, unknown>
  if (typeof record.detail === 'string' && record.detail.trim()) return record.detail
  if (typeof record.message === 'string' && record.message.trim()) return record.message
  if (Array.isArray(record.detail)) {
    return record.detail
      .map((item) => (typeof item === 'object' && item && 'msg' in item ? String((item as { msg: unknown }).msg) : String(item)))
      .join(', ')
  }
  return fallback
}

/** Message utilisateur pour les échecs de connexion (y compris 500 backend mal gérés). */
export function loginFailureMessage(status: number, payload: unknown): string {
  const raw = backendErrorMessage(payload, '')
  const genericInternal =
    status === 500 &&
    (!raw || /internal server error/i.test(raw) || raw === 'Internal server error')

  if (genericInternal) {
    return 'Connexion impossible : le service d’authentification est en erreur côté serveur. Vérifiez API_URL / SESSION_SECRET sur Vercel et l’état du backend (gestion-assurance-back).'
  }
  if (status === 401 || status === 403) {
    return raw || 'Email/téléphone ou mot de passe incorrect, ou accès non autorisé.'
  }
  if (status === 422) {
    return raw || 'Certaines valeurs saisies sont invalides.'
  }
  return raw || 'Connexion refusée.'
}
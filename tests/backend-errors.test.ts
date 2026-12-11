import { describe, expect, it } from 'vitest'
import { loginFailureMessage } from '@/lib/auth/backend-errors'

describe('loginFailureMessage', () => {
  it('explique un 500 générique du backend', () => {
    const message = loginFailureMessage(500, { error: true, message: 'Internal server error' })
    expect(message).toContain('service d’authentification')
  })

  it('conserve un message métier du backend', () => {
    expect(loginFailureMessage(401, { message: 'Mot de passe incorrect' })).toBe(
      'Mot de passe incorrect',
    )
  })
})
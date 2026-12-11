import { describe, expect, it } from 'vitest'
import { expertMandatePath, expertMandateUrl, pickMagicToken } from '@/lib/expert/expert-portal-url'

describe('expert-portal-url', () => {
  it('construit le chemin avec locale', () => {
    expect(expertMandatePath('fr', 'abc-123')).toBe('/fr/expert/abc-123')
  })

  it('extrait magic_token dans data', () => {
    expect(pickMagicToken({ data: { magic_token: ' tok ' } })).toBe('tok')
  })

  it('URL absolue', () => {
    expect(expertMandateUrl('https://app.test', 'fr', 'x')).toBe('https://app.test/fr/expert/x')
  })
})
import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Portail expert — Bethel Comprehensive Insurance',
  description: 'Mission d’expertise automobile mandatée par Bethel Comprehensive Insurance.',
}

export default function ExpertPortalLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>
}
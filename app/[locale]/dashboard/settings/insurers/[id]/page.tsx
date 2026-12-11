'use client'

export const dynamic = 'force-dynamic'

import { use } from 'react'
import { InsurerDetailPanel } from '@/components/dashboard/InsurerDetailPanel'
import { RoleGuard } from '@/components/auth/RoleGuard'

export default function InsurerDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  return (
    <RoleGuard permission="settings:manage">
      <InsurerDetailPanel insurerId={id} />
    </RoleGuard>
  )
}

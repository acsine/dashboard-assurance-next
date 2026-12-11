'use client'

import { Suspense } from 'react'
import { useAuth } from '@/lib/hooks/use-auth'
import Sidebar from '@/components/dashboard/Sidebar'
import { SupportSseListener } from '@/components/dashboard/SupportSseListener'
import { IdleSessionGuard } from '@/components/dashboard/IdleSessionGuard'
import { Loader2 } from 'lucide-react'

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuth(true)

  if (!isAuthenticated) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-gray-950">
        <div className="text-center space-y-3">
          <Loader2 className="h-8 w-8 animate-spin text-blue-500 mx-auto" />
          <p className="text-sm text-gray-400">Authentification en cours...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-dvh min-h-0 overflow-hidden bg-slate-50">
      <Suspense fallback={null}>
        <Sidebar />
      </Suspense>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <SupportSseListener />
        <IdleSessionGuard />
        <main className="flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto">
          {children}
        </main>
      </div>
    </div>
  )
}

import { useState, useEffect } from 'react'
import { usePathname } from '@/i18n/navigation'
import { useAuthStore } from '@/lib/stores/auth-store'
import { useSidebarStore } from '@/lib/stores/sidebar-store'
import {
  LayoutDashboard,
  Users,
  FileText,
  UserCheck,
  TrendingUp,
  Wallet,
  Settings,
  LogOut,
  ShieldAlert,
  ChevronLeft,
  ChevronRight,
  Menu,
  Loader2,
  MessageSquare,
  Target,
  Building2,
  Gift,
  AlertTriangle,
  CreditCard,
  Inbox,
  ClipboardList,
} from 'lucide-react'
import Link from 'next/link'
import { authApi, portalClientApi } from '@/lib/api/mobi-assur'
import { ROLES, type Role } from '@/lib/auth/roles'
import { useLocale, useTranslations } from 'next-intl'
import { useQuery } from '@tanstack/react-query'

export default function Sidebar() {
  const pathname = usePathname()
  const locale = useLocale()
  const t = useTranslations('nav')
  const tCommon = useTranslations('common')
  const { logout, user } = useAuthStore()
  const { isMobileOpen, setIsMobileOpen } = useSidebarStore()
  const [isCollapsed, setIsCollapsed] = useState(false)
  const [navigatingTo, setNavigatingTo] = useState<string | null>(null)
  const [isLoggingOut, setIsLoggingOut] = useState(false)

  // Requête légère pour badges temps réel
  const { data: portalKpis } = useQuery({
    queryKey: ['portal-kpis-sidebar'],
    queryFn: () => portalClientApi.kpis(),
    staleTime: 60_000,
  })

  // Clear loading state and close mobile drawer on navigation
  useEffect(() => {
    setIsMobileOpen(false)
    setNavigatingTo(null)
  }, [pathname])

  const handleLogout = async () => {
    if (isLoggingOut) return
    setIsLoggingOut(true)
    try {
      await authApi.logout().catch(() => undefined)
      logout()
      window.location.href = `/${locale}`
    } catch {
      setIsLoggingOut(false)
    }
  }

  const handleNavigation = (path: string, e: React.MouseEvent) => {
    if (pathname === path || (path !== '/dashboard' && pathname.startsWith(path))) {
      setIsMobileOpen(false)
      return
    }
    setNavigatingTo(path)
  }

  const userRole = user?.role

  // 4 Pôles Métiers Structurés ProMax
  const sections = [
    {
      title: t('sectionOperations'),
      items: [
        {
          name: t('overview'),
          path: '/dashboard',
          icon: LayoutDashboard,
          roles: [ROLES.ADMIN, ROLES.RESPONSABLE],
        },
        {
          name: t('clients'),
          path: '/dashboard/clients',
          icon: Users,
          roles: [ROLES.ADMIN, ROLES.RESPONSABLE],
        },
        {
          name: t('contracts'),
          path: '/dashboard/contracts',
          icon: FileText,
          roles: [ROLES.ADMIN, ROLES.RESPONSABLE],
        },
        {
          name: t('claims'),
          path: '/dashboard/sinistres',
          icon: AlertTriangle,
          roles: [ROLES.ADMIN, ROLES.RESPONSABLE],
          badge: portalKpis?.open_claims ? Number(portalKpis.open_claims) : undefined,
          badgeColor: 'bg-rose-500/20 text-rose-300 border border-rose-500/30',
        },
        {
          name: t('declaredPayments'),
          path: '/dashboard/paiements-declares',
          icon: CreditCard,
          roles: [ROLES.ADMIN, ROLES.RESPONSABLE],
          badge: portalKpis?.pending_client_payments ? Number(portalKpis.pending_client_payments) : undefined,
          badgeColor: 'bg-amber-500/20 text-amber-300 border border-amber-500/30',
        },
        {
          name: t('clientRequests'),
          path: '/dashboard/demandes-clients',
          icon: Inbox,
          roles: [ROLES.ADMIN, ROLES.RESPONSABLE],
          badge: portalKpis?.open_requests ? Number(portalKpis.open_requests) : undefined,
          badgeColor: 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30',
        },
      ],
    },
    {
      title: t('sectionCommercial'),
      items: [
        {
          name: t('prospects'),
          path: '/dashboard/prospects',
          icon: UserCheck,
          roles: [ROLES.ADMIN, ROLES.RESPONSABLE],
        },
        {
          name: t('objectives'),
          path: '/dashboard/objectives',
          icon: Target,
          roles: [ROLES.ADMIN, ROLES.RESPONSABLE],
        },
        {
          name: t('niches'),
          path: '/dashboard/niches',
          icon: Building2,
          roles: [ROLES.ADMIN, ROLES.RESPONSABLE],
        },
        {
          name: t('dailyReports'),
          path: '/dashboard/rapports-journaliers',
          icon: ClipboardList,
          roles: [ROLES.ADMIN, ROLES.RESPONSABLE],
        },
      ],
    },
    {
      title: t('sectionFinance'),
      items: [
        {
          name: t('wallet'),
          path: '/dashboard/wallet',
          icon: Wallet,
          roles: [ROLES.ADMIN, ROLES.RESPONSABLE],
        },
        {
          name: t('rewards'),
          path: '/dashboard/rewards',
          icon: Gift,
          roles: [ROLES.ADMIN, ROLES.RESPONSABLE],
        },
      ],
    },
    {
      title: t('sectionSystem'),
      items: [
        {
          name: t('users'),
          path: '/dashboard/users',
          icon: ShieldAlert,
          roles: [ROLES.ADMIN, ROLES.RESPONSABLE],
        },
        {
          name: t('support'),
          path: '/dashboard/support',
          icon: MessageSquare,
          roles: [ROLES.ADMIN, ROLES.RESPONSABLE],
        },
        {
          name: t('paymentAccounts'),
          path: '/dashboard/settings?tab=payment-mode',
          icon: CreditCard,
          roles: [ROLES.ADMIN],
        },
        {
          name: t('settings'),
          path: '/dashboard/settings',
          icon: Settings,
          roles: [ROLES.ADMIN],
        },
      ],
    },
  ]

  return (
    <>
      {isLoggingOut && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/40 backdrop-blur-sm">
          <div className="flex flex-col items-center gap-3 rounded-2xl bg-white px-8 py-6 shadow-xl">
            <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
            <p className="text-sm font-semibold text-slate-700">{t('loggingOut')}</p>
          </div>
        </div>
      )}

      {/* Mobile Drawer Overlay only (no blur, no desktop overlay) */}
      {isMobileOpen && !isLoggingOut && (
        <div 
          className="fixed inset-0 bg-slate-950/50 z-40 md:hidden transition-opacity"
          onClick={() => setIsMobileOpen(false)}
        />
      )}

      <aside
        className={`${
          isMobileOpen ? 'translate-x-0' : '-translate-x-full'
        } md:translate-x-0 ${
          isCollapsed && !isMobileOpen ? 'md:w-20' : 'md:w-68 w-68'
        } fixed md:sticky top-0 left-0 z-50 flex h-dvh min-h-0 shrink-0 flex-col border-r border-slate-800 bg-[#0f172a] text-slate-300 shadow-2xl transition-all duration-300 md:shadow-md`}
      >
        <div className="flex min-h-0 flex-1 flex-col">
          {/* Logo area */}
          <div className={`p-4 border-b border-slate-800/80 flex items-center ${isCollapsed && !isMobileOpen ? 'justify-center' : 'justify-between'}`}>
            <div className="flex items-center gap-3 overflow-hidden">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-700/80 bg-white p-1 shadow-md">
                <img
                  src="/bethel-logo.png"
                  alt="Bethel Comprehensive Insurance"
                  className="h-full w-full object-contain object-center"
                />
              </div>
              {(!isCollapsed || isMobileOpen) && (
                <div className="whitespace-nowrap">
                  <h1 className="text-white font-black text-sm tracking-tight leading-none">Bethel Insurance</h1>
                  <span className="text-[10px] text-amber-400 font-extrabold uppercase tracking-widest block mt-1">
                    {t('portal')}
                  </span>
                </div>
              )}
            </div>
            
            <button
              onClick={() => {
                if (isMobileOpen) {
                  setIsMobileOpen(false)
                } else {
                  setIsCollapsed(!isCollapsed)
                }
              }}
              className={`p-1.5 rounded-xl hover:bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer ${isCollapsed && !isMobileOpen ? 'hidden md:block absolute -right-3 top-6 bg-[#0f172a] border border-slate-700 shadow-lg rounded-full text-slate-300' : ''}`}
            >
              {isMobileOpen ? <ChevronLeft className="h-5 w-5" /> : (isCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-5 w-5" />)}
            </button>
          </div>

          {/* Navigation Items Grouped by Domain */}
          <nav className="custom-scrollbar min-h-0 flex-1 space-y-3.5 overflow-y-auto p-3">
            {sections.map((section, sIdx) => {
              const visibleItems = section.items.filter(
                (item) => userRole !== undefined && item.roles.some((role) => role === userRole)
              )
              if (visibleItems.length === 0) return null

              return (
                <div key={sIdx} className="space-y-1">
                  {(!isCollapsed || isMobileOpen) && (
                    <div className="px-3 pt-1.5 pb-0.5 text-[10px] font-black uppercase tracking-wider text-slate-500 select-none">
                      {section.title}
                    </div>
                  )}
                  {isCollapsed && !isMobileOpen && sIdx > 0 && (
                    <div className="mx-auto w-6 my-2 border-t border-slate-800" />
                  )}
                  <div className="space-y-0.5">
                    {visibleItems.map((item) => {
                      const isActive =
                        pathname === item.path ||
                        (item.path !== '/dashboard' && pathname.startsWith(item.path))
                      const isNavigatingThis = navigatingTo === item.path

                      return (
                        <Link
                          key={item.path}
                          href={item.path}
                          onClick={(e) => handleNavigation(item.path, e)}
                          title={isCollapsed && !isMobileOpen ? item.name : undefined}
                          className={`group relative flex min-h-9 items-center ${isCollapsed && !isMobileOpen ? 'justify-center' : 'justify-between'} px-3 py-2 rounded-xl text-xs font-bold transition-all duration-150 whitespace-nowrap cursor-pointer ${
                            isActive
                              ? 'bg-blue-600 text-white shadow-md shadow-blue-900/40 font-black'
                              : 'text-slate-400 hover:bg-slate-800/70 hover:text-white font-medium'
                          }`}
                        >
                          <div className={`flex items-center ${isCollapsed && !isMobileOpen ? 'justify-center' : 'gap-2.5'}`}>
                            {isNavigatingThis ? (
                              <Loader2 className={`h-4 w-4 shrink-0 animate-spin ${isActive ? 'text-white' : 'text-blue-400'}`} strokeWidth={2.2} />
                            ) : (
                              <item.icon className={`h-4 w-4 shrink-0 transition-transform duration-150 group-hover:scale-105 ${isActive ? 'text-white' : 'text-slate-400 group-hover:text-blue-400'}`} strokeWidth={2} />
                            )}
                            {(!isCollapsed || isMobileOpen) && (
                              <span className="truncate tracking-wide">{item.name}</span>
                            )}
                          </div>
                          
                          {/* Badges de compteurs dynamiques */}
                          {(!isCollapsed || isMobileOpen) && item.badge !== undefined && item.badge > 0 && (
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${item.badgeColor || 'bg-blue-500/20 text-blue-300'}`}>
                              {item.badge}
                            </span>
                          )}
                          {isActive && (!isCollapsed || isMobileOpen) && (!item.badge || item.badge === 0) && (
                            <span className="w-1.5 h-1.5 rounded-full bg-blue-300 shrink-0" />
                          )}
                        </Link>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </nav>
        </div>

        {/* User profile / Logout */}
        <div className="shrink-0 border-t border-slate-800/80 bg-slate-950/40 p-3.5">
          {(!isCollapsed || isMobileOpen) && (
            <div className="flex items-center gap-3 p-2.5 bg-slate-900/80 rounded-xl mb-2.5 border border-slate-800">
              <div className="h-8 w-8 shrink-0 rounded-lg bg-blue-600/20 text-blue-400 flex items-center justify-center font-black text-xs border border-blue-500/30">
                {user?.full_name?.charAt(0) || 'A'}
              </div>
              <div className="overflow-hidden">
                <h4 className="text-xs font-bold text-white truncate">
                  {user?.full_name || 'Admin User'}
                </h4>
                <span className="text-[10px] font-extrabold text-blue-400 block uppercase tracking-wider mt-0.5">
                  {userRole}
                </span>
              </div>
            </div>
          )}

          <button
            onClick={handleLogout}
            disabled={isLoggingOut}
            title={isCollapsed && !isMobileOpen ? tCommon('logout') : undefined}
            className={`w-full min-h-10 flex items-center ${isCollapsed && !isMobileOpen ? 'justify-center' : 'gap-2.5'} px-3 py-2 rounded-xl text-xs font-bold transition-all text-slate-400 hover:bg-rose-950/40 hover:text-rose-400 hover:border-rose-900/40 border border-transparent cursor-pointer disabled:cursor-wait disabled:opacity-50`}
          >
            {isLoggingOut ? (
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-rose-400" strokeWidth={2.2} />
            ) : (
              <LogOut className="h-4 w-4 shrink-0" strokeWidth={2.2} />
            )}
            {(!isCollapsed || isMobileOpen) && <span>{tCommon('logout')}</span>}
          </button>
        </div>
      </aside>
    </>
  )
}

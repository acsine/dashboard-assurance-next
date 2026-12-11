import { useState, useEffect } from 'react'
import { usePathname } from '@/i18n/navigation'
import { useSearchParams } from 'next/navigation'
import { useAuthStore } from '@/lib/stores/auth-store'
import { useSidebarStore } from '@/lib/stores/sidebar-store'
import {
  LayoutDashboard,
  Users,
  FileText,
  UserCheck,
  Wallet,
  Settings,
  LogOut,
  ShieldAlert,
  ChevronLeft,
  ChevronRight,
  Loader2,
  MessageSquare,
  Target,
  Building2,
  Gift,
  AlertTriangle,
  CreditCard,
  Inbox,
  ClipboardList,
  ChevronDown,
  type LucideIcon,
} from 'lucide-react'
import Link from 'next/link'
import { authApi, portalClientApi } from '@/lib/api/mobi-assur'
import { ROLES, type Role } from '@/lib/auth/roles'
import { useLocale, useTranslations } from 'next-intl'
import { useQuery } from '@tanstack/react-query'

const SETTINGS_BASE = '/dashboard/settings'

const CONFIGURATION_SUBMENU: { tab: string; labelKey: string; group?: string }[] = [
  { tab: 'payment-mode', labelKey: 'configPayment', group: 'Encaissement' },
  { tab: 'pricing', labelKey: 'configPricing', group: 'Offre' },
  { tab: 'commissions', labelKey: 'configCommissions', group: 'Offre' },
  { tab: 'insurers', labelKey: 'configInsurers', group: 'Offre' },
  { tab: 'categories', labelKey: 'configCategories', group: 'CIMA Auto' },
  { tab: 'zones', labelKey: 'configZones', group: 'CIMA Auto' },
  { tab: 'durations', labelKey: 'configDurations', group: 'CIMA Auto' },
  { tab: 'rc', labelKey: 'configRc', group: 'CIMA Auto' },
  { tab: 'vignette', labelKey: 'configVignette', group: 'CIMA Auto' },
  { tab: 'fees', labelKey: 'configFees', group: 'CIMA Auto' },
  { tab: 'branches', labelKey: 'configBranches', group: 'Autres' },
  { tab: 'validation', labelKey: 'configValidation', group: 'Autres' },
]

type NavLinkItem = {
  type: 'link'
  name: string
  path: string
  icon: LucideIcon
  roles: Role[]
  badge?: number
  badgeColor?: string
}

type NavGroupItem = {
  type: 'group'
  id: string
  name: string
  icon: LucideIcon
  roles: Role[]
  children: { tab: string; label: string; path: string; group?: string }[]
}

type NavItem = NavLinkItem | NavGroupItem

export default function Sidebar() {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const locale = useLocale()
  const t = useTranslations('nav')
  const tCommon = useTranslations('common')
  const { logout, user } = useAuthStore()
  const { isMobileOpen, setIsMobileOpen } = useSidebarStore()
  const [isCollapsed, setIsCollapsed] = useState(false)
  const [navigatingTo, setNavigatingTo] = useState<string | null>(null)
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const [configMenuOpen, setConfigMenuOpen] = useState(false)
  const [activeSettingsTab, setActiveSettingsTab] = useState('payment-mode')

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
    if (pathname.startsWith(SETTINGS_BASE)) {
      setConfigMenuOpen(true)
      if (pathname.includes('/insurers/')) {
        setActiveSettingsTab('insurers')
      } else {
        const tab = searchParams.get('tab')
        setActiveSettingsTab(
          tab && CONFIGURATION_SUBMENU.some((c) => c.tab === tab) ? tab : 'payment-mode',
        )
      }
    }
  }, [pathname, searchParams, setIsMobileOpen])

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

  const handleNavigation = (path: string) => {
    const base = path.split('?')[0]
    const onSameRoute =
      pathname === base || (base !== '/dashboard' && pathname.startsWith(base))

    if (path.startsWith(SETTINGS_BASE)) {
      setConfigMenuOpen(true)
    }

    // Changement d’onglet Paramètres : même pathname, seul ?tab= change → pas de spinner
    if (onSameRoute && path.includes('?')) {
      setNavigatingTo(null)
      setIsMobileOpen(false)
      return
    }

    if (onSameRoute) {
      setIsMobileOpen(false)
      return
    }

    setNavigatingTo(path)
  }

  const configurationGroup: NavGroupItem = {
    type: 'group',
    id: 'configuration',
    name: t('configuration'),
    icon: Settings,
    roles: [ROLES.ADMIN],
    children: CONFIGURATION_SUBMENU.map((item) => ({
      tab: item.tab,
      label: t(item.labelKey),
      path: `${SETTINGS_BASE}?tab=${item.tab}`,
      group: item.group,
    })),
  }

  const userRole = user?.role

  const mkLink = (
    item: Omit<NavLinkItem, 'type'>,
  ): NavLinkItem => ({ type: 'link', ...item })

  // 4 Pôles Métiers Structurés ProMax
  const sections: { title: string; items: NavItem[] }[] = [
    {
      title: t('sectionOperations'),
      items: [
        mkLink({
          name: t('overview'),
          path: '/dashboard',
          icon: LayoutDashboard,
          roles: [ROLES.ADMIN, ROLES.RESPONSABLE],
        }),
        mkLink({
          name: t('clients'),
          path: '/dashboard/clients',
          icon: Users,
          roles: [ROLES.ADMIN, ROLES.RESPONSABLE],
        }),
        mkLink({
          name: t('contracts'),
          path: '/dashboard/contracts',
          icon: FileText,
          roles: [ROLES.ADMIN, ROLES.RESPONSABLE],
        }),
        mkLink({
          name: t('claims'),
          path: '/dashboard/sinistres',
          icon: AlertTriangle,
          roles: [ROLES.ADMIN, ROLES.RESPONSABLE],
          badge: portalKpis?.open_claims ? Number(portalKpis.open_claims) : undefined,
          badgeColor: 'bg-rose-500/20 text-rose-300 border border-rose-500/30',
        }),
        mkLink({
          name: t('declaredPayments'),
          path: '/dashboard/paiements-declares',
          icon: CreditCard,
          roles: [ROLES.ADMIN, ROLES.RESPONSABLE],
          badge: portalKpis?.pending_client_payments
            ? Number(portalKpis.pending_client_payments)
            : undefined,
          badgeColor: 'bg-amber-500/20 text-amber-300 border border-amber-500/30',
        }),
        mkLink({
          name: t('clientRequests'),
          path: '/dashboard/demandes-clients',
          icon: Inbox,
          roles: [ROLES.ADMIN, ROLES.RESPONSABLE],
          badge: portalKpis?.open_requests ? Number(portalKpis.open_requests) : undefined,
          badgeColor: 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30',
        }),
      ],
    },
    {
      title: t('sectionCommercial'),
      items: [
        mkLink({
          name: t('prospects'),
          path: '/dashboard/prospects',
          icon: UserCheck,
          roles: [ROLES.ADMIN, ROLES.RESPONSABLE],
        }),
        mkLink({
          name: t('objectives'),
          path: '/dashboard/objectives',
          icon: Target,
          roles: [ROLES.ADMIN, ROLES.RESPONSABLE],
        }),
        mkLink({
          name: t('niches'),
          path: '/dashboard/niches',
          icon: Building2,
          roles: [ROLES.ADMIN, ROLES.RESPONSABLE],
        }),
        mkLink({
          name: t('dailyReports'),
          path: '/dashboard/rapports-journaliers',
          icon: ClipboardList,
          roles: [ROLES.ADMIN, ROLES.RESPONSABLE],
        }),
      ],
    },
    {
      title: t('sectionFinance'),
      items: [
        mkLink({
          name: t('wallet'),
          path: '/dashboard/wallet',
          icon: Wallet,
          roles: [ROLES.ADMIN, ROLES.RESPONSABLE],
        }),
        mkLink({
          name: t('rewards'),
          path: '/dashboard/rewards',
          icon: Gift,
          roles: [ROLES.ADMIN, ROLES.RESPONSABLE],
        }),
      ],
    },
    {
      title: t('sectionSystem'),
      items: [
        mkLink({
          name: t('users'),
          path: '/dashboard/users',
          icon: ShieldAlert,
          roles: [ROLES.ADMIN, ROLES.RESPONSABLE],
        }),
        mkLink({
          name: t('support'),
          path: '/dashboard/support',
          icon: MessageSquare,
          roles: [ROLES.ADMIN, ROLES.RESPONSABLE],
        }),
        configurationGroup,
      ],
    },
  ]

  const isSettingsRoute = pathname.startsWith(SETTINGS_BASE)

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
                      if (item.type === 'group') {
                        const group = item
                        const groupActive = isSettingsRoute
                        const showChildren =
                          configMenuOpen && (!isCollapsed || isMobileOpen)

                        if (isCollapsed && !isMobileOpen) {
                          return (
                            <Link
                              key={group.id}
                              href={`${SETTINGS_BASE}?tab=payment-mode`}
                              title={group.name}
                              onClick={() => handleNavigation(`${SETTINGS_BASE}?tab=payment-mode`)}
                              className={`flex min-h-9 items-center justify-center rounded-xl px-3 py-2 text-xs font-bold transition-all ${
                                groupActive
                                  ? 'bg-blue-600 text-white shadow-md'
                                  : 'text-slate-400 hover:bg-slate-800/70 hover:text-white'
                              }`}
                            >
                              <group.icon className="h-4 w-4 shrink-0" strokeWidth={2} />
                            </Link>
                          )
                        }

                        return (
                          <div key={group.id} className="space-y-0.5">
                            <button
                              type="button"
                              onClick={() => setConfigMenuOpen((open) => !open)}
                              className={`group flex w-full min-h-9 items-center justify-between rounded-xl px-3 py-2 text-xs font-bold transition-all ${
                                groupActive
                                  ? 'bg-slate-800/90 text-white'
                                  : 'text-slate-400 hover:bg-slate-800/70 hover:text-white'
                              }`}
                            >
                              <span className="flex items-center gap-2.5">
                                <group.icon
                                  className={`h-4 w-4 shrink-0 ${groupActive ? 'text-blue-300' : 'text-slate-400 group-hover:text-blue-400'}`}
                                  strokeWidth={2}
                                />
                                <span className="truncate tracking-wide">{group.name}</span>
                              </span>
                              <ChevronDown
                                className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${showChildren ? 'rotate-180' : ''}`}
                              />
                            </button>
                            {showChildren ? (
                              <div className="ml-3 space-y-0.5 border-l border-slate-700/80 pl-2">
                                {group.children.map((child, idx) => {
                                  const childActive =
                                    isSettingsRoute && activeSettingsTab === child.tab
                                  const navBase = navigatingTo?.split('?')[0]
                                  const isNavigatingThis =
                                    navigatingTo === child.path && pathname !== navBase
                                  const showGroup =
                                    child.group &&
                                    child.group !== group.children[idx - 1]?.group
                                  return (
                                    <div key={child.tab}>
                                      {showGroup ? (
                                        <p className="px-2.5 pb-0.5 pt-2 text-[9px] font-bold uppercase tracking-wider text-slate-600">
                                          {child.group}
                                        </p>
                                      ) : null}
                                      <Link
                                        href={child.path}
                                        onClick={() => handleNavigation(child.path)}
                                        className={`flex min-h-8 items-center rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-all ${
                                          childActive
                                            ? 'bg-blue-600 text-white shadow-sm'
                                            : 'text-slate-500 hover:bg-slate-800/60 hover:text-slate-200'
                                        }`}
                                      >
                                        {isNavigatingThis ? (
                                          <Loader2 className="mr-2 h-3.5 w-3.5 shrink-0 animate-spin" />
                                        ) : null}
                                        <span className="truncate">{child.label}</span>
                                      </Link>
                                    </div>
                                  )
                                })}
                              </div>
                            ) : null}
                          </div>
                        )
                      }

                      const link = item
                      const isActive =
                        pathname === link.path ||
                        (link.path !== '/dashboard' && pathname.startsWith(link.path))
                      const isNavigatingThis = navigatingTo === link.path

                      return (
                        <Link
                          key={link.path}
                          href={link.path}
                          onClick={() => handleNavigation(link.path)}
                          title={isCollapsed && !isMobileOpen ? link.name : undefined}
                          className={`group relative flex min-h-9 items-center ${isCollapsed && !isMobileOpen ? 'justify-center' : 'justify-between'} px-3 py-2 rounded-xl text-xs font-bold transition-all duration-150 whitespace-nowrap cursor-pointer ${
                            isActive
                              ? 'bg-blue-600 text-white shadow-md shadow-blue-900/40 font-black'
                              : 'text-slate-400 hover:bg-slate-800/70 hover:text-white font-medium'
                          }`}
                        >
                          <div
                            className={`flex items-center ${isCollapsed && !isMobileOpen ? 'justify-center' : 'gap-2.5'}`}
                          >
                            {isNavigatingThis ? (
                              <Loader2
                                className={`h-4 w-4 shrink-0 animate-spin ${isActive ? 'text-white' : 'text-blue-400'}`}
                                strokeWidth={2.2}
                              />
                            ) : (
                              <link.icon
                                className={`h-4 w-4 shrink-0 transition-transform duration-150 group-hover:scale-105 ${isActive ? 'text-white' : 'text-slate-400 group-hover:text-blue-400'}`}
                                strokeWidth={2}
                              />
                            )}
                            {(!isCollapsed || isMobileOpen) && (
                              <span className="truncate tracking-wide">{link.name}</span>
                            )}
                          </div>

                          {(!isCollapsed || isMobileOpen) &&
                            link.badge !== undefined &&
                            link.badge > 0 && (
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${link.badgeColor || 'bg-blue-500/20 text-blue-300'}`}
                              >
                                {link.badge}
                              </span>
                            )}
                          {isActive &&
                            (!isCollapsed || isMobileOpen) &&
                            (!link.badge || link.badge === 0) && (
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

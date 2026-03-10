import {
  createContext,
  startTransition,
  useContext,
  useLayoutEffect,
  useState,
} from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { NavLink, Outlet } from 'react-router-dom'

import { getCurrentUser } from '@/lib/api'
import { roleKeys, roleLabels, type RoleKey } from '@/lib/constants'
import { updateUiStore, useUiStore } from '@/store/ui-store'
import { NativeSelect } from './ui/native-select'

type PageHeader = {
  title: string
  description: string
}

const defaultPageHeader: PageHeader = {
  title: 'Operation visibility logistics.',
  description:
    'Track shipment state changes, exceptions queues, and retries jobs from one control surface.',
}

const PageHeaderContext = createContext<((header: PageHeader) => void) | null>(null)

export function usePageHeader(title: string, description: string) {
  const setPageHeader = useContext(PageHeaderContext)

  if (!setPageHeader) {
    throw new Error('usePageHeader must be used within AppLayout.')
  }

  useLayoutEffect(() => {
    setPageHeader({ title, description })

    return () => {
      setPageHeader(defaultPageHeader)
    }
  }, [description, setPageHeader, title])
}

export function AppLayout() {
  const queryClient = useQueryClient()
  const demoRole = useUiStore((state) => state.demoRole)
  const [pageHeader, setPageHeader] = useState<PageHeader>(defaultPageHeader)
  const currentUserQuery = useQuery({
    queryKey: ['auth', 'me', demoRole],
    queryFn: getCurrentUser,
    staleTime: 60_000,
  })

  const navItems = [
    { to: '/', label: 'Dashboard' },
    { to: '/shipments', label: 'Shipments' },
    // { to: '/exceptions', label: 'Exceptions' },
    { to: '/simulator', label: 'Simulator' },
    // { to: '/manual-events', label: 'Manual Events' },
  ]

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top_left,rgba(33,150,70,0.25),transparent_28%),linear-gradient(180deg,rgba(250,252,255,1),rgba(238,244,248,1))] text-foreground">
      <div className="flex min-h-screen w-full gap-6 p-6">
        <aside className="hidden w-80 max-h-[calc(100vh-48px)] shrink-0 flex-col rounded-[2rem] border border-white/60 bg-white/70 shadow-2xl shadow-slate-200/50 backdrop-blur xl:flex">
          <div className="space-y-3 p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.32em] text-primary">
              Workflow Engine
            </p>
            <h1 className="text-4xl leading-tight">
              Logistic Operations
            </h1>
          </div>

          <nav className="mt-4 grid gap-2 px-4">
            {navItems.map((item, index) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  [
                    'rounded-2xl px-4 py-3 text-sm transition-colors',
                    isActive
                      ? 'bg-primary text-white shadow-lg shadow-slate-950/15'
                      : 'text-slate-600 hover:bg-primary/20 hover:text-slate-950',
                  ].join(' ')
                }
              >
                {index + 1}. {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="mt-auto space-y-3 rounded-b-2xl bg-primary px-4 py-5 text-slate-100">
            <p className="text-xs uppercase tracking-[0.28em] text-slate-300">
              Role
            </p>
            <NativeSelect
              className="w-full text-black"
              selectClassName="bg-white"
              value={demoRole}
              onChange={(event) => {
                const nextRole = event.target.value as RoleKey
                startTransition(() => {
                  updateUiStore((state) => ({
                    ...state,
                    demoRole: nextRole,
                  }))
                })
                void queryClient.invalidateQueries()
              }}
            >
              {roleKeys.map((role) => (
                <option key={role} value={role}>
                  {roleLabels[role]}
                </option>
              ))}
            </NativeSelect>
            <div className="text-sm text-slate-300">
              {currentUserQuery.data?.user ? (
                <>
                  <div className="font-medium text-white">
                    {currentUserQuery.data.user.name}
                  </div>
                  <div>{currentUserQuery.data.user.email}</div>
                </>
              ) : (
                'Resolving seeded demo user...'
              )}
            </div>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col gap-6">
          <header className="mt-4 mb-4 relative z-5 px-6">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-col gap-1">
                <h1 className="text-3xl font-bold leading-tight">
                  {pageHeader.title}
                </h1>
                <p className="text-sm text-muted-foreground">
                  {pageHeader.description}
                </p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-3 xl:hidden">
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    [
                      'rounded-full px-4 py-2 text-sm transition-colors',
                      isActive
                        ? 'bg-primary text-white'
                        : 'border border-slate-200 bg-white text-slate-700',
                    ].join(' ')
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </div>
          </header>

          <main className="min-w-0">
            <PageHeaderContext.Provider value={setPageHeader}>
              <Outlet />
            </PageHeaderContext.Provider>
          </main>
        </div>
      </div>
    </div>
  )
}

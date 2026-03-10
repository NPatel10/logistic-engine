import { startTransition } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { NavLink, Outlet } from 'react-router-dom'

import { getCurrentUser } from '@/lib/api'
import { roleKeys, roleLabels, type RoleKey } from '@/lib/constants'
import { updateUiStore, useUiStore } from '@/store/ui-store'
import { NativeSelect } from './ui/native-select'

export function AppLayout() {
  const queryClient = useQueryClient()
  const demoRole = useUiStore((state) => state.demoRole)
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
    <div className="min-h-screen bg-[radial-gradient(circle_at_top_left,rgba(33,111,255,0.16),transparent_28%),linear-gradient(180deg,rgba(250,252,255,1),rgba(238,244,248,1))] text-foreground">
      <div className="mx-auto flex min-h-screen max-w-375 gap-6 px-4 py-6 lg:px-8">
        <aside className="hidden w-80 max-h-[calc(100vh-48px)] shrink-0 flex-col rounded-[2rem] border border-white/60 bg-white/70 p-6 shadow-2xl shadow-slate-200/50 backdrop-blur xl:flex">
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.32em] text-sky-700">
              Workflow Engine
            </p>
            <h1 className="text-4xl leading-tight">
              Logistic Operations
            </h1>
          </div>

          <nav className="mt-8 grid gap-2">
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
                      : 'text-slate-600 hover:bg-white hover:text-slate-950',
                  ].join(' ')
                }
              >
                {index + 1}. {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="mt-auto space-y-3 rounded-2xl bg-primary px-4 py-5 text-slate-100">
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
          <header className="mt-4 mb-4">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-col gap-2">
                <h1 className="text-3xl leading-tight">
                  Operation visibility logistics.
                </h1>
                <p className="text-sm text-muted-foreground">
                  Track shipment state changes, exceptions queues, and retries jobs from one control surface.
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
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  )
}

import { startTransition } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { NavLink, Outlet } from 'react-router-dom'

import { getCurrentUser } from '@/lib/api'
import { roleKeys, roleLabels, type RoleKey } from '@/lib/constants'
import { updateUiStore, useUiStore } from '@/store/ui-store'
import { Badge } from '@/components/ui/badge'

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
    { to: '/exceptions', label: 'Exceptions' },
    { to: '/simulator', label: 'Simulator' },
  ]

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top_left,_rgba(33,111,255,0.16),_transparent_28%),linear-gradient(180deg,_rgba(250,252,255,1),_rgba(238,244,248,1))] text-foreground">
      <div className="mx-auto flex min-h-screen max-w-[1500px] gap-6 px-4 py-6 lg:px-8">
        <aside className="hidden w-72 shrink-0 flex-col rounded-[2rem] border border-white/60 bg-white/70 p-6 shadow-2xl shadow-slate-200/50 backdrop-blur xl:flex">
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.32em] text-sky-700">
              Logistics Workflow Engine
            </p>
            <h1 className="text-3xl leading-tight">
              Operations visibility for a workflow-heavy logistics backend.
            </h1>
            <p className="text-sm text-muted-foreground">
              Track shipment state changes, partner webhooks, exceptions, and worker retries from one control surface.
            </p>
          </div>

          <nav className="mt-8 grid gap-2">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  [
                    'rounded-2xl px-4 py-3 text-sm transition-colors',
                    isActive
                      ? 'bg-slate-950 text-white shadow-lg shadow-slate-950/15'
                      : 'text-slate-600 hover:bg-white hover:text-slate-950',
                  ].join(' ')
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="mt-auto space-y-3 rounded-2xl border border-slate-200/80 bg-slate-950 px-4 py-5 text-slate-100">
            <p className="text-xs uppercase tracking-[0.28em] text-slate-400">
              Demo Role
            </p>
            <select
              className="h-10 w-full rounded-xl border border-white/10 bg-white/10 px-3 text-sm outline-none"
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
            </select>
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
          <header className="rounded-[2rem] border border-white/70 bg-white/75 p-4 shadow-lg shadow-slate-200/40 backdrop-blur">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.32em] text-sky-700">
                  Backend-first demo
                </p>
                <h2 className="mt-1 text-2xl">
                  Reliable shipment workflows with visible operational recovery.
                </h2>
              </div>
              <div className="flex flex-wrap gap-3">
                <Badge variant="outline" className="border-sky-200 bg-sky-50 text-sky-800">
                  API + Worker + Timeline
                </Badge>
                <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-800">
                  Demo role: {roleLabels[demoRole]}
                </Badge>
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
                        ? 'bg-slate-950 text-white'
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

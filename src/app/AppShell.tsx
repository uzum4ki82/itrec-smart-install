import { NavLink, Outlet } from 'react-router';
import { SCREENS } from '@/app/screens';
import { ConnectionStatus } from '@/ui/ConnectionStatus';
import { UpdatePrompt } from '@/ui/UpdatePrompt';
import { Logo } from '@/ui/Logo';

const primary = SCREENS.filter((s) => s.nav === 'primary');
const secondary = SCREENS.filter((s) => s.nav === 'secondary');

function navClass({ isActive }: { isActive: boolean }): string {
  return [
    'flex min-h-12 items-center gap-3 rounded-lg px-3 text-sm font-medium',
    isActive ? 'bg-itrec-electric/15 text-white' : 'text-white/75 hover:bg-white/10 hover:text-white',
  ].join(' ');
}

export function AppShell() {
  return (
    <div className="flex h-full flex-col lg:flex-row">
      {/* Menú lateral: Windows y tablet horizontal */}
      <aside className="hidden w-64 shrink-0 flex-col overflow-y-auto bg-itrec-navy p-4 lg:flex">
        <Logo className="mb-6 px-3" />
        <nav className="flex flex-col gap-1" aria-label="Navegación principal">
          {primary.map((s) => (
            <NavLink key={s.id} to={s.path} end={s.path === '/'} className={navClass}>
              {s.title}
            </NavLink>
          ))}
        </nav>
        <p className="mt-6 px-3 text-xs font-semibold uppercase tracking-wide text-white/50">Módulos</p>
        <nav className="mt-2 flex flex-col gap-1" aria-label="Módulos">
          {secondary.map((s) => (
            <NavLink key={s.id} to={s.path} className={navClass}>
              {s.title}
            </NavLink>
          ))}
        </nav>
      </aside>

      <div className="flex min-h-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-3 bg-itrec-navy px-4 py-3 lg:bg-itrec-surface lg:border-b lg:border-itrec-border">
          <Logo className="lg:hidden" />
          <ConnectionStatus />
        </header>
        <UpdatePrompt />
        <main className="min-h-0 flex-1 overflow-y-auto p-4 pb-24 lg:p-8 lg:pb-8">
          <Outlet />
        </main>
      </div>

      {/* Barra inferior: Android */}
      <nav
        className="fixed inset-x-0 bottom-0 grid grid-cols-4 border-t border-itrec-border bg-itrec-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
        aria-label="Navegación principal"
      >
        {primary.map((s) => (
          <NavLink
            key={s.id}
            to={s.path}
            end={s.path === '/'}
            className={({ isActive }) =>
              `flex min-h-14 items-center justify-center text-sm font-medium ${isActive ? 'text-itrec-electric-600' : 'text-itrec-ink-soft'}`
            }
          >
            {s.title}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

import type { ReactNode } from 'react';
import { Logo } from '@/ui/Logo';

/** Marco de las pantallas de acceso: cabecera ITREC sobre azul marino y tarjeta blanca. */
export function AuthLayout({ title, children }: { readonly title: string; readonly children: ReactNode }) {
  return (
    <div className="flex min-h-full flex-col bg-itrec-navy">
      <header className="flex flex-col items-center gap-2 px-6 pb-8 pt-[max(2.5rem,env(safe-area-inset-top))]">
        <Logo className="w-64 max-w-full" />
        <span className="text-base font-semibold tracking-[0.2em] text-itrec-electric-300 uppercase">Smart Install</span>
      </header>
      <main className="flex flex-1 justify-center rounded-t-3xl bg-itrec-surface px-6 pb-10 pt-8 sm:items-start sm:bg-transparent">
        <section className="w-full max-w-md sm:rounded-2xl sm:bg-itrec-surface sm:p-8 sm:shadow-xl" aria-labelledby="auth-title">
          <h1 id="auth-title" className="text-2xl font-semibold text-itrec-ink">
            {title}
          </h1>
          <div className="mt-6">{children}</div>
        </section>
      </main>
    </div>
  );
}

export function FullScreenMessage({ title, body }: { readonly title: string; readonly body?: string }) {
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-3 bg-itrec-navy p-6 text-center text-white">
      <Logo className="mb-4 w-48" />
      <p role="status" className="text-lg font-semibold">
        {title}
      </p>
      {body && <p className="max-w-md text-sm text-white/80">{body}</p>}
    </div>
  );
}

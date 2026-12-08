import type { ReactNode } from 'react';
import { Link } from 'react-router';

interface Props {
  readonly title: string;
  readonly subtitle?: ReactNode;
  readonly back?: { readonly to: string; readonly label: string };
  readonly actions?: ReactNode;
  readonly children: ReactNode;
}

/** Estructura común de pantalla: volver, título, acciones y contenido. */
export function Page({ title, subtitle, back, actions, children }: Props) {
  return (
    <section className="mx-auto flex max-w-4xl flex-col gap-6" aria-labelledby="page-title">
      <div className="flex flex-col gap-2">
        {back && (
          <Link to={back.to} className="inline-flex min-h-12 w-fit items-center text-sm font-semibold text-itrec-electric-700 hover:underline">
            ← {back.label}
          </Link>
        )}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 id="page-title" className="break-words text-2xl font-semibold text-itrec-ink">
              {title}
            </h1>
            {subtitle && <div className="mt-1 text-itrec-ink-soft">{subtitle}</div>}
          </div>
          {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
        </div>
      </div>
      {children}
    </section>
  );
}

export function Card({ title, children, actions }: { readonly title?: string; readonly children: ReactNode; readonly actions?: ReactNode }) {
  return (
    <div className="rounded-xl border border-itrec-border bg-itrec-surface p-4 sm:p-5">
      {(title || actions) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          {title && <h2 className="text-lg font-semibold text-itrec-ink">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </div>
  );
}

export function EmptyState({ title, children, action }: { readonly title: string; readonly children?: ReactNode; readonly action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed border-itrec-border bg-itrec-surface p-6">
      <p className="font-semibold text-itrec-ink">{title}</p>
      {children && <p className="text-sm text-itrec-ink-soft">{children}</p>}
      {action}
    </div>
  );
}

export function LoadingRows() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-3">
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-16 animate-pulse rounded-lg bg-itrec-border/70" />
      ))}
    </div>
  );
}

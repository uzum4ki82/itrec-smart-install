import { Link } from 'react-router';
import { isScreenAvailable, SCREENS, type ScreenDef } from '@/app/screens';

interface Props {
  readonly screen: ScreenDef;
}

/**
 * Pantalla aún no implementada. Muestra con claridad en qué fase estará disponible
 * y no ofrece acciones ficticias.
 */
export function PendingScreen({ screen }: Props) {
  const available = isScreenAvailable(screen);
  const modules = screen.id === 'dashboard' ? SCREENS.filter((s) => s.nav === 'secondary') : [];

  return (
    <section className="mx-auto max-w-3xl" aria-labelledby="screen-title">
      <h1 id="screen-title" className="text-2xl font-semibold text-itrec-ink">
        {screen.title}
      </h1>
      <p className="mt-2 text-itrec-ink-soft">{screen.summary}</p>

      {!available && <PhaseNotice phase={screen.phase} />}

      {modules.length > 0 && (
        <ul className="mt-8 grid gap-3 sm:grid-cols-2">
          {modules.map((m) => (
            <li key={m.id}>
              <Link
                to={m.path}
                className="flex min-h-16 flex-col justify-center rounded-lg border border-itrec-border bg-itrec-surface px-4 py-3 hover:border-itrec-electric"
              >
                <span className="font-medium text-itrec-ink">{m.title}</span>
                <span className="text-xs text-itrec-ink-soft">Fase {m.phase}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Aviso uniforme para funciones que aún no están implementadas. */
export function PhaseNotice({ phase }: { readonly phase: number }) {
  return (
    <p role="status" className="mt-6 rounded-lg border border-itrec-border bg-itrec-surface p-4 text-sm text-itrec-ink-soft">
      <span className="font-semibold text-itrec-ink">Disponible en la fase {phase}.</span> Esta sección todavía no guarda ni
      modifica datos.
    </p>
  );
}

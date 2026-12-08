import { useRouteError } from 'react-router';
import { Button } from '@/ui/Button';

/** Error al cargar o mostrar una pantalla: explica qué pasa y ofrece reintentar, sin perder datos. */
export function RouteError() {
  const error = useRouteError();
  const loadFailed = error instanceof TypeError && /dynamically imported module|Importing a module script failed/i.test(error.message);
  return (
    <section className="mx-auto flex max-w-xl flex-col gap-4 p-6" aria-labelledby="route-error-title">
      <h1 id="route-error-title" className="text-2xl font-semibold text-itrec-ink">
        {loadFailed ? 'No se pudo cargar esta pantalla' : 'Algo ha fallado al mostrar esta pantalla'}
      </h1>
      <p className="text-itrec-ink-soft">
        {loadFailed
          ? 'Parece que no hay conexión y esta parte de la aplicación aún no estaba guardada en el dispositivo. Tus datos siguen guardados. Vuelve a intentarlo cuando tengas cobertura.'
          : 'Tus datos siguen guardados en este dispositivo. Vuelve a intentarlo; si se repite, avisa a soporte indicando qué estabas haciendo.'}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => window.location.reload()}>Reintentar</Button>
        <a href="/" className="inline-flex min-h-12 items-center rounded-lg border border-itrec-border px-5 font-semibold text-itrec-ink hover:border-itrec-electric">
          Ir al inicio
        </a>
      </div>
    </section>
  );
}

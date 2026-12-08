import { Link } from 'react-router';

export function NotFound() {
  return (
    <section className="mx-auto max-w-3xl">
      <h1 className="text-2xl font-semibold">Página no encontrada</h1>
      <p className="mt-2 text-itrec-ink-soft">La dirección no corresponde a ninguna pantalla de ITREC Smart Install.</p>
      <Link to="/" className="mt-6 inline-flex min-h-12 items-center rounded-lg bg-itrec-electric-600 px-5 font-medium text-white">
        Volver al inicio
      </Link>
    </section>
  );
}

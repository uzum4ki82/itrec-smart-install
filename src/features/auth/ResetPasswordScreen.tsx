import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { Alert } from '@/ui/Alert';
import { Button } from '@/ui/Button';
import { TextField } from '@/ui/TextField';
import { useAuth } from './AuthProvider';
import { AuthLayout, FullScreenMessage } from './AuthLayout';
import { fieldErrors, MIN_PASSWORD_LENGTH, newPasswordSchema, type FieldErrors } from './authSchemas';

type Values = { password: string; confirm: string };

/** Se llega desde el enlace del correo de recuperación (evento PASSWORD_RECOVERY) o con la sesión iniciada. */
export function ResetPasswordScreen() {
  const { status, updatePassword } = useAuth();
  const navigate = useNavigate();
  const [values, setValues] = useState<Values>({ password: '', confirm: '' });
  const [errors, setErrors] = useState<FieldErrors<Values>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (status === 'loading') return <FullScreenMessage title="Cargando…" />;
  if (status === 'signed-out' || status === 'unconfigured') {
    return (
      <AuthLayout title="Enlace no válido">
        <Alert tone="error">El enlace ha caducado o ya se ha usado. Solicita uno nuevo desde la pantalla de acceso.</Alert>
        <Link to="/acceso" className="mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-lg bg-itrec-electric-700 px-5 font-semibold text-white">
          Ir a iniciar sesión
        </Link>
      </AuthLayout>
    );
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const parsed = newPasswordSchema.safeParse(values);
    setErrors(fieldErrors(parsed));
    if (!parsed.success) return;
    setBusy(true);
    const result = await updatePassword(parsed.data.password);
    setBusy(false);
    if (result.ok) void navigate('/', { replace: true });
    else setFormError(result.message);
  }

  if (status !== 'recovery' && status !== 'signed-in') return <Navigate to="/acceso" replace />;

  return (
    <AuthLayout title="Crear contraseña nueva">
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-5">
        {formError && <Alert tone="error">{formError}</Alert>}
        <TextField
          label="Contraseña nueva"
          type="password"
          autoComplete="new-password"
          hint={`Al menos ${MIN_PASSWORD_LENGTH} caracteres, con letras y números.`}
          value={values.password}
          onChange={(e) => setValues((v) => ({ ...v, password: e.target.value }))}
          error={errors.password}
        />
        <TextField
          label="Repite la contraseña"
          type="password"
          autoComplete="new-password"
          value={values.confirm}
          onChange={(e) => setValues((v) => ({ ...v, confirm: e.target.value }))}
          error={errors.confirm}
        />
        <Button type="submit" loading={busy} className="w-full">
          Guardar contraseña
        </Button>
      </form>
    </AuthLayout>
  );
}

import { useState, type FormEvent } from 'react';
import { Navigate, useSearchParams } from 'react-router';
import { Alert } from '@/ui/Alert';
import { Button } from '@/ui/Button';
import { TextField } from '@/ui/TextField';
import { useAuth } from './AuthProvider';
import { AuthLayout } from './AuthLayout';
import { fieldErrors, loginSchema, resetRequestSchema, type FieldErrors } from './authSchemas';
import { safeRedirect } from './RequireAuth';

type Mode = 'login' | 'reset';
type Values = { email: string; password: string };

export function LoginScreen() {
  const { status, signIn, requestPasswordReset } = useAuth();
  const [params] = useSearchParams();
  const [mode, setMode] = useState<Mode>('login');
  const [values, setValues] = useState<Values>({ email: '', password: '' });
  const [errors, setErrors] = useState<FieldErrors<Values>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (status === 'signed-in') return <Navigate to={safeRedirect(params.get('volver'))} replace />;

  const update = (field: keyof Values) => (e: { target: { value: string } }) => {
    setValues((v) => ({ ...v, [field]: e.target.value }));
    if (errors[field]) setErrors((er) => ({ ...er, [field]: undefined }));
  };

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setNotice(null);

    if (mode === 'login') {
      const parsed = loginSchema.safeParse(values);
      setErrors(fieldErrors(parsed));
      if (!parsed.success) return;
      setBusy(true);
      const result = await signIn(parsed.data.email, parsed.data.password);
      setBusy(false);
      if (!result.ok) setFormError(result.message);
      return;
    }

    const parsed = resetRequestSchema.safeParse({ email: values.email });
    setErrors(fieldErrors(parsed));
    if (!parsed.success) return;
    setBusy(true);
    const result = await requestPasswordReset(parsed.data.email);
    setBusy(false);
    if (result.ok) {
      // Mismo mensaje exista o no la cuenta, para no revelar qué correos están registrados.
      setNotice('Si el correo pertenece a una cuenta, recibirás un enlace para crear una contraseña nueva.');
    } else {
      setFormError(result.message);
    }
  }

  const switchMode = (next: Mode) => {
    setMode(next);
    setErrors({});
    setFormError(null);
    setNotice(null);
  };

  return (
    <AuthLayout title={mode === 'login' ? 'Iniciar sesión' : 'Restablecer contraseña'}>
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-5">
        {formError && <Alert tone="error">{formError}</Alert>}
        {notice && <Alert tone="success">{notice}</Alert>}
        <TextField
          label="Correo electrónico"
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          value={values.email}
          onChange={update('email')}
          error={errors.email}
        />
        {mode === 'login' && (
          <TextField
            label="Contraseña"
            type="password"
            name="password"
            autoComplete="current-password"
            value={values.password}
            onChange={update('password')}
            error={errors.password}
          />
        )}
        <Button type="submit" loading={busy} className="w-full">
          {mode === 'login' ? 'Entrar' : 'Enviar enlace'}
        </Button>
        <Button variant="ghost" className="w-full" onClick={() => switchMode(mode === 'login' ? 'reset' : 'login')}>
          {mode === 'login' ? 'He olvidado mi contraseña' : 'Volver a iniciar sesión'}
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-itrec-ink-soft">El acceso es solo por invitación de ITREC.</p>
    </AuthLayout>
  );
}

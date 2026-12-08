/**
 * Traduce los errores de Supabase Auth a mensajes claros en español,
 * sin culpar al usuario y con una salida posible.
 */
export interface AuthErrorLike {
  readonly name?: string;
  readonly code?: string | undefined;
  readonly status?: number | undefined;
  readonly message?: string;
}

export function authErrorMessage(error: AuthErrorLike | null | undefined): string {
  if (!error) return 'No se ha podido completar la operación. Vuelve a intentarlo.';

  if (error.name === 'AuthRetryableFetchError' || error.status === 0 || /fetch|network/i.test(error.message ?? '')) {
    return 'No hay conexión con el servidor. Comprueba la cobertura o el wifi y vuelve a intentarlo.';
  }

  switch (error.code) {
    case 'invalid_credentials':
      return 'El correo o la contraseña no coinciden. Revísalos o restablece la contraseña.';
    case 'email_not_confirmed':
      return 'Tu correo aún no está confirmado. Abre el enlace que te enviamos por correo.';
    case 'user_banned':
      return 'Esta cuenta está desactivada. Contacta con el administrador de ITREC.';
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit':
      return 'Demasiados intentos seguidos. Espera unos minutos y vuelve a intentarlo.';
    case 'weak_password':
      return 'La contraseña es demasiado débil. Usa al menos 10 caracteres combinando letras y números.';
    case 'same_password':
      return 'La nueva contraseña debe ser distinta de la anterior.';
    case 'session_expired':
    case 'session_not_found':
    case 'refresh_token_not_found':
      return 'Tu sesión ha caducado. Vuelve a iniciar sesión.';
    default:
      break;
  }

  if (error.status === 400 && /invalid login credentials/i.test(error.message ?? '')) {
    return 'El correo o la contraseña no coinciden. Revísalos o restablece la contraseña.';
  }
  if (error.status === 429) return 'Demasiados intentos seguidos. Espera unos minutos y vuelve a intentarlo.';
  if (error.status !== undefined && error.status >= 500) {
    return 'El servidor no responde en este momento. Vuelve a intentarlo en unos minutos.';
  }
  return 'No se ha podido completar la operación. Vuelve a intentarlo.';
}

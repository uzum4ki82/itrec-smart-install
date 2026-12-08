import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { getSupabase } from '@/data/supabase/client';
import { authErrorMessage } from './authErrors';

export type AuthStatus = 'loading' | 'signed-out' | 'signed-in' | 'recovery' | 'unconfigured';

export type AuthResult = { readonly ok: true } | { readonly ok: false; readonly message: string };

interface AuthContextValue {
  readonly status: AuthStatus;
  readonly user: User | null;
  /** true si la sesión terminó porque el usuario pulsó «Cerrar sesión» (no por caducidad). */
  readonly signedOutByUser: boolean;
  signIn(email: string, password: string): Promise<AuthResult>;
  signOut(): Promise<AuthResult>;
  requestPasswordReset(email: string): Promise<AuthResult>;
  updatePassword(password: string): Promise<AuthResult>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function tryClient() {
  try {
    return getSupabase();
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { readonly children: ReactNode }) {
  const supabase = useMemo(() => tryClient(), []);
  const [session, setSession] = useState<Session | null>(null);
  const [status, setStatus] = useState<AuthStatus>(supabase ? 'loading' : 'unconfigured');
  const [signedOutByUser, setSignedOutByUser] = useState(false);
  const explicitSignOut = useRef(false);

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session);
      setStatus((prev) => (prev === 'loading' ? (data.session ? 'signed-in' : 'signed-out') : prev));
    });
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next);
      if (event === 'PASSWORD_RECOVERY') setStatus('recovery');
      else setStatus(next ? 'signed-in' : 'signed-out');
      if (event === 'SIGNED_OUT') setSignedOutByUser(explicitSignOut.current);
      if (event === 'SIGNED_IN') explicitSignOut.current = false;
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [supabase]);

  const value = useMemo<AuthContextValue>(() => {
    const notConfigured: AuthResult = { ok: false, message: 'La aplicación no está configurada para conectarse al servidor.' };
    const wrap = async (fn: () => Promise<{ error: unknown }>): Promise<AuthResult> => {
      try {
        const { error } = await fn();
        return error ? { ok: false, message: authErrorMessage(error as Parameters<typeof authErrorMessage>[0]) } : { ok: true };
      } catch (err) {
        return { ok: false, message: authErrorMessage(err as Parameters<typeof authErrorMessage>[0]) };
      }
    };
    return {
      status,
      user: session?.user ?? null,
      signedOutByUser,
      signIn: (email, password) =>
        supabase ? wrap(() => supabase.auth.signInWithPassword({ email, password })) : Promise.resolve(notConfigured),
      signOut: async () => {
        if (!supabase) return notConfigured;
        explicitSignOut.current = true;
        const result = await wrap(() => supabase.auth.signOut());
        if (!result.ok) explicitSignOut.current = false;
        return result;
      },
      requestPasswordReset: (email) =>
        supabase
          ? wrap(() => supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/restablecer` }))
          : Promise.resolve(notConfigured),
      updatePassword: async (password) => {
        if (!supabase) return notConfigured;
        const result = await wrap(() => supabase.auth.updateUser({ password }));
        if (result.ok) setStatus('signed-in');
        return result;
      },
    };
  }, [status, session, supabase, signedOutByUser]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de <AuthProvider>');
  return ctx;
}

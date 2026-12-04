/**
 * useRealFireAuthorization — autorização de disparo real por conta.
 *
 * Consulta a função `is_real_fire_authorized` no backend para o usuário
 * autenticado. Fail-safe: enquanto carrega (ou em qualquer erro) o retorno
 * é `false` — nunca libera disparo por omissão.
 */

import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { setRealFireAuthorization } from '@/lib/safetyQuarantine';

export interface RealFireAuthorization {
  /** true somente quando o backend confirmou a autorização. */
  authorized: boolean;
  /** true enquanto a consulta está em andamento. */
  loading: boolean;
  /** Mensagem de erro da consulta, se houver. */
  error: string | null;
}

export function useRealFireAuthorization(): RealFireAuthorization {
  const { user, loading: authLoading } = useAuth();
  const [authorized, setAuthorized] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    if (authLoading) {
      setLoading(true);
      return;
    }
    if (!user) {
      setAuthorized(false);
      setRealFireAuthorization(false);
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    (supabase as any)
      .rpc('is_real_fire_authorized', { uid: user.id })
      .then(({ data, error }: { data: boolean | null; error: { message: string } | null }) => {
        if (cancelled) return;
        const ok = !error && data === true;
        setAuthorized(ok);
        setRealFireAuthorization(ok);
        setError(error ? error.message : null);
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user, authLoading]);

  // Fail-safe: sem confirmação explícita, não autorizado.
  return { authorized: authorized && !loading, loading, error };
}

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';

export default function ResetPassword() {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (window.location.hash.includes('type=recovery')) setReady(true);
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') setReady(true);
    });
    return () => subscription.unsubscribe();
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) return toast.error('A senha precisa ter pelo menos 8 caracteres.');
    if (password !== confirm) return toast.error('As senhas não coincidem.');
    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (error) return toast.error(error.message);
    toast.success('Senha atualizada!');
    navigate('/editor', { replace: true });
  };

  return (
    <div className="min-h-[100dvh] flex items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-6 space-y-4">
        <h1 className="text-lg font-bold text-foreground">Redefinir senha</h1>
        {!ready ? (
          <p className="text-sm text-muted-foreground">
            Abra esta página pelo link enviado ao seu e-mail. Se o link expirou, solicite outro na tela de login.
          </p>
        ) : (
          <form onSubmit={submit} className="space-y-3">
            <Input type="password" placeholder="Nova senha" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="new-password" />
            <Input type="password" placeholder="Confirmar senha" value={confirm} onChange={(e) => setConfirm(e.target.value)} required autoComplete="new-password" />
            <Button type="submit" className="w-full" disabled={loading}>{loading ? 'Salvando...' : 'Salvar nova senha'}</Button>
          </form>
        )}
        <button type="button" className="text-xs text-primary hover:underline" onClick={() => navigate('/auth')}>Voltar ao login</button>
      </div>
    </div>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { useToast } from '@/hooks/use-toast';
import { Radio, KeyRound, Copy, ShieldOff, RefreshCw, Zap, WifiOff, Loader2 } from 'lucide-react';

type BridgeToken = {
  id: string;
  label: string;
  created_at: string;
  last_used_at: string | null;
  last_used_ip: string | null;
  expires_at: string;
  revoked_at: string | null;
};

type BridgeHealth = {
  status?: string;
  devices?: number;
  backend_synced?: boolean;
  last_sync_at?: string | null;
  last_sync_error?: string | null;
} | null;

const BRIDGE_URL = 'http://localhost:3002';
const LS_BRIDGE_KEY = 'fxk_bridge_key';

function relative(iso: string | null | undefined): string {
  if (!iso) return '—';
  const diff = Date.now() - new Date(iso).getTime();
  if (diff < 0) return 'agora';
  const s = Math.floor(diff / 1000);
  if (s < 60) return `há ${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `há ${m}min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `há ${h}h`;
  return `há ${Math.floor(h / 24)}d`;
}

export function BridgeSection() {
  const { toast } = useToast();
  const [tokens, setTokens] = useState<BridgeToken[]>([]);
  const [loadingTokens, setLoadingTokens] = useState(false);
  const [pairCode, setPairCode] = useState<string | null>(null);
  const [pairExpiresAt, setPairExpiresAt] = useState<number | null>(null);
  const [pairing, setPairing] = useState(false);
  const [pairLabel, setPairLabel] = useState('FXK Bridge');
  const [health, setHealth] = useState<BridgeHealth>(null);
  const [healthErr, setHealthErr] = useState(false);
  const [estopHolding, setEstopHolding] = useState(false);

  const loadTokens = useCallback(async () => {
    setLoadingTokens(true);
    try {
      const { data, error } = await supabase.functions.invoke('bridge-tokens-manage', {
        method: 'GET',
      });
      if (error) throw error;
      setTokens(data?.tokens ?? []);
    } catch (e) {
      toast({ title: 'Falha ao carregar tokens', description: (e as Error).message, variant: 'destructive' });
    } finally {
      setLoadingTokens(false);
    }
  }, [toast]);

  useEffect(() => {
    loadTokens();
  }, [loadTokens]);

  // Poll bridge health
  useEffect(() => {
    let alive = true;
    const bridgeKey = localStorage.getItem(LS_BRIDGE_KEY) ?? '';
    async function tick() {
      try {
        const r = await fetch(`${BRIDGE_URL}/api/health`, {
          headers: bridgeKey ? { 'X-FXK-Bridge-Key': bridgeKey } : {},
        });
        if (!alive) return;
        if (!r.ok) { setHealthErr(true); setHealth(null); return; }
        const j = await r.json();
        setHealth(j);
        setHealthErr(false);
      } catch {
        if (alive) { setHealthErr(true); setHealth(null); }
      }
    }
    tick();
    const id = setInterval(tick, 3000);
    return () => { alive = false; clearInterval(id); };
  }, []);

  const generateCode = async () => {
    setPairing(true);
    try {
      const { data, error } = await supabase.functions.invoke('bridge-pair', {
        body: { action: 'start', label: pairLabel.trim() || 'FXK Bridge' },
      });
      if (error) throw error;
      setPairCode(data.code);
      setPairExpiresAt(Date.now() + (data.expires_in ?? 600) * 1000);
      // Refresh tokens em 30s pra pegar o pareamento consumido
      setTimeout(loadTokens, 30000);
    } catch (e) {
      toast({ title: 'Falha no pareamento', description: (e as Error).message, variant: 'destructive' });
    } finally {
      setPairing(false);
    }
  };

  const revoke = async (id: string, label: string) => {
    if (!confirm(`Revogar token "${label}"? O bridge vai desconectar em até 60s.`)) return;
    try {
      const { error } = await supabase.functions.invoke('bridge-tokens-manage', {
        body: { action: 'revoke', token_id: id },
      });
      if (error) throw error;
      toast({ title: 'Token revogado', description: label });
      loadTokens();
    } catch (e) {
      toast({ title: 'Falha ao revogar', description: (e as Error).message, variant: 'destructive' });
    }
  };

  const forceSync = async () => {
    const bridgeKey = localStorage.getItem(LS_BRIDGE_KEY) ?? '';
    try {
      const r = await fetch(`${BRIDGE_URL}/api/tuya/sync`, {
        method: 'POST',
        headers: bridgeKey ? { 'X-FXK-Bridge-Key': bridgeKey } : {},
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      toast({ title: 'Sync forçado', description: 'Bridge vai puxar plugs em segundos.' });
    } catch (e) {
      toast({ title: 'Bridge não respondeu', description: (e as Error).message, variant: 'destructive' });
    }
  };

  // E-STOP hold-to-confirm 1s
  const startEstopHold = () => {
    setEstopHolding(true);
    const timer = setTimeout(async () => {
      const bridgeKey = localStorage.getItem(LS_BRIDGE_KEY) ?? '';
      try {
        const r = await fetch(`${BRIDGE_URL}/api/tuya/estop`, {
          method: 'POST',
          headers: bridgeKey ? { 'X-FXK-Bridge-Key': bridgeKey } : {},
        });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        toast({ title: 'E-STOP disparado', description: 'Todos os plugs foram desligados.' });
      } catch (e) {
        toast({ title: 'E-STOP falhou', description: (e as Error).message, variant: 'destructive' });
      } finally {
        setEstopHolding(false);
      }
    }, 1000);
    (startEstopHold as any)._t = timer;
  };
  const cancelEstopHold = () => {
    clearTimeout((startEstopHold as any)._t);
    setEstopHolding(false);
  };

  const pairSecondsLeft = pairExpiresAt ? Math.max(0, Math.floor((pairExpiresAt - Date.now()) / 1000)) : 0;
  const activeTokens = tokens.filter(t => !t.revoked_at);

  return (
    <div className="rounded-xl border p-5 space-y-5" style={{ background: 'hsl(var(--surface-0))', borderColor: 'hsl(32 100% 50% / 0.1)' }}>
      <div className="flex items-center gap-2">
        <Radio className="h-4 w-4" style={{ color: 'hsl(32 100% 50%)' }} />
        <h2 className="text-sm font-bold text-foreground tracking-wide">FXK RELAY BRIDGE</h2>
      </div>
      <p className="text-[11px] text-muted-foreground font-mono">
        Bridge Python local que conecta o navegador aos plugs Tuya na Wi-Fi do venue.
        Tokens de longa duração (180 dias) substituem o JWT do navegador.
      </p>

      {/* Health status */}
      <div className="rounded-md border p-3 space-y-2" style={{ borderColor: 'hsl(var(--border) / 0.4)', background: 'hsl(var(--background) / 0.4)' }}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            {healthErr ? (
              <><WifiOff className="h-3.5 w-3.5 text-red-400" /><span className="text-xs font-mono text-red-400">SEM BRIDGE</span></>
            ) : health ? (
              <><span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" /><span className="text-xs font-mono text-emerald-400">CONECTADO</span></>
            ) : (
              <><Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" /><span className="text-xs font-mono text-muted-foreground">Aguardando…</span></>
            )}
          </div>
          <Button size="sm" variant="outline" onClick={forceSync} disabled={healthErr} className="h-7 text-[10px] gap-1">
            <RefreshCw className="h-3 w-3" /> Sync
          </Button>
        </div>
        {health && (
          <div className="grid grid-cols-3 gap-2 text-[10px] font-mono text-muted-foreground">
            <div>Devices: <span className="text-foreground">{health.devices ?? 0}</span></div>
            <div>Backend: <span className={health.backend_synced ? 'text-emerald-400' : 'text-amber-400'}>
              {health.backend_synced ? 'SYNCED' : 'STALE'}</span></div>
            <div>Último sync: <span className="text-foreground">{relative(health.last_sync_at)}</span></div>
          </div>
        )}
        {health?.last_sync_error && (
          <div className="text-[10px] font-mono text-amber-400 truncate">⚠ {health.last_sync_error}</div>
        )}
        {healthErr && (
          <p className="text-[10px] text-muted-foreground">
            Bridge não encontrado em <code>{BRIDGE_URL}</code>. Baixe o launcher e rode <code>--pair</code>.
          </p>
        )}

        {/* E-STOP */}
        <Button
          onMouseDown={startEstopHold}
          onMouseUp={cancelEstopHold}
          onMouseLeave={cancelEstopHold}
          onTouchStart={startEstopHold}
          onTouchEnd={cancelEstopHold}
          disabled={healthErr}
          className="w-full h-10 gap-2 bg-red-600 hover:bg-red-500 text-white font-bold tracking-wider"
        >
          <Zap className="h-4 w-4" />
          {estopHolding ? 'SEGURE 1s…' : 'E-STOP (segurar 1s)'}
        </Button>
      </div>

      <Separator className="opacity-20" />

      {/* Pareamento */}
      <div className="space-y-2">
        <Label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground flex items-center gap-1.5">
          <KeyRound className="h-3 w-3" /> Parear novo bridge
        </Label>
        {!pairCode ? (
          <div className="flex gap-2">
            <Input value={pairLabel} onChange={e => setPairLabel(e.target.value)}
              placeholder="Label (ex: Pi do venue XYZ)" className="h-8 text-xs bg-background/50" maxLength={80} />
            <Button size="sm" onClick={generateCode} disabled={pairing} className="gap-1 h-8"
              style={{ background: 'hsl(32 100% 50%)', color: 'hsl(220 30% 6%)' }}>
              {pairing ? <Loader2 className="h-3 w-3 animate-spin" /> : <KeyRound className="h-3 w-3" />}
              Gerar código
            </Button>
          </div>
        ) : (
          <div className="rounded-md border p-3 space-y-2" style={{ borderColor: 'hsl(32 100% 50% / 0.3)', background: 'hsl(32 100% 50% / 0.05)' }}>
            <div className="flex items-center justify-between">
              <span className="font-mono text-2xl font-bold tracking-widest" style={{ color: 'hsl(32 100% 60%)' }}>{pairCode}</span>
              <Button size="sm" variant="ghost" onClick={() => { navigator.clipboard.writeText(pairCode); toast({ title: 'Copiado' }); }}>
                <Copy className="h-3.5 w-3.5" />
              </Button>
            </div>
            <p className="text-[10px] font-mono text-muted-foreground">
              Expira em {Math.floor(pairSecondsLeft / 60)}:{String(pairSecondsLeft % 60).padStart(2, '0')}
            </p>
            <p className="text-[11px] text-foreground">No PC/Pi do venue, rode:</p>
            <code className="block text-[10px] font-mono bg-background/60 border border-border/40 rounded px-2 py-1.5 select-all">
              ./start-fxk-relay.sh --pair {pairCode}
            </code>
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="ghost" className="h-7 text-[10px]" onClick={() => { setPairCode(null); setPairExpiresAt(null); }}>
                Cancelar
              </Button>
              <Button size="sm" variant="outline" className="h-7 text-[10px]" onClick={loadTokens}>
                Já parei — atualizar
              </Button>
            </div>
          </div>
        )}
      </div>

      <Separator className="opacity-20" />

      {/* Tokens ativos */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
            Tokens ativos ({activeTokens.length})
          </Label>
          <Button size="sm" variant="ghost" onClick={loadTokens} disabled={loadingTokens} className="h-6 text-[10px] gap-1">
            <RefreshCw className={`h-3 w-3 ${loadingTokens ? 'animate-spin' : ''}`} /> Atualizar
          </Button>
        </div>
        {tokens.length === 0 ? (
          <p className="text-[11px] text-muted-foreground italic">Nenhum bridge pareado ainda.</p>
        ) : (
          <div className="space-y-1.5">
            {tokens.map(t => (
              <div key={t.id} className="flex items-center justify-between rounded border px-2.5 py-1.5 text-[11px]"
                style={{ borderColor: 'hsl(var(--border) / 0.3)', background: t.revoked_at ? 'hsl(var(--muted) / 0.3)' : 'hsl(var(--background) / 0.4)' }}>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className={`font-medium truncate ${t.revoked_at ? 'line-through text-muted-foreground' : 'text-foreground'}`}>{t.label}</span>
                    {t.revoked_at && <span className="text-[9px] font-mono text-red-400">REVOGADO</span>}
                  </div>
                  <div className="font-mono text-[9px] text-muted-foreground">
                    criado {relative(t.created_at)} · uso {relative(t.last_used_at)}
                    {t.last_used_ip ? ` · ${t.last_used_ip}` : ''}
                  </div>
                </div>
                {!t.revoked_at && (
                  <Button size="sm" variant="ghost" onClick={() => revoke(t.id, t.label)} className="h-6 text-[10px] text-red-400 hover:text-red-300 hover:bg-red-500/10 gap-1">
                    <ShieldOff className="h-3 w-3" /> Revogar
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

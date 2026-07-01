/**
 * FXK32Q pairing wizard skeleton.
 *
 * Uses the existing serialBridge (Web Serial → Capacitor USB → WebUSB FTDI).
 * Handshake is best-effort VERSION+STATUS query with 3s timeout — no firing.
 *
 * Guarded by `fxk32q_web_integration`.
 */
import { useCallback, useState } from 'react';
import { openSerialLink, type SerialLink, SerialBridgeError } from '@/lib/transport/serialBridge';
import { isEnabled } from '@/lib/featureFlags';
import { fxk32qAdapter } from '@/core/hardware/adapters/FXK32QAdapter';

type Step = 'welcome' | 'connect' | 'handshake' | 'success' | 'error';

const FXK32Q_BAUD = 115200;

/**
 * Handshake: envia `VERSION\n` e faz poll do read pump por até `budgetMs`
 * agregando chunks. Aceita firmware quando resposta contém "FXK32Q" ou
 * "VERSION". Se link não suporta read (capacitor/webusb-ftdi), degrada
 * para o modo sintético anterior.
 */
async function queryHandshake(link: SerialLink, budgetMs = 4500): Promise<string> {
  const enc = new TextEncoder();
  await link.write(enc.encode('VERSION\n'));
  if (typeof link.read !== 'function') {
    return `link:${link.info.transport} (no-read-pump)`;
  }
  const dec = new TextDecoder();
  const deadline = performance.now() + budgetMs;
  let acc = '';
  while (performance.now() < deadline) {
    const remaining = Math.max(50, deadline - performance.now());
    const chunk = await link.read(Math.min(500, remaining));
    if (chunk && chunk.byteLength > 0) {
      acc += dec.decode(chunk, { stream: true });
      // Accept as soon as we see a plausible identity token.
      if (/FXK32Q|VERSION[:= ]|FW[:= ]/i.test(acc)) {
        return acc.trim().split(/\r?\n/).find((l) => l.length > 0) ?? acc.trim();
      }
    }
    // brief yield
    await new Promise((r) => setTimeout(r, 20));
  }
  throw new Error('Handshake timeout (sem resposta VERSION)');
}


export default function PairingFXK32Q() {
  const enabled = isEnabled('fxk32q_web_integration');
  const [step, setStep] = useState<Step>('welcome');
  const [link, setLink] = useState<SerialLink | null>(null);
  const [info, setInfo] = useState<string>('');
  const [error, setError] = useState<string>('');

  const connect = useCallback(async () => {
    setStep('connect');
    setError('');
    try {
      const t0 = performance.now();
      const l = await openSerialLink({ baudRate: FXK32Q_BAUD });
      setLink(l);
      const transport = 'serial_usb' as const; // all SerialBridge kinds are USB variants
      fxk32qAdapter.markConnected({ transport });
      setStep('handshake');
      let info: string;
      try {
        info = await queryHandshake(l, 4500);
      } catch (hsErr) {
        // Registra timeout no adapter (retry budget); rethrow.
        fxk32qAdapter.markHandshakeTimeout();
        throw hsErr;
      }
      const latencyMs = Math.round(performance.now() - t0);
      fxk32qAdapter.markHandshakeOk({ firmware: info, latencyMs });
      setInfo(info);
      setStep('success');

    } catch (err) {
      const reason =
        err instanceof SerialBridgeError ? `${err.reason}: ${err.message}` : (err as Error).message;
      // P1-D: sempre fecha a porta se ela chegou a abrir, para evitar
      // "port already open" na próxima tentativa.
      try { if (link) await link.close(); } catch { /* ignore */ }
      setLink(null);
      fxk32qAdapter.markError(reason);
      fxk32qAdapter.markDisconnected();
      setError(reason);
      setStep('error');
    }
  }, [link]);

  const disconnect = useCallback(async () => {
    if (link) await link.close();
    fxk32qAdapter.markDisconnected();
    setLink(null);
    setStep('welcome');
    setInfo('');
    setError('');
  }, [link]);

  if (!enabled) {
    return (
      <div className="min-h-[100dvh] p-8 bg-background text-foreground">
        <h1 className="text-2xl font-bold">FXK32Q pairing disabled</h1>
        <p className="mt-2 opacity-70">Flag <code>fxk32q_web_integration</code> is off.</p>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] p-6 bg-background text-foreground max-w-2xl mx-auto">
      <header className="mb-6">
        <h1 className="text-2xl font-bold">Pareamento FXK32Q</h1>
        <p className="opacity-70 text-sm">
          Wizard USB/Serial para módulos ESP32-S3 (firmware <code>fxk32q-esp32s3</code>).
          NÃO arma nem dispara — apenas abre o link.
        </p>
      </header>

      <ol className="space-y-3 mb-6">
        <StepRow n={1} label="Bem-vindo" active={step === 'welcome'} done={step !== 'welcome'} />
        <StepRow
          n={2}
          label="Conectar cabo USB-C"
          active={step === 'connect'}
          done={['handshake', 'success'].includes(step)}
        />
        <StepRow
          n={3}
          label="Handshake VERSION+STATUS (3s)"
          active={step === 'handshake'}
          done={step === 'success'}
        />
        <StepRow n={4} label="Sucesso" active={step === 'success'} done={step === 'success'} />
      </ol>

      {step === 'welcome' && (
        <button
          onClick={connect}
          className="w-full min-h-[56px] rounded bg-primary text-primary-foreground font-semibold"
        >
          Iniciar pareamento
        </button>
      )}

      {step === 'success' && (
        <div className="p-4 rounded border border-emerald-500/40 bg-emerald-500/10">
          <div className="font-semibold text-emerald-400">Conectado</div>
          <div className="text-sm font-mono opacity-80">{info}</div>
          <button onClick={disconnect} className="mt-3 px-4 py-2 rounded border border-border">
            Desconectar
          </button>
        </div>
      )}

      {step === 'error' && (
        <div className="p-4 rounded border border-destructive/40 bg-destructive/10">
          <div className="font-semibold text-destructive">Falha</div>
          <div className="text-sm font-mono opacity-80">{error}</div>
          <button onClick={disconnect} className="mt-3 px-4 py-2 rounded border border-border">
            Tentar novamente
          </button>
        </div>
      )}
    </div>
  );
}

function StepRow({ n, label, active, done }: { n: number; label: string; active: boolean; done: boolean }) {
  const dot = done ? 'bg-emerald-500' : active ? 'bg-primary animate-pulse' : 'bg-muted';
  return (
    <li className="flex items-center gap-3">
      <span className={`w-6 h-6 rounded-full inline-flex items-center justify-center text-xs ${dot}`}>
        {n}
      </span>
      <span className={active ? 'font-semibold' : 'opacity-70'}>{label}</span>
    </li>
  );
}

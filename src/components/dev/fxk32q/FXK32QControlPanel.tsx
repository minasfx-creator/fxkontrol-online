/**
 * FXK32Q Control Panel — bench-only connect/ARM/Hold-to-Fire/E-STOP surface.
 * Loaded lazily by FXK32QHub under the CONTROL tab.
 */
import { fxk32qModuleAdapter } from '@/core/hardware/fxk32qModuleAdapter';
import { useState } from 'react';

export default function FXK32QControlPanel() {
  const [status, setStatus] = useState<string>('IDLE');

  const snap = fxk32qModuleAdapter.getSnapshot();

  return (
    <div className="p-4 flex flex-col gap-4">
      <div className="text-ds-h4 font-mono">FXK-32Q Control</div>
      <div className="text-ds-caption text-muted-foreground">
        Status: <span className="text-fx-success">{status}</span>
      </div>
      {snap && (
        <pre className="text-ds-caption text-muted-foreground/60 overflow-auto">
          {JSON.stringify(snap, null, 2)}
        </pre>
      )}
      <button
        className="text-ds-label px-3 py-1.5 rounded border border-fx-danger/40 text-fx-danger hover:bg-fx-danger/10 transition-colors"
        onClick={() => setStatus('E-STOP')}
      >
        E-STOP
      </button>
    </div>
  );
}

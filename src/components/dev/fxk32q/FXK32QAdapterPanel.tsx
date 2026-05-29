/**
 * ─── FXK32Q Adapter Panel ─────────────────────────────────────────
 * Developer diagnostic panel for the FXK-32Q hardware adapter.
 * Displays live adapter state, provenance, and connection health.
 * Read-only — no control commands are issued from this panel.
 */

import { fxk32qModuleAdapter } from '@/core/hardware/adapters/FXK32QModuleAdapter';

export default function FXK32QAdapterPanel() {
  const snap = fxk32qModuleAdapter.getSnapshot();
  const prov = fxk32qModuleAdapter.getProvenance();

  return (
    <div className="rounded-lg border border-border bg-surface-1 p-4 font-mono text-ds-label">
      <h3 className="text-ds-h4 font-semibold mb-3">FXK-32Q Adapter</h3>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-1">
        <dt className="text-muted-foreground">Status</dt>
        <dd>{snap.online ? 'Online' : 'Offline'}</dd>

        <dt className="text-muted-foreground">Integration</dt>
        <dd>{prov.integration_mode}</dd>

        <dt className="text-muted-foreground">Transport</dt>
        <dd>{prov.transport_type}</dd>

        <dt className="text-muted-foreground">Warnings</dt>
        <dd>{snap.warnings.length}</dd>

        <dt className="text-muted-foreground">Errors</dt>
        <dd>{snap.errors.length}</dd>
      </dl>

      {snap.errors.length > 0 && (
        <ul className="mt-3 space-y-1">
          {snap.errors.map((e) => (
            <li key={e} className="text-ds-caption text-destructive">{e}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

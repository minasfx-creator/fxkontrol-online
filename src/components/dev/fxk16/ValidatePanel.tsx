/**
 * FXK16 Validate Panel — harness continuity + igniter check surface.
 * Lazy-loaded by FXK16Hub under the VALIDATE tab.
 */
import { useFXK16Bridge } from '@/hooks/useFXK16Bridge';

export default function ValidatePanel() {
  const bridge = useFXK16Bridge();

  return (
    <div className="p-4 flex flex-col gap-4">
      <div className="text-ds-h4 font-mono text-foreground">FXK-16 Validate</div>
      <div className="text-ds-caption text-muted-foreground">
        Connection:{' '}
        <span className="text-fx-success font-mono">
          {bridge.isConnected ? 'CONNECTED' : 'OFFLINE'}
        </span>
      </div>
      <p className="text-ds-caption text-muted-foreground/60">
        Run a full harness continuity check before arming.
      </p>
    </div>
  );
}

/**
 * FXK16 Calibration Panel — latency calibration surface.
 * Lazy-loaded by FXK16Hub under the CALIBRATE tab.
 */
import { useFXK16Bridge } from '@/hooks/useFXK16Bridge';

export default function CalibrationPanel() {
  const bridge = useFXK16Bridge();

  return (
    <div className="p-4 flex flex-col gap-4">
      <div className="text-ds-h4 font-mono text-foreground">FXK-16 Calibrate</div>
      <div className="text-ds-caption text-muted-foreground">
        Connection:{' '}
        <span className="text-fx-success font-mono">
          {bridge.isConnected ? 'CONNECTED' : 'OFFLINE'}
        </span>
      </div>
      <p className="text-ds-caption text-muted-foreground/60">
        Measure and compensate for pyro channel firing latency.
      </p>
    </div>
  );
}

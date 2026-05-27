/**
 * SkyCanvas 2.0 — Stub.
 *
 * The v2 layer modules (Environment, LightPointsLayer, PyroPadsLayer,
 * ExplosionsLayer, StageLayer, FixturesLayer, error boundary, etc.) are not
 * present in this branch. Nothing imports this component today; keep a tiny
 * placeholder so the build stays green until v2 is reconstituted.
 */
export interface SkyCanvas2Props {
  dpr?: number | [number, number];
  cameraPosition?: [number, number, number];
  cameraTarget?: [number, number, number];
  hideGrid?: boolean;
  hideStars?: boolean;
  hideStage?: boolean;
  stageVariant?: 'arch' | 'minimal';
  showFixtures?: boolean;
  className?: string;
  showPerfHud?: boolean;
  onFatalError?: (err: Error) => void;
}

export default function SkyCanvas2(_props: SkyCanvas2Props) {
  return null;
}

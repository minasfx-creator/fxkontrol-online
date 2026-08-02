/**
 * /dev/burst-lab — Bench visual de balística de estrelas.
 *
 * Renderiza dois bursts lado a lado com o MESMO relógio para comparar
 * geometria e queda: à esquerda a esfera (Peony/Chrysanthemum/Ring/Dahlia),
 * à direita a cauda pesada (Willow/Kamuro/Brocade).
 *
 * Critério de aceite visual (o que estamos caçando):
 *  - Peony: casca redonda e densa, sem grumos, com queda visível no fim.
 *  - Willow: poucas ogivas grossas, arcos parabólicos longos, cauda que fica
 *    para trás da estrela e apaga suave (afterglow), nunca em degrau.
 *  - Ring: disco fino, espaçamento uniforme, plano inclinado.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Stats } from '@react-three/drei';
import ShellBurstRenderer from '@/components/editor/effects/ShellBurstRenderer';
import type { BurstPattern } from '@/lib/pyroPhysics';
import { profileForPattern, relativeDragFactor, relativeTrailDragFactor, grainMass } from '@/lib/starBallistics';
import { isEnabled, setRenderFlagOverride } from '@/lib/featureFlags';
import { Button } from '@/components/ui/button';

const PATTERNS: BurstPattern[] = [
  'peony', 'chrysanthemum', 'dahlia', 'ring', 'crossette',
  'willow', 'kamuro', 'brocade', 'palm', 'horsetail',
];

/** Um burst em loop, com progresso 0→1 no período informado. */
function LoopingBurst({
  pattern, color, position, period, caliber, trailType, paused,
}: {
  pattern: BurstPattern;
  color: string;
  position: [number, number, number];
  period: number;
  caliber: number;
  trailType: 'none' | 'glitter' | 'brocade' | 'charcoal';
  paused: boolean;
}) {
  const [progress, setProgress] = useState(0.001);
  const t = useRef(0);
  const cycle = useRef(0);

  useFrame((_, delta) => {
    if (paused) return;
    t.current += Math.min(delta, 0.05);
    if (t.current >= period) {
      t.current = 0;
      cycle.current += 1;
    }
    setProgress(Math.max(0.001, t.current / period));
  });

  return (
    <ShellBurstRenderer
      key={`${pattern}-${cycle.current}`}
      position={position}
      color={color}
      progress={progress}
      caliber={caliber}
      pattern={pattern}
      trailType={trailType}
    />
  );
}

function ProfileCard({ pattern }: { pattern: BurstPattern }) {
  const p = profileForPattern(pattern);
  const massG = grainMass(p.starDiameter, p.grainDensity) * 1000;
  const trailMassG = grainMass(p.trailDiameter, p.grainDensity) * 1000;
  return (
    <div className="rounded-md border border-border bg-card/70 p-3 text-ds-caption ds-mono space-y-1">
      <div className="text-ds-label uppercase tracking-wide text-foreground">{pattern}</div>
      <div className="text-muted-foreground">Ø estrela {(p.starDiameter * 1000).toFixed(1)} mm · {massG.toFixed(2)} g</div>
      <div className="text-muted-foreground">Ø rastro {(p.trailDiameter * 1000).toFixed(1)} mm · {trailMassG.toFixed(4)} g</div>
      <div className="text-muted-foreground">Cd {p.dragCoefficient.toFixed(2)} · ρ {p.grainDensity} kg/m³</div>
      <div className="text-foreground">k estrela ×{relativeDragFactor(pattern).toFixed(2)} · k rastro ×{relativeTrailDragFactor(pattern).toFixed(1)}</div>
      <div className="text-muted-foreground">corrente de ar {p.airCurrent.toFixed(2)} m/s²</div>
    </div>
  );
}

export default function DevBurstLab() {
  const [left, setLeft] = useState<BurstPattern>('peony');
  const [right, setRight] = useState<BurstPattern>('willow');
  const [paused, setPaused] = useState(false);
  const [ballistics, setBallistics] = useState(() => isEnabled('r_star_ballistics_v1'));
  const [remount, setRemount] = useState(0);

  useEffect(() => { document.title = 'Burst Lab — balística de estrelas | FXKONTROL'; }, []);

  const toggleBallistics = () => {
    const next = !ballistics;
    setRenderFlagOverride('r_star_ballistics_v1', next);
    setBallistics(next);
    setRemount(v => v + 1); // perfis são resolvidos no mount do burst
  };

  const trail = useMemo<'none' | 'glitter'>(() => 'glitter', []);

  return (
    <main className="h-dvh w-full bg-background text-foreground flex flex-col">
      <header className="p-3 border-b border-border flex flex-wrap items-center gap-3">
        <h1 className="text-ds-h4">Burst Lab — balística de estrelas</h1>
        <Button size="sm" variant={ballistics ? 'default' : 'outline'} onClick={toggleBallistics}>
          Balística v1: {ballistics ? 'ON' : 'OFF (legado)'}
        </Button>
        <Button size="sm" variant="outline" onClick={() => setPaused(p => !p)}>
          {paused ? 'Retomar' : 'Pausar'}
        </Button>
        <Button size="sm" variant="outline" onClick={() => setRemount(v => v + 1)}>Re-disparar</Button>
        <span className="text-ds-caption text-muted-foreground">
          Alterne ON/OFF e compare: com a flag OFF o willow vira bolha sem queda.
        </span>
      </header>

      <div className="p-3 border-b border-border flex flex-wrap gap-3">
        {(['esquerda', 'direita'] as const).map((side) => (
          <label key={side} className="flex items-center gap-2 text-ds-caption">
            <span className="text-muted-foreground uppercase">{side}</span>
            <select
              aria-label={`Padrão ${side}`}
              className="bg-card border border-border rounded px-2 py-1 text-ds-caption"
              value={side === 'esquerda' ? left : right}
              onChange={(e) => {
                const v = e.target.value as BurstPattern;
                side === 'esquerda' ? setLeft(v) : setRight(v);
                setRemount(x => x + 1);
              }}
            >
              {PATTERNS.map(p => <option key={p} value={p}>{p}</option>)}
            </select>
          </label>
        ))}
      </div>

      <div className="flex-1 min-h-0 relative">
        <Canvas camera={{ position: [0, 55, 130], fov: 55 }} gl={{ antialias: true }}>
          <color attach="background" args={['#050810']} />
          <fog attach="fog" args={['#050810', 120, 420]} />
          <ambientLight intensity={0.08} />
          <gridHelper args={[400, 40, '#0e2a33', '#0a1a20']} />
          <LoopingBurst
            key={`L-${left}-${remount}`}
            pattern={left} color="#ff5a2b" position={[-45, 60, 0]}
            period={5} caliber={6} trailType={trail} paused={paused}
          />
          <LoopingBurst
            key={`R-${right}-${remount}`}
            pattern={right} color="#ffc46b" position={[45, 60, 0]}
            period={5} caliber={6} trailType={trail} paused={paused}
          />
          <OrbitControls target={[0, 55, 0]} />
          <Stats />
        </Canvas>
      </div>

      <footer className="p-3 border-t border-border grid grid-cols-1 sm:grid-cols-2 gap-3">
        <ProfileCard pattern={left} />
        <ProfileCard pattern={right} />
      </footer>
    </main>
  );
}

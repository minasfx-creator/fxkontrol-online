/**
 * /dev/drone-light-test — Bench visual para validar emissão por instância
 * do InstancedDroneSwarm em diferentes densidades e paletas.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Stats } from '@react-three/drei';
import InstancedDroneSwarm from '@/components/editor/InstancedDroneSwarm';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';

type PaletteId = 'rainbow' | 'aurora' | 'fireCyan' | 'mono';
const DENSITIES = [100, 500, 1000, 2000, 5000] as const;

function hsl(h: number, s = 90, l = 55) {
  return `hsl(${((h % 360) + 360) % 360}, ${s}%, ${l}%)`;
}

function palette(id: PaletteId, i: number, n: number) {
  const t = i / Math.max(1, n - 1);
  switch (id) {
    case 'rainbow': return hsl(t * 360);
    case 'aurora':  return hsl(140 + t * 80, 85, 55);
    case 'fireCyan':return t < 0.5 ? hsl(190, 100, 55) : hsl(20 + (t - 0.5) * 40, 100, 55);
    case 'mono':    return hsl(190, 100, 55);
  }
}

function buildSwarm(n: number, paletteId: PaletteId, spread: number) {
  const arr = new Array(n);
  for (let i = 0; i < n; i++) {
    // Distribuição em esfera de Fibonacci — cobertura uniforme.
    const phi = Math.acos(1 - 2 * (i + 0.5) / n);
    const theta = Math.PI * (1 + Math.sqrt(5)) * i;
    arr[i] = {
      x: spread * Math.sin(phi) * Math.cos(theta),
      y: spread * Math.cos(phi) + spread * 0.5,
      z: spread * Math.sin(phi) * Math.sin(theta),
      color: palette(paletteId, i, n),
    };
  }
  return arr;
}

function AnimatedSwarm({
  count, paletteId, spread, animate, boost,
}: { count: number; paletteId: PaletteId; spread: number; animate: boolean; boost: number }) {
  const base = useMemo(() => buildSwarm(count, paletteId, spread), [count, paletteId, spread]);
  const [tick, setTick] = useState(0);
  const positions = useMemo(() => {
    if (!animate) return base;
    const t = tick * 0.016;
    return base.map((p, i) => ({
      ...p,
      y: p.y + Math.sin(t * 2 + i * 0.05) * 0.4,
    }));
  }, [base, animate, tick]);

  useFrame(() => { if (animate) setTick(v => v + 1); });

  return <InstancedDroneSwarm positions={positions} scale={0.9} emissiveBoost={boost} />;
}

function FpsMeter({ onFps }: { onFps: (fps: number) => void }) {
  const last = useRef(performance.now());
  const frames = useRef(0);
  useFrame(() => {
    frames.current++;
    const now = performance.now();
    if (now - last.current >= 500) {
      onFps(Math.round((frames.current * 1000) / (now - last.current)));
      frames.current = 0;
      last.current = now;
    }
  });
  return null;
}

export default function DevDroneLightTest() {
  const [count, setCount] = useState<number>(1000);
  const [paletteId, setPaletteId] = useState<PaletteId>('rainbow');
  const [spread, setSpread] = useState(15);
  const [animate, setAnimate] = useState(true);
  const [boost, setBoost] = useState(3.5);
  const [fps, setFps] = useState(0);

  useEffect(() => { document.title = 'Drone Light Test · FX KONTROL'; }, []);

  const fpsColor = fps >= 55 ? 'text-emerald-400' : fps >= 30 ? 'text-amber-400' : 'text-red-400';

  return (
    <div className="min-h-[100dvh] w-full bg-[#050810] text-foreground flex flex-col">
      <header className="px-4 py-3 border-b border-border/40 flex flex-wrap items-center gap-3">
        <h1 className="text-lg font-semibold tracking-wide">Drone Light Test</h1>
        <span className={`font-mono text-sm ${fpsColor}`}>{fps} FPS</span>
        <span className="text-xs text-muted-foreground font-mono">
          {count.toLocaleString()} instâncias · boost {boost.toFixed(1)}×
        </span>
      </header>

      <div className="px-4 py-3 border-b border-border/40 flex flex-wrap gap-4 items-center">
        <div className="flex gap-1">
          {DENSITIES.map(d => (
            <Button
              key={d}
              size="sm"
              variant={count === d ? 'default' : 'outline'}
              onClick={() => setCount(d)}
            >
              {d.toLocaleString()}
            </Button>
          ))}
        </div>
        <div className="flex gap-1">
          {(['rainbow', 'aurora', 'fireCyan', 'mono'] as PaletteId[]).map(p => (
            <Button
              key={p}
              size="sm"
              variant={paletteId === p ? 'default' : 'outline'}
              onClick={() => setPaletteId(p)}
            >
              {p}
            </Button>
          ))}
        </div>
        <Button size="sm" variant={animate ? 'default' : 'outline'} onClick={() => setAnimate(v => !v)}>
          {animate ? 'Pausar' : 'Animar'}
        </Button>
        <div className="flex items-center gap-2 min-w-[180px]">
          <span className="text-xs text-muted-foreground">Boost</span>
          <Slider value={[boost]} min={0.5} max={8} step={0.1} onValueChange={([v]) => setBoost(v)} />
        </div>
        <div className="flex items-center gap-2 min-w-[180px]">
          <span className="text-xs text-muted-foreground">Spread</span>
          <Slider value={[spread]} min={4} max={40} step={1} onValueChange={([v]) => setSpread(v)} />
        </div>
      </div>

      <div className="flex-1 min-h-0">
        <Canvas camera={{ position: [0, 15, 40], fov: 55 }} dpr={[1, 2]}>
          <color attach="background" args={['#02040a']} />
          <fog attach="fog" args={['#02040a', 40, 120]} />
          <ambientLight intensity={0.15} />
          <AnimatedSwarm count={count} paletteId={paletteId} spread={spread} animate={animate} boost={boost} />
          <gridHelper args={[80, 40, '#1a2a3a', '#0a1420']} position={[0, -0.01, 0]} />
          <FpsMeter onFps={setFps} />
          <OrbitControls enableDamping />
          <Stats />
        </Canvas>
      </div>
    </div>
  );
}

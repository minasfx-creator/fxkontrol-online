/**
 * /dev/drone-color-verify — Painel de verificação de cor renderizada.
 * Renderiza um swarm com cores conhecidas, captura o canvas WebGL,
 * amostra os pixels na projeção de cada instância e compara com a cor
 * esperada. Exibe ΔE médio, máximo, p95 e histograma de desvios.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useThree, useFrame } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import InstancedDroneSwarm from '@/components/editor/InstancedDroneSwarm';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';

type Sample = { x: number; y: number; z: number; color: string };

function hsl(h: number, s = 90, l = 55) {
  return `hsl(${((h % 360) + 360) % 360}, ${s}%, ${l}%)`;
}

function buildSamples(n: number, spread: number): Sample[] {
  const out: Sample[] = new Array(n);
  for (let i = 0; i < n; i++) {
    const phi = Math.acos(1 - 2 * (i + 0.5) / n);
    const theta = Math.PI * (1 + Math.sqrt(5)) * i;
    out[i] = {
      x: spread * Math.sin(phi) * Math.cos(theta),
      y: spread * Math.cos(phi) + spread * 0.5,
      z: spread * Math.sin(phi) * Math.sin(theta),
      color: hsl((i / n) * 360),
    };
  }
  return out;
}

function hexOrCssToRgb(css: string): [number, number, number] {
  const c = new THREE.Color(css);
  return [Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255)];
}

// Aproximação sRGB → Lab (D65) simplificada, suficiente para ΔE relativo.
function rgbToLab([r, g, b]: [number, number, number]): [number, number, number] {
  const srgb = [r, g, b].map(v => {
    const x = v / 255;
    return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
  });
  const [R, G, B] = srgb;
  // sRGB → XYZ (D65)
  const X = R * 0.4124 + G * 0.3576 + B * 0.1805;
  const Y = R * 0.2126 + G * 0.7152 + B * 0.0722;
  const Z = R * 0.0193 + G * 0.1192 + B * 0.9505;
  const Xn = 0.95047, Yn = 1.0, Zn = 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(X / Xn), fy = f(Y / Yn), fz = f(Z / Zn);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

function deltaE76(a: [number, number, number], b: [number, number, number]): number {
  const dL = a[0] - b[0], da = a[1] - b[1], db = a[2] - b[2];
  return Math.sqrt(dL * dL + da * da + db * db);
}

interface Verdict {
  n: number;
  mean: number;
  max: number;
  p95: number;
  histogram: number[]; // buckets ΔE: [0-1),[1-2),...[19-20),[20+]
  worst: { i: number; expected: string; rendered: string; dE: number }[];
}

const HIST_BUCKETS = 21;

function bucketize(dE: number) {
  return Math.min(HIST_BUCKETS - 1, Math.max(0, Math.floor(dE)));
}

/** Componente interno: exporta a API de captura pra parent via ref-callback. */
function CaptureBridge({
  samples,
  onReady,
}: { samples: Sample[]; onReady: (fn: () => Verdict | null) => void }) {
  const { gl, camera, scene } = useThree();
  useEffect(() => {
    onReady(() => {
      // Força um render sincrônico pra garantir frame fresco antes de ler pixels.
      gl.render(scene, camera);
      const canvas = gl.domElement;
      const w = canvas.width, h = canvas.height;
      const buf = new Uint8Array(w * h * 4);
      const glCtx = gl.getContext();
      glCtx.readPixels(0, 0, w, h, glCtx.RGBA, glCtx.UNSIGNED_BYTE, buf);

      const results: number[] = [];
      const hist = new Array(HIST_BUCKETS).fill(0);
      const worst: Verdict['worst'] = [];
      const v = new THREE.Vector3();

      for (let i = 0; i < samples.length; i++) {
        const s = samples[i];
        v.set(s.x, s.y, s.z).project(camera);
        // NDC → pixel (readPixels origem: bottom-left).
        const px = Math.round(((v.x + 1) * 0.5) * w);
        const py = Math.round(((v.y + 1) * 0.5) * h);
        if (px < 2 || py < 2 || px >= w - 2 || py >= h - 2) continue;

        // Amostra 5×5 → pega pixel mais brilhante (compensa micro-offset do sprite).
        let bestLum = -1, br = 0, bg = 0, bb = 0;
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            const idx = ((py + dy) * w + (px + dx)) * 4;
            const r = buf[idx], g = buf[idx + 1], b = buf[idx + 2];
            const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
            if (lum > bestLum) { bestLum = lum; br = r; bg = g; bb = b; }
          }
        }
        if (bestLum < 20) continue; // pixel escuro → drone não visível

        const expectedRgb = hexOrCssToRgb(s.color);
        const dE = deltaE76(rgbToLab([br, bg, bb]), rgbToLab(expectedRgb));
        results.push(dE);
        hist[bucketize(dE)]++;
        worst.push({
          i,
          expected: `rgb(${expectedRgb.join(',')})`,
          rendered: `rgb(${br},${bg},${bb})`,
          dE,
        });
      }

      if (!results.length) return null;
      results.sort((a, b) => a - b);
      const mean = results.reduce((a, b) => a + b, 0) / results.length;
      const p95 = results[Math.min(results.length - 1, Math.floor(results.length * 0.95))];
      const max = results[results.length - 1];
      worst.sort((a, b) => b.dE - a.dE);
      return { n: results.length, mean, max, p95, histogram: hist, worst: worst.slice(0, 8) };
    });
  }, [gl, camera, scene, samples, onReady]);
  useFrame(() => {}); // mantém loop ativo
  return null;
}

export default function DevDroneColorVerify() {
  const [count, setCount] = useState(400);
  const [spread, setSpread] = useState(12);
  const [boost, setBoost] = useState(3.5);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const captureRef = useRef<null | (() => Verdict | null)>(null);
  const samples = useMemo(() => buildSamples(count, spread), [count, spread]);

  useEffect(() => { document.title = 'Color Verify · FX KONTROL'; }, []);

  const run = () => {
    if (!captureRef.current) return;
    const r = captureRef.current();
    setVerdict(r);
  };

  const maxBucket = verdict ? Math.max(...verdict.histogram, 1) : 1;

  const meanColor = !verdict ? 'text-muted-foreground'
    : verdict.mean < 5 ? 'text-emerald-400'
    : verdict.mean < 12 ? 'text-amber-400' : 'text-red-400';

  return (
    <div className="min-h-[100dvh] w-full bg-[#050810] text-foreground flex flex-col">
      <header className="px-4 py-3 border-b border-border/40 flex flex-wrap items-center gap-3">
        <h1 className="text-lg font-semibold tracking-wide">Color Verify</h1>
        <span className="text-xs text-muted-foreground font-mono">
          Compara cor esperada (formação) vs pixel renderizado — ΔE76 em CIELAB.
        </span>
      </header>

      <div className="px-4 py-3 border-b border-border/40 flex flex-wrap gap-4 items-center">
        <div className="flex items-center gap-2 min-w-[180px]">
          <span className="text-xs text-muted-foreground w-16">Drones</span>
          <Slider value={[count]} min={50} max={2000} step={50} onValueChange={([v]) => setCount(v)} />
          <span className="font-mono text-xs w-12 text-right">{count}</span>
        </div>
        <div className="flex items-center gap-2 min-w-[180px]">
          <span className="text-xs text-muted-foreground w-16">Spread</span>
          <Slider value={[spread]} min={4} max={30} step={1} onValueChange={([v]) => setSpread(v)} />
          <span className="font-mono text-xs w-12 text-right">{spread}</span>
        </div>
        <div className="flex items-center gap-2 min-w-[180px]">
          <span className="text-xs text-muted-foreground w-16">Boost</span>
          <Slider value={[boost]} min={0.5} max={8} step={0.1} onValueChange={([v]) => setBoost(v)} />
          <span className="font-mono text-xs w-12 text-right">{boost.toFixed(1)}×</span>
        </div>
        <Button size="sm" onClick={run}>Capturar e verificar</Button>
      </div>

      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[1fr_380px]">
        <div className="min-h-[360px]">
          <Canvas
            camera={{ position: [0, 15, 40], fov: 55 }}
            dpr={[1, 2]}
            gl={{ preserveDrawingBuffer: true, antialias: true }}
          >
            <color attach="background" args={['#02040a']} />
            <ambientLight intensity={0.1} />
            <InstancedDroneSwarm positions={samples} scale={0.9} emissiveBoost={boost} />
            <gridHelper args={[80, 40, '#1a2a3a', '#0a1420']} position={[0, -0.01, 0]} />
            <OrbitControls enableDamping />
            <CaptureBridge samples={samples} onReady={(fn) => { captureRef.current = fn; }} />
          </Canvas>
        </div>

        <aside className="border-l border-border/40 p-4 overflow-y-auto space-y-4">
          <section>
            <h2 className="text-xs uppercase tracking-widest text-muted-foreground mb-2">Resultado</h2>
            {!verdict && <p className="text-sm text-muted-foreground">Clique em “Capturar e verificar”.</p>}
            {verdict && (
              <div className="grid grid-cols-2 gap-2 text-sm font-mono">
                <div>Amostras válidas</div><div className="text-right">{verdict.n}</div>
                <div>ΔE médio</div><div className={`text-right ${meanColor}`}>{verdict.mean.toFixed(2)}</div>
                <div>ΔE p95</div><div className="text-right">{verdict.p95.toFixed(2)}</div>
                <div>ΔE máximo</div><div className="text-right">{verdict.max.toFixed(2)}</div>
              </div>
            )}
          </section>

          {verdict && (
            <section>
              <h2 className="text-xs uppercase tracking-widest text-muted-foreground mb-2">Histograma ΔE</h2>
              <div className="flex items-end gap-[2px] h-32 bg-[#0a0f1a] rounded p-2 border border-border/40">
                {verdict.histogram.map((c, i) => (
                  <div
                    key={i}
                    className="flex-1 rounded-sm"
                    style={{
                      height: `${(c / maxBucket) * 100}%`,
                      background: i < 5 ? 'hsl(142, 76%, 45%)'
                        : i < 12 ? 'hsl(45, 95%, 55%)'
                        : 'hsl(0, 80%, 55%)',
                      minHeight: c > 0 ? '2px' : '0',
                    }}
                    title={`ΔE ${i}${i === HIST_BUCKETS - 1 ? '+' : `–${i + 1}`}: ${c}`}
                  />
                ))}
              </div>
              <div className="flex justify-between text-[10px] text-muted-foreground mt-1 font-mono">
                <span>0</span><span>10</span><span>20+</span>
              </div>
            </section>
          )}

          {verdict && verdict.worst.length > 0 && (
            <section>
              <h2 className="text-xs uppercase tracking-widest text-muted-foreground mb-2">Piores desvios</h2>
              <ul className="space-y-1 text-xs font-mono">
                {verdict.worst.map((w) => (
                  <li key={w.i} className="flex items-center gap-2">
                    <span className="w-6 h-4 rounded-sm border border-border/40" style={{ background: w.expected }} />
                    <span className="w-6 h-4 rounded-sm border border-border/40" style={{ background: w.rendered }} />
                    <span className="text-muted-foreground">#{w.i}</span>
                    <span className="ml-auto text-red-400">ΔE {w.dE.toFixed(1)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}

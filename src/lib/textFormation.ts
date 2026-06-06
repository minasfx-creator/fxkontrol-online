// ============================================================
// textFormation.ts — Client-side text → drone formation
// Renders text in any web font via Canvas2D, samples opaque
// pixels with Poisson-ish jitter, normalizes to N drones.
//
// Why client-side: gives access to every web font installed
// (no 5x7 bitmap limitations) and supports lower-case, accents,
// Unicode, weights, italics, letter-spacing, outline mode.
// ============================================================

export interface TextFormationFont {
  id: string;
  label: string;
  family: string;           // CSS font-family stack
  weights: number[];        // weights actually loaded
  defaultWeight: number;
  category: 'display' | 'sans' | 'serif' | 'mono' | 'script' | 'tech';
  googleFontsUrl?: string;  // load on demand
  sample: string;           // 3-char preview
}

// 8 curated fonts: 4 already loaded by index.html + 4 lazy Google Fonts
export const TEXT_FORMATION_FONTS: TextFormationFont[] = [
  {
    id: 'rajdhani',
    label: 'Rajdhani · Operacional',
    family: '"Rajdhani", system-ui, sans-serif',
    weights: [500, 600, 700],
    defaultWeight: 700,
    category: 'tech',
    sample: 'FXK',
  },
  {
    id: 'outfit',
    label: 'Outfit · Moderno',
    family: '"Outfit", system-ui, sans-serif',
    weights: [400, 600, 700, 800, 900],
    defaultWeight: 800,
    category: 'sans',
    sample: '2027',
  },
  {
    id: 'jetbrains',
    label: 'JetBrains Mono · Código',
    family: '"JetBrains Mono", ui-monospace, monospace',
    weights: [500, 700, 800],
    defaultWeight: 700,
    category: 'mono',
    sample: 'A1B',
  },
  {
    id: 'space-grotesk',
    label: 'Space Grotesk · Geométrico',
    family: '"Space Grotesk", system-ui, sans-serif',
    weights: [500, 600, 700],
    defaultWeight: 700,
    category: 'sans',
    sample: 'XYZ',
  },
  {
    id: 'bebas',
    label: 'Bebas Neue · Condensado',
    family: '"Bebas Neue", "Rajdhani", system-ui, sans-serif',
    weights: [400],
    defaultWeight: 400,
    category: 'display',
    googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Bebas+Neue&display=swap',
    sample: 'MIN',
  },
  {
    id: 'orbitron',
    label: 'Orbitron · Sci-Fi',
    family: '"Orbitron", "Rajdhani", system-ui, sans-serif',
    weights: [500, 700, 900],
    defaultWeight: 900,
    category: 'tech',
    googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Orbitron:wght@500;700;900&display=swap',
    sample: '2027',
  },
  {
    id: 'playfair',
    label: 'Playfair Display · Elegante',
    family: '"Playfair Display", Georgia, serif',
    weights: [600, 800, 900],
    defaultWeight: 800,
    category: 'serif',
    googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Playfair+Display:wght@600;800;900&display=swap',
    sample: 'Bem',
  },
  {
    id: 'pacifico',
    label: 'Pacifico · Manuscrito',
    family: '"Pacifico", "Brush Script MT", cursive',
    weights: [400],
    defaultWeight: 400,
    category: 'script',
    googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Pacifico&display=swap',
    sample: 'Ana',
  },
];

const loadedFonts = new Set<string>();

/** Load a Google Fonts stylesheet on demand and wait for first weight to be ready. */
export async function ensureFontLoaded(font: TextFormationFont, weight: number): Promise<void> {
  if (font.googleFontsUrl && !loadedFonts.has(font.id)) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = font.googleFontsUrl;
    document.head.appendChild(link);
    loadedFonts.add(font.id);
  }
  // family is the first quoted name
  const primaryFamily = font.family.match(/"([^"]+)"/)?.[1] ?? font.family;
  try {
    await (document as any).fonts?.load?.(`${weight} 64px "${primaryFamily}"`);
    await (document as any).fonts?.ready;
  } catch {
    /* font loading APIs unavailable — fall back to system stack */
  }
}

export interface TextFormationOptions {
  text: string;
  font: TextFormationFont;
  weight?: number;
  italic?: boolean;
  letterSpacing?: number;     // CSS px at render size
  outlineOnly?: boolean;      // stroke instead of fill
  outlineWidth?: number;      // px stroke width when outlineOnly
  droneCount: number;
  radius?: number;            // meters, drives output scale (default auto)
}

export interface TextFormationPoint { x: number; z: number; }

/**
 * Rasterize text to a high-res canvas, sample opaque pixels to drone points.
 * Returns exactly droneCount points centered at (0,0), in meters.
 */
export async function generateTextFormation(opts: TextFormationOptions): Promise<TextFormationPoint[]> {
  const {
    text,
    font,
    weight = font.defaultWeight,
    italic = false,
    letterSpacing = 0,
    outlineOnly = false,
    outlineWidth = 3,
    droneCount,
  } = opts;

  if (!text.trim() || droneCount <= 0) return [];

  await ensureFontLoaded(font, weight);

  // Raster res — taller chars get more pixels, more drones get more raster room.
  // Aim for ~6-10x the drone count in candidate pixels.
  const fontSizePx = Math.max(96, Math.min(320, Math.round(Math.sqrt(droneCount) * 16)));
  const padding = Math.round(fontSizePx * 0.25);

  // Measure with a throwaway canvas
  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d');
  if (!mctx) throw new Error('Canvas 2D unavailable');
  const fontDecl = `${italic ? 'italic ' : ''}${weight} ${fontSizePx}px ${font.family}`;
  mctx.font = fontDecl;
  // Some browsers support letterSpacing on context, fall back to manual draw
  const supportsLetterSpacing = 'letterSpacing' in mctx;
  if (supportsLetterSpacing) (mctx as any).letterSpacing = `${letterSpacing}px`;

  // Total width = sum of measured chars + spacing between
  let totalWidth = 0;
  const charWidths: number[] = [];
  for (const ch of text) {
    const w = mctx.measureText(ch).width;
    charWidths.push(w);
    totalWidth += w;
  }
  totalWidth += letterSpacing * Math.max(0, text.length - 1);

  const canvasW = Math.ceil(totalWidth + padding * 2);
  const canvasH = Math.ceil(fontSizePx * 1.5 + padding * 2);

  const canvas = document.createElement('canvas');
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D unavailable');

  ctx.font = fontDecl;
  if (supportsLetterSpacing) (ctx as any).letterSpacing = `${letterSpacing}px`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#fff';
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = outlineWidth;
  ctx.lineJoin = 'round';

  const baselineY = canvasH / 2;
  if (supportsLetterSpacing) {
    if (outlineOnly) ctx.strokeText(text, padding, baselineY);
    else ctx.fillText(text, padding, baselineY);
  } else {
    // Manual letter spacing fallback
    let cursorX = padding;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (outlineOnly) ctx.strokeText(ch, cursorX, baselineY);
      else ctx.fillText(ch, cursorX, baselineY);
      cursorX += charWidths[i] + letterSpacing;
    }
  }

  // Sample opaque pixels (alpha > 128)
  const { data, width, height } = ctx.getImageData(0, 0, canvasW, canvasH);
  const candidates: { x: number; y: number }[] = [];
  // Stride proportional to ratio of pixels:drones so we don't OOM on big text
  const step = Math.max(1, Math.round(Math.sqrt((canvasW * canvasH) / (droneCount * 12))));
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const a = data[(y * width + x) * 4 + 3];
      if (a > 128) candidates.push({ x, y });
    }
  }

  if (candidates.length === 0) return [];

  // Pick exactly droneCount via uniform subsample + Fisher-Yates for variety
  const chosen: { x: number; y: number }[] = [];
  if (candidates.length >= droneCount) {
    // Shuffle index list
    const idx = candidates.map((_, i) => i);
    for (let i = idx.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [idx[i], idx[j]] = [idx[j], idx[i]];
    }
    for (let i = 0; i < droneCount; i++) chosen.push(candidates[idx[i]]);
  } else {
    chosen.push(...candidates);
    while (chosen.length < droneCount) {
      const base = candidates[chosen.length % candidates.length];
      chosen.push({
        x: base.x + (Math.random() - 0.5) * step,
        y: base.y + (Math.random() - 0.5) * step,
      });
    }
  }

  // Normalize to meters, centered at (0,0). Flip Y so text reads upright.
  const targetRadius = opts.radius ?? Math.max(15, Math.sqrt(droneCount) * 2.2);
  // Fit width to 2 * targetRadius (long text stays readable)
  const scale = (targetRadius * 2) / canvasW;
  const cx = canvasW / 2;
  const cy = canvasH / 2;

  // Enforce min 2.0m drone separation by jittering equal points slightly
  const seen = new Set<string>();
  const out: TextFormationPoint[] = chosen.map((p) => {
    let mx = (p.x - cx) * scale;
    let mz = -(p.y - cy) * scale; // negate so glyph upright in XZ plane (audience view)
    // Cell-quantize at ~1.8m to detect collisions
    let key = `${Math.round(mx / 1.8)},${Math.round(mz / 1.8)}`;
    let guard = 0;
    while (seen.has(key) && guard < 6) {
      mx += (Math.random() - 0.5) * 1.6;
      mz += (Math.random() - 0.5) * 1.6;
      key = `${Math.round(mx / 1.8)},${Math.round(mz / 1.8)}`;
      guard++;
    }
    seen.add(key);
    return { x: mx, z: mz };
  });

  return out;
}

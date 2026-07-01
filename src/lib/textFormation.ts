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
  /** Em-based kerning multiplier (1 = native, 1.1 widens 10%, 0.9 tightens 10%). */
  kerning?: number;
  outlineOnly?: boolean;      // stroke instead of fill
  outlineWidth?: number;      // px stroke width when outlineOnly
  droneCount: number;
  radius?: number;            // meters, drives output scale (default auto)
  /** Plane rotation in degrees, applied after sampling. Default 180° to face audience. */
  rotationDeg?: number;
  /** Mirror horizontally (after rotation). */
  flipH?: boolean;
  /** Mirror vertically (after rotation). */
  flipV?: boolean;
  /**
   * Baseline alignment relative to glyph bbox center.
   * 'center' = bbox center on origin (default), 'baseline' = font baseline on origin,
   * 'bottom' = descender bottom on origin, 'top' = caps top on origin.
   */
  baselineAlign?: 'center' | 'baseline' | 'bottom' | 'top';
  /** Extra vertical offset in meters applied after baselineAlign. */
  baselineOffset?: number;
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
    kerning = 1,
    outlineOnly = false,
    outlineWidth = 3,
    droneCount,
    rotationDeg = 180,
    flipH = false,
    flipV = false,
    baselineAlign = 'center',
    baselineOffset = 0,
  } = opts;

  if (!text.trim() || droneCount <= 0) return [];

  await ensureFontLoaded(font, weight);

  // Raster res — bigger raster = better letterforms & lower sampler clustering.
  // Cap by total pixel budget (≤1.6M px) so longas frases não estouram getImageData
  // nem fazem o pipeline travar — escala automaticamente com comprimento do texto.
  const baseSize = Math.max(128, Math.min(512, Math.round(Math.sqrt(droneCount) * 22)));
  // Long text shrinks font so the raster stays under the pixel budget.
  const lengthScale = text.length > 8 ? Math.sqrt(8 / text.length) : 1;
  const fontSizePx = Math.max(96, Math.round(baseSize * lengthScale));
  const padding = Math.round(fontSizePx * 0.2);
  // Kerning is an em multiplier; convert into additional pixel tracking on top of letterSpacing.
  // Clamp to [-0.15em, +0.5em] so extreme negatives don't collapse glyphs into a zero-width blob
  // (which busts sampling → empty formation) and huge positives don't overflow the canvas bounds.
  const rawSpacing = letterSpacing + (kerning - 1) * fontSizePx;
  const minSpacing = -fontSizePx * 0.15;
  const maxSpacing = fontSizePx * 0.5;
  const effectiveLetterSpacing = Math.max(minSpacing, Math.min(maxSpacing, rawSpacing));

  // Measure with a throwaway canvas
  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d');
  if (!mctx) throw new Error('Canvas 2D unavailable');
  const fontDecl = `${italic ? 'italic ' : ''}${weight} ${fontSizePx}px ${font.family}`;
  mctx.font = fontDecl;
  const supportsLetterSpacing = 'letterSpacing' in mctx;
  if (supportsLetterSpacing) (mctx as any).letterSpacing = `${effectiveLetterSpacing}px`;
  // Use geometric precision when available for crisper glyph outlines
  try { (mctx as any).fontKerning = 'normal'; } catch { /* noop */ }

  let totalWidth = 0;
  const charWidths: number[] = [];
  for (const ch of text) {
    const w = mctx.measureText(ch).width;
    charWidths.push(w);
    totalWidth += w;
  }
  totalWidth += effectiveLetterSpacing * Math.max(0, text.length - 1);

  let canvasW = Math.ceil(totalWidth + padding * 2);
  let canvasH = Math.ceil(fontSizePx * 1.5 + padding * 2);

  // Hard cap (≤1.6M px) — downscale uniformly if the raster is too big.
  const MAX_PIXELS = 1_600_000;
  const pixels = canvasW * canvasH;
  if (pixels > MAX_PIXELS) {
    const k = Math.sqrt(MAX_PIXELS / pixels);
    canvasW = Math.max(64, Math.floor(canvasW * k));
    canvasH = Math.max(64, Math.floor(canvasH * k));
  }

  const canvas = document.createElement('canvas');
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D unavailable');

  ctx.font = fontDecl;
  if (supportsLetterSpacing) (ctx as any).letterSpacing = `${effectiveLetterSpacing}px`;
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
    let cursorX = padding;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (outlineOnly) ctx.strokeText(ch, cursorX, baselineY);
      else ctx.fillText(ch, cursorX, baselineY);
      cursorX += charWidths[i] + effectiveLetterSpacing;
    }
  }

  // Stratified Poisson-disk sample over the alpha mask
  const { samplePoissonFromMask } = await import('./formationSampler');
  const imageData = ctx.getImageData(0, 0, canvasW, canvasH);
  const samples = samplePoissonFromMask({
    data: imageData.data,
    width: canvasW,
    height: canvasH,
    count: droneCount,
    alphaThreshold: 96,
  });
  if (samples.length === 0) return [];

  // Normalize to meters, centered at (0,0). Glyph rises upright on vertical wall.
  // Canvas-Y grows downward; we want world-up at the top of the glyph, so we
  // emit `z = (cy - y)*scale` (positive z = top of letter).
  const targetRadius = opts.radius ?? Math.max(15, Math.sqrt(droneCount) * 2.2);
  const scale = (targetRadius * 2) / canvasW;
  const cx = canvasW / 2;
  const cy = canvasH / 2;

  // Pre-compute baseline-alignment offset in meters (applied to local z before rotation).
  // textBaseline='middle' was used, so glyph cap-top ≈ -fontSize/2, baseline ≈ +0.35*fontSize,
  // descender bottom ≈ +fontSize/2 (canvas-y values around baselineY).
  let zAlignOffset = 0;
  if (baselineAlign === 'baseline') zAlignOffset = -0.35 * fontSizePx * scale;
  else if (baselineAlign === 'bottom') zAlignOffset = -0.5 * fontSizePx * scale;
  else if (baselineAlign === 'top') zAlignOffset = 0.5 * fontSizePx * scale;

  const rotRad = (rotationDeg * Math.PI) / 180;
  const cosR = Math.cos(rotRad);
  const sinR = Math.sin(rotRad);
  const sx = flipH ? -1 : 1;
  const sz = flipV ? -1 : 1;

  return samples.map((p) => {
    const lx = (p.x - cx) * scale * sx;
    const lz = ((cy - p.y) * scale + zAlignOffset) * sz;
    // 2D rotation in the (x, z) plane.
    const x = lx * cosR - lz * sinR;
    const z = lx * sinR + lz * cosR + baselineOffset;
    return { x, z };
  });
}

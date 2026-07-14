// ============================================================
// textFormation.ts — Client-side text → drone formation
// Renders text in any web font via Canvas2D, samples opaque
// pixels with Poisson-ish jitter, normalizes to N drones.
//
// Fonts: curated built-ins + on-demand Google Fonts via the
// public CSS2 API (no API key). Custom fonts persist in
// localStorage under `fxk.swarmgpt.customFonts.v1`.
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
  custom?: boolean;         // user-added
}

// Curated: 4 already loaded by index.html + lazy Google Fonts
export const TEXT_FORMATION_FONTS: TextFormationFont[] = [
  { id: 'rajdhani', label: 'Rajdhani · Operacional', family: '"Rajdhani", system-ui, sans-serif', weights: [500, 600, 700], defaultWeight: 700, category: 'tech', sample: 'FXK' },
  { id: 'outfit', label: 'Outfit · Moderno', family: '"Outfit", system-ui, sans-serif', weights: [400, 600, 700, 800, 900], defaultWeight: 800, category: 'sans', sample: '2027' },
  { id: 'jetbrains', label: 'JetBrains Mono · Código', family: '"JetBrains Mono", ui-monospace, monospace', weights: [500, 700, 800], defaultWeight: 700, category: 'mono', sample: 'A1B' },
  { id: 'space-grotesk', label: 'Space Grotesk · Geométrico', family: '"Space Grotesk", system-ui, sans-serif', weights: [500, 600, 700], defaultWeight: 700, category: 'sans', sample: 'XYZ' },
  { id: 'bebas', label: 'Bebas Neue · Condensado', family: '"Bebas Neue", "Rajdhani", system-ui, sans-serif', weights: [400], defaultWeight: 400, category: 'display', googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Bebas+Neue&display=swap', sample: 'MIN' },
  { id: 'orbitron', label: 'Orbitron · Sci-Fi', family: '"Orbitron", "Rajdhani", system-ui, sans-serif', weights: [500, 700, 900], defaultWeight: 900, category: 'tech', googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Orbitron:wght@500;700;900&display=swap', sample: '2027' },
  { id: 'playfair', label: 'Playfair Display · Elegante', family: '"Playfair Display", Georgia, serif', weights: [600, 800, 900], defaultWeight: 800, category: 'serif', googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Playfair+Display:wght@600;800;900&display=swap', sample: 'Bem' },
  { id: 'pacifico', label: 'Pacifico · Manuscrito', family: '"Pacifico", "Brush Script MT", cursive', weights: [400], defaultWeight: 400, category: 'script', googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Pacifico&display=swap', sample: 'Ana' },
  // ── Ampliação: 12 fontes adicionais de alto impacto para drone shows ──
  { id: 'anton', label: 'Anton · Impacto', family: '"Anton", "Bebas Neue", sans-serif', weights: [400], defaultWeight: 400, category: 'display', googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Anton&display=swap', sample: 'FXK' },
  { id: 'righteous', label: 'Righteous · Retrô', family: '"Righteous", "Rajdhani", sans-serif', weights: [400], defaultWeight: 400, category: 'display', googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Righteous&display=swap', sample: '90s' },
  { id: 'audiowide', label: 'Audiowide · Neon', family: '"Audiowide", "Orbitron", sans-serif', weights: [400], defaultWeight: 400, category: 'tech', googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Audiowide&display=swap', sample: 'NEO' },
  { id: 'press-start-2p', label: 'Press Start 2P · 8-bit', family: '"Press Start 2P", ui-monospace, monospace', weights: [400], defaultWeight: 400, category: 'display', googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Press+Start+2P&display=swap', sample: '1UP' },
  { id: 'russo-one', label: 'Russo One · Bold', family: '"Russo One", "Rajdhani", sans-serif', weights: [400], defaultWeight: 400, category: 'display', googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Russo+One&display=swap', sample: 'MAX' },
  { id: 'bungee', label: 'Bungee · Urbano', family: '"Bungee", "Anton", sans-serif', weights: [400], defaultWeight: 400, category: 'display', googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Bungee&display=swap', sample: 'RIO' },
  { id: 'monoton', label: 'Monoton · Vintage', family: '"Monoton", "Orbitron", sans-serif', weights: [400], defaultWeight: 400, category: 'display', googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Monoton&display=swap', sample: '80s' },
  { id: 'black-ops-one', label: 'Black Ops One · Militar', family: '"Black Ops One", "Rajdhani", sans-serif', weights: [400], defaultWeight: 400, category: 'display', googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Black+Ops+One&display=swap', sample: 'OPS' },
  { id: 'michroma', label: 'Michroma · Tecnológica', family: '"Michroma", "Orbitron", sans-serif', weights: [400], defaultWeight: 400, category: 'tech', googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Michroma&display=swap', sample: 'FXK' },
  { id: 'major-mono', label: 'Major Mono · Mono Chic', family: '"Major Mono Display", ui-monospace, monospace', weights: [400], defaultWeight: 400, category: 'mono', googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Major+Mono+Display&display=swap', sample: 'A.B' },
  { id: 'faster-one', label: 'Faster One · Corrida', family: '"Faster One", "Audiowide", sans-serif', weights: [400], defaultWeight: 400, category: 'display', googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Faster+One&display=swap', sample: 'F1' },
  { id: 'cinzel', label: 'Cinzel · Épica', family: '"Cinzel", "Playfair Display", serif', weights: [400, 700, 900], defaultWeight: 700, category: 'serif', googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Cinzel:wght@400;700;900&display=swap', sample: 'REX' },
  { id: 'unbounded', label: 'Unbounded · Editorial', family: '"Unbounded", "Space Grotesk", sans-serif', weights: [400, 700, 900], defaultWeight: 700, category: 'sans', googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Unbounded:wght@400;700;900&display=swap', sample: 'ART' },
];

// ── Custom (user-downloaded) fonts, persisted ───────────────
const CUSTOM_FONTS_KEY = 'fxk.swarmgpt.customFonts.v1';
let customFontsCache: TextFormationFont[] | null = null;
const customListeners = new Set<(fonts: TextFormationFont[]) => void>();

function readCustomFonts(): TextFormationFont[] {
  if (customFontsCache) return customFontsCache;
  try {
    const raw = localStorage.getItem(CUSTOM_FONTS_KEY);
    customFontsCache = raw ? (JSON.parse(raw) as TextFormationFont[]) : [];
  } catch {
    customFontsCache = [];
  }
  return customFontsCache!;
}

function writeCustomFonts(list: TextFormationFont[]) {
  customFontsCache = list;
  try { localStorage.setItem(CUSTOM_FONTS_KEY, JSON.stringify(list)); } catch { /* quota */ }
  customListeners.forEach(fn => { try { fn(list); } catch { /* noop */ } });
}

export function getCustomFonts(): TextFormationFont[] {
  return [...readCustomFonts()];
}

export function getAllFonts(): TextFormationFont[] {
  return [...TEXT_FORMATION_FONTS, ...readCustomFonts()];
}

export function subscribeCustomFonts(fn: (fonts: TextFormationFont[]) => void): () => void {
  customListeners.add(fn);
  return () => { customListeners.delete(fn); };
}

/** Build a Google Fonts CSS2 URL from a family + optional weights. */
export function buildGoogleFontsUrl(family: string, weights: number[] = [400, 700]): string {
  const trimmed = family.trim();
  const familyParam = trimmed.replace(/\s+/g, '+');
  const wList = [...new Set(weights)].sort((a, b) => a - b).join(';');
  return `https://fonts.googleapis.com/css2?family=${familyParam}:wght@${wList}&display=swap`;
}

/**
 * Download a Google Font by family name (case-sensitive, as on fonts.google.com).
 * Injects the stylesheet, waits for the font to be ready, and persists an entry
 * in the custom fonts list. Throws if the font fails to load in time.
 */
export async function addCustomGoogleFont(
  family: string,
  opts: { weights?: number[]; category?: TextFormationFont['category']; sample?: string } = {}
): Promise<TextFormationFont> {
  const trimmed = family.trim();
  if (!trimmed) throw new Error('Nome da fonte vazio');
  if (!/^[A-Za-z0-9 +&:.\-']{2,64}$/.test(trimmed)) {
    throw new Error('Nome inválido — use apenas letras/números (ex.: Bebas Neue)');
  }

  const weights = opts.weights?.length ? opts.weights : [400, 700];
  const id = `gf-${trimmed.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

  const existing = readCustomFonts().find(f => f.id === id);
  if (existing) {
    // Already added — just make sure the stylesheet is present in this session.
    await ensureFontLoaded(existing, existing.defaultWeight);
    return existing;
  }

  const googleFontsUrl = buildGoogleFontsUrl(trimmed, weights);
  const font: TextFormationFont = {
    id,
    label: `${trimmed} · Google Fonts`,
    family: `"${trimmed}", system-ui, sans-serif`,
    weights,
    defaultWeight: weights.includes(700) ? 700 : weights[0],
    category: opts.category ?? 'sans',
    googleFontsUrl,
    sample: (opts.sample ?? trimmed.slice(0, 3)).toUpperCase(),
    custom: true,
  };

  // HEAD-check the CSS URL to fail loudly on unknown families (Google returns 400).
  try {
    const probe = await fetch(googleFontsUrl, { method: 'GET', mode: 'cors' });
    if (!probe.ok) throw new Error(`Google Fonts respondeu ${probe.status}`);
    const css = await probe.text();
    if (!/@font-face/i.test(css)) throw new Error('Família não encontrada no Google Fonts');
  } catch (err: any) {
    throw new Error(err?.message ?? 'Falha ao contactar Google Fonts');
  }

  await ensureFontLoaded(font, font.defaultWeight);

  const next = [...readCustomFonts(), font];
  writeCustomFonts(next);
  return font;
}

export function removeCustomFont(id: string): void {
  writeCustomFonts(readCustomFonts().filter(f => f.id !== id));
}

// ── Font loading ────────────────────────────────────────────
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
  // Precision bump: ceiling elevado para 2.4M px (era 1.6M) e baseSize/2 escala ~×1.3
  // para textos densos, mantendo pipeline < 40ms em desktop moderno.
  const baseSize = Math.max(160, Math.min(640, Math.round(Math.sqrt(droneCount) * 26)));
  const lengthScale = text.length > 8 ? Math.sqrt(8 / text.length) : 1;
  const fontSizePx = Math.max(112, Math.round(baseSize * lengthScale));
  const padding = Math.round(fontSizePx * 0.2);
  const rawSpacing = letterSpacing + (kerning - 1) * fontSizePx;
  const minSpacing = -fontSizePx * 0.15;
  const maxSpacing = fontSizePx * 0.5;
  const effectiveLetterSpacing = Math.max(minSpacing, Math.min(maxSpacing, rawSpacing));

  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d');
  if (!mctx) throw new Error('Canvas 2D unavailable');
  const fontDecl = `${italic ? 'italic ' : ''}${weight} ${fontSizePx}px ${font.family}`;
  mctx.font = fontDecl;
  const supportsLetterSpacing = 'letterSpacing' in mctx;
  if (supportsLetterSpacing) (mctx as any).letterSpacing = `${effectiveLetterSpacing}px`;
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

  const MAX_PIXELS = 2_400_000;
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
  // Renderização de alta qualidade — evita cerdas em serifas finas / scripts.
  try { (ctx as any).imageSmoothingEnabled = true; (ctx as any).imageSmoothingQuality = 'high'; } catch { /* noop */ }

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
  // Threshold 72 (era 96) captura anti-alias das serifas/scripts sem quebrar bold.
  const samples = samplePoissonFromMask({
    data: imageData.data,
    width: canvasW,
    height: canvasH,
    count: droneCount,
    alphaThreshold: 72,
  });
  if (samples.length === 0) return [];

  const targetRadius = opts.radius ?? Math.max(15, Math.sqrt(droneCount) * 2.2);
  const scale = (targetRadius * 2) / canvasW;
  const cx = canvasW / 2;
  const cy = canvasH / 2;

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
    const x = lx * cosR - lz * sinR;
    const z = lx * sinR + lz * cosR + baselineOffset;
    return { x, z };
  });
}

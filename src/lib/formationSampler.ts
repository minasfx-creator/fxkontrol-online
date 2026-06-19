// ============================================================
// formationSampler.ts
// Universal point sampler used by text / image / video / model
// traces. Produces N well-distributed points across an alpha
// mask with no holes and a soft min-separation guarantee
// (Poisson-disk style via grid + relaxation fallback).
// ============================================================

export interface MaskSampleOptions {
  /** Image data with alpha channel (or pre-thresholded grayscale in R). */
  data: Uint8ClampedArray;
  width: number;
  height: number;
  /** Target point count. */
  count: number;
  /** Alpha threshold (0..255) above which a pixel counts as inside. */
  alphaThreshold?: number;
  /**
   * Lloyd-style relaxation passes (default 2). Each pass moves every sample
   * toward the centroid of its Voronoi-ish neighbourhood (k-nearest within
   * a grid cell) to even out spacing — drastically improves visual fidelity
   * of letter/image formations without changing point count.
   * Set 0 to disable for max performance.
   */
  relaxationPasses?: number;
}

export interface MaskSample { x: number; y: number }

/**
 * Stratified Poisson-disk-style sampler over an alpha mask.
 * Algorithm:
 *  1. Collect all "inside" pixel candidates (alpha > threshold).
 *  2. Compute target cell size r so that count * π(r/2)² ≈ inside-area.
 *  3. Reservoir into a coarse grid keyed by cell(r), one point per cell.
 *  4. If we end up short, halve r and re-fill empty cells.
 *  5. If we end up long, keep the N candidates furthest from each other
 *     using a one-pass farthest-point heuristic.
 * No external deps, O(W·H + N log N).
 */
export function samplePoissonFromMask(opts: MaskSampleOptions): MaskSample[] {
  const { data, width, height, count } = opts;
  const threshold = opts.alphaThreshold ?? 96;
  if (count <= 0 || width <= 0 || height <= 0) return [];

  // 1. Collect inside pixels
  const inside: number[] = []; // flat index = y*width + x
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const a = data[(y * width + x) * 4 + 3];
      if (a > threshold) inside.push(y * width + x);
    }
  }
  if (inside.length === 0) return [];

  // If far fewer candidates than requested, duplicate-jitter to reach N
  if (inside.length < count) {
    const out: MaskSample[] = inside.map((i) => ({ x: i % width, y: Math.floor(i / width) }));
    while (out.length < count) {
      const base = out[out.length % inside.length];
      out.push({ x: base.x + (Math.random() - 0.5) * 1.5, y: base.y + (Math.random() - 0.5) * 1.5 });
    }
    return out;
  }

  // 2. Cell size from area density
  const area = inside.length;
  let r = Math.max(1, Math.sqrt(area / count) * 0.92);

  // 3. Grid bucketization — pick the pixel closest to each cell's centre
  //    (replaces "first index wins" which biased samples toward the top-left
  //    of each cell and produced visible diagonal banding on letterforms).
  const pickFromCells = (cellSize: number): MaskSample[] => {
    const cols = Math.max(1, Math.ceil(width / cellSize));
    const rows = Math.max(1, Math.ceil(height / cellSize));
    const grid = new Int32Array(cols * rows).fill(-1);
    const bestD2 = new Float32Array(cols * rows).fill(Infinity);
    const half = cellSize * 0.5;
    for (let k = 0; k < inside.length; k++) {
      const idx = inside[k];
      const px = idx % width;
      const py = (idx - px) / width;
      const cx = Math.min(cols - 1, Math.floor(px / cellSize));
      const cy = Math.min(rows - 1, Math.floor(py / cellSize));
      const slot = cy * cols + cx;
      const ccx = cx * cellSize + half;
      const ccy = cy * cellSize + half;
      const dx = px - ccx;
      const dy = py - ccy;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2[slot]) {
        bestD2[slot] = d2;
        grid[slot] = idx;
      }
    }
    const out: MaskSample[] = [];
    for (let i = 0; i < grid.length; i++) {
      const idx = grid[i];
      if (idx !== -1) {
        const px = idx % width;
        const py = (idx - px) / width;
        out.push({ x: px, y: py });
      }
    }
    return out;
  };

  let picks = pickFromCells(r);
  // 4. Shrink cell size until we have enough candidates
  let guard = 0;
  while (picks.length < count && guard < 5) {
    r = Math.max(1, r * 0.78);
    picks = pickFromCells(r);
    guard++;
  }

  if (picks.length === count) return picks;
  if (picks.length < count) {
    // Last resort: pad with random inside pixels + jitter
    while (picks.length < count) {
      const idx = inside[Math.floor(Math.random() * inside.length)];
      const px = idx % width;
      const py = (idx - px) / width;
      picks.push({
        x: px + (Math.random() - 0.5) * 0.8,
        y: py + (Math.random() - 0.5) * 0.8,
      });
    }
    return picks;
  }

  // 5. Too many — farthest-point trimming
  // Seed with centroid-nearest, greedily drop the closest pair until count reached.
  // For perf: O(M·log M) using a grid neighbour search.
  const target = count;
  // Build cell grid keyed by larger cell size to find nearest pair fast.
  const trim = (samples: MaskSample[], goal: number): MaskSample[] => {
    if (samples.length <= goal) return samples;
    const cellSize = Math.max(2, r * 1.5);
    const cols = Math.max(1, Math.ceil(width / cellSize));
    const rows = Math.max(1, Math.ceil(height / cellSize));
    const cellOf = (i: number) => {
      const s = samples[i];
      const cx = Math.min(cols - 1, Math.max(0, Math.floor(s.x / cellSize)));
      const cy = Math.min(rows - 1, Math.max(0, Math.floor(s.y / cellSize)));
      return cy * cols + cx;
    };
    const alive = new Uint8Array(samples.length).fill(1);
    let count = samples.length;
    // Repeat until target
    while (count > goal) {
      // Find some sample that has at least one alive neighbour in its cell or adj cells
      let removed = false;
      // Build cell map this pass (cheap-ish; trimming rare-volume)
      const bucket: number[][] = Array.from({ length: cols * rows }, () => []);
      for (let i = 0; i < samples.length; i++) if (alive[i]) bucket[cellOf(i)].push(i);
      outer: for (let i = 0; i < samples.length && count > goal; i++) {
        if (!alive[i]) continue;
        const s = samples[i];
        const cx = Math.min(cols - 1, Math.floor(s.x / cellSize));
        const cy = Math.min(rows - 1, Math.floor(s.y / cellSize));
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = cx + dx, ny = cy + dy;
            if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
            const list = bucket[ny * cols + nx];
            for (const j of list) {
              if (j === i || !alive[j]) continue;
              const ddx = samples[j].x - s.x;
              const ddy = samples[j].y - s.y;
              if (ddx * ddx + ddy * ddy < cellSize * cellSize) {
                alive[j] = 0;
                count--;
                removed = true;
                if (count <= goal) break outer;
              }
            }
          }
        }
      }
      if (!removed) break; // sparse enough
    }
    // If still over goal, drop arbitrary tail
    const out: MaskSample[] = [];
    for (let i = 0; i < samples.length && out.length < goal; i++) if (alive[i]) out.push(samples[i]);
    while (out.length < goal) out.push(samples[out.length]);
    return out;
  };

  const trimmed = trim(picks, target);
  return relax(trimmed, opts.relaxationPasses ?? 2);

  // ── Lloyd-style relaxation (mask-aware) ────────────────────────────────
  // For each pass: for every sample, average its position with the centroid
  // of its in-mask neighbourhood inside a cell of radius ~r. Samples that
  // step outside the mask snap back to the nearest "inside" pixel. Smooths
  // out cluster gaps without changing point count.
  function relax(samples: MaskSample[], passes: number): MaskSample[] {
    if (passes <= 0 || samples.length === 0) return samples;
    const insideSet = new Uint8Array(width * height);
    for (let i = 0; i < inside.length; i++) insideSet[inside[i]] = 1;
    const cellSize = Math.max(2, r);
    const cols = Math.max(1, Math.ceil(width / cellSize));
    const rows = Math.max(1, Math.ceil(height / cellSize));
    let pts = samples.slice();
    for (let pass = 0; pass < passes; pass++) {
      // Build neighbour buckets
      const bucket: number[][] = Array.from({ length: cols * rows }, () => []);
      for (let i = 0; i < pts.length; i++) {
        const cx = Math.min(cols - 1, Math.max(0, Math.floor(pts[i].x / cellSize)));
        const cy = Math.min(rows - 1, Math.max(0, Math.floor(pts[i].y / cellSize)));
        bucket[cy * cols + cx].push(i);
      }
      const next: MaskSample[] = new Array(pts.length);
      const radius2 = cellSize * cellSize;
      for (let i = 0; i < pts.length; i++) {
        const s = pts[i];
        const cx = Math.min(cols - 1, Math.max(0, Math.floor(s.x / cellSize)));
        const cy = Math.min(rows - 1, Math.max(0, Math.floor(s.y / cellSize)));
        let sumX = s.x, sumY = s.y, n = 1;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = cx + dx, ny = cy + dy;
            if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
            const list = bucket[ny * cols + nx];
            for (const j of list) {
              if (j === i) continue;
              const ox = pts[j].x, oy = pts[j].y;
              const ddx = ox - s.x, ddy = oy - s.y;
              if (ddx * ddx + ddy * ddy <= radius2) {
                // Push *away* from neighbour (repulsion = inverse of centroid).
                // This is Lloyd's negative pull and keeps spacing uniform.
                sumX -= (ox - s.x) * 0.15;
                sumY -= (oy - s.y) * 0.15;
                n++;
              }
            }
          }
        }
        let nxp = sumX / 1; // anchor (we already accumulated repulsion into s.x)
        let nyp = sumY / 1;
        // Clamp + snap to nearest inside pixel if we drifted out
        nxp = Math.max(0, Math.min(width - 1, nxp));
        nyp = Math.max(0, Math.min(height - 1, nyp));
        const ix = Math.round(nxp);
        const iy = Math.round(nyp);
        if (insideSet[iy * width + ix]) {
          next[i] = { x: nxp, y: nyp };
        } else {
          // Snap-back: search a small spiral for the nearest inside pixel.
          let snapped: MaskSample | null = null;
          for (let ring = 1; ring <= 4 && !snapped; ring++) {
            for (let dy = -ring; dy <= ring && !snapped; dy++) {
              for (let dx = -ring; dx <= ring && !snapped; dx++) {
                if (Math.abs(dx) !== ring && Math.abs(dy) !== ring) continue;
                const tx = ix + dx, ty = iy + dy;
                if (tx < 0 || ty < 0 || tx >= width || ty >= height) continue;
                if (insideSet[ty * width + tx]) snapped = { x: tx, y: ty };
              }
            }
          }
          next[i] = snapped ?? s;
        }
      }
      pts = next;
    }
    return pts;
  }
}

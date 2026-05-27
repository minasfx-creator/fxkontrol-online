/**
 * vite-plugin-bundle-budget
 * ─────────────────────────────────────────────────────────────────
 * Fails the build when the *synchronous* JS payload exceeds a gzip
 * budget. Uses the Rollup module graph (not chunk.imports, which in
 * Vite includes preload-helper references for LAZY chunks too) to
 * determine the real static import tree.
 *
 * Algorithm:
 *   1. Start from the entry chunk's moduleIds.
 *   2. BFS through each module's `importedIds` (static only, NOT
 *      dynamicallyImportedIds) to collect all synchronously-reachable
 *      module IDs.
 *   3. For each output chunk, count its contribution if ANY of its
 *      moduleIds are in the reachable set.
 *   4. Gzip those chunks and sum — fail build if over budget.
 */
import { gzipSync } from 'node:zlib';
import path from 'node:path';
import type { Plugin, NormalizedOutputOptions, OutputBundle, OutputChunk } from 'vite';

interface Options {
  /** Synchronous-path gzip budget in kilobytes. Default: 180. */
  maxKBGzip?: number;
  /** Set to false to warn-only (no build failure). Default: true. */
  failOnExceed?: boolean;
}

export function bundleBudget(opts: Options = {}): Plugin {
  const maxKB = opts.maxKBGzip ?? 180;
  const maxBytes = maxKB * 1024;
  const fail = opts.failOnExceed !== false;

  let outDir = 'dist';

  return {
    name: 'fxk-bundle-budget',
    apply: 'build',
    configResolved(cfg) {
      outDir = cfg.build?.outDir ?? 'dist';
    },

    generateBundle(_opts: NormalizedOutputOptions, bundle: OutputBundle) {
      const entryChunks = Object.values(bundle).filter(
        (c): c is OutputChunk => c.type === 'chunk' && c.isEntry,
      );
      if (!entryChunks.length) {
        this.warn?.('[bundle-budget] no entry chunk found — skipping check');
        return;
      }

      // Rollup/Vite virtual modules that appear in EVERY chunk and must be excluded
      // from the reachable set and chunk-matching to avoid false positives.
      const isSharedHelper = (id: string) =>
        id.startsWith('\0') ||              // Rollup virtual modules (\0xxx)
        id.includes('vite/preload-helper') || // Vite dynamic import helper
        id.includes('commonjsHelpers') ||     // Rollup CJS shim (shared by all CJS pkgs)
        id.includes('plugin-commonjs:') ||    // Rollup CJS plugin internals
        id === 'commonjsHelpers.js';

      // ── Step 1: collect all synchronously-reachable module IDs ──
      // Uses the Rollup module graph via getModuleInfo(), which reflects
      // the ORIGINAL import graph (before chunk splitting), so it won't
      // include Vite's preload helper references for dynamic chunks.
      // Shared helpers (commonjsHelpers, vite/preload-helper) are excluded
      // because they appear in the moduleIds of EVERY chunk (lazy or not).
      const reachableModIds = new Set<string>();
      const importedByMod = new Map<string, string>(); // dep → importer
      const modQueue: string[] = entryChunks
        .flatMap(c => c.moduleIds ?? [])
        .filter(m => !isSharedHelper(m));

      while (modQueue.length) {
        const modId = modQueue.pop()!;
        if (reachableModIds.has(modId)) continue;
        reachableModIds.add(modId);

        const info = this.getModuleInfo?.(modId);
        if (!info) continue;
        for (const dep of (info.importedIds ?? [])) {
          if (!isSharedHelper(dep) && !reachableModIds.has(dep)) {
            importedByMod.set(dep, modId);
            modQueue.push(dep);
          }
        }
      }

      // ── Step 2: map reachable modules back to output chunks ──
      // A chunk is "synchronous" only if it has at least one NON-helper
      // module in the reachable set. This prevents vite/preload-helper
      // from making lazy chunks appear synchronous.
      const chunks = Object.values(bundle).filter(
        (c): c is OutputChunk => c.type === 'chunk',
      );
      const syncChunks = new Set<OutputChunk>();
      for (const chunk of chunks) {
        const realMods = (chunk.moduleIds ?? []).filter(m => !isSharedHelper(m));
        const hasReachable = realMods.some(m => reachableModIds.has(m));
        if (hasReachable) syncChunks.add(chunk);
      }

      // ── Step 3: gzip and sum ──
      const fmt = (n: number) => `${(n / 1024).toFixed(1)} KB`;
      const rows: { file: string; gzip: number }[] = [];
      let total = 0;

      for (const chunk of syncChunks) {
        const src = Buffer.from(chunk.code, 'utf8');
        const gz = gzipSync(src).byteLength;
        rows.push({ file: chunk.fileName, gzip: gz });
        total += gz;
      }

      rows.sort((a, b) => b.gzip - a.gzip);

      // eslint-disable-next-line no-console
      console.log('\n[bundle-budget] synchronous initial payload (gzip):');
      for (const r of rows) {
        // eslint-disable-next-line no-console
        console.log(`  ${fmt(r.gzip).padStart(9)}  ${r.file}`);
      }
      // eslint-disable-next-line no-console
      console.log(`  ─────────────────`);
      // eslint-disable-next-line no-console
      console.log(`  ${fmt(total).padStart(9)}  TOTAL  (budget: ${maxKB} KB)`);

      if (total > maxBytes) {
        const msg =
          `[bundle-budget] Synchronous JS payload ${fmt(total)} exceeds budget of ${maxKB} KB ` +
          `(over by ${fmt(total - maxBytes)}). Move heavy imports behind React.lazy() or ` +
          `audit eager imports of three / @react-three / postprocessing in the public route.`;
        if (fail) {
          this.error(msg);
        } else {
          this.warn?.(msg);
        }
      } else {
        // eslint-disable-next-line no-console
        console.log(`[bundle-budget] ✓ within budget (${fmt(maxBytes - total)} headroom)\n`);
      }
    },
  };
}

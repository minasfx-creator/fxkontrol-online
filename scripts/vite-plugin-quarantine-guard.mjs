/**
 * vite-plugin-quarantine-guard
 *
 * BUILD GUARD (Fase 3 — Validação de Bancada).
 *
 * A pasta `src/_quarantine/safety/` guarda os intertravamentos de segurança
 * neutralizados durante o "Modo Testes". Um binário de PRODUÇÃO jamais pode
 * ser gerado com esses guardrails desligados.
 *
 * Este plugin FALHA o build sumariamente quando `mode === 'production'`
 * (ou `NODE_ENV=production`) e:
 *   1. o diretório de quarentena existe no repositório; ou
 *   2. qualquer módulo do grafo de build referencia `_quarantine`.
 *
 * Em desenvolvimento o plugin apenas emite um aviso — nunca bloqueia.
 */

import fs from 'node:fs';
import path from 'node:path';

const QUARANTINE_DIRS = ['src/_quarantine', '_quarantine'];
const REFERENCE_RE = /_quarantine/;

export function quarantineGuard(options = {}) {
  const root = options.root ?? process.cwd();
  let enforcing = false;
  const offenders = new Set();

  return {
    name: 'fxk:quarantine-guard',
    apply: 'build',

    configResolved(config) {
      enforcing =
        config.mode === 'production' || process.env.NODE_ENV === 'production';
    },

    buildStart() {
      const existing = QUARANTINE_DIRS.filter((rel) =>
        fs.existsSync(path.resolve(root, rel)),
      );
      if (!existing.length) return;

      const msg =
        `[quarantine-guard] Diretório de quarentena de segurança presente: ${existing.join(', ')}. ` +
        `Builds de produção não podem conter os intertravamentos neutralizados.`;

      if (enforcing) this.error(msg);
      else this.warn(msg + ' (permitido fora de produção)');
    },

    transform(code, id) {
      if (!enforcing) return null;
      if (id.includes('node_modules')) return null;
      if (id.includes('vite-plugin-quarantine-guard')) return null;
      if (REFERENCE_RE.test(id) || REFERENCE_RE.test(code)) {
        offenders.add(path.relative(root, id.split('?')[0]));
      }
      return null;
    },

    buildEnd() {
      if (!enforcing || offenders.size === 0) return;
      this.error(
        `[quarantine-guard] Referência a "_quarantine" no bundle de produção:\n` +
          [...offenders].map((f) => `  - ${f}`).join('\n'),
      );
    },
  };
}

export default quarantineGuard;

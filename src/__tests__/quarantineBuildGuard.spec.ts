import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { quarantineGuard } from '../../scripts/vite-plugin-quarantine-guard.mjs';

type Ctx = { error: (m: string) => never; warn: (m: string) => void };

function makeCtx() {
  const warns: string[] = [];
  const errors: string[] = [];
  const ctx = {
    error: (m: string) => {
      errors.push(m);
      throw new Error(m);
    },
    warn: (m: string) => warns.push(m),
  };
  return { ctx, warns, errors };
}

const tmpRoots: string[] = [];
function tmpRootWithQuarantine() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fxk-guard-'));
  fs.mkdirSync(path.join(root, 'src/_quarantine/safety'), { recursive: true });
  tmpRoots.push(root);
  return root;
}

afterEach(() => {
  while (tmpRoots.length) fs.rmSync(tmpRoots.pop()!, { recursive: true, force: true });
});

describe('quarantine build guard', () => {
  it('falha o build de produção quando a quarentena existe', () => {
    const root = tmpRootWithQuarantine();
    const p = quarantineGuard({ root }) as unknown as Record<string, (...a: unknown[]) => void>;
    p.configResolved({ mode: 'production' });
    const { ctx } = makeCtx();
    expect(() => p.buildStart.call(ctx as unknown as Ctx)).toThrow(/quarentena/i);
  });

  it('apenas avisa fora de produção', () => {
    const root = tmpRootWithQuarantine();
    const p = quarantineGuard({ root }) as unknown as Record<string, (...a: unknown[]) => void>;
    p.configResolved({ mode: 'development' });
    const { ctx, warns } = makeCtx();
    expect(() => p.buildStart.call(ctx as unknown as Ctx)).not.toThrow();
    expect(warns[0]).toMatch(/quarentena/i);
  });

  it('falha quando um módulo referencia _quarantine em produção', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fxk-guard-'));
    tmpRoots.push(root);
    const p = quarantineGuard({ root }) as unknown as Record<string, (...a: unknown[]) => unknown>;
    p.configResolved({ mode: 'production' });
    const { ctx } = makeCtx();
    expect(() => p.buildStart.call(ctx as unknown as Ctx)).not.toThrow();
    p.transform.call(ctx as unknown as Ctx, 'import x from "./_quarantine/safety"', `${root}/src/a.ts`);
    expect(() => p.buildEnd.call(ctx as unknown as Ctx)).toThrow(/_quarantine/);
  });

  it('build limpo de produção passa', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fxk-guard-'));
    tmpRoots.push(root);
    const p = quarantineGuard({ root }) as unknown as Record<string, (...a: unknown[]) => unknown>;
    p.configResolved({ mode: 'production' });
    const { ctx } = makeCtx();
    p.buildStart.call(ctx as unknown as Ctx);
    p.transform.call(ctx as unknown as Ctx, 'export const ok = 1;', `${root}/src/a.ts`);
    expect(() => p.buildEnd.call(ctx as unknown as Ctx)).not.toThrow();
  });
});

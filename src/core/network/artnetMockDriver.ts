/**
 * ─── Art-Net Mock Driver (estrito) ──────────────────────────────────
 *
 * O firmware `fxk32q_artnet.{h,cpp}` ainda NÃO está acoplado ao build.
 * Sem um driver explícito, qualquer roteamento para Art-Net no FieldBus
 * resultaria em timeout não tratado — travando a fila do CommandBus.
 *
 * Este driver é ESTRITO e HONESTO:
 *   - nunca finge sucesso;
 *   - nunca lança exceção;
 *   - nunca bloqueia (resposta síncrona, custo O(1));
 *   - devolve sempre um código de falha tipado, auditável.
 *
 * Quando o firmware entrar, basta registrar um driver real via
 * `setArtNetDriver(...)` — nenhuma outra camada muda.
 */

export type ArtNetFailureCode =
  | 'ARTNET_FIRMWARE_PENDING'
  | 'ARTNET_LINK_DOWN'
  | 'ARTNET_INVALID_FRAME';

export interface ArtNetSendResult {
  ok: boolean;
  code?: ArtNetFailureCode;
  reason?: string;
  at: number;
}

export interface ArtNetDriver {
  readonly id: string;
  isAvailable(): boolean;
  send(universe: number, data: Uint8Array | number[]): ArtNetSendResult;
}

export const ARTNET_FIRMWARE_PENDING_REASON =
  'Driver Art-Net indisponível: firmware fxk32q_artnet não acoplado ao build (Fase 3 pendente).';

/** Driver padrão — recusa graciosamente todo tráfego. */
export class ArtNetMockDriver implements ArtNetDriver {
  readonly id = 'artnet-mock';
  private _rejected = 0;
  private _lastResult: ArtNetSendResult | null = null;

  isAvailable(): boolean {
    return false;
  }

  send(universe: number, data: Uint8Array | number[]): ArtNetSendResult {
    const at = Date.now();

    // Validação estrita mesmo em modo mock: erro de frame é erro de frame.
    if (!Number.isInteger(universe) || universe < 0 || universe > 32767) {
      this._rejected++;
      return (this._lastResult = {
        ok: false,
        code: 'ARTNET_INVALID_FRAME',
        reason: `Universo Art-Net inválido: ${String(universe)}`,
        at,
      });
    }
    if (!data || data.length === 0 || data.length > 512) {
      this._rejected++;
      return (this._lastResult = {
        ok: false,
        code: 'ARTNET_INVALID_FRAME',
        reason: `Payload Art-Net inválido: ${data ? data.length : 0} canais (esperado 1..512)`,
        at,
      });
    }

    this._rejected++;
    return (this._lastResult = {
      ok: false,
      code: 'ARTNET_FIRMWARE_PENDING',
      reason: ARTNET_FIRMWARE_PENDING_REASON,
      at,
    });
  }

  getRejectedCount(): number {
    return this._rejected;
  }
  getLastResult(): ArtNetSendResult | null {
    return this._lastResult ? { ...this._lastResult } : null;
  }
  reset(): void {
    this._rejected = 0;
    this._lastResult = null;
  }
}

export const artNetMockDriver = new ArtNetMockDriver();

let activeDriver: ArtNetDriver = artNetMockDriver;

/** Substitui o driver ativo (usado quando o firmware real for acoplado). */
export function setArtNetDriver(driver: ArtNetDriver | null): void {
  activeDriver = driver ?? artNetMockDriver;
}

export function getArtNetDriver(): ArtNetDriver {
  return activeDriver;
}

export function isArtNetAvailable(): boolean {
  try {
    return activeDriver.isAvailable();
  } catch {
    return false;
  }
}

/**
 * Envio protegido — NUNCA lança, NUNCA pendura a fila.
 * Um driver de terceiros que exploda vira falha tipada aqui.
 */
export function sendArtNet(
  universe: number,
  data: Uint8Array | number[],
): ArtNetSendResult {
  try {
    if (!activeDriver.isAvailable()) {
      return {
        ok: false,
        code: 'ARTNET_LINK_DOWN',
        reason:
          activeDriver === artNetMockDriver
            ? ARTNET_FIRMWARE_PENDING_REASON
            : `Driver ${activeDriver.id} indisponível`,
        at: Date.now(),
      };
    }
    return activeDriver.send(universe, data);
  } catch (err) {
    return {
      ok: false,
      code: 'ARTNET_LINK_DOWN',
      reason: `Driver Art-Net lançou exceção: ${err instanceof Error ? err.message : String(err)}`,
      at: Date.now(),
    };
  }
}

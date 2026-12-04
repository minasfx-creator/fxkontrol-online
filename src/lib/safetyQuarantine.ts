/**
 * safetyQuarantine — leitura canônica do estado de quarentena de segurança.
 *
 * Enquanto a Fase 3 (validação de bancada) não for concluída, a plataforma
 * opera em MODO DE SIMULAÇÃO / QUARENTENA: o disparo físico permanece
 * bloqueado. Este módulo é somente leitura para a UI — ele NUNCA arma,
 * dispara ou altera o workMode.
 *
 * Desativação (após Fase 3):
 *   - global: `window.__FXK_SAFETY_QUARANTINE__ = false`
 *   - persistente: localStorage `fxk.safety.quarantine` = "off"
 */

const STORAGE_KEY = 'fxk.safety.quarantine';

declare global {
  interface Window {
    __FXK_SAFETY_QUARANTINE__?: boolean;
  }
}

/**
 * Autorização por conta (backend `operator_authorizations`). Definida pelo
 * hook `useRealFireAuthorization`. Fail-safe: default `false`.
 */
let _accountAuthorized = false;

/** Somente o hook de autorização deve chamar isto. */
export function setRealFireAuthorization(authorized: boolean): void {
  _accountAuthorized = authorized;
}

export function isRealFireAuthorizedAccount(): boolean {
  return _accountAuthorized;
}

export function isSafetyQuarantineActive(): boolean {
  if (typeof window === 'undefined') return true;
  if (_accountAuthorized) return false;
  if (typeof window.__FXK_SAFETY_QUARANTINE__ === 'boolean') {
    return window.__FXK_SAFETY_QUARANTINE__;
  }
  try {
    return localStorage.getItem(STORAGE_KEY) !== 'off';
  } catch {
    return true;
  }
}

export const SAFETY_QUARANTINE_MESSAGE =
  'MODO DE SIMULAÇÃO / QUARENTENA ATIVA — DISPARO FÍSICO BLOQUEADO';

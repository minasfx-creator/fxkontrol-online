/**
 * Type shims for legacy modules that aren't installed.
 * Additive — these only affect the type checker, not runtime.
 */

declare module '@lovable.dev/cloud-auth-js' {
  export function createLovableAuth(): {
    signInWithOAuth: (
      provider: string,
      opts?: { redirect_uri?: string; extraParams?: Record<string, string> },
    ) => Promise<{
      redirected?: boolean;
      error?: unknown;
      tokens?: { access_token: string; refresh_token: string };
    }>;
  };
}

// Pre-existing global jsPDF reference in joiPdfExport — avoids modifying that file.
declare type jsPDF = import('jspdf').jsPDF;

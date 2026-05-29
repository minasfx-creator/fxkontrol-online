import { lazy, type ComponentType } from "react";

/**
 * lazyWithRetry — drop-in para React.lazy que sobrevive a stale chunks.
 * 1ª falha: aguarda 400ms e tenta novamente (com cache-bust de query).
 * 2ª falha: aciona hard-reload (mesma rota com __fxk_cb).
 */
export function lazyWithRetry<T extends ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
): React.LazyExoticComponent<T> {
  return lazy(async () => {
    try {
      return await factory();
    } catch (err) {
      // Segunda tentativa após pequeno atraso
      await new Promise((r) => setTimeout(r, 400));
      try {
        return await factory();
      } catch (err2) {
        // Stale chunk — hard reload (guard em sessionStorage evita loop)
        if (typeof window !== "undefined" && !sessionStorage.getItem("__fxk_chunk_reload")) {
          sessionStorage.setItem("__fxk_chunk_reload", "1");
          const url = new URL(window.location.href);
          url.searchParams.set("__fxk_cb", Date.now().toString(36));
          window.location.replace(url.toString());
        }
        throw err2;
      }
    }
  });
}

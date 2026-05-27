import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

// Web Vitals — deferred to idle so it never competes with LCP
const bootWebVitals = () => {
  import("@/lib/webVitals").then(m => m.initWebVitals()).catch(() => {});
};
if (typeof requestIdleCallback === "function") {
  requestIdleCallback(bootWebVitals, { timeout: 4000 });
} else {
  setTimeout(bootWebVitals, 2500);
}


createRoot(document.getElementById("root")!).render(<App />);

// ── Dynamic chunk-load recovery ──
// Triggers a hard reload (with cache-bust + SW/cache flush) when the browser
// can't load a JS chunk referenced by the current HTML. Common after a redeploy
// because Vite's hashed filenames no longer exist on the CDN.
const CHUNK_ERROR_RE =
  /Importing a module script failed|Failed to fetch dynamically imported module|error loading dynamically imported module|Unable to preload CSS|ChunkLoadError|Loading chunk [\d]+ failed|Loading CSS chunk [\d]+ failed/i;
const isChunkLoadMessage = (msg: string) => CHUNK_ERROR_RE.test(msg || "");
const isChunkAsset = (url: string) =>
  /\/assets\/.*\.(?:m?js|css)(?:\?|$)/i.test(url || "") ||
  /\.vite\/deps\//i.test(url || "");

const hardReloadCacheBust = () => {
  const url = new URL(window.location.href);
  url.searchParams.set("__fxk_cb", Date.now().toString(36));
  window.location.replace(url.toString());
};
const recoverFromStaleChunk = async () => {
  if (sessionStorage.getItem("__fxk_chunk_reload")) return;
  sessionStorage.setItem("__fxk_chunk_reload", "1");
  try {
    if ("serviceWorker" in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    }
    if (typeof caches !== "undefined") {
      const names = await caches.keys();
      await Promise.all(names.map((n) => caches.delete(n)));
    }
  } catch {
    /* ignore */
  } finally {
    hardReloadCacheBust();
  }
};

// 1) Window error events — message-based detection.
window.addEventListener("error", (e) => {
  if (isChunkLoadMessage(e.message)) recoverFromStaleChunk();
});
// 2) Unhandled promise rejections (most dynamic import() failures land here).
window.addEventListener("unhandledrejection", (e) => {
  const reason: any = e.reason;
  const msg = (reason && (reason.message || String(reason))) || "";
  if (isChunkLoadMessage(msg) || reason?.name === "ChunkLoadError") {
    recoverFromStaleChunk();
  }
});
// 3) Capture-phase listener catches <script>/<link> load failures that don't
//    bubble to the window error handler (Safari, some Chromium versions).
window.addEventListener(
  "error",
  (e) => {
    const target = e.target as (HTMLScriptElement | HTMLLinkElement | null);
    if (!target || target === (window as any)) return;
    const src =
      (target as HTMLScriptElement).src ||
      (target as HTMLLinkElement).href ||
      "";
    if (src && isChunkAsset(src)) recoverFromStaleChunk();
  },
  true,
);

// Clear the guard after a stable window so future deploys can recover again.
setTimeout(() => sessionStorage.removeItem("__fxk_chunk_reload"), 30_000);



// Dismiss splash screen after React mounts — use idle callback to let browser paint first
const dismissSplash = () => (window as any).__splashDone?.();
if (typeof requestIdleCallback === 'function') {
  requestIdleCallback(dismissSplash, { timeout: 1500 });
} else {
  setTimeout(dismissSplash, 100);
}

// ── PWA Service Worker Registration ──
// Only register in production and NOT inside iframes/preview hosts
const isInIframe = (() => {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
})();

const isPreviewHost =
  window.location.hostname.includes("id-preview--") ||
  window.location.hostname.includes("lovableproject.com");

// Service workers are not supported on file:// (Electron). Skip registration
// and unregister any stale ones to avoid unexpected caching behavior.
const isElectron = !!(window as any).electronBridge;

if (isPreviewHost || isInIframe || isElectron) {
  // Unregister any stale service workers in preview/iframe contexts
  navigator.serviceWorker?.getRegistrations().then((registrations) => {
    registrations.forEach((r) => r.unregister());
  });
} else {
  // Production: register PWA service worker
  import("virtual:pwa-register").then(({ registerSW }) => {
    registerSW({ immediate: true });
  }).catch(() => {
    // PWA module not available — silently skip
  });
}

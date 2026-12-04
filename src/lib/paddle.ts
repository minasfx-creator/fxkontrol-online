import { supabase } from '@/integrations/supabase/client';

const clientToken = import.meta.env.VITE_PAYMENTS_CLIENT_TOKEN as string | undefined;

declare global {
  interface Window {
    Paddle: any;
  }
}

export function getPaddleEnvironment(): 'sandbox' | 'live' {
  return clientToken?.startsWith('test_') ? 'sandbox' : 'live';
}

let paddleInitialized = false;
let paddleInitPromise: Promise<void> | null = null;

export async function initializePaddle(): Promise<void> {
  if (paddleInitialized) return;
  if (paddleInitPromise) return paddleInitPromise;
  if (!clientToken) throw new Error('VITE_PAYMENTS_CLIENT_TOKEN is not set');

  paddleInitPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-paddle-sdk]');
    const attach = () => {
      try {
        const paddleJsEnvironment = getPaddleEnvironment() === 'sandbox' ? 'sandbox' : 'production';
        window.Paddle.Environment.set(paddleJsEnvironment);
        window.Paddle.Initialize({ token: clientToken });
        paddleInitialized = true;
        resolve();
      } catch (e) {
        reject(e);
      }
    };
    if (existing && window.Paddle) return attach();
    if (existing) {
      existing.addEventListener('load', attach, { once: true });
      existing.addEventListener('error', () => reject(new Error('Paddle SDK failed to load')), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://cdn.paddle.com/paddle/v2/paddle.js';
    script.dataset.paddleSdk = '1';
    script.onload = attach;
    script.onerror = () => reject(new Error('Paddle SDK failed to load'));
    document.head.appendChild(script);
  });
  return paddleInitPromise;
}

const priceCache = new Map<string, string>();

export class PriceUnavailableError extends Error {
  constructor(public priceId: string, public environment: 'sandbox' | 'live') {
    super(`Price unavailable: ${priceId} (${environment})`);
    this.name = 'PriceUnavailableError';
  }
}

export async function getPaddlePriceId(priceId: string): Promise<string> {
  const environment = getPaddleEnvironment();
  const cacheKey = `${environment}:${priceId}`;
  const cached = priceCache.get(cacheKey);
  if (cached) return cached;
  const { data, error } = await supabase.functions.invoke('get-paddle-price', {
    body: { priceId, environment },
  });
  if (error || !data?.paddleId) {
    throw new PriceUnavailableError(priceId, environment);
  }
  priceCache.set(cacheKey, data.paddleId);
  return data.paddleId;
}


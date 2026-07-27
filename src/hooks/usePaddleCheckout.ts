import { useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { initializePaddle, getPaddlePriceId } from '@/lib/paddle';
import { toast } from 'sonner';

export function usePaddleCheckout() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);

  const openCheckout = async (options: {
    priceId: string;
    quantity?: number;
    successUrl?: string;
  }) => {
    if (!user) {
      toast.error('Faça login antes de assinar');
      return;
    }
    setLoading(true);
    try {
      await initializePaddle();
      const paddlePriceId = await getPaddlePriceId(options.priceId);
      window.Paddle.Checkout.open({
        items: [{ priceId: paddlePriceId, quantity: options.quantity ?? 1 }],
        customer: user.email ? { email: user.email } : undefined,
        customData: { userId: user.id },
        settings: {
          displayMode: 'overlay',
          successUrl: options.successUrl || `${window.location.origin}/billing?checkout=success`,
          allowLogout: false,
          variant: 'one-page',
        },
      });
    } catch (e) {
      console.error('Paddle checkout error', e);
      toast.error('Não foi possível abrir o checkout. Tente novamente.');
    } finally {
      setLoading(false);
    }
  };

  return { openCheckout, loading };
}

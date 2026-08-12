import { Crown, Zap, Building2 } from 'lucide-react';

export type PlanCard = {
  key: string;
  priceId: string;
  name: string;
  price: string;
  credits: string;
  icon: typeof Crown;
  features: string[];
  highlight?: boolean;
};

export const PLANS: PlanCard[] = [
  {
    key: 'starter', priceId: 'starter_monthly', name: 'Starter', price: 'US$ 19,90', credits: '500 créditos IA/mês', icon: Crown,
    features: [
      'Editor 3D e simulação completos',
      '500 créditos IA/mês (Joi, SwarmGPT, AI Show Builder)',
      'Disparo real: Offline Fire, FXK16, Showven, Art-Net, FireOne',
      'FXK Relay Bridge · USB · BLE · Serial',
      '14 dias grátis',
    ],
  },
  {
    key: 'pro', priceId: 'pro_monthly', name: 'Pro', price: 'US$ 49,90', credits: '1.500 créditos IA/mês', icon: Zap, highlight: true,
    features: [
      'Tudo do Starter',
      '1.500 créditos IA/mês (3× o Starter)',
      'Prioridade em fila IA',
      'Coreografias avançadas (Grok, dossiê técnico)',
      'Suporte prioritário',
    ],
  },
  {
    key: 'business', priceId: 'business_monthly', name: 'Business', price: 'US$ 149,90', credits: '5.000 créditos IA/mês', icon: Building2,
    features: [
      'Tudo do Pro',
      '5.000 créditos IA/mês',
      'SSO e gestão de equipe',
      'Suporte dedicado por WhatsApp',
      'Contratos e NDA sob demanda',
    ],
  },
];

export type PackCard = { priceId: string; credits: number; price: string; per: string };

export const PACKS: PackCard[] = [
  { priceId: 'credits_500', credits: 500, price: 'US$ 19,90', per: 'US$ 0,040 / crédito' },
  { priceId: 'credits_1500', credits: 1500, price: 'US$ 49,90', per: 'US$ 0,033 / crédito' },
  { priceId: 'credits_5000', credits: 5000, price: 'US$ 149,90', per: 'US$ 0,030 / crédito' },
];

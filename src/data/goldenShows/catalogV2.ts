/**
 * Golden Shows v2 catalog — 5 new demo seeds for the Strategic Command Hub.
 *
 * Each seed is self-contained metadata used by /strategy to display, price and
 * (later) export a ZIP bundle. NO command execution here — pure data.
 *
 * ClaimBadge policy: `pilot` for shows validated in supervised field tests,
 * `marketing_hypothesis` for concept-level bundles awaiting real-world proof.
 */

export type GoldenShowClaim = 'validated' | 'pilot' | 'marketing_hypothesis';

export interface GoldenShowModuleSpec {
  kind: 'fxk16' | 'fxk32q' | 'fireone' | 'sparkular' | 'drone-swarm';
  count: number;
  notes?: string;
}

export interface GoldenShowSeed {
  id: string;
  title: string;
  nicho: string;
  durationSec: number;
  modules: GoldenShowModuleSpec[];
  maxCaliberInch: number;
  claim: GoldenShowClaim;
  audienceProfile: 'urban-large' | 'indoor' | 'private' | 'corporate' | 'hybrid';
  regulatory: string[];
  summary: string;
}

export const GOLDEN_SHOWS_V2: GoldenShowSeed[] = [
  {
    id: 'reveillon-copacabana-90s',
    title: 'Réveillon Copacabana — 90s',
    nicho: 'Praça urbana grande porte com balsa marítima',
    durationSec: 90,
    modules: [{ kind: 'fxk16', count: 6, notes: '2 balsas × 3 módulos' }],
    maxCaliberInch: 6,
    claim: 'pilot',
    audienceProfile: 'urban-large',
    regulatory: ['CBMESP IT-30', 'NFPA 1123 fallout ≥ 210m'],
    summary:
      'Show sincronizado a batidas de 128 BPM com camadas de peonias 3-6", cometas de baixa altitude e chuva final tipo cachoeira.',
  },
  {
    id: 'estadio-indoor-nfpa1126',
    title: 'Estádio Indoor — NFPA 1126',
    nicho: 'Arena coberta com proximidade extrema de público',
    durationSec: 45,
    modules: [{ kind: 'fxk16', count: 2, notes: 'Somente ≤3", zero shell aéreo' }],
    maxCaliberInch: 3,
    claim: 'pilot',
    audienceProfile: 'indoor',
    regulatory: ['NFPA 1126 indoor proximate', 'ANVISA fumaça controlada'],
    summary:
      'Efeitos indoor certificáveis: mines curtas, cometas verticais 8m e fluxo constante de sparkular sob teto.',
  },
  {
    id: 'drone-fireworks-hybrid',
    title: 'Híbrido Drones + Pyro — 120s',
    nicho: 'Enxame de drones sincronizado com pyro leve',
    durationSec: 120,
    modules: [
      { kind: 'fxk16', count: 4 },
      { kind: 'drone-swarm', count: 200, notes: 'Skybrush ZIP com validação FAA Part 107' },
    ],
    maxCaliberInch: 4,
    claim: 'marketing_hypothesis',
    audienceProfile: 'hybrid',
    regulatory: ['FAA Part 107', 'ANAC RBAC-E 94'],
    summary:
      'Logo corporativo desenhado por 200 drones seguido de 3 ondas de peonias sincronizadas ao clímax musical.',
  },
  {
    id: 'wedding-boutique-indoor',
    title: 'Casamento Boutique Indoor',
    nicho: 'Cerimônia privada com cold-spark',
    durationSec: 60,
    modules: [
      { kind: 'fxk16', count: 2 },
      { kind: 'sparkular', count: 8, notes: 'CubeMesh/Tuya, 200-800ms latency — só cold-spark' },
    ],
    maxCaliberInch: 1,
    claim: 'pilot',
    audienceProfile: 'private',
    regulatory: ['NFPA 1126 proximate', 'Cold-spark <200°C'],
    summary:
      'Corredor de cold-spark durante entrada dos noivos + confetti alto ao trocar as alianças.',
  },
  {
    id: 'corporate-launch-outdoor',
    title: 'Lançamento Corporativo Outdoor',
    nicho: 'Lançamento comercial sincronizado a trilha musical',
    durationSec: 75,
    modules: [{ kind: 'fxk16', count: 3 }],
    maxCaliberInch: 4,
    claim: 'pilot',
    audienceProfile: 'corporate',
    regulatory: ['CBMESP IT-30', 'Alvará municipal ruído'],
    summary:
      'Abertura com mines em leque para revelar logo em holograma, seguido de duas ondas cromáticas casadas com a trilha.',
  },
];

export function listGoldenShowsV2(): ReadonlyArray<GoldenShowSeed> {
  return GOLDEN_SHOWS_V2;
}

export function getGoldenShowV2(id: string): GoldenShowSeed | undefined {
  return GOLDEN_SHOWS_V2.find((s) => s.id === id);
}

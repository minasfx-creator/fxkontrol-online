/**
 * Show Template System
 * Save and load reusable show templates with formation sequences, effects, and scene settings.
 */

import type { DroneFormation } from '@/types/projectTypes';
import type { SceneSettings } from '@/store/useSceneStore';

export interface ShowTemplate {
  id: string;
  name: string;
  description: string;
  category: TemplateCategory;
  thumbnail?: string;
  createdAt: string;
  duration: number;
  droneCount: number;
  formationCount: number;
  formations: DroneFormation[];
  sceneSettings?: Partial<SceneSettings>;
  tags: string[];
}

export type TemplateCategory = 'countdown' | 'celebration' | 'logo' | 'abstract' | 'patriotic' | 'holiday' | 'sports' | 'custom';

export const TEMPLATE_CATEGORIES: Record<TemplateCategory, { label: string; emoji: string }> = {
  countdown: { label: 'Countdown', emoji: '⏱️' },
  celebration: { label: 'Celebration', emoji: '🎉' },
  logo: { label: 'Logo / Brand', emoji: '🏷️' },
  abstract: { label: 'Abstract Art', emoji: '🎨' },
  patriotic: { label: 'Patriotic', emoji: '🏳️' },
  holiday: { label: 'Holiday', emoji: '🎄' },
  sports: { label: 'Sports', emoji: '⚽' },
  custom: { label: 'Custom', emoji: '✏️' },
};

const STORAGE_KEY = 'pyro-show-templates';

export function saveTemplate(template: Omit<ShowTemplate, 'id' | 'createdAt'>): ShowTemplate {
  const full: ShowTemplate = {
    ...template,
    id: `tmpl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt: new Date().toISOString(),
  };

  const existing = loadTemplates();
  existing.push(full);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(existing));
  return full;
}

export function loadTemplates(): ShowTemplate[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function deleteTemplate(id: string): void {
  const templates = loadTemplates().filter(t => t.id !== id);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(templates));
}

export function getTemplate(id: string): ShowTemplate | null {
  return loadTemplates().find(t => t.id === id) || null;
}

export function exportTemplateJSON(template: ShowTemplate): string {
  return JSON.stringify(template, null, 2);
}

export function importTemplateJSON(json: string): ShowTemplate | null {
  try {
    const parsed = JSON.parse(json);
    if (!parsed.name || !parsed.formations) return null;
    return saveTemplate({
      name: parsed.name + ' (Imported)',
      description: parsed.description || '',
      category: parsed.category || 'custom',
      duration: parsed.duration || 0,
      droneCount: parsed.droneCount || 0,
      formationCount: parsed.formationCount || 0,
      formations: parsed.formations || [],
      sceneSettings: parsed.sceneSettings,
      tags: parsed.tags || [],
    });
  } catch {
    return null;
  }
}

// Built-in starter templates
export const BUILTIN_TEMPLATES: Omit<ShowTemplate, 'id' | 'createdAt'>[] = [
  {
    name: 'Countdown 5-4-3-2-1',
    description: 'Classic countdown sequence with number formations',
    category: 'countdown',
    duration: 30,
    droneCount: 200,
    formationCount: 6,
    formations: [],
    tags: ['countdown', 'numbers', 'new-year'],
  },
  {
    name: 'Heart Pulse',
    description: 'Heart shape with pulsing color animation',
    category: 'celebration',
    duration: 20,
    droneCount: 150,
    formationCount: 3,
    formations: [],
    tags: ['heart', 'love', 'valentine'],
  },
  {
    name: 'Spiral Galaxy',
    description: 'Expanding spiral with color gradient',
    category: 'abstract',
    duration: 25,
    droneCount: 300,
    formationCount: 4,
    formations: [],
    tags: ['spiral', 'galaxy', 'abstract'],
  },
  {
    name: 'Firework Burst',
    description: 'Drones mimic a firework burst expanding outward',
    category: 'celebration',
    duration: 15,
    droneCount: 250,
    formationCount: 3,
    formations: [],
    tags: ['firework', 'burst', 'celebration'],
  },
  {
    name: 'Niagara Blue & Gold',
    description: 'Alternating UE5 Niagara-inspired blue peony and gold kamuro shells with staggered timing',
    category: 'celebration',
    duration: 40,
    droneCount: 0,
    formationCount: 0,
    formations: [],
    tags: ['niagara', 'unreal', 'blue', 'gold', 'kamuro', 'peony'],
  },
  {
    name: 'Niagara RGB Finale',
    description: 'Grand finale using all three Niagara colors: blue, gold, and pink multi-break crescendo',
    category: 'celebration',
    duration: 60,
    droneCount: 0,
    formationCount: 0,
    formations: [],
    tags: ['niagara', 'unreal', 'finale', 'rgb', 'multi-break'],
  },
  // ── FXK NATIVE EXPORTS (2026-05-24) ──────────────────────────
  {
    name: 'Libertadores Final — Golden Show',
    description: 'Show FXK 90s: 64 posições (4×16 canais), 136 cues. Gerbs + fountains + 75mm chrysanthemum azul/ouro + peonies. Design validado FireOne 2.0.',
    category: 'sports',
    duration: 90,
    droneCount: 0,
    formationCount: 0,
    formations: [],
    tags: ['libertadores', 'stadium', 'fxk-export', 'maracana', 'conmebol', 'copa', '75mm'],
  },
  {
    name: 'Maracanã — Hino Nacional',
    description: 'Show FXK 60s sincronizado com Hino Nacional: 32 posições, 40 cues. Gerbs nas estrofes + peonies verde/ouro no refrão + mines no fechamento.',
    category: 'patriotic',
    duration: 60,
    droneCount: 0,
    formationCount: 0,
    formations: [],
    tags: ['maracana', 'hino', 'brasil', 'fxk-export', 'stadium', 'patriotic'],
  },
  // ── VENUE TEMPLATES FROM ZIP ARCHIVES ────────────────────────
  {
    name: 'Estadio Azteca — Championship',
    description: '10 posições: 8 no anel superior (50m) + 2 no campo central. Show de 8 min a 2.240m de altitude. Copa & Libertadores.',
    category: 'sports',
    duration: 480,
    droneCount: 0,
    formationCount: 0,
    formations: [],
    tags: ['azteca', 'mexico', 'stadium', 'championship', 'copa', 'sports', 'altitude'],
  },
  {
    name: 'Taj Mahal — Diwali Celebration',
    description: 'UNESCO heritage Diwali show: 8 posições no jardim Charbagh + 4 flancos + 4 minaretes (40m). Paleta dourada, reflexo no canal.',
    category: 'holiday',
    duration: 600,
    droneCount: 0,
    formationCount: 0,
    formations: [],
    tags: ['taj-mahal', 'india', 'diwali', 'heritage', 'mughal', 'garden', 'golden'],
  },
  {
    name: 'Busan Gwangan Bridge — Korean NYE',
    description: '20 posições na Diamond Bridge (7.4km) + 8 balsas. K-pop precision timing para 1M+ de público na praia.',
    category: 'countdown',
    duration: 600,
    droneCount: 0,
    formationCount: 0,
    formations: [],
    tags: ['busan', 'korea', 'gwangan', 'bridge', 'nye', 'kpop', 'diamond-bridge'],
  },
  {
    name: 'Sydney 2018 Countdown (Authentic VSC)',
    description: 'Show real do VSDCreator: 29 posições autênticas na Sydney Harbour Bridge, StrobePot vermelho, display "2018" em t=70.774s.',
    category: 'countdown',
    duration: 130,
    droneCount: 0,
    formationCount: 0,
    formations: [],
    tags: ['sydney', 'bridge', 'countdown', 'authentic', 'vsc', 'vsdcreator', '2018'],
  },
  // ── DRONE SHOW (VVIZ FORMAT) ──────────────────────────────────
  {
    name: 'Maestro Silhueta 300 — Máximo Impacto',
    description: '300 drones, 250s, 6 cenas: decolagem dramática → regência épica → conflito → caos → clímax → finale agressivo. Altura 82m. Blood Red/Gold/Purple.',
    category: 'abstract',
    duration: 250,
    droneCount: 300,
    formationCount: 6,
    formations: [],
    tags: ['drone', 'silhouette', 'maestro', 'vviz', '300-drones', 'epic', 'blood-red', 'gold'],
  },
  // ── BRAZILIAN VENUES (FDB/FIN — METADATA) ────────────────────
  {
    name: 'Amazon Fireworks — Demonstration V2.1',
    description: 'Demo library V2.1 da Amazon Fireworks: efeitos de referência para treinamento e apresentações comerciais. Calibres 3"-10".',
    category: 'celebration',
    duration: 0,
    droneCount: 0,
    formationCount: 0,
    formations: [],
    tags: ['amazon-fireworks', 'demo', 'library', 'reference', 'commercial'],
  },
  {
    name: 'Réveillon 2025 — Show Completo',
    description: 'Show de Réveillon 2025 completo com script Finale 3D. Sequência de NYE com shells de 3"-12", mines, comets e finais.',
    category: 'countdown',
    duration: 0,
    droneCount: 0,
    formationCount: 0,
    formations: [],
    tags: ['reveillon', '2025', 'nye', 'finale3d', 'brazil', 'countdown'],
  },
  {
    name: 'Itaguaí — Show Aquático',
    description: 'Show pirotécnico aquático na Baía de Sepetiba, Itaguaí RJ. Script Finale 3D com balsas posicionadas para reflexo na água.',
    category: 'celebration',
    duration: 0,
    droneCount: 0,
    formationCount: 0,
    formations: [],
    tags: ['itaguai', 'rio', 'aquatico', 'finale3d', 'brasil', 'balsa', 'sepetiba'],
  },
  {
    name: 'Maracanã — Show do Gramado',
    description: 'Show pirotécnico no gramado do Maracanã. Finale 3D script com posições no campo para eventos pré-jogo. 2 variantes de layout.',
    category: 'sports',
    duration: 0,
    droneCount: 0,
    formationCount: 0,
    formations: [],
    tags: ['maracana', 'gramado', 'campo', 'finale3d', 'brasil', 'pre-jogo', 'estadio'],
  },
  {
    name: 'Natal BH Shopping — Abertura de Temporada',
    description: 'Show de Natal no BH Shopping, Belo Horizonte MG. Script Finale 3D para evento de abertura da temporada natalina em shopping center.',
    category: 'holiday',
    duration: 0,
    droneCount: 0,
    formationCount: 0,
    formations: [],
    tags: ['natal', 'bh-shopping', 'belo-horizonte', 'finale3d', 'christmas', 'shopping'],
  },
  {
    name: 'Natal Saquarema — Praia da Sereia',
    description: 'Show de Natal na Praia Itaúna, Saquarema RJ. Script Finale 3D com balsas no mar e posições na orla para celebração natalina.',
    category: 'holiday',
    duration: 0,
    droneCount: 0,
    formationCount: 0,
    formations: [],
    tags: ['natal', 'saquarema', 'praia', 'finale3d', 'christmas', 'rio', 'orla', 'itauna'],
  },
];

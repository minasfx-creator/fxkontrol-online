/**
 * Joi Command Executor — Parses [JOI_CMD]{...}[/JOI_CMD] blocks from AI responses
 * and dispatches platform operations to useProjectStore.
 *
 * EXECUÇÃO LIVRE: Joi tem liberdade total no editor (design/simulação).
 * Zero gates de safety/readiness/operationalMode aqui — o editor é por contrato
 * uma zona de criação. Safety físico continua nos planos hardware/safety,
 * intocados (uiCommandGateway, SafetyStateMachine, FieldBus).
 *
 * Handlers de inspeção dev (inspect_*, run_verification, check_readiness,
 * inspect_hardware, inspect_exports, get_system_state, get_audit_log,
 * generate_mermaid) foram REMOVIDOS — Joi não é instrumento de desenvolvimento.
 */
import { useProjectStore } from '@/store/useProjectStore';
import { EFFECT_LIBRARY } from '@/data/effectLibrary';
import { findEffectById } from '@/data/effectsLibraries/resolveEffect';
import type { Effect } from '@/data/effectLibrary';
import { timelineEngine } from '@/core/engine/timelineEngine';
import { toast } from 'sonner';
import { showStyleManager } from '@/core/joi/ShowStyleManager';
import { supabase } from '@/integrations/supabase/client';
import {
  materializeLayout, mirrorPositions, resolvePalette, pickPaletteColor,
  planArcSchedule, snapToBeat, effectWindowDuration,
  type LayoutPreset, type PaletteName, type DramaticPhase,
} from '@/utils/joiChoreographyHelpers';

export interface JoiCommandResult {
  action: string;
  success: boolean;
  label: string;
  detail?: string;
}

interface JoiCommand {
  action: string;
  params: Record<string, any>;
}

const CMD_REGEX = /\[JOI_CMD\]([\s\S]*?)\[\/JOI_CMD\]/g;
const MAX_COMMANDS_PER_MSG = 50;

// ── Alias map for common terms → effectId ──
const EFFECT_ALIASES: Record<string, string> = {
  'chrysanthemum gold': 'mort-01',
  'chrysanthemum 3': 'mort-01',
  'gold chrysanthemum': 'mort-01',
  'willow gold': 'mort-02',
  'willow 4': 'mort-02',
  'brocade': 'mort-03',
  'brocade crown': 'mort-03',
  'coconut palm': 'mort-04',
  'palm 6': 'mort-04',
  'titanium shell': 'shell-01',
  'color shell': 'shell-02',
  'kamuro 5': 'shell-03',
  'crossette': 'shell-04',
  'horsetail': 'shell-05',
  'spider': 'shell-06',
  'ring shell': 'shell-07',
  'nishiki': 'shell-08',
  'nishiki kamuro': 'shell-08',
  'peony 8': 'shell-09',
  'chrysanthemum 10': 'shell-10',
  'willow 10': 'shell-11',
  'grand peony': 'shell-12',
  'kamuro 12': 'shell-13',
  'palm 8': 'shell-14',
  'heart': 'shell-15',
  'heart shell': 'shell-15',
  'dahlia': 'shell-17',
  'dahlia 6': 'shell-17',
  'strobe shell': 'shell-18',
  'multi-break': 'shell-19',
  'tourbillion': 'shell-20',
  'red peony': 'peon-01',
  'blue peony': 'peon-02',
  'green peony': 'peon-03',
  'purple dahlia': 'peon-04',
  'silver glitter': 'peon-05',
  'gold strobing': 'peon-06',
  'crackling stars': 'peon-07',
  'falling leaves': 'peon-08',
  'rising comet': 'comet-01',
  'comet': 'comet-01',
  'falling comet': 'comet-02',
  'silver mine': 'mine-01',
  'gold mine': 'mine-02',
  'crackling mine': 'mine-03',
  'color star mine': 'mine-04',
  'titanium mine': 'mine-05',
  'cold sparks': 'sfx-03',
  'silver spark': 'spark-01',
  'gold spark': 'spark-02',
  'silver waterfall': 'wf-01',
  'gold waterfall': 'wf-02',
  'waterfall curtain': 'wf-03',
};

/** Extract all [JOI_CMD] blocks from text */
export function parseJoiCommands(text: string): JoiCommand[] {
  const cmds: JoiCommand[] = [];
  let match: RegExpExecArray | null;
  const regex = new RegExp(CMD_REGEX.source, 'g');
  while ((match = regex.exec(text)) !== null && cmds.length < MAX_COMMANDS_PER_MSG) {
    try {
      const parsed = JSON.parse(match[1].trim());
      if (parsed.action && typeof parsed.action === 'string') {
        cmds.push({ action: parsed.action, params: parsed.params || {} });
      }
    } catch { /* skip malformed */ }
  }
  return cmds;
}

/** Strip [JOI_CMD] blocks from visible text */
export function stripJoiCommands(text: string): string {
  return text.replace(CMD_REGEX, '').trim();
}

/** Check if text contains any JOI_CMD blocks */
export function hasJoiCommands(text: string): boolean {
  return /\[JOI_CMD\]/.test(text);
}

/** 
 * Resolve an effect from effectId/effectName with multi-level fallback:
 * 1. Exact ID match
 * 2. Alias map lookup
 * 3. Name substring match
 * 4. Pattern + caliber extraction
 * 5. Keyword intersection
 * 6. Pattern-only fallback
 */
function resolveEffect(params: Record<string, any>): Effect | undefined {
  const searchTerm = params.effectId || params.effectName || '';
  if (!searchTerm) return undefined;

  // 1. Exact ID
  let effect = findEffectById(searchTerm);
  if (effect) return effect;

  const searchLower = searchTerm.toLowerCase().replace(/["""'']/g, '').trim();

  // 2. Alias map
  const aliasId = EFFECT_ALIASES[searchLower];
  if (aliasId) {
    effect = findEffectById(aliasId);
    if (effect) return effect;
  }
  // Also try partial alias match
  for (const [alias, id] of Object.entries(EFFECT_ALIASES)) {
    if (searchLower.includes(alias) || alias.includes(searchLower)) {
      effect = findEffectById(id);
      if (effect) return effect;
    }
  }

  // 3. Name substring match
  effect = EFFECT_LIBRARY.find(e => e.name.toLowerCase().replace(/["""'']/g, '').includes(searchLower));
  if (effect) return effect;

  // 4. Pattern + caliber extraction (e.g. "Chrysanthemum 6" → pattern=chrysanthemum, caliber=6)
  const caliberMatch = searchLower.match(/(\d+)\s*(?:"|inch|pol)?/);
  const caliber = caliberMatch ? parseInt(caliberMatch[1]) : null;
  const patternWords = searchLower.replace(/\d+\s*(?:"|inch|pol)?/g, '').trim().split(/\s+/).filter(Boolean);

  if (caliber && patternWords.length > 0) {
    const patternKey = patternWords.join(' ');
    effect = EFFECT_LIBRARY.find(e =>
      e.caliber === caliber &&
      (e.pattern?.toLowerCase() === patternKey ||
       e.name.toLowerCase().includes(patternKey))
    );
    if (effect) return effect;
  }

  // 5. Keyword intersection (allow short words like "3" for caliber matching)
  const keywords = searchLower.replace(/[-_]/g, ' ').split(/\s+/).filter(k => k.length >= 1);
  if (keywords.length > 0) {
    effect = EFFECT_LIBRARY.find(e => {
      const haystack = `${e.id} ${e.name} ${e.pattern || ''}`.toLowerCase();
      return keywords.every(kw => haystack.includes(kw));
    });
    if (effect) return effect;
  }

  // 6. Pattern-only fallback
  const KNOWN_PATTERNS = ['chrysanthemum', 'peony', 'willow', 'kamuro', 'crossette', 'dahlia', 'brocade', 'ring', 'palm', 'heart', 'strobe'];
  const patternKw = patternWords.find(k => KNOWN_PATTERNS.includes(k)) || keywords.find(k => KNOWN_PATTERNS.includes(k));
  if (patternKw) {
    effect = EFFECT_LIBRARY.find(e => e.pattern?.toLowerCase() === patternKw);
    if (effect) return effect;
    effect = EFFECT_LIBRARY.find(e => e.name.toLowerCase().includes(patternKw));
    if (effect) return effect;
  }

  // 7. PartType fallback (mine, comet, cake, waterfall, gerb)
  const partTypes = ['mine', 'comet', 'cake', 'waterfall', 'gerb'];
  const ptMatch = keywords.find(k => partTypes.includes(k));
  if (ptMatch) {
    effect = EFFECT_LIBRARY.find(e => e.partType === ptMatch);
    if (effect) return effect;
  }

  return undefined;
}

/** Execute a single command, return result */
function executeCommand(cmd: JoiCommand): JoiCommandResult {
  const store = useProjectStore.getState();
  const { action, params } = cmd;

  try {
    switch (action) {
      case 'add_position': {
        const id = params.id || `joi-pos-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
        const pos = {
          id,
          name: params.name || id,
          type: (params.type || 'pyro') as 'pyro' | 'drone-pad' | 'light',
          x: params.x ?? 0,
          y: params.y ?? 0,
          z: params.z ?? 0,
          heading: params.heading ?? 0,
          pitch: params.pitch ?? 0,
          roll: params.roll ?? 0,
          color: params.color || '#ff6600',
          section: params.section,
        };
        store.addPosition(pos);
        return { action, success: true, label: `Posição "${pos.name}" adicionada`, detail: `${pos.type} @ (${pos.x}, ${pos.z})` };
      }

      case 'add_effect': {
        const effect = resolveEffect(params);
        const searchTerm = params.effectId || params.effectName || '';
        if (!effect) return { action, success: false, label: `Efeito não encontrado: ${searchTerm}` };

        const pos = params.positionId ? store.positions.find(p => p.id === params.positionId) :
          params.positionName ? store.positions.find(p => p.name === params.positionName) : null;

        const itemId = `joi-fx-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
        store.addTimelineItem({
          id: itemId,
          effectId: effect.id,
          startTime: params.startTime ?? store.currentTime,
          durationOverride: params.duration,
          trackIndex: effect.type === 'firework' ? 0 : 1,
          position: pos ? { x: pos.x, y: pos.y, z: pos.z } : { x: params.x ?? 0, y: params.y ?? 0, z: params.z ?? 0 },
          positionId: pos?.id,
          positionName: pos?.name,
        });
        return { action, success: true, label: `"${effect.name}" adicionado`, detail: `t=${(params.startTime ?? store.currentTime).toFixed(1)}s` };
      }

      case 'remove_position': {
        const target = store.positions.find(p => p.id === params.id || p.name === params.name);
        if (!target) return { action, success: false, label: `Posição não encontrada` };
        store.removePosition(target.id);
        return { action, success: true, label: `Posição "${target.name}" removida` };
      }

      case 'remove_effect': {
        if (params.id) {
          store.removeTimelineItem(params.id);
          return { action, success: true, label: `Efeito removido` };
        }
        return { action, success: false, label: `ID do efeito não fornecido` };
      }

      case 'update_position': {
        const target = store.positions.find(p => p.id === params.id || p.name === params.name);
        if (!target) return { action, success: false, label: `Posição não encontrada` };
        const updates: Record<string, any> = {};
        if (params.x !== undefined) updates.x = params.x;
        if (params.y !== undefined) updates.y = params.y;
        if (params.z !== undefined) updates.z = params.z;
        if (params.heading !== undefined) updates.heading = params.heading;
        if (params.pitch !== undefined) updates.pitch = params.pitch;
        if (params.newName !== undefined) updates.name = params.newName;
        if (params.section !== undefined) updates.section = params.section;
        store.updatePosition(target.id, updates);
        return { action, success: true, label: `Posição "${target.name}" atualizada` };
      }

      case 'add_formation': {
        const formation = {
          id: `joi-form-${Date.now()}`,
          formationType: params.formationType || 'circle',
          droneCount: params.droneCount ?? 20,
          height: params.height ?? 50,
          radius: params.radius ?? 20,
          spacing: params.spacing ?? 3,
          rotation: params.rotation ?? 0,
          startTime: params.startTime ?? store.currentTime,
          transitionDuration: params.transitionDuration ?? 5,
          holdDuration: params.holdDuration ?? 10,
          color: params.color || '#00ffff',
          points: params.points || [],
        };
        store.addDroneFormation(formation);
        return { action, success: true, label: `Formação "${formation.formationType}" criada`, detail: `${formation.droneCount} drones` };
      }

      case 'set_wind': {
        store.setWind({
          enabled: params.enabled ?? true,
          direction: params.direction,
          speed: params.speed,
          gustStrength: params.gustStrength,
        });
        return { action, success: true, label: `Vento configurado`, detail: `${params.speed ?? '?'}m/s @ ${params.direction ?? '?'}°` };
      }

      case 'play': {
        store.setPlaying(true);
        timelineEngine.play();
        return { action, success: true, label: `▶ Playback iniciado` };
      }

      case 'pause': {
        store.setPlaying(false);
        timelineEngine.pause();
        return { action, success: true, label: `⏸ Playback pausado` };
      }

      case 'seek': {
        const t = params.time ?? 0;
        store.setCurrentTime(t);
        timelineEngine.seek(t);
        return { action, success: true, label: `⏩ Seek para ${t.toFixed(1)}s` };
      }

      case 'set_project_name': {
        store.setProjectName(params.name || 'Untitled Show');
        return { action, success: true, label: `Projeto renomeado: "${params.name}"` };
      }

      case 'add_cue_marker': {
        store.addCueMarker({
          id: `joi-cue-${Date.now()}`,
          time: params.time ?? store.currentTime,
          label: params.label || 'Cue',
          color: params.color || '#ffaa00',
        });
        return { action, success: true, label: `Cue "${params.label}" adicionado`, detail: `t=${(params.time ?? store.currentTime).toFixed(1)}s` };
      }

      // ── Real-show template commands ────────────────────────────────

      /**
       * create_bridge_show — Generates a bridge/arc show template
       * inspired by Sydney Harbour Bridge Countdown structure.
       *
       * params:
       *   positionCount  (default 29)   — number of positions along the arc
       *   spanMeters     (default 700)  — total arc span in meters
       *   style          — 'sydney_countdown' | 'busan_bridge' | 'generic'
       */
      case 'create_bridge_show': {
        const n = Math.max(3, Math.min(40, params.positionCount ?? 29));
        const span = params.spanMeters ?? 700;
        const style = params.style ?? 'sydney_countdown';
        const step = span / (n - 1);
        const startX = -(span / 2);

        // Build positions in arc — slight Y rise toward center (bridge arch)
        const positions: any[] = [];
        for (let i = 0; i < n; i++) {
          const t = i / (n - 1);             // 0→1 across bridge
          const xPos = startX + i * step;
          // Parabolic arch: peak at center
          const archRise = 4 * 40 * t * (1 - t);   // max +40m at midspan
          positions.push({
            id: `bridge-pos-P${i + 1}`,
            name: `P${i + 1}`,
            type: 'pyro',
            x: Math.round(xPos * 100) / 100,
            y: Math.round(archRise * 100) / 100,
            z: 0,
            heading: 0,
            pitch: 75,    // steep launch angle for bridge shows
            color: '#ff4400',
          });
        }

        // Build cues per style
        const cues: any[] = [];

        if (style === 'sydney_countdown') {
          // t=0.5s: StrobePots simultaneous on all positions (60s long waterfall of red)
          for (let i = 0; i < n; i++) {
            cues.push({ positionIndex: i, effectName: 'silver waterfall', startTime: 0.5, duration: 55 });
          }
          // t=15s: Comet cascade left→right (0.3s offset per position)
          for (let i = 0; i < n; i++) {
            cues.push({ positionIndex: i, effectName: 'rising comet', startTime: 15 + i * 0.3, duration: 4 });
          }
          // t=28s: Reverse cascade right→left
          for (let i = n - 1; i >= 0; i--) {
            cues.push({ positionIndex: i, effectName: 'rising comet', startTime: 28 + (n - 1 - i) * 0.3, duration: 4 });
          }
          // t=42s: Volley — chrysanthemum on all
          for (let i = 0; i < n; i++) {
            cues.push({ positionIndex: i, effectName: 'chrysanthemum gold', startTime: 42, duration: 5 });
          }
          // t=50s: Grand finale volley
          for (let i = 0; i < n; i++) {
            cues.push({ positionIndex: i, effectName: 'brocade crown', startTime: 50 + i * 0.15, duration: 6 });
          }
        } else {
          // Generic bridge: cascade + finale
          for (let i = 0; i < n; i++) {
            cues.push({ positionIndex: i, effectName: 'silver waterfall', startTime: i * 0.2, duration: 8 });
          }
          for (let i = 0; i < n; i++) {
            cues.push({ positionIndex: i, effectName: 'chrysanthemum gold', startTime: 10 + i * 0.3, duration: 5 });
          }
          for (let i = 0; i < n; i++) {
            cues.push({ positionIndex: i, effectName: 'brocade crown', startTime: 25, duration: 6 });
          }
        }

        const sections = [
          { time: 0, label: 'Abertura', color: '#ff4400' },
          { time: 15, label: 'Cascata I', color: '#ffaa00' },
          { time: 28, label: 'Cascata II', color: '#ffdd00' },
          { time: 42, label: 'Volley', color: '#ffffff' },
          { time: 50, label: 'Grand Finale', color: '#ff88ff' },
        ];

        return executeCommand({
          action: 'create_choreography',
          params: { positions, cues, sections, projectName: `Ponte — ${n} posições (${style})` },
        });
      }

      /**
       * create_stadium_show — Ring layout show (Azteca/stadium style)
       *
       * params:
       *   positionCount  (default 24)
       *   ringRadius     (default 80)
       *   style          — 'azteca' | 'generic'
       */
      case 'create_stadium_show': {
        const n = Math.max(8, Math.min(40, params.positionCount ?? 24));
        const radius = params.ringRadius ?? 80;
        const style = params.style ?? 'azteca';

        const positions: any[] = [];
        for (let i = 0; i < n; i++) {
          const angle = (i / n) * Math.PI * 2;
          positions.push({
            id: `stadium-pos-S${i + 1}`,
            name: `S${i + 1}`,
            type: 'pyro',
            x: Math.round(Math.cos(angle) * radius * 100) / 100,
            y: 0,
            z: Math.round(Math.sin(angle) * radius * 100) / 100,
            // Heading points toward center
            heading: Math.round(((angle * 180 / Math.PI) + 180) % 360),
            pitch: 80,
            color: '#00cc44',
          });
        }

        const cues: any[] = [];
        if (style === 'azteca') {
          // Opening: waterfall rotating around ring
          for (let i = 0; i < n; i++) {
            cues.push({ positionIndex: i, effectName: 'gold waterfall', startTime: i * 0.4, duration: 10 });
          }
          // 20s: Red peony volley (all)
          for (let i = 0; i < n; i++) {
            cues.push({ positionIndex: i, effectName: 'red peony', startTime: 20, duration: 5 });
          }
          // 30s: Green peony (even positions)
          for (let i = 0; i < n; i += 2) {
            cues.push({ positionIndex: i, effectName: 'green peony', startTime: 30, duration: 5 });
          }
          // 30s: Blue peony (odd positions)
          for (let i = 1; i < n; i += 2) {
            cues.push({ positionIndex: i, effectName: 'blue peony', startTime: 30, duration: 5 });
          }
          // 40s: Cascade rings inward
          for (let i = 0; i < n; i++) {
            cues.push({ positionIndex: i, effectName: 'chrysanthemum gold', startTime: 40 + i * 0.25, duration: 6 });
          }
          // 55s: Grand finale — all simultaneous
          for (let i = 0; i < n; i++) {
            cues.push({ positionIndex: i, effectName: 'brocade crown', startTime: 55, duration: 7 });
          }
        } else {
          for (let i = 0; i < n; i++) {
            cues.push({ positionIndex: i, effectName: 'chrysanthemum gold', startTime: i * 0.3, duration: 5 });
          }
          for (let i = 0; i < n; i++) {
            cues.push({ positionIndex: i, effectName: 'brocade crown', startTime: 20, duration: 6 });
          }
        }

        const sections = [
          { time: 0,  label: 'Abertura',   color: '#00cc44' },
          { time: 20, label: 'Nacional',    color: '#ff3333' },
          { time: 40, label: 'Cascata',     color: '#ffdd00' },
          { time: 55, label: 'Grand Finale',color: '#ff88ff' },
        ];

        return executeCommand({
          action: 'create_choreography',
          params: { positions, cues, sections, projectName: `Estádio — ${n} posições r=${radius}m` },
        });
      }

      /**
       * list_real_templates — lists the available real-show templates with summary
       */
      case 'list_real_templates': {
        const templates = [
          { id: 'create_bridge_show', name: 'Ponte / Arco (Sydney style)', description: '29 posições em arco, abertura StrobePot simultânea, cascata de cometas, finale volley' },
          { id: 'create_stadium_show', name: 'Estádio / Anel (Azteca style)', description: '24 posições em anel periférico, paleta nacional, volleys sincronizados' },
          { id: 'create_choreography (monumento)', name: 'Monumento / Frontal (Eiffel/Taj style)', description: 'Posições simétricas em camadas, cascata vertical, obus de 8"' },
          { id: 'create_choreography (reveillon)', name: 'Réveillon Profissional', description: '5 minutos, 20 posições, arco dramático completo' },
          { id: 'create_choreography (drone+fogos)', name: 'Híbrido Drones + Fogos', description: 'Formações de drones sincronizadas com coreografia pirotécnica' },
        ];
        return {
          action, success: true,
          label: `${templates.length} templates reais disponíveis`,
          detail: templates.map(t => `▪ ${t.name}: ${t.description}`).join('\n'),
        };
      }

      case 'create_choreography': {
        const results: JoiCommandResult[] = [];
        const posMap = new Map<number, string>();
        let cueFails = 0;
        const createdIds: string[] = [];

        // ── NOVOS PARÂMETROS (todos opcionais, backward compatible) ──
        const layoutPreset = params.layoutPreset as LayoutPreset | undefined;
        const paletteName = params.paletteName as PaletteName | undefined;
        const customPalette = Array.isArray(params.palette) ? params.palette as string[] : undefined;
        const mirrorX = params.mirrorX === true;
        const bpm = typeof params.bpm === 'number' ? params.bpm : undefined;
        const syncToBeat = params.syncToBeat === true;
        const dramaticArc = Array.isArray(params.dramaticArc) ? params.dramaticArc as DramaticPhase[] : undefined;
        const palette = resolvePalette(paletteName, customPalette);

        // 1) Materializa posições via layoutPreset (se fornecido)
        let inputPositions = Array.isArray(params.positions) ? params.positions : [];
        if (layoutPreset && (!inputPositions.length || params.count)) {
          const count = params.count ?? inputPositions.length ?? 6;
          const generated = materializeLayout(layoutPreset, count, {
            anchorX: params.anchorX, anchorZ: params.anchorZ,
            spacing: params.spacing, radius: params.radius,
            namePrefix: params.positionPrefix ?? 'POS',
          });
          inputPositions = generated.map(g => ({
            id: undefined, name: g.name, type: g.type,
            x: g.x, y: g.y, z: g.z, heading: g.heading, pitch: g.pitch,
            color: pickPaletteColor(palette, g.index),
          }));
          if (mirrorX) {
            const mirrored = mirrorPositions(generated, generated.length);
            mirrored.forEach((g, k) => inputPositions.push({
              id: undefined, name: g.name, type: g.type,
              x: g.x, y: g.y, z: g.z, heading: g.heading, pitch: g.pitch,
              color: pickPaletteColor(palette, generated.length + k),
            }));
          }
        }

        inputPositions.forEach((p: any, i: number) => {
          const r = executeCommand({ action: 'add_position', params: p });
          results.push(r);
          if (r.success) {
            const id = p.id || useProjectStore.getState().positions[useProjectStore.getState().positions.length - 1]?.id;
            posMap.set(i, id);
          }
        });

        // 2) Cues: explícitos OU gerados via dramaticArc
        let cueList: any[] = Array.isArray(params.cues) ? [...params.cues] : [];
        if (cueList.length === 0 && dramaticArc && dramaticArc.length > 0) {
          const totalDur = params.duration ?? store.duration ?? 60;
          const schedule = planArcSchedule(dramaticArc, totalDur);
          let colorIdx = 0;
          const posCount = inputPositions.length || 1;
          schedule.forEach(phaseSlot => {
            const span = phaseSlot.end - phaseSlot.start;
            for (let k = 0; k < phaseSlot.cueCount; k++) {
              const t0 = phaseSlot.start + (span * k) / Math.max(1, phaseSlot.cueCount);
              const t = bpm && syncToBeat ? snapToBeat(t0, bpm, 2) : t0;
              cueList.push({
                effectName: phaseSlot.phase === 'finale' ? 'Grand Peony' : phaseSlot.phase === 'climax' ? 'Chrysanthemum' : phaseSlot.phase === 'build' ? 'Peony' : 'Comet',
                startTime: t,
                positionIndex: (k + colorIdx) % posCount,
                color: pickPaletteColor(palette, colorIdx++),
              });
              if (mirrorX && posCount > 1) {
                cueList.push({
                  effectName: phaseSlot.phase === 'finale' ? 'Grand Peony' : phaseSlot.phase === 'climax' ? 'Chrysanthemum' : phaseSlot.phase === 'build' ? 'Peony' : 'Comet',
                  startTime: t,
                  positionIndex: (posCount - 1) - ((k + colorIdx) % posCount),
                  color: pickPaletteColor(palette, colorIdx),
                });
              }
            }
          });
        }

        // Aplica beat snap a cues explícitos quando syncToBeat=true
        if (bpm && syncToBeat) {
          cueList = cueList.map(c => ({ ...c, startTime: snapToBeat(c.startTime ?? 0, bpm, 2) }));
        }

        // Cake/candle reserva janela própria (não empilha cues em cima)
        const lastByPos = new Map<number, number>();
        cueList.forEach((c: any) => {
          const posId = posMap.get(c.positionIndex);
          const last = lastByPos.get(c.positionIndex) ?? -Infinity;
          if (c.startTime !== undefined && c.startTime < last) {
            c.startTime = last + 0.05;
          }
          const storeBefore = useProjectStore.getState().timelineItems.length;
          const r = executeCommand({ action: 'add_effect', params: { ...c, positionId: posId || c.positionId } });
          if (!r.success) {
            cueFails++;
          } else {
            const storeAfter = useProjectStore.getState();
            if (storeAfter.timelineItems.length > storeBefore) {
              const last = storeAfter.timelineItems[storeAfter.timelineItems.length - 1];
              createdIds.push(last.id);
              const eff = findEffectById(last.effectId);
              const window = effectWindowDuration(eff?.partType, c.duration);
              lastByPos.set(c.positionIndex, (c.startTime ?? 0) + window);
            }
          }
        });

        // Cue markers de seção
        if (Array.isArray(params.sections)) {
          params.sections.forEach((s: any) => {
            executeCommand({
              action: 'add_cue_marker',
              params: { time: s.time ?? 0, label: s.label || 'Section', color: s.color || '#ffaa00' },
            });
          });
        }

        if (params.projectName) store.setProjectName(params.projectName);
        if (params.duration) {
          store.setDuration(params.duration);
          timelineEngine.setDuration(params.duration);
        }

        const posCount = inputPositions.length;
        const cueCount = cueList.length;
        const totalDur = params.duration ?? store.duration ?? 0;
        const density = totalDur > 0 ? (cueCount / totalDur).toFixed(2) : '0';
        const failDetail = cueFails > 0 ? ` (${cueFails} falharam)` : '';
        const layoutDetail = layoutPreset ? ` | layout:${layoutPreset}${mirrorX ? '+mirror' : ''}` : '';
        const arcDetail = dramaticArc?.length ? ` | arco:${dramaticArc.join('→')}` : '';
        const bpmDetail = bpm ? ` | ${bpm}BPM${syncToBeat ? ' snap' : ''}` : '';
        const paletteDetail = paletteName ? ` | paleta:${paletteName}` : '';
        return {
          action, success: true,
          label: `Coreografia criada`,
          detail: `${posCount} posições + ${cueCount} cues @ ${density}/s${layoutDetail}${arcDetail}${bpmDetail}${paletteDetail}${failDetail}`,
        };
      }



      case 'clear_project': {
        const posCount = store.positions.length;
        const fxCount = store.timelineItems.length;
        // Remove all timeline items
        store.timelineItems.forEach(item => store.removeTimelineItem(item.id));
        // Remove all positions
        store.positions.forEach(pos => store.removePosition(pos.id));
        // Clear formations
        store.droneFormations.forEach(f => store.removeDroneFormation(f.id));
        toast.success('Projeto limpo!');
        return { action, success: true, label: `Projeto limpo`, detail: `${posCount} posições + ${fxCount} efeitos removidos` };
      }

      case 'list_positions': {
        const positions = store.positions;
        if (positions.length === 0) {
          return { action, success: true, label: 'Nenhuma posição no projeto' };
        }
        const list = positions.map(p => `${p.name} (${p.type}) @ (${p.x.toFixed(1)}, ${p.z.toFixed(1)})${p.section ? ` [${p.section}]` : ''}`).join(', ');
        return { action, success: true, label: `${positions.length} posições`, detail: list };
      }

      case 'list_effects': {
        const items = store.timelineItems;
        if (items.length === 0) {
          return { action, success: true, label: 'Nenhum efeito na timeline' };
        }
        const effectCounts = new Map<string, number>();
        items.forEach(item => {
          const effect = findEffectById(item.effectId);
          const name = effect?.name || item.effectId;
          effectCounts.set(name, (effectCounts.get(name) || 0) + 1);
        });
        const summary = Array.from(effectCounts.entries()).map(([name, count]) => `${name} ×${count}`).join(', ');
        return { action, success: true, label: `${items.length} efeitos na timeline`, detail: summary };
      }

      case 'update_effect': {
        const target = store.timelineItems.find(i => i.id === params.id);
        if (!target) return { action, success: false, label: `Efeito não encontrado: ${params.id}` };
        const updates: Record<string, any> = {};
        if (params.startTime !== undefined) updates.startTime = params.startTime;
        if (params.duration !== undefined) updates.durationOverride = params.duration;
        if (params.effectId) {
          const newEffect = resolveEffect({ effectId: params.effectId });
          if (newEffect) updates.effectId = newEffect.id;
        }
        if (params.positionId) {
          const pos = store.positions.find(p => p.id === params.positionId);
          if (pos) {
            updates.positionId = pos.id;
            updates.positionName = pos.name;
            updates.position = { x: pos.x, y: pos.y, z: pos.z };
          }
        } else if (params.positionName) {
          const pos = store.positions.find(p => p.name === params.positionName);
          if (pos) {
            updates.positionId = pos.id;
            updates.positionName = pos.name;
            updates.position = { x: pos.x, y: pos.y, z: pos.z };
          }
        }
        store.updateTimelineItem(target.id, updates);
        return { action, success: true, label: `Efeito "${target.id}" atualizado` };
      }

      case 'duplicate_position': {
        const source = store.positions.find(p => p.id === params.id || p.name === params.name);
        if (!source) return { action, success: false, label: `Posição não encontrada` };
        const offsetX = params.offsetX ?? 5;
        const mirror = params.mirror === true;
        const newX = mirror ? -source.x : source.x + offsetX;
        const newName = params.newName || `${source.name}_${mirror ? 'mirror' : 'copy'}`;
        const newId = `joi-pos-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
        store.addPosition({
          id: newId,
          name: newName,
          type: source.type,
          x: newX,
          y: source.y,
          z: mirror ? source.z : source.z,
          heading: mirror ? -source.heading : source.heading,
          pitch: source.pitch,
          roll: source.roll,
          color: source.color,
          section: source.section,
        });
        return { action, success: true, label: `Posição "${newName}" duplicada de "${source.name}"`, detail: mirror ? 'espelhada' : `offset +${offsetX}m` };
      }

      case 'set_duration': {
        const d = params.duration;
        if (typeof d !== 'number' || d <= 0) return { action, success: false, label: `Duração inválida` };
        store.setDuration(d);
        timelineEngine.setDuration(d);
        return { action, success: true, label: `Duração do show: ${d}s` };
      }

      // ── Inspeção leve do projeto (sem hardware/readiness/verification) ─
      case 'inspect_showplan': {
        const s = store;
        const effectCounts = new Map<string, number>();
        s.timelineItems.forEach(item => {
          const effect = findEffectById(item.effectId);
          effectCounts.set(effect?.name || item.effectId, (effectCounts.get(effect?.name || item.effectId) || 0) + 1);
        });
        const summary = Array.from(effectCounts.entries()).map(([n, c]) => `${n}×${c}`).join(', ') || 'Nenhum';
        return {
          action, success: true,
          label: `ShowPlan: ${s.positions.length} posições, ${s.timelineItems.length} efeitos, ${s.droneFormations.length} formações`,
          detail: `Projeto: ${s.projectName} | Duração: ${s.duration}s | Efeitos: ${summary}`,
        };
      }

      // Comandos de instrumentação de desenvolvimento foram removidos —
      // Joi opera apenas como show designer + docs técnicos + secretaria.
      case 'run_verification':
      case 'check_readiness':
      case 'inspect_hardware':
      case 'inspect_exports':
      case 'get_system_state':
      case 'get_audit_log':
      case 'generate_mermaid':
        return { action, success: true, label: 'Comando de desenvolvimento desativado', detail: 'Joi agora foca em show, documentação e secretaria.' };


      // ── Style Learning Commands ──────────────────────────────

      case 'learn_style': {
        const styleName = params.name || `Estilo ${new Date().toLocaleDateString('pt-BR')}`;
        const description = params.description || '';
        const profile = showStyleManager.extractStyle(styleName, description);
        const s = profile.style_data;
        
        // Try to save if user is authenticated
        (async () => {
          const { data: { user } } = await supabase.auth.getUser();
          if (user) {
            const result = await showStyleManager.saveStyle(profile, user.id);
            if (result.success) {
              toast.success(`Estilo "${styleName}" salvo!`);
            }
          }
        })();

        return {
          action, success: true,
          label: `Estilo "${styleName}" extraído`,
          detail: `${s.position_count} posições | ${s.total_effects} efeitos | Densidade: ${s.effect_density.toFixed(2)}/s | Arco: ${s.dramatic_arc} | Top: ${s.top_effects.slice(0, 3).map(e => e.name).join(', ')}`,
        };
      }

      case 'list_styles': {
        // Async — return placeholder, actual data comes via toast
        (async () => {
          const { data: { user } } = await supabase.auth.getUser();
          if (!user) {
            toast.info('Faça login para ver seus estilos salvos');
            return;
          }
          const { styles, error } = await showStyleManager.listStyles(user.id);
          if (error) {
            toast.error(`Erro ao listar estilos: ${error}`);
            return;
          }
          if (styles.length === 0) {
            toast.info('Nenhum estilo salvo ainda. Use "APRENDER ESTILO" para criar um.');
            return;
          }
          const list = styles.map(s => `• ${s.name} (de "${s.source_show_name}")`).join('\n');
          toast.success(`${styles.length} estilos encontrados`, { description: list.slice(0, 200) });
        })();

        return {
          action, success: true,
          label: 'Listando estilos salvos...',
          detail: 'Consultando banco de dados',
        };
      }

      case 'apply_style': {
        const styleId = params.styleId || params.id;
        if (!styleId) {
          return { action, success: false, label: 'ID do estilo não fornecido. Use list_styles primeiro.' };
        }
        (async () => {
          const style = await showStyleManager.getStyle(styleId);
          if (style) {
            toast.success(`Estilo "${style.name}" carregado no contexto`);
          } else {
            toast.error('Estilo não encontrado');
          }
        })();
        return {
          action, success: true,
          label: `Aplicando estilo ${styleId}...`,
          detail: 'O estilo será injetado no contexto da próxima criação',
        };
      }

      // ── Geo / Google 3D Tiles ─────────────────────────────────────
      case 'set_venue': {
        const lat = Number(params.lat);
        const lng = Number(params.lng);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
          return { action, success: false, label: 'set_venue: lat/lng inválidos' };
        }
        const alt = Number.isFinite(Number(params.altMSL)) ? Number(params.altMSL) : 0;
        const { useSceneStore } = require('@/store/useSceneStore') as typeof import('@/store/useSceneStore');
        useSceneStore.getState().setVenueAnchor({ lat, lng, alt, name: params.name });
        // Re-materialise any geo-bound positions for the new anchor.
        const { rematerialisePositions } = require('@/utils/joiGeoHelpers') as typeof import('@/utils/joiGeoHelpers');
        const next = rematerialisePositions(store.positions, { lat, lng, alt });
        next.forEach((p, i) => {
          const prev = store.positions[i];
          if (prev && (prev.x !== p.x || prev.y !== p.y || prev.z !== p.z)) {
            store.updatePosition(p.id, { x: p.x, y: p.y, z: p.z });
          }
        });
        return {
          action, success: true,
          label: `Venue "${params.name || 'anchor'}" definido`,
          detail: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
        };
      }

      case 'place_position_geo': {
        const lat = Number(params.lat);
        const lng = Number(params.lng);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
          return { action, success: false, label: 'place_position_geo: lat/lng inválidos' };
        }
        const { useSceneStore } = require('@/store/useSceneStore') as typeof import('@/store/useSceneStore');
        const s = useSceneStore.getState().settings;
        const anchor = { lat: s.geoAnchorLat, lng: s.geoAnchorLon, alt: s.geoAnchorAlt };
        const { positionFromGeo } = require('@/utils/joiGeoHelpers') as typeof import('@/utils/joiGeoHelpers');
        const altAGL = Number.isFinite(Number(params.altAGL)) ? Number(params.altAGL) : 0;
        const local = positionFromGeo({ lat, lng, altAGL }, anchor);
        const id = params.positionId || `joi-geo-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
        const existing = store.positions.find(p => p.id === id);
        const patch = {
          id,
          name: params.name || existing?.name || id,
          type: (params.type || existing?.type || 'pyro') as 'pyro' | 'drone-pad' | 'light',
          x: local.x, y: local.y, z: local.z,
          heading: existing?.heading ?? params.heading ?? 0,
          pitch: existing?.pitch ?? 0,
          roll: existing?.roll ?? 0,
          color: existing?.color ?? params.color ?? '#ff6600',
          geo: { lat, lng, altAGL },
        };
        if (existing) {
          store.updatePosition(id, patch);
        } else {
          store.addPosition(patch);
        }
        return { action, success: true, label: `Posição em (${lat.toFixed(5)}, ${lng.toFixed(5)})` };
      }

      case 'place_positions_along_polygon': {
        const polygon = Array.isArray(params.polygon) ? params.polygon : [];
        const count = Math.max(1, Number(params.count) || 0);
        if (polygon.length < 2 || count < 1) {
          return { action, success: false, label: 'place_positions_along_polygon: polygon ou count inválidos' };
        }
        const { distributeAlongPolygon, positionFromGeo } = require('@/utils/joiGeoHelpers') as typeof import('@/utils/joiGeoHelpers');
        const { useSceneStore } = require('@/store/useSceneStore') as typeof import('@/store/useSceneStore');
        const s = useSceneStore.getState().settings;
        const anchor = { lat: s.geoAnchorLat, lng: s.geoAnchorLon, alt: s.geoAnchorAlt };
        const points = distributeAlongPolygon(polygon, count, !!params.closed);
        const role = params.role || 'pyro';
        const baseName = params.namePrefix || role;
        points.forEach((pt, i) => {
          const local = positionFromGeo({ lat: pt.lat, lng: pt.lng, altAGL: 0 }, anchor);
          store.addPosition({
            id: `joi-poly-${Date.now()}-${i}`,
            name: `${baseName} ${i + 1}`,
            type: role === 'drone-pad' ? 'drone-pad' : role === 'light' ? 'light' : 'pyro',
            x: local.x, y: local.y, z: local.z,
            heading: 0, pitch: 0, roll: 0,
            color: params.color || '#ff6600',
            geo: { lat: pt.lat, lng: pt.lng, altAGL: 0 },
          });
        });
        return { action, success: true, label: `${points.length} posições distribuídas ao longo da polilinha` };
      }

      case 'orient_all_to_audience': {
        const aLat = Number(params.audienceLat);
        const aLng = Number(params.audienceLng);
        if (!Number.isFinite(aLat) || !Number.isFinite(aLng)) {
          return { action, success: false, label: 'orient_all_to_audience: audienceLat/Lng inválidos' };
        }
        const { useSceneStore } = require('@/store/useSceneStore') as typeof import('@/store/useSceneStore');
        const s = useSceneStore.getState().settings;
        const anchor = { lat: s.geoAnchorLat, lng: s.geoAnchorLon, alt: s.geoAnchorAlt };
        const { orientPositionsToAudience } = require('@/utils/joiGeoHelpers') as typeof import('@/utils/joiGeoHelpers');
        const oriented = orientPositionsToAudience(store.positions, { lat: aLat, lng: aLng }, anchor);
        oriented.forEach((p) => store.updatePosition(p.id, { heading: p.heading, audienceFacing: true }));
        return { action, success: true, label: `${oriented.length} posições orientadas à audiência` };
      }

      case 'apply_venue_preset': {
        const { getVenuePreset } = require('@/lib/showVenuePresets') as typeof import('@/lib/showVenuePresets');
        const preset = getVenuePreset(params.id);
        if (!preset) return { action, success: false, label: `Venue preset não encontrado: ${params.id}` };
        // 1) set anchor
        executeCommand({ action: 'set_venue', params: { lat: preset.venue.gps.lat, lng: preset.venue.gps.lng, altMSL: preset.venue.gps.altMSL ?? 0, name: preset.name } });
        // 2) materialise launch points
        preset.venue.launchPoints.forEach((lp) => {
          executeCommand({
            action: 'place_position_geo',
            params: {
              positionId: `${preset.id}-${lp.id}`,
              name: lp.name,
              type: lp.role === 'drone-pad' ? 'drone-pad' : 'pyro',
              lat: lp.lat,
              lng: lp.lng,
              altAGL: lp.heightHintAGL ?? 0,
            },
          });
        });
        // 3) orient to audience if defined
        if (preset.venue.audienceArea) {
          executeCommand({
            action: 'orient_all_to_audience',
            params: { audienceLat: preset.venue.audienceArea.lat, audienceLng: preset.venue.audienceArea.lng },
          });
        }
        // 4) publish active preset id so the 3D overlay renders audience /
        //    exclusion / water polygons and per-LP NFPA rings.
        const { useActiveVenue } = require('@/store/useActiveVenue') as typeof import('@/store/useActiveVenue');
        useActiveVenue.getState().setActiveVenuePreset(preset.id);
        return {
          action, success: true,
          label: `Venue "${preset.name}" aplicado`,
          detail: `${preset.venue.launchPoints.length} launch points georreferenciados`,
        };
      }


      case 'snap_all_to_terrain': {
        // Real raycast precisa de Scene/THREE — só pode rodar com scene viva.
        // Aqui devolvemos sucesso indicativo; o snap concreto ocorre no SkyCanvas
        // via useTerrainHeightCache. Marcamos posições como pendentes.
        store.positions.filter(p => p.geo).forEach(p => {
          store.updatePosition(p.id, { snappedToTerrain: false });
        });
        return {
          action, success: true,
          label: `Snap-to-terrain agendado para ${store.positions.filter(p => p.geo).length} posições`,
          detail: 'Raycast executa no próximo frame do SkyCanvas',
        };
      }

      case 'query_terrain_height_geo': {
        // Read-only: retorna apenas a posição local estimada — a altura real
        // depende da scene viva. Útil pra Joi raciocinar sobre relativos.
        const { useSceneStore } = require('@/store/useSceneStore') as typeof import('@/store/useSceneStore');
        const s = useSceneStore.getState().settings;
        const { positionFromGeo } = require('@/utils/joiGeoHelpers') as typeof import('@/utils/joiGeoHelpers');
        const local = positionFromGeo(
          { lat: Number(params.lat), lng: Number(params.lng), altAGL: 0 },
          { lat: s.geoAnchorLat, lng: s.geoAnchorLon, alt: s.geoAnchorAlt },
        );
        return {
          action, success: true,
          label: `Posição local estimada`,
          detail: `x=${local.x.toFixed(1)}m, z=${local.z.toFixed(1)}m (terreno via raycast no SkyCanvas)`,
        };
      }

      case 'export_venue_plan_pdf':
      case 'export_venue_kmz': {
        const { useActiveVenue } = require('@/store/useActiveVenue') as typeof import('@/store/useActiveVenue');
        const { getVenuePreset } = require('@/lib/showVenuePresets') as typeof import('@/lib/showVenuePresets');
        const id = params.id || useActiveVenue.getState().activeVenuePresetId;
        const preset = id ? getVenuePreset(id) : undefined;
        if (!preset) return { action, success: false, label: `${action}: nenhum venue ativo` };
        if (action === 'export_venue_plan_pdf') {
          const { downloadVenuePlanPdf } = require('@/utils/venuePlanPdf') as typeof import('@/utils/venuePlanPdf');
          downloadVenuePlanPdf(preset);
          return { action, success: true, label: `Plano georreferenciado exportado: ${preset.name}` };
        }
        const { downloadVenueKmz } = require('@/utils/venueKmlExport') as typeof import('@/utils/venueKmlExport');
        void downloadVenueKmz(preset);
        return { action, success: true, label: `KMZ exportado: ${preset.name}` };
      }

      case 'export_joi_dossier': {
        const { useActiveVenue } = require('@/store/useActiveVenue') as typeof import('@/store/useActiveVenue');
        const { getVenuePreset } = require('@/lib/showVenuePresets') as typeof import('@/lib/showVenuePresets');
        const id = params.id || useActiveVenue.getState().activeVenuePresetId;
        const preset = id ? getVenuePreset(id) : undefined;
        if (!preset) return { action, success: false, label: `${action}: nenhum venue ativo` };
        const { downloadJoiDossier } = require('@/utils/joiDossierExport') as typeof import('@/utils/joiDossierExport');
        const agencies = typeof params.agencies === 'string'
          ? params.agencies.split(',').map((a: string) => a.trim()).filter(Boolean) as any
          : undefined;
        void downloadJoiDossier(preset, {
          briefingMarkdown: typeof params.briefing === 'string' ? params.briefing : undefined,
          agencies,
        });
        return {
          action, success: true,
          label: `Dossiê completo gerado: ${preset.name}`,
          detail: 'ZIP contém venue-plan.pdf, venue.kmz, briefing.docx, checklist regulatório',
        };
      }

      case 'commit_dossier_to_cloud': {
        const { useActiveVenue } = require('@/store/useActiveVenue') as typeof import('@/store/useActiveVenue');
        const { getVenuePreset } = require('@/lib/showVenuePresets') as typeof import('@/lib/showVenuePresets');
        const id = params.id || useActiveVenue.getState().activeVenuePresetId;
        const preset = id ? getVenuePreset(id) : undefined;
        if (!preset) return { action, success: false, label: `${action}: nenhum venue ativo` };
        const { commitJoiDossierToCloud } = require('@/utils/joiDossierExport') as typeof import('@/utils/joiDossierExport');
        const ttl = Number(params.ttlSec);
        // Fire and forget but capture result for toast/transcript via promise chain.
        void commitJoiDossierToCloud(preset, {
          signedUrlTtlSec: Number.isFinite(ttl) && ttl > 0 ? ttl : undefined,
        }).then((res: any) => {
          if (!res.ok) {
            toast.error(`commit_dossier_to_cloud falhou`, { description: String(res.error) });
            return;
          }
          toast.success(`Dossiê na nuvem: ${res.filename}`, {
            description: `URL assinada válida por ${Math.round(res.expiresInSec / 3600)}h`,
            action: { label: 'Copiar URL', onClick: () => navigator.clipboard?.writeText(res.signedUrl) },
            duration: 12000,
          });
        });
        return {
          action, success: true,
          label: `Upload do dossiê iniciado: ${preset.name}`,
          detail: 'URL assinada será exibida em toast ao concluir',
        };
      }

      default:
        return { action, success: false, label: `Comando desconhecido: ${action}` };

    }
  } catch (err: any) {
    return { action, success: false, label: `Erro: ${err.message}` };
  }
}

/**
 * Execute all JOI_CMD blocks in a text, return results.
 * Toast UI silenciado (soft mode) — Joi atua como comando de voz; o feedback
 * fica no transcript do chat e nos próprios resultados retornados.
 */
export function executeJoiCommands(text: string): JoiCommandResult[] {
  const cmds = parseJoiCommands(text);
  if (cmds.length === 0) return [];
  return cmds.map(executeCommand);
}

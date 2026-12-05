/**
 * PositionTransformGizmo — the move/rotate handles on the selected positions.
 *
 *  - One position: the handles sit on it, in world or local axes (the
 *    viewport's transformSpace); rotate turns its heading and pitch.
 *  - Several positions: one set of handles at their centre moves them all,
 *    or turns them all about the vertical axis (each heading turns too).
 *  - Each drag is one undo step (checkpoint when the drag starts).
 *  - Snapping follows useSceneStore.transformSnap; holding Ctrl suspends it.
 *  - Values that are not finite are refused, so a bad drag cannot corrupt
 *    the show.
 *  - While the pointer is on a handle, box selection and tap-to-select stand
 *    aside (gizmoState), and the camera is frozen during the drag.
 */
import { useRef, useEffect, useMemo, useState, type MutableRefObject } from 'react';
import { TransformControls, Line, Html } from '@react-three/drei';
import { useProjectStore } from '@/store/useProjectStore';
import { useSceneStore } from '@/store/useSceneStore';
import { useViewportStore, type TransformSpace } from '@/store/useViewportStore';
import { useUndoStore } from '@/store/useUndoStore';
import { registerGizmo } from '@/lib/viewport/gizmoState';
import {
  centroid, isFiniteUpdate, normalizeHeading, rotateGroupY, translateGroup,
  type GroupPoint, type PointUpdate,
} from '@/lib/viewport/groupTransform';
import * as THREE from 'three';

// ── Snap threshold: Ctrl held → precision (no snap) ──────────────────
function useCtrlHeld() {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    const down = (e: KeyboardEvent) => { if (e.key === 'Control') setHeld(true); };
    const up   = (e: KeyboardEvent) => { if (e.key === 'Control') setHeld(false); };
    const blur = () => setHeld(false);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, []);
  return held;
}

/** Writes several position updates in one store change. */
function applyUpdates(updates: PointUpdate[]) {
  const safe = updates.filter(isFiniteUpdate);
  if (safe.length === 0) return;
  const byId = new Map(safe.map(u => [u.id, u]));
  useProjectStore.setState(s => ({
    positions: s.positions.map(p => {
      const u = byId.get(p.id);
      if (!u) return p;
      const { id: _id, ...rest } = u;
      return { ...p, ...rest };
    }),
  }));
}

export default function PositionTransformGizmo() {
  const selectedPositionId  = useProjectStore(s => s.selectedPositionId);
  const selectedPositionIds = useProjectStore(s => s.selectedPositionIds);
  const positions           = useProjectStore(s => s.positions);
  const transformMode       = useSceneStore(s => s.environment.positionTransformMode);
  const lockPositions       = useSceneStore(s => s.environment.lockPositions);
  const transformSnap       = useSceneStore(s => s.transformSnap);
  const space               = useViewportStore(s => s.transformSpace);
  const editorMode          = useProjectStore(s => s.editorMode);

  const selected = useMemo(() => {
    const ids = selectedPositionIds.length > 0 ? selectedPositionIds : selectedPositionId ? [selectedPositionId] : [];
    const set = new Set(ids);
    return positions.filter(p => set.has(p.id)) as GroupPoint[];
  }, [positions, selectedPositionId, selectedPositionIds]);

  // While placing, every tap must create a position — hide the gizmo so its
  // handles neither cover the scene nor swallow placement taps.
  const isPlacing = editorMode === 'add-pyro' || editorMode === 'add-drone' || editorMode === 'add-fountain' || editorMode === 'add-waypoint';
  if (selected.length === 0 || lockPositions || isPlacing) return null;

  // 'scale' not meaningful for a launch position — fall back to translate
  const mode = transformMode === 'scale' ? 'translate' : transformMode;
  const group = selected.length > 1;

  return (
    <>
      <PositionGizmoInner
        key={group ? 'group' : selected[0].id}
        points={selected}
        mode={mode}
        space={group ? 'world' : space}
        snap={transformSnap}
      />
      {!group && <LaunchDirectionHelper position={selected[0]} />}
    </>
  );
}

// ─────────────────────────────────────────────────────────────────────
/** The part of three's TransformControls this component uses. */
interface GizmoControls {
  axis: string | null;
  dragging: boolean;
  object?: THREE.Object3D;
  addEventListener(type: string, fn: (e: { value?: unknown }) => void): void;
  removeEventListener(type: string, fn: (e: { value?: unknown }) => void): void;
}

interface SnapSettings {
  enabled: boolean;
  translateSnap: number;
  rotateSnap: number;
}

function PositionGizmoInner({
  points,
  mode,
  space,
  snap,
}: {
  points: GroupPoint[];
  mode: 'translate' | 'rotate';
  space: TransformSpace;
  snap: SnapSettings;
}) {
  const groupRef            = useRef<THREE.Group>(null);
  const controlsRef         = useRef<GizmoControls | null>(null);
  const setInteractionState = useViewportStore(s => s.setInteractionState);
  const ctrlHeld            = useCtrlHeld();
  const group               = points.length > 1;
  const single              = points[0];

  // Selection as it was when the current drag started.
  const start = useRef<{ points: GroupPoint[]; pivot: { x: number; y: number; z: number } } | null>(null);
  const latest = useRef(points);
  latest.current = points;

  const pivot = group ? centroid(points) : { x: single.x, y: single.y ?? 0, z: single.z };
  const [dragging, setDragging] = useState(false);
  const [live, setLive] = useState<string[]>([]);
  const [liveAt, setLiveAt] = useState(pivot);

  // ── Place the handles on the selection (not during a drag: the store
  // round-trip would teleport the gizmo mid-gesture) ──
  const sig = points.map(p => `${p.id}:${p.x},${p.y},${p.z},${p.heading},${p.pitch}`).join('|');
  useEffect(() => {
    const g = groupRef.current;
    if (!g || dragging) return;
    const ps = latest.current;
    const c = ps.length > 1 ? centroid(ps) : { x: ps[0].x, y: ps[0].y ?? 0, z: ps[0].z };
    g.rotation.order = 'YXZ';
    g.position.set(c.x, c.y, c.z);
    if (ps.length > 1) g.rotation.set(0, 0, 0, 'YXZ');
    else g.rotation.set(THREE.MathUtils.degToRad(ps[0].pitch ?? 0), THREE.MathUtils.degToRad(ps[0].heading ?? 0), 0, 'YXZ');
    g.updateMatrixWorld();
  }, [sig, dragging]);

  // TransformControls keeps a constant on-screen size by itself; touch
  // screens get slightly larger handles.
  const gizmoSize = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches ? 1.3 : 1.0;

  // Let box selection / tap-to-select know when the pointer is on a handle.
  useEffect(() => {
    const c = controlsRef.current;
    if (!c) return;
    return registerGizmo(c);
  }, []);

  // ── Drag start/end: one undo step, freeze the camera ──
  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    const onDraggingChanged = (event: { value?: unknown }) => {
      const isDragging = event.value === true;
      setDragging(isDragging);
      if (isDragging) {
        const ps = latest.current.map(p => ({ ...p }));
        const many = ps.length > 1;
        useUndoStore.getState().checkpoint(
          mode === 'translate' ? (many ? `Mover ${ps.length} posições` : 'Mover posição')
                               : (many ? `Girar ${ps.length} posições` : 'Girar posição'),
        );
        start.current = { points: ps, pivot: many ? centroid(ps) : { x: ps[0].x, y: ps[0].y ?? 0, z: ps[0].z } };
        setLive([]);
        setInteractionState('transforming');
        window.dispatchEvent(new CustomEvent('gizmo-dragging', { detail: true }));
      } else {
        start.current = null;
        requestAnimationFrame(() => {
          setInteractionState('idle');
          window.dispatchEvent(new CustomEvent('gizmo-dragging', { detail: false }));
        });
      }
    };
    controls.addEventListener('dragging-changed', onDraggingChanged);
    return () => controls.removeEventListener('dragging-changed', onDraggingChanged);
  }, [mode, setInteractionState]);

  // ── objectChange: write the new placement ──
  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    const onObjectChange = () => {
      const obj = controls.object as THREE.Object3D | undefined;
      const s0 = start.current;
      if (!obj || !s0) return;
      setLiveAt({ x: obj.position.x, y: obj.position.y, z: obj.position.z });
      if (s0.points.length > 1) {
        if (mode === 'translate') {
          const dx = obj.position.x - s0.pivot.x, dy = obj.position.y - s0.pivot.y, dz = obj.position.z - s0.pivot.z;
          applyUpdates(translateGroup(s0.points, dx, dy, dz));
          setLive([`ΔX ${dx.toFixed(2)} m`, `ΔY ${dy.toFixed(2)} m`, `ΔZ ${dz.toFixed(2)} m`]);
        } else {
          if (obj.rotation.order !== 'YXZ') obj.rotation.reorder('YXZ');
          const angle = THREE.MathUtils.radToDeg(obj.rotation.y);
          applyUpdates(rotateGroupY(s0.points, s0.pivot, angle));
          setLive([`↻ ${normalizeHeading(angle).toFixed(1)}°`]);
        }
        return;
      }
      const id = s0.points[0].id;
      if (mode === 'translate') {
        const x = Math.round(obj.position.x * 100) / 100;
        const y = Math.round(obj.position.y * 100) / 100;
        const z = Math.round(obj.position.z * 100) / 100;
        applyUpdates([{ id, x, y, z }]);
        setLive([`X ${x.toFixed(2)} m`, `Y ${y.toFixed(2)} m`, `Z ${z.toFixed(2)} m`]);
      } else {
        // Read Euler in the order it was written (YXZ) so heading and pitch
        // do not bleed into each other.
        if (obj.rotation.order !== 'YXZ') obj.rotation.reorder('YXZ');
        const heading = Math.round(normalizeHeading(THREE.MathUtils.radToDeg(obj.rotation.y)) * 10) / 10;
        const pitch = Math.round(Math.max(-90, Math.min(90, THREE.MathUtils.radToDeg(obj.rotation.x))) * 10) / 10;
        applyUpdates([{ id, heading, pitch }]);
        setLive([`↻ ${heading.toFixed(1)}°`, `↑ ${pitch.toFixed(1)}°`]);
      }
    };
    controls.addEventListener('objectChange', onObjectChange);
    return () => controls.removeEventListener('objectChange', onObjectChange);
  }, [mode]);

  // ── Effective snap values (Ctrl = precision override) ───────────────
  const snapOn = !ctrlHeld && snap.enabled;

  return (
    <>
      {/* The handles are attached to this group itself (not to a wrapper at
          the world origin), so they sit on the selection and report its
          real coordinates. */}
      <group ref={groupRef} />
      <TransformControls
        ref={controlsRef as never}
        object={groupRef as unknown as MutableRefObject<THREE.Object3D>}
        mode={mode}
        size={gizmoSize}
        space={space}
        // Roll is not a property of a launch position; a group turns only
        // about the vertical axis.
        showX={!(mode === 'rotate' && group)}
        showZ={mode !== 'rotate'}
        translationSnap={snapOn ? snap.translateSnap : undefined}
        rotationSnap={snapOn ? THREE.MathUtils.degToRad(snap.rotateSnap) : undefined}
      />

      {/* ── Live values while dragging ── */}
      {dragging && live.length > 0 && (
        <Html position={[liveAt.x, liveAt.y + 8, liveAt.z]} center style={{ pointerEvents: 'none' }}>
          <div style={{
            background: 'rgba(0,0,0,0.75)', color: '#fff', fontFamily: 'monospace', fontSize: '11px',
            padding: '4px 8px', borderRadius: '4px', border: '1px solid rgba(255,255,255,0.2)',
            whiteSpace: 'nowrap', lineHeight: '1.6',
          }}>
            {group && <div style={{ color: '#aaa', fontSize: '10px' }}>{points.length} posições</div>}
            {live.map(line => <div key={line}>{line}</div>)}
            {ctrlHeld && <div style={{ color: '#ffaa00', fontSize: '10px' }}>Precisão (sem snap)</div>}
            {snapOn && (
              <div style={{ color: '#aaa', fontSize: '10px' }}>
                Snap {mode === 'translate' ? `${snap.translateSnap} m` : `${snap.rotateSnap}°`}
              </div>
            )}
            {!group && <div style={{ color: '#aaa', fontSize: '10px' }}>{space === 'world' ? 'Global' : 'Local'}</div>}
          </div>
        </Html>
      )}
    </>
  );
}

// ─────────────────────────────────────────────────────────────────────
/** Visual helper showing launch direction + ground ring */
function LaunchDirectionHelper({
  position,
}: {
  position: { x: number; y: number; z: number; heading: number; pitch: number };
}) {
  const lineLength = 25;
  const CONE_HEIGHT = 1.2;

  const { origin, end, conePos } = useMemo(() => {
    const o = new THREE.Vector3(position.x, position.y ?? 0, position.z);
    const dir = new THREE.Vector3(0, 1, 0);
    dir.applyAxisAngle(new THREE.Vector3(1, 0, 0), THREE.MathUtils.degToRad(position.pitch ?? 0));
    dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(position.heading ?? 0));
    const e = o.clone().add(dir.multiplyScalar(lineLength));
    // Cone center = end - half height along direction
    const coneCenter = e.clone().sub(dir.normalize().multiplyScalar(CONE_HEIGHT / 2));
    return { origin: o, end: e, conePos: coneCenter };
  }, [position.x, position.y, position.z, position.heading, position.pitch]);

  // Cone rotation: default coneGeometry points +Y, we need to point toward `end`
  const coneQuaternion = useMemo(() => {
    const dir = end.clone().sub(origin).normalize();
    const q = new THREE.Quaternion();
    q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    return q;
  }, [origin, end]);

  return (
    <group>
      <Line
        points={[origin, end]}
        color="#ff6644"
        lineWidth={2}
        dashed
        dashScale={3}
        dashSize={0.8}
        gapSize={0.4}
      />
      <mesh position={conePos} quaternion={coneQuaternion}>
        <coneGeometry args={[0.4, CONE_HEIGHT, 6]} />
        <meshBasicMaterial color="#ff6644" transparent opacity={0.75} />
      </mesh>
    </group>
  );
}

import React, { Suspense, useMemo, useRef, useState, useCallback, useEffect, Component, type ReactNode } from 'react';
import { useGLTF, TransformControls } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { toast } from 'sonner';
import * as THREE from 'three';
import { useSceneStore, type SiteModel } from '@/store/useSceneStore';
import { scenicRotationRadians, scenicRotationDegrees } from '@/lib/viewport/scenicRotation';

class ModelErrorBoundary extends Component<{ children: ReactNode; modelName: string }, { hasError: boolean }> {
  state = { hasError: false };
  static getDerivedStateFromError() { return { hasError: true }; }
  componentDidCatch(err: Error) {
    console.warn(`[SiteModel] Failed to load "${this.props.modelName}":`, err.message);
    toast.error(`Não foi possível renderizar "${this.props.modelName}". Verifique o arquivo e seus recursos.`);
  }
  render() { return this.state.hasError ? null : this.props.children; }
}

function isValidModelUrl(url: string | undefined | null): url is string {
  if (!url || typeof url !== 'string' || url.trim() === '') return false;
  return url.startsWith('blob:') || url.startsWith('http') || url.startsWith('/');
}

function LoadedModel({ model, isSelected }: { model: SiteModel; isSelected: boolean }) {
  const { scene } = useGLTF(model.url);
  const [group, setGroup] = useState<THREE.Group | null>(null);
  const transformRef = useRef<any>(null);
  const { gl } = useThree();

  const selectSiteModel = useSceneStore((s) => s.selectSiteModel);
  const updateSiteModel = useSceneStore((s) => s.updateSiteModel);
  const transformMode = useSceneStore((s) => s.siteModelTransformMode);
  const transformSnap = useSceneStore((s) => s.transformSnap);

  // Clone the object hierarchy only. This renderer does not mutate materials;
  // sharing cached geometries/materials also supports multi-material meshes.
  const cloned = useMemo(() => scene.clone(true), [scene]);

  const handleObjectChange = useCallback(() => {
    if (!group) return;
    const pos = group.position;
    const rot = group.rotation;
    const scl = group.scale;
    if (![pos.x, pos.y, pos.z, rot.x, rot.y, rot.z, scl.x].every(Number.isFinite) || scl.x <= 0) return;
    updateSiteModel(model.id, {
      position: [pos.x, pos.y, pos.z],
      rotation: scenicRotationDegrees([rot.x, rot.y, rot.z]),
      scale: scl.x,
    });
  }, [group, model.id, updateSiteModel]);

  useEffect(() => {
    if (!isSelected || !transformRef.current) return;
    const controls = transformRef.current;
    const onDraggingChanged = (event: { value: boolean }) => {
      const orbitControls = (gl.domElement as any).__r3f_orbit_controls;
      if (orbitControls) orbitControls.enabled = !event.value;
    };
    controls.addEventListener('dragging-changed', onDraggingChanged);
    return () => controls.removeEventListener('dragging-changed', onDraggingChanged);
  }, [isSelected, group, model.visible, gl]);

  if (!model.visible) return null;

  const handleClick = (e: any) => {
    e.stopPropagation();
    selectSiteModel(model.id);
  };

  return (
    <>
      <group
        ref={setGroup}
        position={model.position}
        rotation={scenicRotationRadians(model.rotation)}
        scale={[model.scale, model.scale, model.scale]}
        onClick={handleClick}
        onPointerDown={handleClick}
      >
        <primitive object={cloned} dispose={null} />
      </group>
      {isSelected && group && (
        <TransformControls
          ref={transformRef}
          object={group}
          mode={transformMode}
          onObjectChange={handleObjectChange}
          size={0.8}
          translationSnap={transformSnap.enabled ? transformSnap.translateSnap : null}
          rotationSnap={transformSnap.enabled ? (transformSnap.rotateSnap * Math.PI) / 180 : null}
          scaleSnap={transformSnap.enabled ? transformSnap.scaleSnap : null}
        />
      )}
    </>
  );
}

export default function SiteModelRenderer() {
  const siteModels = useSceneStore((s) => s.siteModels);
  const selectedId = useSceneStore((s) => s.selectedSiteModelId);

  if (!siteModels || siteModels.length === 0) return null;

  return (
    <>
      {siteModels.filter((m) => m.visible && isValidModelUrl(m.url)).map((model) => (
        <ModelErrorBoundary key={JSON.stringify([model.id, model.url])} modelName={model.name}>
          <Suspense fallback={null}>
            <LoadedModel model={model} isSelected={model.id === selectedId} />
          </Suspense>
        </ModelErrorBoundary>
      ))}
    </>
  );
}

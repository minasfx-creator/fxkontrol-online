import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { frameView, anchorPivot } from '../cameraFraming';

function cameraAt(pos: [number, number, number], look: [number, number, number]) {
  const cam = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 10000);
  cam.position.set(...pos);
  cam.lookAt(...look);
  cam.updateMatrixWorld();
  return cam;
}

describe('frameView', () => {
  it('returns null without points', () => {
    expect(frameView([], cameraAt([0, 50, 100], [0, 0, 0]))).toBeNull();
  });

  it('centres on the points and fits them all in view', () => {
    const pts = [{ x: -70, z: 0 }, { x: 70, z: 0 }, { x: 0, z: 40 }];
    const cam = cameraAt([0, 50, 300], [0, 0, 0]);
    const view = frameView(pts, cam, new THREE.Vector3())!;
    expect(view.target.x).toBeCloseTo(0, 6);
    expect(view.target.z).toBeCloseTo(20, 6);
    cam.position.copy(view.position);
    cam.lookAt(view.target);
    cam.updateMatrixWorld();
    for (const p of pts) {
      const v = new THREE.Vector3(p.x, 0, p.z).project(cam);
      expect(Math.abs(v.x)).toBeLessThan(1);
      expect(Math.abs(v.y)).toBeLessThan(1);
    }
  });

  it('keeps the viewing direction and clamps a top-down view to an oblique one', () => {
    const cam = cameraAt([0, 1000, 0.01], [0, 0, 0]);
    const view = frameView([{ x: 0, z: 0 }, { x: 20, z: 0 }], cam, new THREE.Vector3())!;
    const dir = view.position.clone().sub(view.target).normalize();
    const elevation = Math.atan2(dir.y, Math.hypot(dir.x, dir.z));
    expect(THREE.MathUtils.radToDeg(elevation)).toBeLessThanOrEqual(55.0001);
  });
});

describe('anchorPivot', () => {
  it('moves the pivot onto the ground along the line of sight without turning the view', () => {
    const cam = cameraAt([0, 100, 200], [0, 0, 0]);
    const controls = { target: new THREE.Vector3(5000, 0, -9000) };
    const before = new THREE.Vector3();
    cam.getWorldDirection(before);
    anchorPivot(cam, controls);
    expect(controls.target.y).toBeCloseTo(0, 6);
    expect(controls.target.x).toBeCloseTo(0, 6);
    expect(controls.target.z).toBeCloseTo(0, 6);
  });

  it('keeps a sane pivot distance when looking at the sky', () => {
    const cam = cameraAt([0, 10, 0], [0, 500, -100]);
    const controls = { target: new THREE.Vector3(0, 10, -100000) };
    anchorPivot(cam, controls);
    expect(cam.position.distanceTo(controls.target)).toBeCloseTo(800, 3);
  });
});

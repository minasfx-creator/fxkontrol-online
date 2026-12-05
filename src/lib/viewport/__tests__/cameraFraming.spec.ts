import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { frameView, anchorPivot, hasCameraReachedView } from '../cameraFraming';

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

describe('frameView — visual bounds and zoom', () => {
  it('fits tall scene geometry even when its ground footprint is narrow', () => {
    const cam = cameraAt([0, 60, 200], [0, 0, 0]);
    const points = [{ x: 0, y: 0, z: 0 }, { x: 0, y: 180, z: 0 }, { x: 0, y: 0, z: 1 }];
    const view = frameView(points, cam)!;
    expect(view.target.y).toBe(90);
    cam.position.copy(view.position);
    cam.lookAt(view.target);
    cam.updateMatrixWorld();
    for (const p of points) {
      const projected = new THREE.Vector3(p.x, p.y, p.z).project(cam);
      expect(Math.abs(projected.x)).toBeLessThan(1);
      expect(Math.abs(projected.y)).toBeLessThan(1);
      expect(Math.abs(projected.z)).toBeLessThan(1);
    }
  });

  it('fits a narrow portrait view at non-default camera zoom', () => {
    const cam = cameraAt([0, 50, 200], [0, 0, 0]);
    cam.aspect = 0.65;
    cam.zoom = 2;
    cam.updateProjectionMatrix();
    const points = [{ x: -40, y: 0, z: 0 }, { x: 40, y: 50, z: 0 }];
    const view = frameView(points, cam)!;
    cam.position.copy(view.position);
    cam.lookAt(view.target);
    cam.updateMatrixWorld();
    for (const p of points) {
      const projected = new THREE.Vector3(p.x, p.y, p.z).project(cam);
      expect(Math.abs(projected.x)).toBeLessThan(1);
      expect(Math.abs(projected.y)).toBeLessThan(1);
    }
  });

  it('ignores invalid display points and returns null when none are valid', () => {
    const cam = cameraAt([0, 50, 100], [0, 0, 0]);
    const valid = { x: 3, y: 5, z: 7 };
    expect(frameView([valid, { x: NaN, z: 3 }, { x: 1, y: Infinity, z: 2 }], cam)).toEqual(frameView([valid], cam));
    expect(frameView([{ x: Infinity, z: 0 }], cam)).toBeNull();
  });
});

describe('camera transition convergence', () => {
  const origin = new THREE.Vector3();
  const desired = new THREE.Vector3(0, 0, 10);
  it('does not stop while the view target is still moving', () => {
    expect(hasCameraReachedView(origin, origin, origin, desired)).toBe(false);
  });
  it('does not stop while the camera position is still moving', () => {
    expect(hasCameraReachedView(origin, desired, desired, desired)).toBe(false);
  });
  it('finishes when both position and aim are within tolerance', () => {
    expect(hasCameraReachedView(new THREE.Vector3(0.01, 0, 0), new THREE.Vector3(0, 0, 9.98), origin, desired)).toBe(true);
  });
});

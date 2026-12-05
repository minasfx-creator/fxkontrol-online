/** Euler orientation conversion for imported decorative site meshes only.
 * Not used for device orientation, trajectory or operational parameters.
 */
type EulerTuple = [number, number, number];
export function scenicRotationRadians(degrees: EulerTuple): EulerTuple {
  return degrees.map(value => Number.isFinite(value) ? value * (Math.PI / 180) : 0) as EulerTuple;
}
export function scenicRotationDegrees(radians: EulerTuple): EulerTuple {
  return radians.map(value => Number.isFinite(value) ? value * (180 / Math.PI) : 0) as EulerTuple;
}

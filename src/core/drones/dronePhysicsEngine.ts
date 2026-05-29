export interface DroneModel {
  name: string;
  maxSpeed: number;
  maxVerticalSpeed: number;
  acceleration: number;
  verticalAcceleration: number;
  mass: number;
  windSensitivity: number;
  /** Usable battery energy in watt-hours. Optional — enables flight-time estimation. */
  batteryWh?: number;
  /** Electrical power (watts) required to hover. */
  hoverPowerW?: number;
  /** Electrical power (watts) at full horizontal speed. */
  maxPowerW?: number;
}

/**
 * Height-and-time-varying wind. Models gusts (sinusoidal spikes) and shear
 * (wind strengthens with altitude). Use with sampleWindAtAltitude().
 */
export interface WindModel {
  baseX: number;
  baseY: number;
  baseZ: number;
  /** Gust amplitude as a fraction of base (0.5 = ±50% spikes). */
  gustMagnitude: number;
  /** Gust oscillation frequency in Hz. */
  gustFrequency: number;
  /** Altitude (m) at which wind is ~30% stronger than ground (shear reference). */
  shearAltitude: number;
}

export interface DroneState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  tx: number;
  ty: number;
  tz: number;
  heading: number;
  model: DroneModel;
}

export interface Waypoint {
  x: number;
  y: number;
  z: number;
}

export interface WaypointValidationResult extends Waypoint {
  valid: boolean;
  reason?: string;
}

export const DRONE_MODELS: Record<string, DroneModel> = {
  show_drone_light: {
    name: 'Show Drone Light',
    maxSpeed: 12,
    maxVerticalSpeed: 5,
    acceleration: 8,
    verticalAcceleration: 4,
    mass: 1.2,
    windSensitivity: 0.6,
    // ~ typical light show drone (e.g. class similar to a 4S 1.5Ah pack)
    batteryWh: 22,
    hoverPowerW: 90,
    maxPowerW: 180,
  },
  show_drone_heavy: {
    name: 'Show Drone Heavy',
    maxSpeed: 9,
    maxVerticalSpeed: 4,
    acceleration: 5,
    verticalAcceleration: 3,
    mass: 3.5,
    windSensitivity: 0.4,
    batteryWh: 60,
    hoverPowerW: 240,
    maxPowerW: 480,
  },
  racing_drone: {
    name: 'Racing Drone',
    maxSpeed: 28,
    maxVerticalSpeed: 10,
    acceleration: 18,
    verticalAcceleration: 8,
    mass: 0.9,
    windSensitivity: 0.8,
    batteryWh: 18,
    hoverPowerW: 150,
    maxPowerW: 600,
  },
  cargo_drone: {
    name: 'Cargo Drone',
    maxSpeed: 6,
    maxVerticalSpeed: 2.5,
    acceleration: 3,
    verticalAcceleration: 1.5,
    mass: 8,
    windSensitivity: 0.3,
    batteryWh: 130,
    hoverPowerW: 520,
    maxPowerW: 900,
  },
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function clampMagnitude(x: number, z: number, max: number): [number, number] {
  const speed = Math.hypot(x, z);
  if (speed <= max || speed === 0) return [x, z];
  const scale = max / speed;
  return [x * scale, z * scale];
}

export function createDroneState(
  x: number,
  y: number,
  z: number,
  modelKey = 'show_drone_light',
): DroneState {
  const model = DRONE_MODELS[modelKey] ?? DRONE_MODELS.show_drone_light;
  return {
    x,
    y,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    tx: x,
    ty: y,
    tz: z,
    heading: 0,
    model,
  };
}

export function stepDronePhysics(
  drone: DroneState,
  dt: number,
  wind: [number, number, number] = [0, 0, 0],
): boolean {
  const dx = drone.tx - drone.x;
  const dy = drone.ty - drone.y;
  const dz = drone.tz - drone.z;
  const distance = Math.hypot(dx, dy, dz);
  const arrived = distance <= 0.5;

  if (arrived) {
    drone.vx *= 0.5;
    drone.vy *= 0.5;
    drone.vz *= 0.5;
  } else {
    const horizontalDistance = Math.hypot(dx, dz);
    if (horizontalDistance > 0) {
      drone.vx += (dx / horizontalDistance) * drone.model.acceleration * dt;
      drone.vz += (dz / horizontalDistance) * drone.model.acceleration * dt;
    }

    if (dy !== 0) {
      drone.vy += Math.sign(dy) * drone.model.verticalAcceleration * dt;
    }
  }

  drone.vx += (wind[0] * drone.model.windSensitivity / drone.model.mass) * dt;
  drone.vy += (wind[1] * drone.model.windSensitivity / drone.model.mass) * dt;
  drone.vz += (wind[2] * drone.model.windSensitivity / drone.model.mass) * dt;

  [drone.vx, drone.vz] = clampMagnitude(drone.vx, drone.vz, drone.model.maxSpeed);
  drone.vy = clamp(drone.vy, -drone.model.maxVerticalSpeed, drone.model.maxVerticalSpeed);

  drone.x += drone.vx * dt;
  drone.y = Math.max(0.1, drone.y + drone.vy * dt);
  drone.z += drone.vz * dt;

  const horizontalSpeed = Math.hypot(drone.vx, drone.vz);
  if (horizontalSpeed > 0.1) {
    drone.heading = Math.atan2(drone.vx, drone.vz);
  }

  return arrived;
}

export function validateWaypointTransition(
  from: Waypoint,
  to: Waypoint,
  timeDelta: number,
  model: DroneModel,
): WaypointValidationResult {
  if (timeDelta <= 0) {
    return { ...from, valid: false, reason: 'Invalid time delta' };
  }

  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dz = to.z - from.z;
  const horizontalDistance = Math.hypot(dx, dz);
  const horizontalSpeed = horizontalDistance / timeDelta;
  const verticalSpeed = Math.abs(dy) / timeDelta;

  let x = to.x;
  let y = to.y;
  let z = to.z;
  let valid = true;
  let reason: string | undefined;

  if (horizontalSpeed > model.maxSpeed) {
    const maxDistance = model.maxSpeed * timeDelta;
    const scale = horizontalDistance === 0 ? 0 : maxDistance / horizontalDistance;
    x = from.x + dx * scale;
    z = from.z + dz * scale;
    valid = false;
    reason = 'Speed exceeds model maxSpeed';
  }

  if (verticalSpeed > model.maxVerticalSpeed) {
    y = from.y + Math.sign(dy) * model.maxVerticalSpeed * timeDelta;
    valid = false;
    reason = reason ?? 'Vertical speed exceeds model maxVerticalSpeed';
  }

  return { valid, reason, x, y, z };
}

/**
 * Estimate hover-limited flight time (seconds) for a drone model.
 * Uses an average of hover and full-speed power as a conservative cruise estimate.
 * Returns Infinity if the model has no battery data (back-compat).
 */
export function estimateFlightTimeSeconds(model: DroneModel): number {
  if (!model.batteryWh || !model.hoverPowerW) return Infinity;
  const cruisePowerW = (model.hoverPowerW + (model.maxPowerW ?? model.hoverPowerW * 2)) * 0.5;
  return (model.batteryWh / cruisePowerW) * 3600;
}

/**
 * Sample wind velocity at a given altitude and time, including gusts and shear.
 * Shear: wind grows ~30% per shearAltitude metres of height.
 * Gusts: sinusoidal modulation at gustFrequency, amplitude gustMagnitude.
 */
export function sampleWindAtAltitude(
  wind: WindModel,
  altitude: number,
  time: number,
): [number, number, number] {
  const shearFactor = 1 + (Math.max(0, altitude) / Math.max(1, wind.shearAltitude)) * 0.3;
  const gust = wind.gustMagnitude * Math.sin(time * wind.gustFrequency * Math.PI * 2);
  return [
    wind.baseX * shearFactor * (1 + gust),
    wind.baseY * (1 + gust * 0.3),       // vertical gusts are weaker
    wind.baseZ * shearFactor * (1 + gust),
  ];
}

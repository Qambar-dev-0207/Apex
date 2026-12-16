import * as THREE from "three";

export const DESKTOP_MIN_FILL_FRACTION = 0.40;
export const MOBILE_MIN_FILL_FRACTION = 0.85;
export const MAX_FILL_DELTA_PER_001 = 0.08;

export interface ShotFraming {
  target: [number, number, number];
  /** Azimuth in radians around +Y from +Z (positive orbits right) */
  yaw: number;
  /** Elevation in radians above XZ desk plane (0 = horizon, PI/2 = straight down) */
  pitch: number;
  /** Roll in radians around view axis */
  roll: number;
  /** Vertical field of view in degrees */
  fov: number;
  /** Projected sheet-stack width / viewport width on desktop (>= 768px) */
  fillFraction: number;
  /** Projected sheet-stack width / viewport width on portrait mobile (< 768px) */
  mobileFillFraction: number;
  /** Screen-space horizontal shift fraction (-0.25..+0.25) used in static/test framing */
  viewOffsetX: number;
  /** Screen-space vertical shift fraction */
  viewOffsetY: number;
  /** Optional explicit opt-out comment/flag if a shot intentionally cuts faster than 8%/0.01 */
  deliberateMove?: boolean;
  /** Optional opt-out explanation if a shot intentionally breaks the fillFraction clamp */
  fillClampOptOutReason?: string;
}

export interface SolvedCamera {
  cameraPos: [number, number, number];
  target: [number, number, number];
  fov: number;
  roll: number;
  distance: number;
  viewOffsetPx: [number, number];
  targetFillFraction: number;
  achievedFillFraction: number;
  projectedStack: {
    left: number;
    top: number;
    right: number;
    bottom: number;
    width: number;
    height: number;
  };
}

// Physical world-space extents of the sheet stack mesh (BoxGeometry(3.2, 0.022, 2.15), stack y in [-0.15, +0.04])
export const STACK_HALF_W = 1.6;
export const STACK_HALF_D = 1.075;
export const STACK_MIN_Y = -0.15;
export const STACK_MAX_Y = 0.04;

const STACK_CORNERS: readonly [number, number, number][] = [
  [-STACK_HALF_W, STACK_MIN_Y, -STACK_HALF_D],
  [STACK_HALF_W, STACK_MIN_Y, -STACK_HALF_D],
  [-STACK_HALF_W, STACK_MAX_Y, -STACK_HALF_D],
  [STACK_HALF_W, STACK_MAX_Y, -STACK_HALF_D],
  [-STACK_HALF_W, STACK_MIN_Y, STACK_HALF_D],
  [STACK_HALF_W, STACK_MIN_Y, STACK_HALF_D],
  [-STACK_HALF_W, STACK_MAX_Y, STACK_HALF_D],
  [STACK_HALF_W, STACK_MAX_Y, STACK_HALF_D],
];

const _cam = new THREE.PerspectiveCamera();
const _vec = new THREE.Vector3();
const _target = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

export function lerpScalar(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Pure framing interpolator — always interpolates spherical/framing parameters
 * rather than raw Cartesian positions so arcs orbit at controlled fillFraction.
 */
export function interpolateFraming(a: ShotFraming, b: ShotFraming, t: number): ShotFraming {
  return {
    target: [
      lerpScalar(a.target[0], b.target[0], t),
      lerpScalar(a.target[1], b.target[1], t),
      lerpScalar(a.target[2], b.target[2], t),
    ],
    yaw: lerpScalar(a.yaw, b.yaw, t),
    pitch: lerpScalar(a.pitch, b.pitch, t),
    roll: lerpScalar(a.roll, b.roll, t),
    fov: lerpScalar(a.fov, b.fov, t),
    fillFraction: lerpScalar(a.fillFraction, b.fillFraction, t),
    mobileFillFraction: lerpScalar(a.mobileFillFraction, b.mobileFillFraction, t),
    viewOffsetX: lerpScalar(a.viewOffsetX, b.viewOffsetX, t),
    viewOffsetY: lerpScalar(a.viewOffsetY, b.viewOffsetY, t),
    deliberateMove: a.deliberateMove || b.deliberateMove,
    fillClampOptOutReason: a.fillClampOptOutReason || b.fillClampOptOutReason,
  };
}

function projectStack(
  cam: THREE.PerspectiveCamera,
  vw: number,
  vh: number,
  subjectYawY: number
): SolvedCamera["projectedStack"] {
  const cosY = Math.cos(subjectYawY);
  const sinY = Math.sin(subjectYawY);
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (let i = 0; i < 8; i++) {
    const [cx, cy, cz] = STACK_CORNERS[i];
    // Rotate around world Y matching subjectGroupRef.rotation.y
    const wx = cx * cosY + cz * sinY;
    const wz = -cx * sinY + cz * cosY;
    _vec.set(wx, cy, wz).project(cam);
    const sx = (_vec.x * 0.5 + 0.5) * vw;
    const sy = (-_vec.y * 0.5 + 0.5) * vh;
    if (sx < minX) minX = sx;
    if (sx > maxX) maxX = sx;
    if (sy < minY) minY = sy;
    if (sy > maxY) maxY = sy;
  }

  return {
    left: minX,
    top: minY,
    right: maxX,
    bottom: maxY,
    width: Math.max(0, maxX - minX),
    height: Math.max(0, maxY - minY),
  };
}

/**
 * Deterministically solves camera position and distance from framing parameters
 * so sheet-stack projected width / vw equals fillFraction without pull-back drift.
 */
export function solveCameraFromFraming(
  framing: ShotFraming,
  vw: number,
  vh: number,
  options?: {
    subjectYawY?: number;
    shakeOffset?: readonly [number, number, number];
    /** Optional target screen center in pixels (e.g. live [data-stage] center); defaults to viewOffset fraction */
    screenCenterOverride?: [number, number];
  }
): SolvedCamera {
  const safeW = Math.max(1, vw);
  const safeH = Math.max(1, vh);
  const aspect = safeW / safeH;
  const isPortrait = aspect < 0.85;
  const isMobile = safeW < 768 || isPortrait;

  const rawFill = isMobile ? framing.mobileFillFraction : framing.fillFraction;
  const minClamp = isMobile ? MOBILE_MIN_FILL_FRACTION : DESKTOP_MIN_FILL_FRACTION;
  const targetFill = framing.fillClampOptOutReason
    ? Math.max(0.15, rawFill)
    : Math.max(minClamp, rawFill);
  const stageWidth = isPortrait ? Math.max(200, safeW - 32) : safeW;

  const subjectYawY = options?.subjectYawY ?? 0;
  const shake = options?.shakeOffset ?? [0, 0, 0];

  // Clamp pitch just under PI/2 to keep world +Y lookAt basis orthonormal
  const safePitch = THREE.MathUtils.clamp(framing.pitch, 0.25, 1.54);
  const cosP = Math.cos(safePitch);
  _dir.set(
    cosP * Math.sin(framing.yaw),
    Math.sin(safePitch),
    cosP * Math.cos(framing.yaw)
  ).normalize();

  _target.set(framing.target[0], framing.target[1], framing.target[2]);

  // Initial analytic distance estimate from effective yawed stack width and vertical FOV
  const effHalfW =
    STACK_HALF_W * Math.abs(Math.cos(framing.yaw - subjectYawY)) +
    STACK_HALF_D * Math.abs(Math.sin(framing.yaw - subjectYawY));
  const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(framing.fov * 0.5));
  let dist = Math.max(
    1.8,
    effHalfW / Math.max(0.05, targetFill * tanHalfFov * aspect)
  );

  _cam.fov = framing.fov;
  _cam.aspect = aspect;
  _cam.near = 0.1;
  _cam.far = 50;
  _cam.up.set(0, 1, 0);

  // 3 pure perspective-projection refinements -> < 0.02% fill error
  for (let pass = 0; pass < 3; pass++) {
    _cam.clearViewOffset();
    _cam.position.copy(_target).addScaledVector(_dir, dist);
    _cam.lookAt(_target);
    if (framing.roll !== 0) _cam.rotateZ(framing.roll);
    _cam.updateMatrixWorld();
    _cam.updateProjectionMatrix();

    const pBox = projectStack(_cam, safeW, safeH, subjectYawY);
    if (pBox.width > 1) {
      dist = Math.max(1.8, dist * (pBox.width / (targetFill * stageWidth)));
    }
  }

  // Compute horizontal camera-right axis so screen placement pans camera+target in world space
  // (avoids setViewOffset frustum shear which misaligns @react-three/drei <Html transform> controls)
  _right.crossVectors(_up, _dir).normalize();
  if (framing.roll !== 0) {
    _right.applyAxisAngle(_dir, framing.roll);
  }

  _cam.clearViewOffset();
  _cam.fov = framing.fov;
  _cam.aspect = aspect;
  _cam.near = 0.1;
  _cam.far = 50;
  _cam.up.set(0, 1, 0);

  // Measure centered projection at solved distance first
  _cam.position
    .set(
      _target.x + _dir.x * dist + shake[0],
      _target.y + _dir.y * dist + shake[1],
      _target.z + _dir.z * dist + shake[2]
    );
  _target.set(
    framing.target[0] + shake[0] * 0.25,
    framing.target[1] + shake[1] * 0.25,
    framing.target[2] + shake[2] * 0.25
  );
  _cam.lookAt(_target);
  if (framing.roll !== 0) _cam.rotateZ(framing.roll);
  _cam.updateMatrixWorld();
  _cam.updateProjectionMatrix();

  const centeredBox = projectStack(_cam, safeW, safeH, subjectYawY);
  const centeredCx = (centeredBox.left + centeredBox.right) * 0.5;

  // Desired screen X center (portrait centered over stage, desktop uses viewOffsetX)
  let desiredCx = safeW * (0.5 + (isMobile ? 0 : framing.viewOffsetX));
  if (options?.screenCenterOverride) {
    desiredCx = options.screenCenterOverride[0];
  }

  // Clamp desired center so projected stack stays strictly inside [8px .. vw - 8px]
  const margin = 8;
  const halfProjW = centeredBox.width * 0.5;
  if (halfProjW + margin <= safeW * 0.5) {
    desiredCx = THREE.MathUtils.clamp(desiredCx, halfProjW + margin, safeW - halfProjW - margin);
  } else {
    desiredCx = safeW * 0.5;
  }

  // Portrait stage/card vertical contract: use setViewOffset to fit subject cleanly inside top ~56svh stage
  let viewOffsetY = 0;
  if (isPortrait) {
    const centeredCy = (centeredBox.top + centeredBox.bottom) * 0.5;
    const defaultStageCy = safeH * 0.32;
    const desiredCy = options?.screenCenterOverride?.[1] ?? defaultStageCy;
    const maxUpShift = centeredBox.top - Math.round(safeH * 0.085);
    const rawShiftUp = centeredCy - desiredCy;
    const clampedShiftUp = Math.max(0, Math.min(rawShiftUp, Math.max(0, maxUpShift)));
    viewOffsetY = Math.round(clampedShiftUp);
  }

  // Truck camera + target along camera-right axis so centeredCx aligns with desiredCx with zero shear
  const pxOffset = desiredCx - centeredCx;
  const frustumW = 2 * dist * tanHalfFov * aspect;
  const worldTruckX = -(pxOffset / safeW) * frustumW;

  _cam.position.addScaledVector(_right, worldTruckX);
  _target.addScaledVector(_right, worldTruckX);
  _cam.lookAt(_target);
  if (framing.roll !== 0) _cam.rotateZ(framing.roll);
  if (isPortrait && viewOffsetY !== 0) {
    _cam.setViewOffset(safeW, safeH, 0, viewOffsetY, safeW, safeH);
  } else {
    _cam.clearViewOffset();
  }
  _cam.updateMatrixWorld();
  _cam.updateProjectionMatrix();

  const finalBox = projectStack(_cam, safeW, safeH, subjectYawY);

  return {
    cameraPos: [_cam.position.x, _cam.position.y, _cam.position.z],
    target: [_target.x, _target.y, _target.z],
    fov: framing.fov,
    roll: framing.roll,
    distance: dist,
    viewOffsetPx: [0, viewOffsetY],
    targetFillFraction: targetFill,
    achievedFillFraction: finalBox.width / stageWidth,
    projectedStack: finalBox,
  };
}

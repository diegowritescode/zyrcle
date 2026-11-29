// Where everything is at story time t: the camera, the person's pose and the bottle.
// All of it is a pure function of t, so scrolling back plays the story backwards exactly.
import { Vector3 } from "three";
import { ease, seg, smooth } from "../story";

export const BIN_X = 4.2; // the smart bin the bottle lands in
export const BIN_MOUTH = new Vector3(BIN_X, 1.2, 0);
export const RELEASE_T = 1.62;
export const LAND_T = 2.3;

// ---------- Camera ----------
type Shot = { t: number; pos: [number, number, number]; target: [number, number, number] };

const SHOTS: Shot[] = [
  { t: 0.5, pos: [-3.8, 3.4, 13.2], target: [2.4, 1.15, 0] },
  { t: 1.0, pos: [-3.2, 2.6, 9.6], target: [2.0, 1.15, 0] },
  { t: 1.38, pos: [-2.4, 1.75, 6.2], target: [1.2, 1.25, 0] },
  { t: 1.62, pos: [-2.0, 1.95, 5.6], target: [1.5, 1.45, 0] },
  { t: 2.45, pos: [2.5, 1.18, 1.45], target: [3.9, 0.85, 0.08] },
  { t: 2.95, pos: [2.42, 1.22, 1.55], target: [3.9, 0.86, 0.08] },
  { t: 3.2, pos: [-2.35, 1.8, 2.75], target: [-0.58, 1.35, -0.67] },
  { t: 3.95, pos: [-2.75, 1.95, 3.1], target: [-0.6, 1.35, -0.7] },
  { t: 4.4, pos: [-6, 12, 17], target: [6, 0.5, 1] },
  { t: 4.7, pos: [-1, 30, 25], target: [9, 0, 2.5] },
  { t: 5.0, pos: [-0.6, 30.5, 25.4], target: [9.1, 0, 2.6] },
];

const a = new Vector3();
const b = new Vector3();
const follow = new Vector3();
const look = new Vector3();
const offA = new Vector3(-0.4, 1.4, 6.8);
const offB = new Vector3(-1.2, 0.9, 4.2);

export function cameraAt(t: number, pos: Vector3, target: Vector3, bottle: Vector3, k: number) {
  let i = 0;
  while (i < SHOTS.length - 2 && t > SHOTS[i + 1].t) i++;
  const s0 = SHOTS[i];
  const s1 = SHOTS[i + 1];
  const u = smooth(seg(t, s0.t, s1.t));
  pos.lerpVectors(a.fromArray(s0.pos), b.fromArray(s1.pos), u);
  target.lerpVectors(a.fromArray(s0.target), b.fromArray(s1.target), u);

  // While the bottle flies, the camera rides along beside it and keeps it in the middle.
  const w = ease(t, 1.6, 1.74) * (1 - ease(t, 2.26, 2.45));
  if (w > 0) {
    const f = seg(t, RELEASE_T, LAND_T);
    follow.lerpVectors(offA, offB, f).add(bottle);
    pos.lerp(follow, w);
    look.lerpVectors(bottle, BIN_MOUTH, 0.35);
    target.lerp(look, w);
  }
  // Portrait screens see less sideways, so the camera steps back along its own line of sight.
  if (k !== 1) pos.sub(target).multiplyScalar(k).add(target);
}

// ---------- Bottle ----------
export const releasePoint = new Vector3(0.3, 2.0, 0.32); // overwritten from the rig at start-up

export function bottleAt(t: number, out: Vector3) {
  const u = seg(t, RELEASE_T, LAND_T);
  out.lerpVectors(releasePoint, BIN_MOUTH, u);
  out.y += 4 * u * (1 - u) * 1.25;
  out.y -= ease(t, LAND_T, LAND_T + 0.08) * 0.55;
  return out;
}

// ---------- Person ----------
export type Pose = {
  rootX: number;
  hipY: number;
  twist: number;
  lean: number;
  head: number;
  rUp: number;
  rOut: number;
  rFore: number;
  lUp: number;
  lOut: number;
  lFore: number;
  rThigh: number;
  rShin: number;
  lThigh: number;
  lShin: number;
};

const TAU = Math.PI * 2;
const P = (p: Partial<Pose>): Pose => ({
  rootX: 0, hipY: 0, twist: 0, lean: 0, head: 0,
  rUp: 0.1, rOut: 0.1, rFore: 0.45,
  lUp: -0.05, lOut: 0.1, lFore: 0.2,
  rThigh: 0, rShin: 0, lThigh: 0, lShin: 0,
  ...p,
});

// Arm angles keep turning the same way through a whole circle, so the throw never unwinds.
const POSES: { t: number; pose: Pose }[] = [
  { t: 1.1, pose: P({}) },
  {
    t: 1.46,
    pose: P({
      twist: -0.62, lean: 0.14, head: 0.05,
      rUp: -2.35, rOut: 0.28, rFore: 1.25,
      lUp: 1.45, lOut: 0.2, lFore: 0.25,
      rThigh: -0.12, rShin: -0.1, lThigh: 0.42, lShin: -0.55, hipY: -0.02,
    }),
  },
  {
    t: RELEASE_T,
    pose: P({
      rootX: 0.12, twist: 0.38, lean: -0.16, head: -0.05,
      rUp: -3.55, rOut: 0.12, rFore: 0.3,
      lUp: -0.35, lOut: 0.25, lFore: 1.2,
      rThigh: -0.42, rShin: -0.55, lThigh: 0.38, lShin: -0.12, hipY: -0.05,
    }),
  },
  {
    t: 1.8,
    pose: P({
      rootX: 0.2, twist: 0.52, lean: -0.3, head: -0.12,
      rUp: -5.15, rOut: 0.1, rFore: 0.2,
      lUp: -0.6, lOut: 0.3, lFore: 1.0,
      rThigh: -0.3, rShin: -0.95, lThigh: 0.3, lShin: -0.15, hipY: -0.07,
    }),
  },
  { t: 2.45, pose: P({ rootX: 0.2, rUp: 0.1 - TAU, rFore: 0.3 }) },
  {
    t: 3.05,
    pose: P({
      rootX: 0.2, lean: -0.06, head: -0.42,
      rUp: 0.42 - TAU, rOut: 0.18, rFore: 1.55,
      lUp: 0.28, lOut: 0.2, lFore: 1.35,
    }),
  },
];

const KEYS = Object.keys(POSES[0].pose) as (keyof Pose)[];

export function poseAt(t: number, out: Pose) {
  let i = 0;
  while (i < POSES.length - 2 && t > POSES[i + 1].t) i++;
  const p0 = POSES[i].pose;
  const p1 = POSES[i + 1].pose;
  const u = smooth(seg(t, POSES[i].t, POSES[i + 1].t));
  for (const key of KEYS) out[key] = p0[key] + (p1[key] - p0[key]) * u;
  return out;
}

export const emptyPose = (): Pose => P({});

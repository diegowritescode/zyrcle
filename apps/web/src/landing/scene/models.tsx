// Every object in the world, built in code from simple low-poly shapes (no downloaded models),
// so the whole scene weighs a few kilobytes and keeps one consistent "maqueta" style.
import { forwardRef, useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import {
  CapsuleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Object3D,
  Quaternion,
  Shape,
  SphereGeometry,
  Texture,
  Vector3,
} from "three";
import { bottleGeometry, capGeometry, chamferBox, mat, pavingTexture, stickerTexture } from "./geo";
import type { Pose } from "./timeline";
import { BIN_COLORS, C } from "./palette";
import { ROUTE, ROUTE_DASHES } from "./route";



// ---------------- Ground, plaza and paths ----------------

export function Ground() {
  const paving = useMemo(() => {
    const t = pavingTexture();
    t.repeat.set(22, 12);
    return t;
  }, []);
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[220, 220]} />
        <meshStandardMaterial color={C.ground} roughness={1} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[3, 0.012, -1.2]} receiveShadow>
        <planeGeometry args={[22, 12]} />
        <meshStandardMaterial map={paving} roughness={0.95} />
      </mesh>
      {/* Steps up to the main hall */}
      <mesh position={[3, 0.1, -6.9]} receiveShadow castShadow material={mat(C.stone)}>
        <boxGeometry args={[9, 0.2, 1.2]} />
      </mesh>
      <mesh position={[3, 0.28, -7.55]} receiveShadow castShadow material={mat(C.stone)}>
        <boxGeometry args={[8.4, 0.2, 0.9]} />
      </mesh>
      <Path from={[13.5, 0.5]} to={[17.5, 7.2]} width={1.8} />
      <Path from={[8, 4.6]} to={[14.2, 6.2]} width={1.8} />
      <Path from={[-7.8, -1.2]} to={[-14, 4]} width={1.6} />
      <Path from={[3, 4.8]} to={[3, 12]} width={2.2} />
    </group>
  );
}

function Path({ from, to, width }: { from: [number, number]; to: [number, number]; width: number }) {
  const dx = to[0] - from[0];
  const dz = to[1] - from[1];
  const len = Math.hypot(dx, dz);
  return (
    <mesh
      rotation={[-Math.PI / 2, 0, -Math.atan2(dz, dx)]}
      position={[(from[0] + to[0]) / 2, 0.008, (from[1] + to[1]) / 2]}
      receiveShadow
    >
      <planeGeometry args={[len, width]} />
      <meshStandardMaterial color={C.path} roughness={1} />
    </mesh>
  );
}

// ---------------- Buildings ----------------

function gable(w: number, h: number, d: number) {
  const s = new Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(0, h);
  s.closePath();
  const g = new ExtrudeGeometry(s, { depth: d, bevelEnabled: false });
  g.translate(0, 0, -d / 2);
  return g;
}

export function MainHall() {
  const pediment = useMemo(() => gable(7.6, 1.3, 0.6), []);
  const windows: [number, number][] = [];
  for (let row = 0; row < 2; row++)
    for (let i = 0; i < 12; i++) {
      const x = -5 + i * 1.3 + 3;
      if (x > -0.4 && x < 6.4 && row === 0) continue; // behind the portico
      windows.push([x, 1.6 + row * 1.7]);
    }
  return (
    <group>
      {/* Brick body, the way many campuses in Medellín are built */}
      <mesh position={[3, 2.6, -10.6]} castShadow receiveShadow material={mat(C.brick)}>
        <boxGeometry args={[17, 5.2, 4.6]} />
      </mesh>
      <mesh position={[3, 5.32, -10.6]} castShadow material={mat(C.stone)}>
        <boxGeometry args={[17.4, 0.25, 5]} />
      </mesh>
      {windows.map(([x, y], i) => (
        <mesh key={i} position={[x, y, -8.27]} material={mat(C.glass, { rough: 0.4 })}>
          <boxGeometry args={[0.7, 1.05, 0.06]} />
        </mesh>
      ))}
      {/* Portico */}
      <mesh position={[3, 0.5, -7.95]} castShadow receiveShadow material={mat(C.stone)}>
        <boxGeometry args={[7.8, 0.25, 1.5]} />
      </mesh>
      {Array.from({ length: 6 }, (_, i) => (
        <mesh key={i} position={[-0.3 + i * 1.32, 2.4, -7.5]} castShadow material={mat(C.stone)}>
          <cylinderGeometry args={[0.2, 0.24, 3.6, 8]} />
        </mesh>
      ))}
      <mesh position={[3, 4.38, -7.95]} castShadow material={mat(C.stone)}>
        <boxGeometry args={[7.8, 0.55, 1.5]} />
      </mesh>
      <mesh geometry={pediment} position={[3, 4.65, -7.95]} castShadow material={mat(C.stone)} />
      <mesh position={[3, 2.2, -8.33]} material={mat(C.dark)}>
        <boxGeometry args={[1.6, 2.6, 0.08]} />
      </mesh>
      {/* A modern lab block and a library */}
      <group position={[-10.5, 0, -7]} rotation-y={0.32}>
        <mesh position={[0, 3.6, 0]} castShadow receiveShadow material={mat("#e6e9e0")}>
          <boxGeometry args={[6, 7.2, 5]} />
        </mesh>
        {Array.from({ length: 9 }, (_, i) => (
          <mesh key={i} position={[-2.6 + i * 0.65, 3.6, 2.56]} castShadow material={mat(C.forestLight)}>
            <boxGeometry args={[0.12, 7, 0.24]} />
          </mesh>
        ))}
        <mesh position={[0, 7.3, 0]} material={mat(C.stone)}>
          <boxGeometry args={[6.2, 0.2, 5.2]} />
        </mesh>
      </group>
      <group position={[16, 0, -8]} rotation-y={-0.3}>
        <mesh position={[0, 1.8, 0]} castShadow receiveShadow material={mat(C.stone)}>
          <boxGeometry args={[7, 3.6, 5]} />
        </mesh>
        <mesh position={[0, 3.7, 0]} material={mat(C.forestLight)}>
          <boxGeometry args={[7.2, 0.25, 5.2]} />
        </mesh>
        <mesh position={[0, 1.7, 2.52]} material={mat(C.glass, { rough: 0.35 })}>
          <boxGeometry args={[6, 1.7, 0.06]} />
        </mesh>
      </group>
    </group>
  );
}

// ---------------- Trees ----------------

function rng(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

function blocked(x: number, z: number) {
  if (x > -9 && x < 15 && z > -8 && z < 5.4) return true; // plaza and hall front
  if (x > -14 && x < 20 && z > -13.5 && z < -4.5) return true; // buildings
  if (x > 13 && x < 24 && z > 4 && z < 14) return true; // collection center
  if (x > 1.5 && x < 4.5 && z > 4.5) return true; // south path
  if (x > 6 && x < 18 && z > 2.5 && z < 9) return true; // route
  if (x > -9 && x < 10 && z > 5 && z < 18) return true; // keep the hero camera's view clear
  return false;
}

export function Trees() {
  const trunks = useRef<InstancedMesh>(null);
  const crowns = useRef<InstancedMesh>(null);
  const spots = useMemo(() => {
    const r = rng(7);
    const out: { x: number; z: number; s: number; tone: number }[] = [];
    let guard = 0;
    while (out.length < 64 && guard++ < 4000) {
      const x = -30 + r() * 62;
      const z = -22 + r() * 44;
      if (blocked(x, z)) continue;
      if (out.some((o) => Math.hypot(o.x - x, o.z - z) < 2.4)) continue;
      out.push({ x, z, s: 0.75 + r() * 0.6, tone: r() });
    }
    // Two rows framing the plaza
    for (let i = 0; i < 5; i++) {
      out.push({ x: -8.2, z: -4 + i * 2.2, s: 0.85, tone: 0.2 });
      out.push({ x: 14.3, z: -4 + i * 2.2, s: 0.85, tone: 0.6 });
    }
    return out;
  }, []);

  useLayoutEffect(() => {
    const m = new Matrix4();
    const q = new Quaternion();
    const tones = [new Color(C.forest), new Color(C.forestLight), new Color("#6d9a3a")];
    spots.forEach((s, i) => {
      m.compose(new Vector3(s.x, 0.6 * s.s, s.z), q, new Vector3(s.s, s.s, s.s));
      trunks.current!.setMatrixAt(i, m);
      q.setFromAxisAngle(new Vector3(0, 1, 0), s.tone * 6);
      m.compose(new Vector3(s.x, 1.85 * s.s, s.z), q, new Vector3(s.s, s.s * 1.15, s.s));
      crowns.current!.setMatrixAt(i, m);
      crowns.current!.setColorAt(i, tones[Math.floor(s.tone * 3) % 3]);
    });
    trunks.current!.instanceMatrix.needsUpdate = true;
    crowns.current!.instanceMatrix.needsUpdate = true;
    if (crowns.current!.instanceColor) crowns.current!.instanceColor.needsUpdate = true;
  }, [spots]);

  const crownGeo = useMemo(() => new IcosahedronGeometry(0.95, 0), []);
  const trunkGeo = useMemo(() => new CylinderGeometry(0.09, 0.13, 1.2, 5), []);
  const crownMat = useMemo(() => new MeshStandardMaterial({ flatShading: true, roughness: 0.95 }), []);
  return (
    <group>
      <instancedMesh ref={trunks} args={[trunkGeo, mat(C.wood), spots.length]} castShadow />
      <instancedMesh ref={crowns} args={[crownGeo, crownMat, spots.length]} castShadow />
    </group>
  );
}

// ---------------- Street furniture ----------------

export function Furniture() {
  const lamps: [number, number][] = [[-6, 3.6], [12.5, -3], [-6.5, -5], [10.5, 4.2]];
  const benches: [number, number, number][] = [[-4.6, 3.3, 0], [8.4, 3.3, 0], [-6.6, -1.2, Math.PI / 2]];
  return (
    <group>
      {lamps.map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, 1.6, 0]} castShadow material={mat(C.dark)}>
            <cylinderGeometry args={[0.04, 0.06, 3.2, 6]} />
          </mesh>
          <mesh position={[0, 3.25, 0]} material={mat("#fff6dc", { emissive: "#6b5a2a" })}>
            <boxGeometry args={[0.3, 0.16, 0.3]} />
          </mesh>
        </group>
      ))}
      {benches.map(([x, z, r], i) => (
        <group key={i} position={[x, 0, z]} rotation-y={r}>
          <mesh position={[0, 0.42, 0]} castShadow receiveShadow material={mat(C.wood)}>
            <boxGeometry args={[1.6, 0.08, 0.45]} />
          </mesh>
          <mesh position={[0, 0.2, 0]} castShadow material={mat(C.dark)}>
            <boxGeometry args={[1.3, 0.4, 0.08]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

// ---------------- Bins ----------------

type BinKind = keyof typeof BIN_COLORS;
const BIN_LABEL: Record<BinKind, string> = { plastic: "Plásticos", can: "Latas", paper: "Papel y cartón" };

export function Bin({ kind, children }: { kind: BinKind; children?: ReactNode }) {
  const sticker = useMemo(() => stickerTexture(kind, BIN_LABEL[kind], BIN_COLORS[kind]), [kind]);
  return (
    <group>
      <mesh position={[0, 0.04, 0]} receiveShadow material={mat(C.dark)}>
        <boxGeometry args={[0.6, 0.08, 0.62]} />
      </mesh>
      <mesh geometry={chamferBox(0.56, 1.0, 0.6, 0.06)} position={[0, 0.58, 0]} castShadow receiveShadow material={mat(C.binBody, { rough: 0.7, emissive: "#3b3b35" })} />
      <mesh geometry={chamferBox(0.6, 0.1, 0.64, 0.06)} position={[0, 1.13, 0]} castShadow material={mat(BIN_COLORS[kind], { rough: 0.6 })} />
      <mesh position={[0, 1.185, 0]} material={mat("#16201b")}>
        <boxGeometry args={[0.3, 0.012, 0.36]} />
      </mesh>
      {/* Material sticker on the front, facing the plaza (-x) */}
      <mesh position={[-0.282, 0.3, 0]} rotation-y={-Math.PI / 2}>
        <planeGeometry args={[0.4, 0.25]} />
        <meshStandardMaterial map={sticker} roughness={0.8} />
      </mesh>
      {children}
    </group>
  );
}

export function SmartScreen({ texture }: { texture: Texture }) {
  return (
    <group>
      <mesh position={[-0.284, 0.79, 0]} rotation-y={-Math.PI / 2} material={mat("#16201b")}>
        <planeGeometry args={[0.36, 0.46]} />
      </mesh>
      <mesh position={[-0.287, 0.79, 0]} rotation-y={-Math.PI / 2}>
        <planeGeometry args={[0.31, 0.41]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
      {/* Status light */}
      <mesh position={[-0.29, 1.04, 0.13]} material={mat(C.lime, { emissive: "#4d7a0a" })}>
        <sphereGeometry args={[0.014, 6, 4]} />
      </mesh>
    </group>
  );
}

/** Three bins side by side: plastics in the middle, cans and paper at its sides. */
export function Station({ smart, children }: { smart?: boolean; children?: ReactNode }) {
  return (
    <group>
      <group position={[0, 0, -0.74]}>
        <Bin kind="can" />
      </group>
      <Bin kind="plastic">{smart ? children : null}</Bin>
      <group position={[0, 0, 0.74]}>
        <Bin kind="paper" />
      </group>
      {/* A small canopy with the Zyrcle color, so a station reads as one place */}
      <mesh position={[0.15, 2.05, 0]} castShadow material={mat(C.forest)}>
        <boxGeometry args={[1.2, 0.08, 2.5]} />
      </mesh>
      {[-1.12, 1.12].map((z) => (
        <mesh key={z} position={[0.62, 1.03, z]} castShadow material={mat(C.dark)}>
          <boxGeometry args={[0.06, 2.06, 0.06]} />
        </mesh>
      ))}
    </group>
  );
}

// ---------------- The person ----------------

export type Rig = {
  root: Group;
  hips: Group;
  torso: Group;
  head: Group;
  rShoulder: Group;
  rElbow: Group;
  lShoulder: Group;
  lElbow: Group;
  rHip: Group;
  rKnee: Group;
  lHip: Group;
  lKnee: Group;
  rHand: Group;
};

export type Look = { shirt: string; pants: string; skin: string; hair: string; shoes: string; bag?: string };

const capsules = new Map<string, CapsuleGeometry>();
const cap = (r: number, l: number) => {
  const k = `${r}|${l}`;
  let g = capsules.get(k);
  if (!g) capsules.set(k, (g = new CapsuleGeometry(r, l, 2, 7)));
  return g;
};
const headGeo = new IcosahedronGeometry(0.125, 1);
const handGeo = new SphereGeometry(0.048, 6, 4);

export const Person = forwardRef<Rig | null, { look: Look; rightHand?: ReactNode }>(
  function Person({ look, rightHand }, ref) {
    const refs = useRef<Partial<Rig>>({});
    const set = (k: keyof Rig) => (o: Group | null) => {
      if (o) refs.current[k] = o;
    };
    useLayoutEffect(() => {
      if (typeof ref === "function") ref(refs.current as Rig);
      else if (ref) ref.current = refs.current as Rig;
    });
    const shirt = mat(look.shirt);
    const pants = mat(look.pants);
    const skin = mat(look.skin);
    const arm = (side: 1 | -1) => (
      <group ref={set(side === 1 ? "rShoulder" : "lShoulder")} position={[0, 0.47, 0.24 * side]}>
        <mesh geometry={cap(0.058, 0.22)} position={[0, -0.14, 0]} material={shirt} castShadow />
        <group ref={set(side === 1 ? "rElbow" : "lElbow")} position={[0, -0.29, 0]}>
          <mesh geometry={cap(0.045, 0.2)} position={[0, -0.13, 0]} material={skin} castShadow />
          <group ref={side === 1 ? set("rHand") : undefined} position={[0, -0.28, 0]}>
            <mesh geometry={handGeo} material={skin} castShadow />
            {side === 1 ? rightHand : null}
          </group>
        </group>
      </group>
    );
    const leg = (side: 1 | -1) => (
      <group ref={set(side === 1 ? "rHip" : "lHip")} position={[0, -0.02, 0.1 * side]}>
        <mesh geometry={cap(0.075, 0.3)} position={[0, -0.22, 0]} material={pants} castShadow />
        <group ref={set(side === 1 ? "rKnee" : "lKnee")} position={[0, -0.45, 0]}>
          <mesh geometry={cap(0.066, 0.3)} position={[0, -0.2, 0]} material={pants} castShadow />
          <mesh position={[0.05, -0.43, 0]} material={mat(look.shoes)} castShadow>
            <boxGeometry args={[0.24, 0.08, 0.11]} />
          </mesh>
        </group>
      </group>
    );
    return (
      <group ref={set("root")}>
        <group ref={set("hips")} position={[0, 0.94, 0]}>
          <mesh geometry={chamferBox(0.24, 0.16, 0.36, 0.05)} material={pants} castShadow />
          <group ref={set("torso")} position={[0, 0.06, 0]}>
            <mesh geometry={chamferBox(0.27, 0.52, 0.42, 0.07)} position={[0, 0.27, 0]} material={shirt} castShadow />
            {look.bag ? (
              <mesh geometry={chamferBox(0.13, 0.36, 0.3, 0.04)} position={[-0.19, 0.3, 0]} material={mat(look.bag)} castShadow />
            ) : null}
            <mesh position={[0, 0.56, 0]} material={skin}>
              <cylinderGeometry args={[0.05, 0.055, 0.1, 6]} />
            </mesh>
            <group ref={set("head")} position={[0, 0.6, 0]}>
              <mesh geometry={headGeo} position={[0, 0.12, 0]} material={skin} castShadow />
              <mesh geometry={headGeo} position={[-0.02, 0.17, 0]} scale={[1.05, 0.66, 1.05]} material={mat(look.hair)} />
            </group>
            {arm(1)}
            {arm(-1)}
          </group>
          {leg(1)}
          {leg(-1)}
        </group>
      </group>
    );
  },
);

export function applyPose(rig: Rig, p: Pose) {
  rig.root.position.x = p.rootX;
  rig.hips.position.y = 0.94 + p.hipY;
  rig.torso.rotation.set(0, p.twist, p.lean);
  rig.head.rotation.set(0, 0, p.head);
  rig.rShoulder.rotation.set(-p.rOut, 0, p.rUp);
  rig.rElbow.rotation.set(0, 0, p.rFore);
  rig.lShoulder.rotation.set(p.lOut, 0, p.lUp);
  rig.lElbow.rotation.set(0, 0, p.lFore);
  rig.rHip.rotation.set(0, 0, p.rThigh);
  rig.rKnee.rotation.set(0, 0, p.rShin);
  rig.lHip.rotation.set(0, 0, p.lThigh);
  rig.lKnee.rotation.set(0, 0, p.lShin);
}

// ---------------- Bottle and phone ----------------

const bottleGeo = bottleGeometry();
const capGeo = capGeometry();

export const Bottle = forwardRef<Group, { visible?: boolean }>(function Bottle({ visible = true }, ref) {
  return (
    <group ref={ref} visible={visible}>
      <group position={[0, -0.114, 0]}>
        <mesh geometry={bottleGeo} castShadow material={mat("#bfe6d8", { rough: 0.25, opacity: 0.82 })} />
        <mesh position={[0, 0.07, 0]} material={mat(C.lime, { rough: 0.6 })}>
          <cylinderGeometry args={[0.0365, 0.0365, 0.05, 8, 1, true]} />
        </mesh>
        <mesh geometry={capGeo} position={[0, 0.226, 0]} material={mat("#2f7ad1", { rough: 0.5 })} />
      </group>
    </group>
  );
});

export function Phone({ visible }: { visible: boolean }) {
  return (
    <group visible={visible} position={[0.04, -0.02, 0]} rotation={[0, 0, -0.4]}>
      <mesh material={mat("#18211c", { rough: 0.4 })}>
        <boxGeometry args={[0.075, 0.15, 0.012]} />
      </mesh>
      <mesh position={[0, 0, 0.0065]} material={mat("#9be7c2", { emissive: "#2f7a59", rough: 0.3 })}>
        <planeGeometry args={[0.064, 0.135]} />
      </mesh>
    </group>
  );
}

// ---------------- Collection center, truck and collector ----------------

export function CollectionCenter() {
  const roof = useMemo(() => gable(7.6, 1.3, 5.6), []);
  return (
    <group position={[19.2, 0, 9.4]} rotation-y={-0.55}>
      <mesh position={[0, 1.6, 0]} castShadow receiveShadow material={mat(C.tan)}>
        <boxGeometry args={[7, 3.2, 5]} />
      </mesh>
      <mesh geometry={roof} position={[0, 3.2, 0]} castShadow material={mat("#7d8a62")} />
      <mesh position={[0, 1.3, 2.53]} material={mat("#3b4a3f")}>
        <boxGeometry args={[3, 2.6, 0.06]} />
      </mesh>
      <mesh position={[-2.6, 2.6, 2.53]} material={mat(C.lime)}>
        <boxGeometry args={[1.2, 0.5, 0.06]} />
      </mesh>
      {/* Bales of sorted material */}
      {[[-3.0, 3.3], [-3.0, 4.2], [2.9, 3.4]].map(([x, z], i) => (
        <mesh key={i} position={[x, 0.45, z]} castShadow material={mat(i === 2 ? C.clay : "#bfe6d8")}>
          <boxGeometry args={[0.9, 0.9, 0.9]} />
        </mesh>
      ))}
      <group position={[1.2, 0, 5.2]} rotation-y={Math.PI / 2}>
        <mesh position={[0, 1.1, -1]} castShadow material={mat(C.forestLight)}>
          <boxGeometry args={[1.9, 1.7, 3.2]} />
        </mesh>
        <mesh position={[0, 0.85, 1.25]} castShadow material={mat(C.stone)}>
          <boxGeometry args={[1.9, 1.3, 1.2]} />
        </mesh>
        {[[-0.95, -2], [0.95, -2], [-0.95, 1.2], [0.95, 1.2]].map(([x, z], i) => (
          <mesh key={i} position={[x, 0.32, z]} rotation-z={Math.PI / 2} material={mat(C.dark)}>
            <cylinderGeometry args={[0.32, 0.32, 0.25, 10]} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

export const Cart = forwardRef<Group>(function Cart(_, ref) {
  return (
    <group ref={ref}>
      <mesh position={[0.45, 0.62, 0]} castShadow material={mat(C.forest)}>
        <boxGeometry args={[0.8, 0.5, 0.8]} />
      </mesh>
      <mesh position={[0.45, 0.95, 0.14]} castShadow material={mat(C.lime)}>
        <icosahedronGeometry args={[0.22, 0]} />
      </mesh>
      <mesh position={[0.4, 0.95, -0.18]} castShadow material={mat("#bfe6d8")}>
        <icosahedronGeometry args={[0.2, 0]} />
      </mesh>
      {[[0.15, 0.36], [0.75, 0.36], [0.15, -0.36], [0.75, -0.36], [-0.55, 0]].map(([x, z], i) => (
        <mesh key={i} position={[x, 0.2, z]} rotation-x={Math.PI / 2} material={mat(C.dark)}>
          <cylinderGeometry args={[0.2, 0.2, 0.06, 10]} />
        </mesh>
      ))}
      <mesh position={[-0.3, 0.6, 0]} rotation-z={0.5} material={mat(C.dark)}>
        <boxGeometry args={[0.7, 0.05, 0.05]} />
      </mesh>
    </group>
  );
});

// ---------------- The route a bag travels ----------------



export const RouteDashes = forwardRef<InstancedMesh>(function RouteDashes(_, ref) {
  const local = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = local.current!;
    const o = new Object3D();
    for (let i = 0; i < ROUTE_DASHES; i++) {
      const u = i / (ROUTE_DASHES - 1);
      const p = ROUTE.getPointAt(u);
      const tan = ROUTE.getTangentAt(u);
      o.position.copy(p);
      o.rotation.set(0, -Math.atan2(tan.z, tan.x), 0);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
    m.count = 0;
    if (typeof ref === "function") ref(m);
    else if (ref) ref.current = m;
  }, [ref]);
  return (
    <instancedMesh ref={local} args={[undefined, undefined, ROUTE_DASHES]}>
      <boxGeometry args={[0.26, 0.03, 0.11]} />
      <meshStandardMaterial color={C.emerald} emissive="#0a5c40" roughness={0.6} side={DoubleSide} />
    </instancedMesh>
  );
});


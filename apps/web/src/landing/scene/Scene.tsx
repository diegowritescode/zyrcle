import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { Fog, Group, InstancedMesh, NeutralToneMapping, PerspectiveCamera, Vector3 } from "three";
import { ease, story } from "../story";
import {
  applyPose,
  Bottle,
  Cart,
  CollectionCenter,
  Furniture,
  Ground,
  MainHall,
  Person,
  Phone,
  RouteDashes,
  SmartScreen,
  Station,
  Trees,
  type Look,
  type Rig,
} from "./models";
import { makeScreen } from "./screen";
import { ROUTE, ROUTE_DASHES } from "./route";
import { BIN_X, bottleAt, cameraAt, emptyPose, LAND_T, poseAt, RELEASE_T, releasePoint, type Pose } from "./timeline";

const HERO: Look = { shirt: "#1d9c6c", pants: "#2c3d52", skin: "#b9825a", hair: "#2a1d16", shoes: "#f1efe8", bag: "#c9b48f" };
const CROWD: { look: Look; at: [number, number, number]; pose: Partial<Pose> }[] = [
  { look: { shirt: "#cb7d62", pants: "#3a3f38", skin: "#8d5b3c", hair: "#1c1410", shoes: "#2b2b2b" }, at: [-4.2, 0, -2.6], pose: { rFore: 0.9, lFore: 0.2 } },
  { look: { shirt: "#e9e4d4", pants: "#5b6d4a", skin: "#d4a27c", hair: "#5a3a22", shoes: "#f1efe8", bag: "#2c6e31" }, at: [-3.3, 0, -1.9], pose: { head: 0.1 } },
  { look: { shirt: "#84cc16", pants: "#26323b", skin: "#a8724e", hair: "#20160f", shoes: "#f1efe8" }, at: [9.6, 0, 1.6], pose: { rThigh: 0.35, lThigh: -0.3, lShin: -0.3, rUp: -0.3, lUp: 0.3 } },
  { look: { shirt: "#2f5f8a", pants: "#d8cdb8", skin: "#c58f68", hair: "#3b2618", shoes: "#2b2b2b", bag: "#cb7d62" }, at: [7, 0, -4.4], pose: { rThigh: -0.3, lThigh: 0.32, rShin: -0.35, rUp: 0.3, lUp: -0.3 } },
];
const CROWD_FACING = [0.6, -2.4, Math.PI, -0.4];

type Labels = { el: HTMLElement; at: Vector3; from: number; follow?: Group | null }[];

function World({ small }: { small: boolean }) {
  const rig = useRef<Rig | null>(null);
  const handBottle = useRef<Group>(null);
  const flyBottle = useRef<Group>(null);
  const cart = useRef<Group>(null);
  const dashes = useRef<InstancedMesh | null>(null);
  const phoneVisible = useRef(false);
  const phoneGroup = useRef<Group>(null);
  const screen = useMemo(() => makeScreen(), []);
  const pose = useMemo(() => emptyPose(), []);
  const bottle = useMemo(() => new Vector3(), []);
  const pos = useMemo(() => new Vector3(), []);
  const target = useMemo(() => new Vector3(), []);
  const tmp = useMemo(() => new Vector3(), []);
  const labels = useRef<Labels>([]);
  const { camera, size, invalidate, scene } = useThree();

  useEffect(() => {
    story.invalidate = invalidate;
    const q = (id: string) => document.querySelector<HTMLElement>(`[data-label="${id}"]`);
    const list: Labels = [];
    const add = (id: string, at: Vector3, from: number) => {
      const el = q(id);
      if (el) list.push({ el, at, from });
    };
    add("station", new Vector3(BIN_X + 0.15, 2.55, 0), 4.35);
    add("hall", new Vector3(9.5, 6.2, -8.4), 4.42);
    add("collector", new Vector3(0, 1.7, 0), 4.5);
    add("center", new Vector3(19.2, 5.2, 9.4), 4.55);
    labels.current = list;
    const collector = list.find((l) => l.el.dataset.label === "collector");
    if (collector) collector.follow = cart.current;
    invalidate();
    return () => {
      story.invalidate = () => {};
    };
  }, [invalidate]);

  // Where the hand is at the moment of release, so the flight starts exactly there.
  useLayoutEffect(() => {
    const r = rig.current;
    if (!r || !handBottle.current) return;
    applyPose(r, poseAt(RELEASE_T, pose));
    r.root.updateWorldMatrix(true, true);
    handBottle.current.getWorldPosition(releasePoint);
  }, [pose]);

  useFrame(() => {
    const t = story.t;
    const cam = camera as PerspectiveCamera;
    const aspect = size.width / size.height;
    const portrait = aspect < 0.95;

    // Person, bottle, phone
    const r = rig.current;
    if (r) applyPose(r, poseAt(t, pose));
    if (handBottle.current) handBottle.current.visible = t < RELEASE_T;
    bottleAt(t, bottle);
    if (flyBottle.current) {
      flyBottle.current.visible = t >= RELEASE_T && t < LAND_T + 0.09;
      flyBottle.current.position.copy(bottle);
      const spin = Math.max(0, t - RELEASE_T) * 16;
      flyBottle.current.rotation.set(spin * 0.35, 0, -spin);
    }
    const showPhone = t > 2.62;
    if (phoneGroup.current && showPhone !== phoneVisible.current) {
      phoneGroup.current.visible = showPhone;
      phoneVisible.current = showPhone;
    }

    // The bin's screen
    const grams = t >= LAND_T ? Math.round(25 * ease(t, LAND_T + 0.02, 2.5)) : 0;
    screen.draw({ grams, verified: t >= 2.56, paid: t >= 2.7 });

    // Route and collector
    const route = ease(t, 4.4, 4.72);
    if (dashes.current) dashes.current.count = Math.round(route * ROUTE_DASHES);
    if (cart.current) {
      const u = ease(t, 4.45, 4.78) * 0.97;
      cart.current.position.copy(ROUTE.getPointAt(u));
      const tan = ROUTE.getTangentAt(u);
      cart.current.rotation.y = -Math.atan2(tan.z, tan.x);
    }

    // Camera: portrait screens step back, and the frame slides so the subject clears the text.
    // How far a portrait screen steps back depends on the shot: little for the wide hero and the
    // aerial view, fully for the close shots in between.
    const reach = 0.12 + 0.88 * ease(t, 0.9, 1.3) - 0.45 * ease(t, 4.1, 4.6);
    const k = portrait ? 1 + Math.min(0.85, (0.95 - aspect) * 1.7) * reach : 1;
    cameraAt(t, pos, target, bottle, k);
    cam.position.copy(pos);
    const fog = scene.fog as Fog | null;
    if (fog) {
      fog.near = 40 * k;
      fog.far = 100 * k;
    }
    cam.lookAt(target);
    const fov = portrait ? 46 : 36;
    if (cam.fov !== fov) cam.fov = fov;
    const W = size.width;
    const H = size.height;
    const aerial = ease(t, 4.05, 4.5);
    // Phones: the hero text sits on top, so the scene slides down; later the captions sit at the
    // bottom, so it slides up.
    const lift = -0.25 + 0.39 * ease(t, 0.85, 1.2) - 0.04 * aerial;
    if (portrait) cam.setViewOffset(W, H, 0, H * lift, W, H);
    else cam.setViewOffset(W, H, -W * (0.17 - aerial * 0.06), 0, W, H);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld(); // labels below project with this frame's camera, not the last one

    // Labels over the campus in the last moment
    for (const l of labels.current) {
      const o = ease(t, l.from, l.from + 0.14);
      if (o <= 0.001) {
        if (l.el.style.opacity !== "0") l.el.style.opacity = "0";
        continue;
      }
      if (l.follow) tmp.copy(l.follow.position).add(l.at);
      else tmp.copy(l.at);
      tmp.project(cam);
      // Kept inside the screen and below the top bar, whatever the camera does.
      const x = Math.min(W - 96, Math.max(96, (tmp.x * 0.5 + 0.5) * W));
      const y = Math.min(H - 24, Math.max(130, (-tmp.y * 0.5 + 0.5) * H));
      l.el.style.opacity = String(o);
      l.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
    }
  });

  return (
    <>
      <color attach="background" args={["#eef2e6"]} />
      <fog attach="fog" args={["#eef2e6", 40, 100]} />
      <hemisphereLight args={["#f6f8f0", "#a9b98c", 1.35]} />
      <directionalLight position={[-8, 6, 12]} intensity={0.95} color="#eef4ff" />
      <directionalLight
        position={[12, 18, 9]}
        intensity={2.3}
        color="#fff3dd"
        castShadow
        shadow-mapSize={small ? [1024, 1024] : [2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-camera-left={-22}
        shadow-camera-right={22}
        shadow-camera-top={22}
        shadow-camera-bottom={-22}
        shadow-camera-near={1}
        shadow-camera-far={70}
      />
      <Ground />
      <MainHall />
      <Trees />
      <Furniture />

      {/* The station the story happens at, with the smart bin in the middle */}
      <group position={[BIN_X, 0, 0]}>
        <Station smart>
          <SmartScreen texture={screen.texture} />
        </Station>
      </group>
      <group position={[-6.2, 0, -3.8]} rotation-y={0.5}>
        <Station />
      </group>
      <group position={[11.6, 0, -4.2]} rotation-y={-0.6}>
        <Station />
      </group>

      <Person
        ref={rig}
        look={HERO}
        rightHand={
          <>
            <group ref={handBottle} position={[0.03, -0.02, 0]}>
              <Bottle />
            </group>
            <group ref={phoneGroup} visible={false}>
              <Phone visible />
            </group>
          </>
        }
      />
      <Bottle ref={flyBottle} visible={false} />

      {CROWD.map((c, i) => (
        <Bystander key={i} look={c.look} at={c.at} facing={CROWD_FACING[i]} pose={c.pose} />
      ))}

      <CollectionCenter />
      <RouteDashes ref={dashes} />
      <Cart ref={cart} />
    </>
  );
}

function Bystander({ look, at, facing, pose }: { look: Look; at: [number, number, number]; facing: number; pose: Partial<Pose> }) {
  const rig = useRef<Rig | null>(null);
  useLayoutEffect(() => {
    if (rig.current) applyPose(rig.current, { ...emptyPose(), ...pose });
  }, [pose]);
  return (
    <group position={at} rotation-y={facing}>
      <Person ref={rig} look={look} />
    </group>
  );
}

export function Scene() {
  const small = typeof window !== "undefined" && window.innerWidth < 800;
  return (
    <Canvas
      className="scene"
      shadows="percentage"
      frameloop="demand"
      dpr={small ? [1, 1.4] : [1, 1.75]}
      camera={{ fov: 36, near: 0.1, far: 220, position: [-5.4, 2.7, 8.6] }}
      gl={{ antialias: true, powerPreference: "high-performance" }}
      onCreated={({ gl }) => {
        gl.toneMapping = NeutralToneMapping;
        gl.toneMappingExposure = 1.02;
      }}
      aria-hidden="true"
    >
      <World small={small} />
    </Canvas>
  );
}

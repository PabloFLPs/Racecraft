// WebGL relief of the track (react-three-fiber). Loaded lazily by TrackExplorer, client-side only.
import { OrbitControls } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type ComponentRef } from 'react';
import { BufferAttribute, BufferGeometry, Color, DoubleSide, Vector3 } from 'three';
import type { ExplorerProfile } from './lab-types.ts';

interface Props {
  readonly profile: ExplorerProfile;
  readonly cursor: number;
  readonly exaggeration: number;
  readonly resetKey: number;
  /** Camera distance factor: < 1 closer, > 1 farther. */
  readonly zoom: number;
  /** Camera follows the car (closer, target on the car); the reader can still rotate around it. */
  readonly follow: boolean;
  /** Keyboard rotation: each new id turns the view by these angles (radians). */
  readonly nudge: CameraNudge;
}

export interface CameraNudge {
  readonly id: number;
  readonly azimuth: number;
  readonly polar: number;
}

/** World units: the longest side of the track spans 10 units. */
const SPAN = 10;
const CAMERA_START: [number, number, number] = [0, 7, 9.5];
const RIBBON = 0.07;
const LOW = new Color('#3d8be0');
const HIGH = new Color('#f2c230');

interface Layout {
  readonly positions: readonly (readonly [number, number, number])[];
  readonly normals2d: readonly (readonly [number, number])[];
  readonly colors: readonly Color[];
}

function layout(profile: ExplorerProfile, exaggeration: number): Layout {
  const xs = profile.mapX;
  const ys = profile.mapY;
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const scale = SPAN / Math.max(maxX - minX, maxY - minY, 1);
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  const maxElevation = Math.max(0.1, ...profile.elevationM);
  const n = xs.length;
  const positions = xs.map((x, i) => [(x - cx) * scale, (profile.elevationM[i] ?? 0) * scale * exaggeration + 0.02, -((ys[i] ?? 0) - cy) * scale] as const);
  const normals2d = positions.map((_, i) => {
    const prev = positions[(i - 1 + n) % n] ?? positions[i]!;
    const next = positions[(i + 1) % n] ?? positions[i]!;
    const tx = next[0] - prev[0], tz = next[2] - prev[2];
    const length = Math.hypot(tx, tz) || 1;
    return [-tz / length, tx / length] as const;
  });
  const colors = profile.elevationM.map((e) => LOW.clone().lerp(HIGH, e / maxElevation));
  return { positions, normals2d, colors };
}

function ribbonGeometry({ positions, normals2d, colors }: Layout): BufferGeometry {
  const n = positions.length;
  const vertices = new Float32Array(n * 2 * 3);
  const vertexColors = new Float32Array(n * 2 * 3);
  positions.forEach(([x, y, z], i) => {
    const [nx, nz] = normals2d[i] ?? [0, 0];
    vertices.set([x + nx * RIBBON, y, z + nz * RIBBON, x - nx * RIBBON, y, z - nz * RIBBON], i * 6);
    const c = colors[i] ?? LOW;
    vertexColors.set([c.r, c.g, c.b, c.r, c.g, c.b], i * 6);
  });
  const indices: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = i * 2, b = i * 2 + 1, c = ((i + 1) % n) * 2, d = ((i + 1) % n) * 2 + 1;
    indices.push(a, b, c, b, d, c);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(vertices, 3));
  geometry.setAttribute('color', new BufferAttribute(vertexColors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** Vertical "curtain" from the track down to the ground, so height reads as height. */
function curtainGeometry({ positions }: Layout): BufferGeometry {
  const n = positions.length;
  const vertices = new Float32Array(n * 2 * 3);
  positions.forEach(([x, y, z], i) => vertices.set([x, y, z, x, 0, z], i * 6));
  const indices: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = i * 2, b = i * 2 + 1, c = ((i + 1) % n) * 2, d = ((i + 1) % n) * 2 + 1;
    indices.push(a, b, c, b, d, c);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  return geometry;
}

const FLIGHT_MS = 520;
const easeOut = (t: number): number => 1 - (1 - t) ** 3;
const START_DIRECTION = new Vector3(...CAMERA_START).normalize();
const START_DISTANCE = new Vector3(...CAMERA_START).length();
/** Following the car: this share of the overview distance. */
const FOLLOW_DISTANCE = 0.42;
/** Follow smoothing rate (1/s): the target closes ~63% of the gap to the car every 1/6 s. */
const FOLLOW_RATE = 6;
const MIN_POLAR = 0;
const MAX_POLAR = Math.PI / 2.05;

type Controls = ComponentRef<typeof OrbitControls>;

/**
 * Camera moves the user asks for, animated (instant under reduced motion):
 * - Recenter (resetKey): back to the starting direction, target on the track's centre.
 * - Zoom (zoom): same direction, closer or farther.
 * The distance also adapts to the canvas shape, so a portrait phone sees the whole track.
 */
function CameraRig({ resetKey, zoom, follow, car, nudge, controls }: {
  readonly resetKey: number; readonly zoom: number; readonly follow: boolean; readonly car: readonly [number, number, number];
  readonly nudge: CameraNudge; readonly controls: { readonly current: Controls | null };
}) {
  const camera = useThree((state) => state.camera);
  // The canvas draws on demand (frameloop="demand"): anything that animates asks for the next frame.
  const invalidate = useThree((state) => state.invalidate);
  const aspect = useThree((state) => state.size.width / Math.max(1, state.size.height));
  // Follow mode is a closer distance; the frame loop then slides the target onto the car.
  const distance = START_DISTANCE * Math.max(1, 1.6 / aspect) * zoom * (follow ? FOLLOW_DISTANCE : 1);
  const flight = useRef<{ from: Vector3; to: Vector3; fromTarget: Vector3; toTarget: Vector3; started: number } | null>(null);
  const placed = useRef(false);
  const recentred = useRef(false);

  const fly = (to: Vector3, toTarget: Vector3): void => {
    const orbit = controls.current;
    if (orbit === null) return;
    if (!placed.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      camera.position.copy(to);
      orbit.target.copy(toTarget);
      orbit.update();
      placed.current = true;
      return;
    }
    flight.current = { from: camera.position.clone(), to, fromTarget: orbit.target.clone(), toTarget, started: performance.now() };
    invalidate();
  };

  // Recenter (and the first placement, which fits the canvas).
  useEffect(() => {
    recentred.current = placed.current; // Recenter also resets zoom: the zoom effect must not override this flight
    fly(START_DIRECTION.clone().multiplyScalar(distance), new Vector3(0, 0, 0));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- distance changes are handled by the zoom effect below
  }, [resetKey]);

  // Zoom or canvas resize: keep the current viewing direction, change the distance.
  useEffect(() => {
    const orbit = controls.current;
    if (orbit === null || !placed.current) return;
    if (recentred.current) {
      recentred.current = false;
      return;
    }
    const direction = camera.position.clone().sub(orbit.target).normalize();
    fly(orbit.target.clone().add(direction.multiplyScalar(distance)), orbit.target.clone());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fly reads refs only
  }, [distance]);

  // Keyboard rotation (arrows): turn around the current target, tilt within the same limits as dragging.
  useEffect(() => {
    const orbit = controls.current;
    if (orbit === null || nudge.id === 0) return;
    orbit.setAzimuthalAngle(orbit.getAzimuthalAngle() + nudge.azimuth);
    orbit.setPolarAngle(Math.min(MAX_POLAR, Math.max(MIN_POLAR, orbit.getPolarAngle() + nudge.polar)));
    orbit.update();
  }, [nudge, controls]);

  useFrame((_, delta) => {
    const orbit = controls.current;
    const current = flight.current;
    if (orbit === null) return;
    if (current === null) {
      if (!follow) return;
      // Slide the target onto the car and move the camera with it, so the view angle the reader chose stays.
      const goal = new Vector3(car[0], car[1], car[2]);
      const k = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 1 - Math.exp(-FOLLOW_RATE * delta);
      const step = goal.sub(orbit.target).multiplyScalar(k);
      orbit.target.add(step);
      camera.position.add(step);
      orbit.update();
      if (step.lengthSq() > 1e-8) invalidate(); // still sliding: draw again
      return;
    }
    const t = Math.min(1, (performance.now() - current.started) / FLIGHT_MS);
    const k = easeOut(t);
    camera.position.lerpVectors(current.from, current.to, k);
    orbit.target.lerpVectors(current.fromTarget, current.toTarget, k);
    orbit.update();
    if (t === 1) flight.current = null;
    else invalidate();
  });
  return null;
}

export default function Relief3D({ profile, cursor, exaggeration, resetKey, zoom, follow, nudge }: Props) {
  const shape = useMemo(() => layout(profile, exaggeration), [profile, exaggeration]);
  const ribbon = useMemo(() => ribbonGeometry(shape), [shape]);
  const curtain = useMemo(() => curtainGeometry(shape), [shape]);
  const controls = useRef<Controls>(null);
  const car = shape.positions[cursor] ?? shape.positions[0] ?? [0, 0, 0];
  const start = shape.positions[0] ?? [0, 0, 0];
  return (
    // Transparent canvas: the chart frame behind it carries the theme's surface colour.
    // On demand: an idle view draws nothing (it used to redraw 60 times a second, which starved slower
    // machines and the test runner); camera flights, following and the controls ask for frames.
    <Canvas frameloop="demand" camera={{ position: CAMERA_START, fov: 42 }} dpr={[1, 2]} gl={{ antialias: true, alpha: true }}>
      <ambientLight intensity={0.75} />
      <directionalLight position={[4, 10, 6]} intensity={1.4} />
      <gridHelper args={[SPAN * 1.3, 26, '#7d8692', '#7d8692']} material-transparent material-opacity={0.28} />
      <mesh geometry={curtain}>
        <meshBasicMaterial color="#3d8be0" transparent opacity={0.12} side={DoubleSide} depthWrite={false} />
      </mesh>
      <mesh geometry={ribbon}>
        <meshStandardMaterial vertexColors side={DoubleSide} roughness={0.7} />
      </mesh>
      <mesh position={[start[0], start[1] + 0.12, start[2]]}>
        <boxGeometry args={[0.04, 0.24, 0.04]} />
        <meshBasicMaterial color="#8a929c" />
      </mesh>
      <mesh position={[car[0], car[1] + 0.09, car[2]]}>
        <sphereGeometry args={[0.11, 20, 20]} />
        <meshStandardMaterial color="#e5483f" emissive="#e5483f" emissiveIntensity={0.4} />
      </mesh>
      <CameraRig resetKey={resetKey} zoom={zoom} follow={follow} car={car} nudge={nudge} controls={controls} />
      {/* Wheel zoom off: over a full-width canvas it trapped page scrolling. Zoom has its own buttons. */}
      <OrbitControls ref={controls} enableDamping enablePan={false} enableZoom={false} minDistance={4} maxDistance={22} minPolarAngle={MIN_POLAR} maxPolarAngle={MAX_POLAR} target={[0, 0, 0]} />
    </Canvas>
  );
}

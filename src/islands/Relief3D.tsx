// WebGL relief of the track (react-three-fiber). Loaded lazily by TrackExplorer, client-side only.
import { OrbitControls } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type ComponentRef } from 'react';
import { BufferAttribute, BufferGeometry, Color, DoubleSide, Shape, ShapeGeometry, Vector3, type Group } from 'three';
import { CAR_BODY, CAR_DETAIL, CAR_LENGTH, type Polygon } from '../components/car-shape.ts';
import { easeAngleRad } from '../core/track/heading.ts';
import { useReducedMotion, useThemeToken } from './browser-state.ts';
import type { ExplorerProfile } from './lab-types.ts';

interface Props {
  readonly profile: ExplorerProfile;
  readonly cursor: number;
  readonly exaggeration: number;
  readonly resetKey: number;
  /** Camera distance factor: < 1 closer, > 1 farther. */
  readonly zoom: number;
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

/** Car marker length in world units (~0.4 = ~200 m on a 5 km lap): exaggerated so it reads at map scale. */
const CAR_WORLD_LENGTH = 0.42;
const CAR_LIFT = 0.05;

/** Flat geometry from the shared silhouette, lying in the XZ plane with the nose along +x. */
function carGeometry(polygons: readonly Polygon[]): ShapeGeometry {
  const scale = CAR_WORLD_LENGTH / CAR_LENGTH;
  const shapes = polygons.map((polygon) => {
    const shape = new Shape();
    polygon.forEach(([x, y], i) => (i === 0 ? shape.moveTo(x * scale, y * scale) : shape.lineTo(x * scale, y * scale)));
    shape.closePath();
    return shape;
  });
  // Shape space is XY; rotating −90° about X lays it flat (shape +y → world −z, the map's "up").
  return new ShapeGeometry(shapes).rotateX(-Math.PI / 2);
}

/** Yaw on the relief, from the neighbours of a point (world units; matches the map heading). */
function yawAt(positions: Layout['positions'], index: number): number {
  const n = positions.length;
  const before = positions[(index - 3 + n) % n] ?? positions[index];
  const after = positions[(index + 3) % n] ?? positions[index];
  if (before === undefined || after === undefined) return 0;
  // World −z is the map's +y, so the map heading is atan2(−Δz, Δx).
  return Math.atan2(-(after[2] - before[2]), after[0] - before[0]);
}

/**
 * The car on the relief. Turns smoothly toward the direction of travel; under reduced motion it
 * snaps. Position follows the cursor directly (the cursor already moves in small steps).
 */
function Car({ layout: shape, cursor }: { readonly layout: Layout; readonly cursor: number }) {
  const body = useMemo(() => carGeometry(CAR_BODY), []);
  const detail = useMemo(() => carGeometry(CAR_DETAIL), []);
  const accent = useThemeToken('--color-accent', '#f2c230');
  const ink = useThemeToken('--color-on-accent', '#1c2026');
  const reduced = useReducedMotion();
  const group = useRef<Group>(null);
  const target = yawAt(shape.positions, cursor);
  const point = shape.positions[cursor] ?? shape.positions[0] ?? [0, 0, 0];

  useEffect(() => () => {
    body.dispose();
    detail.dispose();
  }, [body, detail]);

  useFrame((_, deltaSec) => {
    const car = group.current;
    if (car === null) return;
    car.rotation.y = reduced ? target : easeAngleRad(car.rotation.y, target, deltaSec);
  });

  return (
    <group ref={group} position={[point[0], point[1] + CAR_LIFT, point[2]]}>
      <mesh geometry={body}>
        <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.35} side={DoubleSide} />
      </mesh>
      <mesh geometry={detail} position={[0, 0.004, 0]}>
        <meshBasicMaterial color={ink} side={DoubleSide} />
      </mesh>
    </group>
  );
}

const FLIGHT_MS = 520;
const easeOut = (t: number): number => 1 - (1 - t) ** 3;
const START_DIRECTION = new Vector3(...CAMERA_START).normalize();
const START_DISTANCE = new Vector3(...CAMERA_START).length();

type Controls = ComponentRef<typeof OrbitControls>;

/**
 * Camera moves the user asks for, animated (instant under reduced motion):
 * - Recenter (resetKey): back to the starting direction, target on the track's centre.
 * - Zoom (zoom): same direction, closer or farther.
 * The distance also adapts to the canvas shape, so a portrait phone sees the whole track.
 */
function CameraRig({ resetKey, zoom, controls }: { readonly resetKey: number; readonly zoom: number; readonly controls: { readonly current: Controls | null } }) {
  const camera = useThree((state) => state.camera);
  const aspect = useThree((state) => state.size.width / Math.max(1, state.size.height));
  const distance = START_DISTANCE * Math.max(1, 1.6 / aspect) * zoom;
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

  useFrame(() => {
    const orbit = controls.current;
    const current = flight.current;
    if (orbit === null || current === null) return;
    const t = Math.min(1, (performance.now() - current.started) / FLIGHT_MS);
    const k = easeOut(t);
    camera.position.lerpVectors(current.from, current.to, k);
    orbit.target.lerpVectors(current.fromTarget, current.toTarget, k);
    orbit.update();
    if (t === 1) flight.current = null;
  });
  return null;
}

export default function Relief3D({ profile, cursor, exaggeration, resetKey, zoom }: Props) {
  const shape = useMemo(() => layout(profile, exaggeration), [profile, exaggeration]);
  const ribbon = useMemo(() => ribbonGeometry(shape), [shape]);
  const curtain = useMemo(() => curtainGeometry(shape), [shape]);
  const controls = useRef<Controls>(null);
  const start = shape.positions[0] ?? [0, 0, 0];
  return (
    // Transparent canvas: the chart frame behind it carries the theme's surface colour.
    <Canvas camera={{ position: CAMERA_START, fov: 42 }} dpr={[1, 2]} gl={{ antialias: true, alpha: true }}>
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
      <Car layout={shape} cursor={cursor} />
      <CameraRig resetKey={resetKey} zoom={zoom} controls={controls} />
      {/* Wheel zoom off: over a full-width canvas it trapped page scrolling. Zoom has its own buttons. */}
      <OrbitControls ref={controls} enableDamping enablePan={false} enableZoom={false} minDistance={4} maxDistance={22} maxPolarAngle={Math.PI / 2.05} target={[0, 0, 0]} />
    </Canvas>
  );
}

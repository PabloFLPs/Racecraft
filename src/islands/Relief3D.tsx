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

const RESET_MS = 520;
const easeOut = (t: number): number => 1 - (1 - t) ** 3;

/** "Recenter": glide the camera and the orbit target back to the starting view (instant under reduced motion). */
function CameraReset({ resetKey, controls }: { readonly resetKey: number; readonly controls: { readonly current: ComponentRef<typeof OrbitControls> | null } }) {
  const camera = useThree((state) => state.camera);
  const flight = useRef<{ from: Vector3; target: Vector3; started: number } | null>(null);
  useEffect(() => {
    if (resetKey === 0) return; // the mount itself: nothing to undo
    const orbit = controls.current;
    if (orbit === null) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      orbit.reset();
      return;
    }
    flight.current = { from: camera.position.clone(), target: orbit.target.clone(), started: performance.now() };
  }, [resetKey, camera, controls]);
  useFrame(() => {
    const orbit = controls.current;
    const current = flight.current;
    if (orbit === null || current === null) return;
    const t = Math.min(1, (performance.now() - current.started) / RESET_MS);
    const k = easeOut(t);
    camera.position.lerpVectors(current.from, new Vector3(...CAMERA_START), k);
    orbit.target.lerpVectors(current.target, new Vector3(0, 0, 0), k);
    orbit.update();
    if (t === 1) flight.current = null;
  });
  return null;
}

export default function Relief3D({ profile, cursor, exaggeration, resetKey }: Props) {
  const shape = useMemo(() => layout(profile, exaggeration), [profile, exaggeration]);
  const ribbon = useMemo(() => ribbonGeometry(shape), [shape]);
  const curtain = useMemo(() => curtainGeometry(shape), [shape]);
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const car = shape.positions[cursor] ?? shape.positions[0] ?? [0, 0, 0];
  const start = shape.positions[0] ?? [0, 0, 0];
  return (
    // Transparent canvas: the chart frame behind it carries the theme's surface colour.
    <Canvas camera={{ position: CAMERA_START, fov: 42 }} dpr={[1, 2]} gl={{ antialias: true, alpha: true, preserveDrawingBuffer: true }}>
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
      <CameraReset resetKey={resetKey} controls={controls} />
      {/* Wheel zoom off: over a full-width canvas it trapped page scrolling. Drag still rotates. */}
      <OrbitControls ref={controls} enableDamping enablePan={false} enableZoom={false} minDistance={4} maxDistance={22} maxPolarAngle={Math.PI / 2.05} target={[0, 0, 0]} />
    </Canvas>
  );
}

// WebGL relief of the track (react-three-fiber). Loaded lazily by TrackExplorer, client-side only.
import { OrbitControls } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { useMemo } from 'react';
import { BufferAttribute, BufferGeometry, Color, DoubleSide } from 'three';
import type { ExplorerProfile } from './lab-types.ts';

interface Props {
  readonly profile: ExplorerProfile;
  readonly cursor: number;
  readonly exaggeration: number;
  readonly resetKey: number;
}

/** World units: the longest side of the track spans 10 units. */
const SPAN = 10;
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

export default function Relief3D({ profile, cursor, exaggeration, resetKey }: Props) {
  const shape = useMemo(() => layout(profile, exaggeration), [profile, exaggeration]);
  const ribbon = useMemo(() => ribbonGeometry(shape), [shape]);
  const curtain = useMemo(() => curtainGeometry(shape), [shape]);
  const car = shape.positions[cursor] ?? shape.positions[0] ?? [0, 0, 0];
  const start = shape.positions[0] ?? [0, 0, 0];
  return (
    <Canvas camera={{ position: [0, 7, 9.5], fov: 42 }} dpr={[1, 2]} gl={{ antialias: true, preserveDrawingBuffer: true }}>
      <color attach="background" args={['#242a31']} />
      <ambientLight intensity={0.75} />
      <directionalLight position={[4, 10, 6]} intensity={1.4} />
      <gridHelper args={[SPAN * 1.3, 26, '#3b434d', '#2d343c']} />
      <mesh geometry={curtain}>
        <meshBasicMaterial color="#3d8be0" transparent opacity={0.12} side={DoubleSide} depthWrite={false} />
      </mesh>
      <mesh geometry={ribbon}>
        <meshStandardMaterial vertexColors side={DoubleSide} roughness={0.7} />
      </mesh>
      <mesh position={[start[0], start[1] + 0.12, start[2]]}>
        <boxGeometry args={[0.04, 0.24, 0.04]} />
        <meshBasicMaterial color="#ecebe5" />
      </mesh>
      <mesh position={[car[0], car[1] + 0.09, car[2]]}>
        <sphereGeometry args={[0.11, 20, 20]} />
        <meshStandardMaterial color="#e5483f" emissive="#e5483f" emissiveIntensity={0.4} />
      </mesh>
      <OrbitControls key={resetKey} enablePan={false} minDistance={4} maxDistance={22} maxPolarAngle={Math.PI / 2.05} target={[0, 0, 0]} />
    </Canvas>
  );
}

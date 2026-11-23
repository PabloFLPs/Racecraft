// Flat track map with one or more car dots, each placed at a point of the path. Used as the lab's 2D view (no WebGL) and by the ghost duel.
import { useMemo } from 'react';

export interface MapCar {
  readonly key: string;
  /** Index into mapX/mapY. */
  readonly index: number;
  readonly color: string;
  readonly hollow?: boolean;
}

interface Props {
  readonly mapX: readonly number[];
  readonly mapY: readonly number[];
  readonly cars: readonly MapCar[];
  /** Accessible name; the parent describes the cars' positions in text. */
  readonly label: string;
  /** Viewbox size (square). */
  readonly size?: number;
  /** Dot radius as a share of the viewbox. */
  readonly dotShare?: number;
  readonly className?: string;
}

const PAD = 14;

interface Projection {
  readonly path: string;
  readonly project: (index: number) => readonly [number, number];
}

function projection(mapX: readonly number[], mapY: readonly number[], size: number): Projection {
  const minX = Math.min(...mapX), maxX = Math.max(...mapX), minY = Math.min(...mapY), maxY = Math.max(...mapY);
  const scale = (size - 2 * PAD) / Math.max(maxX - minX, maxY - minY, 1);
  const offX = (size - (maxX - minX) * scale) / 2;
  const offY = (size - (maxY - minY) * scale) / 2;
  const project = (index: number): readonly [number, number] => [offX + ((mapX[index] ?? minX) - minX) * scale, size - offY - ((mapY[index] ?? minY) - minY) * scale];
  // One point every ~8 viewbox units is plenty for the outline and keeps the markup small.
  const step = Math.max(1, Math.floor(mapX.length / 240));
  const points: string[] = [];
  for (let i = 0; i < mapX.length; i += step) {
    const [x, y] = project(i);
    points.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return { path: `M${points.join('L')}Z`, project };
}

export function TrackCursorMap({ mapX, mapY, cars, label, size = 320, dotShare = 0.024, className = 'block h-auto w-full' }: Props) {
  const { path, project } = useMemo(() => projection(mapX, mapY, size), [mapX, mapY, size]);
  const start = project(0);
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className={className} role="img" aria-label={label}>
      <path d={path} fill="none" stroke="var(--color-line)" strokeWidth={9} strokeLinejoin="round" />
      <path d={path} fill="none" stroke="var(--color-fog)" strokeWidth={2} strokeLinejoin="round" />
      <circle cx={start[0]} cy={start[1]} r={4} fill="var(--color-chalk)" />
      {cars.map((car) => {
        const [x, y] = project(car.index);
        // Teammates share a colour: the second dot is outlined, like the dashed teammate line.
        return car.hollow === true
          ? <circle key={car.key} data-car={car.key} cx={x} cy={y} r={size * dotShare} fill="var(--color-surface)" stroke={car.color} strokeWidth={3} />
          : <circle key={car.key} data-car={car.key} cx={x} cy={y} r={size * dotShare} fill={car.color} stroke="var(--color-surface)" strokeWidth={2} />;
      })}
    </svg>
  );
}

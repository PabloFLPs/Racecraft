// Top-down car marker for SVG maps. Renders on the server and in islands alike.
import { CAR_BODY_PATH, CAR_DETAIL_PATH, CAR_LENGTH } from './car-shape.ts';

interface Props {
  /** Centre of the car, in the parent SVG's coordinates. */
  readonly x: number;
  readonly y: number;
  /** Direction of travel in radians, 0 = +x, counter-clockwise, in a y-up frame (headingsRad). */
  readonly headingRad: number;
  /** Length of the car in SVG units. */
  readonly length: number;
  /** CSS colour: a token (var(--color-accent)) or a team colour from teamColor(). */
  readonly color: string;
  /** Second car of the same team: outlined instead of filled, like the dashed teammate line in charts. */
  readonly hollow?: boolean;
}

const round = (value: number): number => Math.round(value * 100) / 100;

export function CarIcon({ x, y, headingRad, length, color, hollow = false }: Props) {
  const scale = length / CAR_LENGTH;
  // SVG rotates clockwise with y pointing down: a y-up heading becomes its negative, in degrees.
  const degrees = round((-headingRad * 180) / Math.PI);
  return (
    <g transform={`translate(${round(x)} ${round(y)}) rotate(${degrees}) scale(${round(scale * 1000) / 1000})`} aria-hidden="true">
      <path d={CAR_BODY_PATH} fill={hollow ? 'var(--color-surface)' : color} stroke={hollow ? color : 'var(--color-surface)'} strokeWidth={hollow ? 6 : 4} strokeLinejoin="round" />
      <path d={CAR_DETAIL_PATH} fill="var(--color-on-accent)" />
    </g>
  );
}

// The car marker: an original, generic top-down open-wheel silhouette (not any real car, no livery).
// One definition feeds both the SVG icon (2D maps) and the three.js shape (3D relief).
// Units: the car is 100 long and 44 wide, centred on (0, 0), nose pointing to +x, y pointing up.

export type Polygon = readonly (readonly [number, number])[];

export const CAR_LENGTH = 100;
export const CAR_WIDTH = 44;

/** Painted in the marker colour: body with sidepods, front and rear wings. */
export const CAR_BODY: readonly Polygon[] = [
  // Nose, cockpit and sidepods, as one outline.
  [[50, -2.5], [50, 2.5], [21, 4], [12, 6], [6, 12], [-22, 12], [-32, 7], [-42, 5], [-42, -5], [-32, -7], [-22, -12], [6, -12], [12, -6], [21, -4]],
  // Front wing.
  [[40, -19], [47, -18], [47, 18], [40, 19]],
  // Rear wing.
  [[-50, -14], [-43, -14], [-43, 14], [-50, 14]],
];

/** Painted dark: the four exposed wheels and the cockpit opening. */
export const CAR_DETAIL: readonly Polygon[] = [
  [[22, 13], [34, 13], [34, 21], [22, 21]],
  [[22, -21], [34, -21], [34, -13], [22, -13]],
  [[-33, 13], [-19, 13], [-19, 22], [-33, 22]],
  [[-33, -22], [-19, -22], [-19, -13], [-33, -13]],
  [[2, -3.5], [14, -2.5], [14, 2.5], [2, 3.5]],
];

/** SVG path data; SVG's y points down, so the outline is mirrored to keep the shape as drawn. */
export function polygonsToPath(polygons: readonly Polygon[]): string {
  return polygons.map((polygon) => `M${polygon.map(([x, y]) => `${x} ${-y}`).join('L')}Z`).join('');
}

export const CAR_BODY_PATH = polygonsToPath(CAR_BODY);
export const CAR_DETAIL_PATH = polygonsToPath(CAR_DETAIL);

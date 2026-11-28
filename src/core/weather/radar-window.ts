// Map geometry for the rain radar (ADR 0024, proposed): a rectangular view around a point at a map zoom,
// the web-map tiles that cover it (base map at the view's zoom, radar at its own lower zoom, scaled up),
// and how long a kilometre is on screen. Web Mercator, 256 px tiles.

export const TILE_PX = 256;
const EARTH_M_PER_PX_Z0 = 156_543.033_928; // equator, 256 px tiles

/** Latitude/longitude → world pixels at `zoom` (Web Mercator). */
export function project(latitude: number, longitude: number, zoom: number): { readonly x: number; readonly y: number } {
  const size = TILE_PX * 2 ** zoom;
  const sin = Math.sin((latitude * Math.PI) / 180);
  return {
    x: ((longitude + 180) / 360) * size,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * size,
  };
}

export const kmPerPixel = (latitude: number, zoom: number): number => (EARTH_M_PER_PX_Z0 * Math.cos((latitude * Math.PI) / 180)) / 2 ** zoom / 1000;

export interface MapView {
  readonly zoom: number;
  /** The centre, in world pixels at `zoom`. */
  readonly centreX: number;
  readonly centreY: number;
  /** The view's corner and size, in world pixels at `zoom` (an SVG viewBox). */
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
  readonly kmPerPx: number;
}

export function mapView(latitude: number, longitude: number, zoom: number, width: number, height: number): MapView {
  const centre = project(latitude, longitude, zoom);
  return { zoom, centreX: centre.x, centreY: centre.y, left: centre.x - width / 2, top: centre.y - height / 2, width, height, kmPerPx: kmPerPixel(latitude, zoom) };
}

export interface PlacedTile {
  readonly z: number;
  readonly x: number;
  readonly y: number;
  /** Where the tile sits in the view's pixel space, and its side there (256 × 2^(view zoom − tile zoom)). */
  readonly left: number;
  readonly top: number;
  readonly size: number;
}

/** Tiles of zoom `tileZoom` (≤ the view's) that cover the view, placed in the view's pixel space. */
export function tilesCovering(view: MapView, tileZoom: number): readonly PlacedTile[] {
  if (tileZoom > view.zoom) throw new RangeError(`tile zoom ${tileZoom} above the view's ${view.zoom}`);
  const size = TILE_PX * 2 ** (view.zoom - tileZoom);
  const max = 2 ** tileZoom - 1;
  const out: PlacedTile[] = [];
  for (let x = Math.max(0, Math.floor(view.left / size)); x <= Math.min(max, Math.floor((view.left + view.width) / size)); x++) {
    for (let y = Math.max(0, Math.floor(view.top / size)); y <= Math.min(max, Math.floor((view.top + view.height) / size)); y++) {
      out.push({ z: tileZoom, x, y, left: x * size, top: y * size, size });
    }
  }
  return out;
}

const RING_STEPS_KM = [1, 2, 5, 10, 25, 50, 100] as const;

/** Ring spacing that gives at most 6 rings out to `halfKm` (half the view's width): 1, 2, 5, 10, 25, 50 or 100 km. */
export const ringStepForHalfWidth = (halfKm: number): number => RING_STEPS_KM.find((step) => halfKm / step <= 6) ?? 100;

export const ringStepKm = (view: MapView): number => ringStepForHalfWidth((view.width / 2) * view.kmPerPx);

/** The smallest ring step that keeps rings at least `minPx` apart on screen (labels never collide). */
export const ringStepForScale = (kmPerPx: number, minPx = 72): number => RING_STEPS_KM.find((step) => step / kmPerPx >= minPx) ?? 100;

/** The point `km` due east of a latitude/longitude (for a ring's label), on a sphere of 6371 km. */
export function eastOf(latitude: number, longitude: number, km: number): { readonly latitude: number; readonly longitude: number } {
  return { latitude, longitude: longitude + (km / (6371 * Math.cos((latitude * Math.PI) / 180))) * (180 / Math.PI) };
}

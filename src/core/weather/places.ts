// Fixed places the weather features ask about or draw (ADR 0023, 0024).

export interface NamedPlace { readonly name: string; readonly latitude: number; readonly longitude: number }

/** Circuito dos Cristais: centre of the full 4.42 km layout (mean of its OSM centreline points). */
export const CRISTAIS = {
  latitude: -18.8058,
  longitude: -44.408,
  timezone: 'America/Sao_Paulo',
  /** Towns for orientation on the radar, at approximate positions (the page says so). */
  radarPlaces: [
    { name: 'Belo Horizonte', latitude: -19.92, longitude: -43.94 },
    { name: 'Sete Lagoas', latitude: -19.47, longitude: -44.25 },
    { name: 'Diamantina', latitude: -18.24, longitude: -43.6 },
    { name: 'Três Marias', latitude: -18.21, longitude: -45.24 },
    { name: 'Curvelo', latitude: -18.756, longitude: -44.431 },
  ] as readonly NamedPlace[],
} as const;

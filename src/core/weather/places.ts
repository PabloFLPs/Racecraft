// Fixed places the weather features ask about or draw (ADR 0023, 0024).

/** Circuito dos Cristais: centre of the full 4.42 km layout (mean of its OSM centreline points). */
export const CRISTAIS = {
  latitude: -18.8058,
  longitude: -44.408,
  timezone: 'America/Sao_Paulo',
  /** Fitted on 7 measured Curvelo race days (2026 rounds 1 and 8): darker than the all-circuit 0.85 (ADR 0025). */
  asphaltAbsorptivity: 0.9,
} as const;

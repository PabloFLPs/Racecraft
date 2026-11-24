// Corner names only where they are well known; every other corner is shown as T<number>.
// Keyed by the upstream CircuitName. Names are proper nouns: not translated.
const CORNER_NAMES: Readonly<Record<string, Readonly<Record<number, string>>>> = {
  // Official 15-corner numbering (the same as upstream corners.json). Source: Mercedes-AMG F1, "How the
  // Interlagos Corners Got Their Names" (2025-11-03); P1 Travel's track guide agrees. Checked 2026-11-24.
  Interlagos: { 1: 'S do Senna', 2: 'S do Senna', 3: 'Curva do Sol', 4: 'Descida do Lago', 5: 'Descida do Lago', 6: 'Ferradura', 7: 'Ferradura', 8: 'Laranjinha', 9: 'Pinheirinho', 10: 'Bico de Pato', 11: 'Mergulho', 12: 'Junção', 13: 'Café', 14: 'Subida dos Boxes', 15: 'Arquibancadas' },
  'Spa-Francorchamps': { 1: 'La Source', 2: 'Eau Rouge', 3: 'Raidillon', 4: 'Raidillon', 5: 'Les Combes', 10: 'Pouhon', 17: 'Blanchimont', 18: 'Bus Stop', 19: 'Bus Stop' },
  Suzuka: { 8: 'Degner', 9: 'Degner', 11: 'Hairpin', 13: 'Spoon', 14: 'Spoon', 15: '130R', 16: 'Chicane', 17: 'Chicane' },
};

export function cornerLabel(circuitName: string, corner: number | null): string {
  if (corner === null) return '—';
  const name = CORNER_NAMES[circuitName]?.[corner];
  return name === undefined ? `T${corner}` : `T${corner} ${name}`;
}

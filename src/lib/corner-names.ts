// Corner names only where they are well known; every other corner is shown as T<number>.
// Keyed by the upstream CircuitName. Names are proper nouns: not translated.
const CORNER_NAMES: Readonly<Record<string, Readonly<Record<number, string>>>> = {
  Interlagos: { 1: 'S do Senna', 2: 'S do Senna', 3: 'Curva do Sol', 4: 'Descida do Lago', 6: 'Ferradura', 7: 'Laranjinha', 8: 'Pinheirinho', 10: 'Bico de Pato', 11: 'Mergulho', 12: 'Junção', 13: 'Subida dos Boxes', 14: 'Subida dos Boxes' },
  'Spa-Francorchamps': { 1: 'La Source', 2: 'Eau Rouge', 3: 'Raidillon', 4: 'Raidillon', 5: 'Les Combes', 10: 'Pouhon', 17: 'Blanchimont', 18: 'Bus Stop', 19: 'Bus Stop' },
  Suzuka: { 8: 'Degner', 9: 'Degner', 11: 'Hairpin', 13: 'Spoon', 14: 'Spoon', 15: '130R', 16: 'Chicane', 17: 'Chicane' },
};

export function cornerLabel(circuitName: string, corner: number | null): string {
  if (corner === null) return '—';
  const name = CORNER_NAMES[circuitName]?.[corner];
  return name === undefined ? `T${corner}` : `T${corner} ${name}`;
}

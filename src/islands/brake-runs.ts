/** Contiguous true stretches of a boolean series, as [startIndex, endIndex] pairs. */
export function brakeRunsFromFlags(flags: readonly boolean[]): [number, number][] {
  const runs: [number, number][] = [];
  let start: number | null = null;
  flags.forEach((on, index) => {
    if (on && start === null) start = index;
    if (!on && start !== null) {
      runs.push([start, index - 1]);
      start = null;
    }
  });
  if (start !== null) runs.push([start, flags.length - 1]);
  return runs;
}

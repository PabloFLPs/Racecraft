// "What if…?": give a driver back the seconds lost in a tyre switch and see where they would have finished.
// Only lead-lap finishers can be re-ranked by time; lapped cars and retirements cannot.

import type { ClassificationRow, SwitchEntry } from './types.ts';

type Finisher = ClassificationRow & { readonly finishSessionTimeSec: number };

export function leadLapFinishers(classification: readonly ClassificationRow[]): Finisher[] {
  const winner = classification[0];
  if (winner === undefined) return [];
  return classification.filter((row): row is Finisher => row.lapsCompleted === winner.lapsCompleted && row.finishSessionTimeSec !== null);
}

/** Seconds a driver plausibly lost in the switch: pit-lane + out-lap excess, else the net loss vs the field. */
export function estimatedLossSec(entry: SwitchEntry): number {
  const explained = Math.max(0, entry.pitLaneDeltaSec ?? 0) + Math.max(0, entry.outLapDeltaSec ?? 0);
  return explained > 0 ? explained : Math.max(0, -(entry.netGainVsFieldSec ?? 0));
}

/** Finishing position if `driver` had crossed the line `savedSec` earlier. Null if not a lead-lap finisher. */
export type FinishTime = Pick<Finisher, 'driver' | 'finishSessionTimeSec'>;

export function positionIfFaster(finishers: readonly FinishTime[], driver: string, savedSec: number): number | null {
  const own = finishers.find((row) => row.driver === driver);
  if (own === undefined) return null;
  const newTime = own.finishSessionTimeSec - Math.max(0, savedSec);
  return finishers.filter((row) => row.driver !== driver && row.finishSessionTimeSec < newTime).length + 1;
}

export interface WhatIfCandidate {
  readonly driver: string;
  readonly lossSec: number;
  readonly actualPosition: number;
  readonly positionWithoutLoss: number;
}

/** Candidates for one window, the most story-worthy first (most positions recovered, then biggest loss). */
export function whatIfCandidates(classification: readonly ClassificationRow[], entries: readonly SwitchEntry[]): WhatIfCandidate[] {
  const finishers = leadLapFinishers(classification);
  return entries
    .flatMap((entry) => {
      const own = finishers.find((row) => row.driver === entry.driver);
      if (own === undefined) return [];
      const lossSec = Math.round(estimatedLossSec(entry) * 10) / 10;
      return [{ driver: entry.driver, lossSec, actualPosition: own.finalPosition, positionWithoutLoss: positionIfFaster(finishers, entry.driver, lossSec) ?? own.finalPosition }];
    })
    .sort((a, b) => b.actualPosition - b.positionWithoutLoss - (a.actualPosition - a.positionWithoutLoss) || b.lossSec - a.lossSec);
}

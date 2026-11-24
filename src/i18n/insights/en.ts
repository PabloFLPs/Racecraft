import type { Insight } from '../../core/race/insights.ts';
import { strong, type RichText } from '../rich.ts';
import { penaltyLength, penaltyReason, type WriterContext } from './context.ts';

export function writeInsightEn(insight: Insight, { name, f, t }: WriterContext): RichText {
  switch (insight.kind) {
    case 'win': {
      if (insight.finishedUnder !== null && insight.runnerUp !== null) {
        const before = insight.marginBeforeNeutralisationSec;
        return [strong(name(insight.winner)), ` won behind the ${insight.finishedUnder === 'SC' ? 'safety car' : 'VSC'}`,
          before === null ? '.' : `; before the neutralisation, ${name(insight.runnerUp)} was `, ...(before === null ? [] : [strong(`${f.num(before)} s`), ' behind.'])];
      }
      if (insight.marginSec !== null && insight.runnerUp !== null)
        return [strong(name(insight.winner)), ' won by ', strong(`${f.num(insight.marginSec)} s`), ` from ${name(insight.runnerUp)}`, insight.third === null ? '.' : `, with ${name(insight.third)} completing the podium.`];
      return [strong(name(insight.winner)), insight.runnerUp === null ? ' won.' : ` won by a lap or more from ${name(insight.runnerUp)}.`];
    }
    case 'phases':
      return [`A ${insight.phases.length}-phase tyre race: `, insight.phases.map((p) => `${t.tyres.family[p.family]} (L${p.fromLap}–${p.toLap})`).join(' → '), '.'];
    case 'biggest-climber': {
      const parts = insight.climbers.map((c) => `${name(c.driver)} (P${c.fromPosition} → P${c.toPosition})`);
      return [insight.climbers.length > 1 ? 'Biggest climbers, tied: ' : 'Biggest climber: ', strong(parts.join(' and ')), `, ${insight.gained} places gained since the end of lap 1.`];
    }
    case 'retirement':
      return ['Retirement: ', strong(name(insight.driver)), ` went out on L${insight.lap} while running P${insight.position}.`];
    case 'switch-window': {
      const reasons = [
        insight.worst.extraPitLaneSec === null ? null : `${f.num(insight.worst.extraPitLaneSec)} s extra in the pit lane`,
        insight.worst.extraOutLapSec === null ? null : `${f.num(insight.worst.extraOutLapSec)} s extra on the out lap`,
      ].filter((reason): reason is string => reason !== null);
      return [
        `Switch from ${t.tyres.family[insight.fromFamily]} to ${t.tyres.family[insight.toFamily]} (L${insight.fromLap}–${insight.toLap}): the biggest winner was `,
        strong(name(insight.best.driver)), ` (${f.signed(insight.best.netGainSec)} s vs the field, stopped on L${insight.best.stopLap}); the biggest loser was `,
        strong(name(insight.worst.driver)), ` (${f.signed(insight.worst.netGainSec)} s${reasons.length > 0 ? `: ${reasons.join(' and ')}` : ''}).`,
      ];
    }
    case 'decisive-battle': {
      const b = insight.battle;
      return ['Strategy battle: ', strong(t.debrief.strategy.outcome[b.outcome](name(b.firstStopper), name(b.secondStopper))), `, a ${f.num(Math.abs(b.firstStopperGainSec))} s swing.`];
    }
    case 'neutralised-stops': {
      const { period } = insight;
      const laps = period.toLap > period.fromLap ? `L${period.fromLap}–${period.toLap}` : `L${period.fromLap}`;
      return [`${period.kind === 'SC' ? 'Safety car' : 'VSC'} on ${laps}: `, strong(`${insight.stops} drivers`), ' took the chance to stop', insight.savingSec === null ? '.' : ` (each stop about ${f.num(insight.savingSec, 0)} s cheaper than under green).`];
    }
    case 'red-flag':
      return insight.incidents.flatMap((incident, index) => {
        const span = (from: number, to: number): string => (to > from ? `L${from}–${to}` : `L${from}`);
        const lead = [
          incident.before === null ? '' : `${incident.before.kind === 'SC' ? 'Safety car' : 'VSC'} on ${span(incident.before.fromLap, incident.before.toLap)}, then `,
          `${incident.before === null ? 'Red' : 'red'} flag on ${span(incident.redFromLap, incident.redToLap)}`,
          incident.after === null ? '' : ` and the ${incident.after.kind === 'SC' ? 'safety car' : 'VSC'} again on ${span(incident.after.fromLap, incident.after.toLap)}`,
          ': ',
        ].join('');
        const story = incident.stoppedBefore > 0
          ? [lead, strong(`${incident.stoppedBefore} driver${incident.stoppedBefore === 1 ? '' : 's'}`), ` had already pitted under the ${incident.before?.kind === 'SC' ? 'safety car' : 'VSC'}; under the red flag anyone could change tyres for free, so ${incident.stoppedBefore === 1 ? 'that driver' : 'they'} paid for a stop the rest did not need.`]
          : [lead, 'a “free” tyre change for the whole field.'];
        return index === 0 ? story : [' ', ...story];
      });
    case 'costly-stop':
      return ['Most expensive stop: ', strong(name(insight.driver)), ` on L${insight.lap}, ${f.num(insight.pitLaneSec)} s in the pit lane (${f.signed(insight.deltaSec)} s vs the median).`];
    case 'common-strategy':
      return [`Strategy: ${insight.drivers} drivers made ${insight.stops} stop${insight.stops === 1 ? '' : 's'}. The winner made ${insight.winnerStops} and used ${insight.winnerCompounds.map((c) => t.tyres.compound[c]).join(' → ')}${insight.winnerRedFlagChange ? ' (including the red-flag tyre change)' : ''}.`];
    case 'dry-pace':
      return ['In the dry, the strongest pace was ', strong(name(insight.leader)), `’s (median ${f.lapTime(insight.medianLapSec)}), ${f.num(insight.deltaSec, 2)} s a lap clear of ${insight.second.map(name).join(' and ')}${insight.second.length > 1 ? ', tied' : ''}.`];
    case 'fastest-lap':
      return [`Fastest lap: ${name(insight.driver)}, ${f.lapTime(insight.timeSec)} on L${insight.lap}.`];
    case 'penalties':
      return [`Race penalties: ${insight.groups.map((g) => `${name(g.driver)} ${penaltyLength(g, t)}${g.count > 1 ? ` ×${g.count}` : ''} (${penaltyReason(g, t)})`).join('; ')}.`];
  }
}

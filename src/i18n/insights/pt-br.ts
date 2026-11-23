import type { Insight } from '../../core/race/insights.ts';
import { strong, type RichText } from '../rich.ts';
import type { WriterContext } from './context.ts';

export function writeInsightPtBr(insight: Insight, { name, f, t }: WriterContext): RichText {
  switch (insight.kind) {
    case 'win':
      if (insight.marginSec !== null && insight.runnerUp !== null)
        return [strong(name(insight.winner)), ' venceu com ', strong(`${f.num(insight.marginSec)} s`), ` sobre ${name(insight.runnerUp)}`, insight.third === null ? '.' : `; ${name(insight.third)} completou o pódio.`];
      return [strong(name(insight.winner)), insight.runnerUp === null ? ' venceu.' : ` venceu com uma volta ou mais sobre ${name(insight.runnerUp)}.`];
    case 'phases':
      return [`Corrida em ${insight.phases.length} fases de pneus: `, insight.phases.map((p) => `${t.tyres.family[p.family]} (V${p.fromLap}–${p.toLap})`).join(' → '), '.'];
    case 'biggest-climber':
      return ['Maior escalada: ', strong(name(insight.driver)), `, de P${insight.fromPosition} após a 1ª volta para P${insight.toPosition} (+${insight.gained}).`];
    case 'switch-window': {
      const reasons = [
        insight.worst.extraPitLaneSec === null ? null : `${f.num(insight.worst.extraPitLaneSec)} s a mais no pit lane`,
        insight.worst.extraOutLapSec === null ? null : `${f.num(insight.worst.extraOutLapSec)} s a mais na volta de saída`,
      ].filter((reason): reason is string => reason !== null);
      return [
        `Na troca de ${t.tyres.family[insight.fromFamily]} para ${t.tyres.family[insight.toFamily]} (V${insight.fromLap}–${insight.toLap}), quem mais ganhou foi `,
        strong(name(insight.best.driver)), ` (${f.signed(insight.best.netGainSec)} s em relação ao grid, parou na V${insight.best.stopLap}); quem mais perdeu foi `,
        strong(name(insight.worst.driver)), ` (${f.signed(insight.worst.netGainSec)} s${reasons.length > 0 ? `: ${reasons.join(' e ')}` : ''}).`,
      ];
    }
    case 'decisive-battle': {
      const b = insight.battle;
      return ['Duelo de estratégia: ', strong(t.debrief.strategy.outcome[b.outcome](name(b.firstStopper), name(b.secondStopper))), `, uma virada de ${f.num(Math.abs(b.firstStopperGainSec))} s.`];
    }
    case 'neutralised-stops': {
      const { period } = insight;
      const laps = period.toLap > period.fromLap ? `V${period.fromLap}–${period.toLap}` : `V${period.fromLap}`;
      return [`${period.kind === 'SC' ? 'Safety car' : 'VSC'} na ${laps}: `, strong(`${insight.stops} pilotos`), ' aproveitaram para parar', insight.savingSec === null ? '.' : ` (parada ~${f.num(insight.savingSec, 0)} s mais barata que em bandeira verde).`];
    }
    case 'red-flag':
      return [`Bandeira vermelha na ${insight.laps.map((lap) => `V${lap}`).join(', ')}: todo o grid trocou de pneus sem perder tempo no pit lane.`];
    case 'costly-stop':
      return ['Pit stop mais caro: ', strong(name(insight.driver)), ` na V${insight.lap}, ${f.num(insight.pitLaneSec)} s no pit lane (${f.signed(insight.deltaSec)} s em relação à mediana).`];
    case 'common-strategy':
      return [`Estratégia: ${insight.drivers} pilotos fizeram ${insight.stops} parada${insight.stops === 1 ? '' : 's'}; o vencedor foi de ${insight.winnerCompounds.map((c) => t.tyres.compound[c]).join(' → ')}.`];
    case 'dry-pace':
      return ['No seco, o ritmo mais forte foi de ', strong(name(insight.leader)), ` (mediana ${f.lapTime(insight.medianLapSec)}), ${f.num(insight.deltaSec, 2)} s por volta à frente de ${name(insight.second)}.`];
    case 'fastest-lap':
      return [`Volta mais rápida: ${name(insight.driver)}, ${f.lapTime(insight.timeSec)} na V${insight.lap}.`];
    case 'penalties':
      return [`Punições na corrida: ${insight.groups.map((g) => `${name(g.driver)} +${g.seconds} s${g.kind === 'stop-go' ? ` ${t.debrief.penalties.stopGo}` : ''}${g.count > 1 ? ` ×${g.count}` : ''} (${g.reason === 'other' && g.rawReason !== '' ? g.rawReason.toLowerCase() : t.debrief.penalties.reason[g.reason]})`).join('; ')}.`];
  }
}

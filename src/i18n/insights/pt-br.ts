import type { Insight } from '../../core/race/insights.ts';
import { strong, type RichText } from '../rich.ts';
import { penaltyLength, penaltyReason, type WriterContext } from './context.ts';

export function writeInsightPtBr(insight: Insight, { name, f, t }: WriterContext): RichText {
  switch (insight.kind) {
    case 'win': {
      if (insight.finishedUnder !== null && insight.runnerUp !== null) {
        const before = insight.marginBeforeNeutralisationSec;
        return [strong(name(insight.winner)), ` venceu atrás do ${insight.finishedUnder === 'SC' ? 'safety car' : 'VSC'}`,
          before === null ? '.' : `; antes da neutralização, ${name(insight.runnerUp)} estava a `, ...(before === null ? [] : [strong(`${f.num(before)} s`), '.'])];
      }
      if (insight.marginSec !== null && insight.runnerUp !== null)
        return [strong(name(insight.winner)), ' venceu com ', strong(`${f.num(insight.marginSec)} s`), ` de vantagem sobre ${name(insight.runnerUp)}`, insight.third === null ? '.' : `; ${name(insight.third)} completou o pódio.`];
      return [strong(name(insight.winner)), insight.runnerUp === null ? ' venceu.' : ` venceu com uma volta ou mais de vantagem sobre ${name(insight.runnerUp)}.`];
    }
    case 'phases':
      return [`Corrida em ${insight.phases.length} fases de pneus: `, insight.phases.map((p) => `${t.tyres.family[p.family]} (V${p.fromLap}–${p.toLap})`).join(' → '), '.'];
    case 'biggest-climber': {
      const parts = insight.climbers.map((c) => `${name(c.driver)} (P${c.fromPosition} → P${c.toPosition})`);
      return [insight.climbers.length > 1 ? 'Quem mais ganhou posições, empatados: ' : 'Quem mais ganhou posições: ', strong(parts.join(' e ')), `, ${insight.gained} posições ganhas desde o fim da 1ª volta.`];
    }
    case 'retirement':
      return ['Abandono: ', strong(name(insight.driver)), ` saiu da corrida na V${insight.lap} quando estava em P${insight.position}.`];
    case 'switch-window': {
      const reasons = [
        insight.worst.extraPitLaneSec === null ? null : `${f.num(insight.worst.extraPitLaneSec)} s a mais no pit lane`,
        insight.worst.extraOutLapSec === null ? null : `${f.num(insight.worst.extraOutLapSec)} s a mais na volta de saída`,
      ].filter((reason): reason is string => reason !== null);
      return [
        `Na troca de ${t.tyres.family[insight.fromFamily]} para ${t.tyres.family[insight.toFamily]} (V${insight.fromLap}–${insight.toLap}), quem mais ganhou foi `,
        strong(name(insight.best.driver)), `: ${f.signed(insight.best.netGainSec)} s em relação ao pelotão, com parada na V${insight.best.stopLap}. Quem mais perdeu foi `,
        strong(name(insight.worst.driver)), `: ${f.signed(insight.worst.netGainSec)} s${reasons.length > 0 ? ` (${reasons.join(' e ')})` : ''}.`,
      ];
    }
    case 'decisive-battle': {
      const b = insight.battle;
      return ['Duelo de estratégia: ', strong(t.debrief.strategy.outcome[b.outcome](name(b.firstStopper), name(b.secondStopper))), `, uma virada de ${f.num(Math.abs(b.firstStopperGainSec))} s.`];
    }
    case 'neutralised-stops': {
      const { period } = insight;
      const laps = period.toLap > period.fromLap ? `V${period.fromLap}–${period.toLap}` : `V${period.fromLap}`;
      return [`${period.kind === 'SC' ? 'Safety car' : 'VSC'} na ${laps}: `, strong(`${insight.stops} pilotos`), ' aproveitaram para parar', insight.savingSec === null ? '.' : ` (cada parada custou cerca de ${f.num(insight.savingSec, 0)} s a menos que em bandeira verde).`];
    }
    case 'red-flag':
      return insight.incidents.flatMap((incident, index) => {
        const span = (from: number, to: number): string => (to > from ? `V${from}–${to}` : `V${from}`);
        const lead = [
          incident.before === null ? '' : `${incident.before.kind === 'SC' ? 'Safety car' : 'VSC'} na ${span(incident.before.fromLap, incident.before.toLap)}, depois `,
          `${incident.before === null ? 'Bandeira' : 'bandeira'} vermelha na ${span(incident.redFromLap, incident.redToLap)}`,
          incident.after === null ? '' : ` e ${incident.after.kind === 'SC' ? 'safety car' : 'VSC'} de novo na ${span(incident.after.fromLap, incident.after.toLap)}`,
          ': ',
        ].join('');
        const story = incident.stoppedBefore > 0
          ? [lead, strong(`${incident.stoppedBefore} piloto${incident.stoppedBefore === 1 ? '' : 's'}`), ` já ${incident.stoppedBefore === 1 ? 'tinha parado' : 'tinham parado'} sob o ${incident.before?.kind === 'SC' ? 'safety car' : 'VSC'}; sob a bandeira vermelha qualquer um podia trocar de pneus sem perder tempo, então ${incident.stoppedBefore === 1 ? 'essa parada custou' : 'essas paradas custaram'} um tempo que os outros não perderam.`]
          : [lead, 'todo o grid trocou de pneus sem perder tempo no pit lane.'];
        return index === 0 ? story : [' ', ...story];
      });
    case 'costly-stop':
      return ['Pit stop mais caro: ', strong(name(insight.driver)), ` na V${insight.lap}, ${f.num(insight.pitLaneSec)} s no pit lane (${f.signed(insight.deltaSec)} s em relação à mediana).`];
    case 'common-strategy':
      return [`Estratégia: ${insight.drivers} pilotos fizeram ${insight.stops} parada${insight.stops === 1 ? '' : 's'}. O vencedor fez ${insight.winnerStops} parada${insight.winnerStops === 1 ? '' : 's'} e usou ${insight.winnerCompounds.map((c) => t.tyres.compound[c]).join(' → ')}${insight.winnerRedFlagChange ? ' (contando a troca na bandeira vermelha)' : ''}.`];
    case 'dry-pace':
      return ['No seco, o ritmo mais forte foi de ', strong(name(insight.leader)), ` (mediana ${f.lapTime(insight.medianLapSec)}), ${f.num(insight.deltaSec, 2)} s por volta à frente de ${insight.second.map(name).join(' e ')}${insight.second.length > 1 ? ', empatados' : ''}.`];
    case 'fastest-lap':
      return [`Volta mais rápida: ${name(insight.driver)}, ${f.lapTime(insight.timeSec)} na V${insight.lap}.`];
    case 'penalties':
      return [`Punições na corrida: ${insight.groups.map((g) => `${name(g.driver)} ${penaltyLength(g, t)}${g.count > 1 ? ` ×${g.count}` : ''} (${penaltyReason(g, t)})`).join('; ')}.`];
  }
}

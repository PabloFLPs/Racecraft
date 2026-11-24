// Glossary: the terms a fan may not know, defined once per locale and attached to the sections that
// use them (Section `terms` prop) and listed on /glossary/.

import type { Locale } from './locales.ts';

export const TERM_IDS = [
  'stint', 'compound', 'undercut', 'overcut', 'pit-lane', 'pit-loss', 'safety-car', 'vsc', 'red-flag', 'neutralised',
  'lap-leader', 'field-median', 'switch-window', 'median-pace', 'rule-107', 'speed-trap', 'delta', 'gradient',
  'crest', 'compression', 'vertical-load', 'ideal-point', 'trail-braking', 'ghost-lap', 'setup', 'qualifying-position', 'fuel-correction',
] as const;
export type TermId = (typeof TERM_IDS)[number];

interface Entry {
  readonly term: string;
  readonly definition: string;
}

const PT_BR: Readonly<Record<TermId, Entry>> = {
  stint: { term: 'Stint', definition: 'Trecho da corrida feito com o mesmo jogo de pneus, entre a largada ou um pit stop e o pit stop seguinte.' },
  compound: { term: 'Composto', definition: 'O tipo de pneu: macio, médio e duro para pista seca; intermediário e de chuva para pista molhada. Mais macio é mais rápido e se desgasta antes.' },
  undercut: { term: 'Undercut', definition: 'Parar antes do rival para aproveitar o pneu novo, mais rápido, e voltar à frente dele quando ele também parar.' },
  overcut: { term: 'Overcut', definition: 'O contrário do undercut: ficar mais voltas na pista enquanto o rival para, e ganhar a posição com ar limpo ou pneus que ainda rendem.' },
  'pit-lane': { term: 'Pit lane', definition: 'A rua dos boxes. O tempo de pit lane vai da entrada à saída e inclui a troca de pneus; o limite de velocidade torna esse trecho mais lento que a pista.' },
  'pit-loss': { term: 'Perda por pit stop', definition: 'Quanto tempo um pit stop custa em relação a seguir na pista. Sob safety car ou VSC o pelotão anda devagar, então parar custa bem menos.' },
  'safety-car': { term: 'Safety car', definition: 'Carro de segurança que entra na pista depois de um incidente. O pelotão anda atrás dele em fila, sem ultrapassagens, e as diferenças entre os carros somem.' },
  vsc: { term: 'VSC', definition: 'Virtual safety car: todos precisam reduzir a velocidade, mas sem um carro à frente. As diferenças entre os carros se mantêm.' },
  'red-flag': { term: 'Bandeira vermelha', definition: 'Corrida interrompida. Os carros voltam ao pit lane e podem trocar pneus sem perder posição; por isso a troca não conta como pit stop aqui.' },
  neutralised: { term: 'Neutralização', definition: 'Qualquer período de safety car, VSC ou bandeira vermelha. Voltas neutralizadas ficam fora dos cálculos de ritmo.' },
  'lap-leader': { term: 'Líder da volta', definition: 'Quem cruzou a linha em primeiro em cada volta. É a referência do gap, mesmo quando o líder muda durante a corrida.' },
  'field-median': { term: 'Em relação ao pelotão', definition: 'Comparado com a mediana dos outros pilotos: um valor positivo quer dizer que o piloto ganhou mais tempo que o piloto típico naquele trecho.' },
  'switch-window': { term: 'Troca de pneus', definition: 'As voltas em que o pelotão passou de um tipo de pneu para outro (de intermediários para slicks, por exemplo). Quem acerta a volta da troca ganha muito tempo.' },
  'median-pace': { term: 'Ritmo pela mediana', definition: 'O tempo de volta do meio da lista de voltas limpas de cada piloto. A mediana ignora uma volta muito lenta ou muito rápida, ao contrário da média.' },
  'rule-107': { term: 'Regra dos 107%', definition: 'Uma volta mais de 7% mais lenta que a melhor é tratada como feita em outras condições (tráfego, chuva, problema) e fica fora da comparação.' },
  'fuel-correction': { term: 'Correção de combustível', definition: 'O carro fica mais leve a cada volta porque queima combustível, e isso o deixa mais rápido. Para medir só o desgaste do pneu, somamos esse ganho de volta: cerca de 0,03 s por kg, com o combustível da corrida dividido pelas voltas. É uma estimativa.' },
  'qualifying-position': { term: 'Posição no quali', definition: 'A ordem do treino classificatório: quem chegou ao Q3, pelo melhor tempo no Q3; depois quem caiu no Q2 e no Q1, pelo tempo de cada fase. Não é o grid de largada, porque punições no grid não aparecem nos dados públicos.' },
  'speed-trap': { term: 'Speed trap', definition: 'Ponto fixo da pista onde a velocidade de cada carro é medida. Não é necessariamente a velocidade máxima da volta.' },
  delta: { term: 'Delta', definition: 'A diferença de tempo acumulada entre duas voltas, ponto a ponto. Quando a linha sobe, o piloto B está perdendo tempo para o A naquele trecho.' },
  gradient: { term: 'Inclinação', definition: 'Quanto a pista sobe ou desce, em porcentagem: −5% quer dizer descer 5 m a cada 100 m. Na descida, a gravidade empurra o carro e a frenagem fica mais longa.' },
  crest: { term: 'Crista', definition: 'Topo de uma lombada. O carro fica mais leve, com menos carga nos pneus e menos aderência para frear.' },
  compression: { term: 'Compressão', definition: 'Fundo de um vale. O carro é pressionado contra o asfalto, ganha carga nos pneus e consegue frear mais forte.' },
  'vertical-load': { term: 'Carga vertical', definition: 'Quanto o carro é pressionado contra a pista, em relação ao próprio peso: 1× é plano, menos de 1× numa crista, mais de 1× numa compressão.' },
  'ideal-point': { term: 'Ponto ideal de frenagem', definition: 'O último ponto em que dá para começar a frear no limite do pneu e ainda chegar ao ápice na velocidade certa.' },
  'trail-braking': { term: 'Trail braking', definition: 'Continuar freando, aliviando aos poucos, enquanto já esterça para a curva. Pilotos reais fazem isso; o modelo do lab não, e por isso as zonas reais são mais longas.' },
  'ghost-lap': { term: 'Volta fantasma', definition: 'Duas voltas rodando juntas no mesmo relógio, como nos games: mostra onde cada carro estaria se largassem lado a lado. Aqui as posições valem só ao longo da volta, não para comparar traçados.' },
  setup: { term: 'Acerto (setup)', definition: 'Como a equipe regula o carro para a pista: asas, altura, suspensão, uso de energia. Mais asa dá mais aderência nas curvas rápidas e custa velocidade de reta.' },
};

const EN: Readonly<Record<TermId, Entry>> = {
  stint: { term: 'Stint', definition: 'A part of the race run on one set of tyres, between the start or a pit stop and the next stop.' },
  compound: { term: 'Compound', definition: 'The type of tyre: soft, medium and hard for a dry track; intermediate and full wet for a wet one. Softer is faster and wears sooner.' },
  undercut: { term: 'Undercut', definition: 'Stopping before a rival to use the faster new tyres, and coming out ahead once they stop too.' },
  overcut: { term: 'Overcut', definition: 'The opposite of the undercut: staying out while the rival stops, and gaining the place with clean air or tyres that still work.' },
  'pit-lane': { term: 'Pit lane', definition: 'The road through the pits. Pit-lane time runs from entry to exit and includes the tyre change; the speed limit makes it slower than the track.' },
  'pit-loss': { term: 'Pit loss', definition: 'How much a stop costs compared with staying out. Under a safety car or VSC the field is slow, so stopping costs much less.' },
  'safety-car': { term: 'Safety car', definition: 'A car that leads the field after an incident. Cars follow in line without overtaking, and the gaps between them disappear.' },
  vsc: { term: 'VSC', definition: 'Virtual safety car: everyone must slow down, without a car in front. The gaps between cars are kept.' },
  'red-flag': { term: 'Red flag', definition: 'The race is stopped. Cars return to the pit lane and may change tyres without losing places, so that change is not counted as a stop here.' },
  neutralised: { term: 'Neutralised', definition: 'Any safety-car, VSC or red-flag period. Neutralised laps are left out of pace calculations.' },
  'lap-leader': { term: 'Lap leader', definition: 'Whoever crossed the line first on each lap. It is the gap reference even when the lead changes during the race.' },
  'field-median': { term: 'Against the field', definition: 'Compared with the median of the other drivers: a positive value means the driver gained more time than a typical driver over that stretch.' },
  'switch-window': { term: 'Tyre switch', definition: 'The laps in which the field moved from one kind of tyre to another (intermediates to slicks, for example). Picking the right lap to switch gains a lot of time.' },
  'median-pace': { term: 'Median pace', definition: 'The lap time in the middle of each driver’s clean laps. Unlike the average, the median ignores one very slow or very fast lap.' },
  'rule-107': { term: '107% rule', definition: 'A lap more than 7% slower than the best is treated as set in other conditions (traffic, rain, a problem) and left out of the comparison.' },
  'fuel-correction': { term: 'Fuel correction', definition: 'The car gets lighter every lap as it burns fuel, which makes it faster. To measure tyre wear alone, that gain is added back: about 0.03 s per kg, with the race fuel spread over the laps. An estimate.' },
  'qualifying-position': { term: 'Qualifying position', definition: 'The qualifying order: drivers who reached Q3 by their best Q3 time, then those out in Q2 and Q1 by their time in that part. It is not the starting grid, because grid penalties are not in the public data.' },
  'speed-trap': { term: 'Speed trap', definition: 'A fixed point on the track where each car’s speed is measured. It is not necessarily the top speed of the lap.' },
  delta: { term: 'Delta', definition: 'The time difference between two laps, accumulated point by point. When the line rises, driver B is losing time to A on that stretch.' },
  gradient: { term: 'Gradient', definition: 'How much the track climbs or falls, in percent: −5% means dropping 5 m every 100 m. Downhill, gravity pushes the car and braking takes longer.' },
  crest: { term: 'Crest', definition: 'The top of a rise. The car goes light, with less load on the tyres and less grip to brake.' },
  compression: { term: 'Compression', definition: 'The bottom of a dip. The car is pressed into the tarmac, gains tyre load and can brake harder.' },
  'vertical-load': { term: 'Vertical load', definition: 'How hard the car is pressed into the track, relative to its weight: 1× is flat, below 1× over a crest, above 1× in a compression.' },
  'ideal-point': { term: 'Ideal braking point', definition: 'The latest point where you can start braking at the tyre limit and still reach the apex at the right speed.' },
  'trail-braking': { term: 'Trail braking', definition: 'Keeping some brake on, easing off gradually, while already turning in. Real drivers do it; the lab’s model does not, which is why real braking zones are longer.' },
  'ghost-lap': { term: 'Ghost lap', definition: 'Two laps run together on one clock, as in racing games: it shows where each car would be had they started side by side. Positions here are along the lap only; they cannot compare racing lines.' },
  setup: { term: 'Setup', definition: 'How a team adjusts the car for a track: wings, ride height, suspension, energy use. More wing gives more grip in fast corners and costs straight-line speed.' },
};

export function glossary(locale: Locale): Readonly<Record<TermId, Entry>> {
  return locale === 'pt-br' ? PT_BR : EN;
}

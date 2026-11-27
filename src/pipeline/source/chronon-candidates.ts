// 2026 Stock Car rounds listed by Chronon / Audace Tech but not yet checked against their sheets (ADR 0017
// addendum, 2026-11-27). URLs copied from the official listings, never guessed:
//   rounds 2–7  https://www.chronon.com.br/stock-car-pro-series-2026/
//   rounds 8–11 http://crono.audacetech.com.br/resultados/2026/<round>/ (new site from round 8)
// `scripts/fetch-chronon.ts` downloads them into .cache/stockcar/2026/; a race moves to CHRONON_RACES
// once its sheets parse and their headers match the round and circuit (the listings have wrong links:
// round 6's main-race lap sheet points to round 2's file, round 7's qualifying to round 4's).
// Round 9 (Brasília) is left out: an endurance race in pairs, two drivers per car.

const CHRONON = 'https://www.chronon.com.br/wp-content/uploads/2026';
const AUDACE = 'http://crono.audacetech.com.br/arquivos/2026';

export interface ChrononCandidate {
  readonly round: number;
  readonly roundSlug: string;
  readonly raceSlug: 'corrida-1' | 'corrida-2';
  readonly kind: 'sprint' | 'main';
  readonly circuitName: string;
  readonly lapSheetUrl: string;
  readonly resultsUrl: string;
  /** Known problem on the listing, to check when the files are in. */
  readonly note?: string;
}

export const CHRONON_CANDIDATES: readonly ChrononCandidate[] = [
  { round: 2, roundSlug: 'cascavel-2', raceSlug: 'corrida-1', kind: 'sprint', circuitName: 'Autódromo Zilmar Beux, Cascavel', lapSheetUrl: `${CHRONON}/03/SP26_2_P1_VAV.pdf`, resultsUrl: `${CHRONON}/06/Stock-Prova-1-apos-STJD_CASCAVEL_10_06_26.pdf`, note: 'results revised after STJD (June); original not linked' },
  { round: 2, roundSlug: 'cascavel-2', raceSlug: 'corrida-2', kind: 'main', circuitName: 'Autódromo Zilmar Beux, Cascavel', lapSheetUrl: `${CHRONON}/03/SP26_2_P2_VAV.pdf`, resultsUrl: `${CHRONON}/06/Stock-Prova-2-apos-STJD18_06_2026.pdf`, note: 'results revised after STJD (June); original not linked' },
  { round: 3, roundSlug: 'interlagos-3', raceSlug: 'corrida-1', kind: 'sprint', circuitName: 'Autódromo José Carlos Pace, Interlagos', lapSheetUrl: `${CHRONON}/04/SP26_3_P1_VAV.pdf`, resultsUrl: `${CHRONON}/05/SP26_3_P1_RES_ALT_14_05.pdf` },
  { round: 3, roundSlug: 'interlagos-3', raceSlug: 'corrida-2', kind: 'main', circuitName: 'Autódromo José Carlos Pace, Interlagos', lapSheetUrl: `${CHRONON}/04/SP26_3_P2_VAV.pdf`, resultsUrl: `${CHRONON}/05/SP26_3_P2_RES_ALT_14_05.pdf` },
  { round: 4, roundSlug: 'goiania-4', raceSlug: 'corrida-1', kind: 'sprint', circuitName: 'Autódromo Ayrton Senna, Goiânia', lapSheetUrl: `${CHRONON}/05/SP26_4_P1_VAV.pdf`, resultsUrl: `${CHRONON}/05/SP26_4_P1_RES_ALT.pdf` },
  { round: 4, roundSlug: 'goiania-4', raceSlug: 'corrida-2', kind: 'main', circuitName: 'Autódromo Ayrton Senna, Goiânia', lapSheetUrl: `${CHRONON}/05/SP26_4_P2_VAV.pdf`, resultsUrl: `${CHRONON}/05/SP26_4_P2_RES_ALT.pdf` },
  { round: 5, roundSlug: 'cuiaba-5', raceSlug: 'corrida-1', kind: 'sprint', circuitName: 'Autódromo Internacional de Cuiabá', lapSheetUrl: `${CHRONON}/06/SP26_5_P1_VAV.pdf`, resultsUrl: `${CHRONON}/06/SP26_5_P1_RES.pdf` },
  { round: 5, roundSlug: 'cuiaba-5', raceSlug: 'corrida-2', kind: 'main', circuitName: 'Autódromo Internacional de Cuiabá', lapSheetUrl: `${CHRONON}/06/SP26_5_P2_VAV.pdf`, resultsUrl: `${CHRONON}/06/SP26_5_P2_RES.pdf` },
  { round: 6, roundSlug: 'velocitta-6', raceSlug: 'corrida-1', kind: 'sprint', circuitName: 'Autódromo Velocitta, Mogi Guaçu', lapSheetUrl: `${CHRONON}/07/SP26_6_P1_VAV.pdf`, resultsUrl: `${CHRONON}/07/SP26_6_P1_RES_ALT.pdf` },
  { round: 6, roundSlug: 'velocitta-6', raceSlug: 'corrida-2', kind: 'main', circuitName: 'Autódromo Velocitta, Mogi Guaçu', lapSheetUrl: `${CHRONON}/07/SP26_6_P2_VAV.pdf`, resultsUrl: `${CHRONON}/07/SP26_6_P2_RES.pdf`, note: 'the listing links round 2’s lap sheet (SP26_2_P2_VAV.pdf); this URL follows the round’s own naming and must be checked' },
  { round: 7, roundSlug: 'santa-cruz-do-sul-7', raceSlug: 'corrida-1', kind: 'sprint', circuitName: 'Autódromo Internacional de Santa Cruz do Sul', lapSheetUrl: `${CHRONON}/08/SP26_7_P1_VAV.pdf`, resultsUrl: `${CHRONON}/08/SP26_7_P1_RES-1.pdf`, note: 'two results files listed (RES-1 and RES)' },
  { round: 7, roundSlug: 'santa-cruz-do-sul-7', raceSlug: 'corrida-2', kind: 'main', circuitName: 'Autódromo Internacional de Santa Cruz do Sul', lapSheetUrl: `${CHRONON}/08/SP26_7_P2_VAV.pdf`, resultsUrl: `${CHRONON}/08/SP26_7_P2_RES.pdf` },
  { round: 8, roundSlug: 'curvelo-8', raceSlug: 'corrida-1', kind: 'sprint', circuitName: 'Circuito dos Cristais, Curvelo', lapSheetUrl: `${AUDACE}/8a-sp/Stock_Prova_1_vav.pdf`, resultsUrl: `${AUDACE}/8a-sp/Stock_Prova_1.pdf`, note: 'new site and file names from this round' },
  { round: 8, roundSlug: 'curvelo-8', raceSlug: 'corrida-2', kind: 'main', circuitName: 'Circuito dos Cristais, Curvelo', lapSheetUrl: `${AUDACE}/8a-sp/SP26_8_P2_VAV.pdf`, resultsUrl: `${AUDACE}/8a-sp/SP26_8_P2_RES_ALT.pdf` },
  { round: 10, roundSlug: 'cascavel-10', raceSlug: 'corrida-1', kind: 'sprint', circuitName: 'Autódromo Zilmar Beux, Cascavel', lapSheetUrl: `${AUDACE}/10a-sp/SP26_10_P1_VAV.pdf`, resultsUrl: `${AUDACE}/10a-sp/SP26_10_P1_RES_ALT.pdf` },
  { round: 10, roundSlug: 'cascavel-10', raceSlug: 'corrida-2', kind: 'main', circuitName: 'Autódromo Zilmar Beux, Cascavel', lapSheetUrl: `${AUDACE}/10a-sp/SP26_10_P2_VAV.pdf`, resultsUrl: `${AUDACE}/10a-sp/RESULTADO_-_2a_CORRIDA.pdf` },
  { round: 11, roundSlug: 'velopark-11', raceSlug: 'corrida-1', kind: 'sprint', circuitName: 'Velopark, Nova Santa Rita', lapSheetUrl: `${AUDACE}/11a-sp/SP26_11_P1_VAV.pdf`, resultsUrl: `${AUDACE}/11a-sp/SP26_11_P1_RES_ALT.pdf` },
  { round: 11, roundSlug: 'velopark-11', raceSlug: 'corrida-2', kind: 'main', circuitName: 'Velopark, Nova Santa Rita', lapSheetUrl: `${AUDACE}/11a-sp/SP26_11_P2_VAV.pdf`, resultsUrl: `${AUDACE}/11a-sp/SP26_11_P2_RES_ALT.pdf` },
];

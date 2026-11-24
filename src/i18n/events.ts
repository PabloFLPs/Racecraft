// Grand Prix names per locale. Upstream names are English ("Belgian Grand Prix"); PT-BR readers say
// "GP da Bélgica", and the short form on cards is the country or city, not an adjective.

import type { Locale } from './locales.ts';

interface EventName {
  /** Card and title form: "Bélgica" / "Belgium". */
  readonly short: string;
  /** Sentence form: "GP da Bélgica" / "Belgian Grand Prix". */
  readonly full: string;
}

const PT_BR: Readonly<Record<string, EventName>> = {
  'Australian Grand Prix': { short: 'Austrália', full: 'GP da Austrália' },
  'Chinese Grand Prix': { short: 'China', full: 'GP da China' },
  'Japanese Grand Prix': { short: 'Japão', full: 'GP do Japão' },
  'Bahrain Grand Prix': { short: 'Bahrein', full: 'GP do Bahrein' },
  'Saudi Arabian Grand Prix': { short: 'Arábia Saudita', full: 'GP da Arábia Saudita' },
  'Emilia Romagna Grand Prix': { short: 'Emília-Romanha', full: 'GP da Emília-Romanha' },
  'Miami Grand Prix': { short: 'Miami', full: 'GP de Miami' },
  'Canadian Grand Prix': { short: 'Canadá', full: 'GP do Canadá' },
  'Monaco Grand Prix': { short: 'Mônaco', full: 'GP de Mônaco' },
  'Barcelona Grand Prix': { short: 'Barcelona', full: 'GP de Barcelona' },
  'Spanish Grand Prix': { short: 'Espanha', full: 'GP da Espanha' },
  'Austrian Grand Prix': { short: 'Áustria', full: 'GP da Áustria' },
  'British Grand Prix': { short: 'Grã-Bretanha', full: 'GP da Grã-Bretanha' },
  'Belgian Grand Prix': { short: 'Bélgica', full: 'GP da Bélgica' },
  'Hungarian Grand Prix': { short: 'Hungria', full: 'GP da Hungria' },
  'Dutch Grand Prix': { short: 'Holanda', full: 'GP da Holanda' },
  'Italian Grand Prix': { short: 'Itália', full: 'GP da Itália' },
  'Azerbaijan Grand Prix': { short: 'Azerbaijão', full: 'GP do Azerbaijão' },
  'Singapore Grand Prix': { short: 'Singapura', full: 'GP de Singapura' },
  'United States Grand Prix': { short: 'Estados Unidos', full: 'GP dos Estados Unidos' },
  'Mexico City Grand Prix': { short: 'Cidade do México', full: 'GP da Cidade do México' },
  'São Paulo Grand Prix': { short: 'São Paulo', full: 'GP de São Paulo' },
  'Las Vegas Grand Prix': { short: 'Las Vegas', full: 'GP de Las Vegas' },
  'Qatar Grand Prix': { short: 'Catar', full: 'GP do Catar' },
  'Abu Dhabi Grand Prix': { short: 'Abu Dhabi', full: 'GP de Abu Dhabi' },
};

const EN_SHORT: Readonly<Record<string, string>> = {
  'Australian Grand Prix': 'Australia', 'Chinese Grand Prix': 'China', 'Japanese Grand Prix': 'Japan', 'Bahrain Grand Prix': 'Bahrain',
  'Canadian Grand Prix': 'Canada', 'Spanish Grand Prix': 'Spain', 'Austrian Grand Prix': 'Austria', 'British Grand Prix': 'Great Britain',
  'Belgian Grand Prix': 'Belgium', 'Hungarian Grand Prix': 'Hungary', 'Dutch Grand Prix': 'Netherlands', 'Italian Grand Prix': 'Italy',
  'Saudi Arabian Grand Prix': 'Saudi Arabia',
};

/** Unknown events (a new season) fall back to the upstream name, never to an empty string. */
export function eventName(locale: Locale, upstream: string): EventName {
  const bare = upstream.replace(/ Grand Prix$/, '');
  if (locale === 'pt-br') return PT_BR[upstream] ?? { short: bare, full: upstream };
  return { short: EN_SHORT[upstream] ?? bare, full: upstream };
}

/** Circuit names are proper nouns; only the ones Brazilians write differently are translated. */
const PT_BR_CIRCUITS: Readonly<Record<string, string>> = {
  Singapore: 'Singapura',
  'Mexico City': 'Cidade do México',
  Shanghai: 'Xangai',
  Catalunya: 'Catalunha',
};

/**
 * Upstream names the 2026 Bahrain GP's venue "Kuala Lumpur": the race was moved to the Sepang
 * International Circuit, Malaysia (F1: "Bahrain Grand Prix in Malaysia", 2026-10-04). Shown as the
 * circuit's own name plus the country, so "GP do Bahrein · Sepang (Malásia)" reads right.
 */
const RELOCATED: Readonly<Record<string, Readonly<Record<Locale, string>>>> = {
  'Kuala Lumpur': { 'pt-br': 'Sepang (Malásia)', en: 'Sepang (Malaysia)' },
};

export function circuitName(locale: Locale, upstream: string): string {
  const relocated = RELOCATED[upstream]?.[locale];
  if (relocated !== undefined) return relocated;
  return locale === 'pt-br' ? (PT_BR_CIRCUITS[upstream] ?? upstream) : upstream;
}

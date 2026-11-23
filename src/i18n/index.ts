// One entry point for the web layer: t (messages), f (formatting) and the insight writer for a locale.

import type { Insight } from '../core/race/insights.ts';
import { createFormat, type Format } from './format.ts';
import type { WriterContext } from './insights/context.ts';
import { writeInsightEn } from './insights/en.ts';
import { writeInsightPtBr } from './insights/pt-br.ts';
import type { Locale } from './locales.ts';
import { en } from './messages/en.ts';
import { ptBr, type Messages } from './messages/pt-br.ts';
import type { RichText } from './rich.ts';

const MESSAGES: Readonly<Record<Locale, Messages>> = { 'pt-br': ptBr, en };
const WRITERS: Readonly<Record<Locale, (insight: Insight, context: WriterContext) => RichText>> = { 'pt-br': writeInsightPtBr, en: writeInsightEn };

export interface I18n {
  readonly locale: Locale;
  readonly t: Messages;
  readonly f: Format;
  readonly writeInsight: (insight: Insight, name: (code: string) => string) => RichText;
}

export function i18n(locale: Locale): I18n {
  const t = MESSAGES[locale];
  const f = createFormat(locale);
  return { locale, t, f, writeInsight: (insight, name) => WRITERS[locale](insight, { name, f, t }) };
}

export type { Locale } from './locales.ts';
export type { Messages } from './messages/pt-br.ts';

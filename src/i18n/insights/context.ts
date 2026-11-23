import type { Format } from '../format.ts';
import type { Messages } from '../messages/pt-br.ts';

/** What an insight writer needs to word a fact: names, numbers and the locale's vocabulary. */
export interface WriterContext {
  readonly name: (driverCode: string) => string;
  readonly f: Format;
  readonly t: Messages;
}

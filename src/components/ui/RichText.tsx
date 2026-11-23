import type { RichText as Rich } from '../../i18n/rich.ts';

/** Renders i18n rich text. Upstream names arrive as plain strings, so React escapes them. */
export function RichText({ value }: { readonly value: Rich }) {
  return (
    <>
      {value.map((segment, index) =>
        typeof segment === 'string' ? <span key={index}>{segment}</span> : <strong key={index} className="font-semibold text-chalk">{segment.strong}</strong>,
      )}
    </>
  );
}

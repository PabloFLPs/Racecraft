/** Text with emphasis, without HTML strings: rendered by <RichText>, safe for upstream names. */
export type RichSegment = string | { readonly strong: string };
export type RichText = readonly RichSegment[];

export const strong = (text: string): RichSegment => ({ strong: text });
export const plainText = (rich: RichText): string => rich.map((segment) => (typeof segment === 'string' ? segment : segment.strong)).join('');

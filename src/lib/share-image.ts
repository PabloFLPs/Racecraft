// Share image per race (ROADMAP 2.6, Pablo: Satori + resvg at build time). 1200×630 PNG: title,
// headline, the race strip and the winner's stints. Literal hex colours (an image has no CSS
// variables), matching the dark theme tokens in src/styles/global.css. No F1 or team marks.
import { createElement as h, type ReactNode } from 'react';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';
import type { NeutralPeriod } from '../core/race/insights.ts';
import type { Compound, Phase, Stint, TyreFamily } from '../core/race/types.ts';
// Satori needs TTF/OTF/WOFF (not WOFF2): the static Archivo cuts from @fontsource/archivo (build-only),
// inlined by Vite as data URLs so this module needs no Node API (web layer, tests/unit/architecture).
import archivoRegular from '@fontsource/archivo/files/archivo-latin-400-normal.woff?inline';
import archivoHeavy from '@fontsource/archivo/files/archivo-latin-800-normal.woff?inline';

export const SHARE_IMAGE = { width: 1200, height: 630 } as const;

const TOKENS = { asphalt: '#1c2026', surface: '#242a31', line: '#3b434d', chalk: '#ecebe5', fog: '#9ba4ae', flag: '#f2c230', red: '#e5483f' } as const;
const COMPOUND_HEX: Readonly<Record<Compound, string>> = { SOFT: '#e5483f', MEDIUM: '#f2c230', HARD: '#e8e8e2', INTERMEDIATE: '#3cb46a', WET: '#3d8be0', UNKNOWN: '#9ba4ae' };
const FAMILY_HEX: Readonly<Record<TyreFamily, string>> = { slick: '#3a4149', inter: '#3cb46a', wet: '#3d8be0', unknown: '#3b434d' };

/** Separator for lists in the image (the Latin cut of Archivo has no arrows). */
export const SHARE_SEPARATOR = ' › ';

export interface ShareImageInput {
  readonly kicker: string;
  readonly title: string;
  readonly subtitle: string;
  readonly headline: string;
  readonly totalLaps: number;
  readonly phases: readonly Phase[];
  readonly neutral: readonly NeutralPeriod[];
  readonly winnerStints: readonly Stint[];
  readonly winnerLine: string;
  readonly footer: string;
}

function bytesOf(dataUrl: string): ArrayBuffer {
  const binary = atob(dataUrl.slice(dataUrl.indexOf(',') + 1));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return bytes.buffer;
}

const FONTS = [
  { name: 'Archivo', weight: 400 as const, style: 'normal' as const, data: bytesOf(archivoRegular) },
  { name: 'Archivo', weight: 800 as const, style: 'normal' as const, data: bytesOf(archivoHeavy) },
];

/** Lap cells as absolutely placed bars (Satori has no CSS grid). */
function lapBar(totalLaps: number, spans: readonly { from: number; to: number; color: string; opacity?: number }[], height: number): ReactNode {
  const width = SHARE_IMAGE.width - 128;
  const x = (lap: number): number => ((lap - 1) / totalLaps) * width;
  return h('div', { style: { position: 'relative', display: 'flex', width, height, backgroundColor: TOKENS.surface, borderRadius: 6, overflow: 'hidden' } },
    ...spans.map((span) => h('div', { style: { position: 'absolute', top: 0, left: x(span.from), width: Math.max(2, x(span.to + 1) - x(span.from)), height, backgroundColor: span.color, opacity: span.opacity ?? 1 } })));
}

export async function renderShareImage(input: ShareImageInput): Promise<Uint8Array> {
  const strip = lapBar(input.totalLaps, [
    ...input.phases.map((phase) => ({ from: phase.fromLap, to: phase.toLap, color: FAMILY_HEX[phase.family] })),
    ...input.neutral.map((period) => ({ from: period.fromLap, to: period.toLap, color: period.kind === 'RED' ? TOKENS.red : TOKENS.flag, opacity: 0.8 })),
  ], 48);
  const stints = lapBar(input.totalLaps, input.winnerStints.map((stint) => ({ from: stint.fromLap, to: Math.min(stint.toLap, input.totalLaps), color: COMPOUND_HEX[stint.compound] })), 12);
  const tree = h('div', {
    // Satori boxes are content-box: size the content so content + padding is exactly the image.
    style: { display: 'flex', flexDirection: 'column', width: SHARE_IMAGE.width - 128, height: SHARE_IMAGE.height - 84, padding: '44px 64px 40px', backgroundColor: TOKENS.asphalt, color: TOKENS.chalk, fontFamily: 'Archivo' },
  },
    h('div', { style: { fontSize: 24, color: TOKENS.fog } }, input.kicker),
    h('div', { style: { marginTop: 10, fontSize: 60, fontWeight: 800, lineHeight: 1.05, letterSpacing: -1 } }, input.title),
    h('div', { style: { marginTop: 10, fontSize: 24, color: TOKENS.fog } }, input.subtitle),
    h('div', { style: { marginTop: 24, fontSize: 30, lineHeight: 1.3, maxHeight: 117, overflow: 'hidden' } }, input.headline),
    h('div', { style: { display: 'flex', flexGrow: 1 } }),
    strip,
    h('div', { style: { height: 6 } }),
    stints,
    h('div', { style: { marginTop: 8, fontSize: 20, color: TOKENS.fog } }, input.winnerLine),
    h('div', { style: { marginTop: 12, fontSize: 16, color: TOKENS.fog } }, input.footer),
  );
  const svg = await satori(tree, { ...SHARE_IMAGE, fonts: FONTS });
  return new Resvg(svg, { fitTo: { mode: 'width', value: SHARE_IMAGE.width } }).render().asPng();
}

export interface CardImageInput {
  /** Small line above the title (section, "Experimental"). */
  readonly kicker: string;
  readonly title: string;
  readonly subtitle: string;
  readonly footer: string;
  /** Track outline in any planar unit (y up); drawn on the right, flag yellow. */
  readonly outline?: { readonly x: readonly number[]; readonly y: readonly number[] };
}

const OUTLINE_BOX = 380;

/** The outline as a standalone SVG (Satori draws it as an image). Null when there is nothing to draw. */
export function outlineSvg(outline: NonNullable<CardImageInput['outline']>, size = OUTLINE_BOX): string | null {
  const count = Math.min(outline.x.length, outline.y.length);
  if (count < 3) return null;
  const step = Math.max(1, Math.floor(count / 400));
  const xs: number[] = [];
  const ys: number[] = [];
  for (let index = 0; index < count; index += step) {
    xs.push(outline.x[index] ?? 0);
    ys.push(outline.y[index] ?? 0);
  }
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const pad = 14;
  const scale = (size - 2 * pad) / Math.max(maxX - minX, maxY - minY, Number.EPSILON);
  const offX = (size - (maxX - minX) * scale) / 2, offY = (size - (maxY - minY) * scale) / 2;
  const points = xs.map((x, index) => `${(offX + (x - minX) * scale).toFixed(1)},${(size - offY - ((ys[index] ?? 0) - minY) * scale).toFixed(1)}`).join(' ');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><polygon points="${points}" fill="none" stroke="${TOKENS.flag}" stroke-width="7" stroke-linejoin="round"/></svg>`;
}

/** 1200×630 card for pages without a race strip: kicker, title, subtitle, footer, optional track outline. */
export async function renderCardImage(input: CardImageInput): Promise<Uint8Array> {
  const svg = input.outline === undefined ? null : outlineSvg(input.outline);
  const textWidth = SHARE_IMAGE.width - 128 - (svg === null ? 0 : OUTLINE_BOX + 32);
  const tree = h('div', {
    style: { display: 'flex', width: SHARE_IMAGE.width - 128, height: SHARE_IMAGE.height - 84, padding: '44px 64px 40px', backgroundColor: TOKENS.asphalt, color: TOKENS.chalk, fontFamily: 'Archivo' },
  },
    h('div', { style: { display: 'flex', flexDirection: 'column', width: textWidth } },
      h('div', { style: { display: 'flex', width: 72, height: 8, backgroundColor: TOKENS.flag, borderRadius: 4 } }),
      h('div', { style: { marginTop: 22, fontSize: 24, color: TOKENS.fog } }, input.kicker),
      h('div', { style: { marginTop: 10, fontSize: 64, fontWeight: 800, lineHeight: 1.05, letterSpacing: -1, maxHeight: 210, overflow: 'hidden' } }, input.title),
      h('div', { style: { marginTop: 18, fontSize: 28, lineHeight: 1.3, color: TOKENS.fog, maxHeight: 148, overflow: 'hidden' } }, input.subtitle),
      h('div', { style: { display: 'flex', flexGrow: 1 } }),
      h('div', { style: { fontSize: 22, fontWeight: 800 } }, 'Racecraft'),
      h('div', { style: { marginTop: 6, fontSize: 16, color: TOKENS.fog } }, input.footer),
    ),
    ...(svg === null ? [] : [h('div', { style: { display: 'flex', marginLeft: 32, alignItems: 'center' } },
      h('img', { src: `data:image/svg+xml;base64,${btoa(svg)}`, width: OUTLINE_BOX, height: OUTLINE_BOX })) ]),
  );
  const out = await satori(tree, { ...SHARE_IMAGE, fonts: FONTS });
  return new Resvg(out, { fitTo: { mode: 'width', value: SHARE_IMAGE.width } }).render().asPng();
}

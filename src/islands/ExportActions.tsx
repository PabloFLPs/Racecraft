// Export a debrief section: a PNG of the section, a 9:16 story image for Reels/Shorts, or the text.
// Story text is prepared on the server (already localised) and passed in.
import { toPng } from 'html-to-image';
import { useEffect, useState } from 'react';
import { i18n } from '../i18n/index.ts';
import type { Locale } from '../i18n/locales.ts';

interface Props {
  readonly locale: Locale;
  /** id of the <section> to capture. */
  readonly targetId: string;
  readonly fileName: string;
  readonly storyTitle: string;
  readonly storySubtitle: string;
  readonly lines: readonly string[];
  /** When false only "copy text" is offered (e.g. a section without a chart). */
  readonly image?: boolean;
}

const STORY = { width: 1080, height: 1920, pad: 72 } as const;
/** Export in the theme on screen: read the current tokens instead of hard-coding the dark palette. */
function token(name: string, fallback: string): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value === '' ? fallback : value;
}
const palette = () => ({
  background: token('--color-asphalt', '#1c2026'),
  surface: token('--color-surface', '#242a31'),
  text: token('--color-chalk', '#ecebe5'),
  muted: token('--color-fog', '#9ba4ae'),
});

function download(dataUrl: string, name: string): void {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = name;
  link.click();
}

/**
 * html-to-image copies computed styles of HTML elements, but SVG text drawn by stylesheet rules
 * (`.chart text { fill: … }`) comes out black. Inline the computed paint on every SVG text for the
 * capture, then put the original inline styles back.
 */
async function withInlinedSvgText<T>(root: HTMLElement, capture: () => Promise<T>): Promise<T> {
  const texts = [...root.querySelectorAll<SVGTextElement>('svg text')];
  const saved = texts.map((text) => text.getAttribute('style'));
  for (const text of texts) {
    const computed = getComputedStyle(text);
    text.style.fill = computed.fill;
    text.style.fontFamily = computed.fontFamily;
    text.style.fontSize = computed.fontSize;
    text.style.fontWeight = computed.fontWeight;
  }
  try {
    return await capture();
  } finally {
    texts.forEach((text, index) => {
      const original = saved[index];
      if (original === null || original === undefined) text.removeAttribute('style');
      else text.setAttribute('style', original);
    });
  }
}

const ignore = (node: HTMLElement): boolean => !(node instanceof HTMLElement && node.dataset['exportIgnore'] !== undefined);

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.addEventListener('load', () => resolve(image), { once: true });
    image.addEventListener('error', () => reject(new Error('Chart image failed to decode')), { once: true });
    image.src = src;
  });
}

function wrap(context: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  let current = '';
  for (const word of text.split(/\s+/)) {
    const candidate = current === '' ? word : `${current} ${word}`;
    if (context.measureText(candidate).width > maxWidth && current !== '') {
      lines.push(current);
      current = word;
    } else current = candidate;
  }
  if (current !== '') lines.push(current);
  return lines;
}

async function renderStory(section: HTMLElement, title: string, subtitle: string, lines: readonly string[]): Promise<string> {
  await document.fonts.ready;
  const canvas = document.createElement('canvas');
  canvas.width = STORY.width;
  canvas.height = STORY.height;
  const context = canvas.getContext('2d');
  if (context === null) throw new Error('Canvas 2D is unavailable');
  const colors = palette();
  context.fillStyle = colors.background;
  context.fillRect(0, 0, STORY.width, STORY.height);
  ['#e5483f', '#f2c230', '#e8e8e2', '#3cb46a', '#3d8be0'].forEach((color, index) => {
    context.fillStyle = color;
    context.fillRect(STORY.pad + index * 18, STORY.pad, 18, 44);
  });
  const width = STORY.width - STORY.pad * 2;
  let y = STORY.pad + 130;
  context.fillStyle = colors.text;
  context.font = '800 74px "Archivo Variable", sans-serif';
  for (const line of wrap(context, title, width)) { context.fillText(line, STORY.pad, y); y += 84; }
  context.fillStyle = colors.muted;
  context.font = '500 36px "Archivo Variable", sans-serif';
  context.fillText(subtitle, STORY.pad, y + 6);
  y += 90;
  const chart = section.querySelector<HTMLElement>('.chart-frame');
  if (chart !== null) {
    const image = await loadImage(await withInlinedSvgText(chart, () => toPng(chart, { pixelRatio: 2, backgroundColor: colors.surface, filter: ignore })));
    const height = Math.min(820, (image.height / image.width) * width);
    context.drawImage(image, STORY.pad, y, width, height);
    y += height + 70;
  }
  context.fillStyle = colors.text;
  context.font = '500 40px "Archivo Variable", sans-serif';
  for (const text of lines) {
    for (const line of wrap(context, text, width)) {
      if (y > STORY.height - 150) break;
      context.fillText(line, STORY.pad, y);
      y += 52;
    }
    y += 18;
  }
  context.fillStyle = colors.muted;
  context.font = '600 32px "Archivo Variable", sans-serif';
  context.fillText('Racecraft', STORY.pad, STORY.height - STORY.pad);
  return canvas.toDataURL('image/png');
}

export default function ExportActions({ locale, targetId, fileName, storyTitle, storySubtitle, lines, image = true }: Props) {
  const { t } = i18n(locale);
  const copy = t.debrief.export;
  const [status, setStatus] = useState<{ readonly text: string; readonly at: number } | null>(null);
  const [busy, setBusy] = useState<'png' | 'story' | 'copy' | null>(null);
  // The confirmation fades in, then clears itself so the row returns to rest.
  useEffect(() => {
    if (status === null) return;
    const timer = window.setTimeout(() => setStatus(null), 2600);
    return () => window.clearTimeout(timer);
  }, [status]);

  const run = async (kind: 'png' | 'story' | 'copy', task: () => Promise<string>, failure: string): Promise<void> => {
    setBusy(kind);
    try {
      setStatus({ text: await task(), at: Date.now() });
    } catch (error: unknown) {
      console.error(failure, error);
      setStatus({ text: failure, at: Date.now() });
    } finally {
      setBusy(null);
    }
  };
  const section = (): HTMLElement => {
    const element = document.getElementById(targetId);
    if (element === null) throw new Error(`Section #${targetId} not found`);
    return element;
  };
  // Sections whose heading or lede change in the browser (the duel follows the picked pair) are read
  // at export time, so the image and the text describe what is on screen.
  const live = (): { subtitle: string; lines: readonly string[] } => {
    const element = section();
    const title = element.querySelector('[data-export-title]')?.textContent?.trim();
    const lede = element.querySelector('[data-export-lede]')?.textContent?.trim();
    return { subtitle: title !== undefined && title !== '' ? title : storySubtitle, lines: lines.length === 0 && lede !== undefined ? [lede] : lines };
  };

  return (
    <div className="flex flex-wrap items-center gap-2" data-export-ignore>
      {image && (
        <>
          <button type="button" className="btn" disabled={busy !== null} aria-busy={busy === 'png'} onClick={() => run('png', async () => {
            const element = section();
            // No extra padding or margin in the capture: html-to-image keeps the element's own box, so
            // padding pushed the right and bottom edges out of the image.
            download(await withInlinedSvgText(element, () => toPng(element, { pixelRatio: 2, backgroundColor: palette().background, filter: ignore, style: { margin: '0' } })), `${fileName}.png`);
            return copy.downloaded;
          }, copy.failed)}>{copy.png}</button>
          <button type="button" className="btn" disabled={busy !== null} aria-busy={busy === 'story'} title={copy.storyHint} onClick={() => run('story', async () => {
            const { subtitle, lines: storyLines } = live();
            download(await renderStory(section(), storyTitle, subtitle, storyLines), `${fileName}-9x16.png`);
            return copy.downloaded;
          }, copy.failed)}>{copy.story}</button>
        </>
      )}
      <button type="button" className="btn" disabled={busy !== null} onClick={() => run('copy', async () => {
        const { subtitle, lines: textLines } = live();
        await navigator.clipboard.writeText([`${storyTitle} — ${subtitle}`, ...textLines].join('\n'));
        return copy.copied;
      }, copy.copyFailed)}>{copy.copy}</button>
      <span role="status" className="min-w-24 text-xs text-fog">{status !== null && <span key={status.at} className="anim-rise inline-block">{status.text}</span>}</span>
    </div>
  );
}

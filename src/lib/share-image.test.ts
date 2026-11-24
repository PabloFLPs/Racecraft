import { describe, expect, it } from 'vitest';
import { renderShareImage, SHARE_IMAGE } from './share-image.ts';

describe('share image', () => {
  it('renders a 1200×630 PNG with the race strip', async () => {
    const png = await renderShareImage({
      kicker: 'Racecraft · 2026', title: 'GP de São Paulo', subtitle: 'Interlagos, 71 voltas', headline: 'Norris venceu.',
      totalLaps: 10, phases: [{ fromLap: 1, toLap: 4, family: 'inter' }, { fromLap: 5, toLap: 10, family: 'slick' }],
      neutral: [{ kind: 'SC', fromLap: 6, toLap: 7 }], winnerStints: [{ stint: 1, compound: 'INTERMEDIATE', fromLap: 1, toLap: 4, startTyreLife: 0 }],
      winnerLine: 'Norris: intermediário', footer: 'Não oficial.',
    });
    expect(String.fromCharCode(...png.slice(1, 4))).toBe('PNG');
    const view = new DataView(png.buffer, png.byteOffset);
    expect([view.getUint32(16), view.getUint32(20)]).toEqual([SHARE_IMAGE.width, SHARE_IMAGE.height]);
  }, 20_000);
});

import { describe, expect, it } from 'vitest';
import { searchItems, type SearchItem } from './QuickSearch.tsx';

const item = (title: string, keywords = '', kind: SearchItem['kind'] = 'race'): SearchItem => ({ kind, title, detail: '', href: `/${title}`, keywords });
const items = [item('GP de São Paulo', 'Interlagos'), item('GP da Bélgica', 'Spa-Francorchamps Belgian'), item('Spa-Francorchamps', 'Bélgica', 'track')];

describe('quick search', () => {
  it('ignores accents and case', () => {
    expect(searchItems(items, 'sao paulo').map((i) => i.title)).toEqual(['GP de São Paulo']);
    expect(searchItems(items, 'BELGICA').length).toBe(2);
  });
  it('ranks title matches first and needs every word', () => {
    expect(searchItems(items, 'spa')[0]?.title).toBe('Spa-Francorchamps');
    expect(searchItems(items, 'spa interlagos')).toEqual([]);
  });
});

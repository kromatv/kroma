import { describe, expect, it } from 'vitest';
import { CardSection } from './sections';

const section = (layout?: unknown) => ({ id: 'row', title: 'Row', layout, items: [] });

describe('a home section layout', () => {
  it('reads a layout this client knows as itself', () => {
    expect(CardSection.parse(section('ranked')).layout).toBe('ranked');
  });

  it('reads a layout a newer server invented as a rail', () => {
    expect(CardSection.parse(section('carousel')).layout).toBe('rail');
  });

  it('reads a section an older server sent without a layout as a rail with no notes', () => {
    const parsed = CardSection.parse({ id: 'row', title: 'Row', items: [] });

    expect(parsed.layout).toBe('rail');
    expect(parsed.notes).toEqual({});
    expect(parsed.arrivals).toEqual({});
    expect(parsed.lead).toBeUndefined();
  });

  it('reads who a section is about', () => {
    const person = { type: 'person', name: 'Ada', directs: true, held: 4, seen: 2 };

    const { lead } = CardSection.parse({ ...section('person'), lead: person });

    expect(lead).toEqual(person);
  });

  it('keeps the titles of a section that starts from something a newer server invented', () => {
    const parsed = CardSection.parse({ ...section('because'), lead: { type: 'place' } });

    expect(parsed).toMatchObject({ layout: 'because', lead: null });
  });
});

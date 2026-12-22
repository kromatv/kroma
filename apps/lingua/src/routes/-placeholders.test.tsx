// @vitest-environment jsdom
import { act, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { apiAnswering, does } from '#site/lib/api.fixture';
import { leave, openPage, press, type } from '#site/lib/page-stage.fixture';
import type { RowView } from '#site/lib/views';
import { namespaceViewOf, rowOf } from '#site/lib/views.fixture';

vi.mock('#site/lib/loaders', () => import('#site/lib/loaders.fixture'));

const FIELD = 'Translation of nav.hello';

const hello = (over: Partial<RowView> = {}) =>
  rowOf('nav.hello', { source: 'Hello {name}', ...over });

const openRows = (rows: RowView[]) =>
  openPage('/acme/app/fr/nav', { namespace: namespaceViewOf({ rows }) });

const field = () => screen.getByLabelText<HTMLTextAreaElement>(FIELD);

function drawnOver(control: HTMLElement): HTMLElement {
  const layer = control.closest('[data-mirror]')?.querySelector('[aria-hidden="true"]');
  if (!(layer instanceof HTMLElement)) {
    throw new Error('nothing is drawn over the field');
  }
  return layer;
}

describe('the placeholders of a message', () => {
  it('offers a missing one, and puts it where the caret is', async () => {
    await openRows([hello({ current: 'Bonjour !' })]);

    act(() => {
      field().focus();
      field().setSelectionRange(8, 8);
    });
    await press('Insert {name}');

    expect(field().value).toBe('Bonjour {name}!');
    expect(field().selectionStart).toBe('Bonjour {name}'.length);
  });

  it('inserts one again from the source, at the end of a field never touched', async () => {
    await openRows([hello({ current: 'Bonjour {name} ' })]);

    await press('Insert {name}');

    expect(field().value).toBe('Bonjour {name} {name}');
  });

  it('stops offering one the text holds', async () => {
    await openRows([hello({ current: 'Bonjour' })]);

    const offered = screen.getAllByRole('button', { name: 'Insert {name}' }).length;
    type(FIELD, 'Bonjour {name}');

    expect(screen.getAllByRole('button', { name: 'Insert {name}' })).toHaveLength(offered - 1);
  });

  it('says a misspelt one is not in the source as it is typed, and goes quiet once it is fixed', async () => {
    await openRows([hello()]);

    type(FIELD, 'Bonjour {nmae}');
    const said = screen.queryByText('{nmae} is not in the source');
    type(FIELD, 'Bonjour {name}');

    expect(said).not.toBeNull();
    expect(screen.queryByText('{nmae} is not in the source')).toBeNull();
  });

  it('draws the text over the field as it is typed, each placeholder a run of its own', async () => {
    await openRows([hello()]);

    type(FIELD, 'Bonjour {name} {nmae} $t(nav.bye)');

    const layer = drawnOver(field());
    expect(layer.textContent).toBe('Bonjour {name} {nmae} $t(nav.bye)');
    expect(
      ['{name}', '{nmae}', '$t(nav.bye)'].map((run) => within(layer).queryByText(run)),
    ).not.toContain(null);
  });

  it('shows what the other languages say, and leaves out one that says nothing', async () => {
    const references = [
      { language: { tag: 'de', name: 'German', nativeName: 'Deutsch' }, text: 'Guten Tag' },
      { language: { tag: 'it', name: 'Italian', nativeName: 'italiano' }, text: null },
    ];

    await openRows([hello({ references })]);

    expect(screen.getByText('Guten Tag')).toBeDefined();
    expect(screen.getByText('de')).toBeDefined();
    expect(screen.queryByText('it')).toBeNull();
  });
});

describe('a plural message', () => {
  const FORMS = [
    rowOf('nav.items', { source: '{count} items', plural: 'other' }),
    rowOf('nav.items_one', { source: 'One item', plural: 'one' }),
  ];

  it('asks for each form of the language, with the counts it is for', async () => {
    await openRows(FORMS);

    expect(screen.getByText('Plural')).toBeDefined();
    expect(screen.getByText('e.g. 0, 1')).toBeDefined();
    expect(screen.getAllByRole('textbox', { name: /^Translation of/ })).toHaveLength(2);
  });

  it('saves a form under its own key', async () => {
    const asked = apiAnswering({ 'PUT /api/edits': does({ draft: 'Un objet', issues: [] }) });
    await openRows(FORMS);

    type('Translation of nav.items_one', 'Un objet');
    await leave('Translation of nav.items_one');

    expect(asked.map(({ body }) => body)).toEqual([
      expect.objectContaining({ key: 'nav.items_one', value: 'Un objet' }),
    ]);
  });
});

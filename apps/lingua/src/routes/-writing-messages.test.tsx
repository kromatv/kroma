import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { apiAnswering, does, drops, refuses } from '#site/lib/api.fixture';
import { getNamespace } from '#site/lib/loaders.fixture';
import { leave, openPage, press, type } from '#site/lib/page-stage.fixture';
import { namespaceViewOf, rowOf } from '#site/lib/views.fixture';
import type { RowView } from '#site/lib/views';

vi.mock('#site/lib/loaders', () => import('#site/lib/loaders.fixture'));

const NAV = '/acme/app/fr/nav';
const FIELD = 'Translation of nav.hello';

const hello = (over: Partial<RowView> = {}) =>
  rowOf('nav.hello', { source: 'Hello {name}', ...over });

const openRows = (rows: RowView[], address = NAV) =>
  openPage(address, { namespace: namespaceViewOf({ rows }) });

function field(label = FIELD): HTMLTextAreaElement {
  const found = screen.getByLabelText(label);
  if (!(found instanceof HTMLTextAreaElement)) {
    throw new Error(`${label} is no field`);
  }
  return found;
}

function keyDown(label: string, key: Readonly<KeyboardEventInit>) {
  act(() => {
    field(label).focus();
  });
  return act(async () => {
    fireEvent.keyDown(field(label), key);
    await Promise.resolve();
  });
}

describe('writing a message', () => {
  it('saves the text when the translator leaves the field, and reads the page again', async () => {
    const asked = apiAnswering({
      'PUT /api/edits': does({ draft: 'Bonjour {name}', issues: [] }),
    });
    await openRows([hello()]);
    const loads = getNamespace.mock.calls.length;

    type(FIELD, 'Bonjour {name}');
    await leave(FIELD);

    await waitFor(() => expect(getNamespace).toHaveBeenCalledTimes(loads + 1));
    expect(asked).toEqual([
      {
        call: 'PUT /api/edits',
        body: {
          project: 'acme/app',
          locale: 'fr',
          file: 'nav',
          key: 'nav.hello',
          value: 'Bonjour {name}',
        },
      },
    ]);
    expect(screen.getByText('Saved')).toBeDefined();
  });

  it('keeps what is typed while the text before it is being saved', async () => {
    const answers: ((response: Response) => void)[] = [];
    apiAnswering({ 'PUT /api/edits': () => new Promise((resolve) => answers.push(resolve)) });
    await openRows([hello()]);
    const loads = getNamespace.mock.calls.length;
    type(FIELD, 'Bonjour {name}');
    await leave(FIELD);

    type(FIELD, 'Bonjour {name} !');
    answers[0]?.(Response.json({ draft: 'Bonjour {name}', issues: [] }));

    await waitFor(() => expect(getNamespace).toHaveBeenCalledTimes(loads + 1));
    expect(field().value).toBe('Bonjour {name} !');
  });

  it('sends nothing when the field is left as it was', async () => {
    const asked = apiAnswering({});
    await openRows([hello({ current: 'Bonjour {name}' })]);

    await leave(FIELD);

    expect(asked).toEqual([]);
    expect(screen.queryByText('Saved')).toBeNull();
  });

  it('shows a saved draft again when the page is opened later', async () => {
    await openRows([hello({ current: 'Salut {name}', draft: 'Bonjour {name}' })]);

    expect(field().value).toBe('Bonjour {name}');
    expect(screen.getByText('Not sent')).toBeDefined();
  });

  it('puts the text of the branch back when the edit is dropped', async () => {
    apiAnswering({ 'PUT /api/edits': does({ draft: null, issues: [] }) });
    await openRows([hello({ current: 'Salut {name}', draft: 'Bonjour {name}' })]);

    type(FIELD, '');
    await leave(FIELD);

    await waitFor(() => expect(field().value).toBe('Salut {name}'));
  });

  it('puts the text of the branch back when the page learns the draft is gone', async () => {
    const router = await openRows([hello({ current: 'Salut {name}', draft: 'Bonjour {name}' })]);
    getNamespace.mockResolvedValue(namespaceViewOf({ rows: [hello({ current: 'Salut {name}' })] }));

    await act(() => router.invalidate());

    await waitFor(() => expect(field().value).toBe('Salut {name}'));
  });

  it('keeps what is being typed when the page learns the draft is gone', async () => {
    const router = await openRows([hello({ current: 'Salut {name}', draft: 'Bonjour {name}' })]);
    getNamespace.mockResolvedValue(namespaceViewOf({ rows: [hello({ current: 'Salut {name}' })] }));

    type(FIELD, 'Coucou {name}');
    await act(() => router.invalidate());

    await waitFor(() => expect(screen.queryByText('Not sent')).toBeNull());
    expect(field().value).toBe('Coucou {name}');
  });
});

describe('a save the server did not take', () => {
  const REFUSED = [
    {
      when: 'the session ended',
      answer: refuses(401, 'Sign in first'),
      said: 'You are signed out. Sign in again to save this edit.',
    },
    { when: 'the text breaks a rule', answer: refuses(422, 'Fix the issues'), said: 'Not saved' },
    {
      when: 'the server says why',
      answer: refuses(409, 'This message is gone'),
      said: 'This message is gone',
    },
    {
      when: 'the connection drops',
      answer: drops,
      said: 'Not saved. Check your connection and try again.',
    },
  ];

  it.each(REFUSED)('keeps the text and says so when $when', async ({ answer, said }) => {
    apiAnswering({ 'PUT /api/edits': answer });
    await openRows([hello()]);

    type(FIELD, 'Bonjour {name}');
    await leave(FIELD);

    await waitFor(() => expect(screen.getByText(said)).toBeDefined());
    expect(field().value).toBe('Bonjour {name}');
  });

  it('tries again the next time the field is left', async () => {
    const asked = apiAnswering({ 'PUT /api/edits': drops });
    await openRows([hello()]);

    type(FIELD, 'Bonjour {name}');
    await leave(FIELD);
    await leave(FIELD);

    expect(asked).toHaveLength(2);
  });

  it('lists what the server found in the text', async () => {
    const issues = [{ level: 'error', code: 'unknown-ref', detail: 'nav.gone' }];
    apiAnswering({ 'PUT /api/edits': refuses(422, 'Fix the issues', issues) });
    await openRows([hello()]);

    type(FIELD, 'Bonjour {name} $t(nav.gone)');
    await leave(FIELD);

    await waitFor(() =>
      expect(screen.getByText('$t(nav.gone) names no message of this project')).toBeDefined(),
    );
  });
});

describe('the keyboard of the editor', () => {
  const TWO = [hello(), rowOf('nav.save')];
  const SECOND = 'Translation of nav.save';

  it('saves and goes to the next message on Ctrl+Enter', async () => {
    const asked = apiAnswering({ 'PUT /api/edits': does({ draft: 'Salut {name}', issues: [] }) });
    await openRows(TWO);

    type(FIELD, 'Salut {name}');
    await keyDown(FIELD, { key: 'Enter', ctrlKey: true });

    expect(document.activeElement).toBe(field(SECOND));
    expect(asked).toHaveLength(1);
  });

  it('leaves the last message on Ctrl+Enter, which saves it', async () => {
    const asked = apiAnswering({ 'PUT /api/edits': does({ draft: 'Garder', issues: [] }) });
    await openRows(TWO);

    type(SECOND, 'Garder');
    await keyDown(SECOND, { key: 'Enter', ctrlKey: true });

    expect(document.activeElement).not.toBe(field(SECOND));
    expect(asked).toHaveLength(1);
  });

  it('goes up a message on Ctrl+↑', async () => {
    await openRows(TWO);

    await keyDown(SECOND, { key: 'ArrowUp', ctrlKey: true });

    expect(document.activeElement).toBe(field());
  });

  it('stays on the first message on Ctrl+↑', async () => {
    await openRows(TWO);

    await keyDown(FIELD, { key: 'ArrowUp', ctrlKey: true });

    expect(document.activeElement).toBe(field());
  });

  it('inserts the next missing placeholder on Alt+V', async () => {
    await openRows([hello({ current: 'Bonjour ' })]);

    await leave(FIELD);
    await keyDown(FIELD, { key: 'v', code: 'KeyV', altKey: true });

    expect(field().value).toContain('{name}');
  });

  it('leaves the text as it is on Alt+V once no placeholder is missing', async () => {
    await openRows([hello({ current: 'Bonjour {name}' })]);

    await keyDown(FIELD, { key: 'v', code: 'KeyV', altKey: true });

    expect(field().value).toBe('Bonjour {name}');
  });

  it('leaves any other key, and the search box, alone', async () => {
    await openRows(TWO);

    const typed = fireEvent.keyDown(field(), { key: 'a' });
    const searched = fireEvent.keyDown(screen.getByLabelText('Search this section'), {
      key: 'Enter',
      ctrlKey: true,
    });

    expect([typed, searched]).toEqual([true, true]);
  });
});

describe('a link to one message', () => {
  it('opens on its field, whatever the list is narrowed to', async () => {
    window.location.hash = '#nav.save';
    await openRows([hello(), rowOf('nav.save')], `${NAV}#nav.save`);

    const focused = document.activeElement;
    type('Search this section', 'hello');
    window.location.hash = '';

    expect(focused).toBe(field('Translation of nav.save'));
    expect(screen.getByText('nav.hello')).toBeDefined();
  });

  it('opens the section on none when the address cannot be read', async () => {
    window.location.hash = '#%E0%A4%A';
    await openRows([hello()]);

    const focused = document.activeElement;
    window.location.hash = '';

    expect(focused).toBe(document.body);
  });
});

describe('confirming a message', () => {
  const OUTDATED = hello({ current: 'Bonjour {name}', state: 'outdated' });

  it('keeps the word of the translator for the next send', async () => {
    const asked = apiAnswering({ 'POST /api/confirm': does({ confirmed: ['nav.hello'] }) });
    await openRows([OUTDATED]);
    getNamespace.mockResolvedValue(namespaceViewOf({ rows: [{ ...OUTDATED, confirmed: true }] }));

    await press('Confirm');

    await waitFor(() => expect(screen.queryByRole('button', { name: 'Confirm' })).toBeNull());
    expect(asked).toEqual([
      {
        call: 'POST /api/confirm',
        body: { project: 'acme/app', locale: 'fr', file: 'nav', keys: ['nav.hello'] },
      },
    ]);
    expect(screen.getByText('Send your changes to record it')).toBeDefined();
  });

  const REFUSED = [
    { when: 'the server says why', answer: refuses(409, 'Gone'), said: 'Gone' },
    {
      when: 'the connection drops',
      answer: drops,
      said: 'Check your connection and try again.',
    },
  ];

  it.each(REFUSED)('says it did not go through when $when', async ({ answer, said }) => {
    apiAnswering({ 'POST /api/confirm': answer });
    await openRows([OUTDATED]);

    await press('Confirm');

    await waitFor(() => expect(screen.getByText('Not confirmed')).toBeDefined());
    expect(screen.getByText(said)).toBeDefined();
  });
});

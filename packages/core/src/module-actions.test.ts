import { ItemId, ShowId } from '@kromatv/client/media';
import { ModuleId } from '@kromatv/client/modules';
import { fakeClient } from '@kromatv/client/test';
import type { ActionOutcome, ContributedAction } from '@kromatv/client/ui';
import { expect, it, type Mock, vi } from 'vitest';
import { actionEntries, actionSlotOf, actionTitleOf } from './module-actions';

type Glyph = 'pin' | 'puzzle';

const isGlyph = (name: string): name is Glyph => name === 'pin' || name === 'puzzle';

const action = (over: Partial<ContributedAction>): ContributedAction => ({
  module: ModuleId.parse('tv.kroma.notes'),
  id: 'pin',
  slot: 'title.actions',
  label: 'Pin',
  icon: 'pin',
  ...over,
});

const PIN = action({});
const SERIES_ONLY = action({ id: 'pack', label: 'Season pack', when: { kind: ['show'] } });
const SCENE = action({ id: 'scene', label: 'Scene', slot: 'episode.actions', icon: null });
const ODD = action({ id: 'odd', label: 'Odd', icon: 'not-a-glyph' });

function menu(run: Mock<(...args: unknown[]) => Promise<ActionOutcome>> = vi.fn()) {
  const fallback: Glyph = 'puzzle';
  return {
    client: fakeClient({ ui: { run } }),
    known: isGlyph,
    fallback,
    shown: vi.fn(),
    failed: vi.fn(),
  };
}

const shown = (entries: { key: string; icon: Glyph; label: string }[]) =>
  entries.map(({ key, icon, label }) => ({ key, icon, label }));

it('names a series by its show id and any other title by its item id', () => {
  expect(actionTitleOf('show', 'sh1')).toEqual({ kind: 'show', id: ShowId.parse('sh1') });
  expect(actionTitleOf('episode', 'e1')).toEqual({ kind: 'episode', id: ItemId.parse('e1') });
});

it('reads an episode its own menu and a film or a series the title menu', () => {
  expect(actionSlotOf(actionTitleOf('episode', 'e1'))).toBe('episode.actions');
  expect(actionSlotOf(actionTitleOf('movie', 'm1'))).toBe('title.actions');
  expect(actionSlotOf(actionTitleOf('show', 'sh1'))).toBe('title.actions');
});

it('offers the actions of the title menu that run on a film, in the order listed', () => {
  const entries = actionEntries(
    [PIN, SERIES_ONLY, SCENE, ODD],
    actionTitleOf('movie', 'm1'),
    menu(),
  );

  expect(shown(entries)).toEqual([
    { key: 'module:tv.kroma.notes:pin', icon: 'pin', label: 'Pin' },
    { key: 'module:tv.kroma.notes:odd', icon: 'puzzle', label: 'Odd' },
  ]);
});

it('offers an action limited to series on a series', () => {
  const entries = actionEntries([PIN, SERIES_ONLY], actionTitleOf('show', 'sh1'), menu());

  expect(entries.map((entry) => entry.label)).toEqual(['Pin', 'Season pack']);
});

it('offers an episode the actions of the episode menu', () => {
  const entries = actionEntries([PIN, SCENE], actionTitleOf('episode', 'e1'), menu());

  expect(shown(entries)).toEqual([
    { key: 'module:tv.kroma.notes:scene', icon: 'puzzle', label: 'Scene' },
  ]);
});

it('runs the action an entry stands for on the title and hands over the answer', async () => {
  const outcome: ActionOutcome = { kind: 'notice', text: 'Pinned' };
  const run = vi.fn(async () => outcome);
  const on = menu(run);
  const title = actionTitleOf('movie', 'm1');
  const [entry] = actionEntries([PIN], title, on);

  entry?.onSelect();
  await vi.waitFor(() => expect(on.shown).toHaveBeenCalled());

  expect(run).toHaveBeenCalledWith(PIN, title);
  expect(on.shown).toHaveBeenCalledWith(outcome, PIN);
  expect(on.failed).not.toHaveBeenCalled();
});

it('hands a failure over without rejecting', async () => {
  const refused = new Error('offline');
  const on = menu(vi.fn(async () => Promise.reject(refused)));
  const [entry] = actionEntries([PIN], actionTitleOf('movie', 'm1'), on);

  entry?.onSelect();
  await vi.waitFor(() => expect(on.failed).toHaveBeenCalled());

  expect(on.failed).toHaveBeenCalledWith(refused);
  expect(on.shown).not.toHaveBeenCalled();
});

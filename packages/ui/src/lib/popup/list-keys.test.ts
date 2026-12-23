import { beforeEach, describe, expect, it, vi } from 'vitest';
import { armEscapeGuard } from '#ui/lib/keys/escape-guard';
import { findTyped, LIST_KEYS, type ListKeysAt, moveActive, typedWith } from './list-keys';

vi.mock('#ui/lib/keys/escape-guard', () => ({ armEscapeGuard: vi.fn() }));

const ROWS = ['Alpha', 'alto', 'Bravo', 'Beta'];

function list(over: Pick<ListKeysAt, 'disabledAt' | 'labelAt'> = {}) {
  return {
    count: ROWS.length,
    active: 1,
    setActive: vi.fn(),
    labelAt: (index: number) => ROWS[index] ?? '',
    onPick: vi.fn(),
    onClose: vi.fn(),
    ...over,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('moveActive', () => {
  it('lands on the next row that takes it', () => {
    const at = list({ disabledAt: (index) => index === 2 });

    moveActive(at, 1, 1);

    expect(at.setActive.mock.calls).toEqual([[3]]);
  });

  it.each([
    [0, -1],
    [3, 1],
  ] as const)('goes nowhere from row %i by %i, past the last one', (from, delta) => {
    const at = list();

    moveActive(at, from, delta);

    expect(at.setActive).not.toHaveBeenCalled();
  });
});

describe('the keys a list answers', () => {
  it.each([
    ['ArrowDown', 2],
    ['ArrowUp', 0],
    ['Home', 0],
    ['End', 3],
  ])('%s activates row %i', (key, row) => {
    const at = list();

    LIST_KEYS.get(key)?.(at);

    expect(at.setActive.mock.calls).toEqual([[row]]);
  });

  it.each(['Enter', ' '])('"%s" picks the active row unless it is disabled', (key) => {
    const open = list();
    const shut = list({ disabledAt: () => true });

    LIST_KEYS.get(key)?.(open);
    LIST_KEYS.get(key)?.(shut);

    expect(open.onPick.mock.calls).toEqual([[1]]);
    expect(shut.onPick).not.toHaveBeenCalled();
  });

  it.each([
    ['Escape', 1],
    ['Tab', 0],
  ])('%s closes it, holding back %i Escape from what is under it', (key, held) => {
    const at = list();

    LIST_KEYS.get(key)?.(at);

    expect(at.onClose).toHaveBeenCalledTimes(1);
    expect(armEscapeGuard).toHaveBeenCalledTimes(held);
  });
});

describe('typing ahead', () => {
  it.each([
    [500, 'br'],
    [501, 'r'],
  ])('%i ms after the last letter, looks for "%s"', (pause, buffer) => {
    vi.spyOn(Date, 'now').mockReturnValue(1000 + pause);

    const typed = typedWith({ buffer: 'b', last: 1000 }, 'R');

    expect(typed).toEqual({ buffer, last: 1000 + pause });
  });

  it('activates the first row that takes it and starts with what was typed', () => {
    const at = list({ disabledAt: (index) => index === 0 });

    findTyped(at, 'al');

    expect(at.setActive.mock.calls).toEqual([[1]]);
  });

  it('looks from the first row on', () => {
    const at = list();

    findTyped(at, 'al');

    expect(at.setActive.mock.calls).toEqual([[0]]);
  });

  it('asks for no label past the last row', () => {
    const labelAt = vi.fn((index: number) => `Row ${index}`);

    findTyped(list({ labelAt }), 'eta');

    expect(labelAt.mock.calls).toEqual([[0], [1], [2], [3]]);
  });

  it('activates nothing in a list without labels', () => {
    const { labelAt: _, ...at } = list();

    findTyped(at, 'al');

    expect(at.setActive).not.toHaveBeenCalled();
  });

  it('activates nothing when no row starts with it', () => {
    const at = list();

    findTyped(at, 'eta');

    expect(at.setActive).not.toHaveBeenCalled();
  });
});

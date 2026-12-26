import { describe, expect, it } from 'vitest';
import { type Fiber, isHost, nameOf, performedWork, walk } from './fiber';

const fiber = (change: Partial<Fiber>): Fiber => ({
  tag: 0,
  type: null,
  flags: 0,
  child: null,
  sibling: null,
  alternate: null,
  memoizedProps: null,
  memoizedState: null,
  ...change,
});

function Key() {
  return null;
}

const Renamed = Object.assign(() => null, { displayName: 'Rail' });

describe('the name of a fiber', () => {
  it.each([
    ['an element by its tag', 'div', 'div'],
    ['a component by its function', Key, 'Key'],
    ['a component by the name it was given', Renamed, 'Rail'],
    ['a wrapper by the component it draws', { render: Key }, 'Key'],
    ['a wrapper by the name of what it draws', { render: Renamed }, 'Rail'],
    ['a wrapper by its own name first', { displayName: 'Card', render: Key }, 'Card'],
    ['nothing for a wrapper that draws nothing named', {}, undefined],
    ['nothing for a fragment', null, undefined],
    ['nothing for a type that is no component', 12, undefined],
  ])('is %s', (_what, type, name) => {
    expect(nameOf(fiber({ type }))).toBe(name);
  });
});

describe('a fiber', () => {
  it('is an element of the platform by its tag', () => {
    expect(isHost(fiber({ tag: 5 }))).toBe(true);
    expect(isHost(fiber({ tag: 0 }))).toBe(false);
  });

  it('did work when React says so among its other flags', () => {
    expect(performedWork(fiber({ flags: 0b101 }))).toBe(true);
    expect(performedWork(fiber({ flags: 0b100 }))).toBe(false);
  });

  it('is visited once, with everything under and beside it', () => {
    const leaf = fiber({ type: 'span' });
    const beside = fiber({ type: 'p' });
    const child = fiber({ type: 'div', child: leaf, sibling: beside });
    const current = fiber({ type: Key, child });

    const names = [...walk({ current })].map(nameOf);

    expect(names).toHaveLength(4);
    expect(new Set(names)).toEqual(new Set(['Key', 'div', 'span', 'p']));
  });
});

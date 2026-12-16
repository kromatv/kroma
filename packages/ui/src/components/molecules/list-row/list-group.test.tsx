// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Focusable } from '#ui/components/atoms/focusable';
import type { IconName } from '#ui/components/atoms/icon';
import { activeTheme } from '#ui/core';
import { CONTROL } from '#ui/lib/field/field-shell';

import { FocusScope } from '#ui/lib/focus/focus-scope.component';
import { declared } from '#ui/testing';
import { ListRow } from './list-row.component';

afterEach(cleanup);

// On the browser targets a control is one element, so the labelled host is also
// the element the ring paints on.
const painted = (label: string) => screen.getByLabelText(label);

function pair(icon: IconName | undefined) {
  return (
    <ListRow.Group>
      <ListRow.Root>
        <ListRow.Label>Premier</ListRow.Label>
      </ListRow.Root>
      <ListRow.Root icon={icon}>
        <ListRow.Label>Second</ListRow.Label>
      </ListRow.Root>
    </ListRow.Group>
  );
}

function ruleAbove(container: HTMLElement, name: string): Element {
  const rule = container.querySelector(`[aria-label="${name}"]`)?.previousElementSibling;
  if (!rule) {
    throw new Error(`no hairline above ${name}`);
  }
  return rule;
}

describe('ListRow.Group', () => {
  it('renders every member', () => {
    render(
      <ListRow.Group>
        <ListRow.Root onPress={vi.fn()}>
          <ListRow.Label>Langue</ListRow.Label>
        </ListRow.Root>
        <ListRow.Root onPress={vi.fn()}>
          <ListRow.Label>Clavier</ListRow.Label>
        </ListRow.Root>
        <ListRow.Root onPress={vi.fn()}>
          <ListRow.Label>À propos</ListRow.Label>
        </ListRow.Root>
      </ListRow.Group>,
    );
    expect(screen.getByLabelText('Langue')).toBeTruthy();
    expect(screen.getByLabelText('Clavier')).toBeTruthy();
    expect(screen.getByLabelText('À propos')).toBeTruthy();
  });

  // The contract the group exists for: ONE surface for the list, so a member
  // must not carry the lift a standalone row does.
  it('takes the surface off its members', () => {
    const { container: alone } = render(
      <ListRow.Root>
        <ListRow.Label>Seule</ListRow.Label>
      </ListRow.Root>,
    );
    const standalone = alone.querySelector('[aria-label="Seule"]') as HTMLElement;
    expect(declared(standalone, 'backgroundColor')).toBeTruthy();

    cleanup();
    const { container: grouped } = render(
      <ListRow.Group>
        <ListRow.Root>
          <ListRow.Label>Membre</ListRow.Label>
        </ListRow.Root>
      </ListRow.Group>,
    );
    const member = grouped.querySelector('[aria-label="Membre"]') as HTMLElement;
    expect(declared(member, 'boxShadow')).toBeFalsy();
    expect(declared(member, 'backgroundColor')).toBe('rgba(0, 0, 0, 0)');
  });

  // The card clips its members, so a ring standing off one would survive as two
  // stripes across its neighbours. The card says so to everything it holds -
  // including the controls a caller puts BESIDE a row, which is the case a rule
  // keyed on the row itself could never reach.
  it('hands every control in its card the inward ring, row or not', () => {
    render(
      <FocusScope>
        <ListRow.Group>
          <ListRow.Root>
            <ListRow.Label>Membre</ListRow.Label>
          </ListRow.Root>
          <Focusable label="Bascule" autoFocus />
        </ListRow.Group>
      </FocusScope>,
    );

    const inset = activeTheme().ring.focusInside;
    expect(declared(painted('Bascule'), 'outlineOffset')).toBe(`${inset.outlineOffset}px`);
    expect(declared(painted('Bascule'), 'outlineWidth')).toBe(`${inset.outlineWidth}px`);
  });

  // A member declines the STANDOFF ring, not every ring. Passing `ring={false}`
  // here once suppressed the outline outright, and a focused row showed nothing.
  it('still rings a focused member, drawn inward', () => {
    render(
      <FocusScope>
        <ListRow.Group>
          <ListRow.Root autoFocus onPress={vi.fn()}>
            <ListRow.Label>Membre</ListRow.Label>
          </ListRow.Root>
        </ListRow.Group>
      </FocusScope>,
    );

    const inset = activeTheme().ring.focusInside;
    const row = painted('Membre');
    expect(declared(row, 'outlineWidth')).toBe(`${inset.outlineWidth}px`);
    expect(declared(row, 'outlineOffset')).toBe(`${inset.outlineOffset}px`);
    expect(declared(row, 'outlineStyle')).not.toBe('none');
  });

  it('leaves a control outside it standing the ring off', () => {
    render(
      <FocusScope>
        <Focusable label="Seul" autoFocus />
      </FocusScope>,
    );

    expect(declared(painted('Seul'), 'outlineOffset')).toBe(
      `${activeTheme().ring.focusLift.outlineOffset}px`,
    );
  });

  it('declares its size to the members, which still get the last word', () => {
    const { container } = render(
      <ListRow.Group size="tv">
        <ListRow.Root>
          <ListRow.Label>Suit</ListRow.Label>
        </ListRow.Root>
        <ListRow.Root size="sm">
          <ListRow.Label>Décide</ListRow.Label>
        </ListRow.Root>
      </ListRow.Group>,
    );
    const heightOf = (name: string) =>
      declared(container.querySelector(`[aria-label="${name}"]`) as HTMLElement, 'minHeight');
    expect(heightOf('Suit')).toBe(`${CONTROL.tv.height}px`);
    expect(heightOf('Décide')).toBe(`${CONTROL.sm.height}px`);
  });

  it('lines the hairline above a member up with the edges of what it holds', () => {
    const { container } = render(
      <ListRow.Group>
        <ListRow.Root icon="users">
          <ListRow.Label>Comptes</ListRow.Label>
        </ListRow.Root>
        <ListRow.Root icon="history">
          <ListRow.Label>Historique</ListRow.Label>
        </ListRow.Root>
        <ListRow.Root>
          <ListRow.Label>Texte</ListRow.Label>
        </ListRow.Root>
      </ListRow.Group>,
    );

    expect(declared(ruleAbove(container, 'Historique'), 'marginLeft')).toBe(`${CONTROL.md.py}px`);
    expect(declared(ruleAbove(container, 'Texte'), 'marginLeft')).toBe(`${CONTROL.md.px}px`);
    expect(declared(ruleAbove(container, 'Historique'), 'marginRight')).toBe(`${CONTROL.md.py}px`);
  });

  it('keeps a divider inset the caller set, whatever its members lead with', () => {
    const { container } = render(
      <ListRow.Group divider={0}>
        <ListRow.Root icon="folder">
          <ListRow.Label>Films</ListRow.Label>
        </ListRow.Root>
        <ListRow.Root icon="folder">
          <ListRow.Label>Séries</ListRow.Label>
        </ListRow.Root>
      </ListRow.Group>,
    );
    const rule = ruleAbove(container, 'Séries');

    expect(declared(rule, 'marginLeft')).toBe('0px');
    expect(declared(rule, 'marginRight')).toBe('0px');
  });

  it('gives the hairline its own inset back when the leading media goes', () => {
    const { container, rerender } = render(pair('users'));

    rerender(pair(undefined));

    expect(declared(ruleAbove(container, 'Second'), 'marginLeft')).toBe(`${CONTROL.md.px}px`);
  });
});

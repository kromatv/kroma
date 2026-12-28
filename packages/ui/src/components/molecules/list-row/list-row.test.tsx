import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { act } from 'react';
import { View } from 'react-native';
import { describe, expect, it, vi } from 'vitest';
import { Text } from '#ui/components/atoms/text';
import { CONTROL } from '#ui/lib/field/field-shell';
import { FocusColumn } from '#ui/lib/focus/focus-scope.component';
import { declared, onScreen, wearsRing } from '#ui/testing';
import { ListRow, type ListRowRootProps } from './list-row.component';

function Anchor({ to, ...host }: Readonly<Record<string, unknown>>) {
  return <View {...host} {...({ href: to } as object)} />;
}

const rowOf = (container: HTMLElement, name: string) =>
  container.querySelector(`[aria-label="${name}"]`) as HTMLElement;

const tail = (node: HTMLElement, value: string): CSSStyleDeclaration => {
  const text = Array.from(node.querySelectorAll('div'))
    .reverse()
    .find((el) => el.textContent === value);
  if (!text?.parentElement) {
    throw new Error(`no tail holding ${value}`);
  }
  return getComputedStyle(text.parentElement);
};

describe('ListRow', () => {
  it('is a namespace of parts, not a component', () => {
    expect(typeof ListRow).toBe('object');
    expect(Object.keys(ListRow).sort()).toEqual([
      'Group',
      'Hint',
      'Label',
      'Leading',
      'Line',
      'Root',
      'Trailing',
    ]);
  });

  it('names itself from a plain-text label part', () => {
    render(
      <ListRow.Root onPress={vi.fn()}>
        <ListRow.Label>Maxime</ListRow.Label>
      </ListRow.Root>,
    );
    expect(screen.getByLabelText('Maxime')).toBeTruthy();
  });

  it('reads the name through a wrapper the middle column puts around the label', () => {
    render(
      <ListRow.Root onPress={vi.fn()}>
        <Text>
          <ListRow.Label>Maxime</ListRow.Label>
        </Text>
      </ListRow.Root>,
    );
    expect(screen.getByLabelText('Maxime')).toBeTruthy();
  });

  it('takes the name a row whose middle column says nothing in plain text was given', () => {
    render(
      <ListRow.Root label="Maxime" onPress={vi.fn()}>
        <ListRow.Label>
          <Text />
        </ListRow.Label>
      </ListRow.Root>,
    );
    expect(screen.getByLabelText('Maxime')).toBeTruthy();
  });

  it('sorts the head and the tail out of any order, keeping the middle as written', () => {
    const { container } = render(
      <ListRow.Root>
        <ListRow.Trailing>
          <Text>tail</Text>
        </ListRow.Trailing>
        <ListRow.Label>label</ListRow.Label>
        <ListRow.Hint>hint</ListRow.Hint>
        <ListRow.Leading>
          <Text>head</Text>
        </ListRow.Leading>
      </ListRow.Root>,
    );
    expect(container.textContent).toBe('headlabelhinttail');
  });

  it('lets a long hint wrap, since a row in a narrow panel has the most to say', () => {
    render(
      <ListRow.Root>
        <ListRow.Label>Sources minimum</ListRow.Label>
        <ListRow.Hint>Une version avec moins de sources est refusee.</ListRow.Hint>
      </ListRow.Root>,
    );

    expect(declared(screen.getByText(/moins de sources/), 'textOverflow')).toBeNull();
  });

  it('clamps a hint the call site asked to keep to one line', () => {
    render(
      <ListRow.Root>
        <ListRow.Label>Sources minimum</ListRow.Label>
        <ListRow.Hint lines={1}>Une version avec moins de sources est refusee.</ListRow.Hint>
      </ListRow.Root>,
    );

    expect(declared(screen.getByText(/moins de sources/), 'textOverflow')).toBe('ellipsis');
  });

  it('draws a chevron only where the row leads somewhere', () => {
    const { container: still } = render(
      <ListRow.Root>
        <ListRow.Label>Version</ListRow.Label>
        <ListRow.Hint>1.2.3</ListRow.Hint>
      </ListRow.Root>,
    );
    expect(still.querySelector('svg')).toBeNull();

    cleanup();
    const { container: leads } = render(
      <ListRow.Root onPress={vi.fn()}>
        <ListRow.Label>Langue</ListRow.Label>
      </ListRow.Root>,
    );
    expect(leads.querySelector('svg')).toBeTruthy();
  });

  it('gives the tail slot to a trailing part rather than to the chevron', () => {
    const { container } = render(
      <ListRow.Root onPress={vi.fn()}>
        <ListRow.Label>Audio</ListRow.Label>
        <ListRow.Trailing>
          <Text>Français</Text>
        </ListRow.Trailing>
      </ListRow.Root>,
    );
    expect(container.textContent).toBe('AudioFrançais');
    expect(container.querySelector('svg')).toBeNull();
  });

  it('keeps a row that leads with a glyph or media at the inset a field keeps before its icon', () => {
    const { container } = render(
      <>
        <ListRow.Root icon="users">
          <ListRow.Label>Glyphe</ListRow.Label>
        </ListRow.Root>
        <ListRow.Root>
          <ListRow.Leading>
            <View />
          </ListRow.Leading>
          <ListRow.Label>Média</ListRow.Label>
        </ListRow.Root>
        <ListRow.Root>
          <ListRow.Label>Texte</ListRow.Label>
        </ListRow.Root>
      </>,
    );

    expect(declared(rowOf(container, 'Glyphe'), 'paddingLeft')).toBe(`${CONTROL.md.py}px`);
    expect(declared(rowOf(container, 'Média'), 'paddingLeft')).toBe(`${CONTROL.md.py}px`);
    expect(declared(rowOf(container, 'Texte'), 'paddingLeft')).toBe(`${CONTROL.md.px}px`);
    expect(declared(rowOf(container, 'Glyphe'), 'paddingRight')).toBe(`${CONTROL.md.py}px`);
    expect(declared(rowOf(container, 'Texte'), 'paddingRight')).toBe(`${CONTROL.md.px}px`);
  });

  it('keeps the chevron after a trailing value when the row asks for it', () => {
    const { container } = render(
      <ListRow.Root onPress={vi.fn()} chevron>
        <ListRow.Label>Téléchargements</ListRow.Label>
        <ListRow.Trailing>
          <Text>1,2 Go</Text>
        </ListRow.Trailing>
      </ListRow.Root>,
    );

    expect(container.textContent).toBe('Téléchargements1,2 Go');
    expect(container.querySelector('svg')).not.toBeNull();
  });

  it('is one focus stop, whatever the parts hold', () => {
    const { container } = render(
      <ListRow.Root onPress={vi.fn()}>
        <ListRow.Label>Nivellement</ListRow.Label>
        <ListRow.Trailing>
          <Text>on</Text>
        </ListRow.Trailing>
      </ListRow.Root>,
    );
    expect(container.querySelectorAll('[tabindex]')).toHaveLength(1);
  });

  it('refuses a part written outside a row', () => {
    expect(() => render(<ListRow.Label>Orpheline</ListRow.Label>)).toThrow(
      '<ListRow.Label> must be used inside <ListRow.Root>',
    );
  });

  it('keeps the icon when an optional Leading turned out empty', () => {
    const absent = undefined;
    const { container } = render(
      <ListRow.Root icon="settings">
        <ListRow.Leading>{absent}</ListRow.Leading>
        <ListRow.Label>Qualité</ListRow.Label>
      </ListRow.Root>,
    );
    expect(container.querySelector('.tabler-icon-settings')).toBeTruthy();
  });

  it('draws no chevron on a row that acts in place', () => {
    const { container } = render(
      <ListRow.Root chevron={false} onPress={vi.fn()}>
        <ListRow.Label>Francais</ListRow.Label>
      </ListRow.Root>,
    );
    expect(container.querySelector('.tabler-icon-chevron-right')).toBeNull();
  });

  it("draws the glyph a row names in the chevron's place", () => {
    const { container } = render(
      <ListRow.Root chevron="selector" onPress={vi.fn()}>
        <ListRow.Label>Audio language</ListRow.Label>
      </ListRow.Root>,
    );

    expect(container.querySelector('.tabler-icon-selector')).toBeTruthy();
    expect(container.querySelector('.tabler-icon-chevron-right')).toBeNull();
  });

  it('draws a chevron on a pressable row that goes somewhere', () => {
    const { container } = render(
      <ListRow.Root onPress={vi.fn()}>
        <ListRow.Label>Comptes</ListRow.Label>
      </ListRow.Root>,
    );
    expect(container.querySelector('.tabler-icon-chevron-right')).toBeTruthy();
  });

  it('starts a title read right to left on the same edge as the ones around it', () => {
    render(
      <ListRow.Root>
        <ListRow.Label lang="ar">العربية</ListRow.Label>
      </ListRow.Root>,
    );

    expect(declared(screen.getByText('العربية'), 'textAlign')).toBe('left');
  });

  it('does not announce a display row as a button it cannot activate', () => {
    render(
      <ListRow.Root>
        <ListRow.Label>Version</ListRow.Label>
        <ListRow.Hint>0.1.36</ListRow.Hint>
      </ListRow.Root>,
    );
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('is still a button when it presses, and a link when it links', () => {
    render(
      <>
        <ListRow.Root onPress={vi.fn()}>
          <ListRow.Label>Comptes</ListRow.Label>
        </ListRow.Root>
        <ListRow.Root href="https://kroma.tv">
          <ListRow.Label>Notes</ListRow.Label>
        </ListRow.Root>
      </>,
    );
    expect(screen.getByRole('button', { name: 'Comptes' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Notes' })).toBeTruthy();
  });

  it('claims a selection only where the caller gave it one', () => {
    render(
      <>
        <ListRow.Root onPress={vi.fn()}>
          <ListRow.Label>Comptes</ListRow.Label>
        </ListRow.Root>
        <ListRow.Root role="option" selected onPress={vi.fn()}>
          <ListRow.Label>Français</ListRow.Label>
        </ListRow.Root>
        <ListRow.Root role="option" selected={false} onPress={vi.fn()}>
          <ListRow.Label>English</ListRow.Label>
        </ListRow.Root>
      </>,
    );
    expect(screen.getByLabelText('Comptes').getAttribute('aria-selected')).toBeNull();
    expect(screen.getByLabelText('Français').getAttribute('aria-selected')).toBe('true');
    expect(screen.getByLabelText('English').getAttribute('aria-selected')).toBe('false');
  });

  it('paints the row the list is about, not only announcing it', () => {
    const { container } = render(
      <>
        <ListRow.Root onPress={vi.fn()}>
          <ListRow.Label>Hier</ListRow.Label>
        </ListRow.Root>
        <ListRow.Root selected onPress={vi.fn()}>
          <ListRow.Label>Aujourd'hui</ListRow.Label>
        </ListRow.Root>
      </>,
    );
    const [plain, picked] = [rowOf(container, 'Hier'), rowOf(container, "Aujourd'hui")];
    expect(declared(picked, 'backgroundColor')).not.toBe(declared(plain, 'backgroundColor'));
  });

  it('washes the row for the page being shown and announces it as current', () => {
    const { container } = render(
      <>
        <ListRow.Root onPress={vi.fn()}>
          <ListRow.Label>Users</ListRow.Label>
        </ListRow.Root>
        <ListRow.Root current="page" onPress={vi.fn()}>
          <ListRow.Label>General</ListRow.Label>
        </ListRow.Root>
      </>,
    );
    const [plain, shown] = [rowOf(container, 'Users'), rowOf(container, 'General')];
    expect(declared(shown, 'backgroundColor')).not.toBe(declared(plain, 'backgroundColor'));
    expect(shown.getAttribute('aria-current')).toBe('page');
    expect(shown.getAttribute('aria-selected')).toBeNull();
    expect(plain.getAttribute('aria-current')).toBeNull();
  });

  it('lets a long tail truncate only when the tail says it may', () => {
    const fixed = render(
      <ListRow.Root>
        <ListRow.Label>Fixe</ListRow.Label>
        <ListRow.Trailing>
          <Text>on</Text>
        </ListRow.Trailing>
      </ListRow.Root>,
    ).container;
    const supple = render(
      <ListRow.Root>
        <ListRow.Label>Souple</ListRow.Label>
        <ListRow.Trailing shrink>
          <Text>a very long value indeed</Text>
        </ListRow.Trailing>
      </ListRow.Root>,
    ).container;

    expect(tail(fixed, 'on').flexShrink).toBe('0');
    expect(tail(supple, 'a very long value indeed').flexShrink).toBe('1');
  });
  it('sends the tail under the words rather than squeezing them to a letter', () => {
    const { container } = render(
      <ListRow.Root>
        <ListRow.Label>owner@kroma.test</ListRow.Label>
        <ListRow.Trailing>
          <Text>Send a verification email</Text>
        </ListRow.Trailing>
      </ListRow.Root>,
    );

    const label = Array.from(container.querySelectorAll('div'))
      .reverse()
      .find((el) => el.textContent === 'owner@kroma.test');
    const words = label?.parentElement;
    const middle = words?.parentElement;

    expect(words && getComputedStyle(words).minWidth).toBe('144px');
    expect(middle && getComputedStyle(middle).flexWrap).toBe('wrap');
  });

  it('casts no shadow on artwork: nothing in the kit floats', () => {
    const { container } = render(
      <ListRow.Root>
        <ListRow.Label>Sur l'affiche</ListRow.Label>
      </ListRow.Root>,
    );

    expect(declared(rowOf(container, "Sur l'affiche"), 'boxShadow')).toBeNull();
  });

  it('drops the lift on a surface, and keeps the row its own object', () => {
    const { container } = render(
      <ListRow.Root ground="surface">
        <ListRow.Label>Sur la carte</ListRow.Label>
      </ListRow.Root>,
    );
    const row = getComputedStyle(rowOf(container, 'Sur la carte'));

    expect(row.boxShadow).toBe('none');
    expect(row.backgroundColor).toBeTruthy();
    expect(row.borderTopLeftRadius).not.toBe('0px');
  });

  it('keeps the ring outside the row it draws on a surface', () => {
    const { container } = render(
      onScreen(
        <ListRow.Root ground="surface" autoFocus onPress={vi.fn()}>
          <ListRow.Label>Sur la carte</ListRow.Label>
        </ListRow.Root>,
      ),
    );

    expect(
      Number((declared(rowOf(container, 'Sur la carte'), 'outlineOffset') ?? '').replace('px', '')),
    ).toBeGreaterThan(0);
  });
});

const edgeOf = (row: Partial<ListRowRootProps>) => {
  const { container, unmount } = render(
    onScreen(
      <ListRow.Root ground="surface" onPress={vi.fn()} {...row}>
        <ListRow.Label>Everything</ListRow.Label>
      </ListRow.Root>,
    ),
  );
  const edge = declared(rowOf(container, 'Everything'), 'borderTopColor');
  unmount();
  return edge;
};

describe('a ListRow that is the choice made', () => {
  it('has an edge of its own, which gives way to the focus ring', () => {
    const plain = edgeOf({});
    const chosen = edgeOf({ chosen: true });
    const focused = edgeOf({ chosen: true, autoFocus: true });

    expect(chosen).not.toBe(plain);
    expect(focused).toMatch(/^(transparent|rgba\(0, 0, 0, 0(\.0+)?\))$/);
  });

  it('has none in a group, whose rows have no edge', () => {
    const { container } = render(
      <ListRow.Group>
        <ListRow.Root chosen onPress={vi.fn()}>
          <ListRow.Label>Everything</ListRow.Label>
        </ListRow.Root>
      </ListRow.Group>,
    );

    expect(declared(rowOf(container, 'Everything'), 'borderTopWidth')).not.toBe('1px');
  });
});

describe('a ListRow that delegates its host to a link', () => {
  it('renders the row itself as the anchor, with its parts inside', () => {
    render(
      <ListRow.Root asChild>
        <Anchor to="/settings">
          <ListRow.Label>Reglages</ListRow.Label>
        </Anchor>
      </ListRow.Root>,
    );

    expect(screen.getByLabelText('Reglages').tagName).toBe('A');
    expect(screen.getByLabelText('Reglages').textContent).toBe('Reglages');
  });

  it('announces itself as the link it is rather than as nothing', () => {
    render(
      <ListRow.Root asChild>
        <Anchor to="/settings">
          <ListRow.Label>Reglages</ListRow.Label>
        </Anchor>
      </ListRow.Root>,
    );

    expect(screen.getByLabelText('Reglages').getAttribute('role')).toBeNull();
  });

  it('washes on hover, as a row that goes somewhere should', () => {
    const { container } = render(
      <ListRow.Root asChild>
        <Anchor to="/settings">
          <ListRow.Label>Reglages</ListRow.Label>
        </Anchor>
      </ListRow.Root>,
    );
    const row = rowOf(container, 'Reglages');
    const resting = declared(row, 'background-color');

    fireEvent.pointerEnter(row);

    expect(declared(row, 'background-color')).not.toBe(resting);
  });

  it('draws the disclosure chevron a row that goes somewhere draws', () => {
    const { container } = render(
      <ListRow.Root asChild>
        <Anchor to="/settings">
          <ListRow.Label>Reglages</ListRow.Label>
        </Anchor>
      </ListRow.Root>,
    );

    expect(container.querySelector('.tabler-icon-chevron-right')).toBeTruthy();
  });
});

describe('where a ListRow puts the remote', () => {
  it('is the row for the page being shown', () => {
    render(
      onScreen(
        <>
          <ListRow.Root autoFocus onPress={vi.fn()}>
            <ListRow.Label>Retour</ListRow.Label>
          </ListRow.Root>
          <FocusColumn>
            <ListRow.Root onPress={vi.fn()}>
              <ListRow.Label>Compte</ListRow.Label>
            </ListRow.Root>
            <ListRow.Root current="page" onPress={vi.fn()}>
              <ListRow.Label>Lecture</ListRow.Label>
            </ListRow.Root>
          </FocusColumn>
        </>,
        { remote: true },
      ),
    );

    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    });

    expect(wearsRing(screen.getByLabelText('Lecture'))).toBe(true);
  });
});

describe('how much a focused ListRow grows', () => {
  const lit = (
    <ListRow.Root autoFocus onPress={vi.fn()}>
      <ListRow.Label>Lecture</ListRow.Label>
    </ListRow.Root>
  );

  it('is a little when it stands alone', () => {
    render(onScreen(lit, { remote: true }));

    expect(declared(screen.getByLabelText('Lecture'), 'transform')).toBe('scale(1.02)');
  });

  it('is nothing in a group, whose card would clip it', () => {
    render(onScreen(<ListRow.Group>{lit}</ListRow.Group>, { remote: true }));

    expect(declared(screen.getByLabelText('Lecture'), 'transform')).toBeNull();
  });
});

function inksOf(tone?: 'danger') {
  const { container, unmount } = render(
    onScreen(
      <ListRow.Root icon="trash" tone={tone} onPress={vi.fn()}>
        <ListRow.Label>Supprimer</ListRow.Label>
      </ListRow.Root>,
    ),
  );
  const glyph = container.querySelector('svg')?.outerHTML;
  const label = declared(screen.getByText('Supprimer'), 'color');
  unmount();
  return { glyph, label };
}

describe('the tone of a ListRow', () => {
  it('reddens the label and the glyph of a row that loses something', () => {
    const danger = inksOf('danger');
    const neutral = inksOf();

    expect(danger.label).toContain('danger');
    expect(danger.glyph).toContain('danger');
    expect(neutral.label ?? '').not.toContain('danger');
    expect(neutral.glyph).not.toContain('danger');
  });
});

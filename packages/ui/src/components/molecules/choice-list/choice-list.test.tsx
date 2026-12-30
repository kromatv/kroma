import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Text } from '#ui/components/atoms/text';
import { declared, onScreen } from '#ui/testing';
import type { RowGround } from '#ui/components/molecules/list-row';
import { ChoiceList } from './choice-list.component';

interface SourcesProps {
  ground?: RowGround;
  onValueChange?: (next: string) => void;
}

const IGNORE = () => {};

function Sources({ ground, onValueChange = IGNORE }: Readonly<SourcesProps>) {
  return (
    <ChoiceList.Root label="Serveur" value="plex" ground={ground} onValueChange={onValueChange}>
      <ChoiceList.Item value="plex">
        <ChoiceList.Media>
          <Text>P</Text>
        </ChoiceList.Media>
        <ChoiceList.Label>Plex</ChoiceList.Label>
        <ChoiceList.Hint>Installé</ChoiceList.Hint>
      </ChoiceList.Item>
      <ChoiceList.Item value="jellyfin">
        <ChoiceList.Media name="server" />
        <ChoiceList.Label>Jellyfin</ChoiceList.Label>
      </ChoiceList.Item>
    </ChoiceList.Root>
  );
}

function Plans({ invalid }: Readonly<{ invalid?: boolean }>) {
  return (
    <ChoiceList.Root label="Plan" value="monthly" invalid={invalid} onValueChange={IGNORE}>
      <ChoiceList.Item value="monthly">
        <ChoiceList.Label>Monthly</ChoiceList.Label>
      </ChoiceList.Item>
      <ChoiceList.Item value="lifetime" disabled>
        <ChoiceList.Label>Lifetime</ChoiceList.Label>
      </ChoiceList.Item>
    </ChoiceList.Root>
  );
}

function edgedInDanger(row: Element): boolean {
  return [...row.querySelectorAll('*')].some(
    (el) => declared(el, 'borderTopColor') === 'var(--kroma-danger)',
  );
}

function follows(earlier: Element, later: Element): boolean {
  return (earlier.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
}

interface FacesProps {
  onValueChange?: (next: string[]) => void;
}

function Faces({ onValueChange = IGNORE }: Readonly<FacesProps>) {
  return (
    <ChoiceList.Root
      mode="multiple"
      layout="tiles"
      label="People"
      value={['ana']}
      onValueChange={onValueChange}
    >
      <ChoiceList.Item value="ana">
        <ChoiceList.Media>
          <Text>A</Text>
        </ChoiceList.Media>
        <ChoiceList.Label>Ana</ChoiceList.Label>
        <ChoiceList.Hint>At home</ChoiceList.Hint>
      </ChoiceList.Item>
      <ChoiceList.Item value="ben">
        <ChoiceList.Media name="user" />
        <ChoiceList.Label>Ben Roux</ChoiceList.Label>
      </ChoiceList.Item>
      <ChoiceList.Item value="eva" disabled>
        <ChoiceList.Label>Eva</ChoiceList.Label>
      </ChoiceList.Item>
    </ChoiceList.Root>
  );
}

const checks = (tile: Element) => tile.querySelectorAll('.tabler-icon-check').length;

describe('ChoiceList', () => {
  it('is a radio group whose whole row is the choice', () => {
    const onValueChange = vi.fn();
    render(onScreen(<Sources onValueChange={onValueChange} />));

    fireEvent.click(screen.getByRole('radio', { name: 'Jellyfin' }));

    expect(screen.getByRole('radiogroup', { name: 'Serveur' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Plex' }).getAttribute('aria-checked')).toBe('true');
    expect(onValueChange).toHaveBeenCalledWith('jellyfin');
  });

  it('puts the mark of a choice before its words', () => {
    render(onScreen(<Sources />));

    expect(follows(screen.getByText('P'), screen.getByText('Plex'))).toBe(true);
  });

  it('draws a chosen card apart from the others', () => {
    render(onScreen(<Sources ground="surface" />));

    const chosen = screen.getByRole('radio', { name: 'Plex' });
    const other = screen.getByRole('radio', { name: 'Jellyfin' });

    expect(declared(chosen, 'borderTopColor')).not.toBe(declared(other, 'borderTopColor'));
  });

  it('draws a chosen row over artwork like the others', () => {
    render(onScreen(<Sources />));

    const chosen = screen.getByRole('radio', { name: 'Plex' });
    const other = screen.getByRole('radio', { name: 'Jellyfin' });

    expect(declared(chosen, 'borderTopColor')).toBe(declared(other, 'borderTopColor'));
  });

  it('gives a card two lines for its title where a row has one', () => {
    render(onScreen(<Sources ground="surface" />));

    expect(declared(screen.getByText('Plex'), 'WebkitLineClamp')).toBe('2');
  });

  it('shows the whole hint of a card', () => {
    render(onScreen(<Sources ground="surface" />));

    expect(declared(screen.getByText('Installé'), 'WebkitLineClamp')).toBeNull();
  });

  it('edges the indicators of an invalid group in danger', () => {
    render(onScreen(<Plans invalid />));

    expect(edgedInDanger(screen.getByRole('radio', { name: 'Monthly' }))).toBe(true);
  });

  it('leaves the indicators of a valid group on their usual edge', () => {
    render(onScreen(<Plans />));

    expect(edgedInDanger(screen.getByRole('radio', { name: 'Monthly' }))).toBe(false);
  });

  it('fades a choice that cannot be made', () => {
    render(onScreen(<Plans />));

    expect(declared(screen.getByRole('radio', { name: 'Lifetime' }), 'opacity')).toBe('0.5');
    expect(declared(screen.getByRole('radio', { name: 'Monthly' }), 'opacity')).toBeNull();
  });

  it('refuses a mark outside a choice', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => render(onScreen(<ChoiceList.Media name="server" />))).toThrow(
      '<ChoiceList.Media> must be used inside <ChoiceList.Root>',
    );
  });
});

describe('ChoiceList in tiles', () => {
  it('is a group of checkboxes, each named by its label', () => {
    render(onScreen(<Faces />));

    const tiles = screen.getAllByRole('checkbox');

    expect(screen.getByRole('group', { name: 'People' })).toBeTruthy();
    expect(tiles.map((tile) => tile.getAttribute('aria-checked'))).toEqual([
      'true',
      'false',
      'false',
    ]);
    expect(screen.getByRole('checkbox', { name: /^Ben Roux/ })).toBe(tiles[1]);
  });

  it('adds the tile pressed to the others chosen', () => {
    const onValueChange = vi.fn();
    render(onScreen(<Faces onValueChange={onValueChange} />));

    fireEvent.click(screen.getByRole('checkbox', { name: /^Ben Roux/ }));

    expect(onValueChange).toHaveBeenCalledExactlyOnceWith(['ana', 'ben']);
  });

  it('lets a chosen tile go', () => {
    const onValueChange = vi.fn();
    render(onScreen(<Faces onValueChange={onValueChange} />));

    fireEvent.click(screen.getByRole('checkbox', { name: /^Ana/ }));

    expect(onValueChange).toHaveBeenCalledExactlyOnceWith([]);
  });

  it('stands the picture over the words', () => {
    render(onScreen(<Faces />));

    expect(follows(screen.getByText('A'), screen.getByText('Ana'))).toBe(true);
    expect(follows(screen.getByText('Ana'), screen.getByText('At home'))).toBe(true);
  });

  it('checks the picture of a chosen tile alone', () => {
    render(onScreen(<Faces />));

    expect(screen.getAllByRole('checkbox').map(checks)).toEqual([1, 0, 0]);
  });

  it('cuts a name in one word at the end, and gives two lines to a longer one', () => {
    render(onScreen(<Faces />));

    expect(declared(screen.getByText('Ana'), 'textOverflow')).toBe('ellipsis');
    expect(declared(screen.getByText('Ben Roux'), 'WebkitLineClamp')).toBe('2');
  });

  it('fades a tile that cannot be chosen, and leaves it alone when pressed', () => {
    const onValueChange = vi.fn();
    render(onScreen(<Faces onValueChange={onValueChange} />));
    const eva = screen.getByRole('checkbox', { name: 'Eva' });

    fireEvent.click(eva);

    expect(declared(eva, 'opacity')).toBe('0.5');
    expect(onValueChange).not.toHaveBeenCalled();
  });
});

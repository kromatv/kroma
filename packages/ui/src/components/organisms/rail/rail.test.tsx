import { cleanup, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Chip } from '#ui/components/atoms/chip';
import { Text } from '#ui/components/atoms/text';
import { onScreen, steer } from '#ui/testing';
import { Rail } from './rail.component';

const CHIPS = Array.from({ length: 14 }, (_, at) => `Chip ${at + 1}`).map((label) => (
  <Text key={label}>{label}</Text>
));

const size = (text: string) => {
  const nodes = Array.from(document.querySelectorAll('div')).filter(
    (el) => el.textContent === text,
  );
  return getComputedStyle(nodes.at(-1) as HTMLElement).fontSize;
};

describe('<Rail> parts', () => {
  it('is a namespace of parts, not a component', () => {
    expect(typeof Rail).toBe('object');
    expect(Object.keys(Rail).sort((a, b) => a.localeCompare(b))).toEqual(['List', 'Root', 'Title']);
  });

  it('takes the heading wherever it was written among the tiles', () => {
    const first = render(
      onScreen(
        <Rail.Root>
          <Rail.Title>Reprendre</Rail.Title>
          {CHIPS}
        </Rail.Root>,
      ),
    ).container.querySelector('[data-kroma-theme]')?.innerHTML;

    cleanup();
    const last = render(
      onScreen(
        <Rail.Root>
          {CHIPS}
          <Rail.Title>Reprendre</Rail.Title>
        </Rail.Root>,
      ),
    ).container.querySelector('[data-kroma-theme]')?.innerHTML;
    expect(last).toBe(first);
  });

  it('lets the title carry its own type instead of being styled through the Root', () => {
    render(
      onScreen(
        <Rail.Root>
          <Rail.Title>Par defaut</Rail.Title>
          <Rail.Title variant="subheadingTv">Plus grand</Rail.Title>
        </Rail.Root>,
      ),
    );
    expect(size('Plus grand')).not.toBe(size('Par defaut'));
  });

  it('refuses a part written outside a rail', () => {
    expect(() => render(<Rail.Title>Orpheline</Rail.Title>)).toThrow(
      '<Rail.Title> must be used inside <Rail.Root>',
    );
  });

  it('gives the row to a <Rail.List> when one is written', () => {
    render(
      onScreen(
        <Rail.Root>
          <Rail.Title>Films</Rail.Title>
          <Rail.List pitch={200} height={120}>
            {CHIPS}
          </Rail.List>
        </Rail.Root>,
      ),
    );
    expect(screen.getAllByText('Chip 1').length).toBeGreaterThan(0);
  });
});

describe('<Rail> mounting', () => {
  it('grows from one chunk by default, so a long row costs a screenful', () => {
    render(onScreen(<Rail.Root>{CHIPS}</Rail.Root>));
    // react-native-web nests the nodes of a Text, each with the string.
    expect(screen.getAllByText('Chip 8').length).toBeGreaterThan(0);
    expect(screen.queryAllByText('Chip 9')).toHaveLength(0);
  });

  it('opens with as many as `grow` says, for tiles of which more fit', () => {
    render(onScreen(<Rail.Root grow={12}>{CHIPS}</Rail.Root>));

    expect(screen.getAllByText('Chip 12').length).toBeGreaterThan(0);
    expect(screen.queryAllByText('Chip 13')).toHaveLength(0);
  });

  it('has the next ones there once the focus is on the row, before it nears their edge', async () => {
    const faces = Array.from({ length: 14 }, (_, at) => `Face ${at + 1}`);
    render(
      onScreen(
        <>
          <Chip label="Above" autoFocus onPress={vi.fn()} />
          <Rail.Root grow={12}>
            {faces.map((name) => (
              <Chip key={name} label={name} onPress={vi.fn()} />
            ))}
          </Rail.Root>
        </>,
        { remote: true },
      ),
    );
    const early = screen.queryByLabelText('Face 13');

    await steer('ArrowDown');

    expect(early).toBeNull();
    expect(screen.getByLabelText('Face 14')).toBeTruthy();
  });

  it('is a plain scrolled row, whole, where no navigator is mounted', () => {
    render(<Rail.Root>{CHIPS}</Rail.Root>);
    for (const at of [1, 8, 9, 14]) {
      expect(screen.getAllByText(`Chip ${at}`).length).toBeGreaterThan(0);
    }
  });

  it('mounts every child under grow={false}, for a strip of controls', () => {
    render(onScreen(<Rail.Root grow={false}>{CHIPS}</Rail.Root>));
    for (const at of [1, 8, 9, 14]) {
      expect(screen.getAllByText(`Chip ${at}`).length).toBeGreaterThan(0);
    }
  });
});

describe('<Rail> focus stops', () => {
  const names = ['Un', 'Deux', 'Trois'];
  const tiles = names.map((label) => <Chip key={label} label={label} onPress={vi.fn()} />);
  const stops = (container: HTMLElement) =>
    Array.from(container.querySelectorAll('[tabindex]')).filter((el) =>
      names.includes(el.getAttribute('aria-label') ?? ''),
    );

  it('is one stop per tile and none of its own', () => {
    const { container } = render(
      onScreen(
        <Rail.Root>
          <Rail.Title>Genres</Rail.Title>
          {tiles}
        </Rail.Root>,
      ),
    );
    expect(stops(container)).toHaveLength(3);
  });

  it('is the same count through <Rail.List>', () => {
    const { container } = render(
      onScreen(
        <Rail.Root>
          <Rail.Title>Genres</Rail.Title>
          <Rail.List pitch={200} height={120}>
            {tiles}
          </Rail.List>
        </Rail.Root>,
      ),
    );
    expect(stops(container)).toHaveLength(3);
  });
});

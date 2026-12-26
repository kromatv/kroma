import type { Locale } from '@kromatv/i18n';
import { fireEvent, render as renderRaw, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Badge } from '#ui/components/atoms/badge';
import { Text } from '#ui/components/atoms/text';
import { DirectionRoot } from '#ui/lib/language/direction-root.component';
import { declared, layout, onScreen } from '#ui/testing';
import { SegmentGroup } from './segment-group.component';

const render = (ui: ReactElement) => renderRaw(onScreen(ui));

function Group({
  value,
  onValueChange,
  disabled,
}: Readonly<{ value: string; onValueChange: (v: string) => void; disabled?: string }>) {
  return (
    <SegmentGroup.Root value={value} onValueChange={onValueChange} label="Mode">
      <SegmentGroup.Item value="a">
        <SegmentGroup.Label>A</SegmentGroup.Label>
      </SegmentGroup.Item>
      <SegmentGroup.Item value="b" disabled={disabled === 'b'}>
        <SegmentGroup.Label>B</SegmentGroup.Label>
      </SegmentGroup.Item>
      <SegmentGroup.Item value="c">
        <SegmentGroup.Label>C</SegmentGroup.Label>
      </SegmentGroup.Item>
    </SegmentGroup.Root>
  );
}

interface Step {
  does: string;
  key: string;
  chosen: string;
  disabled?: string;
  locale?: Locale;
}

describe('SegmentGroup', () => {
  it('is a radiogroup whose segments carry the selection', () => {
    render(<Group value="a" onValueChange={() => {}} />);
    expect(screen.getByRole('radiogroup', { name: 'Mode' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'A' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('radio', { name: 'B' }).getAttribute('aria-checked')).toBe('false');
  });

  it.each<Step>([
    { does: 'selects the next segment', key: 'ArrowRight', chosen: 'b' },
    { does: 'steps over a disabled segment', key: 'ArrowRight', disabled: 'b', chosen: 'c' },
    { does: 'wraps around the row backwards', key: 'ArrowLeft', chosen: 'c' },
    { does: 'steps forward right to left', key: 'ArrowLeft', locale: 'ar', chosen: 'b' },
  ])('$does on $key', ({ key, disabled, locale = 'en', chosen }) => {
    const onValueChange = vi.fn();
    render(
      <DirectionRoot locale={locale}>
        <Group value="a" onValueChange={onValueChange} disabled={disabled} />
      </DirectionRoot>,
    );

    fireEvent.keyDown(screen.getByRole('radiogroup', { name: 'Mode' }), { key });

    expect(onValueChange.mock.calls).toEqual([[chosen]]);
  });

  it('leaves a key that is no arrow alone', () => {
    const onValueChange = vi.fn();
    render(<Group value="a" onValueChange={onValueChange} />);

    fireEvent.keyDown(screen.getByRole('radiogroup', { name: 'Mode' }), { key: 'x' });

    expect(onValueChange).not.toHaveBeenCalled();
  });

  it.each([
    ['the segment that is selected', 'b', ['-1', '0', '-1']],
    ['the first one when nothing answers to the value', 'z', ['0', '-1', '-1']],
  ])('is one Tab stop, %s', (_which, value, stops) => {
    render(<Group value={value} onValueChange={() => {}} />);

    const segments = screen.getAllByRole('radio');

    expect(segments.map((segment) => segment.getAttribute('tabindex'))).toEqual(stops);
  });

  it('takes the focus with the selection, so the reader is never left behind', () => {
    const view = render(<Group value="a" onValueChange={() => {}} />);
    screen.getByRole('radio', { name: 'A' }).focus();

    fireEvent.keyDown(screen.getByRole('radiogroup', { name: 'Mode' }), { key: 'ArrowRight' });
    view.rerender(onScreen(<Group value="b" onValueChange={() => {}} />));

    expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'B' }));
  });

  it('draws the fill behind the selected segment, and moves it with the selection', () => {
    const { rerender } = render(<Group value="b" onValueChange={() => {}} />);

    layout(screen.getByRole('radio', { name: 'A' }), { x: 3, width: 30 });
    layout(screen.getByRole('radio', { name: 'B' }), { x: 36, width: 40 });

    const fill = screen.getByRole('radiogroup').firstElementChild ?? document.body;
    const before = [declared(fill, 'transform'), declared(fill, 'width')];
    rerender(onScreen(<Group value="a" onValueChange={() => {}} />));

    expect(before).toEqual(['translateX(36px)', '40px']);
    expect([declared(fill, 'transform'), declared(fill, 'width')]).toEqual([
      'translateX(3px)',
      '30px',
    ]);
  });

  it('names the part that was rendered outside its Root', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => render(<SegmentGroup.Item value="a" />)).toThrow(
      '<SegmentGroup.Item> must be used inside <SegmentGroup.Root>',
    );
  });

  it('names the face that was rendered outside its Item', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => render(<SegmentGroup.Label>A</SegmentGroup.Label>)).toThrow(
      '<SegmentGroup.Label> must be used inside <SegmentGroup.Item>',
    );
  });
});

describe('how a segment is named', () => {
  it('reads the name off the Label part, not the Hint', () => {
    render(
      <SegmentGroup.Root value="auto" onValueChange={() => {}} label="Playback mode">
        <SegmentGroup.Item value="auto">
          <SegmentGroup.Label>Auto</SegmentGroup.Label>
          <SegmentGroup.Hint>Recommended</SegmentGroup.Hint>
        </SegmentGroup.Item>
        <SegmentGroup.Item value="direct">
          <SegmentGroup.Label>Direct play</SegmentGroup.Label>
        </SegmentGroup.Item>
      </SegmentGroup.Root>,
    );
    expect(screen.getByRole('radio', { name: 'Auto' })).toBeTruthy();
    expect(screen.getByText('Recommended')).toBeTruthy();
  });

  it('lets a glyph-only segment carry its name as a prop', () => {
    render(
      <SegmentGroup.Root value="light" onValueChange={() => {}} label="Theme">
        <SegmentGroup.Item value="light" icon="sun" label="Light" />
        <SegmentGroup.Item value="dark" icon="moon" label="Dark" />
      </SegmentGroup.Root>,
    );
    expect(screen.getByRole('radio', { name: 'Light' })).toBeTruthy();
    expect(screen.queryByText('Light')).toBeNull();
  });
});

describe('a segment that holds more than a string', () => {
  it('draws the children and still answers to the label', () => {
    render(
      <SegmentGroup.Root value="unread" onValueChange={() => {}} label="Filter">
        <SegmentGroup.Item value="all">
          <SegmentGroup.Label>All</SegmentGroup.Label>
        </SegmentGroup.Item>
        <SegmentGroup.Item value="unread" label="Unread, 2">
          <Text>Unread</Text>
          <Badge tone="neutral">2</Badge>
        </SegmentGroup.Item>
      </SegmentGroup.Root>,
    );
    expect(screen.getByText('Unread')).toBeTruthy();
    expect(screen.getByText('2')).toBeTruthy();
    expect(screen.getByLabelText('Unread, 2')).toBeTruthy();
  });
});

const scrollerOf = (group: HTMLElement) => {
  let node = group.parentElement;
  while (node && getComputedStyle(node).overflowX !== 'auto') {
    node = node.parentElement;
  }
  return node;
};

describe('a group wider than the room it is given', () => {
  it('scrolls sideways rather than running off the screen', () => {
    render(<Group value="a" onValueChange={() => {}} />);

    expect(scrollerOf(screen.getByRole('radiogroup'))).not.toBeNull();
  });

  it('keeps a label whole on its one line when it fills the width', () => {
    render(
      <SegmentGroup.Root value="a" onValueChange={() => {}} label="Mode" stretch>
        <SegmentGroup.Item value="a">
          <SegmentGroup.Label>Rechercher</SegmentGroup.Label>
        </SegmentGroup.Item>
        <SegmentGroup.Item value="b">
          <SegmentGroup.Label>Lien</SegmentGroup.Label>
        </SegmentGroup.Item>
      </SegmentGroup.Root>,
    );

    const segment = getComputedStyle(screen.getByRole('radio', { name: 'Rechercher' }));
    expect(segment.flexBasis).toBe('auto');
    expect(segment.flexGrow).toBe('1');
    expect(getComputedStyle(screen.getByText('Rechercher')).whiteSpace).toBe('nowrap');
  });

  it('does not scroll when it fills the width', () => {
    render(
      <SegmentGroup.Root value="a" onValueChange={() => {}} label="Mode" stretch>
        <SegmentGroup.Item value="a">
          <SegmentGroup.Label>A</SegmentGroup.Label>
        </SegmentGroup.Item>
      </SegmentGroup.Root>,
    );

    expect(scrollerOf(screen.getByRole('radiogroup'))).toBeNull();
  });
});

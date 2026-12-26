import { fireEvent, render, screen } from '@testing-library/react';
import { Profiler, type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Box } from '#ui/components/atoms/box';
import { activeTheme, styles } from '#ui/core';

import { FocusRegion, FocusScope } from '#ui/lib/focus/focus-scope.component';
import { RingScope } from '#ui/lib/focus-ring/ring-scope.component';
import { declared, wearsRing } from '#ui/testing';
import { FocusRing } from './focus-ring.component';
import { Focusable } from './focusable.component';

afterEach(() => {
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
});

const s = styles({ ringed: { ':focus': { ring: 'focus' } } });

const painted = (label: string) => screen.getByLabelText(label);

function screenWith(children: ReactNode) {
  return render(<FocusScope>{children}</FocusScope>);
}

describe('the ring a control draws', () => {
  it("suppresses the browser's own outline on a control that opted out", () => {
    render(<Focusable label="Ronde" ring={false} onPress={() => {}} />);

    expect(declared(painted('Ronde'), 'outlineStyle')).toBe('none');
    expect(declared(painted('Ronde'), 'outlineWidth')).toBe('0px');
  });

  it("suppresses the browser's own outline on a control whose ring is not showing", () => {
    render(<Focusable label="Nue" onPress={() => {}} />);

    expect(declared(painted('Nue'), 'outlineStyle')).toBe('none');
  });

  it('keeps the ring a control paints itself after opting out of the kit ring', () => {
    render(<Focusable label="Propre" ring={false} focused style={s.ringed} />);

    expect(declared(painted('Propre'), 'outlineStyle')).toBe('solid');
  });

  it('draws the ring a control names rather than the one that lifts off the page', () => {
    screenWith(
      <FocusRegion>
        <Focusable autoFocus label="Bord" ring="inside" />
      </FocusRegion>,
    );

    expect(declared(painted('Bord'), 'outlineOffset')).toBe(
      `${activeTheme().ring.focusInside.outlineOffset}px`,
    );
  });

  it('takes the ring of the surface that clips it when it names none itself', () => {
    screenWith(
      <RingScope placement="inside">
        <FocusRegion>
          <Focusable autoFocus label="Membre" />
        </FocusRegion>
      </RingScope>,
    );

    expect(declared(painted('Membre'), 'outlineOffset')).toBe(
      `${activeTheme().ring.focusInside.outlineOffset}px`,
    );
  });

  it('lets a control name a ring its enclosing scope did not', () => {
    screenWith(
      <RingScope placement="inside">
        <FocusRegion>
          <Focusable autoFocus label="Propre" ring="outside" />
        </FocusRegion>
      </RingScope>,
    );

    expect(declared(painted('Propre'), 'outlineOffset')).toBe(
      `${activeTheme().ring.focusLift.outlineOffset}px`,
    );
  });
});

function Tile({ inert = false }: Readonly<{ inert?: boolean }>) {
  return (
    <Focusable label="Tuile" inert={inert} onPress={() => {}}>
      <FocusRing asChild>
        <Box testID="art" />
      </FocusRing>
    </Focusable>
  );
}

const art = () => screen.getByTestId('art');

describe('the ring a part wears', () => {
  it('rings the part, not the control, under the pointer', () => {
    render(<Tile />);

    fireEvent.pointerEnter(painted('Tuile'));

    expect(wearsRing(art())).toBe(true);
    expect(wearsRing(painted('Tuile'))).toBe(false);
  });

  it('takes the ring back when the pointer leaves', () => {
    render(<Tile />);

    fireEvent.pointerEnter(painted('Tuile'));
    fireEvent.pointerLeave(painted('Tuile'));

    expect(wearsRing(art())).toBe(false);
  });

  it('leaves the part unringed under a finger, so a tap reveals nothing', () => {
    screenWith(<Tile />);

    fireEvent.pointerEnter(painted('Tuile'), { pointerType: 'touch' });

    expect(wearsRing(art())).toBe(false);
  });

  it('leaves the part of an inert control unringed under the pointer', () => {
    render(<Tile inert />);

    fireEvent.pointerEnter(painted('Tuile'));

    expect(wearsRing(art())).toBe(false);
  });
});

const around = (part: ReactNode) => (
  <FocusScope>
    <FocusRegion>
      <Focusable autoFocus label="Tuile">
        {part}
      </Focusable>
    </FocusRegion>
  </FocusScope>
);

describe('a part that takes the ring as it mounts', () => {
  it('does not draw the control a second time', () => {
    const drawn = vi.fn();

    render(
      <Profiler id="tile" onRender={drawn}>
        <Tile />
      </Profiler>,
    );

    expect(drawn).toHaveBeenCalledTimes(1);
  });

  it('takes it from a control that wears it, and gives it back as it leaves', () => {
    const { rerender } = render(around(null));
    const before = wearsRing(painted('Tuile'));
    rerender(around(<FocusRing />));
    const during = wearsRing(painted('Tuile'));
    rerender(around(null));

    expect([before, during, wearsRing(painted('Tuile'))]).toEqual([true, false, true]);
  });
});

describe('a ring drawn square around a picture', () => {
  it('is flagged the first time it shows', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    screenWith(
      <FocusRegion>
        <Focusable autoFocus label="Affiche">
          <img alt="" />
        </Focusable>
      </FocusRegion>,
    );

    expect(warn).toHaveBeenCalledWith(expect.stringContaining('<Focusable label="Affiche">'));
  });

  it('is flagged on a control with no label too', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    screenWith(
      <FocusRegion>
        <Focusable autoFocus>
          <img alt="" />
        </Focusable>
      </FocusRegion>,
    );

    expect(warn).toHaveBeenCalledWith(expect.stringContaining('<Focusable label="">'));
  });

  it('is not flagged when a part wears the ring', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    screenWith(
      <FocusRegion>
        <Focusable autoFocus label="Affiche">
          <FocusRing>
            <img alt="" />
          </FocusRing>
        </Focusable>
      </FocusRegion>,
    );

    expect(warn).not.toHaveBeenCalledWith(expect.stringContaining('square ring'));
  });
});

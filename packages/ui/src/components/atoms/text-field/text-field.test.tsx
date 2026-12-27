import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { act, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { activeTheme } from '#ui/core';

import type { ChangeDetails } from '#ui/lib/control';
import { FocusRegion, FocusScope } from '#ui/lib/focus/focus-scope.component';
import { act as call, screenText, snapshot } from '#ui/lib/inspect';
import { KitProvider } from '#ui/configure';
import { CONTROL } from '#ui/lib/field/field-shell';
import { I18nProvider } from '#ui/services/i18n';
import { declared, onScreen, wearsRing } from '#ui/testing';
import { TextField } from './text-field.component';

function passwordField() {
  return render(
    <FocusScope>
      <FocusRegion>
        <TextField label="Mot de passe" type="password" value="hunter2" onValueChange={() => {}} />
      </FocusRegion>
    </FocusScope>,
  );
}

describe('TextField', () => {
  it('rings a focused reveal button on its own edge, inside the well', () => {
    passwordField();

    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    });

    const edge = activeTheme().ring.focusInside;
    const reveal = screen.getByLabelText('Show password');
    expect(declared(reveal, 'outlineOffset')).toBe(`${edge.outlineOffset}px`);
    expect(declared(reveal, 'outlineWidth')).toBe(`${edge.outlineWidth}px`);
  });

  it('leaves an unfocused reveal button no outline to suppress', () => {
    passwordField();

    expect(wearsRing(screen.getByLabelText('Show password'))).toBe(false);
  });

  it('names its reveal button in the language on screen', () => {
    render(
      <I18nProvider locale="fr">
        <TextField label="Mot de passe" type="password" value="hunter2" onValueChange={() => {}} />
      </I18nProvider>,
    );

    fireEvent.click(screen.getByLabelText('Afficher le mot de passe'));

    expect(screen.getByLabelText('Masquer le mot de passe')).toBeTruthy();
  });
});

function rules(): CSSStyleRule[] {
  const all: CSSStyleRule[] = [];
  for (const sheet of document.styleSheets) {
    for (const rule of sheet.cssRules) {
      if (rule instanceof CSSStyleRule) {
        all.push(rule);
      }
    }
  }
  return all;
}

const worn = (el: Element) => [...el.classList].map((c) => `.${c}`);

describe('the ink of a field nobody has filled in', () => {
  it('reads the very property the input declares, not one spelled differently', () => {
    const { container } = render(
      <TextField value="" onValueChange={() => {}} placeholder="Nom" physicalKeyboard />,
    );
    const input = container.querySelector('input') as HTMLInputElement;

    const reads = rules().find((r) => r.selectorText.endsWith('::placeholder'));
    const property = /var\((--[\w-]+)\)/.exec(reads?.style.color ?? '')?.[1] ?? '';
    const classes = new Set(worn(input));
    const declares = rules().filter(
      (r) => classes.has(r.selectorText) && r.style.getPropertyValue(property) !== '',
    );

    expect(property).not.toBe('');
    expect(declares).toHaveLength(1);
  });

  it('is written in the typeface of the interface, as what is typed over it is', () => {
    render(<TextField label="Nom" value="" onValueChange={() => {}} physicalKeyboard />);

    expect(declared(screen.getByLabelText('Nom'), 'fontFamily')).toContain(activeTheme().fonts.ui);
  });

  it('is muted rather than faint, because a placeholder is text a reader must read', () => {
    const { container } = render(
      <TextField value="" onValueChange={() => {}} placeholder="Nom" physicalKeyboard />,
    );
    const input = container.querySelector('input') as HTMLInputElement;

    expect(declared(input, '--placeholder-text-color')).toBe('var(--kroma-text-muted)');
  });
});

const entry = () => screen.getByLabelText<HTMLInputElement>('Nom');

const type = (text: string) => fireEvent.change(entry(), { target: { value: text } });

const refuse = (_next: string, details: ChangeDetails) => details.cancel();

const read = () => snapshot().map(({ kind, state, actions }) => ({ kind, state, actions }));

describe('the value of a field', () => {
  it('takes what is typed when nobody owns it', () => {
    render(<TextField label="Nom" defaultValue="Salon" physicalKeyboard />);

    type('Cuisine');

    expect(entry().value).toBe('Cuisine');
  });

  it('asks the owner and waits for the prop when it is controlled', () => {
    const onValueChange = vi.fn();
    render(<TextField label="Nom" value="Salon" onValueChange={onValueChange} physicalKeyboard />);

    type('Cuisine');

    expect(onValueChange).toHaveBeenCalledWith(
      'Cuisine',
      expect.objectContaining({ reason: 'set', source: 'user' }),
    );
    expect(entry().value).toBe('Salon');
  });

  it('keeps what it held when the app cancels the change', () => {
    render(<TextField label="Nom" defaultValue="Salon" onValueChange={refuse} physicalKeyboard />);

    type('Cuisine');

    expect(entry().value).toBe('Salon');
  });
});

const Frosted = ({ children }: Readonly<{ children: ReactNode }>) => (
  <KitProvider config={{ frostEnabled: true }}>{children}</KitProvider>
);

const well = () => entry().parentElement ?? entry();

const sides = () => ['paddingLeft', 'paddingRight'].map((side) => declared(well(), side));

const rim = () => declared(well(), 'borderTopColor');

const frosted = () => declared(well(), 'backdropFilter') !== null;

describe('the well of a field', () => {
  it('has a fill of its own, unless something around it draws one', () => {
    render(<TextField label="Nom" physicalKeyboard />);
    const own = getComputedStyle(well()).backgroundColor;
    const edge = getComputedStyle(well()).borderTopWidth;
    cleanup();

    render(<TextField label="Nom" flat physicalKeyboard />);

    expect([own, edge]).toEqual(['var(--kroma-surface-2-72)', '1px']);
    expect(getComputedStyle(well()).backgroundColor).toBe('rgba(0, 0, 0, 0)');
  });

  it('blurs what is behind it, unless something around it does', () => {
    const { rerender } = render(<TextField label="Nom" physicalKeyboard />, { wrapper: Frosted });
    const own = frosted();

    rerender(<TextField label="Nom" flat physicalKeyboard />);

    expect([own, frosted()]).toEqual([true, false]);
  });

  it('has the edge of a refused value only when it was refused', () => {
    const { rerender } = render(<TextField label="Nom" physicalKeyboard />);
    const untold = rim();
    rerender(<TextField label="Nom" invalid={false} physicalKeyboard />);
    const accepted = rim();

    rerender(<TextField label="Nom" invalid physicalKeyboard />);

    expect(untold).toBe(accepted);
    expect(rim()).not.toBe(accepted);
  });

  it('brings a side closer to the glyph or the button it holds', () => {
    const { px, py } = CONTROL.md;
    const { rerender } = render(<TextField label="Nom" physicalKeyboard />);
    const bare = sides();

    rerender(<TextField label="Nom" icon="search" trailing={<i>km</i>} physicalKeyboard />);

    expect(bare).toEqual([`${px}px`, `${px}px`]);
    expect(sides()).toEqual([`${py}px`, `${py}px`]);
  });

  it('seats the reveal button as far in as a leading glyph', () => {
    const { py, line } = CONTROL.md;
    render(<TextField label="Nom" type="password" physicalKeyboard />);
    const slot = screen.getByLabelText('Show password').parentElement ?? document.body;

    expect(declared(slot, 'right')).toBe(`${py + (line - 20) / 2}px`);
  });
});

describe('the entry of a field', () => {
  it('leaves what is typed as it is typed', () => {
    render(<TextField label="Nom" physicalKeyboard />);

    expect(entry().getAttribute('autocorrect')).toBe('off');
    expect(entry().getAttribute('autocapitalize')).toBe('none');
    expect(entry().getAttribute('spellcheck')).toBe('false');
  });

  it('is a value to look at when it is told so, whatever the shell has', () => {
    const { container } = render(
      <KitProvider config={{ entry: { physicalKeyboard: true } }}>
        <TextField label="Nom" />
        <TextField defaultValue="Salon" physicalKeyboard={false} />
      </KitProvider>,
    );

    expect(container.querySelectorAll('input')).toHaveLength(1);
    expect(screen.getByText('Salon')).toBeTruthy();
  });
});

describe('a field under a developer tool', () => {
  it('is read with its value and its setter', () => {
    render(onScreen(<TextField label="Nom" defaultValue="Salon" />));

    expect(read()).toEqual([
      { kind: 'text-field', state: { value: 'Salon' }, actions: ['setValue'] },
    ]);
  });

  it('takes the value a call sets', async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', false);
    render(onScreen(<TextField label="Nom" physicalKeyboard />));

    const report = await call({ steps: [{ ref: 'c1', action: 'setValue', args: ['Cuisine'] }] });

    expect(report.ok).toBe(true);
    expect(entry().value).toBe('Cuisine');
  });

  it('refuses a call while it is read-only', async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', false);
    render(onScreen(<TextField label="Nom" defaultValue="Salon" readOnly physicalKeyboard />));

    const report = await call({ steps: [{ ref: 'c1', action: 'setValue', args: ['Cuisine'] }] });

    expect(report.error?.message).toBe('c1.setValue: the text-field is disabled.');
    expect(entry().value).toBe('Salon');
  });

  it('never reads out a password', () => {
    render(onScreen(<TextField label="Mot de passe" type="password" defaultValue="hunter2" />));

    expect(read()[0]?.state).toEqual({ value: '[secret]' });
    expect(screenText()).not.toContain('hunter2');
  });
});

describe('the text a TextField has selected', () => {
  it.each(['at first', 'after a test that held the mouse down'])('is reported %s', () => {
    const onSelectionChange = vi.fn();
    render(
      <TextField
        label="Titre"
        defaultValue="Dune"
        onSelectionChange={onSelectionChange}
        physicalKeyboard
      />,
    );
    const field = screen.getByLabelText<HTMLInputElement>('Titre');

    field.focus();
    field.setSelectionRange(1, 4);
    fireEvent.select(field);
    fireEvent.mouseDown(field);

    expect(onSelectionChange).toHaveBeenLastCalledWith({ start: 1, end: 4 });
  });
});

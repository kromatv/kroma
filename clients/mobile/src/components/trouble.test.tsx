import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));

const { Trouble, TroublePage } = await import('./trouble.component');

const HOME = { icon: 'home', label: 'Accueil', onPress: vi.fn() } as const;

const named = (button: HTMLElement) => button.getAttribute('aria-label') ?? button.textContent;

function becomesTall(height: number) {
  act(() => {
    Object.defineProperty(document.documentElement, 'clientHeight', {
      configurable: true,
      value: height,
    });
    window.dispatchEvent(new Event('resize'));
  });
}

function pictureHeight(page: HTMLElement): number {
  const picture = page.querySelector<HTMLElement>('[style*="height"]');
  return Number.parseFloat(picture?.style.height ?? '');
}

afterEach(() => {
  HOME.onPress.mockClear();
});

describe('a page that says what went wrong', () => {
  it('is read out as it appears, with its title, its reason and the raw cause', () => {
    render(<TroublePage icon="lock" title="Refusé" hint="Reconnectez-vous." detail="HTTP 403" />);

    const said = screen.getByRole('alert').textContent;

    expect(said).toContain('Refusé');
    expect(said).toContain('Reconnectez-vous.');
    expect(said).toContain('HTTP 403');
  });

  it('asks again on a press of its one button', () => {
    const retry = vi.fn();
    render(<TroublePage kromie="broken" title="Erreur" onRetry={retry} />);

    fireEvent.click(screen.getByRole('button', { name: 'error.retry' }));

    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(retry).toHaveBeenCalledOnce();
  });

  it('puts the way on before asking again', () => {
    render(<TroublePage kromie="offline" title="Hors ligne" action={HOME} onRetry={vi.fn()} />);

    expect(screen.getAllByRole('button').map(named)).toEqual(['Accueil', 'error.retry']);
  });

  it('has no button when the reader can do nothing', () => {
    render(<TroublePage icon="lock" title="Refusé" />);

    expect(screen.queryByRole('button')).toBeNull();
  });

  it('draws a smaller Kromie on a phone on its side', () => {
    becomesTall(844);
    const { container } = render(<TroublePage kromie="offline" title="Hors ligne" />);
    const upright = pictureHeight(container);

    becomesTall(390);

    expect(upright).toBeGreaterThan(150);
    expect(pictureHeight(container)).toBeLessThan(100);
  });

  it('says the same inside a page that goes on', () => {
    render(<Trouble icon="lock" title="Refusé" action={HOME} />);

    fireEvent.click(screen.getByRole('button', { name: 'Accueil' }));

    expect(screen.getByRole('alert').textContent).toContain('Refusé');
    expect(HOME.onPress).toHaveBeenCalledOnce();
  });
});

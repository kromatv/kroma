import { onScreen } from '@kromatv/ui/testing';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useStageView } from '../canvas/stage-view.hook';
import { layoutFor } from '../layout';
import { type Story, story } from '../story/story';
import { Toolbar, type ToolbarProps } from './toolbar.component';

const FRAMED: Story = {
  ...story({ name: 'Logo', group: 'Foundations', render: () => null }),
  viewport: 'phone',
};

type HostProps = Partial<ToolbarProps> & { story?: Story };

function Host({ story: shown, ...props }: Readonly<HostProps>) {
  const stage = useStageView(shown);
  return <Toolbar stage={stage} layout={layoutFor(1440, 900)} {...props} />;
}

const show = (props: HostProps = {}) => render(onScreen(<Host {...props} />));

function press(...names: string[]): void {
  for (const name of names) {
    fireEvent.click(screen.getByRole('button', { name }));
  }
}

const shown = (name: string) => screen.queryByRole('button', { name }) !== null;

describe('the menus of the toolbar', () => {
  it('opens one menu at a time', () => {
    show();

    press('Viewport: Fit');
    expect(shown('Tablet')).toBe(true);

    press('Surface: Page');
    expect(shown('Tablet')).toBe(false);
    expect(shown('Raised')).toBe(true);
  });

  it('shuts a menu from its own button, and from anywhere beside it', () => {
    show();

    press('Surface: Page', 'Surface: Page');
    expect(shown('Raised')).toBe(false);

    press('Surface: Page', 'Close menu');
    expect(shown('Raised')).toBe(false);
    expect(shown('Close menu')).toBe(false);
  });

  it('says what each lens is set to once a choice is made', () => {
    show();

    press('Surface: Page', 'Raised', 'Theme: KROMA', 'Terminal');

    expect(shown('Surface: Raised')).toBe(true);
    expect(shown('Theme: Terminal')).toBe(true);
  });

  it('keeps its theme when it is asked for one there is not', () => {
    const { result } = renderHook(() => useStageView(FRAMED), {
      wrapper: ({ children }) => onScreen(<>{children}</>),
    });

    act(() => result.current.pickTheme('ocean'));
    act(() => result.current.pickTheme('no such theme'));

    expect(result.current.theme).toBe('ocean');
  });

  it('keeps the words of a lens for a window with room for them', () => {
    show();
    expect(screen.getByText('Page')).toBeTruthy();
    cleanup();

    show({ layout: layoutFor(390, 844) });
    expect(screen.queryByText('Page')).toBeNull();
    expect(shown('Surface: Page')).toBe(true);
  });

  it('hands a host’s lens the value that was picked', () => {
    const onChange = vi.fn();
    const choices = [
      { value: 'en', label: 'English' },
      { value: 'fr', label: 'Français' },
    ];
    show({ lenses: [{ id: 'locale', name: 'Language', choices, value: 'en', onChange }] });

    press('Language: English', 'Français');

    expect(onChange).toHaveBeenCalledWith('fr');
  });
});

describe('the frame of the toolbar', () => {
  it('takes the frame a story asks for, and gives it up with the story', () => {
    const { rerender } = show();

    rerender(onScreen(<Host story={FRAMED} />));
    expect(shown('Viewport: Phone')).toBe(true);
    press('Turn the frame on its side');
    expect(shown('Show the frame upright')).toBe(true);

    rerender(onScreen(<Host />));
    expect(shown('Viewport: Fit')).toBe(true);
    expect(shown('Show the frame upright')).toBe(false);
  });
});

describe('the buttons of the toolbar', () => {
  it('opens the component list only where the list is behind it', () => {
    const onMenu = vi.fn();
    show({ onMenu });

    press('Browse components');
    expect(onMenu).toHaveBeenCalledTimes(1);
    cleanup();

    show();
    expect(shown('Browse components')).toBe(false);
  });

  it('copies the address of the page, and says so', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    show();

    press('Copy a link to this story');

    expect(await screen.findByRole('button', { name: 'Link copied' })).toBeTruthy();
    expect(writeText).toHaveBeenCalledWith(location.href);
  });
});

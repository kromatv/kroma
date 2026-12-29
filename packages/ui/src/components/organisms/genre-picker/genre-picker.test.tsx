import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Chip } from '#ui/components/atoms/chip';
import { I18nProvider } from '#ui/services/i18n';
import { onScreen, windowWidth } from '#ui/testing';
import { createInputTestHost } from '#ui/testing-input';
import { GenrePicker } from './genre-picker.component';

const { render } = createInputTestHost();

const GENRES = [
  { slug: 'drama', name: 'Drama', count: 12 },
  { slug: 'action', name: 'Action', count: 4 },
];

function Picker({ onPick }: Readonly<{ onPick: (slug: string | null) => void }>) {
  return (
    <GenrePicker genres={GENRES} value="drama" all={16} onPick={onPick}>
      <Chip label="Genres" />
    </GenrePicker>
  );
}

function open(width = 1280) {
  const onPick = vi.fn();
  windowWidth(width);
  render(
    <I18nProvider locale="en">
      <Picker onPick={onPick} />
    </I18nProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Genres' }));
  return onPick;
}

const button = (name: string) => screen.getByRole('button', { name });

describe('<GenrePicker>', () => {
  it('shows no genre until it is opened, and says when it is', () => {
    windowWidth(1280);
    render(<Picker onPick={vi.fn()} />);
    const before = screen.queryByRole('button', { name: 'Drama, 12 titles' });

    fireEvent.click(button('Genres'));

    expect(before).toBeNull();
    expect(button('Genres').getAttribute('aria-expanded')).toBe('true');
    expect(button('Drama, 12 titles').getAttribute('aria-pressed')).toBe('true');
  });

  it.each([1280, 390])('hands over the genre picked and closes, %i px wide', (width) => {
    const onPick = open(width);

    fireEvent.click(button('Action, 4 titles'));

    expect(onPick).toHaveBeenCalledExactlyOnceWith('action');
    expect(screen.queryByRole('button', { name: 'Action, 4 titles' })).toBeNull();
  });

  it('goes over the page on a phone, with a way out', () => {
    const onPick = open(390);

    fireEvent.click(button('Close'));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onPick).not.toHaveBeenCalled();
  });

  it('puts the remote on the genre in force', () => {
    windowWidth(1920);
    render(onScreen(<Picker onPick={vi.fn()} />, { remote: true }));

    fireEvent.click(button('Genres'));

    expect(document.activeElement).toBe(button('Drama, 12 titles'));
  });
});

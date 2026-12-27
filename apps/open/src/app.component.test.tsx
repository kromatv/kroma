import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '#open/app.component';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15';
const INVITATION = 'films.example.com/join?invite=tok_1';

function opened(carried: string) {
  const leave = vi.fn();
  location.hash = carried;
  render(<App leave={leave} />);
  return leave;
}

const heading = () => screen.getByRole('heading', { level: 1 }).textContent;

describe('App', () => {
  beforeEach(() => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en']);
  });

  it('names the server before it goes anywhere', () => {
    const leave = opened(INVITATION);

    expect(heading()).toBe("You're invited");
    expect(screen.getByText('films.example.com')).toBeTruthy();
    expect(leave).not.toHaveBeenCalled();
  });

  it('offers a computer the browser alone', () => {
    const leave = opened('http://192.168.1.50:4040/shows/7');

    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    expect(heading()).toBe('A link to KROMA');
    expect(screen.queryByRole('link', { name: 'Get the app' })).toBeNull();
    expect(leave).toHaveBeenCalledExactlyOnceWith('http://192.168.1.50:4040/shows/7');
  });

  it('offers a phone the app, where to get it, then the browser', () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(IPHONE);
    const leave = opened(INVITATION);

    const links = ['Open in the app', 'Get the app'].map((name) =>
      screen.getByRole('link', { name }).getAttribute('href'),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Continue in the browser' }));

    expect(links).toEqual([
      'kroma://open?page=https%3A%2F%2Ffilms.example.com%2Fjoin%3Finvite%3Dtok_1',
      'https://kroma.tv/download',
    ]);
    expect(leave).toHaveBeenCalledExactlyOnceWith('https://films.example.com/join?invite=tok_1');
  });

  it('goes straight to a server the reader already chose, and to no other', () => {
    opened(INVITATION);
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    const leave = opened('films.example.com/movies/42');

    expect(leave).toHaveBeenCalledExactlyOnceWith('https://films.example.com/movies/42');

    const other = opened('http://films.example.com/movies/42');

    expect(other).not.toHaveBeenCalled();
  });

  it('follows another link opened in the same tab', () => {
    opened(INVITATION);

    act(() => {
      location.hash = 'cinema.example.org/';
      dispatchEvent(new HashChangeEvent('hashchange'));
    });

    expect(screen.getByText('cinema.example.org')).toBeTruthy();
  });

  it('asks for the whole link when no server is in it', () => {
    opened('films.example.com@evil.example/join');

    expect(heading()).toBe('This link is incomplete');
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByText(/example/)).toBeNull();
  });

  it('speaks the reader’s language, in its own direction', () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['ar-EG', 'en']);

    opened(INVITATION);

    expect(heading()).toBe('وصلتك دعوة');
    expect(document.documentElement).toMatchObject({ lang: 'ar', dir: 'rtl' });
    expect(document.title).toBe('الفتح في KROMA');
  });
});

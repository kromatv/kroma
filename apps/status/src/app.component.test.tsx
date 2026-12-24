// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '#status/app.component';
import { NOON, servedFeed } from '#status/test-support';

const well = () => new Response(JSON.stringify(servedFeed()));

async function opened() {
  render(<App />);
  await act(() => vi.advanceTimersByTimeAsync(0));
}

describe('App', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: NOON * 1000 });
    localStorage.clear();
  });

  it('shows every service once the watchers answered', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async () => well()),
    );

    await opened();

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Everything works');
    expect(screen.getAllByRole('slider')).toHaveLength(9);
    expect(screen.getAllByRole('heading', { level: 2 }).map((each) => each.textContent)).toEqual(
      expect.arrayContaining(['KROMA', 'KROMA+', 'Outages']),
    );
  });

  it('keeps what KROMA+ needs apart from what everyone uses', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async () => well()),
    );

    await opened();
    const names = screen.getAllByRole('heading').map((each) => each.textContent);

    expect(names.slice(names.indexOf('KROMA'), names.indexOf('Outages'))).toEqual([
      'KROMA',
      'kroma.tv',
      'Downloads and updates',
      'Module catalog',
      'Notifications',
      'Emails',
      'Synology packages',
      'demo.kroma.tv',
      'KROMA+',
      'Licences',
      'Relay',
    ]);
  });

  it('says nothing about any service while no watcher answers', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('no network')));

    await opened();

    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/can.t tell/);
    expect(screen.queryAllByRole('slider')).toEqual([]);
    expect(screen.queryByRole('heading', { name: 'Outages' })).toBeNull();
    expect(screen.getByRole('link', { name: 'support@kroma.tv' })).toBeTruthy();
  });

  it('looks again every minute, but not while nobody sees the page', async () => {
    const fetched = vi.fn().mockImplementation(async () => well());
    vi.stubGlobal('fetch', fetched);
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);

    await opened();
    await act(() => vi.advanceTimersByTimeAsync(60_000));

    expect(fetched).toHaveBeenCalledTimes(4);

    hidden.mockReturnValue(true);
    await act(() => vi.advanceTimersByTimeAsync(120_000));

    expect(fetched).toHaveBeenCalledTimes(4);

    hidden.mockReturnValue(false);
    fireEvent(document, new Event('visibilitychange'));
    await act(() => vi.advanceTimersByTimeAsync(0));

    expect(fetched).toHaveBeenCalledTimes(6);
  });

  it('changes the language of the whole page and remembers it', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async () => well()),
    );

    await opened();
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'ar' } });

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('كل شيء يعمل');
    expect(document.documentElement).toMatchObject({ lang: 'ar', dir: 'rtl' });
    expect(document.title).toBe('حالة KROMA');
    expect(localStorage.getItem('kroma-status-language')).toBe('ar');
  });

  it('gives an address to write to', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async () => well()),
    );

    await opened();

    const mail = screen.getByRole('link', { name: 'support@kroma.tv' });

    expect(mail.getAttribute('href')).toBe('mailto:support@kroma.tv');
  });
});

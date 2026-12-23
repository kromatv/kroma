// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { OutageList } from '#status/components/outage-list.component';
import { downSince, NOON, pictureWith, renderIn, serviceSeen } from '#status/test-support';

describe('OutageList', () => {
  it('says since when there was none', () => {
    renderIn('en', <OutageList picture={pictureWith(serviceSeen())} />);

    expect(screen.getByText(/^None since December 13, 2026/).tagName).toBe('P');
    expect(screen.queryAllByRole('listitem')).toEqual([]);
  });

  it('takes today for the start when nothing was ever watched', () => {
    renderIn('en', <OutageList picture={pictureWith(serviceSeen({ watched: [] }))} />);

    expect(screen.getByText(/^None since December 23, 2026/)).toBeTruthy();
  });

  it('lists each with its day, its services and how long it was', () => {
    const over = serviceSeen({ downs: [{ from: NOON - 7200, to: NOON - 1500 }] });

    const { container } = renderIn(
      'fr',
      <OutageList picture={pictureWith(over, downSince('push', NOON - 600))} />,
    );

    const [last, before] = screen.getAllByRole('listitem').map((row) => row.textContent);

    expect(last).toBe('23 décembre 2026NotificationsDepuis 11:50, toujours en cours');
    expect(before).toMatch(/^23 décembre 2026RelaisDe 10:00 à 11:35 \(1\sh\s35\smin\)$/);
    expect(container.querySelector('p')).toBeNull();
  });
});

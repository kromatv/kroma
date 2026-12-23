// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ServiceRow } from '#status/components/service-row.component';
import { downSince, NOON, renderIn, serviceSeen } from '#status/test-support';

describe('ServiceRow', () => {
  it('says what a service is, how it is and how much of the time it was there', () => {
    renderIn('en', <ServiceRow service={serviceSeen()} now={NOON} />);

    expect(screen.getByRole('heading', { name: 'Relay' })).toBeTruthy();
    expect(screen.getByText('Works')).toBeTruthy();
    expect(screen.getByText('Up 100% of the time since December 13, 2026')).toBeTruthy();
    expect(screen.getByRole('slider', { name: 'Relay, day by day' })).toBeTruthy();
  });

  it('says that a service is down', () => {
    renderIn('en', <ServiceRow service={downSince('push', NOON - 600)} now={NOON} />);

    expect(screen.getByText('Down')).toBeTruthy();
    expect(screen.getByText(/^Up 99\.93% of the time/)).toBeTruthy();
  });

  it('counts from the first moment it was watched, whatever gaps came after', () => {
    const watched = [
      { from: NOON - 9 * 86_400, to: NOON - 8 * 86_400 },
      { from: NOON - 86_400, to: NOON },
    ];

    renderIn('en', <ServiceRow service={serviceSeen({ watched })} now={NOON} />);

    expect(screen.getByText('Up 100% of the time since December 14, 2026')).toBeTruthy();
  });

  it('claims nothing about a service nobody watched', () => {
    const service = serviceSeen({ state: 'unknown', watched: [] });

    renderIn('en', <ServiceRow service={service} now={NOON} />);

    expect(screen.getByText('Not known')).toBeTruthy();
    expect(screen.getByText('not watched')).toBeTruthy();
  });
});

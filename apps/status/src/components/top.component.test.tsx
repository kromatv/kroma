// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Top } from '#status/components/top.component';
import { downSince, NOON, pictureWith, renderIn, serviceSeen } from '#status/test-support';

const title = () => screen.getByRole('heading', { level: 1 }).textContent;

describe('Top', () => {
  it('says that it is looking, without a picture, until it knows', () => {
    const { container } = renderIn('en', <Top picture={null} />);

    expect(title()).toBe('Looking…');
    expect(screen.getByText('Asking how every KROMA service is.')).toBeTruthy();
    expect(container.querySelector('img')).toBeNull();
  });

  it('says that everything works, and at what time it did', () => {
    renderIn('fr', <Top picture={pictureWith(serviceSeen())} />);

    expect(title()).toBe('Tout fonctionne');
    expect(screen.getByText(/^À 12:00, tous les services/)).toBeTruthy();
  });

  it('names what is down', () => {
    const picture = pictureWith(
      serviceSeen(),
      downSince('push', NOON - 600),
      downSince('mail', NOON - 600),
    );

    renderIn('fr', <Top picture={picture} />);

    expect(title()).toBe('Une partie de KROMA est en panne');
    expect(screen.getByText(/Notifications et E-mails/)).toBeTruthy();
  });

  it('says that it cannot tell when no watcher answers', () => {
    const picture = pictureWith(serviceSeen({ state: 'unknown', watched: [] }));

    renderIn('en', <Top picture={picture} />);

    expect(title()).toMatch(/can.t tell/i);
    expect(screen.getByText(/It tries again every minute/)).toBeTruthy();
  });
});

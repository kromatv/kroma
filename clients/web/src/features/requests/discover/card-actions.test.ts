import { i18n } from '@kromatv/core';
import { describe, expect, it, vi } from 'vitest';
import { cardActions } from './card-actions';

const t = i18n.translator('en');

const marks = (over: { listed?: boolean; seen?: boolean } = {}) => ({
  listed: false,
  seen: false,
  toggleListed: vi.fn(),
  toggleSeen: vi.fn(),
  ...over,
});

const labels = (offer: Parameters<typeof cardActions>[1]) =>
  cardActions(t, offer).map(({ label }) => label);

describe('what the card of a title to discover offers', () => {
  it('is the request first, then its marks', () => {
    const request = { sending: false, send: vi.fn() };

    expect(labels({ request, marks: marks() })).toEqual([
      'Request',
      'Add to my list',
      'Mark as watched',
    ]);
  });

  it('is nothing for a part that has nothing to offer', () => {
    expect(labels({ request: null, marks: marks() })).toEqual([
      'Add to my list',
      'Mark as watched',
    ]);
    expect(labels({ request: null, marks: null })).toEqual([]);
  });

  it('holds the request while it is sent', () => {
    const send = vi.fn();

    const [idle] = cardActions(t, { request: { sending: false, send }, marks: null });
    const [sending] = cardActions(t, { request: { sending: true, send }, marks: null });

    expect(idle).toMatchObject({ key: 'request', icon: 'download', disabled: false });
    expect(sending).toMatchObject({ disabled: true });
  });

  it('takes off the marks the title already carries', () => {
    const [list, watched] = cardActions(t, {
      request: null,
      marks: marks({ listed: true, seen: true }),
    });

    expect(list).toMatchObject({
      key: 'list',
      icon: 'bookmark-filled',
      label: 'Remove from my list',
      active: true,
    });
    expect(watched).toMatchObject({
      key: 'watched',
      icon: 'eye',
      label: 'Mark as unwatched',
      active: true,
    });
  });

  it('shows the marks the title does not carry as off', () => {
    const [list, watched] = cardActions(t, { request: null, marks: marks() });

    expect(list).toMatchObject({ icon: 'bookmark', active: false });
    expect(watched).toMatchObject({ active: false });
  });

  it('runs the part it stands for', () => {
    const request = { sending: false, send: vi.fn() };
    const held = marks();

    for (const action of cardActions(t, { request, marks: held })) {
      action.onSelect();
    }

    expect(request.send).toHaveBeenCalledTimes(1);
    expect(held.toggleListed).toHaveBeenCalledTimes(1);
    expect(held.toggleSeen).toHaveBeenCalledTimes(1);
  });
});

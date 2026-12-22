import { KromaApiError } from '@kromatv/client';
import { echoT } from '@kromatv/module-sdk/testing';
import { describe, expect, it } from 'vitest';
import { refusalOf, routerRefusalText } from './mullvad-refusal';

const answered = (body: unknown) => new KromaApiError(409, 'refused', body);

describe('why Mullvad turned a call down', () => {
  it('reads the reason and the devices off the answer', () => {
    const body = { code: 'maxDevices', devices: [{ id: 'd1', name: 'laptop', created: 'now' }] };

    expect(refusalOf(answered(body))).toEqual(body);
  });

  it('finds no reason in an answer that names none of them', () => {
    expect(refusalOf(answered({ code: 'routerFull', max: 4 }))).toBeNull();
    expect(refusalOf(answered(undefined))).toBeNull();
  });

  it('finds no reason in a call that never got an answer', () => {
    expect(
      refusalOf(Object.assign(new Error('offline'), { body: { code: 'noRelay' } })),
    ).toBeNull();
  });
});

describe('what a refused router place says', () => {
  it.each([
    ['a full router', { code: 'routerFull', max: 4 }, echoT('vpn.routerFull', { count: 4 })],
    ['a place with no other relay', { code: 'noRelay' }, 'vpn.mullvadNoOtherRelay'],
    ['a missing account', { code: 'accountNeeded' }, 'vpn.mullvadAccountNeeded'],
    ['an answer in the words of the server', { error: 'the module is down' }, 'the module is down'],
    ['an answer that says nothing', {}, 'vpn.mullvadUnavailable'],
  ])('covers %s', (_, body, text) => {
    expect(routerRefusalText(answered(body), echoT)).toBe(text);
  });
});

import { describe, expect, it } from 'vitest';
import { NOW } from '../test-support';
import { isFromStripe } from './signature';
import { headerOf, markOf, WEBHOOK_SECRET } from './test-support';

const BODY = '{"id":"evt_1"}';

const check = (header: string, body = BODY, now = NOW) =>
  isFromStripe({ body, header }, WEBHOOK_SECRET, now);

describe('the signature on an event', () => {
  it('is an HMAC of the time, a dot and the exact text', async () => {
    const mark = '45705be2a45ab5acdd1395cc695e9e7073125385ec24194921c401dff44176f8';

    expect(await check(`t=${NOW},v1=${mark}`)).toBe(true);
    expect(await check(`t=${NOW},v0=${mark}`)).toBe(false);
  });

  it('holds when one of two is right, as while a secret is replaced', async () => {
    const [old, fresh] = [await markOf(BODY, NOW, 'whsec_old'), await markOf(BODY)];

    expect(await check(`t=${NOW},v1=${old},v1=${fresh}`)).toBe(true);
    expect(await check(`t=${NOW},v1=${old}`)).toBe(false);
  });

  it('is bound to the text and to the moment', async () => {
    const header = await headerOf(BODY);

    expect(await check(header, `${BODY} `)).toBe(false);
    expect(await check(header.replace(String(NOW), String(NOW + 1)))).toBe(false);
  });

  it.each([
    [300, true],
    [-300, true],
    [301, false],
    [-301, false],
  ])('made %i seconds from now holds: %s', async (offset, holds) => {
    expect(await check(await headerOf(BODY), BODY, NOW + offset)).toBe(holds);
  });

  it.each([
    '',
    'v1=00',
    `t=${NOW}`,
    `t=${NOW},v1=`,
    `t=${NOW},v1=zz`,
    `t=${NOW},v1=0`,
    't=x,v1=00',
  ])('is refused as "%s"', async (header) => {
    expect(await check(header)).toBe(false);
  });
});

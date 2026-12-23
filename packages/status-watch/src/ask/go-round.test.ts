import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Why } from '../feed';
import { SERVICES } from '../services';
import { type Ask, askOnce, type Detour, goRound } from './go-round';

const soon = { restMs: 0 };

afterEach(() => {
  vi.unstubAllGlobals();
});

function scripted(answers: Record<string, readonly (Why | null)[]>): Ask {
  const asked = new Map<string, number>();
  return (probe) => {
    const address = probe.kind === 'relay' ? probe.host : probe.url;
    const turn = asked.get(address) ?? 0;
    asked.set(address, turn + 1);
    return Promise.resolve(answers[address]?.[turn] ?? null);
  };
}

const askCutOff: Ask = ({ kind }) => Promise.resolve(kind === 'relay' ? 'unreached' : 'silent');

describe('going round the services', () => {
  it('asks each of them once when all is well', async () => {
    const ask = vi.fn<Ask>(() => Promise.resolve(null));

    const round = await goRound(ask, soon);

    expect(ask).toHaveBeenCalledTimes(SERVICES.length);
    expect([...(round ?? [])]).toEqual(SERVICES.map(({ id }) => [id, null]));
  });

  it('believes a service that answers the second time', async () => {
    const round = await goRound(scripted({ 'https://kroma.tv/': ['silent', null] }), soon);

    expect(round?.get('site')).toBeNull();
  });

  it('says what was wrong the second time', async () => {
    const round = await goRound(scripted({ 'relay.kroma.direct': ['silent', 'wrong'] }), soon);

    expect(round?.get('relay')).toBe('wrong');
    expect(round?.get('site')).toBeNull();
  });

  it('takes the detour to a service it could not reach', async () => {
    const detour = vi.fn<Detour>(() => Promise.resolve(null));
    const ask = scripted({ 'relay.kroma.direct': ['unreached', 'unreached'] });

    const round = await goRound(ask, { ...soon, detour });

    expect(round?.get('relay')).toBeNull();
    expect(detour).toHaveBeenCalledExactlyOnceWith('relay.kroma.direct', expect.any(AbortSignal));
  });

  it('takes no detour to a service that gave the wrong answer', async () => {
    const detour = vi.fn<Detour>(() => Promise.resolve(null));
    const ask = scripted({ 'relay.kroma.direct': ['wrong', 'wrong'] });

    const round = await goRound(ask, { ...soon, detour });

    expect(round?.get('relay')).toBe('wrong');
    expect(detour).not.toHaveBeenCalled();
  });

  it('has seen nothing when not one service answers', async () => {
    expect(await goRound(askCutOff, soon)).toBeNull();
  });

  it('has seen something when every service answers with an error', async () => {
    const round = await goRound(() => Promise.resolve('error'), soon);

    expect(round?.get('site')).toBe('error');
  });
});

describe('asking one service', () => {
  it('looks for KROMA in a page and for a shape in a document', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(new Response('KROMA')));

    const answers = await Promise.all(
      SERVICES.filter(({ id }) => id === 'site' || id === 'licences').map(({ probe }) =>
        askOnce(probe),
      ),
    );

    expect(answers).toEqual([null, 'wrong']);
  });

  it('opens a connection to a relay', async () => {
    expect(await askOnce({ kind: 'relay', host: 'relay.invalid' })).toBe('unreached');
  });
});

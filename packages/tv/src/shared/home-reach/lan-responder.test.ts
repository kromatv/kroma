import type { ClientMessage, ServerEvent } from '@kromatv/client/events';
import { LanRequestId } from '@kromatv/client/lan';
import { ModuleId } from '@kromatv/client/modules';
import { describe, expect, it, vi } from 'vitest';
import { createEventTap } from '#tv/shared/events/event-tap';
import type { HomeConsent } from '#tv/shared/home-reach/home-consent';
import {
  createLanResponder,
  type HomeRequest,
  moduleName,
} from '#tv/shared/home-reach/lan-responder';

const LIGHTS = ModuleId.parse('tv.kroma.lights');
const REQUEST_ID = LanRequestId.parse('r1');
const KEY = 'sha256//AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=';
const ANSWER = { status: 200, body: '[]', key: KEY };

const BRIDGE: ServerEvent = {
  type: 'lan.request',
  requestId: REQUEST_ID,
  module: LIGHTS,
  url: 'https://192.168.1.20/clip/v2/resource/grouped_light/1',
  method: 'PUT',
  headers: { 'hue-application-key': 'app-key-1' },
  body: '{"on":true}',
  key: KEY,
};

function consenting({ allowed }: { allowed: boolean }): HomeConsent {
  return {
    ask: vi.fn(async () => allowed),
    current: () => null,
    allow: () => undefined,
    decline: () => undefined,
    subscribe: () => () => undefined,
  };
}

function responding({
  request = vi.fn<HomeRequest>(async () => ({ answer: ANSWER })),
  consent = consenting({ allowed: true }),
} = {}) {
  const tap = createEventTap();
  const sent: ClientMessage[] = [];
  tap.attach({ open: false, send: (message) => sent.push(message) > 0 });
  const nameOf = vi.fn(async () => 'Lumières');
  const stop = createLanResponder(tap, { request, consent, nameOf });
  return { tap, sent, request, consent, stop };
}

describe('the television answering for its home', () => {
  it('says one hello each time the socket opens and hears nothing else', () => {
    const { tap, sent, request } = responding();

    tap.opened();
    tap.heard({ type: 'library.updated' });

    expect(sent).toEqual([{ type: 'lan.hello' }]);
    expect(request).not.toHaveBeenCalled();
  });

  it('makes the request once the module is let through and sends back the answer', async () => {
    const { tap, sent, request, consent } = responding();

    tap.heard(BRIDGE);

    await vi.waitFor(() => {
      expect(sent).toEqual([{ type: 'lan.answer', requestId: REQUEST_ID, ...ANSWER }]);
    });
    expect(consent.ask).toHaveBeenCalledExactlyOnceWith({
      module: LIGHTS,
      name: 'Lumières',
      host: '192.168.1.20',
    });
    expect(request).toHaveBeenCalledExactlyOnceWith({
      url: 'https://192.168.1.20/clip/v2/resource/grouped_light/1',
      method: 'PUT',
      headers: { 'hue-application-key': 'app-key-1' },
      body: '{"on":true}',
      key: KEY,
      withinMs: 8000,
    });
  });

  it('answers declined without sending anything when the person says no', async () => {
    const { tap, sent, request } = responding({ consent: consenting({ allowed: false }) });

    tap.heard(BRIDGE);

    await vi.waitFor(() => {
      expect(sent).toEqual([{ type: 'lan.answer', requestId: REQUEST_ID, failure: 'declined' }]);
    });
    expect(request).not.toHaveBeenCalled();
  });

  it('passes on why the device did not answer', async () => {
    const request = vi.fn<HomeRequest>(async () => ({ failure: 'otherKey' }));
    const { tap, sent } = responding({ request });

    tap.heard(BRIDGE);

    await vi.waitFor(() => {
      expect(sent).toEqual([{ type: 'lan.answer', requestId: REQUEST_ID, failure: 'otherKey' }]);
    });
  });

  it('answers unreachable when the request breaks', async () => {
    const request = vi.fn<HomeRequest>(async () => {
      throw new Error('gone');
    });
    const { tap, sent } = responding({ request });

    tap.heard(BRIDGE);

    await vi.waitFor(() => {
      expect(sent).toEqual([{ type: 'lan.answer', requestId: REQUEST_ID, failure: 'unreachable' }]);
    });
  });

  it('stays silent on a malformed request and once stopped', async () => {
    const { tap, sent, request, stop } = responding();
    const malformed = { ...BRIDGE };
    Reflect.set(malformed, 'method', 'PATCH');

    tap.heard(malformed);
    stop();
    tap.heard(BRIDGE);
    await Promise.resolve();

    expect(request).not.toHaveBeenCalled();
    expect(sent).toEqual([]);
  });
});

describe('the name a module goes by', () => {
  it('is the one the server lists, or the id when it lists none or cannot say', async () => {
    const listed = { modules: { list: async () => [{ id: LIGHTS, name: 'Lumières' }] } };
    const empty = { modules: { list: async () => [] } };
    const broken = {
      modules: {
        list: async () => {
          throw new Error('offline');
        },
      },
    };

    expect(await moduleName(listed, LIGHTS)).toBe('Lumières');
    expect(await moduleName(empty, LIGHTS)).toBe('tv.kroma.lights');
    expect(await moduleName(broken, LIGHTS)).toBe('tv.kroma.lights');
    expect(await moduleName(null, LIGHTS)).toBe('tv.kroma.lights');
  });
});

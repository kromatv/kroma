// @vitest-environment jsdom
import type { ClientMessage } from '@kromatv/client/events';
import { LanRequestId } from '@kromatv/client/lan';
import { ModuleId } from '@kromatv/client/modules';
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createEventTap } from '#tv/shared/events/event-tap';
import type { HomeRequest } from '#tv/shared/home-reach/lan-responder';
import { useHomeReach } from '#tv/shared/home-reach/use-home-reach.hook';

const LIGHTS = ModuleId.parse('tv.kroma.lights');
const SOURCE = { modules: { list: async () => [{ id: LIGHTS, name: 'Lumières' }] } };

function listening() {
  const tap = createEventTap();
  const sent: ClientMessage[] = [];
  tap.attach({ open: true, send: (message) => sent.push(message) > 0 });
  return { tap, sent };
}

describe('a television reaching its home for a module', () => {
  it('says nothing on a shell that cannot make the request', () => {
    const { tap, sent } = listening();

    renderHook(() => useHomeReach(tap, null, SOURCE));

    expect(sent).toEqual([]);
  });

  it('says hello, and asks by the name the server gives the module', async () => {
    const { tap, sent } = listening();
    const request = vi.fn<HomeRequest>(async () => ({ failure: 'unreachable' }));
    const { result, unmount } = renderHook(() => useHomeReach(tap, request, SOURCE));

    tap.heard({
      type: 'lan.request',
      requestId: LanRequestId.parse('r1'),
      module: LIGHTS,
      url: 'https://192.168.1.20/api/config',
      method: 'GET',
    });

    await vi.waitFor(() => {
      expect(result.current.current()?.name).toBe('Lumières');
    });
    expect(sent).toEqual([{ type: 'lan.hello' }]);
    unmount();
  });
});

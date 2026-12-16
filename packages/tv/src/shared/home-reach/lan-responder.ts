import type { ServerEvent } from '@kromatv/client/events';
import {
  type LanAnswer,
  type LanFailure,
  type LanHeaders,
  type LanMethod,
  LanRequest,
} from '@kromatv/client/lan';
import type { ModuleId, ModuleInfo } from '@kromatv/client/modules';
import type { EventTap } from '#tv/shared/events/event-tap';
import type { HomeConsent } from '#tv/shared/home-reach/home-consent';

const REACH_WITHIN_MS = 8000;

/** What asks a device of this television's home: an HTTPS request to a private
 * address, made by the shell's native half, which trusts the key the device's
 * certificate carries. */
export type HomeRequest = (
  request: Readonly<{
    url: string;
    method: LanMethod;
    headers?: LanHeaders;
    body?: string;
    key?: string;
    withinMs: number;
  }>,
) => Promise<{ answer: LanAnswer } | { failure: 'otherKey' | 'unreachable' }>;

/** What a television needs to answer a module's request on its home network. */
export interface HomeReach {
  request: HomeRequest;
  consent: HomeConsent;
  /** The name a module goes by, for the question on screen. */
  nameOf: (module: ModuleId) => Promise<string>;
}

type Reply = LanAnswer | { failure: LanFailure };

function hostOf(url: string): string {
  return /^https:\/\/([^/:?#]+)/.exec(url)?.[1] ?? url;
}

async function reply(request: LanRequest, reach: HomeReach): Promise<Reply> {
  const name = await reach.nameOf(request.module);
  const host = hostOf(request.url);
  if (!(await reach.consent.ask({ module: request.module, name, host }))) {
    return { failure: 'declined' };
  }
  const { url, method, headers, body, key } = request;
  const asked = { url, method, headers, body, key, withinMs: REACH_WITHIN_MS };
  const outcome = await reach.request(asked);
  return 'answer' in outcome ? outcome.answer : { failure: outcome.failure };
}

function answer(tap: EventTap, request: LanRequest, reach: HomeReach): void {
  const { requestId } = request;
  const send = (sent: Reply) => tap.send({ type: 'lan.answer', requestId, ...sent });
  void reply(request, reach).then(send, () => send({ failure: 'unreachable' }));
}

/** Says on every open of the tap's socket that this television makes requests
 * on its home network, and answers each one a module sends, once the person in
 * front of the screen lets that module. Returns the function that stops it. */
export function createLanResponder(tap: EventTap, reach: HomeReach): () => void {
  return tap.listen({
    onOpen: () => {
      tap.send({ type: 'lan.hello' });
    },
    onEvent: (event: ServerEvent) => {
      if (event.type !== 'lan.request') {
        return;
      }
      const request = LanRequest.safeParse(event);
      if (request.success) {
        answer(tap, request.data, reach);
      }
    },
  });
}

/** Where the modules the server runs are read, with the name each goes by. */
export interface ModuleSource {
  modules: { list: () => Promise<readonly Pick<ModuleInfo, 'id' | 'name'>[]> };
}

/** The name `module` goes by among the modules `source` lists, or its id when
 * it is not there, there is no source, or the list cannot be read. */
export async function moduleName(source: ModuleSource | null, module: ModuleId): Promise<string> {
  try {
    const modules = (await source?.modules.list()) ?? [];
    return modules.find((entry) => entry.id === module)?.name ?? module;
  } catch {
    return module;
  }
}

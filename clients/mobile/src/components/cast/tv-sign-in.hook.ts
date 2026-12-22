import type { KromaClient } from '@kromatv/client';
import {
  checkRetryable,
  type DiscoveredTv,
  type FinalRefusal,
  type GrantRefusal,
  type GrantResult,
  grantRefusal,
} from '@kromatv/core';
import { useRef, useState } from 'react';
import { useClient } from '#mobile/lib/session';

export type SignInState = 'signingIn' | 'done' | FinalRefusal;

interface Attempt {
  handle: string;
  state: SignInState;
}

type Answer = 'granted' | GrantRefusal;

async function requestGrant(
  client: KromaClient,
  tv: DiscoveredTv,
  check?: string,
): Promise<Answer> {
  try {
    await client.handoff.grant(tv.handle, { proof: tv.proof, check });
    return 'granted';
  } catch (error) {
    return grantRefusal(error);
  }
}

function endState(answer: Answer): SignInState | null {
  if (answer === 'granted') {
    return 'done';
  }
  return checkRetryable(answer) ? null : answer;
}

/** Signing in a television of the cast roster, one at a time. `asking` is the
 *  one whose code is being typed. */
export function useTvSignIn() {
  const client = useClient();
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [asking, setAsking] = useState<DiscoveredTv | null>(null);
  const granting = useRef(false);

  const grant = async (tv: DiscoveredTv, check?: string): Promise<GrantResult> => {
    if (granting.current) {
      return 'dropped';
    }
    granting.current = true;
    setAttempt({ handle: tv.handle, state: 'signingIn' });
    const result = await requestGrant(client, tv, check);
    granting.current = false;

    const state = endState(result);
    setAttempt(state && { handle: tv.handle, state });
    if (state || result === 'checkRequired') {
      setAsking(state ? null : tv);
    }
    return result;
  };

  return {
    asking,
    grant,
    stateOf: (tv: DiscoveredTv) => (attempt?.handle === tv.handle ? attempt.state : null),
    start: (tv: DiscoveredTv) => (tv.confirmRequired ? setAsking(tv) : void grant(tv)),
    stopAsking: () => setAsking(null),
  };
}

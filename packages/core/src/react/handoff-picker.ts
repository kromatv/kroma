import type { Translate } from '@kromatv/i18n';
import { useCallback, useEffect, useState } from 'react';
import type { DiscoveredTv, FinalRefusal, GrantRefusal, GrantResult } from '../handoff';
import { checkRetryable } from '../handoff';

/** How long a finished row keeps saying how it finished. `useNearbyTvs` cannot
 *  know when the reader has read it, so the picker decides, and it decides that
 *  a confirmation which never leaves is worse than none. */
export const HANDOFF_OUTCOME_MS = 4000;

export type HandoffOutcome = 'done' | FinalRefusal;

export interface HandoffAttempt {
  device: DiscoveredTv;
  /** null while the grant is still in flight. */
  outcome: HandoffOutcome | null;
}

export interface HandoffPickerOptions {
  devices: readonly DiscoveredTv[];
  connect: (device: DiscoveredTv, check?: string) => Promise<GrantResult>;
  /** Told how a grant ended, for a shell that answers with more than pixels. */
  onSettled?: (result: 'granted' | 'refused') => void;
}

export interface HandoffPicker {
  /** The devices to draw, tapped row first: it is the one the reader just acted
   *  on, and the list beneath it may reorder as televisions come and go. */
  rows: DiscoveredTv[];
  /** The one television being asked for its check string, if any. */
  asking: DiscoveredTv | null;
  /** How the tap on `device` ended, or null if it is not the tapped row. */
  outcomeFor: (device: DiscoveredTv) => HandoffOutcome | null;
  /** Tap a row: asks for the check string first when the beacon needs one. */
  start: (device: DiscoveredTv) => void;
  /** Grant outright, with a check string when one was asked for. */
  grant: (device: DiscoveredTv, check?: string) => Promise<GrantResult>;
  stopAsking: () => void;
}

interface PickerSetters {
  setAttempt: (attempt: HandoffAttempt | null) => void;
  setAsking: (device: DiscoveredTv | null) => void;
}

function showEnd(
  device: DiscoveredTv,
  result: 'granted' | GrantRefusal,
  { setAttempt, setAsking }: PickerSetters,
): void {
  // The beacon still stands and the next code may be right, so the prompt shows it.
  if (result !== 'granted' && checkRetryable(result)) {
    setAttempt(null);
    // The server wants a code this shell did not expect.
    if (result === 'checkRequired') {
      setAsking(device);
    }
    return;
  }
  setAttempt({ device, outcome: result === 'granted' ? 'done' : result });
  setAsking(null);
}

function rowsWith(
  devices: readonly DiscoveredTv[],
  attempt: HandoffAttempt | null,
): DiscoveredTv[] {
  if (attempt && !devices.some((d) => d.handle === attempt.device.handle)) {
    return [attempt.device, ...devices];
  }
  return [...devices];
}

const outcomeOf = (attempt: HandoffAttempt | null, device: DiscoveredTv) =>
  attempt?.device.handle === device.handle ? attempt.outcome : null;

function useAttempt() {
  const [attempt, setAttempt] = useState<HandoffAttempt | null>(null);

  useEffect(() => {
    if (!attempt?.outcome) {
      return undefined;
    }
    const timer = setTimeout(() => setAttempt(null), HANDOFF_OUTCOME_MS);
    return () => clearTimeout(timer);
  }, [attempt]);

  return [attempt, setAttempt] as const;
}

function useGrant(
  { connect, onSettled }: HandoffPickerOptions,
  { setAttempt, setAsking }: PickerSetters,
): HandoffPicker['grant'] {
  return useCallback(
    async (device, check) => {
      setAttempt({ device, outcome: null });
      const result = await connect(device, check);
      // The beacon went during the grant: nobody did anything wrong.
      if (result === 'dropped') {
        return result;
      }
      showEnd(device, result, { setAttempt, setAsking });
      onSettled?.(result === 'granted' ? 'granted' : 'refused');
      return result;
    },
    [connect, onSettled, setAttempt, setAsking],
  );
}

export function useHandoffPicker(opts: HandoffPickerOptions): HandoffPicker {
  const [attempt, setAttempt] = useAttempt();
  const [asking, setAsking] = useState<DiscoveredTv | null>(null);
  const grant = useGrant(opts, { setAttempt, setAsking });

  const start = useCallback(
    (device: DiscoveredTv) => {
      if (device.confirmRequired) {
        setAsking(device);
        return;
      }
      void grant(device);
    },
    [grant],
  );

  return {
    rows: rowsWith(opts.devices, attempt),
    asking,
    outcomeFor: (device) => outcomeOf(attempt, device),
    start,
    grant,
    stopAsking: () => setAsking(null),
  };
}

export interface CheckPromptOptions {
  device: DiscoveredTv;
  onGrant: (device: DiscoveredTv, check: string) => Promise<GrantResult>;
}

export interface CheckPrompt {
  code: string;
  setCode: (next: string) => void;
  busy: boolean;
  /** The last refusal, which is also what makes the field read as invalid. */
  refused: GrantRefusal | null;
  submit: (value: string) => Promise<void>;
}

/** The five characters, typed. The code is uppercased on the way in on both
 *  shells: the alphabet has letters in it, a desktop browser capitalizes
 *  nothing by itself, and what a phone keyboard does is a habit rather than a
 *  guarantee. */
export function useCheckPrompt(opts: CheckPromptOptions): CheckPrompt {
  const { device, onGrant } = opts;
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<GrantRefusal | null>(null);

  const type = useCallback((next: string) => setCode(next.toUpperCase()), []);

  const submit = useCallback(
    async (value: string) => {
      setBusy(true);
      setRefused(null);
      try {
        const result = await onGrant(device, value.toUpperCase());
        if (result === 'granted' || result === 'dropped') {
          return;
        }
        setRefused(result);
        setCode('');
      } finally {
        setBusy(false);
      }
    },
    [device, onGrant],
  );

  return { code, setCode: type, busy, refused, submit };
}

/** The line under a row's name: what it is doing, or how it ended. */
export function handoffRowHint(
  device: DiscoveredTv,
  state: 'connecting' | HandoffOutcome | null,
  t: Translate,
): string {
  if (!state) {
    // A television without a name publishes its platform as one, so it would be there twice.
    return device.platform === device.name ? '' : device.platform;
  }
  return state === 'done' ? t('handoff.rowDone') : t(`handoff.${state}`);
}

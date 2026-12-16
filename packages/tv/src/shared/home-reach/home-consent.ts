import type { SessionStorage } from '@kromatv/client';
import type { ModuleId } from '@kromatv/client/modules';
import { z } from 'zod';
import { readDeviceValue, writeDeviceValue } from '#tv/shared/settings/device-pref';

const KEY = 'kroma:home-reach';
const Allowed = z.array(z.string().max(256)).max(64);

/** What the person in front of this television is asked: may this module reach
 * a device of the home, at this address. */
export interface HomeQuestion {
  module: ModuleId;
  name: string;
  host: string;
}

/** Which modules may make requests on this television's home network. */
export interface HomeConsent {
  /** Whether `question.module` may, asking the person in front of the screen
   * the first time. A yes is kept on this device; a no holds until the app
   * starts again. */
  ask: (question: HomeQuestion) => Promise<boolean>;
  /** The question waiting on screen, or null. */
  current: () => HomeQuestion | null;
  /** The person lets the module of the question on screen reach this home. */
  allow: () => void;
  /** The person refuses it, until the app starts again. */
  decline: () => void;
  subscribe: (listener: () => void) => () => void;
}

interface Waiting {
  question: HomeQuestion;
  settle: ((allowed: boolean) => void)[];
}

function readAllowed(storage?: SessionStorage | null): string[] {
  const raw = readDeviceValue(KEY, storage);
  try {
    const parsed = Allowed.safeParse(raw ? JSON.parse(raw) : []);
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

class Consent implements HomeConsent {
  private readonly allowed: Set<string>;
  private readonly declined = new Set<string>();
  private readonly queue: Waiting[] = [];
  private readonly listeners = new Set<() => void>();

  constructor(private readonly storage?: SessionStorage | null) {
    this.allowed = new Set(readAllowed(storage));
  }

  ask = (question: HomeQuestion): Promise<boolean> => {
    if (this.allowed.has(question.module)) {
      return Promise.resolve(true);
    }
    if (this.declined.has(question.module)) {
      return Promise.resolve(false);
    }
    return new Promise((settle) => {
      this.wait(question, settle);
    });
  };

  current = (): HomeQuestion | null => this.queue[0]?.question ?? null;

  allow = (): void => {
    const waiting = this.queue.shift();
    if (waiting) {
      this.allowed.add(waiting.question.module);
      writeDeviceValue(KEY, JSON.stringify([...this.allowed]), this.storage);
      this.settle(waiting, { allowed: true });
    }
  };

  decline = (): void => {
    const waiting = this.queue.shift();
    if (waiting) {
      this.declined.add(waiting.question.module);
      this.settle(waiting, { allowed: false });
    }
  };

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private wait(question: HomeQuestion, settle: (allowed: boolean) => void): void {
    const waiting = this.queue.find((open) => open.question.module === question.module);
    if (waiting) {
      waiting.settle.push(settle);
      return;
    }
    this.queue.push({ question, settle: [settle] });
    this.notify();
  }

  private settle(waiting: Waiting, { allowed }: { allowed: boolean }): void {
    for (const settle of waiting.settle) {
      settle(allowed);
    }
    this.notify();
  }

  private notify(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }
}

/** The consent of the person in front of this television, kept in `storage`. */
export function createHomeConsent(storage?: SessionStorage | null): HomeConsent {
  return new Consent(storage);
}

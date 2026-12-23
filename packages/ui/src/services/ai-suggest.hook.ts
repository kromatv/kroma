// Shared "Suggestions IA" poll loop behind each client's detail screen. The
// server generates the section lazily (LLM connector) and caches it, so the
// first calls return `null` (generating); we poll until a section arrives (its
// items may be empty, in which case the caller renders nothing) or we give up.
// The client is injected so web and TV share the exact same logic.

import type { KromaClient } from '@kromatv/client';
import type { ItemId, Section } from '@kromatv/client/media';
import { useEffect, useState } from 'react';

const POLL_MS = 6000;
const MAX_POLLS = 12;

export interface UseAiSuggestOptions {
  /** Gate polling (web waits for auth to hydrate). Default `true`. */
  active?: boolean;
}

export interface UseAiSuggestResult {
  /** The generated section once it arrives (items may be empty), else `null`. */
  section: Section | null;
  /** True once the server has answered that it is generating, until the section
   * lands or polling gives up; false before its first answer. */
  pending: boolean;
}

/**
 * Elapsed-time *estimate* (the LLM run is opaque) for a ring shown while a
 * section is pending: eases toward a 96% ceiling on an exponential curve so it
 * never reads "done" before the work arrives. τ=14s ⇒ ~90% at ~30s. Counts from
 * the caller's mount and re-renders it every 250ms, so call it from the ring's
 * own leaf rather than from the screen around it.
 */
export function useEstimatedProgress(): number {
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const id = setInterval(() => {
      setProgress(Math.min(0.96, 1 - Math.exp(-(Date.now() - start) / 14000)));
    }, 250);
    return () => clearInterval(id);
  }, []);
  return progress;
}

const NOTHING: UseAiSuggestResult = { section: null, pending: false };
const GENERATING: UseAiSuggestResult = { section: null, pending: true };

// Asks until a section arrives, possibly with empty items, the tries run out, or a
// request fails.
function pollSection(
  { client, id }: { client: KromaClient; id: ItemId },
  tell: (answer: UseAiSuggestResult) => void,
): () => void {
  let stopped = false;
  let tries = 0;
  let timer: ReturnType<typeof setTimeout>;
  const hear = (section: Section | null) => {
    if (stopped) {
      return;
    }
    if (section) {
      tell({ section, pending: false });
      return;
    }
    if (tries === MAX_POLLS) {
      tell(NOTHING);
      return;
    }
    tries += 1;
    tell(GENERATING);
    timer = setTimeout(poll, POLL_MS);
  };
  const poll = () => {
    client.media
      .aiSuggest(id)
      .then(hear)
      .catch(() => !stopped && tell(NOTHING));
  };
  poll();
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}

export function useAiSuggest(
  client: KromaClient,
  id: ItemId,
  { active = true }: UseAiSuggestOptions = {},
): UseAiSuggestResult {
  const [answer, setAnswer] = useState(NOTHING);
  const [seen, setSeen] = useState({ client, id, active });
  if (seen.client !== client || seen.id !== id || seen.active !== active) {
    setSeen({ client, id, active });
    if (active) {
      setAnswer(NOTHING);
    }
  }

  useEffect(
    () => (active ? pollSection({ client, id }, setAnswer) : undefined),
    [client, id, active],
  );

  return answer;
}

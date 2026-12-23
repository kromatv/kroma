// Running a story's `play` against what is on the stage, and recording what
// happened as it happens.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { actions, DEFAULT_TIMEOUT } from './play-context';
import { fiberFor } from './play-tree';
import type { PlayContext, PlayFunction, PlayStep, PlayTranscript } from './play-types';

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

interface Recorder {
  steps: PlayStep[];
  emit: () => void;
  claim: (error: unknown) => string | undefined;
}

function stepper(record: Recorder): PlayContext['step'] {
  let depth = 0;
  let next = 0;
  return async (label, body) => {
    const entry: PlayStep = { id: next++, label, depth, status: 'running' };
    record.steps.push(entry);
    record.emit();
    depth += 1;
    try {
      await body();
      entry.status = 'passed';
    } catch (error) {
      entry.status = 'failed';
      entry.error = record.claim(error);
      throw error;
    } finally {
      depth -= 1;
      record.emit();
    }
  };
}

interface RunPlay {
  play: PlayFunction;
  /** The host node the story is rendered into: whatever a `ref` handed back. */
  stage: object;
  onProgress?: (transcript: PlayTranscript) => void;
  timeout?: number;
}

// A failure is described once, by the innermost step that saw it; the ones it
// unwinds through are failed without repeating the message.
function firstTelling(): Recorder['claim'] {
  const told = new WeakSet();
  return (error) => {
    if (typeof error !== 'object' || error === null) {
      return messageOf(error);
    }
    if (told.has(error)) {
      return undefined;
    }
    told.add(error);
    return messageOf(error);
  };
}

/** Runs a play to completion, reporting the transcript at every step. Never
 * rejects: a play that throws finishes `failed` with the message. */
async function runPlay({
  play,
  stage,
  onProgress,
  timeout = DEFAULT_TIMEOUT,
}: RunPlay): Promise<PlayTranscript> {
  const steps: PlayStep[] = [];
  const claim = firstTelling();
  const report = (status: PlayTranscript['status'], error?: string): PlayTranscript => {
    const transcript = { status, steps: steps.map((step) => ({ ...step })), error };
    onProgress?.(transcript);
    return transcript;
  };
  const emit = () => {
    report('running');
  };
  emit();
  try {
    const at = actions({ root: () => fiberFor(stage), timeout });
    await play({ ...at, step: stepper({ steps, emit, claim }) });
  } catch (error) {
    return report('failed', claim(error));
  }
  return report('passed');
}

const IDLE: PlayTranscript = { status: 'pending', steps: [] };
const RUNNING: PlayTranscript = { status: 'running', steps: [] };

interface Outcome {
  run: RunPlay;
  transcript: PlayTranscript;
}

function transcriptOf(run: RunPlay | null, outcome: Outcome | null): PlayTranscript {
  if (!run) {
    return IDLE;
  }
  return outcome?.run === run ? outcome.transcript : RUNNING;
}

interface PlayRunner extends PlayTranscript {
  /** The stage's `ref`: the host node the story renders into. */
  stage: (node: unknown) => void;
  replay: () => void;
  playable: boolean;
}

/** Runs `play` once the stage has mounted, and again on `replay`. A new play
 * function - a different story - restarts it. */
function usePlay(play: PlayFunction | undefined, timeout?: number): PlayRunner {
  const [node, setNode] = useState<object | null>(null);
  const [take, setTake] = useState(0);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  const run = useMemo(
    () => (play && node ? { play, stage: node, timeout, take } : null),
    [play, node, timeout, take],
  );

  useEffect(() => {
    if (!run) {
      return undefined;
    }
    let live = true;
    const onProgress = (transcript: PlayTranscript) => {
      if (live) {
        setOutcome({ run, transcript });
      }
    };
    void runPlay({ ...run, onProgress });
    return () => {
      live = false;
    };
  }, [run]);

  const stage = useCallback((next: unknown) => setNode(next ?? null), []);
  const replay = useCallback(() => setTake((count) => count + 1), []);

  return { ...transcriptOf(run, outcome), stage, replay, playable: Boolean(play) };
}

export type { PlayRunner };
export { runPlay, usePlay };

import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { expect, it } from 'vitest';
import { movie } from '#web/features/playback/controller/use-video-playback.fixture';
import { useEngineDecision } from '#web/features/playback/engine/use-engine-decision.hook';
import { PageProviders } from '#web/shared/lib/providers/page-stage.fixture';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';

const DTS = 0;
const AAC = 1;

const FILM = movie({
  container: 'mkv',
  audioTracks: [
    { index: DTS, codec: 'dts', channels: 6, language: 'eng', default: true },
    { index: AAC, codec: 'aac', channels: 2, language: 'fre', default: false },
  ],
});

const runtime = createWebTestRuntime({});

const decided = () =>
  renderHook(({ audioIndex }) => useEngineDecision(FILM, audioIndex), {
    initialProps: { audioIndex: DTS },
    wrapper: ({ children }: { children: ReactNode }) => (
      <PageProviders runtime={runtime}>{children}</PageProviders>
    ),
  });

it('has the server convert the sound that is played, and no other', () => {
  const { result, rerender } = decided();
  const converted = [result.current.decision.aacMaster];

  rerender({ audioIndex: AAC });
  converted.push(result.current.decision.aacMaster);

  expect(converted).toEqual([true, false]);
});

it('leaves the sound as it is in a file the browser refused too', () => {
  const { result, rerender } = decided();
  rerender({ audioIndex: AAC });

  act(() => result.current.fallBackToHls());

  expect(result.current.decision).toEqual({ kind: 'web-mse', aacMaster: false });
});

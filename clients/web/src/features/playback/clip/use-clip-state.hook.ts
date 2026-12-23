import { reachableBufferEnd } from '@kromatv/core';
import { type RefObject, useEffect, useState } from 'react';
import {
  addMediaListeners,
  type MediaListener,
} from '#web/features/playback/element/media-listeners';
import { aspectOf } from '#web/features/playback/element/use-picture-aspect.hook';

export interface ClipState {
  cur: number;
  dur: number;
  bufEnd: number;
  playing: boolean;
  waiting: boolean;
  ready: boolean;
  volume: number;
  muted: boolean;
  rate: number;
  aspect: number | undefined;
  failed: boolean;
  /** Counts the times the clip played to its end. */
  endedNonce: number;
}

const START: ClipState = {
  cur: 0,
  dur: 0,
  bufEnd: 0,
  playing: false,
  waiting: true,
  ready: false,
  volume: 1,
  muted: false,
  rate: 1,
  aspect: undefined,
  failed: false,
  endedNonce: 0,
};

type Patch = (next: Partial<ClipState>) => void;

function startOnce(v: HTMLVideoElement, patch: Patch): () => void {
  let started = false;
  return () => {
    patch({ ready: true, waiting: false });
    if (started) {
      return;
    }
    started = true;
    v.play()?.catch(() => patch({ playing: false }));
  };
}

function clipListeners(v: HTMLVideoElement, patch: Patch): readonly MediaListener[] {
  return [
    ['timeupdate', () => patch({ cur: v.currentTime })],
    ['durationchange', () => patch({ dur: Number.isFinite(v.duration) ? v.duration : 0 })],
    ['progress', () => patch({ bufEnd: reachableBufferEnd(v.buffered, v.currentTime) })],
    ['playing', () => patch({ playing: true, waiting: false })],
    ['pause', () => patch({ playing: false })],
    ['waiting', () => patch({ waiting: true })],
    ['seeked', () => patch({ waiting: false, cur: v.currentTime })],
    ['volumechange', () => patch({ volume: v.volume, muted: v.muted })],
    ['ratechange', () => patch({ rate: v.playbackRate })],
    ['error', () => patch({ failed: true, waiting: false })],
    ['loadedmetadata', () => patch({ aspect: aspectOf(v) })],
    ['canplay', startOnce(v, patch)],
  ];
}

/** The `<video>` of a clip as the chrome reads it. The clip starts by itself as
 * soon as it can; `src` null is nothing to follow yet. */
export function useClipState(
  videoRef: RefObject<HTMLVideoElement | null>,
  src: string | null,
): ClipState {
  const [state, setState] = useState<ClipState>(START);
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !src) {
      return undefined;
    }
    const patch: Patch = (next) => setState((current) => ({ ...current, ...next }));
    const countEnd = () =>
      setState((current) => ({ ...current, endedNonce: current.endedNonce + 1 }));
    return addMediaListeners(v, [...clipListeners(v, patch), ['ended', countEnd]]);
  }, [videoRef, src]);
  return state;
}

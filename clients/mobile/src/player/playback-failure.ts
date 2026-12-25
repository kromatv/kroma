import { ApiErrorBody, apiErrorBody, KromaApiError } from '@kromatv/client';
import type { Translate } from '@kromatv/i18n';
import { z } from 'zod';

export interface PlaybackFailure {
  kind: 'missing' | 'denied' | 'network' | 'unsupported' | 'server' | 'unknown';
  detail?: string;
}

const NativeError = z.object({ message: z.string() });

type FailureKind = PlaybackFailure['kind'];

const LONGEST_DETAIL = 600;
const LONGEST_WAIT_MS = 4000;

function withoutCredentials(address: string): string {
  try {
    const { origin, pathname } = new URL(address);
    return `${origin}${pathname}`;
  } catch {
    return '[URL]';
  }
}

function safeDetail(message = ''): string | undefined {
  const safe = message.replace(/https?:\/\/[^\s"'<>]+/gi, withoutCredentials).trim();
  return safe.slice(0, LONGEST_DETAIL) || undefined;
}

const KIND_OF_STATUS: Partial<Record<number, FailureKind>> = {
  401: 'denied',
  403: 'denied',
  404: 'missing',
  408: 'network',
  410: 'missing',
  504: 'network',
};

function statusKind(status: number): FailureKind | undefined {
  return KIND_OF_STATUS[status] ?? (status >= 500 ? 'server' : undefined);
}

const SPOKEN_KINDS: readonly [FailureKind, RegExp][] = [
  ['missing', /not found|no such file|does not exist|file.*missing|\b404\b/i],
  ['denied', /unauthori[sz]ed|forbidden|permission|access denied|\b40[13]\b/i],
  ['network', /network|connection|internet|timed? out|offline|nsurlerrordomain/i],
  ['unsupported', /unsupported|not supported|format|codec|decod/i],
];

function spokenKind(detail = ''): FailureKind {
  return SPOKEN_KINDS.find(([, words]) => words.test(detail))?.[0] ?? 'unknown';
}

/** Why the player stopped, from the server's answer or from what the system's
 * player says of it. The detail names no credential of a stream's address. */
export function nativePlaybackFailure(error: unknown): PlaybackFailure {
  if (error instanceof KromaApiError) {
    return {
      kind: statusKind(error.status) ?? 'unknown',
      detail: safeDetail(apiErrorBody(error).error),
    };
  }
  const detail = safeDetail(NativeError.safeParse(error).data?.message);
  return { kind: spokenKind(detail), detail };
}

async function refusalOf(uri: string, signal: AbortSignal): Promise<Partial<PlaybackFailure>> {
  const response = await fetch(uri, { headers: { Range: 'bytes=0-0' }, signal });
  if (response.ok) {
    await response.body?.cancel();
    return {};
  }
  const body = ApiErrorBody.safeParse(await response.json().catch(() => null));
  return { kind: statusKind(response.status), detail: safeDetail(body.data?.error) };
}

/** Why a stream stopped, asking its address again for the reason the system's
 * player does not give. */
export async function diagnosePlaybackFailure(
  uri: string,
  error: unknown,
): Promise<PlaybackFailure> {
  const fallback = nativePlaybackFailure(error);
  if (!/^https?:\/\//i.test(uri)) {
    return fallback;
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), LONGEST_WAIT_MS);
  try {
    const { kind, detail } = await refusalOf(uri, controller.signal);
    return { kind: kind ?? fallback.kind, detail: detail ?? fallback.detail };
  } catch {
    return fallback.kind === 'unknown' ? { ...fallback, kind: 'network' } : fallback;
  } finally {
    clearTimeout(timeout);
  }
}

export function playbackFailureCopy(failure: PlaybackFailure | null | undefined, t: Translate) {
  switch (failure?.kind) {
    case 'missing':
      return { title: t('player.streamMissing'), message: t('player.streamMissingHint') };
    case 'denied':
      return { title: t('player.streamDenied'), message: t('player.streamDeniedHint') };
    case 'network':
      return { title: t('player.connectionFailed'), message: t('player.connectionFailedHint') };
    case 'unsupported':
      return { title: t('player.fileUnreadable'), message: t('player.cantPlayHint') };
    case 'server':
      return { title: t('player.streamFailed'), message: t('player.streamFailedHint') };
    default:
      return { title: t('player.cantPlay'), message: t('player.cantPlayHint') };
  }
}

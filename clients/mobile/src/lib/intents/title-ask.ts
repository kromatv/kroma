import type { TitleTarget } from '@kromatv/app';
import type { KromaClient } from '@kromatv/client';
import { ItemId, ShowId } from '@kromatv/client/media';
import { resumeSeconds } from '@kromatv/core';
import type { AppIntentInvocation } from 'expo-app-intents';
import { z } from 'zod';
import { titleTarget } from './title-catalog';

const TITLE_INTENTS = ['openTitle', 'playTitle'] as const;

const TitleIntent = z.object({
  name: z.enum(TITLE_INTENTS),
  params: z.object({ id: z.string() }),
});

/** What Siri, Shortcuts or Spotlight asked of a title: to open its page or to
 *  play it. */
export interface TitleAsk {
  play: boolean;
  target: TitleTarget;
}

/** How the app answers an ask: the screens it opens and the player it starts. */
export interface AskAnswers {
  playback: Pick<KromaClient['playback'], 'upNext' | 'itemProgress'>;
  open: (target: TitleTarget) => void;
  play: (itemId: string, positionMs: number) => Promise<void>;
}

function askOf(invocation: AppIntentInvocation): TitleAsk | null {
  const parsed = TitleIntent.safeParse(invocation);
  if (!parsed.success) {
    return null;
  }
  const target = titleTarget(parsed.data.params.id);
  return target && { play: parsed.data.name === 'playTitle', target };
}

/** The invocations that are asks about a title, answered or not. */
export function titleInvocations(pending: readonly AppIntentInvocation[]): AppIntentInvocation[] {
  return pending.filter(({ name }) => TITLE_INTENTS.some((intent) => intent === name));
}

/** The newest ask among `pending`: one made earlier is out of date by the time
 *  the app is on screen. */
export function latestAsk(pending: readonly AppIntentInvocation[]): TitleAsk | null {
  const asks = pending.toSorted((a, b) => b.createdAt - a.createdAt).map(askOf);
  return asks.find((ask) => ask !== null) ?? null;
}

async function itemToPlay(playback: AskAnswers['playback'], target: TitleTarget) {
  if (target.type === 'movie') {
    return ItemId.parse(target.id);
  }
  const next = await playback.upNext(ShowId.parse(target.id));
  return next?.item.id ?? null;
}

async function playable(playback: AskAnswers['playback'], target: TitleTarget) {
  const itemId = await itemToPlay(playback, target);
  if (!itemId) {
    return null;
  }
  const progress = await playback.itemProgress(itemId);
  return { itemId, positionMs: resumeSeconds(progress) * 1000 };
}

/** Plays the film, or the episode a show goes on with, from where it was left;
 *  opens the title's page when it was asked to, or when nothing can play. */
export async function answerAsk(ask: TitleAsk, answers: AskAnswers): Promise<void> {
  const found = ask.play ? await playable(answers.playback, ask.target).catch(() => null) : null;
  if (found) {
    await answers.play(found.itemId, found.positionMs);
    return;
  }
  answers.open(ask.target);
}

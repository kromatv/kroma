import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { useT } from '#mobile/lib/i18n';
import { usePlay } from '#mobile/lib/play.hook';
import { useResumeList } from '#mobile/lib/resume-list.hook';
import {
  answerIconShortcuts,
  type IconShortcut,
  setIconShortcuts,
} from '../../../modules/icon-shortcuts';
import { answerShortcut, type ShortcutPage, shortcutList } from './shortcut-list';

function publish(shortcuts: IconShortcut[]): void {
  void setIconShortcuts(shortcuts).catch(() => undefined);
}

function usePublishedShortcuts(): void {
  const t = useT();
  const { data: items } = useResumeList();

  useEffect(() => {
    if (items) {
      publish(shortcutList(items, t));
    }
  }, [items, t]);
  useEffect(() => () => publish([]), []);
}

/** Keeps the lines a long press on the app's icon shows on what the signed-in
 *  profile can go on with, answers the one pressed, and removes them when the
 *  profile is left. */
export function useIconShortcuts(): void {
  const router = useRouter();
  const { play } = usePlay();

  usePublishedShortcuts();
  useEffect(() => {
    const open = (page: ShortcutPage) =>
      page === 'downloads' ? router.navigate('/downloads') : router.dismissTo(`/${page}`);
    return answerIconShortcuts((target) =>
      answerShortcut(target, { play: (itemId) => void play(itemId), open }),
    );
  }, [router, play]);
}

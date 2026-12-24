import { ContinueItem } from '@kromatv/client/media';
import { createTranslator } from '@kromatv/core';
import { Stack, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { episodeOf } from '#mobile/lib/downloads/media-item.fixture';
import { answerShortcut, shortcutList } from '#mobile/lib/icon-shortcuts/shortcut-list';
import { answerIconShortcuts, setIconShortcuts } from '../../../modules/icon-shortcuts';

const ITEMS = [
  ContinueItem.parse({
    item: { ...episodeOf('s1'), showTitle: 'The Bear' },
    positionMs: 600_000,
    durationMs: 1_800_000,
    updatedAt: '2026-12-24T10:00:00Z',
  }),
];

function Shortcuts() {
  const router = useRouter();
  useEffect(() => void setIconShortcuts(shortcutList(ITEMS, createTranslator('en'))), []);
  useEffect(
    () =>
      answerIconShortcuts((target) =>
        answerShortcut(target, {
          play: (id) => router.push(`/player/${id}` as never),
          open: (page) =>
            page === 'downloads'
              ? router.navigate('/downloads' as never)
              : router.dismissTo(`/${page}` as never),
        }),
      ),
    [router],
  );
  return null;
}

export default function AppLayout() {
  return (
    <>
      <Shortcuts />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="player/[id]" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
      </Stack>
    </>
  );
}

import { useBreakpoint, useDirection } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import type { ViewStyle } from 'react-native';
import { usePageWidth } from '#app/shared/layout/page-width.hook';
import { lineGutters, type Room, roomOf } from '#app/shared/layout/section-room';
import { useAppPlatform } from '#app/shared/platform/app-platform';

/** Draws a section told the room it has on this page. */
export function SectionRoom({ children }: Readonly<{ children: (room: Room) => ReactNode }>) {
  const { PageGutters, pagePadding } = useAppPlatform();
  const page = usePageWidth();
  const side = pagePadding.side[useBreakpoint()];
  const direction = useDirection();
  const laid = (sides: ViewStyle) =>
    children(roomOf({ page, side, gutters: lineGutters(sides, direction) }));
  return <PageGutters>{laid}</PageGutters>;
}

import type { TitleMenuProps, TitleTarget } from '@kromatv/app';
import type { useRouter } from '@tanstack/react-router';
import type { ViewProps } from 'react-native';
import { RouteLink } from '#web/shared/ui/navigation/route-link.component';

/** The anchor to a film's or a show's own page. */
export function TitleLink({ type, id, ...host }: Readonly<TitleTarget & ViewProps>) {
  return type === 'show' ? (
    <RouteLink to="/shows/$id" params={{ id }} {...host} />
  ) : (
    <RouteLink to="/movies/$id" params={{ id }} {...host} />
  );
}

/** A tile as it is: its title's link already opens the browser's own menu. */
export function BrowserTitleMenu({ children }: Readonly<TitleMenuProps>) {
  return children(undefined);
}

/** Goes to a film's or a show's own page from a press. */
export function openTitle(
  router: Pick<ReturnType<typeof useRouter>, 'navigate'>,
  { type, id }: TitleTarget,
): void {
  const to = type === 'show' ? '/shows/$id' : '/movies/$id';
  void router.navigate({ to, params: { id } });
}

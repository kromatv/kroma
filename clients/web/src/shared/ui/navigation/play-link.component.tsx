import type { PlayPressProps, PlayTarget } from '@kromatv/app';
import { useRouter } from '@tanstack/react-router';
import type { ViewProps } from 'react-native';
import { RouteLink } from '#web/shared/ui/navigation/route-link.component';

/** The anchor to the player, opening a film. */
export function PlayLink({ id, ...host }: Readonly<PlayTarget & ViewProps>) {
  return <RouteLink to="/watch/$id" params={{ id }} {...host} />;
}

/** Draws its children handed the press that opens a film in the player. */
export function PlayPress({ children }: Readonly<PlayPressProps>) {
  const router = useRouter();
  return children((id) => {
    void router.navigate({ to: '/watch/$id', params: { id } });
  });
}

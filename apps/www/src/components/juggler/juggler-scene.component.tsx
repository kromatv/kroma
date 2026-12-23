import { lazy, type ReactNode } from 'react';
import { useCompany } from '#site/components/kromies/use-company.hook';
import { SceneView } from '#site/components/scene/scene-view.component';
import type { SiteModule } from '#site/lib/modules';
import { picture } from '#site/lib/pictures';

const LiveJuggler = lazy(() =>
  import('#site/components/juggler/live-juggler.component').then((mod) => ({
    default: mod.LiveJuggler,
  })),
);

export interface JugglerSceneProps {
  modules: readonly SiteModule[];
  /** Told which ones are juggled, by their place among the modules. */
  onTurn?: (juggled: readonly number[]) => void;
  /** Whether the lamps of a stage shine behind it. */
  lamps?: boolean;
  picture: ReactNode;
  className?: string;
}

/** A Kromie that juggles the icons of the modules. It laughs when someone comes to it. */
export function JugglerScene({ modules, onTurn, lamps, ...view }: Readonly<JugglerSceneProps>) {
  const { inCompany, ...pointer } = useCompany();
  const icons = modules.map(({ icon }) => icon ?? picture('one'));
  return (
    <div {...pointer}>
      <SceneView {...view}>
        <LiveJuggler
          icons={icons}
          onTurn={onTurn}
          mood={inCompany ? 'laugh' : 'joy'}
          lamps={lamps}
        />
      </SceneView>
    </div>
  );
}

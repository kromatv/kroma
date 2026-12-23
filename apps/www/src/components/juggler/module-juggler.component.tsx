import { useState } from 'react';
import { JugglerScene } from '#site/components/juggler/juggler-scene.component';
import { Still } from '#site/components/scene/still.component';
import type { SiteModule } from '#site/lib/modules';

/** Every module, thrown in the air by a Kromie, and named under it. */
export function ModuleJuggler({ modules }: Readonly<{ modules: readonly SiteModule[] }>) {
  const [juggled, setJuggled] = useState<readonly number[]>([]);
  return (
    <>
      <JugglerScene
        modules={modules}
        onTurn={setJuggled}
        lamps
        className="juggler-scene"
        picture={<Still of="juggler" />}
      />
      <ul className="juggler-names">
        {modules.map(({ id, name }, index) => (
          <li key={id} className={juggled.includes(index) ? 'juggler-name-up' : undefined}>
            {name}
          </li>
        ))}
      </ul>
    </>
  );
}

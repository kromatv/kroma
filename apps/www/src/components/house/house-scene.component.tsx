import { lazy, useRef } from 'react';
import { NameTags } from '#site/components/house/name-tags.component';
import { useLooking } from '#site/components/house/use-looking.hook';
import { Still } from '#site/components/scene/still.component';
import { SceneView } from '#site/components/scene/scene-view.component';
import type { HouseName } from '#site/lib/house/plan';
import { m } from '#site/paraglide/messages';

const LiveHouse = lazy(() =>
  import('#site/components/house/live-house.component').then((mod) => ({
    default: mod.LiveHouse,
  })),
);

/** A house at night, cut open: the server in the living room, and what goes from it to every
 *  screen. The reader turns it with a finger. */
export function HouseScene() {
  const { box, looking, handlers } = useLooking();
  const tags = useRef(new Map<HouseName, HTMLElement>());
  return (
    <div ref={box} dir="ltr" className="house-box" {...handlers}>
      <SceneView className="house-scene" label={m.home_house_alt()} picture={<Still of="house" />}>
        <LiveHouse looking={looking} tags={tags} />
      </SceneView>
      <NameTags tags={tags} />
    </div>
  );
}

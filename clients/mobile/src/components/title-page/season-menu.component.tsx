import { Button } from '@kromatv/ui/kit';
import { PopoverMenu } from '#mobile/components/popover-menu.component';
import { usePopoverMenu } from '#mobile/components/popover-menu.hook';
import { useT } from '#mobile/lib/i18n';
import type { ChosenSeason } from './chosen-season.hook';

/** A season as the menu lists it. */
export interface SeasonChoice {
  number: number;
  label: string;
  episodes: number;
}

interface SeasonMenuProps {
  label: string;
  seasons: readonly SeasonChoice[];
  chosen: number;
  onChoose: ChosenSeason<unknown>['choose'];
}

/** The button that names the season on screen, and the menu it opens on every
 *  season with how many episodes each has. */
export function SeasonMenu({ label, seasons, chosen, onChoose }: Readonly<SeasonMenuProps>) {
  const t = useT();
  const { trigger, open, menu } = usePopoverMenu();
  const items = seasons.map((season, place) => ({
    key: String(season.number),
    label: season.label,
    detail: t('content.episodeCount', { count: season.episodes }),
    active: place === chosen,
    onPress: () => onChoose(place),
  }));

  return (
    <>
      <Button
        ref={trigger}
        variant="glass"
        size="sm"
        iconRight="chevron-down"
        label={label}
        onPress={open}
      />
      <PopoverMenu {...menu} items={items} />
    </>
  );
}

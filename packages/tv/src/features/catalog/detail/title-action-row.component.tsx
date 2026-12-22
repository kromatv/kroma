import type { SubjectId } from '@kromatv/client/media';
import { useT } from '@kromatv/ui';
import { FocusRegion, IconButton, styles, useStyles } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { NamedRound, ROUND } from '#tv/features/catalog/detail/named-round.component';
import { RateRound } from '#tv/features/catalog/detail/rate-round.component';
import { type MoreTitle, TitleMore } from '#tv/features/catalog/detail/title-more.component';
import { type FocusWatch, useFocusHolder } from '#tv/features/catalog/detail/use-focus-holder.hook';
import { useMyList } from '#tv/shared/providers/mylist.component';

const NOTHING = () => undefined;

interface RoundProps extends FocusWatch {
  named: boolean;
}

function ListRound({ id, named, ...focus }: Readonly<RoundProps & { id: SubjectId }>) {
  const t = useT();
  const myList = useMyList();
  const inList = myList.has(id);
  const name = t(inList ? 'content.inList' : 'content.addToList');
  return (
    <NamedRound name={name} shown={named}>
      <IconButton
        {...focus}
        {...ROUND}
        icon={inList ? 'bookmark-filled' : 'bookmark'}
        active={inList}
        pressed={inList}
        label={name}
        onPress={() => myList.toggle(id)}
      />
    </NamedRound>
  );
}

type MoreRoundProps = RoundProps & MoreTitle & { onOpenChange: (open: boolean) => void };

function MoreRound({ named, ...more }: Readonly<MoreRoundProps>) {
  const t = useT();
  return (
    <NamedRound name={t('content.more')} shown={named}>
      <TitleMore {...more} {...ROUND} />
    </NamedRound>
  );
}

interface TitleActionRowProps extends MoreTitle {
  onPopupChange?: (open: boolean) => void;
  children: ReactNode;
}

/** A title page's action row: its one wide action (`children`), then the
 * rounds My list, Rate and More. The name of the round that has the focus
 * shows under it, and `onPopupChange` hears Rate's or More's popup open and
 * close. */
export function TitleActionRow({
  children,
  onPopupChange = NOTHING,
  ...title
}: Readonly<TitleActionRowProps>) {
  const s = useStyles(sDefinition);
  const { holder, watch } = useFocusHolder<'list' | 'rate' | 'more'>();
  return (
    <FocusRegion style={s.row}>
      {children}
      <ListRound id={title.id} named={holder === 'list'} {...watch('list')} />
      <RateRound
        id={title.id}
        named={holder === 'rate'}
        onOpenChange={onPopupChange}
        {...watch('rate')}
      />
      <MoreRound
        {...title}
        named={holder === 'more'}
        onOpenChange={onPopupChange}
        {...watch('more')}
      />
    </FocusRegion>
  );
}

const sDefinition = styles({
  row: { row: true, align: 'center', gap: 16, mb: 30 },
});

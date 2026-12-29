import { billing, type TitleCredits } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { classes, styles, Text } from '@kromatv/ui/kit';
import { CastTile } from '#web/features/catalog/detail/rails/cast-tile.component';
import { page } from '#web/shared/ui';

const s = styles({
  section: { mt: 40 },
  scroller: {
    display: 'flex',
    gap: 22,
    overflowX: 'auto',
    pt: 16,
    pb: 16,
    scrollbarWidth: 'none',
  },
});

/** Who made the title and who plays in it, side by side, each leading to their
 * other works. */
export function CastRail({ cast, crew }: Readonly<TitleCredits>) {
  const t = useT();
  const people = billing(t, { cast, crew });
  if (people.length === 0) {
    return null;
  }
  return (
    <section className={classes(s.section)}>
      <h2 className={classes(page.gutter)}>
        <Text variant="h2" mb={18}>
          {t('content.cast')}
        </Text>
      </h2>
      <section aria-label={t('content.cast')} className={classes(page.gutter, s.scroller)}>
        {people.map((person) => (
          <CastTile key={person.name} person={person} />
        ))}
      </section>
    </section>
  );
}

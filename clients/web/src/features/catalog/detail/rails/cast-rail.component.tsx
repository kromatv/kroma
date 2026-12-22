import type { CastMember } from '@kromatv/client/media';
import { useT } from '@kromatv/ui';
import { classes, styles, Text, useStyles } from '@kromatv/ui/kit';
import { CastTile } from '#web/features/catalog/detail/rails/cast-tile.component';
import { page } from '#web/shared/ui';

const sDefinition = styles({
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

/** Who plays in the title, side by side, each leading to their other works. */
export function CastRail({ cast }: Readonly<{ cast: readonly CastMember[] }>) {
  const pageScoped = useStyles(page);
  const s = useStyles(sDefinition);
  const t = useT();
  if (cast.length === 0) {
    return null;
  }
  return (
    <section className={classes(s.section)}>
      <h2 className={classes(pageScoped.gutter)}>
        <Text variant="h2" mb={18}>
          {t('content.cast')}
        </Text>
      </h2>
      <section aria-label={t('content.cast')} className={classes(pageScoped.gutter, s.scroller)}>
        {cast.map((person) => (
          <CastTile key={`${person.name}-${person.character ?? ''}`} person={person} />
        ))}
      </section>
    </section>
  );
}

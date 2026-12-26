import { useResponsive } from '@kromatv/ui/kit';
import { Grid } from '@kromatv/ui/kit/atoms/grid';
import { ShelfTile } from '@kromatv/ui/kit/molecules/shelf-tile';
import type { ListedModule } from '#site/lib/listed-module';

const COLUMNS = { base: 1, md: 2, lg: 3 };
const WIDTH = { base: 358, md: 764, lg: 1080 };

/** Modules side by side, each leading to its page. */
export function ModuleTiles({ modules }: Readonly<{ modules: readonly ListedModule[] }>) {
  return (
    <Grid columns={useResponsive(COLUMNS)} width={useResponsive(WIDTH)} gap={32} rowGap={24}>
      {modules.map((m) => (
        <ShelfTile.Root key={m.id} href={`/module/${m.id}`} role="link">
          <ShelfTile.Media src={m.icon} />
          <ShelfTile.Label>{m.name}</ShelfTile.Label>
          <ShelfTile.Hint>{m.tagline ?? m.description}</ShelfTile.Hint>
        </ShelfTile.Root>
      ))}
    </Grid>
  );
}

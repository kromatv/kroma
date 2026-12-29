import { styles } from '@kromatv/ui/kit';
import type { RowEntry } from '../row-entry';
import { TileArt, TitleTile } from '../title-tile.component';

const s = styles({ poster: { w: '100%', aspect: 2 / 3, radius: 'md' } });

interface PosterTileProps {
  row: RowEntry;
  width: number;
  label?: string;
}

/** A title as its poster alone, `width` across, its name left to a screen reader. */
export function PosterTile({ row, width, label }: Readonly<PosterTileProps>) {
  return (
    <TitleTile row={row} label={label}>
      {(hovered) => (
        <TileArt row={row} art="poster" width={width} hovered={hovered} style={s.poster} />
      )}
    </TitleTile>
  );
}

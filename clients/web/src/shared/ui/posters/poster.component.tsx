import type { Reaction } from '@kromatv/client/playback';
import { useT } from '@kromatv/ui';
import type { ReactNode } from 'react';
import { PosterArt, type PosterArtProps } from '#web/shared/ui/posters/poster-art.component';
import { PosterTile } from '#web/shared/ui/posters/poster-tile.component';
import { tileActions, type TileToggles } from '#web/shared/ui/posters/tile-actions';

export interface PosterProps extends PosterArtProps, TileToggles {
  colors?: readonly [string, string];
  reaction?: Reaction | null;
  onReact?: (next: Reaction | null) => void;
  children?: ReactNode;
  asChild?: boolean;
}

const NIGHT = ['#3A2E5C', '#0E1430'] as const;

export function Poster({
  title,
  genre,
  colors = NIGHT,
  poster,
  progress,
  width,
  caption,
  asChild,
  children,
  reaction,
  onReact,
  ...toggles
}: Readonly<PosterProps>) {
  const t = useT();
  return (
    <PosterTile
      label={title}
      asChild={asChild}
      width={width}
      background={`linear-gradient(158deg, ${colors[0]} 0%, ${colors[1]} 70%)`}
      watched={toggles.watched === true}
      actions={tileActions(t, toggles)}
      reaction={reaction}
      onReact={onReact}
      art={(engaged) => (
        <PosterArt
          title={title}
          genre={genre}
          poster={poster}
          progress={progress}
          width={width}
          caption={caption}
          engaged={engaged}
        />
      )}
    >
      {children}
    </PosterTile>
  );
}

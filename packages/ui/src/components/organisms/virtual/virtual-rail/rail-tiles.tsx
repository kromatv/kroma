import type { ReactElement } from 'react';
import type { ViewStyle } from 'react-native';
import { FocusLiftView } from '#ui/lib/focus/focus-lift';
import { FocusReporter } from '#ui/lib/focus/focus-report';

interface RailTiles<T> {
  data: readonly T[];
  mounted: number;
  renderItem: (item: T, index: number) => ReactElement;
  onFocus: (index: number) => void;
  cell: ViewStyle;
}

/** The first `mounted` tiles of a row, each in its cell; a hole in the data is
 *  skipped. */
export function railTiles<T>({ data, mounted, renderItem, onFocus, cell }: RailTiles<T>) {
  const tiles: ReactElement[] = [];
  for (let index = 0; index < mounted; index += 1) {
    const item = data[index];
    if (item !== undefined) {
      tiles.push(
        <FocusLiftView key={index} style={cell}>
          <FocusReporter onFocus={onFocus} index={index}>
            {renderItem(item, index)}
          </FocusReporter>
        </FocusLiftView>,
      );
    }
  }
  return tiles;
}

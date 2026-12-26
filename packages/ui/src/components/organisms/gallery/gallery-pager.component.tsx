import { type ReactNode, useLayoutEffect, useRef } from 'react';
import { type NativeScrollEvent, type NativeSyntheticEvent, ScrollView } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { useDirection } from '#ui/lib/language/direction';
import { childKey } from '#ui/lib/parts/parts';
import { lineScrollX } from '#ui/lib/scroll/line-scroll';

interface GalleryPagerProps {
  pictures: readonly ReactNode[];
  width: number;
  height: number;
  at: number;
  onChange: (at: number) => void;
}

type Paging = Pick<GalleryPagerProps, 'width' | 'at' | 'onChange'>;

function usePaging({ width, at, onChange }: Readonly<Paging>) {
  const scroller = useRef<ScrollView>(null);
  const shown = useRef(0);
  const dir = useDirection();

  useLayoutEffect(() => {
    if (shown.current !== at) {
      shown.current = at;
      scroller.current?.scrollTo({ x: lineScrollX(at * width, dir), animated: false });
    }
  }, [at, width, dir]);

  const follow = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = Math.round(lineScrollX(nativeEvent.contentOffset.x, dir) / width);
    if (next !== shown.current) {
      shown.current = next;
      onChange(next);
    }
  };
  return { scroller, follow };
}

/** A row one picture wide, that a finger scrolls a picture at a time. It opens
 *  on the picture at `at`, and jumps to another when `at` changes. */
export function GalleryPager({ pictures, height, ...paging }: Readonly<GalleryPagerProps>) {
  const { scroller, follow } = usePaging(paging);
  return (
    <ScrollView
      ref={scroller}
      horizontal
      pagingEnabled
      showsHorizontalScrollIndicator={false}
      onScroll={follow}
      scrollEventThrottle={16}
    >
      {pictures.map((picture, index) => (
        <Box key={childKey(picture, index)} w={paging.width} h={height}>
          {picture}
        </Box>
      ))}
    </ScrollView>
  );
}

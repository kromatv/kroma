import type { FlashListProps } from '@shopify/flash-list';
import { act } from '@testing-library/react';
import {
  Fragment,
  isValidElement,
  type ReactNode,
  type Ref,
  useImperativeHandle,
  useLayoutEffect,
} from 'react';

interface Box {
  width: number;
  height: number;
}

interface ListProps<T> extends FlashListProps<T> {
  ref?: Ref<{ scrollToOffset(to: { offset: number }): void }>;
}

interface Heard {
  layout(box: Box): void;
  scroll(y: number, height: number): void;
  refresh(): void;
}

const silent: Heard = {
  layout: () => undefined,
  scroll: () => undefined,
  refresh: () => undefined,
};

/** The list last drawn: the offsets it was scrolled to, oldest first, and what
 *  the phone tells it. */
export const list = { columns: 0, scrolledTo: new Array<number>(), heard: silent };

/** Gives the list its size on screen. */
export function sizeList(box: Box): void {
  act(() => list.heard.layout(box));
}

/** Scrolls the list to `y` in a viewport `height` tall. */
export function scrollList(y: number, height: number): void {
  act(() => list.heard.scroll(y, height));
}

/** Pulls the list down to refresh it. */
export function pullList(): void {
  act(() => list.heard.refresh());
}

const drawn = (part: unknown): ReactNode => (isValidElement(part) ? part : null);

const event = (nativeEvent: object) => Object.assign(Object.create(null), { nativeEvent });

function hear<T>({ numColumns = 1, ...props }: Readonly<ListProps<T>>): void {
  list.columns = numColumns;
  list.heard = {
    layout: (layout) => props.onLayout?.(event({ layout })),
    scroll: (y, height) =>
      props.onScroll?.(event({ contentOffset: { x: 0, y }, layoutMeasurement: { height } })),
    refresh: () => props.onRefresh?.(),
  };
}

function FlashList<T>(props: Readonly<ListProps<T>>) {
  const { ref, data, renderItem, keyExtractor } = props;
  useLayoutEffect(() => hear(props));
  useImperativeHandle(ref, () => ({
    scrollToOffset: ({ offset }) => list.scrolledTo.push(offset),
  }));
  return (
    <main>
      {drawn(props.ListHeaderComponent)}
      {data?.length ? null : drawn(props.ListEmptyComponent)}
      {data?.map((item, index) => (
        <Fragment key={keyExtractor?.(item, index)}>
          {renderItem?.({ item, index, target: 'Cell' })}
        </Fragment>
      ))}
      {drawn(props.ListFooterComponent)}
    </main>
  );
}

/** `@shopify/flash-list`, every item drawn. */
export const flashListStub = { FlashList };

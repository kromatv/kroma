import { style } from '#ui/core';
import { fieldSizing } from '../style/css';
import type { ContentHeight } from './content-height.hook';

const SIZED = style(fieldSizing());

/** Lets the browser size the field to its content: no per-keystroke state. */
export function useContentHeight(_min: number, _max: number): ContentHeight {
  return { style: SIZED, onContentSizeChange: undefined };
}

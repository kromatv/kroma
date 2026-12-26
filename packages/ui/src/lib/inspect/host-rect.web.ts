import { type Fiber, hostNodeOf } from './react-fiber';

/** The rectangle of the element a host fiber drew: on the web, the DOM
 *  element's own `getBoundingClientRect()`. */
export function hostRect(fiber: Fiber): unknown {
  const element = hostNodeOf(fiber);
  return element instanceof Element ? element.getBoundingClientRect() : null;
}

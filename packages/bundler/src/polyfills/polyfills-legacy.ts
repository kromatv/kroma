// No `core-js`: the build adds the modules a bundle really uses. What it does not carry is here:
// AbortController (Chromium 66), IntersectionObserver (51), and `Node.isConnected` (54) with
// ResizeObserver (64), without which react-native-web never measures and nothing scrolls.
import 'abortcontroller-polyfill/dist/polyfill-patch-fetch';
import 'intersection-observer';
import { clipAsHidden } from './clip-as-hidden';
import { flexGaps } from '../gaps/flex-gaps';
import { connectNodes } from './is-connected';
import { provideResizeObserver } from './resize-observer';
import { roundOutlines } from './round-outlines';

if (!('BigInt' in window)) {
  Object.defineProperty(window, 'BigInt', {
    value: Number,
    configurable: true,
    writable: true,
  });
}

connectNodes(Node);
provideResizeObserver(window);
roundOutlines(document);
flexGaps(document);
clipAsHidden();

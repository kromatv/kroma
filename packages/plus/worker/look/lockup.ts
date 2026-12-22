import { KROMA_PLUS, lockupSvg } from '@kromatv/ui/lockup';
import { colors } from '@kromatv/ui/tokens';
import { html, raw } from 'hono/html';

const { viewBox, blade, colors: blades } = KROMA_PLUS;

/** The KROMA+ lockup, as tall as its class makes it. */
export const lockup = () =>
  html`<span class="lockup" role="img" aria-label="KROMA+">
    ${raw(lockupSvg(colors.text))}
    <svg viewBox="${viewBox}">
      ${blades.map(
        (color, turn) =>
          html`<path d="${blade}" fill="${color}" transform="rotate(${turn * 90} 50 50)" />`,
      )}
    </svg>
  </span>`;

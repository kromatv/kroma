import { html } from 'hono/html';

const DAY_WIDTH = 5;
const BAR_WIDTH = 4;
const HEIGHT = 28;
const METER_WIDTH = 100;

/** The traffic of the last days, one bar a day, the tallest one the busiest day. */
export function daysChart(days: readonly number[], label: string) {
  const most = Math.max(...days);
  const bars = days.map((bytes, at) => {
    const height = bytes === 0 ? 1 : Math.max(2, Math.round((bytes / most) * HEIGHT));
    return html`<rect
      x="${at * DAY_WIDTH}"
      y="${HEIGHT - height}"
      width="${BAR_WIDTH}"
      height="${height}"
      rx="1"
    />`;
  });
  return html`<svg
    class="days"
    role="img"
    aria-label="${label}"
    viewBox="0 0 ${days.length * DAY_WIDTH} ${HEIGHT}"
    preserveAspectRatio="none"
    width="${days.length * DAY_WIDTH}"
    height="${HEIGHT}"
  >
    ${bars}
  </svg>`;
}

/** How much of what a plan includes is used, full at all of it. */
export function meter(used: number, included: number) {
  const width = Math.min(METER_WIDTH, Math.round((used / included) * METER_WIDTH));
  return html`<svg
    class="meter"
    aria-hidden="true"
    viewBox="0 0 ${METER_WIDTH} 4"
    preserveAspectRatio="none"
  >
    <rect class="track" width="${METER_WIDTH}" height="4" />
    <rect width="${width}" height="4" />
  </svg>`;
}

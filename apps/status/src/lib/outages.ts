import type { ServiceId } from '@kromatv/status-watch/services';
import type { Picture, ServicePicture } from '#status/lib/picture';

const SAME_MOMENT_SECS = 180;

/** Services that went down at the same moment, and when the last of them was back. */
export interface Outage {
  services: ServiceId[];
  from: number;
  to: number | null;
}

const outagesOf = ({ id, state, downs }: ServicePicture): Outage[] =>
  downs.map(({ from, to }, index) => ({
    services: [id],
    from,
    to: state === 'down' && index === downs.length - 1 ? null : to,
  }));

function merged(one: Outage, other: Outage): Outage {
  return {
    services: [...new Set([...one.services, ...other.services])],
    from: one.from,
    to: one.to === null || other.to === null ? null : Math.max(one.to, other.to),
  };
}

/** Every outage that is remembered, the latest first. */
export function outages({ services }: Picture): Outage[] {
  const found: Outage[] = [];
  const each = services.flatMap(outagesOf).sort((a, b) => a.from - b.from);
  for (const outage of each) {
    const last = found.at(-1);
    if (last && outage.from - last.from <= SAME_MOMENT_SECS) {
      found[found.length - 1] = merged(last, outage);
    } else {
      found.push(outage);
    }
  }
  return found.reverse();
}

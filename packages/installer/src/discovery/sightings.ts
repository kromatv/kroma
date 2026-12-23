import type { Television } from '../shared/television';
import { compareHosts } from './lan';

/** The sets one scan has seen so far, each reported the moment it is taken in. */
export class Sightings {
  private readonly sets: Television[] = [];

  constructor(private readonly onFound?: (tv: Television) => void) {}

  add(television: Television): void {
    this.sets.push(television);
    this.onFound?.(television);
  }

  /** Takes the place of the first set seen at the same host, or joins the others. */
  replace(television: Television): void {
    const at = this.sets.findIndex((seen) => seen.host === television.host);
    if (at === -1) {
      this.sets.push(television);
    } else {
      this.sets[at] = television;
    }
    this.onFound?.(television);
  }

  byHost(): Television[] {
    return [...this.sets].sort(byHost);
  }
}

export function byHost(a: Television, b: Television): number {
  return compareHosts(a.host, b.host);
}

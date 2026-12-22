const pad = (value: number) => String(value).padStart(2, '0');

/** A season, one of its episodes, or the run of episodes one file holds, as a
 *  release name writes it: `S03`, `S03E07`, `S03E07-E08`. */
export function unitTag(season: number, episode?: number | null, last = episode): string {
  if (episode == null) {
    return `S${pad(season)}`;
  }
  const tag = `S${pad(season)}E${pad(episode)}`;
  return last == null || last === episode ? tag : `${tag}-E${pad(last)}`;
}

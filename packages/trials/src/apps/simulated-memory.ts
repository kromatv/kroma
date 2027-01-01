import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const PLAYERS = ['app/librn-tizen-simulator-shims.so', 'host/react-native-webos'];
const SHORT_MEMORY = 'cache-secs\0';
const NO_LIMIT = 'cache-none\0';

/** Has the player of the simulators in `home` keep all it reads of a film, in place of 30 seconds.
 * An FFmpeg before 8, as Ubuntu has, reads nothing more of a stream once it is sent past what the
 * player keeps (its ticket 7359), so films ended there that go on well on a television. */
export function keepWholeFilms(home: string): void {
  const runtimes = join(home, 'build', 'runtimes');
  const players = (existsSync(runtimes) ? readdirSync(runtimes) : [])
    .flatMap((runtime) => PLAYERS.map((player) => join(runtimes, runtime, player)))
    .filter((player) => existsSync(player));
  for (const player of players) {
    const program = readFileSync(player);
    const at = program.indexOf(SHORT_MEMORY);
    if (at >= 0) {
      program.write(NO_LIMIT, at);
      writeFileSync(player, program);
    }
  }
}

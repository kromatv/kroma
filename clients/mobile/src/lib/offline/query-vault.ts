import { type KeptQuery, rereadQueries } from '@kromatv/client/query';
import { hashKey } from '@tanstack/react-query';
import { accountFolder, type OfflineOwner } from './account-folder';
import { type LogFile, logFile } from './log-file';
import { dropOldQueries, readOldQueries } from './old-queries';
import { newestLines, type QueryLine, queryLine, readLine, writeLines } from './query-lines';

const TRIM_AFTER = 8 * 1024 * 1024;

const PUT_TOGETHER = 'myListItems';

const ignore = () => undefined;

const isObject = (data: unknown): data is object => typeof data === 'object' && data !== null;

const weightOf = (lines: readonly QueryLine[]) =>
  lines.reduce((sum, { hash, body }) => sum + hash.length + body.length, 0);

const isAsked = (query: KeptQuery | null): query is KeptQuery =>
  query !== null && query.key[0] !== PUT_TOGETHER;

/** One account's kept reads on the phone, in a log each answer adds a line to:
 *  keeping one never writes the others again. The log says which `build` of the
 *  app wrote it, and another one reads its answers again before it draws them.
 *  Reads and writes run one at a time, in the order they were asked. */
export class QueryVault {
  private readonly folder: string;
  private readonly log: LogFile;
  private readonly server: string;
  private readonly mark: string;
  private readonly held = new WeakMap<object, QueryLine>();
  private last: Promise<unknown> = Promise.resolve();
  private grown = 0;

  constructor(owner: OfflineOwner, build: string) {
    this.folder = accountFolder(owner);
    this.log = logFile(this.folder, 'queries');
    this.server = owner.serverUrl;
    this.mark = `${build};`;
  }

  /** What each read last answered, newest first. */
  read(): Promise<KeptQuery[]> {
    return this.inTurn(async () => {
      const queries: KeptQuery[] = [];
      for (const line of await this.load()) {
        const query = readLine(line);
        if (query) {
          this.hold(query.data, line);
          queries.push(query);
        }
      }
      return queries;
    });
  }

  /** Adds an answer to the log. An answer the log holds already adds only the
   *  time it came again, or nothing when that is the same too. */
  keep(query: KeptQuery): Promise<void> {
    return this.inTurn(async () => {
      const held = this.heldOf(query);
      if (held?.at === query.at) {
        return;
      }
      const line = held ? { ...held, at: query.at, body: '' } : queryLine(query);
      const text = writeLines([line]);
      await this.log.append(text);
      this.grown += text.length;
      this.hold(query.data, line);
    });
  }

  /** Drops the answers newer ones replaced, once the log has grown enough for
   *  it to be worth a rewrite. */
  trim(): Promise<void> {
    return this.inTurn(async () => {
      if (this.grown > TRIM_AFTER) {
        await this.load();
      }
    });
  }

  private inTurn<T>(work: () => Promise<T>): Promise<T> {
    const turn = this.last.then(work);
    this.last = turn.catch(ignore);
    return turn;
  }

  private hold(data: unknown, { hash, at }: QueryLine): void {
    if (isObject(data)) {
      this.held.set(data, { hash, at, body: '' });
    }
  }

  private heldOf({ key, data }: KeptQuery): QueryLine | undefined {
    const held = isObject(data) ? this.held.get(data) : undefined;
    return held?.hash === hashKey(key) ? held : undefined;
  }

  private async load(): Promise<QueryLine[]> {
    const text = (await this.log.read()) ?? (await this.fromOldFile());
    const kept = newestLines(text, Date.now());
    const isOwn = text.startsWith(this.mark);
    const lines = isOwn ? kept : await this.readAgain(kept);
    if (!isOwn || text.length > 2 * weightOf(lines)) {
      await this.log.replace(this.mark + writeLines(lines)).catch(ignore);
    }
    this.grown = 0;
    return lines;
  }

  private async readAgain(lines: readonly QueryLine[]): Promise<QueryLine[]> {
    const queries = lines.map(readLine).filter(isAsked);
    return (await rereadQueries(queries, this.server)).map(queryLine);
  }

  private async fromOldFile(): Promise<string> {
    const queries = await readOldQueries(this.folder);
    const text = writeLines(queries.map(queryLine));
    if (text) {
      await this.log.replace(text);
      await dropOldQueries(this.folder);
    }
    return text;
  }
}
